import { useEffect, useState, type CSSProperties } from 'react';
import { MACRO_SLOTS } from '../../core/project';
import { DIAL_COUNT, dialState, dialsOf, effectOf, randomDials, settingName, recallDeviceSnapshot, setName, snapshotOf, storeDeviceSnapshot, turnDial, type DeviceId, type DialSets, type DialTarget } from '../../rack/dials';
import type { Layer, MacroSlot } from '../../shared/types';
import { Icon } from '../LayerControls';
import { accentOf } from './device-look';
import { setDials, withDial } from './rack-store';
import { EmptyDial, RackDial } from './RackDial';
import type { PanelSpec, PlainDial } from './PanelDevice';

interface Props {
  /** A device of the screen's own, with dials that are not a layer's settings. */ plain?: PanelSpec;
  layer: Layer; device: DeviceId; title: string; sets: DialSets;
  /** The dial being mapped, or null while they are played. */ mapping: number | null; onMapping(dial: number | null): void;
  edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void;
}

const shown = (d: PlainDial) => `${d.step >= 1 ? Math.round(d.value) : Number(d.value.toFixed(2))}${d.unit?.trim() === '°' ? '°' : ''}`;
function PlainBox({ spec, onStart, onEnd }: { spec: PanelSpec; onStart(): void; onEnd(): void }) {
  return <section className="rk-box" aria-label="Dials" style={{ '--dev': spec.accent } as CSSProperties}>
    <header><strong title={spec.name}>{spec.name}</strong></header>
    <div className="rk-dials">{Array.from({ length: DIAL_COUNT }, (_, i) => {
      const d = spec.dials?.[i];
      return d ? <RackDial key={`${spec.id} ${d.key}`} number={i + 1} label={d.label} read={shown(d)} at={(d.value - d.min) / (d.max - d.min)} step={d.step / (d.max - d.min)} moving={d.moving} asleep={d.asleep} onStart={onStart} onEnd={onEnd}
        onTurn={at => d.set(snapPlain(d, at))} onReset={() => { onStart(); d.set(d.reset); onEnd(); }} /> : <EmptyDial key={i} number={i + 1} />;
    })}</div>
  </section>;
}
/** A dial's place as its setting's value, on its steps. */
export const snapPlain = (d: Pick<PlainDial, 'min' | 'max' | 'step'>, at: number): number => { const raw = d.min + Math.min(1, Math.max(0, at)) * (d.max - d.min); return Math.min(d.max, Math.max(d.min, Number((d.min + Math.round((raw - d.min) / d.step) * d.step).toFixed(6)))); };

/** The selected device's eight dials: what the MIDImix's top row plays. */
export function DialBox(props: Props) { return props.plain ? <PlainBox spec={props.plain} onStart={props.onStart} onEnd={props.onEnd} /> : <LayerBox {...props} />; }
function LayerBox({ layer, device, title, sets, mapping, onMapping, edit, onStart, onEnd }: Props) {
  const dials = dialsOf(layer, device, sets);
  const [storing, setStoring] = useState(false);
  useEffect(() => setStoring(false), [device, layer.id]);
  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const slot = (s: MacroSlot, store: boolean) => {
    if (store) act(l => storeDeviceSnapshot(l, device, s, sets)); else if (snapshotOf(layer, device, s)) act(l => recallDeviceSnapshot(l, device, s));
    setStoring(false);
  };
  return <section className={`rk-box${mapping === null ? '' : ' mapping'}`} aria-label="Dials" style={{ '--dev': accentOf(layer, device) } as CSSProperties}>
    <header><strong title={title}>{title}</strong><button type="button" className="rk-word" aria-pressed={mapping !== null} title="Choose what each dial moves" onClick={() => onMapping(mapping === null ? 0 : null)}>{mapping === null ? 'Assign' : 'Done'}</button></header>
    <div className="rk-dials">{Array.from({ length: DIAL_COUNT }, (_, i) => {
      const state = dialState(layer, device, dials[i]), choose = mapping === null ? undefined : () => onMapping(i);
      return state ? <RackDial key={`${layer.id} ${device} ${i} ${state.targets[0].d.key}`} number={i + 1} label={state.label} read={state.read} at={state.at} step={state.step} moving={state.moving} asleep={state.asleep} chosen={mapping === i} onChoose={choose} onStart={onStart} onEnd={onEnd}
        onTurn={(at, fine) => edit(l => { const now = dialState(l, device, dials[i]); return now ? turnDial(l, now, at, fine) : l; })}
        onReset={() => act(l => state.targets.reduce((to, t) => turnDial(to, { ...state, targets: [{ ...t, from: 0, to: 1 }] }, (t.d.default - t.d.min) / (t.d.max - t.d.min), true), l))} />
        : <EmptyDial key={i} number={i + 1} chosen={mapping === i} onChoose={choose} />;
    })}</div>
    <footer>{device !== 'layer' && MACRO_SLOTS.map(s => { const filled = !!snapshotOf(layer, device, s);
      return <button key={s} type="button" className={`rk-slot${filled ? ' filled' : ''}`} aria-label={`Snapshot ${s}`} aria-description={filled ? 'Stored' : 'Empty'}
        title={storing ? `Keep the dials in ${s}` : filled ? `Bring back ${s} · Shift-click to store here` : `${s} is empty · Shift-click to store here`} onClick={e => slot(s, e.shiftKey || storing)}>{s}</button>; })}
      {device !== 'layer' && <button type="button" className="rk-word" aria-pressed={storing} title="Then press A, B, C or D to keep the dials there" onClick={() => setStoring(v => !v)}>Store</button>}
      <button type="button" className="rk-word" title="Move the dials a little, at random" onClick={() => act(l => randomDials(l, device, sets, Math.floor(Math.random() * 0x100000000)))}>Random</button></footer>
  </section>;
}

/** What the chosen dial moves, beside the dials while they are mapped: each setting's stretch of its range, and which way. */
export function DialMap({ layer, device, title, sets, dial, onDone }: { layer: Layer; device: DeviceId; title: string; sets: DialSets; dial: number; onDone(): void }) {
  const dials = dialsOf(layer, device, sets), targets = dials[dial] ?? [], state = dialState(layer, device, targets), name = setName(layer, device);
  const change = (key: string, next: Partial<DialTarget> | null) => setDials(name, withDial(dials, dial, targets.flatMap(t => t.key !== key ? [t] : next ? [{ ...t, ...next }] : [])));
  const share = (label: string, value: number, set: (n: number) => void) => <label>{label}<input type="number" min={0} max={100} step={1} defaultValue={Math.round(value * 100)} key={value} aria-label={`${label}, percent`}
    onBlur={e => { const n = Number(e.target.value); if (e.target.value && Number.isFinite(n)) set(Math.min(1, Math.max(0, n / 100))); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />%</label>;
  return <section className="rk-panel rk-map" aria-label={`Dial ${dial + 1}`}>
    <header><strong>Dial {dial + 1}</strong><span>{targets.length ? '' : `Press a setting of ${title}`}</span><button type="button" className="rk-icon" aria-label="Done mapping" title="Done" onClick={onDone}><Icon name="close" size={13} /></button></header>
    {targets.map(t => { const d = state?.targets.find(s => s.d.key === t.key)?.d, label = d ? settingName(d, device) : t.key, from = t.from ?? 0, to = t.to ?? 1; return <div className="rk-target" key={t.key}>
      <b>{label}</b>{share('From', from, n => change(t.key, { from: n }))}{share('To', to, n => change(t.key, { to: n }))}
      <button type="button" className="rk-word" title="Turn it the other way" onClick={() => change(t.key, { from: to, to: from })}>Reverse</button>
      <button type="button" className="rk-icon" aria-label={`Take ${label} off this dial`} title="Take off" onClick={() => change(t.key, null)}><Icon name="close" size={12} /></button></div>; })}
    <footer><p>One dial can move several settings. {device === 'layer' ? '' : effectOf(device) ? 'Every look with this effect uses these dials.' : 'Every look of this instrument uses these dials.'}</p>
      <button type="button" className="rk-word" disabled={!sets[name]} title="Back to the ready-made dials" onClick={() => setDials(name, null)}>Reset dials</button></footer>
  </section>;
}
