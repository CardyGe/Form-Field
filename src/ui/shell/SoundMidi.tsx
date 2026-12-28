import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { MeterStore } from '../../react/meter';
import { loadPrefs, reactivity, type ReactivityEngine } from '../../react/engine';
import { linksNeedSound } from '../../react/links';
import { currentShow, onShowChange } from '../useMap';
import { ReactDevices } from '../ReactControls';
import { setOverlayOpen } from '../midi-follow-store';
import { useEngineTicks } from './Clock';
import { onScheme, scheme } from '../scheme';

/** The four bands, in the order they are drawn: the same signals the Map and Studio meters read. */
const BANDS = ['audio.level', 'audio.bass', 'audio.mids', 'audio.highs'] as const;
const BAR = 4, GAP = 2, HEIGHT = 18, WIDTH = BANDS.length * BAR + (BANDS.length - 1) * GAP;

const IDLE = {};
type MidiShown = { name: string; on: boolean; title: string };
const NO_MIDI: MidiShown = { name: 'No MIDI', on: false, title: 'MIDI is off' };
function midiShown(engine: ReactivityEngine): MidiShown {
  const status = engine.midi.status;
  if (status.state === 'on' && status.devices.length) return { name: status.devices[0], on: true, title: status.devices.join(', ') };
  if (status.state === 'on') return { name: 'No MIDI', on: false, title: 'No MIDI device connected' };
  if (status.state === 'unavailable') return { name: 'No MIDI', on: false, title: `MIDI is unavailable: ${status.reason}` };
  return NO_MIDI;
}

/** Sound in, as four small bars drawn on a canvas, and the MIDI controller. Click for the sound input, MIDI and tempo source. */
export function SoundMidi({ linked, onOpen }: { /** The composition open in Create has a link that listens to sound. */ linked: boolean; /** The menu was opened: Create's own instruments hear the input from here on. */ onOpen: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const meter = useMemo(() => new MeterStore(), []);
  const colours = useSyncExternalStore(onScheme, scheme);
  const [midi, setMidi] = useState<MidiShown>(NO_MIDI);
  const [open, setOpen] = useState(false);
  // The top bar clips what overflows it, so the menu is placed on the window from the button.
  const [at, setAt] = useState({ top: 0, right: 0 });
  const [engine, setEngine] = useState<ReactivityEngine | null>(null);
  const wantsSound = useSyncExternalStore(onShowChange, () => { const show = currentShow(); return linksNeedSound([...show.links, ...show.sources.flatMap(s => s.project.layers.flatMap(l => l.links ?? []))]); }) || linked;
  const [noInput, setNoInput] = useState(() => loadPrefs().audioDevice === null);
  const box = useRef<HTMLDivElement>(null);
  // Open: the engine runs so the meters move; closed, nothing here keeps it (or the microphone) going.
  useEffect(() => {
    if (!open) return;
    const e = reactivity();
    setEngine(e); onOpen();
    const off = e.subscribe(() => {});
    const away = (ev: PointerEvent) => { if (!box.current?.contains(ev.target as Node)) setOpen(false); };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.stopImmediatePropagation(); setOpen(false);
      // The keyboard goes back to the show, never stays in the closed menu.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true);
    return () => { off(); window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [open]);

  // The signals reach the store a few times a second while something else has the engine running; otherwise the meter
  // rests. Only the canvas listens, and it is drawn without React.
  useEngineTicks(engine => { meter.set(engine?.listening ? engine.signals : IDLE); setNoInput(engine ? engine.prefs.audioDevice === null : loadPrefs().audioDevice === null); }, engine => {
    const seen = () => setMidi(current => { const next = midiShown(engine); return next.name === current.name && next.on === current.on && next.title === current.title ? current : next; });
    seen();
    return engine.onChange(seen);
  });
  useEffect(() => {
    const element = canvas.current!, ctx = element.getContext('2d')!;
    const scale = window.devicePixelRatio || 1;
    element.width = WIDTH * scale; element.height = HEIGHT * scale;
    ctx.scale(scale, scale);
    const style = getComputedStyle(element);
    const track = style.getPropertyValue('--ff-line2').trim() || '#34353b', fill = style.getPropertyValue('--ff-sound').trim() || '#f3b443';
    let last = '';
    const draw = () => {
      const signals = meter.get();
      const levels = BANDS.map(band => Math.max(0, Math.min(1, signals[band] ?? 0)));
      const key = levels.map(v => Math.round(v * HEIGHT)).join();
      if (key === last) return;
      last = key;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      levels.forEach((value, i) => {
        const x = i * (BAR + GAP), h = Math.round(value * HEIGHT);
        ctx.fillStyle = track; ctx.fillRect(x, 0, BAR, HEIGHT);
        if (h) { ctx.fillStyle = fill; ctx.fillRect(x, HEIGHT - h, BAR, h); }
      });
    };
    draw();
    return meter.subscribe(draw);
  }, [meter, colours]);

  const waiting = wantsSound && noInput;
  return <div className="tb-sound" ref={box}>
    <button type="button" className={`tb-sound-btn ${open ? 'on' : ''} ${waiting ? 'waiting' : ''}`} aria-label="Sound and MIDI" aria-expanded={open} aria-haspopup="dialog" title={waiting ? 'A link is waiting for sound: choose an input' : 'Sound input, MIDI and tempo source'} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) }); setOpen(o => !o); }}>
    <canvas ref={canvas} className="tb-meter" style={{ width: WIDTH, height: HEIGHT }} role="img" aria-label="Sound in" title="Sound in: level, bass, mids, highs" />
    <span className="tb-midi" title={midi.title}><i className={midi.on ? 'on' : ''} /><span className="tb-midi-name">{midi.name}</span><span className="tb-midi-short">{midi.on ? 'MIDI' : 'No MIDI'}</span></span>
    </button>
    {open && <div className="tb-pop" role="dialog" aria-label="Sound and MIDI" style={at} data-controller-keys onChange={e => (e.target as HTMLElement).blur()}>
      <ReactDevices layout="pop" engine={engine} meter={meter} onStart={() => setEngine(reactivity())} />
      <button type="button" className="tb-map" onClick={() => { setOpen(false); setOverlayOpen(true); }}>What the knobs do<kbd>⇧⌘M</kbd></button>
    </div>}
  </div>;
}
