/**
 * The macro bar at the top of the layer inspector (Create, and the clip sidebar in Perform): the settings the look's
 * maker pinned, as dials, then snapshots A to D and randomise. Every change is an ordinary layer edit, so undo, the
 * autosave and the live copies in Perform clips and Map shapes work as they do for any other control.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Layer, MacroSlot, ParameterDefinition } from '../shared/types';
import { MACRO_PINS_MAX, MACRO_SLOTS, fineStep, macroDefinitions } from '../core/project';
import { pinsOf, visiblePinsOf, randomisePinned, recallSnapshot, setPinned, snapshotFilled, storeSnapshot, undoRandomise, unpinMacro } from '../core/macros';

const SIZE = 30, RADIUS = 12, SWEEP = 270;
const ARC = 2 * Math.PI * RADIUS * SWEEP / 360, FULL = 2 * Math.PI * RADIUS;
/** A full range takes this many pixels of vertical drag, as on the Perform knobs. */
const DRAG = 140;
const primary = (e: PointerEvent) => e.button === 0 && !e.ctrlKey;

/** One pinned setting as a dial. Without `onUnpin` (Perform's live dials) Delete does nothing; `disabled` makes it read-only. */
export function Dial({ d, value, onStart, onEnd, onSet, onUnpin, onContextMenu, disabled }: { onContextMenu?: (e: React.MouseEvent) => void; d: ParameterDefinition; value: number; onStart: () => void; onEnd: () => void; onSet: (value: number, step: number) => void; onUnpin?: () => void; disabled?: boolean }) {
  const drag = useRef<{ y: number; from: number; fine: boolean } | null>(null), latest = useRef(value);
  latest.current = value;
  const range = d.max - d.min, fraction = range > 0 ? Math.min(1, Math.max(0, (value - d.min) / range)) : 0;
  const fine = fineStep(d), precision = Math.min(7, Math.max(0, Math.ceil(-Math.log10(fine))));
  const shown = String(Number(value.toFixed(precision)));
  const end = () => { if (drag.current) { drag.current = null; onEnd(); } };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    // Shift moves at a tenth of the speed, from where Shift went down.
    if (drag.current.fine !== e.shiftKey) drag.current = { y: e.clientY, from: latest.current, fine: e.shiftKey };
    const { y, from } = drag.current;
    onSet(from + (y - e.clientY) / DRAG * range * (e.shiftKey ? .1 : 1), e.shiftKey ? fine : d.step);
  };
  const key = (e: KeyboardEvent) => {
    if (disabled) return;
    if (onUnpin && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); e.stopPropagation(); onUnpin(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); onStart();
    const by = e.shiftKey ? fine : d.step;
    onSet(value + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? by : -by), fine);
  };
  return <div className="macro" onContextMenu={onContextMenu} title={`${d.label}${d.description ? `: ${d.description}` : ''}\nDrag up or down · Shift for fine · double-click to reset${onUnpin ? ' · Delete to unpin' : ''}`}>
    <div className="macro-dial" role="slider" tabIndex={0} aria-label={`Macro: ${d.label}`} aria-disabled={disabled || undefined} aria-valuemin={d.min} aria-valuemax={d.max} aria-valuenow={Number(value.toFixed(precision))} aria-valuetext={shown}
      onPointerDown={e => { if (!primary(e) || disabled) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, from: value, fine: e.shiftKey }; onStart(); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onDoubleClick={() => { if (disabled) return; onStart(); onSet(d.default, fine); onEnd(); }}
      onKeyDown={key} onKeyUp={e => { if (e.key.startsWith('Arrow')) onEnd(); }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <g transform={`rotate(${90 + (360 - SWEEP) / 2} ${SIZE / 2} ${SIZE / 2})`} fill="none" strokeWidth="3" strokeLinecap="round">
          <circle className="macro-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeDasharray={`${ARC} ${FULL}`} />
          {fraction > 0 && <circle className="macro-fill" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeDasharray={`${ARC * fraction} ${FULL}`} />}
        </g>
      </svg>
    </div>
    <span className="macro-name">{d.label}</span><span className="macro-value" aria-hidden="true">{shown}</span>
  </div>;
}

/**
 * `fold` (Create): while the layer only has its kind's default pins, the bar is a closed fold of dials, so the inspector
 * keeps its height; snapshots and randomise appear once the bar is the maker's own (a pin, an unpin or a store).
 */
export function MacroBar({ layer, edit, onStart, onEnd, fold = false }: { layer: Layer; edit: (change: (l: Layer) => Layer) => void; onStart: () => void; onEnd: () => void; fold?: boolean }) {
  const pins = pinsOf(layer), shown = visiblePinsOf(layer), defs = macroDefinitions(layer.kind);
  const [flash, setFlash] = useState<{ slot: MacroSlot; stored: boolean } | null>(null), [storing, setStoring] = useState(false);
  // What the last randomise replaced, for the layer it was done on.
  const [before, setBefore] = useState<{ id: string; values: Record<string, number> } | null>(null);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 700); return () => clearTimeout(t); }, [flash]);
  if (!pins.length) return <section className="macro-bar" aria-label="Macros"><h3 title="The pin shows when you hover a control.">Macros<em className="macro-empty">Pin a control to play it here.</em><span>0 of {MACRO_PINS_MAX}</span></h3></section>;
  const dials = <div className="macro-dials">{shown.map(key => { const d = defs.find(x => x.key === key); return d && <Dial key={key} d={d} value={layer.params[key] ?? d.default} onStart={onStart} onEnd={onEnd}
    onSet={(value, step) => edit(l => setPinned(l, key, value, step))} onUnpin={() => edit(l => unpinMacro(l, key))} />; })}</div>;
  if (!layer.macros) return <details className="macro-bar macro-defaults" aria-label="Macros" open={!fold}>
    <summary title="This kind's default dials. Pin, unpin or store a snapshot to make the bar your own.">Macros<span>{shown.length} default</span></summary>{dials}</details>;
  const canUndo = before?.id === layer.id;
  const slot = (s: MacroSlot, shift: boolean) => {
    const filled = snapshotFilled(layer, s);
    if (shift || storing) edit(l => storeSnapshot(l, s));
    else if (filled) edit(l => recallSnapshot(l, s));
    else return;
    setFlash({ slot: s, stored: shift || storing }); setStoring(false);
  };
  return <section className="macro-bar" aria-label="Macros">
    <h3>Macros<span>{pins.length} of {MACRO_PINS_MAX}</span></h3>
    {dials}
    <div className="macro-slots" role="group" aria-label="Snapshots">{MACRO_SLOTS.map(s => { const filled = snapshotFilled(layer, s), on = flash?.slot === s;
      return <button key={s} type="button" className={`secondary-button macro-slot${filled ? ' filled' : ''}${on ? ' flash' : ''}`} aria-label={`Snapshot ${s}`} aria-description={filled ? 'Stored' : 'Empty'}
        data-state={on ? (flash!.stored ? 'stored' : 'recalled') : undefined}
        title={storing ? `Store the pinned values in ${s}` : filled ? `Recall ${s} · Shift-click to store here instead` : `${s} is empty · Shift-click or use Store to keep the pinned values here`}
        onClick={e => slot(s, e.shiftKey)}>{s}</button>; })}</div>
    <div className="macro-actions">
      <button type="button" className="text-button macro-action" aria-pressed={storing} title="Click a snapshot to store the pinned values in it" onClick={() => setStoring(v => !v)}>Store</button>
      <button type="button" className="text-button macro-action" title="Move the pinned controls a little, at random" onClick={() => { const seed = Math.floor(Math.random() * 0x100000000); setBefore({ id: layer.id, values: randomisePinned(layer, seed).before }); edit(l => randomisePinned(l, seed).layer); }}>Randomise</button>
      <button type="button" className="text-button macro-action" disabled={!canUndo} title="Put the pinned controls back as they were before Randomise" onClick={() => { if (before) edit(l => undoRandomise(l, before.values)); setBefore(null); }}>Undo random</button>
    </div>
  </section>;
}
