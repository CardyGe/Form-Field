import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { cancelDrag, draggedValue } from '../slider-grab';
import { useLive } from './RailRow';

/** Pixels of drag for the whole dial. */
const DRAG = 200;

export interface RackDialProps {
  label: string; /** What it says in the middle. */ read: string; /** 0 to 1. */ at: number; step: number; number?: number;
  /** An animation or a link has it: a hand would only fight it. */ moving?: boolean;
  /** It does nothing until another setting is up. */ asleep?: boolean;
  /** The dial being mapped now. */ chosen?: boolean;
  onStart(): void; onEnd(): void; onTurn(at: number, fine: boolean): void; onReset(): void;
  /** While mapping, a press chooses the dial and turns nothing. */ onChoose?(): void;
  title?: string; children?: ReactNode;
  /** Rows controlled by a dial in the assignment box. */
  rows?: { device: string; keys: string[] };
  /** Its face: the name over it, the number under it. */
  knob: { /** Short enough to stand over it. */ name: string; /** Its usual place, where a drag rests. */ usual?: number; /** Where its arc starts: the middle, for what goes both ways. */ zero: number; /** The stretch it moves over by itself, and where it is in it now. */ stretch?: { from: number; to: number; now(): number | undefined } };
}

/** One dial of the rack: drag up and down, Shift for fine, double-click for its usual value. A press alone changes nothing. */
export function RackDial({ label, read, at, step, number, moving, asleep, chosen, onStart, onEnd, onTurn, onReset, onChoose, title, knob, rows }: RackDialProps) {
  const held = useRef<{ y: number; from: number; start: number; fine: boolean } | null>(null), latest = useRef(at), box = useRef<HTMLDivElement>(null), stop = useRef<() => void>(undefined);
  useLive(box, !!knob.stretch, () => knob.stretch?.now());
  latest.current = at;
  const ended = useRef(onEnd);
  ended.current = onEnd;
  // Taken away mid-drag, by a knob or another layer: the step of Undo still ends.
  useEffect(() => () => { stop.current?.(); if (held.current) ended.current(); }, []);
  // Only inspect the current device on focus. Moving a dial never triggers layout or scrolling.
  const marked = useRef<HTMLElement[]>([]);
  const clearRows = () => { for (const row of marked.current) row.classList.remove('dial-target'); marked.current = []; };
  useEffect(() => clearRows, []);
  const markRows = () => {
    if (!rows || onChoose) return;
    const device = box.current?.closest('.rl-rack')?.querySelector(`[data-device="${CSS.escape(rows.device)}"]`);
    if (!device) return;
    marked.current = [...device.querySelectorAll<HTMLElement>('[data-key], [data-live-label]')].filter(row =>
      row.dataset.key ? rows.keys.includes(row.dataset.key) : row.dataset.liveLabel === label);
    for (const row of marked.current) row.classList.add('dial-target');
  };
  const free = !moving && !onChoose;
  const drop = () => { if (!held.current) return; held.current = null; stop.current?.(); onEnd(); };
  /** Esc puts it back, as on a slider. */
  const grab = (y: number, fine: boolean) => {
    const start = at, esc = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || !held.current) return; e.preventDefault(); e.stopPropagation(); cancelDrag(() => onTurn(start, true)); drop(); };
    held.current = { y, from: at, start, fine }; window.addEventListener('keydown', esc, true); document.body.classList.add('rl-held');
    stop.current = () => { window.removeEventListener('keydown', esc, true); document.body.classList.remove('rl-held'); };
    onStart();
  };
  const move = (e: PointerEvent) => {
    const from = held.current;
    if (!from) return;
    if (from.fine !== e.shiftKey) held.current = { ...from, y: e.clientY, from: latest.current, fine: e.shiftKey };
    const { y, from: start } = held.current!;
    if (e.clientY === y) return;
    const to = draggedValue(start, y - e.clientY, DRAG, 0, 1, e.shiftKey, knob.usual);
    onTurn(to, e.shiftKey || to === knob.usual);
  };
  const key = (e: KeyboardEvent) => {
    if (onChoose) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onChoose(); } return; }
    const way = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowDown', 'ArrowLeft'].includes(e.key) ? -1 : 0;
    if (!way || !free) return;
    e.preventDefault(); e.stopPropagation(); onStart();
    onTurn(Math.min(1, Math.max(0, at + way * step * (e.shiftKey ? .1 : 1))), e.shiftKey);
  };
  return <div ref={box} onFocus={markRows} onBlur={clearRows} className={`rk-dial knob${moving ? ' moving' : ''}${asleep ? ' asleep' : ''}${chosen ? ' chosen' : ''}`} role={onChoose ? 'button' : 'slider'} tabIndex={0} aria-label={label} aria-pressed={onChoose ? !!chosen : undefined} aria-disabled={moving && !onChoose || undefined}
    {...(onChoose ? {} : { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(at * 100), 'aria-valuetext': read })}
    title={title ?? `${label}${moving ? '\nMoving by itself now' : '\nDrag up or down · Shift for fine · double-click to reset'}`}
    onPointerDown={e => { if (e.button !== 0 || e.ctrlKey) return; if (onChoose) { onChoose(); return; } if (!free) return; e.currentTarget.setPointerCapture(e.pointerId); grab(e.clientY, e.shiftKey); }}
    onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}
    onDoubleClick={() => { if (free) onReset(); }} onKeyDown={key} onKeyUp={e => { if (e.key.startsWith('Arrow')) onEnd(); }}>
    <KnobFace label={knob.name} read={onChoose ? String(number) : read} at={at} lo={knob.stretch ? knob.stretch.from : Math.min(at, knob.zero)} hi={knob.stretch ? knob.stretch.to : Math.max(at, knob.zero)} />
  </div>;
}
/** An arc for how far it is, a needle for where it stands. */
export function KnobArc({ at, lo = 0, hi = at }: { at: number; lo?: number; hi?: number }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true" style={{ '--set': at } as CSSProperties}><circle className="cap" cx="24" cy="24" r="14.5" /><circle className="arc" cx="24" cy="24" r="20.5" pathLength="360" strokeDasharray="270 360" /><circle className="on" cx="24" cy="24" r="20.5" pathLength="360" strokeDasharray={`0 ${lo * 270} ${(hi - lo) * 270} 360`} /><line className="needle" x1="24" x2="24" y1="18" y2="11.5" /></svg>;
}
export function KnobFace({ label, read, at, lo, hi }: { label: string; read: string; at: number; lo: number; hi: number }) {
  return <><span className="rk-dial-name">{label}</span><KnobArc at={at} lo={lo} hi={hi} /><output>{read}</output></>;
}
/** A place with nothing on it. */
export function EmptyDial({ number, chosen, onChoose }: { number: number; chosen?: boolean; onChoose?: () => void }) {
  const body = <KnobFace label={onChoose ? 'Empty' : ''} read={onChoose ? String(number) : ''} at={0} lo={0} hi={0} />;
  return onChoose ? <button type="button" className={`rk-dial knob${chosen ? ' chosen' : ''}`} aria-label={`Dial ${number}, empty`} aria-pressed={!!chosen} onClick={onChoose}>{body}</button> : <div className="rk-dial empty knob">{body}</div>;
}
