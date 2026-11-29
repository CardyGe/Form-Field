import { useEffect, useMemo, useRef, useState } from 'react';
import { MeterStore } from '../../react/meter';
import type { ReactivityEngine } from '../../react/engine';
import { useEngineTicks } from './Clock';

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

/** Sound in, as four small bars drawn on a canvas, and the MIDI controller. */
export function SoundMidi() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const meter = useMemo(() => new MeterStore(), []);
  const [midi, setMidi] = useState<MidiShown>(NO_MIDI);

  // The signals reach the store a few times a second while something else has the engine running; otherwise the meter
  // rests. Only the canvas listens, and it is drawn without React.
  useEngineTicks(engine => meter.set(engine?.listening ? engine.signals : IDLE), engine => {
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
  }, [meter]);

  return <>
    <canvas ref={canvas} className="tb-meter" style={{ width: WIDTH, height: HEIGHT }} role="img" aria-label="Sound in" title="Sound in: level, bass, mids, highs" />
    <span className="tb-midi" title={midi.title}><i className={midi.on ? 'on' : ''} /><span className="tb-midi-name">{midi.name}</span><span className="tb-midi-short">{midi.on ? 'MIDI' : 'No MIDI'}</span></span>
  </>;
}
