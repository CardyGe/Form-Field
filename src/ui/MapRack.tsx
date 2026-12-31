import { useEffect, useMemo, useRef, useState, type HTMLAttributes } from 'react';
import type { useMap } from './useMap';
import { mapActions, newItemId, newSourceId, randomSeed } from './mapActions';
import { kindArt } from './kindArt';
import { LookPreviews } from './lookPreviews';
import { parsePixelField } from '../map/geometry';
import { positionEdit, positionOf, type PositionField } from '../map/position';
import { isCurved } from '../map/outline';
import { shouldCommit } from '../map/keys';
import { EditGrouper } from '../map/undo-group';
import { Parameter } from './LayerControls';
import type { Layer, ParameterDefinition } from '../shared/types';
import { BORDER_MAX, BRIGHTNESS_MAX, GLOW_MAX, LIVE_SOURCE_ID, MAX_NAME_LENGTH, RUN_LAPS, RUN_LENGTH, SOFT_EDGE_MAX, SPEED_RANGE, STAGE_SIZE, STAGGER_MAX, TEMPO_SYNC_BEATS, ZOOM_RANGE, isShapeLocked, isVideoId, type FollowOutline, type Group as MapGroup, type Placement, type PlacementKind, type Shape } from '../map/show';
import { ownCornersPinnable } from '../map/placement';
import { reactsLabel } from '../map/targets';
import { isInstrument } from '../core/instruments';
import MapVideoPanel from './MapVideoPanel';
import MapSoundTab from './MapSoundTab';
import { useMapInstrument } from './useMapInstrument';
import { useCameras } from './useCameras';
import { EffectsOn, useLiveRack } from './LiveEffects';
import { LiveLookControls, LiveReactSection, Slider, liveAccent, liveLinks, type ReactFor } from './LiveLookControls';
import { lookDials } from './look-dials';
import { usePublishTarget } from './effects-store';
import { EFFECTS_LOOP } from '../live/effects';
import { CAMERA_FAILED } from '../live/source';
import { LOOK_LABELS, SENSITIVITY, defaultLiveSettings, type LiveSettings } from '../live/settings';
import type { MidimixStatus } from '../morphogen/midimix-mode';
import { midimixStatusText } from '../morphogen/midimix-lights';
import { ReactTo, linkFor } from './ReactControls';
import { PRESETS, createLayer, visibleParameterDefinitions } from '../core/project';
import { mapMidiLayer } from '../map/midimix';
import { useMapMidi } from './useMapMidi';
import { performService } from '../perform/service';
import { useLearning } from './react-learn';
import { effectOf } from '../rack/dials';
import { DeviceRack, effectsIn, mainOf, playedOf, rackIds, type DeviceRackProps } from './rack/DeviceRack';
import { Group, type PanelSpec, type PlainDial } from './rack/PanelDevice';
import { Foot } from './rack/Foot';
import { useRack } from './rack/rack-store';
import { chainKnobs, usableKnob, useRackKnobs } from './useRackKnobs';
import { ACID_DRIP, CANDY, CYAN_YELLOW, ELECTRIC, HOT_SIGNAL, LIME_VIOLET, NEON_STRATA, POP_PORTAL, POUR, SOLAR } from '../core/palettes';

const LIVE_DEFAULTS = defaultLiveSettings();
type Map = ReturnType<typeof useMap>;

const PALETTES: [string, string[]][] = [
  ['Neon strata', NEON_STRATA], ['Acid drip', ACID_DRIP], ['Pop portal', POP_PORTAL], ['Hot signal', HOT_SIGNAL], ['Lime violet', LIME_VIOLET],
  ['Electric', ELECTRIC], ['Candy', CANDY], ['Solar', SOLAR], ['Cyan yellow', CYAN_YELLOW], ['Pour', POUR],
];
/** Tints for evening out surfaces: none, warm, cool, and a few stronger ones. */
const TINTS: [string, string][] = [['None', '#ffffff'], ['Warm', '#ffe2c4'], ['Cool', '#d6e6ff'], ['Rose', '#ffd0dc'], ['Green', '#d8ffd0'], ['Dim amber', '#ffc070']];
const paletteName = (palette: string[]) => PALETTES.find(([, colours]) => colours.join() === palette.join())?.[0] ?? '';

/** A text box that keeps its own draft and hands it over on blur or Enter. */
export function CommitField({ label, name = label, scrub, value, onCommit, narrow, maxLength, disabled }: { label: string; /** What the box is called aloud, where the label is only a letter. */ name?: string; /** Makes the label a handle to drag. */ scrub?: HTMLAttributes<HTMLSpanElement>; value: string; onCommit: (text: string) => void; narrow?: boolean; maxLength?: number; disabled?: boolean }) {
  const [draft, setDraft] = useState(value);
  const start = useRef(value); // the text shown when the box was focused
  useEffect(() => { setDraft(value); start.current = value; }, [value]);
  const commit = () => {
    const changed = shouldCommit(start.current, draft);
    if (changed) onCommit(draft);
    setDraft(value); start.current = value;
  };
  return <label className="map-field">{scrub ? <span className="map-scrub" {...scrub}>{label}</span> : label}<input aria-label={name} className={narrow ? 'narrow' : ''} maxLength={maxLength} value={draft} disabled={disabled} onFocus={() => { start.current = value; }} onChange={e => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} /></label>;
}

/** Edits from something held (a slider, a dragged label): sent once a frame, and one undo step from begin to end. */
function useHeldEdit(onCommit: (value: number, merge: string) => void) {
  const grouper = useRef(new EditGrouper()), frame = useRef(0), waiting = useRef<{ value: number; merge: string } | null>(null), commit = useRef(onCommit);
  commit.current = onCommit;
  const flush = () => { cancelAnimationFrame(frame.current); frame.current = 0; const w = waiting.current; waiting.current = null; if (w) commit.current(w.value, w.merge); };
  useEffect(() => flush, []); // a change still waiting when the shape is left is not lost
  return { begin: () => grouper.current.begin(), end: () => grouper.current.end(),
    send: (value: number, sent?: () => void) => { waiting.current = { value, merge: grouper.current.key('held') }; frame.current ||= requestAnimationFrame(() => { flush(); sent?.(); }); } };
}

/** A whole number: type it, or drag its label (a pixel is one, with Shift ten). */
function ScrubField({ label, name, value, disabled, onCommit }: { label: string; name: string; value: number; disabled: boolean; onCommit: (value: number, merge: string) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const drag = useRef<{ x: number; from: number; at: number } | null>(null);
  const held = useHeldEdit(onCommit);
  const stop = () => { held.end(); setDraft(null); };
  const shown = Math.round((draft ?? value) * 10) / 10;
  return <CommitField label={label} name={name} value={String(shown)} disabled={disabled} onCommit={text => { const n = text.trim() ? Number(text) : NaN; if (Number.isFinite(n)) held.send(n); }}
    scrub={disabled ? undefined : {
      title: 'Drag to change · Shift for ten at a time',
      onPointerDown: e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, from: shown, at: shown }; held.begin(); },
      onPointerMove: e => {
        const d = drag.current;
        if (!d || !(e.buttons & 1)) return;
        d.at += (e.clientX - d.x) * (e.shiftKey ? 10 : 1); d.x = e.clientX;
        if (Math.round(d.at) !== (draft ?? d.from)) { setDraft(Math.round(d.at)); held.send(Math.round(d.at)); }
      },
      onPointerUp: stop, onPointerCancel: stop,
      // A drag ends without choosing the box; a plain click does.
      onClick: e => { if (drag.current && drag.current.at !== drag.current.from) e.preventDefault(); drag.current = null; },
    }} />;
}

/** Where the selection is, how large and how far turned, in stage pixels and degrees. */
function PositionFields({ map, ids, locked }: { map: Map; ids: string[]; locked: boolean }) {
  // A shape without an angle of its own reads 0 and turns by what is dragged or typed: `turned` is how much of that is done.
  const turned = useRef({ merge: '', by: 0 });
  const at = positionOf(map.show, ids);
  if (!at) return null;
  const set = (field: PositionField) => (value: number, merge: string) => {
    const show = map.currentShow(), free = field === 'turn' && positionOf(show, ids)?.turn === null;
    if (free && turned.current.merge !== merge) turned.current = { merge, by: 0 };
    const action = positionEdit(show, ids, field, free ? value - turned.current.by : value);
    if (action && map.dispatch(action, merge) && free) turned.current.by = value;
  };
  const field = (label: string, name: string, key: PositionField) => <ScrubField key={key} label={label} name={name} value={at[key] ?? 0} disabled={locked} onCommit={set(key)} />;
  return <div className="map-xy map-position">{field('X', 'Position X', 'x')}{field('Y', 'Position Y', 'y')}{field('W', 'Width', 'w')}{field('H', 'Height', 'h')}{field('Rotation', 'Rotation', 'turn')}</div>;
}

/**
 * A slider with Create's typed value and double-click reset. The wall follows once a frame while it moves, and one drag
 * (or one held key) is one undo step. percent: a fraction shown, and typed, as 0 to 100.
 */
function SliderField({ label, value, initial, min, max, step, unit, percent, disabled, onCommit, react }: { label: string; value: number; /** Where a reset puts it. */ initial: number; min: number; max: number; step: number; unit?: string; percent?: boolean; disabled?: boolean; onCommit: (value: number, merge: string) => void; react?: { map: Map; target: string } }) {
  const k = percent ? 100 : 1, show = (v: number) => Number((v * k).toFixed(6));
  const [draft, setDraft] = useState<number | null>(null);
  const held = useHeldEdit((n, merge) => onCommit(n / k, merge));
  const definition: ParameterDefinition = { key: `map-${label.replace(/ /g, '-')}`, label, min: show(min), max: show(max), step: show(step), default: show(initial), section: 'Shape', description: percent ? 'per cent' : unit };
  return <Parameter plain definition={definition} value={draft ?? show(value)} animated={false} readOnly={disabled} onStart={held.begin} onEnd={held.end}
    onChange={n => { setDraft(n); held.send(n, () => setDraft(null)); }}
    extra={react && <ReactButton map={react.map} target={react.target} label={label} disabled={disabled} />} />;
}

/** ∿ beside a slider: make that setting react to sound or MIDI, or stop it reacting. */
function ReactButton({ map, target, label, disabled }: { map: Map; target: string; label: string; disabled?: boolean }) {
  const links = map.show.links.filter(l => l.target === target);
  return <ReactTo label={label} target={target} linked={links.length} engine={map.engine} disabled={disabled} onStart={map.startEngine}
    onAdd={input => map.dispatch({ type: 'addLink', link: linkFor(newItemId('link'), input, target, '') })}
    onStop={() => map.dispatch({ type: 'removeLinks', target })} />;
}

const TEST = '__test';
const CAMERA_OFF = 'Camera access is off. Allow Form & Field in System Settings › Privacy & Security › Camera, then reopen the app.';
interface LiveStatus { running: boolean; state: string; midimix?: MidimixStatus | null }

/** What Live sees, for a shape playing it: Camera's own settings, so its look is changed without leaving Map (which would close Map's projector). They are not part of Map's undo. */
function LiveSource({ map, s, update, locked, live, reactFor }: { map: Map; s: LiveSettings; update: (change: (value: LiveSettings) => LiveSettings) => void; locked: boolean; live: LiveStatus | null | undefined; reactFor: ReactFor }) {
  const [access, setAccess] = useState<'granted' | 'refused' | null>(null), cameras = useCameras(access);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const granted = await (window.studio?.live?.cameraAccess().catch(() => 'refused' as const) ?? Promise.resolve('granted' as const));
      if (!cancelled) setAccess(granted);
    })();
    return () => { cancelled = true; };
  }, []);
  const refused = s.source.kind === 'camera' && access === 'refused' && s.look !== 'morphogen';
  const waiting = live && !live.running && s.source.kind !== 'file' && (live.state === 'starting' ? 'The camera is starting…' : live.state === 'lost' ? 'The camera was disconnected. Reconnect it, or choose another.' : live.state === 'refused' ? CAMERA_OFF : live.state === 'none' ? 'No camera was found. Connect one, or use the test pattern.' : live.state === 'error' ? CAMERA_FAILED : 'Live is not running yet.');
  return <>
    <label className="map-field">Source<select aria-label="Live camera" value={s.source.kind === 'test' ? TEST : s.source.kind === 'file' ? '__file' : s.source.deviceId ?? ''} disabled={locked} onChange={e => {
      const value = e.target.value;
      update(v => ({ ...v, source: value === TEST ? { kind: 'test', deviceId: v.source.deviceId } : { kind: 'camera', deviceId: value || null } }));
    }}>
      {!cameras.length && <option value="">Camera</option>}
      {cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
      {s.source.kind === 'camera' && s.source.deviceId && !cameras.some(c => c.deviceId === s.source.deviceId) && <option value={s.source.deviceId}>Saved camera</option>}
      <option value={TEST}>Test pattern</option>
      {s.source.kind === 'file' && <option value="__file">Video file</option>}
    </select></label>
    {s.look === 'morphogen' && <p className="react-status" role="status">{midimixStatusText(live?.midimix)}</p>}
    {refused && <p className="react-status warn" role="status">{CAMERA_OFF}</p>}
    {s.source.kind === 'file' && <p className="react-status warn" role="status">Video files play on the Camera screen only. Choose a camera or the test pattern to show Live here.</p>}
    {waiting && !(refused && waiting === CAMERA_OFF) && <p className="react-status" role="status">{waiting}</p>}
    <label className="map-check" data-help="On when the camera faces the people"><input type="checkbox" aria-label="Live mirror" checked={s.mirror} disabled={locked} onChange={e => update(v => ({ ...v, mirror: e.target.checked }))} />Mirror</label>
    <Slider label="Sensitivity" value={s.sensitivity} min={SENSITIVITY.min} max={SENSITIVITY.max} step={.05} reset={SENSITIVITY.default} disabled={locked} onChange={sensitivity => update(v => ({ ...v, sensitivity }))} react={reactFor('live.sensitivity')} />
    <EffectsOn s={s} update={update} disabled={locked} />
    <div className="map-toggles">
      <button className="text-button" disabled={locked} title="Empty the picture and start again" onClick={map.clearLive}>Clear</button>
      {live && !live.running && s.source.kind === 'camera' && <button className="text-button" title="Open the camera again" onClick={map.retryLive}>Try the camera again</button>}
      {s.people.useEmptyRoom && <button className="text-button" disabled={locked} title="Take the room as it is now, with nobody in it" onClick={map.captureLiveRoom}>Capture empty room</button>}
    </div>
  </>;
}

const NO_LAYER = { ...createLayer('graphic'), palette: [] as string[] }, NO_LINK: ReadonlySet<number> = new Set();
const OPENING = ['plays', 'src', 'look', 'effects', 'shape', 'picture', 'source', 'sound'];
const nothing = () => {};

/** Map's devices along the foot of the window: what the chosen shape plays, that instrument and its effects, then where the picture sits, the shape itself, and what makes it move. */
export default function MapRack({ map, onEditInStudio, setNote, onOpenLooks, linked, setLinked, show, open, liveStatus = null, videoStatus = {} }: {
  map: Map; videoStatus?: Record<string, { state: string; playsAs: number | null }>; /** This screen's own Live, while the output is closed (with it open, the wall's is used). */ liveStatus?: LiveStatus | null;
  onEditInStudio?: (sourceId: string, shapeId: string) => void; setNote: (text: string | null) => void; onOpenLooks: () => void; linked: boolean; setLinked: (on: boolean) => void;
  /** The device asked for last, and asking for one. */ show: { id: string; at: number } | null; open: (id: string) => void;
}) {
  const act = mapActions(map), { device, sets } = useRack(), learning = useLearning() !== null;
  /** A colour picker sends every colour it passes: one drag through it is one undo step. */
  const colours = useRef(new EditGrouper()), grouper = useRef(new EditGrouper()).current, onStart = () => grouper.begin(), onEnd = () => grouper.end();
  const many = map.selectedIds.length > 1, ids = many ? act.selected() : map.selectedId ? [map.selectedId] : [], shapes = map.show.shapes.filter(s => ids.includes(s.id));
  const first = map.show.shapes.find(s => s.id === map.selectedId) ?? null, locked = shapes.some(s => isShapeLocked(map.show, s));
  // Several shapes playing one instrument are that one instrument: its devices, as for a single shape.
  const one = !many || !!first?.sourceId && shapes.every(s => s.sourceId === first.sourceId), shape = one ? first : null, single = many ? null : first;
  const [effectLayer, setEffectLayer] = useState<{ shapeId: string; layerId: string }>();
  const source = shape && !shape.blocker ? map.show.sources.find(item => item.id === shape.sourceId) : undefined;
  const layerIndex = mapMidiLayer(source?.project.layers ?? [], effectLayer?.shapeId === shape?.id ? effectLayer?.layerId : undefined), all = many || linked;
  const instrument = useMapInstrument({ map, shape, locked, linked: all, setNote, layerIndex, selectLayer: layerId => shape && setEffectLayer({ shapeId: shape.id, layerId }), grouper });

  const s = map.live, isLive = !!shape && !shape.blocker && shape.sourceId === LIVE_SOURCE_ID && !!s;
  const updateLive = (change: (value: LiveSettings) => LiveSettings) => { if (!locked) map.updateLive(change); };
  const settings = s ?? LIVE_DEFAULTS, camera = useLiveRack({ s: settings, update: updateLive, locked, engine: map.engine, onStart: map.startEngine, onError: setNote });
  const links = liveLinks(settings, updateLive, map.engine, map.startEngine, setNote), reactFor: ReactFor = target => ({ ...links.reactFor(target), disabled: locked });
  const live = map.outputOpen ? map.wallState?.live : liveStatus;
  usePublishTarget('map', instrument ? { layer: instrument.layer, definitions: instrument.definitions, locked, edit: instrument.edit, onStart, onEnd, open } : isLive ? { ...camera.target, onStart, onEnd, open } : null);

  const setPlacement = (change: Partial<Placement>, merge?: string) => { if (single) map.dispatch({ type: 'setPlacement', shapeId: single.id, placement: change }, merge); };
  const setBorder = (changes: Partial<Shape['border']>, merge?: string) => { const now = single && map.currentShow().shapes.find(x => x.id === single.id); if (now) map.dispatch({ type: 'setBorder', shapeId: now.id, border: { ...now.border, ...changes } }, merge); };
  /** The picture's settings, as dials and as bars. */
  const pictureDials = (shape: Shape): PlainDial[] => {
    const { zoom, offset, turn, kind } = shape.placement, moving = (key: string) => map.show.links.some(l => l.on && l.mode === 'control' && l.target === `shape.${shape.id}.${key}`), held = () => grouper.key(`picture-${shape.id}`), W = STAGE_SIZE.width, H = STAGE_SIZE.height;
    const now = () => map.currentShow().shapes.find(x => x.id === shape.id)!.placement;
    return locked ? [] : [
      ...shape.blocker ? [] : [{ key: 'brightness', label: 'Brightness', value: shape.brightness * 100, min: 0, max: BRIGHTNESS_MAX * 100, step: 1, reset: 100, moving: moving('brightness'), set: (n: number) => { map.dispatch({ type: 'setLook', shapeId: shape.id, brightness: n / 100 }, held()); } },
        ...kind === 'pin' ? [] : [
          { key: 'zoom', label: 'Zoom', value: zoom * 100, min: ZOOM_RANGE.min * 100, max: ZOOM_RANGE.max * 100, step: 1, reset: 100, moving: moving('zoom'), set: (n: number) => setPlacement({ zoom: n / 100 }, held()) },
          { key: 'movex', label: 'Move across', value: offset.x * W, min: -W / 2, max: W / 2, step: 1, reset: 0, moving: moving('movex'), set: (n: number) => setPlacement({ offset: { x: n / W, y: now().offset.y } }, held()) },
          { key: 'movey', label: 'Move up/down', value: offset.y * H, min: -H / 2, max: H / 2, step: 1, reset: 0, moving: moving('movey'), set: (n: number) => setPlacement({ offset: { x: now().offset.x, y: n / H } }, held()) },
          { key: 'turn', label: 'Turn', value: turn, min: -180, max: 180, step: 1, reset: 0, unit: '°', moving: moving('turn'), set: (n: number) => setPlacement({ turn: n }, held()) }]],
      { key: 'softEdge', label: 'Soft edge', value: shape.softEdge, min: 0, max: SOFT_EDGE_MAX, step: 1, reset: 0, set: n => { map.dispatch({ type: 'setSoftEdge', shapeId: shape.id, px: n }, held()); } },
      ...shape.blocker ? [] : [{ key: 'border', label: 'Border', value: shape.border.width, min: 0, max: BORDER_MAX, step: 1, reset: 0, set: (n: number) => setBorder({ width: n }, held()) },
        { key: 'glow', label: 'Glow', value: shape.border.glow, min: 0, max: GLOW_MAX, step: 1, reset: 0, asleep: !shape.border.width, set: (n: number) => setBorder({ glow: n }, held()) }],
    ];
  };

  const reacts = single ? reactsLabel(map.show, single.id) : null;
  const card = shape && <ContentCard setNote={setNote} map={map} shape={shape} locked={locked} edit={instrument?.edit} onOpenLooks={onOpenLooks} onEditInStudio={onEditInStudio} linked={all} setLinked={setLinked} whole={many} />;
  const before: PanelSpec[] = [], after: PanelSpec[] = [];
  if (shape) before.push({ id: 'plays', name: 'Plays', content: <>{card}{source && instrument?.layers}
    {!shape.blocker && isVideoId(shape.sourceId) && <MapVideoPanel map={map} shape={shape} locked={locked} status={videoStatus[shape.sourceId] ?? null} speed={video => <SliderField key={`speed-${video.id}`} label="Video speed" initial={1} value={video.speed} min={SPEED_RANGE.min} max={SPEED_RANGE.max} step={0.05} disabled={locked || video.tempoSync !== null}
      onCommit={(speed, merge) => map.dispatch({ type: 'setSourceSpeed', sourceId: video.id, speed }, merge)} react={{ map, target: `source.${video.id}.speed` }} />} />}</> });
  if (isLive) before.push({ id: 'source', name: 'Camera', content: <LiveSource map={map} s={settings} update={updateLive} locked={locked} live={live} reactFor={reactFor} /> },
    { id: 'look', name: LOOK_LABELS[settings.look], accent: liveAccent(settings), dials: locked ? [] : lookDials(settings, updateLive), content: <LiveLookControls s={settings} update={updateLive} reactFor={reactFor} onClear={map.clearLive} midimix={live?.midimix} /> });
  if (single) after.push({ id: 'picture', name: single.blocker ? 'Edge' : 'Picture', dials: pictureDials(single), content: <PictureFields map={map} shape={single} locked={locked} colours={colours.current} setPlacement={setPlacement} setBorder={setBorder} /> });
  if (shapes.length) after.push({ id: 'shape', name: many ? `${ids.length} shapes` : 'Shape', content: <ShapeFields map={map} ids={ids} shape={single} locked={locked} colours={colours.current} setNote={setNote} /> });
  if (single && !single.blocker) after.push({ id: 'sound', name: reacts ? `Sound ${reacts}` : 'Sound', content: <><MapSoundTab map={map} shape={single} locked={locked} setNote={setNote} />{isLive && <Group title="Live"><LiveReactSection s={settings} links={links} engine={map.engine} /></Group>}</> });

  // The MIDImix plays the device that is chosen. The instrument keeps its pins, the same as in Perform.
  const rack = instrument ?? camera, chain = !!instrument || isLive, rackSets = instrument?.sets ?? sets, panels = [...before, ...after];
  const effects = chain ? effectsIn(rack.layer, rack.definitions, rackSets, !!instrument) : [], order = rackIds(before, !!instrument, effects.map(e => e.id), false, after), at = order.includes(device) ? device : mainOf(order), played = playedOf(order, at, panels);
  const taken = useMemo(() => new Set([...map.show.links, ...map.show.triggers, ...isLive ? settings.links : []].flatMap(l => l.on && l.input.startsWith('midi.cc.1.') ? [Number(l.input.slice(10))] : [])), [map.show.links, map.show.triggers, isLive, settings.links]);
  const knobs = () => {
    if (locked || played === null || played === 'src') return null;
    return chainKnobs({ layer: instrument?.read() ?? rack.layer, played, panels, effects, sets: rackSets, edit: rack.edit, scope: single?.id ?? '', instrument: !isLive });
  };
  const nameOf = (id: string) => panels.find(p => p.id === id)?.name ?? effectOf(id)?.label ?? '', theirs = knobs()?.map(k => usableKnob(k, taken)) ?? null;
  const midi = useMapMidi(map, single?.id ?? null, source?.project.layers[layerIndex], setNote, all, theirs && { title: nameOf(played!), rows: theirs.length > 8 ? [nameOf(played!), 'More', 'Effect amounts'] : [nameOf(played!), 'Instrument', 'Instrument'], knobs: theirs });
  useRackKnobs({ active: midi.shown && map.loaded && !learning, taken: theirs ? taken : NO_LINK, ids: order, at, onStart, onEnd,
    read: () => map.dragging() || performService().running || performService().screenOpen ? [] : knobs() ?? [] });

  if (!shapes.length) return <Foot><section className="rl-rack rk-none" data-empty={!map.show.shapes.length} id="device-rack" aria-label="Devices"><p>{map.show.shapes.length ? 'No shape selected' : 'No shapes yet'}</p>
    <dl className="map-gestures">{!map.show.shapes.length ? [['R', 'rectangle'], ['T', 'triangle'], ['E', 'ellipse'], ['P', 'pen']].map(([key, tool]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{tool}</dd></div>) : <>
      <div><dt><kbd>Click</kbd></dt><dd>pick a shape</dd></div>
      <div><dt><kbd>Shift</kbd><kbd>Click</kbd></dt><dd>add or remove one</dd></div>
      <div><dt><kbd>Drag</kbd></dt><dd>box-select several</dd></div></>}
    </dl></section></Foot>;
  // One shape or several, a lock on any of them holds its instrument.
  const fresh = instrument ? () => {
    const layer = instrument.read(), show = map.currentShow();
    return layer && !show.shapes.some(s => ids.includes(s.id) && isShapeLocked(show, s)) ? { layer, definitions: visibleParameterDefinitions(layer), edit: instrument.edit, held: (d: ParameterDefinition) => !!layer.modulations[d.key] } : null;
  } : undefined;
  const drawn = <DeviceRack place="map" scope={`${ids.join()} ${instrument?.layer.kind ?? shape?.sourceId ?? ''}`} layer={chain ? rack.layer : NO_LAYER} definitions={rack.definitions} loopSeconds={instrument?.loopSeconds ?? EFFECTS_LOOP} hasLayerBelow={instrument?.hasLayerBelow ?? false}
    edit={chain ? rack.edit : nothing} fresh={fresh} onStart={onStart} onEnd={onEnd} source={instrument?.settings ?? null} chain={chain} panels={null} before={before} after={after} opening={OPENING} locked={locked} extra={rack.extra} readOnly={rack.readOnly} show={show}
    {...instrument ? { sets: instrument.sets, onDial: (_kind, dial, to) => { instrument.pinKnob(dial, to.at(-1)?.key ?? null); return true; } } satisfies Partial<DeviceRackProps> : {}} />;
  return <Foot>{chain ? rack.wrap(drawn) : drawn}</Foot>;
}

type Held = (change: Partial<Placement>, merge?: string) => void;
/** Where the picture sits in the shape, how bright it is, and the shape's edge. */
function PictureFields({ map, shape, locked, colours, setPlacement, setBorder }: { map: Map; shape: Shape; locked: boolean; colours: EditGrouper; setPlacement: Held; setBorder: (change: Partial<Shape['border']>, merge?: string) => void }) {
  const place = shape.placement, group = map.show.groups.find(g => g.id === shape.groupId), border = shape.border, ownPin = place.kind === 'pin' && place.pin && !ownCornersPinnable(shape);
  const borderMode = border.colour === 'shape' || border.colour === 'palette' ? border.colour : 'fixed';
  return <>
    {!shape.blocker && <>
      <Group title="Placement">
        <label className="map-field" title={place.kind === 'pin' ? ownPin ? 'Drag the four diamond handles on the stage onto the surface’s corners' : 'Laid on the shape’s four corners in perspective: drag them onto the surface’s corners' : 'Fit fills the shape · Pin lays it on four corners in perspective · Across spreads one picture over the group or the stage'}>Place<select aria-label="Placement" value={place.kind} disabled={locked} onChange={e => setPlacement({ kind: e.target.value as PlacementKind })}>
          <option value="fit">Fit</option><option value="pin">Pin to corners</option><option value="across-group">Across group</option><option value="across-stage">Across stage</option>
        </select></label>
        {place.kind === 'across-group' && !group && <p className="muted-text">In no group, so it spreads over the whole stage.</p>}
        {place.kind !== 'pin' && <>
          <SliderField key={`zoom-${shape.id}`} label="Zoom" percent initial={1} value={place.zoom} min={ZOOM_RANGE.min} max={ZOOM_RANGE.max} step={0.01} disabled={locked} onCommit={(zoom, merge) => setPlacement({ zoom }, merge)} react={{ map, target: `shape.${shape.id}.zoom` }} />
          <SliderField key={`movex-${shape.id}`} label="Move across" initial={0} value={place.offset.x * STAGE_SIZE.width} min={-STAGE_SIZE.width / 2} max={STAGE_SIZE.width / 2} step={1} unit="pixels" disabled={locked} onCommit={(x, merge) => setPlacement({ offset: { x: x / STAGE_SIZE.width, y: place.offset.y } }, merge)} react={{ map, target: `shape.${shape.id}.movex` }} />
          <SliderField key={`movey-${shape.id}`} label="Move up/down" initial={0} value={place.offset.y * STAGE_SIZE.height} min={-STAGE_SIZE.height / 2} max={STAGE_SIZE.height / 2} step={1} unit="pixels" disabled={locked} onCommit={(y, merge) => setPlacement({ offset: { x: place.offset.x, y: y / STAGE_SIZE.height } }, merge)} react={{ map, target: `shape.${shape.id}.movey` }} />
          <SliderField key={`turn-${shape.id}`} label="Turn" initial={0} value={place.turn} min={-180} max={180} step={1} unit="degrees" disabled={locked} onCommit={(turn, merge) => setPlacement({ turn }, merge)} react={{ map, target: `shape.${shape.id}.turn` }} />
          <div className="map-toggles"><button className="text-button" disabled={locked || (place.zoom === 1 && place.turn === 0 && place.offset.x === 0 && place.offset.y === 0)} onClick={() => setPlacement({ zoom: 1, turn: 0, offset: { x: 0, y: 0 } })}>Reset picture</button></div>
        </>}
        {ownPin && <div className="map-toggles"><button className="text-button" disabled={locked} title="Put the four handles back at the shape's box" onClick={() => setPlacement({ pin: null })}>Reset pin</button></div>}
      </Group>
      <Group title="Light">
        <SliderField key={`bright-${shape.id}`} label="Brightness" percent initial={1} value={shape.brightness} min={0} max={BRIGHTNESS_MAX} step={0.01} disabled={locked} onCommit={(brightness, merge) => map.dispatch({ type: 'setLook', shapeId: shape.id, brightness }, merge)} react={{ map, target: `shape.${shape.id}.brightness` }} />
        <div className="map-tints" role="group" aria-label="Tint">{TINTS.map(([name, colour]) =>
          <button key={colour} type="button" className="map-tint" aria-pressed={shape.tint === colour} aria-label={`Tint ${name}`} title={`Tint: ${name}`} disabled={locked} style={{ background: colour }}
            onClick={() => map.dispatch({ type: 'setLook', shapeId: shape.id, tint: colour })} />)}
          <label className="map-tint custom" title="Any tint"><input type="color" aria-label="Tint colour" value={shape.tint} disabled={locked} onChange={e => map.dispatch({ type: 'setLook', shapeId: shape.id, tint: e.target.value.toLowerCase() }, colours.burst(`tint-${shape.id}`))} /></label></div>
      </Group></>}
    <Group title="Edge">
      <SliderField key={`soft-${shape.id}`} label="Soft edge" initial={0} value={shape.softEdge} min={0} max={SOFT_EDGE_MAX} step={1} unit="pixels" disabled={locked} onCommit={(px, merge) => map.dispatch({ type: 'setSoftEdge', shapeId: shape.id, px }, merge)} />
      {!shape.blocker && <>
        <SliderField key={`border-${shape.id}`} label="Border" initial={0} value={border.width} min={0} max={BORDER_MAX} step={1} unit="pixels" disabled={locked} onCommit={(width, merge) => setBorder({ width }, merge)} />
        <div className={`border-more${border.width ? '' : ' asleep'}`}>
          <label className="map-field">Colour<select aria-label="Border colour" value={borderMode} disabled={locked}
            onChange={e => setBorder({ colour: e.target.value === 'fixed' ? shape.colour : e.target.value })}>
            <option value="shape">Shape colour</option><option value="palette">Instrument palette</option><option value="fixed">Fixed colour</option>
          </select></label>
          {borderMode === 'fixed' && <label className="map-field">Fixed colour<input type="color" aria-label="Border hex" value={border.colour} disabled={locked} onChange={e => setBorder({ colour: e.target.value.toLowerCase() }, colours.burst(`border-${shape.id}`))} /></label>}
          <SliderField key={`glow-${shape.id}`} label="Glow" initial={0} value={border.glow} min={0} max={GLOW_MAX} step={1} unit="pixels" disabled={locked} onCommit={(glow, merge) => setBorder({ glow }, merge)} />
          <BorderRunFields map={map} shape={shape} locked={locked} />
        </div>
      </>}
    </Group>
  </>;
}

/** The shape itself, or several at once: its name and colour, the chosen point, where it is, and what can be made of it. */
function ShapeFields({ map, ids, shape, locked, colours, setNote }: { map: Map; ids: string[]; shape: Shape | null; locked: boolean; colours: EditGrouper; setNote: (text: string | null) => void }) {
  const act = mapActions(map), [grid, setGrid] = useState({ rows: '2', cols: '2', gap: '0', spread: true });
  const members = map.show.shapes.filter(s => ids.includes(s.id)), group = members.length && members.every(s => s.groupId === members[0].groupId) ? map.show.groups.find(g => g.id === members[0].groupId) : undefined;
  const ring = shape && map.selectedIndex !== null ? (map.selectedRing < 0 ? shape.points : shape.holes[map.selectedRing]) : null, point = ring && map.selectedIndex !== null ? ring[map.selectedIndex] ?? null : null;
  const commitColour = (text: string) => { const colour = text.trim(); if (shape && colour !== shape.colour) map.dispatch({ type: 'setColour', shapeId: shape.id, colour }, colours.burst(`colour-${shape.id}`)); };
  const commitName = (text: string) => { const name = text.trim(); if (shape && name && name !== shape.name) map.dispatch({ type: 'rename', shapeId: shape.id, name }); };
  const commitPosition = (axis: 'x' | 'y', text: string) => {
    if (!shape || !point || map.selectedIndex === null) return;
    const px = parsePixelField(text, { min: 0, max: axis === 'x' ? STAGE_SIZE.width : STAGE_SIZE.height });
    if (px === null) return;
    const to = axis === 'x' ? { x: px / STAGE_SIZE.width, y: point.y } : { x: point.x, y: px / STAGE_SIZE.height };
    if (to.x === point.x && to.y === point.y) return;
    map.dispatch({ type: 'movePoint', shapeId: shape.id, ring: map.selectedRing, index: map.selectedIndex, to, joined: map.snap });
  };
  const makeGrid = () => {
    const rows = Number(grid.rows), cols = Number(grid.cols), gap = Number(grid.gap);
    if (![rows, cols].every(n => Number.isInteger(n) && n >= 1 && n <= 16) || rows * cols < 2) { setNote('A grid needs 1 to 16 rows and columns, and at least two cells'); return; }
    if (!Number.isFinite(gap) || gap < 0) { setNote('The gap must be a number of pixels, 0 or more'); return; }
    setNote(null);
    act.makeGrid(shape!.id, rows, cols, gap, grid.spread);
  };
  return <>
    <Group title={shape ? `${shape.blocker ? 'Blocker' : 'Shape'} · ${shape.points.length} points${shape.holes.length ? ` · ${shape.holes.length} ${shape.holes.length === 1 ? 'hole' : 'holes'}` : ''}` : 'Selected'} untitled={!shape}>
      {shape && <div className="map-name">
        <label className="map-colour" title="The shape's colour"><input type="color" aria-label="Colour" value={shape.colour} disabled={locked} onChange={e => commitColour(e.target.value)} /></label>
        <CommitField label="Name" value={shape.name} onCommit={commitName} maxLength={MAX_NAME_LENGTH} /></div>}
      {shape && <div className="map-toggles">
        <button className="text-button" aria-pressed={shape.visible} title={shape.visible ? 'Click to hide' : 'Click to show'} onClick={() => map.dispatch({ type: 'setVisible', shapeId: shape.id, visible: !shape.visible })}>{shape.visible ? 'Shown' : 'Hidden'}</button>
        <button className="text-button" aria-pressed={shape.locked} title={shape.locked ? 'Click to unlock' : 'Click to lock'} onClick={() => map.dispatch({ type: 'setLocked', shapeId: shape.id, locked: !shape.locked })}>{shape.locked ? 'Locked' : 'Unlocked'}</button></div>}
      <div className="map-toggles">
        <button className="text-button" title="Copy · ⌘D, or Alt-drag it" onClick={() => act.duplicate(ids)}>Duplicate</button>
        <button className="text-button danger-button" aria-label={shape ? 'Delete shape' : 'Delete shapes'} disabled={locked} title={locked ? 'Unlock it to delete it' : 'Delete · ⌫'} onClick={() => act.remove(ids)}>Delete</button></div>
      {!shape && <div className="map-toggles"><button className="text-button" disabled={locked} title="Put these shapes in a folder · ⌘G" onClick={() => act.group(ids)}>Group</button></div>}
    </Group>
    {shape && point && map.selectedIndex !== null && <Group title={`${map.selectedRing >= 0 ? `Hole ${map.selectedRing + 1}, ${isCurved(point) ? 'curve point' : 'corner'}` : isCurved(point) ? 'Curve point' : 'Corner'} ${map.selectedIndex + 1}`}>
      <div className="map-xy">
        <CommitField label="X" value={String(Math.round(point.x * STAGE_SIZE.width))} onCommit={t => commitPosition('x', t)} narrow disabled={locked} />
        <CommitField label="Y" value={String(Math.round(point.y * STAGE_SIZE.height))} onCommit={t => commitPosition('y', t)} narrow disabled={locked} /></div>
      <div className="map-toggles">
        <button className="text-button" disabled={locked} title="Alt-click a point to switch it" onClick={() => map.dispatch({ type: 'setCurve', shapeId: shape.id, ring: map.selectedRing, index: map.selectedIndex!, curved: !isCurved(point) })}>{isCurved(point) ? 'Make corner' : 'Make curve'}</button>
        <button className="text-button" aria-label="Remove point" disabled={locked} title="Double-click a point to remove it" onClick={() => { if (map.dispatch({ type: 'removePoint', shapeId: shape.id, ring: map.selectedRing, index: map.selectedIndex! })) map.setSelection(shape.id); }}>Remove</button></div>
    </Group>}
    <Group title="Position"><PositionFields key={ids.join()} map={map} ids={ids} locked={locked} /></Group>
    <Group title="Turn over">
      <div className="map-toggles">
        <button className="text-button" disabled={locked} title="Turn over, left to right" onClick={() => act.flip('vertical', ids)}>Flip ↔</button>
        <button className="text-button" disabled={locked} title="Turn over, top to bottom" onClick={() => act.flip('horizontal', ids)}>Flip ↕</button></div>
      <div className="map-toggles">
        <button className="text-button" aria-label="Mirror copy ↔" title="A mirrored copy on the other side of the stage, left to right" onClick={() => act.mirror('vertical', ids)}>Copy ↔</button>
        <button className="text-button" aria-label="Mirror copy ↕" title="A mirrored copy on the other side of the stage, top to bottom" onClick={() => act.mirror('horizontal', ids)}>Copy ↕</button></div>
    </Group>
    {group && <GroupFields map={map} group={group} />}
    {shape && canGrid(shape) && <Group title="Make a grid">
      <div className="map-grid-fields">
        <label className="map-field">Rows<input aria-label="Grid rows" type="number" min={1} max={16} value={grid.rows} onChange={e => setGrid({ ...grid, rows: e.target.value })} /></label>
        <label className="map-field">Cols<input aria-label="Grid columns" type="number" min={1} max={16} value={grid.cols} onChange={e => setGrid({ ...grid, cols: e.target.value })} /></label></div>
      <label className="map-field">Gap px<input aria-label="Grid gap" type="number" min={0} max={100} value={grid.gap} onChange={e => setGrid({ ...grid, gap: e.target.value })} /></label>
      <label className="map-check" title="On: every cell plays this shape's instrument, laid across the whole grid, so the picture runs from cell to cell. Off: each cell gets its own copy to change on its own.">
        <input type="checkbox" aria-label="One picture across the cells" checked={grid.spread} onChange={e => setGrid({ ...grid, spread: e.target.checked })} />One picture</label>
      <div className="map-toggles"><button className="text-button" disabled={locked} title="Splits the shape into separate shapes, in a group, following its perspective" onClick={makeGrid}>Make grid</button></div>
    </Group>}
  </>;
}
/** Only four corners, no curves and no holes can be made into a grid. */
export const canGrid = (shape: Shape): boolean => shape.points.length === 4 && !shape.points.some(isCurved) && shape.holes.length === 0;

/**
 * What a shape plays, as one card: a picture and name, Looks, Vary, Edit in Studio, its own fills (Its colour, Grid pattern,
 * Image…), palette, speed, sharing and Blocker.
 * Shapes sharing an instrument are one instrument: the card says so, and a change of look reaches them all unless
 * "Change all" is unticked.
 */
function ContentCard({ map, shape, locked, edit, onOpenLooks, onEditInStudio, linked, setLinked, whole = false, setNote }: { map: Map; shape: Shape; locked: boolean; edit?: (change: (l: Layer) => Layer) => void; onOpenLooks: () => void; onEditInStudio?: (sourceId: string, shapeId: string) => void; linked: boolean; setLinked: (on: boolean) => void; whole?: boolean; setNote?: (text: string | null) => void }) {
  const act = mapActions(map);
  const source = shape.sourceId ? map.show.sources.find(s => s.id === shape.sourceId) ?? null : null;
  // Shapes playing the same thing (an instrument, or Live) are one: a new look reaches them all.
  const sharers = shape.sourceId ? map.show.shapes.filter(s => s.sourceId === shape.sourceId) : [];
  const isLive = shape.sourceId === LIVE_SOURCE_ID;
  const playing = map.show.shapes.filter(s => s.id !== shape.id && s.sourceId !== null && s.sourceId !== shape.sourceId);
  const video = isVideoId(shape.sourceId) ? map.show.videos.find(v => v.id === shape.sourceId) : undefined;
  const image = source?.project.layers.length === 1 && source.project.layers[0].kind === 'image' ? source.project.layers[0].image : undefined;
  const presetId = source?.project.layers.length === 1 ? PRESETS.find(p => p.name === source.project.name)?.id : undefined;
  const thumb = image ? image.dataUrl : presetId ? LookPreviews.known(presetId) ?? kindArt(PRESETS.find(p => p.id === presetId)!.kind) : source ? kindArt(source.project.layers[0]?.kind ?? '') : undefined;
  const playsName = shape.blocker ? 'Blocker' : isLive ? 'Live' : video ? `Video · ${video.name}` : image ? `Image · ${image.name}` : source ? source.project.name : shape.fill === 'grid' ? 'Grid pattern' : 'Its colour';
  const several = sharers.length > 1;
  return <div className="map-content-card">
    <Group title={several ? `${isLive ? 'Live' : 'One instrument'} across ${sharers.length} shapes` : 'Plays'} untitled={!several}>
      <div className="map-content-top">
        <span className={`map-content-thumb ${shape.blocker ? 'blocker' : isLive ? 'live' : video ? 'video' : !source ? (shape.fill === 'grid' ? 'grid' : 'colour') : ''}`} style={{ ['--shape-colour' as string]: shape.colour }}>{thumb && !shape.blocker && <img src={thumb} alt="" />}</span>
        <strong title={playsName}>{playsName}</strong></div>
      <div className="map-toggles">
        <button className={`text-button ${shape.sourceId || shape.blocker ? '' : 'map-choose'}`} disabled={locked || shape.blocker} title="Pick what this shape plays: click a look in the library" onClick={onOpenLooks}>Looks</button>
        {source && <button className="text-button" disabled={locked} title="A new variation of this instrument" onClick={() => map.dispatch({ type: 'varySource', sourceId: source.id, entropy: randomSeed() })}>Vary</button>}</div>
      {source && onEditInStudio && <div className="map-toggles"><button className="text-button" disabled={locked} aria-label="Edit in Studio" title="Every control, in Create; changes show on the projector as you make them" onClick={() => onEditInStudio(source.id, shape.id)}>Edit in Create</button></div>}
      {several && !whole && <label className="map-check" title="On: a change reaches every linked shape. Off: only this one (it gets its own copy).">
        <input type="checkbox" aria-label="Change all linked shapes" checked={linked} onChange={e => setLinked(e.target.checked)} />Change all {sharers.length}</label>}
      {source && several && !whole && <div className="map-toggles"><button className="text-button" disabled={locked} title="Unlink: give this shape its own copy of the instrument, to change on its own" onClick={() => { const made = mapActions(map).separate(shape.id); if (made?.left) setNote?.(`${made.left} of the effect's reactions stayed with the other shapes: the show has as many reactions as it can hold`); }}>Make separate</button></div>}
    </Group>
    {image && source && <Group title="Image">
      <label className="map-field" title="Cover fills the shape, cropping the edges · Contain shows the whole picture, with bars">Fit<select aria-label="Picture fit" value={image.fit} disabled={locked} onChange={e => { const fit = e.target.value === 'contain' ? 'contain' as const : 'cover' as const; edit?.(l => ({ ...l, image: { ...l.image!, fit } })); }}>
        <option value="cover">Cover</option><option value="contain">Contain</option></select></label>
      <div className="map-toggles"><button className="text-button" disabled={locked} title="Choose another picture for this shape" onClick={() => act.play(shape.id, 'image', linked)}>Replace…</button></div></Group>}
    {source && !shape.blocker && <Group title="Colour and time">
      <label className="map-field">Palette<select aria-label="Palette" value={paletteName(source.project.layers[0]?.palette ?? [])} disabled={locked}
        onChange={e => { const found = PALETTES.find(([name]) => name === e.target.value); if (found) map.dispatch({ type: 'setSourcePalette', sourceId: source.id, palette: found[1] }); }}>
        <option value="" disabled>As made</option>
        {PALETTES.map(([name]) => <option key={name} value={name}>{name}</option>)}
      </select></label>
      <SliderField key={`speed-${source.id}`} label="Speed" initial={1} value={source.speed} min={SPEED_RANGE.min} max={SPEED_RANGE.max} step={0.05} disabled={locked || source.tempoSync !== null}
        onCommit={(speed, merge) => map.dispatch({ type: 'setSourceSpeed', sourceId: source.id, speed }, merge)} react={{ map, target: `source.${source.id}.speed` }} />
      <label className="map-field" title="Off: the instrument runs at its own speed. A number: one loop of it every that many beats of the tempo.">Loop<select aria-label="Loop with the tempo" value={source.tempoSync ?? ''} disabled={locked}
        onChange={e => { map.startEngine(); map.dispatch({ type: 'setTempoSync', sourceId: source.id, beats: e.target.value ? Number(e.target.value) : null }); }}>
        <option value="">Own speed</option>{TEMPO_SYNC_BEATS.map(n => <option key={n} value={n}>{n} {n === 1 ? 'beat' : 'beats'}</option>)}</select></label>
      {source.project.layers.some(l => isInstrument(l.kind)) && <label className="map-field" title="The effect takes a smaller copy of the shape's outline, in its middle, as its own shape: flowing around it, growing from inside it, or tracing its edges. The saved effect is not changed.">Outline<select aria-label="Follow the shape's outline" value={source.followOutline ?? ''} disabled={locked || sharers.some(s => isShapeLocked(map.show, s))}
        onChange={e => map.dispatch({ type: 'setFollowOutline', sourceId: source.id, mode: (e.target.value || null) as FollowOutline | null })}>
        <option value="">Off</option><option value="obstacle">Flow around</option><option value="emitter">Grow inside</option><option value="edge">Trace edges</option></select></label>}
    </Group>}
    {/* The shape's own fills, which are no looks of the show's. */}
    <Group title="Or fill it with">
      <div className="map-toggles">
        <button className="text-button" aria-label="Its colour" disabled={locked || shape.blocker} title="The shape's plain colour" onClick={() => act.play(shape.id, 'colour', linked)}>Colour</button>
        <button className="text-button" aria-label="Grid pattern" disabled={locked || shape.blocker} title="Lines in the shape's colour, for lining up" onClick={() => act.play(shape.id, 'grid', linked)}>Grid</button></div>
      <div className="map-toggles"><button className="text-button" disabled={locked || shape.blocker} title="A picture of your own: PNG or JPEG" onClick={() => act.play(shape.id, 'image', linked)}>Image…</button></div>
      {!shape.blocker && !whole && playing.length > 0 && <label className="map-field" title="Play the same instrument as another shape">Share<select aria-label="Share with" value="" disabled={locked}
        onChange={e => { if (e.target.value) map.dispatch({ type: 'shareSource', shapeId: shape.id, withShapeId: e.target.value }); }}>
        <option value="">with…</option>
        {playing.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>}
      {!whole && <label className="map-check" title="Blacks out what is beneath"><input type="checkbox" aria-label="Blocker" checked={shape.blocker} disabled={locked} onChange={e => map.dispatch({ type: 'setBlocker', shapeId: shape.id, blocker: e.target.checked })} />Blocker</label>}
    </Group>
  </div>;
}

/** Border run: a light travelling round the outline, by laps a minute or with the tempo; the border shows only its lit part. */
function BorderRunFields({ map, shape, locked }: { map: Map; shape: Shape; locked: boolean }) {
  const run = shape.border.run ?? null;
  const set = (next: typeof run, merge?: string) => map.dispatch({ type: 'setBorderRun', shapeId: shape.id, run: next }, merge);
  const mode = !run ? '' : run.beats ? 'tempo' : 'laps';
  return <>
    <label className="map-field">Border run<select aria-label="Border run" value={mode} disabled={locked} title="A light travelling round the outline; the border shows only its lit part"
      onChange={e => {
        const v = e.target.value, base = run ?? { lapsPerMinute: 20, beats: null, length: 0.2 };
        if (v === 'tempo') map.startEngine();
        set(v === '' ? null : { ...base, beats: v === 'tempo' ? base.beats ?? 4 : null });
      }}>
      <option value="">Off</option><option value="laps">Laps a minute</option><option value="tempo">With the tempo</option></select></label>
    {run && !run.beats && <SliderField key={`laps-${shape.id}`} label="Run speed" initial={20} value={run.lapsPerMinute} min={RUN_LAPS.min} max={RUN_LAPS.max} step={1} unit="laps a minute" disabled={locked} onCommit={(lapsPerMinute, merge) => set({ ...run, lapsPerMinute }, merge)} />}
    {run?.beats && <label className="map-field">Run lap<select aria-label="Run lap" value={run.beats} disabled={locked} onChange={e => set({ ...run, beats: Number(e.target.value) })}>
      {TEMPO_SYNC_BEATS.map(n => <option key={n} value={n}>Every {n} {n === 1 ? 'beat' : 'beats'}</option>)}</select></label>}
    {run && <SliderField key={`runlen-${shape.id}`} label="Run length" percent initial={0.2} value={run.length} min={RUN_LENGTH.min} max={RUN_LENGTH.max} step={0.01} disabled={locked} onCommit={(length, merge) => set({ ...run, length }, merge)} />}
  </>;
}

/** The group: its name, Stagger, Chase, and giving each shape its own copy (Vary each, Palette shift). */
function GroupFields({ map, group }: { map: Map; group: MapGroup }) {
  const act = mapActions(map), members = map.show.shapes.filter(s => s.groupId === group.id);
  const playing = members.filter(s => s.sourceId && map.show.sources.some(src => src.id === s.sourceId));
  const runs = members.some(s => s.border.width > 0 && s.border.run);
  // The editor refuses group changes while the group or any of its shapes is locked.
  const locked = group.locked || members.some(s => isShapeLocked(map.show, s));
  return <Group title={`Group · ${members.length} shapes`}>
    <CommitField label="Name" name="Group name" value={group.name} maxLength={MAX_NAME_LENGTH} disabled={group.locked} onCommit={text => { const name = text.trim(); if (name && name !== group.name) map.dispatch({ type: 'renameGroup', groupId: group.id, name }); }} />
    <div title="Each shape, in list order, shows what it plays a little later than the one before; the last is this far behind"><SliderField key={`stagger-${group.id}`} label="Stagger" initial={0} value={group.stagger ?? 0} min={0} max={STAGGER_MAX} step={0.05} disabled={locked} unit="seconds"
      onCommit={(seconds, merge) => map.dispatch({ type: 'setGroupStagger', groupId: group.id, seconds }, merge)} /></div>
    <label className="map-check" title={runs ? 'Each shape\'s border run starts a step further round, so the light chases from shape to shape' : 'Give the shapes a border run (Picture) to chase'}>
      <input type="checkbox" aria-label="Chase" checked={!!group.chase} disabled={locked} onChange={e => map.dispatch({ type: 'setGroupChase', groupId: group.id, on: e.target.checked })} />Chase</label>
    <div className="map-toggles">
      <button className="text-button" disabled={locked || !playing.length} title="Give every shape in the group its own copy of what it plays, each varied differently"
        onClick={() => map.dispatch({ type: 'varyEach', groupId: group.id, sourceIds: playing.map(() => newSourceId()), entropy: randomSeed() })}>Vary each</button>
      <button className="text-button" disabled={locked || !playing.length} aria-label="Palette shift" title="Palette shift: every shape gets its own copy, its colours turned one step further round than the shape before"
        onClick={() => map.dispatch({ type: 'paletteShift', groupId: group.id, sourceIds: playing.map(() => newSourceId()) })}>Shift</button></div>
    <div className="map-toggles"><button className="text-button" disabled={group.locked} title="Dissolve this group; its shapes stay · ⇧⌘G" onClick={() => act.ungroup(group.id)}>Ungroup</button></div>
  </Group>;
}
