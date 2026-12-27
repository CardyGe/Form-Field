import { FlashGuardButton } from './FlashGuardButton';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LiveCheck, LiveLookControls, LiveReactSection, Slider, liveAccent, liveLinks } from './LiveLookControls';
import { EffectsOn, useLiveRack } from './LiveEffects';
import { usePublishTarget } from './effects-store';
import { usePublishLooks } from './shell/CameraLooks';
import { lookDials } from './look-dials';
import { Foot } from './rack/Foot';
import { DeviceRack, effectsIn, mainOf, playedOf, rackIds } from './rack/DeviceRack';
import type { PanelSpec, PlainDial } from './rack/PanelDevice';
import { useRack } from './rack/rack-store';
import { chainKnobs, knobSlot, usableKnob, useRackKnobs } from './useRackKnobs';
import { getFollow, publishFollow } from './midi-follow-store';
import { useLearning } from './react-learn';
import { effectOf } from '../rack/dials';
import { EFFECTS_LOOP, defaultEffects } from '../live/effects';
import { useLive } from './useLive';
import { useFlashGuardStatus } from './shell/StatusLine';
import { statusStore } from './shell/status-store';
import { InstallationControls } from './InstallationControls';
import WallCornersOverlay from './WallCornersOverlay';
import { IGNORE_STILL, LOOK_LABELS, type LookKind, NOISE_FLOOR, REVERSE_GAP, SENSITIVITY, usesPeople, type Box, type LiveSettings } from '../live/settings';
import type { PeopleStatus } from '../live/MaskProvider';

const TEST = '__test', FILE = '__file', PLAIN = 'color-mix(in oklab, var(--ff-text) 82%, var(--ff-panel))', OPENING = ['look', 'source', 'output', 'sound'];
const nothing = () => {};
function peopleLine(status: PeopleStatus | null): string {
  if (!status) return '';
  if (status.state === 'loading') return 'Finding people…';
  if (status.state === 'failed') return `People not found: ${status.reason}`;
  if (status.state === 'behind') return 'People finding is behind';
  return `People finding running${status.ms ? ` · ${Math.round(status.ms)} ms a frame` : ''}`;
}
const CAMERA_OFF = 'Camera access is off. Allow Form & Field in System Settings › Privacy & Security › Camera, then reopen the app.';

/** The Live screen (Camera, in the top bar). Its action row is the workspace toolbar under the app's one top bar. */
export default function LivePanel({ onError }: { onError: (message: string) => void }) {
  const live = useLive(onError), s = live.settings, fileInput = useRef<HTMLInputElement>(null);
  const state = live.sourceState, refused = live.access === 'refused' || state.status === 'refused';
  const set = (change: Partial<LiveSettings>) => live.update(v => ({ ...v, ...change }));
  const setBox = (side: keyof Box, value: number) => live.update(v => {
    // Keep at least a tenth of the view between opposite sides.
    const box = { ...v.box, [side]: value }, gap = .1;
    if (side === 'left') box.left = Math.min(value, box.right - gap); if (side === 'right') box.right = Math.max(value, box.left + gap);
    if (side === 'bottom') box.bottom = Math.min(value, box.top - gap); if (side === 'top') box.top = Math.max(value, box.bottom + gap);
    return { ...v, box };
  });
  const sourceValue = s.source.kind === 'test' ? TEST : s.source.kind === 'file' ? FILE : s.source.deviceId ?? '';
  const sourceStatus = s.source.kind === 'camera' && refused ? CAMERA_OFF
    : state.status === 'running' ? `${s.source.kind === 'camera' ? 'Camera running' : 'Playing'} · ${state.label}`
    : state.status === 'starting' ? 'Starting…'
    : state.status === 'none' ? 'No camera was found. Connect one, or use a video file or the test pattern.'
    : state.status === 'lost' ? 'Camera disconnected. Reconnect it or choose another source.'
    : state.status === 'error' ? state.message : '';
  const status = live.outputOpen ? ['Showing on the output', sourceStatus].filter(Boolean).join(' · ') : sourceStatus;
  const signal = s.look === 'signal', smoke = s.look === 'smoke', people = live.people;
  const peopleStatus = peopleLine(people.status);
  const findingPeople = usesPeople(s);
  const roomMissing = findingPeople && s.people.useEmptyRoom && !people.roomCaptured;
  const setPeople = (change: Partial<LiveSettings['people']>) => live.update(v => ({ ...v, people: { ...v.people, ...change } }));
  // Sound and MIDI: links live in the settings, so they are saved with them and reach the artwork window.
  const links = liveLinks(s, live.update, live.engine, live.startEngine, onError);
  const { reactFor } = links;
  const [show, setShow] = useState<{ id: string; at: number } | null>(null), open = (id: string) => setShow(now => ({ id, at: (now?.at ?? 0) + 1 }));
  const rack = useLiveRack({ s, update: live.update, engine: live.engine, onStart: live.startEngine, onError, audition: live.outputOpen ? undefined : live.audition });
  usePublishTarget('camera', { ...rack.target, onStart: nothing, onEnd: nothing, open });
  // Meridian's flash limiter follows the Output guard; the status line says off while the guard is off or the limiter cannot run.
  useFlashGuardStatus(s.look === 'meridian' ? live.flashGuard && !live.meridian?.limiterError : null);
  // Camera's everyday status in the status line: the source, and whether the output shows it.
  const note = `${status || 'Ready'} · ${LOOK_LABELS[s.look]}`;
  useEffect(() => { statusStore.setNote(note); return () => statusStore.setNote(null); }, [note]);

  const statusTone = refused || ['none', 'lost', 'error'].includes(state.status) ? 'warn' : state.status === 'running' ? 'ok' : 'wait';
  const peopleTone = people.status?.state === 'failed' || people.status?.state === 'behind' ? 'warn' : people.status?.state === 'running' ? 'ok' : 'wait';
  const boxStyle = { left: `${s.box.left * 100}%`, bottom: `${s.box.bottom * 100}%`, width: `${(s.box.right - s.box.left) * 100}%`, height: `${(s.box.top - s.box.bottom) * 100}%` };
  const setReverse = (change: Partial<LiveSettings['reverse']>) => live.update(v => ({ ...v, reverse: { ...v.reverse, ...change } }));
  const cornering = live.view === 'wall' && !live.outputOpen && s.reverse.on;
  const wallLine = live.wallSearch === 'searching' ? 'Finding the wall… keep people out of the picture'
    : live.wallSearch === 'dim' ? 'The camera did not see the picture light up. Point it at the wall, or set the corners by hand.'
    : live.wallSearch === 'cut' ? 'The camera cannot see the whole picture. Move it back, or set the corners by hand.'
    : live.wallSearch === 'shape' ? 'Something is in the way of the picture. Clear the wall and try again, or set the corners by hand.'
    : s.reverse.wall ? 'Lined up with the wall' : 'Not lined up with the wall yet';
  const chooseLook = (look: LookKind) => { live.setView('art'); set({ look }); };
  usePublishLooks(s.look, chooseLook);

  // What needs the operator is in the toolbar, whichever devices are open.
  const meridian = s.look === 'meridian' ? live.meridian : null;
  const warning = statusTone === 'warn' ? status
    : meridian?.limiterError ? `Flash limiter is not running (${meridian.limiterError}). Only the artwork window's basic whole-picture limiter is holding back flashes: keep strobing moves off.`
    : meridian?.status.startsWith('Movement only') ? 'People are being found from movement alone. Keep the projection and moving lights out of the camera’s view; Throw and Release wait until people are found.'
    : meridian?.status.startsWith('Camera lost') ? meridian.status
    : meridian && live.installationWaiting || null;
  const moving = (target: string) => s.links.some(l => l.on && l.mode === 'control' && l.target === target);
  const side = (key: keyof Box, label: string, reset: number): PlainDial => ({ key, label, value: s.box[key], min: 0, max: 1, step: .01, reset, set: v => setBox(key, v) });
  const countsStill = findingPeople && !s.reverse.on && (smoke || (signal && !s.signal.keepStill));
  const before: PanelSpec[] = [{ id: 'source', name: 'Camera', accent: PLAIN,
    dials: [{ key: 'sensitivity', label: 'Sensitivity', value: s.sensitivity, min: SENSITIVITY.min, max: SENSITIVITY.max, step: .05, reset: SENSITIVITY.default, moving: moving('live.sensitivity'), set: sensitivity => set({ sensitivity }) },
      { key: 'noiseFloor', label: 'Noise floor', value: s.noiseFloor, min: NOISE_FLOOR.min, max: NOISE_FLOOR.max, step: .005, reset: NOISE_FLOOR.default, set: noiseFloor => set({ noiseFloor }) },
      side('left', 'Area left', 0), side('right', 'Area right', 1), side('bottom', 'Area bottom', 0), side('top', 'Area top', 1)],
    content: <>
        <section className="rk-sec" aria-label="Source">
          <label className="map-field">Source<select aria-label="Source" value={sourceValue} disabled={live.outputOpen && s.source.kind === 'file'} onChange={e => {
            const value = e.target.value;
            if (value === FILE) fileInput.current?.click();
            else live.update(v => ({ ...v, source: value === TEST ? { kind: 'test', deviceId: v.source.deviceId } : { kind: 'camera', deviceId: value || null } }));
          }}>
            {!live.cameras.length && <option value="">Camera</option>}
            {live.cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label}</option>)}
            {s.source.kind === 'camera' && s.source.deviceId && !live.cameras.some(c => c.deviceId === s.source.deviceId) && <option value={s.source.deviceId}>Saved camera</option>}
            <option value={TEST}>Test pattern</option>
            {s.source.kind === 'file' && <option value={FILE}>{live.file?.name ?? 'Video file'}</option>}
          </select></label>
          <input ref={fileInput} hidden type="file" accept="video/*" onChange={e => { const chosen = e.target.files?.[0]; if (chosen) live.chooseFile(chosen); e.target.value = ''; }} />
          <p className="live-status cam-status" data-tone={statusTone} data-help={status} role="status">{status}</p>
          <div className="map-toggles">
            <button className="text-button" aria-label="Use a video file" disabled={live.outputOpen} onClick={() => fileInput.current?.click()}>Video file…</button>
            {s.source.kind === 'camera' && ['lost', 'none', 'error'].includes(state.status) && <button className="text-button" aria-label="Try the camera again" onClick={live.retry}>Try again</button>}
          </div>
          {!(s.reverse.on && s.reverse.wall) && <LiveCheck help="On when the camera faces the people"><input aria-label="Mirror" type="checkbox" checked={s.mirror} onChange={e => set({ mirror: e.target.checked })} />Mirror</LiveCheck>}
          <LiveCheck help="For a camera and projector behind people, facing the wall. The picture grows out of them and never lands on them. Opening the output takes the wall dark, then white, for a moment to line up: keep people out of the picture until it has."><input aria-label="Reverse" type="checkbox" checked={s.reverse.on} onChange={e => { if (live.view === 'wall') live.setView('art'); setReverse({ on: e.target.checked }); }} />Reverse</LiveCheck>
          {s.reverse.on && <>
            <Slider label="Gap" value={s.reverse.gap} min={REVERSE_GAP.min} max={REVERSE_GAP.max} step={.005} reset={REVERSE_GAP.default} onChange={gap => setReverse({ gap })} />
            <p className="live-status cam-status" data-tone={live.wallSearch && live.wallSearch !== 'searching' ? 'warn' : s.reverse.wall && !live.wallSearch ? 'ok' : 'wait'} role="status">{wallLine}</p>
            <div className="map-toggles">
              <button className="text-button" disabled={!live.outputOpen || live.wallSearch === 'searching' || live.blackout || s.source.kind !== 'camera'} title={live.outputOpen ? 'The wall goes dark, then white, for about three seconds. Keep people out of the picture; if a hole stays in it, find the wall again.' : 'Open the output first'} onClick={live.findWall}>Find the wall</button>
              <button className="text-button" aria-label={cornering ? 'Done' : 'Set corners by hand'} aria-pressed={cornering} disabled={live.outputOpen} title={live.outputOpen ? 'Close the output to set the corners by hand' : 'Drag the four corners onto the picture on the wall'} onClick={() => { live.clearWallSearch(); live.setView(cornering ? 'art' : 'wall'); }}>{cornering ? 'Done' : 'Set corners'}</button>
              {s.reverse.wall && <button className="text-button" onClick={() => { live.clearWallSearch(); setReverse({ wall: null }); }}>Reset corners</button>}
            </div>
          </>}
        </section>
        <section className="rk-sec" aria-label="Tracking"><h4>Tracking</h4>
          <Slider label="Sensitivity" value={s.sensitivity} min={SENSITIVITY.min} max={SENSITIVITY.max} step={.05} reset={SENSITIVITY.default} onChange={sensitivity => set({ sensitivity })} react={reactFor('live.sensitivity')} />
          <Slider label="Camera noise floor" short="Noise floor" value={s.noiseFloor} min={NOISE_FLOOR.min} max={NOISE_FLOOR.max} step={.005} reset={NOISE_FLOOR.default} onChange={noiseFloor => set({ noiseFloor })} />
          <LiveCheck help={live.outputOpen ? 'Close the output to adjust tracking.' : 'Camera with movement drawn over it. Only ever shown here.'}><input aria-label="Show tracking" type="checkbox" disabled={live.outputOpen} checked={live.view === 'tracking'} onChange={e => live.setView(e.target.checked ? 'tracking' : 'art')} />Show tracking</LiveCheck>
        </section>
        {findingPeople && <section className="rk-sec" aria-label="Finding people"><h4>Finding people</h4>
          <LiveCheck help={live.outputOpen ? 'Close the output to adjust tracking.' : 'Blue is a person; pink is their outline. Only ever shown here.'}><input aria-label="Show people" type="checkbox" disabled={live.outputOpen} checked={live.view === 'people'} onChange={e => live.setView(e.target.checked ? 'people' : 'art')} />Show people</LiveCheck>
          {countsStill && s.people.ignoreStillSeconds !== null && <Slider label="Ignore still objects" value={s.people.ignoreStillSeconds} min={IGNORE_STILL.min} max={IGNORE_STILL.max} step={1} reset={IGNORE_STILL.default} unit=" s" onChange={v => setPeople({ ignoreStillSeconds: v })} />}
          {countsStill && <LiveCheck help="Off: anything the camera thinks is a person counts, even a poster."><input aria-label="Ignore still objects off" type="checkbox" checked={s.people.ignoreStillSeconds === null} onChange={e => setPeople({ ignoreStillSeconds: e.target.checked ? null : IGNORE_STILL.default })} />Count still objects too</LiveCheck>}
          {!s.reverse.on && <><LiveCheck help="Only counts what differs from the empty room. Needs a fixed camera and steady light."><input aria-label="Use empty room" type="checkbox" checked={s.people.useEmptyRoom} onChange={e => setPeople({ useEmptyRoom: e.target.checked })} />Use empty room</LiveCheck>
          {s.people.useEmptyRoom && <div className="map-toggles"><button className="text-button" onClick={live.captureRoom}>Capture empty room</button></div>}</>}
          {peopleStatus && <p className="live-status cam-status" data-tone={peopleTone} data-help={peopleStatus} role="status">{peopleStatus}</p>}
          {roomMissing && !s.reverse.on && <p className="live-status cam-status" data-tone="warn">Capture the empty room again</p>}
        </section>}
        <section className="rk-sec cam-area rk-extra" role="group" aria-label="Interaction area"><h4>Interaction area</h4>
            <div className="cam-area-box" aria-hidden="true"><i style={boxStyle} /></div>
            <Slider label="Area left" short="Left" value={s.box.left} min={0} max={1} step={.01} reset={0} onChange={v => setBox('left', v)} />
            <Slider label="Area right" short="Right" value={s.box.right} min={0} max={1} step={.01} reset={1} onChange={v => setBox('right', v)} />
            <Slider label="Area bottom" short="Bottom" value={s.box.bottom} min={0} max={1} step={.01} reset={0} onChange={v => setBox('bottom', v)} />
            <Slider label="Area top" short="Top" value={s.box.top} min={0} max={1} step={.01} reset={1} onChange={v => setBox('top', v)} />
        </section>
    </> },
    { id: 'look', name: LOOK_LABELS[s.look], accent: liveAccent(s), dials: lookDials(s, live.update), content: <>
      {meridian && <section className="rk-sec" aria-label="Meridian status">
        <p className="react-status" role="status">{meridian.status}</p>
        {meridian.limiterOn && <p className="react-status">Flash limiter on</p>}
        {meridian.qualityReduced && <p className="react-status" role="status" title="Less bloom, tearing or small detail, to keep the output smooth. Lines stay sharp and the flash limiter is unchanged. It comes back after a few calm seconds.">Quality reduced</p>}</section>}
      <LiveLookControls s={s} update={live.update} reactFor={reactFor} onView={() => live.setView('art')} onClear={live.clear} midimix={live.midimix} /></> }];
  const after: PanelSpec[] = [{ id: 'sound', name: s.links.length ? `Sound ${s.links.length}` : 'Sound', accent: PLAIN, content: <section className="rk-sec" aria-label="Sound and MIDI"><LiveReactSection s={s} links={links} engine={live.engine} /></section> },
    { id: 'output', name: 'Output', accent: PLAIN, content: <>
      <section className="rk-sec" aria-label="Output">
        <label className="map-field">Quality<select aria-label="Output quality" value={s.quality} onChange={e => set({ quality: Number(e.target.value) === 720 ? 720 : 1080 })}><option value={1080}>1080p</option><option value={720}>720p, lighter</option></select></label>
        <EffectsOn s={s} update={live.update} /></section>
      {s.look === 'meridian' && <InstallationControls surface="live" display={s.display} />}</> }];

  // The MIDImix plays the device that is chosen, as in Create and Map.
  const { device, sets } = useRack(), learning = useLearning() !== null, panels = [...before, ...after], effects = effectsIn(rack.layer, rack.definitions, sets, false);
  const ids = rackIds(before, false, effects.map(e => e.id), false, after), at = ids.includes(device) ? device : mainOf(ids), played = playedOf(ids, at, panels)!, nameOf = (id: string) => panels.find(p => p.id === id)?.name ?? effectOf(id)?.label ?? '';
  const taken = useMemo(() => new Set(s.links.flatMap(l => l.on && l.input.startsWith('midi.cc.1.') ? [Number(l.input.slice(10))] : [])), [s.links]);
  const knobs = () => chainKnobs({ layer: rack.layer, played, panels, effects, sets, edit: rack.edit, scope: s.look, instrument: false });
  useRackKnobs({ active: live.ready && !learning, taken, ids, at, onStart: nothing, onEnd: nothing, read: knobs });
  useEffect(() => {
    const now = knobs().map(k => usableKnob(k, taken)), title = nameOf(played);
    publishFollow({ surface: 'camera', title, note: learning ? 'Knobs wait while a setting learns' : null, rows: [title, 'More', 'Effect amounts'], slots: now.map(knobSlot), kinds: Array(24).fill(null), values: now.map(k => k && k.value), texts: now.map(k => k && k.read),
      turn: Array(24).fill(null), waiting: Array(24).fill(false), pinned: Array(24).fill(false), faders: [] });
  });
  useEffect(() => () => { if (getFollow()?.surface === 'camera') publishFollow(null); }, []);

  return <section className="live-shell cam-shell" role="region" aria-label="Live">
    <div className="ws-toolbar"><div className="live-actions cam-bar">
      <label className="live-inline">Display<select aria-label="Display" value={s.display ?? ''} disabled={live.outputOpen || !live.displays.length} onChange={e => set({ display: Number(e.target.value) })}>
        {s.display !== null && !live.displays.some(d => d.id === s.display) && <option value={s.display}>Disconnected display</option>}
        {live.displays.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
      {live.outputOpen ? <button className="secondary-button" onClick={live.closeOutput}>Close output</button>
        : <button className="primary-button" disabled={!live.desktop || !live.displays.some(d => d.id === s.display) || s.source.kind === 'file'} title={s.source.kind === 'file' ? 'Video files play in this preview only. Choose a camera or the test pattern to open the output.' : 'Show the artwork full screen on the chosen display · Close output takes it down'} onClick={() => void live.openOutput()}>Open output</button>}
      <button className="text-button" onClick={live.clear}>Clear</button>
      <i className="cam-sep" aria-hidden="true" />
      <FlashGuardButton on={live.flashGuard} onChange={live.setFlashGuard} />
      {warning && <span className="map-status-alert" role="alert" title={warning}>{warning}</span>}
      <span className="live-fps" title="Frames per second">{live.fps ? `${Math.round(live.fps)} fps` : ''}</span>
    </div></div>
    <div className="live-stage">
        <div className="cam-frame">
          {live.outputOpen ? (live.preview ? <img alt="Output preview" src={live.preview} /> : <p className="live-status">Waiting for the output…</p>)
            : <canvas aria-label="Live preview" ref={live.setCanvas} />}
          {cornering && <WallCornersOverlay corners={s.reverse.wall} onChange={wall => setReverse({ wall })} />}
        </div>
    </div>
    <Foot>{rack.wrap(<DeviceRack place="camera" scope={s.look} layer={rack.layer} definitions={rack.definitions} loopSeconds={EFFECTS_LOOP} hasLayerBelow={false} edit={rack.edit} onStart={nothing} onEnd={nothing} source={null} panels={null} before={before} after={after} opening={OPENING}
      extra={rack.extra} readOnly={rack.readOnly} show={show} onCompare={live.outputOpen ? undefined : on => live.audition(on ? { ...defaultEffects(), on: s.effects.on } : null)} />)}</Foot>
  </section>;
}
