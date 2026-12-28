import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/** Pixels of drag for the whole dial. */
const DRAG = 150;

export interface RackDialProps {
  label: string; /** What it says in the middle. */ read: string; /** 0 to 1. */ at: number; step: number; number?: number;
  /** An animation or a link has it: a hand would only fight it. */ moving?: boolean;
  /** It does nothing until another setting is up. */ asleep?: boolean;
  /** The dial being mapped now. */ chosen?: boolean;
  onStart(): void; onEnd(): void; onTurn(at: number, fine: boolean): void; onReset(): void;
  /** While mapping, a press chooses the dial and turns nothing. */ onChoose?(): void;
  title?: string; children?: ReactNode;
}

/** One dial of the rack: drag up and down, Shift for fine, double-click for its usual value. A press alone changes nothing. */
export function RackDial({ label, read, at, step, number, moving, asleep, chosen, onStart, onEnd, onTurn, onReset, onChoose, title }: RackDialProps) {
  const held = useRef<{ y: number; from: number; fine: boolean } | null>(null), latest = useRef(at);
  latest.current = at;
  const ended = useRef(onEnd);
  ended.current = onEnd;
  // Taken away mid-drag, by a knob or another layer: the step of Undo still ends.
  useEffect(() => () => { if (held.current) ended.current(); }, []);
  const free = !moving && !onChoose;
  const drop = () => { if (held.current) { held.current = null; onEnd(); } };
  const move = (e: PointerEvent) => {
    const from = held.current;
    if (!from) return;
    if (from.fine !== e.shiftKey) held.current = { y: e.clientY, from: latest.current, fine: e.shiftKey };
    const { y, from: start } = held.current!;
    if (e.clientY !== y) onTurn(Math.min(1, Math.max(0, start + (y - e.clientY) / DRAG * (e.shiftKey ? .1 : 1))), e.shiftKey);
  };
  const key = (e: KeyboardEvent) => {
    if (onChoose) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onChoose(); } return; }
    const way = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowDown', 'ArrowLeft'].includes(e.key) ? -1 : 0;
    if (!way || !free) return;
    e.preventDefault(); e.stopPropagation(); onStart();
    onTurn(Math.min(1, Math.max(0, at + way * step * (e.shiftKey ? .1 : 1))), e.shiftKey);
  };
  return <div className={`rk-dial${moving ? ' moving' : ''}${asleep ? ' asleep' : ''}${chosen ? ' chosen' : ''}`} role={onChoose ? 'button' : 'slider'} tabIndex={0} aria-label={label} aria-pressed={onChoose ? !!chosen : undefined} aria-disabled={moving && !onChoose || undefined}
    {...(onChoose ? {} : { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(at * 100), 'aria-valuetext': read })}
    title={title ?? `${label}${moving ? '\nMoving by itself now' : '\nDrag up or down · Shift for fine · double-click to reset'}`}
    onPointerDown={e => { if (e.button !== 0 || e.ctrlKey) return; if (onChoose) { onChoose(); return; } if (!free) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = { y: e.clientY, from: at, fine: e.shiftKey }; onStart(); }}
    onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}
    onDoubleClick={() => { if (free) onReset(); }} onKeyDown={key} onKeyUp={e => { if (e.key.startsWith('Arrow')) onEnd(); }}>
    <span className="rk-ring" style={{ '--at': at } as CSSProperties} aria-hidden="true"><i /><b>{read}</b></span>
    {number !== undefined && <small aria-hidden="true">{number}</small>}<span className="rk-dial-name">{label}</span>
  </div>;
}
/** A place with nothing on it. */
export function EmptyDial({ number, chosen, onChoose }: { number?: number; chosen?: boolean; onChoose?: () => void }) {
  const body = <><span className="rk-ring none" aria-hidden="true" />{number !== undefined && <small aria-hidden="true">{number}</small>}<span className="rk-dial-name">{onChoose ? 'Empty' : ''}</span></>;
  return onChoose ? <button type="button" className={`rk-dial${chosen ? ' chosen' : ''}`} aria-label={`Dial ${(number ?? 0)}, empty`} aria-pressed={!!chosen} onClick={onChoose}>{body}</button> : <div className="rk-dial empty">{body}</div>;
}
