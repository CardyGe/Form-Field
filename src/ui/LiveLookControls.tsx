/**
 * Live's look controls, shared by the Live screen and Map's Live card: the look, each look's sliders (each with ∿),
 * palettes and starts; and the Sound & MIDI part (devices, reactions, links). Both screens edit the same settings.
 */
import { useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { askSetting } from './KnobPinMenu';
import { LinkRow, ReactTo, linkFor } from './ReactControls';
import { LIVE_REACTIONS, MAX_LIVE_LINKS, liveReactionLinks, liveTargetOptions, liveTargetRange, type LiveReaction } from '../live/modulate';
import { newItemId } from './mapActions';
import { BENDER_COLOURS, BENDER_CONTROLS, BENDER_STARTS, type BenderColours, KALEIDOSCOPE_CONTROLS, LINKS_BUDGET, LOOK_LABELS, RELIEF_CONTROLS, RELIEF_SIZES, RELIEF_SURFACES, RELIEF_MOTIONS, RELIEF_FINISHES, RELIEF_PRESETS, type ReliefSettings, type LookKind, PAINT_CONTROLS, SIGNAL_CONTROLS, SIGNAL_STARTS, SMOKE_CONTROLS, SMOKE_STARTS, STRATA_LIVE_CONTROLS, STRATA_LIVE_STARTS, type LiveSettings, type SignalKey, type StrataLiveKey } from '../live/settings';
import { RELIEF_PALETTES, validateReliefPalette } from '../live/relief-palettes';
import { rampHex } from '../live/colour';
import { Group } from './rack/PanelDevice';
import { MorphogenPanel } from './MorphogenPanel';
import type { MidimixStatus } from '../morphogen/midimix-mode';
import type { ReactivityEngine } from '../react/engine';
import { ACID_DRIP, AFTERIMAGE, CANDY, CYAN_YELLOW, ELECTRIC, HOT_SIGNAL, LIME_VIOLET, NEON_STRATA, POP_PORTAL, SOLAR } from '../core/palettes';
import { MeridianLiveControls } from './MeridianLiveControls';
import { STRATA_SHAPES } from '../rendering/strata';
import { isLibrary, libraryLook, startValues, type LibraryControl, type LibraryKind, type LibrarySettings } from '../live/library';
import { RING_TIERS } from '../core/rings';
import { KALEIDOSCOPE_SYMMETRIES } from './kaleidoscope-controls';
import { plainUnits } from '../rack/units';
import { paletteAccent } from './rack/device-look';

const POSE_CONTROLS: SignalKey[] = ['poseEcho', 'poseCount', 'poseSpacing', 'poseFill', 'poseBreak', 'poseGrow'];
const PALETTES: [string, string[]][] = [['Hot Signal', HOT_SIGNAL], ['Afterimage', AFTERIMAGE], ['Neon Strata', NEON_STRATA], ['Acid Drip', ACID_DRIP], ['Pop Portal', POP_PORTAL],
  ['Lime Violet', LIME_VIOLET], ['Electric', ELECTRIC], ['Candy', CANDY], ['Solar', SOLAR], ['Cyan Yellow', CYAN_YELLOW]];

type Update = (change: (value: LiveSettings) => LiveSettings) => void;
export type ReactFor = (target: string) => Omit<ComponentProps<typeof ReactTo>, 'label'>;

/** A slider's number: click to type one. Enter or leaving keeps it, Escape does not. */
function SliderValue({ label, text, parse, disabled, onChange }: { label: string; text: string; parse: (text: string) => number | null; disabled: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null), cancelled = useRef(false);
  const commit = () => {
    const typed = cancelled.current || draft === null ? null : parse(draft);
    cancelled.current = false; setDraft(null);
    if (typed !== null) onChange(typed);
  };
  return <input className="live-value" aria-label={`${label} value`} inputMode="decimal" disabled={disabled} value={draft ?? text} onFocus={e => e.currentTarget.select()} onChange={e => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Escape') cancelled.current = true; if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur(); }} />;
}

/** What a half-width bar says where the full name would be cut off. */
const SHORT: Record<string, string> = { 'Movement response': 'Movement', 'Jump on the beat': 'Beat jump', 'Sweep on the beat': 'Beat sweep', 'Colour intensity': 'Intensity', 'Black and white body': 'Black & white', 'Pose charge time': 'Charge time', 'Luminous contours': 'Contours', 'Light from people': 'Body light', 'Light on the room': 'Room light', 'Ignore still objects': 'Ignore still', 'Time between poses': 'Pose spacing',
  'Charge and release': 'Charge', 'Merge distance': 'Merge range', 'Throw sensitivity': 'Throw feel', 'Release strength': 'Release', 'Crowd threshold': 'Crowd size', 'Camera left / right': 'Left / right', 'Camera up / down': 'Up / down', 'Inner stripe width': 'Inner stripe', 'Reflection angle': 'Reflection' };
/** reset: what a double-click goes back to. */
export function Slider({ label, short, value, min, max, step, reset, unit = '', shown, disabled = false, onChange, react }: { label: string; /** What the bar says, where a heading says the rest. */ short?: string; value: number; min: number; max: number; step: number; reset: number; unit?: string; shown?: string; disabled?: boolean; onChange: (value: number) => void; react?: Omit<ComponentProps<typeof ReactTo>, 'label'> }) {
  const toReset = () => { if (!disabled && value !== reset) onChange(reset); };
  const units = plainUnits({ min, max, step, unit }), share = (n: number) => (n - min) / (max - min) * 100, at = share(value), middle = min < 0 && max > 0 ? share(0) : 0;
  const field = <div className="live-control" data-live-label={label}><span><span title="Double-click to reset" onDoubleClick={toReset}>{short ?? SHORT[label] ?? label}</span>{shown ? <output>{shown}</output>
    : <SliderValue label={label} text={units.show(value)} parse={units.parse} disabled={disabled} onChange={onChange} />}</span>
    <input aria-label={label} title={`${label} · double-click to reset${react ? ' · right-click to link' : ''}`} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onDoubleClick={toReset} onChange={e => onChange(Number(e.target.value))}
      style={{ '--from': `${Math.min(middle, at)}%`, '--to': `${Math.max(middle, at)}%` } as CSSProperties} /></div>;
  return react ? <div className="live-react-field" onContextMenu={e => askSetting(e, { key: label, label }, null, { link: react.onStop })}>{field}<ReactTo label={label} {...react} disabled={disabled || react.disabled} /></div> : field;
}

/** A tick-box row: one line. The help sentence is kept for the status line (data-help) and for Map's card, which shows it. */
export function LiveCheck({ help, children }: { help: string; children: ReactNode }) {
  return <label className="live-check" data-help={help}>{children}<small>{help}</small></label>;
}

/** Live's links: kept in its settings, so they are saved with them and reach wherever Live is drawn. */
export function liveLinks(s: LiveSettings, update: Update, engine: ReactivityEngine | null, onStart: () => ReactivityEngine | void, onError: (message: string) => void) {
  // Links must fit the settings' size limit; a change that would not is refused with a note rather than losing a link.
  const setLinks = (change: (links: LiveSettings['links']) => LiveSettings['links']) => {
    const next = change(s.links);
    if (JSON.stringify(next).length > LINKS_BUDGET || next.length > MAX_LIVE_LINKS) { onError('Live has as many links as it can hold. Remove one to add another.'); return; }
    update(v => ({ ...v, links: change(v.links) }));
  };
  const reactFor: ReactFor = (target: string) => {
    const linked = s.links.filter(l => l.target === target);
    return { target, linked: linked.length, engine, bodies: true, onStart,
      onAdd: (input: string) => setLinks(links => [...links, linkFor(newItemId('link'), input, target, '')]),
      onStop: () => setLinks(links => links.filter(l => l.target !== target)) };
  };
  const addReaction = (reaction: LiveReaction) => { onStart(); setLinks(links => [...links, ...liveReactionLinks(s, reaction, [newItemId('link')])]); };
  return { setLinks, reactFor, addReaction };
}

/** A look's own colour, from its palette, as an instrument's device has in Create. */
export function liveAccent(s: LiveSettings): string {
  const { look } = s;
  return paletteAccent(isLibrary(look) ? (s[look] as LibrarySettings).palette : look === 'signal' ? s.signal.palette : look === 'smoke' ? s.smoke.palette : look === 'strata' ? s.strata.palette
    : look === 'bender' ? BENDER_COLOURS[s.bender.colours].body : look === 'relief' ? RELIEF_PALETTES[s.reliefPalette].colours : look === 'paint' ? s.palette : look === 'kaleidoscope' ? ['#ff8fc0'] : look === 'morphogen' ? ['#b7e04a'] : []);
}

/** Any library look: its starts, palette, choices and sliders, made from its entry in LIBRARY. */
function LibraryControls({ kind, s, update, reactFor }: { kind: LibraryKind; s: LiveSettings; update: Update; reactFor: ReactFor }) {
  const { note, controls, starts } = libraryLook(kind), v = s[kind] as LibrarySettings, colours = v.palette.join();
  const set = (change: Record<string, number | string[]>) => update(now => ({ ...now, [kind]: { ...now[kind], ...change } }));
  // A look's own colours have no name of their own, so they take their start's.
  const palettes = [...starts.flatMap(p => p.palette && !PALETTES.some(([, c]) => c.join() === p.palette!.join()) ? [[p.label, p.palette] as const] : []), ...PALETTES];
  const paletteName = palettes.find(([, c]) => c.join() === colours)?.[0] ?? '';
  const row = (c: LibraryControl) => c.options
    ? <label key={c.key} className="stacked-label">{c.label}<select aria-label={c.label} value={v[c.key]} onChange={e => set({ [c.key]: Number(e.target.value) })}>{c.options.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
    : <Slider key={c.key} label={c.label} value={v[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default} unit={c.unit} onChange={value => set({ [c.key]: value })} react={reactFor(`live.${kind}.${c.key}`)} />;
  return <>
    <p className="live-note">{note}</p>
    <div className="live-starts" role="group" aria-label="Start from">{starts.map(start => {
      const values = startValues(kind, start), palette = start.palette ?? libraryLook(kind).palette;
      return <button key={start.label} className={`text-button ${palette.join() === colours && Object.entries(values).every(([k, n]) => v[k] === n) ? 'on' : ''}`} onClick={() => set({ ...values, palette: [...palette] })}>{start.label}</button>;
    })}</div>
    <div className="live-colour"><label className="stacked-label">Palette<select aria-label="Palette" value={paletteName} onChange={e => { const found = palettes.find(([name]) => name === e.target.value); if (found) set({ palette: [...found[1]] }); }}>
      {!paletteName && <option value="">Custom</option>}{palettes.map(([name]) => <option key={name}>{name}</option>)}</select></label>
    <div className="live-swatches">{v.palette.slice(0, 5).map((c, i) => <i key={i} style={{ background: c }} />)}</div></div>
    {controls.filter(c => !c.more).map(row)}
    <Group title="More">{controls.filter(c => c.more).map(row)}</Group>
  </>;
}

/** The look and its controls. onView: the look changed (the Live screen goes back to the artwork view). */
export function LiveLookControls({ s, update, reactFor, onView = () => {}, onClear, midimix }: { s: LiveSettings; update: Update; reactFor: ReactFor; onView?: () => void; onClear: () => void; midimix?: MidimixStatus | null }) {
  const set = (change: Partial<LiveSettings>) => update(v => ({ ...v, ...change }));
  const paletteName = PALETTES.find(([, colours]) => colours.join() === s.palette.join())?.[0] ?? '';
  const signalPaletteName = PALETTES.find(([, colours]) => colours.join() === s.signal.palette.join())?.[0] ?? '';
  const smokePaletteName = PALETTES.find(([, colours]) => colours.join() === s.smoke.palette.join())?.[0] ?? '';
  const strataPaletteName = PALETTES.find(([, colours]) => colours.join() === s.strata.palette.join())?.[0] ?? '';
  const signal = s.look === 'signal', smoke = s.look === 'smoke';
  const setRelief = (change: Partial<ReliefSettings>) => update(v => ({ ...v, relief: { ...v.relief, ...change } }));
  const reliefPreset = RELIEF_PRESETS.find(p => (Object.keys(p.settings) as (keyof ReliefSettings)[]).every(k => p.settings[k] === s.relief[k]));
  const setSmoke = (change: Partial<LiveSettings['smoke']>) => update(v => ({ ...v, smoke: { ...v.smoke, ...change } }));
  const setSignal = (change: Partial<LiveSettings['signal']>) => update(v => ({ ...v, signal: { ...v.signal, ...change } }));
  const setStrata = (change: Partial<LiveSettings['strata']>) => update(v => ({ ...v, strata: { ...v.strata, ...change } }));
  const setKaleidoscope = (change: Partial<LiveSettings['kaleidoscope']>) => update(v => ({ ...v, kaleidoscope: { ...v.kaleidoscope, ...change } }));
  const setBender = (change: Partial<LiveSettings['bender']>) => update(v => ({ ...v, bender: { ...v.bender, ...change } }));
  // Only the sliders that change the picture: a spiral has no mirrors, a rosette no repeat, and only a spiral zooms.
  const kaleidoscopeKeys = ['spin', ...(s.kaleidoscope.spiral ? ['zoom'] : [s.kaleidoscope.group === 0 ? 'sectors' : 'cell'])];
  const strataSliders = (group?: string) => STRATA_LIVE_CONTROLS.filter(c => c.group === group && !(s.strata.shape ? ['angle'] : ['centreX', 'centreY']).includes(c.key)).map(c =>
    <Slider key={c.key} label={c.label} value={s.strata[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default} unit={c.key === 'angle' ? '°' : c.key === 'steady' ? ' s' : ''}
      onChange={value => setStrata({ [c.key]: value })} react={reactFor(`live.strata.${c.key}`)} />);
  return <>
        <label className="stacked-label live-look">Look<select aria-label="Look" value={s.look} onChange={e => { onView(); set({ look: e.target.value as LookKind }); }}>{Object.entries(LOOK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {s.look === 'morphogen' ? <MorphogenPanel s={s} update={update} reactFor={reactFor} midimix={midimix} /> : s.look === 'relief' ? <>
          <LiveCheck help="Two people sweep toward each other and the wall lights up between them."><input type="checkbox" checked={s.reliefPresence} onChange={e => {
            onView(); set({ reliefPresence: e.target.checked });
          }} />Meet in the middle</LiveCheck>
          <label className="stacked-label">Preset<select aria-label="Relief preset" value={reliefPreset?.name ?? ''} onChange={e => {
            const preset = RELIEF_PRESETS.find(p => p.name === e.target.value);
            if (preset) setRelief(preset.settings);
          }}>
            {!reliefPreset && <option value="">Custom</option>}
            {RELIEF_PRESETS.map(p => <option key={p.name}>{p.name}</option>)}
          </select></label>
          <label className="stacked-label">Surface<select aria-label="Surface" value={s.relief.surface} onChange={e => setRelief({ surface: e.target.value as ReliefSettings['surface'] })}>
            {Object.entries(RELIEF_SURFACES).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select></label>
          <label className="stacked-label">Element size<select aria-label="Element size" value={s.relief.size} onChange={e => setRelief({ size: e.target.value as ReliefSettings['size'] })}>
            {Object.entries(RELIEF_SIZES).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select></label>
          <label className="stacked-label">Motion<select aria-label="Motion" value={s.relief.motion} onChange={e => setRelief({ motion: e.target.value as ReliefSettings['motion'] })}>
            {Object.entries(RELIEF_MOTIONS).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select></label>
          <label className="stacked-label">Finish<select aria-label="Finish" value={s.relief.finish} onChange={e => setRelief({ finish: e.target.value as ReliefSettings['finish'] })}>
            {Object.entries(RELIEF_FINISHES).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </select></label>
          <div className="live-colour"><label className="stacked-label">Colours<select aria-label="Colour scheme" value={s.reliefPalette} onChange={e => set({ reliefPalette: validateReliefPalette(e.target.value) })}>
            {Object.entries(RELIEF_PALETTES).map(([name, palette]) => <option key={name} value={name}>{palette.label}</option>)}
          </select></label>
          {s.reliefPalette !== 'material' && <div className="live-swatches" aria-hidden="true">
            {RELIEF_PALETTES[s.reliefPalette].colours.map((colour, i) => <i key={i} style={{ background: colour }} />)}
          </div>}</div>
          {RELIEF_CONTROLS.map(c => <Slider key={c.key} label={c.label} value={s.relief[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default}
            unit={c.key === 'settle' ? ' s' : c.key === 'lightAngle' ? '°' : ''} onChange={value => setRelief({ [c.key]: value })} react={reactFor(`live.relief.${c.key}`)} />)}
        </> : signal ? <>
          <p className="live-note">Sweep an arm to leave outlines of earlier poses, coloured by their age. Hold still to build light, then move to release it.</p>
          <div className="live-starts" role="group" aria-label="Start from">{SIGNAL_STARTS.map(start =>
            <button key={start.label} className={`text-button ${Object.entries(start.values).every(([k, v]) => s.signal[k as keyof typeof start.values] === v) ? 'on' : ''}`} onClick={() => { setSignal({ ...start.values, hold: false, ...(start.palette ? { palette: [...start.palette] } : {}) }); onClear(); }}>{start.label}</button>)}</div>
          <LiveCheck help="Only people enter the artwork. The room stays black while detection loads."><input aria-label="Remove background" type="checkbox" checked={s.signal.removeBackground} onChange={e => setSignal({ removeBackground: e.target.checked })} />No background</LiveCheck>
          <LiveCheck help="Standing still charges the artwork instead of making you disappear."><input aria-label="Keep still poses" type="checkbox" checked={s.signal.keepStill} onChange={e => setSignal({ keepStill: e.target.checked })} />Keep still poses</LiveCheck>
          <div className="live-colour"><label className="stacked-label">Palette<select aria-label="Palette" value={signalPaletteName} onChange={e => { const found = PALETTES.find(([name]) => name === e.target.value); if (found) setSignal({ palette: [...found[1]] }); }}>
            {!signalPaletteName && <option value="">Custom</option>}{PALETTES.map(([name]) => <option key={name}>{name}</option>)}</select></label>
          <div className="live-swatches">{rampHex(s.signal.palette).map((c, i) => <i key={i} style={{ background: c }} />)}</div></div>
          <Group title="Pose history">
            {SIGNAL_CONTROLS.filter(c => POSE_CONTROLS.includes(c.key)).map(c => <Slider key={c.key}
              label={c.label} value={s.signal[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default}
              unit={c.key === 'poseSpacing' ? ' s' : ''}
              disabled={!s.signal.removeBackground || (c.key !== 'poseEcho' && s.signal.poseEcho === 0)}
              onChange={value => setSignal({ [c.key]: value })} react={reactFor(`live.signal.${c.key}`)} />)}
          </Group>
          {SIGNAL_CONTROLS.filter(c => !POSE_CONTROLS.includes(c.key) && !['maskThreshold', 'maskSoftness', 'focus', 'blockSize', 'mix'].includes(c.key)).map(c => <Slider key={c.key}
            label={c.label} value={s.signal[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default}
            unit={['memorySeconds', 'chargeSeconds'].includes(c.key) ? ' s' : ''}
            onChange={value => setSignal({ [c.key]: value })} react={reactFor(`live.signal.${c.key}`)} />)}
          <Group title="Cutout and detail">{SIGNAL_CONTROLS.filter(c => ['maskThreshold','maskSoftness','focus','blockSize','mix'].includes(c.key)).map(c => <Slider key={c.key} label={c.label} value={s.signal[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default} onChange={value => setSignal({ [c.key]: value })} react={reactFor(`live.signal.${c.key}`)} />)}</Group>
          <LiveCheck help="Stops new frames and poses from being captured. Movement still bends the frame memory."><input aria-label="Hold frame memory" type="checkbox" checked={s.signal.hold} onChange={e => setSignal({ hold: e.target.checked })} />Hold memory</LiveCheck>
          <p className="live-note">Depth relief uses brightness as a depth map. Depth focus chooses the brightness plane that stays in place.</p>
        </> : s.look === 'meridian' ? <MeridianLiveControls s={s} update={update} reactFor={reactFor} />
        : isLibrary(s.look) ? <LibraryControls key={s.look} kind={s.look} s={s} update={update} reactFor={reactFor} />
        : s.look === 'strata' ? <>
          <p className="live-note">People become lines that stream away from them. Moving pulls the lines in.</p>
          <div className="live-starts" role="group" aria-label="Start from">{STRATA_LIVE_STARTS.map(start =>
            <button key={start.label} className={`text-button ${s.strata.shape === start.shape && Object.entries(start.values).every(([k, v]) => s.strata[k as StrataLiveKey] === v) ? 'on' : ''}`} onClick={() => setStrata({ ...start.values, shape: start.shape })}>{start.label}</button>)}</div>
          <div className="live-colour"><label className="stacked-label">Palette<select aria-label="Palette" value={strataPaletteName} onChange={e => { const found = PALETTES.find(([name]) => name === e.target.value); if (found) setStrata({ palette: [...found[1]] }); }}>
            {!strataPaletteName && <option value="">Custom</option>}{PALETTES.map(([name]) => <option key={name}>{name}</option>)}</select></label>
          <div className="live-swatches">{s.strata.palette.slice(0, 5).map((c, i) => <i key={i} style={{ background: c }} />)}</div></div>
          <label className="stacked-label">Shape<select aria-label="Shape" value={s.strata.shape} onChange={e => setStrata({ shape: Number(e.target.value) })}>{STRATA_SHAPES.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
          {strataSliders()}
          <Group title="Lines and colour">{strataSliders('Lines')}</Group>
          <Group title="Camera">
            <LiveCheck help="Only people make lines. The picture stays black while detection loads."><input aria-label="Remove background" type="checkbox" checked={s.strata.removeBackground} onChange={e => setStrata({ removeBackground: e.target.checked })} />No background</LiveCheck>
            {strataSliders('Camera')}
          </Group>
          <label className="stacked-label" title="Limits how fast Flow and Colour flow may run. Push and quick movement are not limited.">Safety<select aria-label="Safety" value={s.strata.safety} onChange={e => setStrata({ safety: Number(e.target.value) })}>{RING_TIERS.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}</select></label>
        </> : s.look === 'bender' ? <>
          <p className="live-note">People glow. Fast arms throw smoke.</p>
          <div className="live-starts" role="group" aria-label="Start from">{BENDER_STARTS.map(start =>
            <button key={start.label} className={`text-button ${Object.entries(start.values).every(([k, v]) => s.bender[k as keyof typeof start.values] === v) ? 'on' : ''}`} onClick={() => setBender({ ...start.values })}>{start.label}</button>)}</div>
          <div className="live-colour"><label className="stacked-label">Colours<select aria-label="Colours" value={s.bender.colours} onChange={e => setBender({ colours: e.target.value as BenderColours })}>
            {Object.entries(BENDER_COLOURS).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}</select></label>
          <div className="live-swatches">{[...BENDER_COLOURS[s.bender.colours].body, ...BENDER_COLOURS[s.bender.colours].smoke].map((c, i) => <i key={i} style={{ background: c }} />)}</div></div>
          {BENDER_CONTROLS.map(c => <Slider key={c.key} label={c.label} value={s.bender[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default}
            onChange={value => setBender({ [c.key]: value })} react={reactFor(`live.bender.${c.key}`)} />)}
        </> : s.look === 'kaleidoscope' ? <>
          <p className="live-note">Folds the camera or video into a turning pattern. If the source stops, the last picture holds.</p>
          <LiveCheck help="Wraps the picture into an endless spiral instead of folding it."><input aria-label="Spiral" type="checkbox" checked={s.kaleidoscope.spiral} onChange={e => setKaleidoscope({ spiral: e.target.checked })} />Spiral</LiveCheck>
          {!s.kaleidoscope.spiral && <label className="stacked-label">Symmetry<select aria-label="Symmetry" value={s.kaleidoscope.group} onChange={e => setKaleidoscope({ group: Number(e.target.value) })}>
            {KALEIDOSCOPE_SYMMETRIES.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>}
          {KALEIDOSCOPE_CONTROLS.filter(c => kaleidoscopeKeys.includes(c.key)).map(c => <Slider key={c.key} label={c.label} value={s.kaleidoscope[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default}
            onChange={value => setKaleidoscope({ [c.key]: value })} react={reactFor(`live.kaleidoscope.${c.key}`)} />)}
        </> : smoke ? <>
          <p className="live-note">People are made of smoke. Moving tears it off them.</p>
          <div className="live-starts" role="group" aria-label="Start from">{SMOKE_STARTS.map(start =>
            <button key={start.id} className={`text-button ${Object.entries(start.values).every(([k, v]) => s.smoke[k as keyof typeof start.values] === v) ? 'on' : ''}`} onClick={() => setSmoke({ ...start.values })}>{start.label}</button>)}</div>
          {SMOKE_CONTROLS.map(c => c.key === 'lifeSeconds' ? <div key={c.key}>
            <Slider label={c.label} value={s.smoke.lifeSeconds} min={c.min} max={c.max} step={c.step} reset={c.default} unit=" s" shown={s.smoke.forever ? 'Forever' : undefined} disabled={s.smoke.forever} onChange={value => setSmoke({ lifeSeconds: value })} />
            <LiveCheck help="Smoke never fades and stays in the picture: people move it around. Turn Emit down once it is full; Clear empties it."><input aria-label="Forever" type="checkbox" checked={s.smoke.forever} onChange={e => setSmoke({ forever: e.target.checked })} />Forever</LiveCheck>
          </div> : <Slider key={c.key} label={c.label} value={s.smoke[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default} onChange={value => setSmoke({ [c.key]: value })} react={reactFor(`live.smoke.${c.key}`)} />)}
          <div className="live-colour"><label className="stacked-label">Palette<select aria-label="Palette" value={smokePaletteName} onChange={e => { const found = PALETTES.find(([name]) => name === e.target.value); if (found) setSmoke({ palette: [...found[1]] }); }}>
            {!smokePaletteName && <option value="">Custom</option>}{PALETTES.map(([name]) => <option key={name}>{name}</option>)}</select></label>
          <div className="live-swatches" title="Darkest to brightest, as people are coloured">{rampHex(s.smoke.palette).map((c, i) => <i key={i} style={{ background: c }} />)}</div></div>
        </> : <>
          <p className="live-note">Movement lays down paint. Standing still lets it fade.</p>
          {PAINT_CONTROLS.filter(c => c.key !== 'ground').map(c => <Slider key={c.key} label={c.label} value={s.paint[c.key]} min={c.min} max={c.max} step={c.step} reset={c.default} unit={c.key === 'fadeSeconds' ? ' s' : ''}
            onChange={value => update(v => ({ ...v, paint: { ...v.paint, [c.key]: value } }))} react={reactFor(`live.paint.${c.key}`)} />)}
          <div className="live-colour"><label className="stacked-label">Palette<select aria-label="Palette" value={paletteName} onChange={e => { const found = PALETTES.find(([name]) => name === e.target.value); if (found) set({ palette: [...found[1]] }); }}>
            {!paletteName && <option value="">Custom</option>}{PALETTES.map(([name]) => <option key={name}>{name}</option>)}</select></label>
          <div className="live-swatches">{s.palette.slice(0, 5).map((c, i) => <i key={i} style={{ background: c }} />)}</div>
          <label className="stacked-label">Ground<select aria-label="Ground" value={s.paint.ground >= .5 ? 1 : 0} onChange={e => update(v => ({ ...v, paint: { ...v.paint, ground: Number(e.target.value) } }))}><option value={0}>Black</option><option value={1}>White</option></select></label></div>
        </>}
  </>;
}

/** Sound & MIDI for Live: the ready-made reactions, and every link. The input, MIDI and tempo are in the top bar, on every screen. */
export function LiveReactSection({ s, links, engine }: { s: LiveSettings; links: ReturnType<typeof liveLinks>; engine: ReactivityEngine | null }) {
  const { setLinks, addReaction } = links;
  return <>
          <div className="live-starts" role="group" aria-label="Reactions">{(Object.keys(LIVE_REACTIONS) as LiveReaction[]).map(r =>
            <button key={r} className="text-button" aria-label={LIVE_REACTIONS[r].label} title={`Adds a link for ${LOOK_LABELS[s.look]}; adjust it below`} onClick={() => addReaction(r)}>{LIVE_REACTIONS[r].label.replace(' on the ', ' on ')}</button>)}</div>
          {s.links.map(link => <LinkRow key={link.id} bodies link={link} engine={engine} targets={liveTargetOptions(s.look)} targetLabel={liveTargetRange(link.target)?.label ?? 'Missing'}
            onChange={change => setLinks(links => links.map(l => l.id === link.id ? { ...l, ...change } : l))} onRemove={() => setLinks(links => links.filter(l => l.id !== link.id))} />)}
          {!s.links.length && <p className="live-note">Nothing reacts yet. Add one here, or right-click a setting.</p>}
  </>;
}
