import { FlashGuardButton } from './FlashGuardButton';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LiveCheck, LiveLookControls, LiveReactSection, Slider, liveAccent, liveLinks } from './LiveLookControls';
import { LiveEffectsRack, useLiveRack } from './LiveEffects';
import { onEffectsShown } from './effects-store';
import { useLive } from './useLive';
import { useFlashGuardStatus } from './shell/StatusLine';
import { statusStore } from './shell/status-store';
import { InstallationControls } from './InstallationControls';
import WallCornersOverlay from './WallCornersOverlay';
import { LOOK_THUMBS } from './look-thumbs';
import { IGNORE_STILL, LOOK_LABELS, type LookKind, NOISE_FLOOR, REVERSE_GAP, SENSITIVITY, usesPeople, type Box, type LiveSettings } from '../live/settings';
import type { PeopleStatus } from '../live/MaskProvider';

const TEST = '__test', FILE = '__file';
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
  const [part, setPart] = useState<'look' | 'effects'>('look');
  useEffect(() => onEffectsShown(() => setPart('effects')), []);
  const rack = useLiveRack('camera', { s, update: live.update, engine: live.engine, onStart: live.startEngine, onError, audition: live.outputOpen ? undefined : live.audition }, () => setPart('effects'));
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
      <span className="live-fps" title="Frames per second">{live.fps ? `${Math.round(live.fps)} fps` : ''}</span>
    </div></div>
    <div className="live-body">
      <aside className="live-column cam-col bars" aria-label="Setup"><h2>Setup</h2>
        <section className="cam-sec"><h3>Source</h3>
          <label className="cam-row"><select aria-label="Source" value={sourceValue} disabled={live.outputOpen && s.source.kind === 'file'} onChange={e => {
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
          <div className="cam-buttons">
            <button className="secondary-button live-wide" disabled={live.outputOpen} onClick={() => fileInput.current?.click()}>Use a video file</button>
            {s.source.kind === 'camera' && ['lost', 'none', 'error'].includes(state.status) && <button className="secondary-button live-wide" onClick={live.retry}>Try the camera again</button>}
          </div>
          {!(s.reverse.on && s.reverse.wall) && <LiveCheck help="On when the camera faces the people"><input aria-label="Mirror" type="checkbox" checked={s.mirror} onChange={e => set({ mirror: e.target.checked })} />Mirror</LiveCheck>}
          <LiveCheck help="For a camera and projector behind people, facing the wall. The picture grows out of them and never lands on them. Opening the output takes the wall dark, then white, for a moment to line up: keep people out of the picture until it has."><input aria-label="Reverse" type="checkbox" checked={s.reverse.on} onChange={e => { if (live.view === 'wall') live.setView('art'); setReverse({ on: e.target.checked }); }} />Reverse</LiveCheck>
          {s.reverse.on && <>
            <Slider label="Gap" value={s.reverse.gap} min={REVERSE_GAP.min} max={REVERSE_GAP.max} step={.005} reset={REVERSE_GAP.default} onChange={gap => setReverse({ gap })} />
            <p className="live-status cam-status" data-tone={live.wallSearch && live.wallSearch !== 'searching' ? 'warn' : s.reverse.wall && !live.wallSearch ? 'ok' : 'wait'} role="status">{wallLine}</p>
            <div className="cam-buttons">
              <button className="secondary-button live-wide" disabled={!live.outputOpen || live.wallSearch === 'searching' || live.blackout || s.source.kind !== 'camera'} title={live.outputOpen ? 'The wall goes dark, then white, for about three seconds. Keep people out of the picture; if a hole stays in it, find the wall again.' : 'Open the output first'} onClick={live.findWall}>Find the wall</button>
              <button className="secondary-button live-wide" aria-pressed={cornering} disabled={live.outputOpen} title={live.outputOpen ? 'Close the output to set the corners by hand' : 'Drag the four corners onto the picture on the wall'} onClick={() => { live.clearWallSearch(); live.setView(cornering ? 'art' : 'wall'); }}>{cornering ? 'Done' : 'Set corners by hand'}</button>
              {s.reverse.wall && <button className="text-button" onClick={() => { live.clearWallSearch(); setReverse({ wall: null }); }}>Reset corners</button>}
            </div>
          </>}
        </section>
        <section className="cam-sec"><h3>Tracking</h3>
          <Slider label="Sensitivity" value={s.sensitivity} min={SENSITIVITY.min} max={SENSITIVITY.max} step={.05} reset={SENSITIVITY.default} onChange={sensitivity => set({ sensitivity })} react={reactFor('live.sensitivity')} />
          <Slider label="Camera noise floor" short="Noise floor" value={s.noiseFloor} min={NOISE_FLOOR.min} max={NOISE_FLOOR.max} step={.005} reset={NOISE_FLOOR.default} onChange={noiseFloor => set({ noiseFloor })} />
          <LiveCheck help={live.outputOpen ? 'Close the output to adjust tracking.' : 'Camera with movement drawn over it. Only ever shown here.'}><input aria-label="Show tracking" type="checkbox" disabled={live.outputOpen} checked={live.view === 'tracking'} onChange={e => live.setView(e.target.checked ? 'tracking' : 'art')} />Show tracking</LiveCheck>
          <div className="cam-area" role="group" aria-label="Interaction area">
            <h4>Interaction area</h4>
            <div className="cam-area-box" aria-hidden="true"><i style={boxStyle} /></div>
            <Slider label="Area left" short="Left" value={s.box.left} min={0} max={1} step={.01} reset={0} onChange={v => setBox('left', v)} />
            <Slider label="Area right" short="Right" value={s.box.right} min={0} max={1} step={.01} reset={1} onChange={v => setBox('right', v)} />
            <Slider label="Area bottom" short="Bottom" value={s.box.bottom} min={0} max={1} step={.01} reset={0} onChange={v => setBox('bottom', v)} />
            <Slider label="Area top" short="Top" value={s.box.top} min={0} max={1} step={.01} reset={1} onChange={v => setBox('top', v)} />
          </div>
        </section>
        {findingPeople && <section className="cam-sec live-people" aria-label="Finding people">
          <h3>Finding people</h3>
          <LiveCheck help={live.outputOpen ? 'Close the output to adjust tracking.' : 'Blue is a person; pink is their outline. Only ever shown here.'}><input aria-label="Show people" type="checkbox" disabled={live.outputOpen} checked={live.view === 'people'} onChange={e => live.setView(e.target.checked ? 'people' : 'art')} />Show people</LiveCheck>
          {!s.reverse.on && (smoke || (signal && !s.signal.keepStill)) && s.people.ignoreStillSeconds !== null && <Slider label="Ignore still objects" value={s.people.ignoreStillSeconds} min={IGNORE_STILL.min} max={IGNORE_STILL.max} step={1} reset={IGNORE_STILL.default} unit=" s" onChange={v => setPeople({ ignoreStillSeconds: v })} />}
          {!s.reverse.on && (smoke || (signal && !s.signal.keepStill)) && <LiveCheck help="Off: anything the camera thinks is a person counts, even a poster."><input aria-label="Ignore still objects off" type="checkbox" checked={s.people.ignoreStillSeconds === null} onChange={e => setPeople({ ignoreStillSeconds: e.target.checked ? null : IGNORE_STILL.default })} />Count still objects too</LiveCheck>}
          {!s.reverse.on && <><LiveCheck help="Only counts what differs from the empty room. Needs a fixed camera and steady light."><input aria-label="Use empty room" type="checkbox" checked={s.people.useEmptyRoom} onChange={e => setPeople({ useEmptyRoom: e.target.checked })} />Use empty room</LiveCheck>
          {s.people.useEmptyRoom && <button className="secondary-button live-wide" onClick={live.captureRoom}>Capture empty room</button>}</>}
          {peopleStatus && <p className="live-status cam-status" data-tone={peopleTone} data-help={peopleStatus} role="status">{peopleStatus}</p>}
          {roomMissing && !s.reverse.on && <p className="live-status cam-status" data-tone="warn">Capture the empty room again</p>}
        </section>}
        <section className="cam-sec"><h3>Output</h3>
          <label className="cam-field">Quality<select aria-label="Output quality" value={s.quality} onChange={e => set({ quality: Number(e.target.value) === 720 ? 720 : 1080 })}><option value={1080}>1920 × 1080</option><option value={720}>1280 × 720 · lighter</option></select></label>
        </section>
        <details className="live-react" open={live.reactivityPanel} onToggle={e => live.setReactivityPanel(e.currentTarget.open)}>
          <summary>Sound &amp; MIDI{s.links.length ? <small> · {s.links.length} {s.links.length === 1 ? 'link' : 'links'}</small> : null}</summary>
          <LiveReactSection s={s} links={links} engine={live.engine} meter={live.signals} onStart={live.startEngine} />
        </details>
      </aside>
      <div className="live-stage">
        <div className="cam-frame">
          {live.outputOpen ? (live.preview ? <img alt="Output preview" src={live.preview} /> : <p className="live-status">Waiting for the output…</p>)
            : <canvas aria-label="Live preview" ref={live.setCanvas} />}
          {cornering && <WallCornersOverlay corners={s.reverse.wall} onChange={wall => setReverse({ wall })} />}
        </div>
        <div className="cam-looks" role="group" aria-label="Looks">{Object.entries(LOOK_LABELS).map(([key, label]) =>
          <button key={key} className="cam-tile" aria-pressed={s.look === key} onClick={() => chooseLook(key as LookKind)}><img src={LOOK_THUMBS[key as LookKind]} alt="" draggable={false} /><span>{label}</span></button>)}</div>
      </div>
      <aside className="live-column cam-col cam-look bars" style={{ '--dev': liveAccent(s) } as CSSProperties} aria-label={LOOK_LABELS[s.look]}>
        <div className="tab-switch cam-parts" role="group" aria-label="Look and effects">{(['look', 'effects'] as const).map(p =>
          <button key={p} aria-pressed={part === p} className={part === p ? 'active' : ''} onClick={() => setPart(p)}>{p === 'look' ? 'Look' : 'Effects'}{p === 'effects' && rack.on > 0 && <small>{rack.on}</small>}</button>)}</div>
        {s.look === 'meridian' && live.meridian && <section className="live-people" aria-label="Meridian status">
          <p className={`live-status ${live.meridian.status.startsWith('Camera lost') || live.meridian.status.startsWith('Movement only') ? 'warn' : ''}`} role="status">{live.meridian.status}</p>
          {live.meridian.status.startsWith('Movement only') && <p className="live-status warn">People are being found from movement alone. Keep the projection and moving lights out of the camera's view; Throw and Release wait until people are found.</p>}
          {live.meridian.limiterError ? <p className="live-status warn" role="alert">Flash limiter is not running ({live.meridian.limiterError}). Only the artwork window's basic whole-picture limiter is holding back flashes: keep strobing moves off.</p>
            : live.meridian.limiterOn ? <p className="live-status">Flash limiter on</p> : null}
          <InstallationControls surface="live" display={s.display} />
          {live.installationWaiting && <p className="live-status warn" role="status">{live.installationWaiting}</p>}
          {live.meridian.qualityReduced && <p className="live-status" role="status" title="Less bloom, tearing or small detail, to keep the output smooth. Lines stay sharp and the flash limiter is unchanged. It comes back after a few calm seconds.">Quality reduced</p>}
        </section>}
        {part === 'effects' ? <LiveEffectsRack rack={rack} /> : <LiveLookControls s={s} update={live.update} reactFor={reactFor} onView={() => live.setView('art')} onClear={live.clear} midimix={live.midimix} />}
      </aside>
    </div>
  </section>;
}
