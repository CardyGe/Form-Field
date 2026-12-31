import { useEffect, useState, type CSSProperties } from 'react';
import { MACRO_SLOTS } from '../../core/project';
import { DIAL_COUNT, definitionOf, dialState, dialsOf, randomDials, recallDeviceSnapshot, setName, snapshotOf, storeDeviceSnapshot, turnDial, writeSetting, type Dial, type DeviceId, type DialSets, type DialState, type DialTarget } from '../../rack/dials';
import { stretchOf } from '../../rack/moving';
import { dialName } from '../../rack/names';
import { usualOf } from '../../rack/usual';
import type { Layer, MacroSlot } from '../../shared/types';
import { accentOf } from './device-look';
import { setDials, withDial } from './rack-store';
import { EmptyDial, RackDial } from './RackDial';
import { plainUnits } from '../../rack/units';
import type { PanelSpec, PlainDial } from './PanelDevice';

interface Props {
  /** It gives its room to a device with every setting on show. */ away?: boolean;
  /** A device of the screen's own, with dials that are not a layer's settings. */ plain?: PanelSpec;
  layer: Layer; device: DeviceId; title: string; sets: DialSets;
  /** The dial being mapped, or null while they are played. */ mapping: number | null; onMapping(dial: number | null): void;
  edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void;
  /** The chosen setting while they are assigned, and where one that moves by itself is. `own`: the screen keeps the dials, one setting on each. */ rail: { target: string | null; own?: boolean; now(key: string): number | undefined };
}

function PlainBox({ away, spec, onStart, onEnd }: { away?: boolean; spec: PanelSpec; onStart(): void; onEnd(): void }) {
  return <section className={`rk-box plain${away ? ' away' : ''}`} inert={away} aria-label="Dials" style={{ '--dev': spec.accent } as CSSProperties}>
    <header><strong title={spec.name}>{spec.name}</strong></header>
    <div className="rk-dials">{Array.from({ length: DIAL_COUNT }, (_, i) => {
      const d = spec.dials?.[i];
      return d ? <RackDial rows={{ device: spec.id, keys: [d.key] }} key={`${spec.id} ${d.key}`} number={i + 1} label={d.label} knob={{ name: d.label, usual: (d.reset - d.min) / (d.max - d.min), zero: d.min < 0 && d.max > 0 ? -d.min / (d.max - d.min) : 0 }} read={plainUnits(d).show(d.value)} at={(d.value - d.min) / (d.max - d.min)} step={d.step / (d.max - d.min)} moving={d.moving} asleep={d.asleep} onStart={onStart} onEnd={onEnd}
        onTurn={at => d.set(snapPlain(d, at))} onReset={() => { onStart(); d.set(d.reset); onEnd(); }} /> : <EmptyDial key={i} number={i + 1} />;
    })}</div>
  </section>;
}
/** A dial's place as its setting's value, on its steps. */
export const snapPlain = (d: Pick<PlainDial, 'min' | 'max' | 'step'>, at: number): number => { const raw = d.min + Math.min(1, Math.max(0, at)) * (d.max - d.min); return Math.min(d.max, Math.max(d.min, Number((d.min + Math.round((raw - d.min) / d.step) * d.step).toFixed(6)))); };

/** The selected device's eight dials: what the MIDImix's top row plays. */
export function DialBox(props: Props) { return props.plain ? <PlainBox away={props.away} spec={props.plain} onStart={props.onStart} onEnd={props.onEnd} /> : <LayerBox {...props} />; }
function LayerBox({ away, layer, device, title, sets, mapping, onMapping, edit, onStart, onEnd, rail }: Props) {
  const dials = dialsOf(layer, device, sets), name = setName(layer, device);
  /** A dial in the knob's look: its usual place, its middle, and the stretch its setting moves over by itself. */
  const knobOf = (state: DialState) => {
    const { d, from, to } = state.targets[0], place = (v: number) => Math.min(1, Math.max(0, ((v - d.min) / (d.max - d.min) - from) / (to - from || 1))), over = stretchOf(layer, d.key);
    return { name: dialName(state.label, device), usual: place(usualOf(layer, d.key)), zero: d.min < 0 && d.max > 0 ? place(0) : 0,
      stretch: over ? { from: Math.min(place(over.from), place(over.to)), to: Math.max(place(over.from), place(over.to)), now: () => { const v = rail.now(d.key); return v === undefined ? undefined : place(v); } } : undefined };
  };
  const [storing, setStoring] = useState(false);
  useEffect(() => setStoring(false), [device, layer.id]);
  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const slot = (s: MacroSlot, store: boolean) => {
    if (store) act(l => storeDeviceSnapshot(l, device, s, sets)); else if (snapshotOf(layer, device, s)) act(l => recallDeviceSnapshot(l, device, s));
    setStoring(false);
  };
  return <section className={`rk-box${mapping === null ? '' : ' mapping'}${away ? ' away' : ''}`} inert={away} aria-label="Dials" style={{ '--dev': accentOf(layer, device) } as CSSProperties}>
    <header><strong title={title}>{title}</strong>{!rail.own && mapping !== null && <button type="button" className="rk-word" disabled={!sets[name]} title="Back to the ready-made dials" onClick={() => setDials(name, null)}>Reset dials</button>}<button type="button" className="rk-word" aria-pressed={mapping !== null} title={mapping === null ? 'Choose what each dial moves' : undefined} onClick={() => onMapping(mapping === null ? 0 : null)}>{mapping === null ? 'Assign' : 'Done'}</button></header>
    <div className="rk-dials">{Array.from({ length: DIAL_COUNT }, (_, i) => {
      const state = dialState(layer, device, dials[i]), choose = mapping === null ? undefined : () => onMapping(i);
      return state ? <RackDial rows={{ device, keys: state.targets.map(t => t.d.key) }} key={`${layer.id} ${device} ${i} ${state.targets[0].d.key}`} number={i + 1} label={state.label} read={state.read} at={state.at} step={state.step} knob={knobOf(state)} moving={state.targets.some(t => fixed(layer, t.d.key))} asleep={state.asleep} chosen={mapping === i} onChoose={choose} onStart={onStart} onEnd={onEnd}
        onTurn={(at, fine) => edit(l => { const now = dialState(l, device, dials[i]); return now ? turnDial(l, now, at, fine) : l; })}
        onReset={() => act(l => state.targets.reduce((to, t) => writeSetting(to, t.device, t.d.key, usualOf(l, t.d.key)), l))} />
          : <EmptyDial key={i} number={i + 1} chosen={mapping === i} onChoose={choose} />;
    })}</div>
    {mapping !== null ? rail.own ? <footer><span>Press a setting to put it on or take it off</span></footer> : <TargetFoot layer={layer} device={device} dials={dials} dial={mapping} target={rail.target} /> : <footer>{device !== 'layer' && MACRO_SLOTS.map(s => { const filled = !!snapshotOf(layer, device, s);
      return <button key={s} type="button" className={`rk-slot${filled ? ' filled' : ''}`} aria-label={`Snapshot ${s}`} aria-description={filled ? 'Stored' : 'Empty'}
        title={storing ? `Keep the dials in ${s}` : filled ? `Bring back ${s} · Shift-click to store here` : `${s} is empty · Shift-click to store here`} onClick={e => slot(s, e.shiftKey || storing)}>{s}</button>; })}
      {device !== 'layer' && <button type="button" className="rk-word" aria-pressed={storing} title="Then press A, B, C or D to keep the dials there" onClick={() => setStoring(v => !v)}>Store</button>}
      <button type="button" className="rk-word" title="Move the dials a little, at random" onClick={() => act(l => randomDials(l, device, sets, Math.floor(Math.random() * 0x100000000)))}>Random</button></footer>}
  </section>;
}
/** An animation between two endpoints, or a link that is the value, takes no notice of a hand. */
const fixed = (layer: Layer, key: string): boolean => !!layer.modulations[key]?.range || !!layer.links?.some(l => l.on && l.target === key && l.mode === 'control');

const percent = (label: string, value: number, set: (n: number) => void) => <label>{label}<input type="text" inputMode="numeric" defaultValue={Math.round(value * 100)} key={value} aria-label={`${label}, percent`}
  onBlur={e => { const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n)) set(Math.min(1, Math.max(0, n / 100))); else e.target.value = String(Math.round(value * 100)); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>;
/** The stretch the chosen setting covers on its dial, and which way. */
function TargetFoot({ layer, device, dials, dial, target }: { layer: Layer; device: DeviceId; dials: readonly Dial[]; dial: number; target: string | null }) {
  const targets = dials[dial] ?? [], t = targets.find(x => x.key === target) ?? targets.at(-1);
  if (!t) return <footer><span>Press a setting</span></footer>;
  const from = t.from ?? 0, to = t.to ?? 1, d = definitionOf(layer, t.key);
  const change = (next: Partial<DialTarget> | null) => setDials(setName(layer, device), withDial(dials, dial, targets.flatMap(x => x.key !== t.key ? [x] : next ? [{ ...x, ...next }] : [])));
  return <footer className="target" aria-label={d?.label}>{percent('From', from, n => change({ from: n }))}{percent('To', to, n => change({ to: n }))}
    <button type="button" className="rk-word" title={`Turn ${d?.label ?? 'it'} the other way`} onClick={() => change({ from: to, to: from })}>Reverse</button>
    <button type="button" className="rk-word" title={`Take ${d?.label ?? 'it'} off this dial`} onClick={() => change(null)}>Take off</button></footer>;
}
