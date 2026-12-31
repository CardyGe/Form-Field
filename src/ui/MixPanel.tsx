/**
 * Mix: a look on each of two decks, a fader that turns one into the other, and effects over both. The output is in the middle and
 * the decks stand either side of it at the same size, each in its own colour; the devices of the deck in hand (or the master effects) are along the foot.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type DragEvent as ReactDragEvent, type ReactNode } from 'react';
import { layerLink, setLayerLink } from '../core/layer-links';
import { varyLayer, visibleParameterDefinitions } from '../core/project';
import { EFFECTS_LOOP, effectsDefinitions } from '../live/effects';
import { LOOK_DRAG, carriesLook, useLookDrag } from '../looks/drag';
import { loopSeconds } from '../map/playout';
import { reactable } from '../map/targets';
import { EditGrouper } from '../map/undo-group';
import { atRest, boardList, canHear, flipShare, handName, heardBy, hitId, isHit, shareIn, withShare } from '../mix/board';
import { MixRenderer } from '../mix/MixRenderer';
import { BANK, BLENDS, LENGTHS, SHEET, onAir, shareOf, type BlendStyle, type Eq, type Part, type Side } from '../mix/mix';
import { PLACES, fitMix, mixSession } from '../mix/session';
import { effectOf, type DeviceId, type DialSets } from '../rack/dials';
import { unitsOf } from '../rack/units';
import { reactivity } from '../react/engine';
import type { Link } from '../react/links';
import { MeterStore } from '../react/meter';
import { signalLabel } from '../react/signals';
import { visibleBelow } from '../rendering/warp';
import type { Layer, ParameterDefinition, Project } from '../shared/types';
import { useCommands } from '../commands/CommandProvider';
import { mixCommands } from '../commands/mix-commands';
import { addFinishEffect, finishAmount, isMuted, muteFinishEffect, removeFinishEffect, toggleFinishEffect, type FinishEffect } from './finish-rack';
import { browseEffects, setRackDrop, setSwapping, usePublishTarget, useSwapping } from './effects-store';
import { FlashGuardButton } from './FlashGuardButton';
import { Icon, LayerShapeControls, Slider } from './LayerControls';
import MapMenu, { type MenuEntry } from './MapMenu';
import { newItemId } from './mapActions';
import { getFollow, publishFollow } from './midi-follow-store';
import { loadLook } from './mix-load';
import { DeviceInHand, EffectPlace, Hearing, Pictures, handBeside, paceRead } from './MixPlay';
import { PlayPictures } from './play-pictures';
import { ParamLinks, type ParamLinkApi } from './ParamLink';
import { linkFor } from './ReactControls';
import { Bars, SoundStrip } from './SoundLink';
import { useClickAway } from './click-away';
import { useLearning } from './react-learn';
import { Foot } from './rack/Foot';
import { DeviceRack, effectsIn, mainOf, playedOf, rackIds } from './rack/DeviceRack';
import { accentOf } from './rack/device-look';
import { Group, type PanelSpec } from './rack/PanelDevice';
import { KnobArc, RackDial } from './rack/RackDial';
import { selectDevice, useRack } from './rack/rack-store';
import { MIX_FADERS, useMixMidi } from './useMixMidi';
import { chainKnobs, knobSlot, usableKnob, useRackKnobs } from './useRackKnobs';

const useMix = () => useSyncExternalStore(mixSession.subscribe, mixSession.get);
/** Read on every move of a hand: only what must follow it asks for this. */
function useHand<T>(read: () => T): T { return useSyncExternalStore(mixSession.onHands, read); }
const hand = (key: string, label: string, step = .01): ParameterDefinition => ({ key, label, min: 0, max: 1, step, default: key === 'grip' ? 0 : 1, section: 'Shape', description: '' });
const HOLD = hand('grip', 'Hold'), NOTHING = () => {}, NO_CONTROLS: ReadonlySet<number> = new Set();
const lengthName = (beats: number) => beats === 0 ? 'At once' : beats === 1 ? '1 beat' : beats < 8 ? `${beats} beats` : `${beats / 4} bars`;

/** One amount: a name, its number and a line to drag, as in the rack. */
function Bar({ d, label, value, usual, accent, asleep, disabled, title, zero = d.min, read = unitsOf(d).show(value), onChange, onStart = NOTHING, onEnd = NOTHING }: { d: ParameterDefinition; label: string; value: number; /** Where a double-click puts it. */ usual: number; accent?: string; /** It moves nothing now. */ asleep?: boolean; disabled?: boolean; title?: string; /** Where its line fills from. */ zero?: number; read?: string; onChange(n: number): void; onStart?(): void; onEnd?(): void }) {
  const share = (n: number) => `${Math.min(1, Math.max(0, (n - d.min) / (d.max - d.min))) * 100}%`;
  return <div className={`rl-row mx-bar${asleep ? ' asleep' : ''}`} style={{ '--set': share(value), '--from': share(Math.min(zero, value)), '--to': share(Math.max(zero, value)), '--usual': share(usual), '--dev': accent } as CSSProperties}>
    <label>{label}</label><output>{read}</output><span className="rl-track" aria-hidden="true"><i className="fill" /><i className="edge" /></span>
    <Slider label={label} definition={d} value={value} usual={usual} read={read} disabled={disabled} title={title ?? label} onChange={onChange} onDoubleClick={() => { onStart(); onChange(value === usual ? zero : usual); onEnd(); }} onStart={onStart} onEnd={onEnd} /></div>;
}

/** An effect on a deck: a knob for how strong it is. Touching it brings up its settings along the foot, and gives it the MIDImix's dials. */
function EffectKnob({ effect, layer, definitions, chosen, edit, grouper, onOpen }: { effect: FinishEffect; layer: Layer; definitions: ParameterDefinition[]; chosen: boolean; edit(change: (l: Layer) => Layer, merge?: string): void; grouper: EditGrouper; onOpen(): void }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), { id, label } = effect;
  const amount = finishAmount(effect), d = amount && definitions.find(x => x.key === amount.key), muted = isMuted(layer, effect), toggle = () => edit(l => muteFinishEffect(l, effect, definitions));
  const value = d ? (muted ? layer.rack?.[id]?.amounts?.[d.key] : layer.params[d.key]) ?? 0 : 0, share = (n: number) => d ? (n - d.min) / (d.max - d.min) : 0;
  const put = (at: number) => d && edit(l => { const on = isMuted(l, effect) ? toggleFinishEffect(l, effect, definitions) : l; return { ...on, params: { ...on.params, [d.key]: d.min + at * (d.max - d.min) } }; }, grouper.key(id));
  return <div className={`mx-fx${muted ? ' muted' : ''}${chosen ? ' chosen' : ''}`} style={{ '--dev': accentOf(layer, id) } as CSSProperties} onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
    {d ? <RackDial label={label} read={unitsOf(d).show(value)} at={share(value)} step={d.step / (d.max - d.min)} title={`${effect.description}\nTouch it for its settings below · drag up or down · double-click to reset`} knob={{ name: label, usual: share(amount.usual), zero: 0 }}
      onStart={() => { onOpen(); grouper.begin(); }} onEnd={() => grouper.end()} onTurn={put} onReset={() => { grouper.begin(); put(share(value === amount.usual ? d.min : amount.usual)); grouper.end(); }} />
      : <button type="button" className="rk-dial mx-open" title={effect.description} onClick={onOpen}><span className="rk-dial-name">{label}</span><span className="mx-ring"><Icon name="more" size={16} /></span><output /></button>}
    <button type="button" className="mx-light" aria-pressed={!muted} aria-label={`${label} on`} title={muted ? `${label} is off` : `${label} is on`} onClick={toggle} />
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={label} onClose={() => setMenu(null)} entries={[{ kind: 'item', label: muted ? 'Turn on' : 'Turn off', onSelect: toggle }, { kind: 'separator' }, { kind: 'item', label: 'Remove', danger: true, onSelect: () => edit(l => removeFinishEffect(l, effect, definitions)) }]} />}
  </div>;
}

const BANDS = [['Dark', 'The dark parts'], ['Mid', 'What is neither dark nor bright'], ['Bright', 'The bright parts']] as const;
/** A deck's channel: three knobs for the dark, middle and bright parts of its picture, its pace, and its level. */
function Strip({ side, grouper }: { side: Side; grouper: EditGrouper }) {
  const speed = useHand(() => mixSession.board(side).speed), hurry = (at: number) => mixSession.setSpeed(side, Math.abs(at - .25) < .02 ? -.5 : at * 2 - 1, grouper.key(`speed-${side}`));
  const eq = useHand(() => mixSession.hands().eq[side]), level = useHand(() => mixSession.hands().levels[side]);
  const turn = (band: number, at: number) => { const { eq } = mixSession.hands(), next = eq[side].map((v, i) => i === band ? at : v) as unknown as Eq; mixSession.setHands({ eq: side ? [eq[0], next] : [next, eq[1]] }); };
  return <div className="mx-strip">
    <div className="mx-eq" role="group" aria-label={`Deck ${side + 1} EQ`}>{BANDS.map(([name, what], i) => { const at = eq[i], read = at === 0 ? 'Off' : `${at > .5 ? '+' : ''}${Math.round((at - .5) * 200)}`;
      return <RackDial key={name} label={`Deck ${side + 1} ${name.toLowerCase()}`} read={read} at={at} step={.02} title={`${what} of deck ${side + 1}: gone at the bottom, stronger at the top\nDouble-click for the middle`} knob={{ name, usual: .5, zero: .5 }} onStart={NOTHING} onEnd={NOTHING} onTurn={to => turn(i, to)} onReset={() => turn(i, .5)} />; })}
      <RackDial label={`Deck ${side + 1} speed`} read={paceRead(speed)} at={(speed + 1) / 2} step={.02} title={`How fast deck ${side + 1} moves: still a quarter of the way up, backwards at the bottom, four times at the top\nDouble-click for the middle`} knob={{ name: 'Speed', usual: .5, zero: .5 }} onStart={() => grouper.begin()} onEnd={() => grouper.end()} onTurn={hurry} onReset={() => hurry(.5)} /></div>
    <div className="mx-vol" style={{ '--at': level } as CSSProperties}><span><i aria-hidden="true" />
      <input type="range" data-knob={VOLUME_KNOB} min={0} max={1} step={.01} value={level} aria-orientation="vertical" aria-label={`Deck ${side + 1} level`} title={`How strong deck ${side + 1} is in the output`} onDoubleClick={() => mixSession.setHands({ levels: levelsWith(side, 1) })} onChange={e => mixSession.setHands({ levels: levelsWith(side, e.currentTarget.valueAsNumber) })} /></span>
      <output>{Math.round(level * 100)}</output></div>
  </div>;
}
const VOLUME_KNOB = 26;
const levelsWith = (side: Side, to: number): [number, number] => { const { levels } = mixSession.hands(); return side ? [levels[0], to] : [to, levels[1]]; };

/** An effect of the master's bank: pressed, it builds in over both decks, and pressed again it leaves. Its colour fills in as it does. */
function Pad({ at, effect, layer, definitions, length, edit, grouper, onOpen }: { at: number; effect: FinishEffect; layer: Layer; definitions: ParameterDefinition[]; length: number; edit(change: (l: Layer) => Layer, merge?: string): void; grouper: EditGrouper; onOpen(id: string): void }) {
  const { id, label } = effect, into = useHand(() => mixSession.padIn(id)), shown = useHand(() => (mixSession.hands().pads[id] ?? 0) * mixSession.hands().grip), kept = useHand(() => (mixSession.hands().pads[id] ?? 0) > 0);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), amount = finishAmount(effect), d = amount && definitions.find(x => x.key === amount.key), muted = isMuted(layer, effect), accent = accentOf(layer, id);
  const value = d ? (muted ? layer.rack?.[id]?.amounts?.[d.key] : layer.params[d.key]) ?? 0 : 0, over = length ? ` over ${lengthName(length).toLowerCase()}` : '';
  return <div className={`mx-pad${shown > .45 ? ' full' : ''}${kept ? ' kept' : ''}${muted ? ' muted' : ''}`} style={{ '--dev': accent, '--in': shown } as CSSProperties} onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
    <button type="button" className="mx-press" aria-pressed={into} title={`${label} ${into ? 'leaves' : 'builds in on both decks'}${over} · ⇧${at + 1}\n${effect.description}`} onClick={() => mixSession.pad(id)}>{label}</button>
    {d && <Bar d={d} label={label} value={value} usual={amount.usual} accent={accent} title={`How strong ${label} is when it is all the way in`} onStart={() => grouper.begin()} onEnd={() => grouper.end()}
      onChange={n => edit(l => { const on = isMuted(l, effect) ? toggleFinishEffect(l, effect, definitions) : l; return { ...on, params: { ...on.params, [d.key]: n } }; }, grouper.key(`bank-${id}`))} />}
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={label} onClose={() => setMenu(null)} entries={[{ kind: 'item', label: 'Settings', onSelect: () => onOpen(id) }, { kind: 'separator' }, { kind: 'item', label: 'Remove', danger: true, onSelect: () => edit(l => removeFinishEffect(l, effect, definitions)) }]} />}
  </div>;
}

function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => { const fit = () => setWidth(window.innerWidth); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit); }, []);
  return width;
}

/** The three pictures: drawn here while the output is closed, and the ones the output sends back while it is open. */
function useMixPictures(open: boolean, loaded: boolean, pictures: { current: PlayPictures | null }, onError: (message: string) => void) {
  const canvases = useRef<Record<keyof typeof SHEET, HTMLCanvasElement | null>>({ mix: null, one: null, two: null });
  const refs = useMemo(() => ({ mix: (el: HTMLCanvasElement | null) => { canvases.current.mix = el; }, one: (el: HTMLCanvasElement | null) => { canvases.current.one = el; }, two: (el: HTMLCanvasElement | null) => { canvases.current.two = el; } }), []);
  const [fps, setFps] = useState(0);
  useEffect(() => {
    if (!loaded) return;
    const paint = (sheet: CanvasImageSource, width: number, height: number) => {
      for (const part of ['mix', 'one', 'two'] as const) { const c = canvases.current[part], [x, y, w, h] = SHEET[part]; c?.getContext('2d', { alpha: false })?.drawImage(sheet, x * width, y * height, w * width, h * height, 0, 0, c.width, c.height); }
      for (const [side, c] of [canvases.current.one, canvases.current.two].entries()) if (c) pictures.current?.live(side as Side, c);
      if (canvases.current.mix) pictures.current?.live('master', canvases.current.mix);
    };
    if (open) {
      let stopped = false;
      const off = window.studio?.mix?.onPreview(jpeg => { void createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' })).then(bitmap => { if (!stopped) paint(bitmap, bitmap.width, bitmap.height); bitmap.close(); }).catch(() => {}); });
      return () => { stopped = true; off?.(); };
    }
    const sheet = document.createElement('canvas');
    let mix: MixRenderer, frame = 0, drawn = 0, counted = performance.now();
    try { mix = new MixRenderer(sheet, () => mixSession.setFailed([mix.failure(0), mix.failure(1)])); } catch (error) { onError((error as Error).message); return; }
    mix.phases = mixSession.phases;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!mix.due(now)) return;
      const { set, blackout, guard } = mixSession.get();
      mix.setDeck(0, set.decks[0], mixSession.board(0)); mix.setDeck(1, set.decks[1], mixSession.board(1)); mix.setMaster(mixSession.master, mixSession.board('master'));
      mix.blackout = blackout; mix.flashGuard = guard;
      mix.draw({ ...mixSession.play, signals: mixSession.signals, externalTempo: mixSession.external }, now, 1280, 720);
      mix.sheetToCanvas(1280, 720); paint(sheet, sheet.width, sheet.height);
      mixSession.phases = mix.phases; drawn++;
      if (now - counted >= 1000) { setFps(Math.round(drawn * 1000 / (now - counted))); drawn = 0; counted = now; }
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); mix.dispose(); };
  }, [open, loaded]);
  return { refs, fps };
}

export default function MixPanel({ onError, fromCreate, addToShow }: { onError: (message: string) => void; /** Create's own composition as it is now. */ fromCreate(): Project; /** Puts a deck in the show as a look; says why it cannot. */ addToShow(project: Project): string | null }) {
  const { set, loaded, part, layers, open, blackout, guard, displays, failed, canUndo, canRedo, fps: outputFps } = useMix(), { sets, device } = useRack();
  const grouper = useRef(new EditGrouper()).current, [show, setShow] = useState<{ id: string; at: number } | null>(null), [oilFine, setOilFine] = useState(false);
  const pictures = useRef<PlayPictures | null>(null), [drawn, setDrawn] = useState<PlayPictures | null>(null), play = set.view === 'play';
  const { refs, fps: ownFps } = useMixPictures(open, loaded, pictures, onError), fps = open ? outputFps : ownFps;
  useEffect(() => { void mixSession.start(); mixSession.show(true); window.addEventListener('blur', mixSession.letGo); return () => { window.removeEventListener('blur', mixSession.letGo); mixSession.show(false); }; }, []);
  // Made once: going over to Edit and back does not start them again.
  useEffect(() => { if (play && !pictures.current) setDrawn(pictures.current = new PlayPictures()); }, [play]);
  useEffect(() => () => { pictures.current?.dispose(); pictures.current = null; }, []);
  const openEffect = (id: string) => setShow(now => ({ id, at: (now?.at ?? 0) + 1 }));
  const editMaster = useCallback((change: (l: Layer) => Layer, merge?: string) => { if (!mixSession.editMaster(change, merge)) onError(`The bank holds ${BANK} effects. Remove one to add another.`); }, [onError]);
  const master = useMemo(() => { const layer = mixSession.layerOf('master')!; return { layer, definitions: effectsDefinitions(layer) }; }, [set.effects]);

  const bank = effectsIn(master.layer, master.definitions, sets, false);

  // ---- the devices along the foot ----
  const side = part === 'master' ? null : part, deck = side === null ? null : set.decks[side], look = side === null ? master.layer : mixSession.layerOf(side);
  // As the hands of Play have it: what its settings show, and what a hand on one of them starts from.
  const layer = useHand(() => mixSession.shown(part));
  const definitions = useMemo(() => side === null && layer ? effectsDefinitions(layer) : layer ? visibleParameterDefinitions(layer) : [], [side, layer, master]);
  const edit = (change: (l: Layer) => Layer, step?: string) => { const merge = step ?? grouper.key(`rack-${part}`); if (side === null) editMaster(change, merge); else mixSession.editDeck(side, change, merge); };
  const fresh = () => {
    const { set } = mixSession.get(), id = layer?.id, now = side === null ? mixSession.shown('master') : mixSession.layerOf(side)?.id === id ? mixSession.shown(side) : set.decks[side]?.layers.find(l => l.id === id);
    return now ? { layer: now, definitions: side === null ? effectsDefinitions(now) : visibleParameterDefinitions(now), held: (d: ParameterDefinition) => !!now.modulations[d.key],
      edit: (change: (l: Layer) => Layer, merge?: string) => { if (side === null) editMaster(change, merge); else mixSession.editLayer(side, now.id, change, merge); } } : null;
  };
  const onStart = () => grouper.begin(), onEnd = () => grouper.end();
  usePublishTarget('mix', layer && { layer, definitions, locked: false, camera: side === null, fit: side === null ? fitMix : undefined, edit, onStart, onEnd, open: openEffect });
  const still = (d: ParameterDefinition) => !!layer?.modulations[d.key];
  const link = (shown: ParameterDefinition): ParamLinkApi | null => {
    const d = definitions.find(x => x.key === shown.key) ?? shown, own = layer && layerLink(layer, d.key);
    if (!layer || still(d) && !own || !reactable(d).ok) return null;
    return { target: `mix.${part}.${d.key}`, links: own ? [own] : [], engine: reactivity(), onStart: reactivity, onAdd: input => edit(l => setLayerLink(l, d.key, linkFor(newItemId('link'), input, d.key, ''))), onClear: () => edit(l => setLayerLink(l, d.key, null)) };
  };
  const extra = (d: ParameterDefinition) => still(d) ? <span className="map-animated" title="Animated in Create">animated</span> : null;
  const before: PanelSpec[] = side !== null && deck && deck.layers.length > 1 ? [{ id: 'layers', name: 'Layers', content: <Group title="Layer"><div className="map-layer-chips" role="group" aria-label="Layer">{deck.layers.map((l, i) =>
    <button key={l.id} className={`look-chip ${l === layer ? 'on' : ''}`} aria-pressed={l === layer} onClick={() => mixSession.selectLayer(side, i)}>{i + 1} · {l.name}</button>)}</div></Group> }] : [];
  const source: ReactNode = side !== null && deck && layer ? <LayerShapeControls locked={false} layer={layer} edit={edit} onStart={onStart} onEnd={onEnd} seed={deck.seed} duration={deck.duration} loopSeconds={loopSeconds(deck)} width={deck.width} height={deck.height}
    notify={text => onError(text)} oilFine={oilFine} setOilFine={setOilFine} paramExtra={extra} readOnly={still} /> : null;
  /** Play: the device that shows its every setting, and the effect last in hand on each deck. */
  const [whole, setWhole] = useState<DeviceId | null>(null), inHand = useRef<[DeviceId | null, DeviceId | null]>([null, null]), /** The two of the master's: one that comes takes the place of the one last in hand before. */ duo = useRef({ ids: [] as string[], last: 0 }), swapping = useSwapping();
  useEffect(() => { selectDevice('src'); setWhole(null); }, [part, layer?.id, play]);
  // After the line above: an effect touched on the other deck is what comes up, not that deck's instrument.
  useEffect(() => { if (show) { selectDevice(show.id); setWhole(now => now === show.id ? now : null); } }, [show]);

  // ---- Play's own foot ----
  const bankIds = bank.map(e => e.id), small = play && !!look && (side === null ? bank.length > 0 : !!boardList(look.kind, 'src')), board = useHand(() => mixSession.board(part));
  const [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null), width = useWindowWidth();
  const openWhole = (id: DeviceId | null) => { if (id) selectDevice(id); setWhole(id); };
  const act = (part: Part, change: (l: Layer) => Layer, merge?: string) => { if (part === 'master') editMaster(change, merge); else mixSession.editDeck(part, change, merge); };
  const deviceMenu = (part: Part, id: DeviceId, x: number, y: number) => {
    const look = mixSession.layerOf(part), effect = effectOf(id), side = part === 'master' ? 0 : part; if (!look) return;
    const list = boardList(look.kind, id)!, first = list.pads[0]?.[1], ids = [...effect ? [`${id}.in`] : [], ...first === undefined ? [] : [`${id}.${first}`], ...list.hits.map((_, n) => hitId(id, n))];
    setMenu({ x, y, label: effect?.label ?? look.name, entries: [...part === 'master' ? [{ kind: 'item' as const, label: `${mixSession.padIn(id) ? 'Take out' : 'Bring in'}${set.length ? ` over ${lengthName(set.length).toLowerCase()}` : ''}`, shortcut: `⇧${mixSession.bank().indexOf(id) + 1}`, onSelect: () => mixSession.pad(id) }] : effect && finishAmount(effect) ? [{ kind: 'item' as const, label: shareIn(look, id) ? 'Turn off' : 'Turn on', onSelect: () => mixSession.editDeck(side, l => flipShare(l, id)) }] : [],
      { kind: 'item', label: 'Every setting', onSelect: () => { mixSession.edit(part); setTimeout(() => openWhole(id)); } }, { kind: 'item', label: 'Back to look', onSelect: () => mixSession.home(part, id) },
      { kind: 'separator' }, ...hearEntries(part, ids, x),
      ...effect ? [{ kind: 'separator' as const }, { kind: 'item' as const, label: 'Replace', onSelect: () => { mixSession.edit(part); openEffect(id); browseEffects(); setSwapping(id); } }, { kind: 'item' as const, label: 'Remove', danger: true, onSelect: () => act(part, l => removeFinishEffect(l, effect, visibleParameterDefinitions(l))) }] : []] });
  };

  // ---- sound on Play's controls ----
  /** A press on a control puts the sound on it, until it is switched off. */
  const [putting, setPutting] = useState(false), [ear, setEar] = useState<{ part: Part; id: string; left: number; bottom: number } | null>(null), lastHeard = useRef('audio.bass'), meter = useMemo(() => new MeterStore(), []);
  const nameOf = (part: Part, id: string) => { const look = mixSession.shown(part)!, device = effectOf(id.split('.')[0])?.label ?? look.name; return { device, control: handName(look, id) }; };
  /** A link as it starts: far enough to be seen at once, and down where the hand is already at the top. On How much it is there only with the sound. */
  const newLink = (part: Part, id: string, input: string): Link => { const link = linkFor(newItemId('link'), input, '', ''), at = mixSession.board(part).to[id] ?? 0; return { ...link, amount: id.endsWith('.in') || isHit(id) ? 1 : at > .8 ? -.6 : .6 }; };
  const openEar = (part: Part, id: string, x: number) => {
    if (!heardBy(mixSession.layerOf(part)!, id)) { reactivity(); mixSession.hear(part, id, newLink(part, id, lastHeard.current)); }
    // Over the foot, as near the hand as it can be without covering the control or the mixer.
    const foot = document.querySelector('#foot')!.getBoundingClientRect(), mixer = document.querySelector('.mx-mixer')!.getBoundingClientRect(), last = window.innerWidth - 352;
    const left = [x + 96, x - 436, last, 12].find(at => at >= 12 && at <= last && (at + 340 < mixer.left || at > mixer.right) && (at + 340 < x - 40 || at > x + 40)) ?? 12;
    setEar({ part, id, left, bottom: window.innerHeight - foot.top + 6 });
  };
  const hearEntries = (part: Part, ids: readonly string[], x: number): MenuEntry[] => { const look = mixSession.shown(part)!; return ids.map(id => { const link = heardBy(look, id), can = canHear(look, id); return { kind: 'item' as const, label: `${nameOf(part, id).control} follows ${link ? signalLabel(link.input).toLowerCase() : 'sound'}`, checked: !!link?.on, disabled: !can && !link, title: can ? undefined : 'It starts again when it changes, so sound cannot move it', onSelect: () => openEar(part, id, x), onUntick: () => mixSession.hear(part, id, null) }; }); };
  const hearing = { on: putting, ask: (part: Part, ids: readonly string[], x: number, y: number, press: boolean) => {
    if (press && ids.length === 1 && canHear(mixSession.shown(part)!, ids[0])) { openEar(part, ids[0], x); return; }
    setMenu({ x, y, label: nameOf(part, ids[0]).device, entries: [...hearEntries(part, ids, x), ...press || ids.every(isHit) ? [] : [{ kind: 'separator' as const }, { kind: 'item' as const, label: 'Back to look', onSelect: () => mixSession.turn(part, Object.fromEntries(ids.map(id => [id, 0]))) }]] });
  } };
  useClickAway(ear !== null, '.pl-panel', () => setEar(null));
  useClickAway(putting && ear === null, '.mix-shell, #foot, .pl-panel', () => setPutting(false));
  // The foot stands outside this screen's own element.
  useEffect(() => { document.body.classList.toggle('pl-putting', putting); return () => document.body.classList.remove('pl-putting'); }, [putting]);
  useEffect(() => { if (!play) { setPutting(false); setEar(null); } }, [play]);
  const earLook = ear && mixSession.layerOf(ear.part), earLink = earLook && heardBy(earLook, ear.id);
  // Taken away by Undo, or gone with its effect.
  useEffect(() => { if (ear && !earLink) setEar(null); }, [ear, earLink]);
  useEffect(() => { if (earLink) lastHeard.current = earLink.input; }, [earLink?.input]);
  // The rack does these two where it is there.
  useEffect(() => {
    if (!small) return;
    const partAt = (x: number, y: number): Part | null => { const at = document.elementFromPoint(x, y); return at?.closest('#foot') ? part : at?.closest('.mx-mixer') ? 'master' : at?.closest('.mx-deck') ? Number(at.closest<HTMLElement>('.mx-deck')!.dataset.deck) - 1 as Side : null; };
    let to: Part | null = null;
    const mark = (next: Part | null) => { to = next; for (const el of document.querySelectorAll<HTMLElement>('.mx-deck, .mx-mixer')) el.classList.toggle('drop-over', next !== null && (el.dataset.deck ? Number(el.dataset.deck) - 1 : 'master') === next); };
    setRackDrop({ over: (_effect, x, y) => { mark(partAt(x, y)); return to !== null; }, leave: () => mark(null),
      drop: effect => { const at = to; mark(null); if (at === null) return; mixSession.edit(at); act(at, l => addFinishEffect(l, effect, visibleParameterDefinitions(l))); openEffect(effect.id); } });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && swapping) { e.preventDefault(); setSwapping(null); } };
    window.addEventListener('keydown', esc);
    return () => { mark(null); setRackDrop(null); window.removeEventListener('keydown', esc); };
  });

  // ---- the MIDImix ----
  const learning = useLearning() !== null, effects = layer ? effectsIn(layer, definitions, sets, !!source) : [], ids = rackIds(before, !!source, effects.map(e => e.id), false, []), at = ids.includes(device) ? device : mainOf(ids), played = playedOf(ids, at, before);
  if (side !== null && effects.some(e => e.id === at)) inHand.current[side] = at;
  if (side === null) {
    const { last } = duo.current, ids = duo.current.ids.filter(id => bankIds.includes(id)); ids.push(...bankIds.filter(id => !ids.includes(id)).slice(0, 2 - ids.length));
    const to = ids.includes(at) ? ids.indexOf(at) : bankIds.includes(at) ? ids.length < 2 ? 0 : 1 - last : last; if (bankIds.includes(at)) ids[to] = at;
    duo.current = { ids, last: to };
  }
  const second = side === null ? null : effects.find(e => e.id === inHand.current[side]) ?? effects[0], resting = atRest(board);
  const taken = useMemo(() => { const links = [...set.decks.flatMap(d => d?.layers ?? []), master.layer].flatMap(l => l.links ?? []).flatMap(l => l.on && l.input.startsWith('midi.cc.1.') ? [Number(l.input.slice(10))] : []); return links.length ? new Set(links) : NO_CONTROLS; }, [set.decks, master]);
  const knobs = () => layer && played ? chainKnobs({ layer, played, panels: before, effects, sets, edit, scope: String(part), instrument: !!source }) : Array(24).fill(null);
  useRackKnobs({ active: !learning, taken, ids, at, onStart, onEnd, read: knobs });
  useMixMidi(!learning, taken);
  useEffect(() => {
    const now = knobs().map(k => usableKnob(k, taken)), name = played && played !== 'src' ? effectOf(played)?.label ?? '' : layer?.name ?? '', title = `${side === null ? 'Master' : `Deck ${side + 1}`}${name ? ` · ${name}` : ''}`;
    publishFollow({ surface: 'mix', title, note: learning ? 'Knobs wait while a setting learns' : null, slots: now.map(knobSlot), kinds: Array(24).fill(null), values: now.map(k => k && k.value), texts: now.map(k => k && k.read),
      turn: Array(24).fill(null), waiting: Array(24).fill(false), pinned: Array(24).fill(false), faders: MIX_FADERS });
  });
  useEffect(() => () => { if (getFollow()?.surface === 'mix') publishFollow(null); }, []);

  const api = useRef({ toggleHold: mixSession.toggleHold, pad: (at: number) => { const id = mixSession.bank()[at]; if (id) mixSession.pad(id); }, edit: mixSession.edit, undo: mixSession.undo, redo: mixSession.redo }).current;
  useCommands(mixCommands(api), [api]);

  const deckProps = { grouper, sets, play, fromCreate, addToShow, onEffect: openEffect, onMenu: deviceMenu, onError }, inPlay = (device: DeviceId, name: string) => look && <DeviceInHand key={device} part={part} device={device} name={name} look={look} board={board} grouper={grouper} selected={at === device} onSelect={() => selectDevice(device)} onWhole={() => openWhole(device)} onMenu={(x, y) => deviceMenu(part, device, x, y)} />;
  const beside = small && whole && look ? handBeside({ part, device: whole, look, board, grouper }, width) : null;
  return <Pictures.Provider value={drawn}><Hearing.Provider value={hearing}><section className="live-shell cam-shell mix-shell" role="region" aria-label="Mix">
    <div className="ws-toolbar"><div className="live-actions cam-bar">
      <label className="live-inline">Display<select aria-label="Display" value={set.display ?? ''} disabled={open || !displays.length} onChange={e => mixSession.setDisplay(Number(e.target.value))}>
        {set.display !== null && !displays.some(d => d.id === set.display) && <option value={set.display}>Disconnected display</option>}
        {displays.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
      {open ? <button className="secondary-button" onClick={mixSession.closeOutput}>Close output</button>
        : <button className="primary-button" disabled={!displays.some(d => d.id === set.display)} title="Show the mix full screen on the chosen display" onClick={() => void mixSession.openOutput().then(refused => { if (refused) onError(refused); })}>Open output</button>}
      <label className="live-inline mx-quality"><select aria-label="Output quality" value={set.quality} onChange={e => mixSession.setQuality(Number(e.target.value) === 720 ? 720 : 1080)}><option value={1080}>1080p</option><option value={720}>720p, lighter</option></select></label>
      <FlashGuardButton on={guard} onChange={mixSession.setGuard} />
      {play && <><button className="text-button" disabled={resting} title="Every control of what is in hand glides back to the look as it was made. The effects stay as strong as they are" onClick={() => mixSession.home(part)}>Back to look</button>
        <button className="text-button" disabled={!Object.keys(board.to).length && !Object.keys(board.type).length} title="The look of what is in hand becomes what you see" onClick={() => mixSession.keep(part)}>Keep</button>
        <button className="text-button pl-put" aria-pressed={putting} title={putting ? 'Press a control to make it follow the sound · Esc' : 'Make controls follow the sound: press this, then a control'} onClick={() => setPutting(now => !now)}><Bars />Sound</button></>}
      <div className="mode-switch pl-view" role="group" aria-label="What the hands get">{([['play', 'Play', 'A few controls for each device, all at hand'], ['edit', 'Edit', 'Every device in the rack']] as const).map(([view, name, title]) => <button key={view} type="button" aria-pressed={set.view === view} title={title} onClick={() => mixSession.setView(view)}>{name}</button>)}</div>
      <button className="text-button mx-icon" aria-label="Undo" title="Undo · ⌘Z" disabled={!canUndo} onClick={mixSession.undo}><Icon name="undo" size={15} /></button>
      <button className="text-button mx-icon" aria-label="Redo" title="Redo · ⇧⌘Z" disabled={!canRedo} onClick={mixSession.redo}><Icon name="redo" size={15} /></button>
      <span className="live-fps" title="Frames per second">{fps ? `${fps} fps` : ''}</span>
    </div></div>
    <div className="mx-stage">
      <Deck side={0} picture={refs.one} project={set.decks[0]} layerIndex={layers[0]} failed={failed[0]} picked={part === 0} {...deckProps} />
      <div className="mx-centre">
        <header className="mx-out"><span>{open && !blackout ? 'Output' : 'Mix preview'}</span>{blackout && <b>Blackout</b>}
          <label className="rl-row rl-choice" title="What the crossfader does between the decks"><output>{BLENDS[set.style].label}</output><select aria-label="Blend" value={set.style} onChange={e => mixSession.setStyle(e.target.value as BlendStyle)}>{Object.entries(BLENDS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label className="rl-row rl-choice" title="How long the master effects take to come in and leave"><output>{`Effects ${lengthName(set.length).toLowerCase()}`}</output><select aria-label="Effects length" value={set.length} onChange={e => mixSession.setLength(Number(e.target.value))}>{LENGTHS.map(n => <option key={n} value={n}>{lengthName(n)}</option>)}</select></label></header>
        <div className="mx-program"><canvas ref={refs.mix} width={1280} height={720} aria-label="The mix" /></div>
        <Mixer length={set.length} follow={set.follow} picked={part === 'master'}>
          {play ? bank.map(effect => <MasterPlace key={effect.id} effect={effect} look={master.layer} chosen={part === 'master' && at === effect.id} grouper={grouper} onOpen={() => { mixSession.edit('master'); openEffect(effect.id); }} onMenu={(x, y) => deviceMenu('master', effect.id, x, y)} />) : bank.map((effect, at) => <Pad key={effect.id} at={at} effect={effect} layer={master.layer} definitions={master.definitions} length={set.length} edit={editMaster} grouper={grouper} onOpen={id => { mixSession.edit('master'); openEffect(id); }} />)}
          {bank.length < BANK && <button type="button" className="mx-add" onClick={() => { mixSession.edit('master'); browseEffects(); }}><Icon name="plus" size={13} />Effect</button>}
        </Mixer>
      </div>
      <Deck side={1} picture={refs.two} project={set.decks[1]} layerIndex={layers[1]} failed={failed[1]} picked={part === 1} {...deckProps} />
    </div>
    <Foot>{small && !whole ? <section className="rl-rack pl-foot" aria-label="Devices" id="device-rack">{side === null ? duo.current.ids.map(id => inPlay(id, effectOf(id)!.label)) : <>{inPlay('src', look!.name)}{second && inPlay(second.id, second.label)}</>}</section> : layer ? <ParamLinks.Provider value={link}><DeviceRack lead={small && whole ? { id: whole, node: beside?.node ?? null, width: beside?.width ?? 0, open: openWhole } : undefined} place="mix" scope={`${part} ${layer.id}`} layer={layer} definitions={definitions} loopSeconds={deck ? loopSeconds(deck) : EFFECTS_LOOP} hasLayerBelow={!!deck && visibleBelow(deck.layers, layer.id)}
      edit={edit} fresh={fresh} onStart={onStart} onEnd={onEnd} source={source} panels={null} before={before} extra={extra} readOnly={still} show={show} /></ParamLinks.Provider>
      : <div className="rl-rack mx-empty">Deck {Number(side) + 1} is empty. Pick a look in the library.</div>}</Foot>
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} />}
    {ear && earLink && <section className="rk-panel pl-panel" style={{ left: ear.left, bottom: ear.bottom }} aria-label={`${nameOf(ear.part, ear.id).control} follows sound`}><header><strong>{nameOf(ear.part, ear.id).control}</strong><span>{nameOf(ear.part, ear.id).device}</span><button type="button" className="rk-icon" aria-label="Close" title="Close" onClick={() => setEar(null)}><Icon name="close" size={13} /></button></header>
      <SoundStrip key={`${ear.part} ${ear.id}`} label={nameOf(ear.part, ear.id).control} midi={false} link={earLink} engine={reactivity()} meter={meter} onEngine={reactivity} make={input => ({ ...newLink(ear.part, ear.id, input), id: earLink.id, amount: earLink.amount })} onStart={onStart} onEnd={onEnd} onChange={link => mixSession.hear(ear.part, ear.id, link, grouper.key('ear'))} /></section>}
  </section></Hearing.Provider></Pictures.Provider>;
}

/** A place of the bank: read here, so a hand on the master draws no deck again. */
function MasterPlace(props: Omit<Parameters<typeof EffectPlace>[0], 'part' | 'board'>) { return <EffectPlace part="master" board={useHand(() => mixSession.board('master'))} {...props} />; }

interface DeckProps { side: Side; play: boolean; onMenu(side: Part, device: DeviceId, x: number, y: number): void; picture(el: HTMLCanvasElement | null): void; project: Project | null; layerIndex: number; failed: string | null; picked: boolean; grouper: EditGrouper; sets: DialSets; fromCreate(): Project; addToShow(project: Project): string | null; onEffect(id: string): void; onError(message: string): void }
function Deck({ side, play, onMenu, picture, project, layerIndex, failed, picked, grouper, sets, fromCreate, addToShow, onEffect, onError }: DeckProps) {
  const style = mixSession.get().set.style, live = useHand(() => onAir(mixSession.hands(), side, style)), share = useHand(() => shareOf(mixSession.hands(), side, style)), dragging = useLookDrag();
  const [over, setOver] = useState(false), [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const layer = project?.layers[Math.min(layerIndex, project.layers.length - 1)], definitions = useMemo(() => layer ? visibleParameterDefinitions(layer) : [], [layer]), effects = layer ? effectsIn(layer, definitions, sets, true) : [], board = useHand(() => mixSession.board(side));
  const edit = (change: (l: Layer) => Layer, merge?: string) => mixSession.editDeck(side, change, merge), pick = () => { mixSession.edit(side); selectDevice('src'); }, { device } = useRack(), name = project?.name ?? 'Empty';
  const takes = (e: ReactDragEvent) => { if (!carriesLook(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); };
  const entries = (): MenuEntry[] => [
    { kind: 'item', label: 'Vary', disabled: !layer, onSelect: () => { const seed = crypto.getRandomValues(new Uint32Array(1))[0]; edit(l => varyLayer(l, .65, { palette: false, structure: false, motion: false, material: false }, seed)); } },
    { kind: 'item', label: 'Bring in from Create', onSelect: () => { mixSession.load(fromCreate(), side); } },
    { kind: 'item', label: `Copy to deck ${side ? 1 : 2}`, disabled: !project, onSelect: () => { mixSession.load(mixSession.shownDeck(side), side ? 0 : 1, true); } },
    { kind: 'item', label: 'Add to show', disabled: !project, onSelect: () => { const seen = mixSession.shownDeck(side), refused = seen && addToShow(seen); if (refused) onError(refused); } },
    ...play && project && project.layers.length > 1 ? [{ kind: 'separator' as const }, ...project.layers.map((l, i) => ({ kind: 'item' as const, label: `${i + 1} · ${l.name}`, checked: l === layer, onSelect: () => mixSession.selectLayer(side, i) }))] : [],
    ...play ? [{ kind: 'separator' as const }, { kind: 'item' as const, label: 'Every effect to 0', disabled: !effects.some(e => finishAmount(e) && layer && shareIn(layer, e.id)), onSelect: () => edit(l => effects.reduce((to, e) => withShare(to, e.id, 0), l)) },
      { kind: 'item' as const, label: 'Remove every effect', danger: true, disabled: !effects.length, onSelect: () => edit(l => effects.reduce((to, e) => removeFinishEffect(to, e, definitions), l)) }] : [],
    { kind: 'separator' }, { kind: 'item', label: 'Clear', danger: true, disabled: !project, onSelect: () => { mixSession.load(null, side); } }];
  // Add must never create a third row that steals height from eight playable pads.
  const full = play && effects.length >= PLACES, across = (rows: number) => Math.min(6, Math.max(4, Math.ceil(effects.length / rows)));
  const add = () => { mixSession.edit(side); browseEffects(); };
  return <section className={`mx-deck${picked ? ' picked' : ''}${live ? ' live' : ''}${dragging ? ' drop-ok' : ''}${dragging && over ? ' drop-over' : ''}`} data-deck={side + 1} style={{ '--share': share } as CSSProperties} aria-label={`Deck ${side + 1}`} onDragEnter={takes} onDragOver={takes}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={e => { if (!carriesLook(e)) return; e.preventDefault(); setOver(false); loadLook(e.dataTransfer.getData(LOOK_DRAG), side); }}>
    <header><button type="button" className="mx-name" aria-pressed={picked} title={`${name} · its devices below · ${side + 1}`} onClick={pick}><b>{side + 1}</b><span>{name}</span></button>
      {layer && full && <button type="button" className="mx-more mx-add" aria-label={`Add effect to deck ${side + 1}`} title="Add effect" onClick={add}><Icon name="plus" size={16} /></button>}
      <button type="button" className="mx-more" aria-label={`Deck ${side + 1} menu`} aria-haspopup="menu" title="Vary, copy, clear" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); setMenu({ x: box.left, y: box.bottom }); }}><Icon name="more" size={15} /></button></header>
    <button type="button" className="mx-picture" tabIndex={-1} aria-hidden="true" onClick={pick}><canvas ref={picture} width={1280} height={720} /></button>
    <span className="mx-share" aria-hidden="true" title="How much of this deck is in the output" />
    {failed && <p className="mx-failed" role="alert" title={failed}>This look could not be drawn</p>}
    <div className="mx-channel">
      <div className={`mx-knobs${play ? ' pl-places' : ''}${effects.length > PLACES ? ' many' : ''}`} role="group" aria-label={`Effects on deck ${side + 1}`} style={{ '--across': across(2), '--across-three': across(3) } as CSSProperties}>
        {layer && play ? effects.map(e => <EffectPlace key={e.id} part={side} effect={e} look={layer} board={board} chosen={picked && device === e.id} grouper={grouper} onOpen={() => { mixSession.edit(side); onEffect(e.id); }} onMenu={(x, y) => onMenu(side, e.id, x, y)} />)
          : layer && effects.map(e => <EffectKnob key={e.id} effect={e} layer={layer} definitions={definitions} chosen={picked && device === e.id} edit={edit} grouper={grouper} onOpen={() => { mixSession.edit(side); onEffect(e.id); }} />)}
        {layer && !full && <button type="button" className="mx-add" onClick={add}><span className="mx-ring"><Icon name="plus" size={16} /></span>Effect</button>}
        {Array.from({ length: Math.max(0, PLACES - effects.length - 1) }, (_, i) => <div key={i} className="mx-place"><KnobArc at={0} /></div>)}</div>
      <Strip side={side} grouper={grouper} /></div>
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={`Deck ${side + 1}`} entries={entries()} onClose={() => setMenu(null)} />}
  </section>;
}

function Mixer({ length, follow, picked, children }: { length: number; follow: boolean; picked: boolean; children: ReactNode }) {
  const grip = useHand(() => mixSession.hands().grip), holding = useHand(mixSession.holding);
  return <div className={`mx-mixer${picked ? ' picked' : ''}`} role="group" aria-label="Mixer">
    <div className="mx-line mx-cross"><Fader /></div>
    <div className="mx-master">
      <button type="button" className="mx-name" aria-pressed={picked} title="The effects over both decks · their devices below · 3" onClick={() => mixSession.edit('master')}><span>Master</span></button>
      <div className="mx-line mx-hold"><Bar d={HOLD} label="Hold" value={grip} usual={1} title="How hard the effects that are in hold the mix, all together. At 0 they leave no trace" onChange={n => mixSession.setHands({ grip: n })} />
          <button type="button" className="mx-go" aria-pressed={follow} title="The effects rise as the decks cross and are gone at both ends of the fader" onClick={() => mixSession.setFollow(!follow)}>With fader</button>
          <button type="button" className="mx-go" aria-pressed={holding} title={`${holding ? 'Every effect that is in lets go' : 'The effects take hold'} in ${lengthName(length).toLowerCase()} · H`} onClick={mixSession.toggleHold}>{holding ? 'Let go' : 'Take hold'}</button></div>
    </div>
    <div className="mx-bank" role="group" aria-label="Effects over both decks">{children}</div>
  </div>;
}

/** How wide the crossfader's knob is. */
const KNOB = 52;
function Fader() {
  const at = useHand(() => mixSession.hands().fader);
  return <div className="mx-fader" style={{ '--at': at, '--knob': `${KNOB}px` } as CSSProperties}><b data-deck="1" aria-hidden="true">1</b><span className="mx-slot"><i aria-hidden="true" />
    <input type="range" data-knob={KNOB} min={0} max={1} step={.001} value={at} aria-label="Crossfader" aria-valuetext={`${Math.round(at * 100)}% deck 2`} title="Deck 1 to deck 2" onChange={e => mixSession.setHands({ fader: e.currentTarget.valueAsNumber })} /></span><b data-deck="2" aria-hidden="true">2</b></div>;
}
