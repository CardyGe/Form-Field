/** The motion of one setting: its source, depth, timing and range. Shown in the Motion tab, and under a setting's own row. */
import { useEffect, useRef, type ReactNode } from 'react';
import type { Modulation, ParameterDefinition } from '../shared/types';
import { sampleModulation } from '../core/timeline';
import { LAYER_SETTINGS } from '../rack/dials';
import { unitsOf } from '../rack/units';
import { NumberBox, Parameter } from './LayerControls';

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const defaultMod = (kind: Modulation['kind']): Modulation => ({ kind, cycles: 1, phase: 0, amount: .22, points: [{ time: 0, value: 0 }, { time: .25, value: 1 }, { time: .5, value: 0 }, { time: .75, value: -1 }] });

const SOURCES: [Modulation['kind'] | undefined, string, string][] = [[undefined, 'Off', 'No motion'], ['sine', 'Sine', 'Sine'], ['pulse', 'Pulse', 'Pulse'], ['noise', 'Noise', 'Smooth noise'], ['keyframes', 'Keys', 'Keyframes']];
// Named apart from the layer's own settings, some of which are also called amount, cycles and phase.
const DEPTH: ParameterDefinition = { key: 'motion-amount', label: 'Depth', min: 0, max: 1, step: .01, default: .2, section: 'Motion' };
const CYCLES: ParameterDefinition = { key: 'motion-cycles', label: 'Cycles', description: 'How many times the motion repeats in each loop.', min: 1, max: 8, step: 1, default: 1, section: 'Motion' };
const PHASE: ParameterDefinition = { key: 'motion-phase', label: 'Phase offset', min: 0, max: 1, step: .01, default: 0, section: 'Motion' };

const motionBounds = (key: string, d?: ParameterDefinition): [number, number] =>
  d ? [d.min, d.max] : key === 'opacity' ? [0, 1] : key === 'transform.scale' ? [.05, 8] : key === 'transform.rotation' ? [-TAU, TAU] : [-2, 2];

function KeyframeCurve({ mod, onChange, onStart, onEnd }: { mod: Modulation; onChange: (m: Modulation) => void; onStart: () => void; onEnd: () => void }) {
  const dragging = useRef<number | null>(null);
  const points = mod.points;
  const curve = { ...mod, cycles: 1, phase: 0 };
  const line = Array.from({ length: 129 }, (_, i) => `${i ? 'L' : 'M'} ${i / 128 * 260 + 10} ${66 - sampleModulation(curve, i / 128 * TAU, 0) * 47}`).join(' ');
  return <div className="keyframe-editor" title="Drag a key, or focus it and use the arrow keys"><svg viewBox="0 0 280 132" role="group" aria-label="Loop keyframe values" onPointerMove={e => {
    if (dragging.current === null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const value = clamp((66 - (e.clientY - rect.top) / rect.height * 132) / 47, -1, 1);
    onChange({ ...mod, points: points.map((p, i) => i === dragging.current ? { ...p, value } : p) });
  }} onPointerUp={() => { dragging.current = null; onEnd(); }} onPointerCancel={() => { dragging.current = null; onEnd(); }}>
    <path d="M10 19h260M10 66h260M10 113h260M10 10v112M75 10v112M140 10v112M205 10v112M270 10v112" className="curve-grid" />
    <path d={line} className="curve-path" />
    {points.map((p, i) => <g key={i}><circle className="keyframe-hit" cx={p.time * 260 + 10} cy={66 - p.value * 47} r="22" tabIndex={0} role="slider" aria-label={`Keyframe ${i + 1}`} aria-valuemin={-1} aria-valuemax={1} aria-valuenow={p.value} onKeyDown={e => {
      if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault(); onStart();
      const value = e.key === 'Home' ? -1 : e.key === 'End' ? 1 : clamp(p.value + (['ArrowUp', 'ArrowRight'].includes(e.key) ? .05 : -.05), -1, 1);
      onChange({ ...mod, points: points.map((point, index) => index === i ? { ...point, value: Number(value.toFixed(2)) } : point) });
      onEnd();
    }} onPointerDown={e => { onStart(); dragging.current = i; e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId); }} /><circle className="keyframe-dot" cx={p.time * 260 + 10} cy={66 - p.value * 47} r="5" aria-hidden="true" /></g>)}
  </svg></div>;
}

export function MotionEditor({ motionKey, definition, mod, onChange, onStart, onEnd }: { motionKey: string; /** None for the layer's opacity and transform. */ definition?: ParameterDefinition; mod: Modulation | undefined; onChange: (mod: Modulation | undefined) => void; onStart: () => void; onEnd: () => void }) {
  const [min, max] = motionBounds(motionKey, definition), units = unitsOf({ step: .01, ...definition ?? LAYER_SETTINGS.find(d => d.key === motionKey), key: motionKey, min, max });
  return <>
    <div className="finish-parts motion-sources" role="group" aria-label="Motion source">{SOURCES.map(([kind, name, title]) =>
      <button type="button" key={name} title={title} aria-pressed={mod?.kind === kind} onClick={() => { if (mod?.kind !== kind) onChange(kind && { ...(mod ?? defaultMod(kind)), kind }); }}>{name}</button>)}</div>
    {mod && <>
      {mod.kind === 'keyframes' && <KeyframeCurve mod={mod} onChange={onChange} onStart={onStart} onEnd={onEnd} />}
      {!mod.range && <Parameter plain definition={DEPTH} value={mod.amount} animated={false} onChange={amount => onChange({ ...mod, amount })} onStart={onStart} onEnd={onEnd} />}
      <Parameter plain definition={CYCLES} value={mod.cycles} animated={false} onChange={cycles => onChange({ ...mod, cycles })} onStart={onStart} onEnd={onEnd} />
      <Parameter plain definition={PHASE} value={mod.phase} animated={false} onChange={phase => onChange({ ...mod, phase })} onStart={onStart} onEnd={onEnd} />
      <label className="stacked-label" title="Endpoints define the full movement without clipping at the control limits. Depth applies to offset routes.">Range<select aria-label="Animation range" value={mod.range ? 'endpoints' : 'offset'} onChange={e => {
        if (e.target.value === 'endpoints') onChange({ ...mod, range: { min, max } });
        else { const { range: _range, ...rest } = mod; onChange(rest); }
      }}><option value="offset">Offset from base</option><option value="endpoints">Smooth between endpoints</option></select></label>
      {mod.range && <div className="endpoint-controls">{(['min', 'max'] as const).map(end => { const label = end === 'min' ? 'Lower endpoint' : 'Upper endpoint', range = mod.range!;
        return <label key={end}>{label}<NumberBox label={label} min={Number(units.plain(min))} max={Number(units.plain(max))} step="any" value={Number(units.plain(range[end]))} onCommit={shown => { const n = units.parse(String(shown))!; if (end === 'min' ? n < range.max : n > range.min) onChange({ ...mod, range: { ...range, [end]: n } }); }} /></label>; })}</div>}
    </>}
  </>;
}

/** The editor under a setting's row. It opens, and grows, inside the panel's view. */
export function MotionStrip({ label, size, children }: { label: string; /** Changes when the strip grows. */ size: string; children: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  // The braces matter: scrollIntoView returns a promise here, which React would call as the effect's cleanup.
  useEffect(() => { void strip.current?.scrollIntoView({ block: 'nearest' }); }, [size]);
  return <div className="motion-strip" role="group" aria-label={`${label} motion`} ref={strip}>{children}</div>;
}
