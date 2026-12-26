import { performService } from '../perform/service';
import { Fragment, useEffect, type MouseEvent } from 'react';
import { useLearning } from './react-learn';
import { askKnobPin } from './KnobPinMenu';
import { pinFollowed, setOverlayOpen, useFollow, useOverlayOpen, type FollowState } from './midi-follow-store';

export interface OverlayCell { row: number; strip: number; label: string; valueText: string; ring: number; state: 'on' | 'empty' | 'waiting' | 'pinned' }

const decimals = (step: number) => step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));

/** The 24 knobs, row by row, as the overlay draws them. Pure. */
export function overlayCells(follow: FollowState): OverlayCell[] {
  return follow.slots.map((slot, knob) => {
    const row = Math.floor(knob / 8), strip = knob % 8;
    if (!slot) return { row, strip, label: '', valueText: '', ring: 0, state: 'empty' };
    const value = follow.values[knob];
    const ring = value === null ? 0 : Math.max(0, Math.min(1, (value - slot.min) / (slot.max - slot.min)));
    return { row, strip, label: slot.label, valueText: value === null ? '' : (follow.texts?.[knob] ?? value.toFixed(decimals(slot.step))) + (follow.waiting[knob] && follow.turn[knob] ? ` ${follow.turn[knob] === 'up' ? '↑' : '↓'}` : ''), ring,
      state: follow.waiting[knob] ? 'waiting' : follow.pinned[knob] ? 'pinned' : 'on' };
  });
}

/** What every MIDImix control does for the selected shape or clip. Opens with ⇧⌘M; follows the selection live. */
export default function MidiOverlay() {
  const open = useOverlayOpen(), follow = useFollow(), learning = useLearning() !== null;
  useEffect(() => {
    if (!open || learning) return;
    // Esc cancels a menu, a field or a learn first; it closes the overlay only when nothing else wanted it.
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (e.key === 'Escape' && !e.defaultPrevented && !typing) setOverlayOpen(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, learning]);
  if (!open) return null;
  const cells = follow ? overlayCells(follow) : [];
  // The way to clear a pin on a setting no screen shows as a control.
  const menu = (e: MouseEvent, i: number) => {
    const slot = follow?.slots[i], kind = follow?.kinds[i];
    if (slot && kind) askKnobPin(e, { kind, pins: follow.pinned[i] ? { [i]: slot.key } : {}, set: (knob, key) => pinFollowed(kind, knob, key) }, slot);
  };
  return <div className="mm-overlay" role="dialog" aria-label="MIDI map">
    <div className="mm-head"><b>{follow?.title || 'MIDI map'}</b><span>{follow?.surface === 'perform' ? 'Perform' : follow?.surface === 'map' ? 'Map' : follow?.surface === 'create' && !performService().running ? 'Bank ◀ ▶ steps through the devices' : ''}</span>
      <button type="button" aria-label="Close MIDI map" onClick={() => setOverlayOpen(false)}>×</button></div>
    {(follow?.note || !follow) && <p className="mm-note">{follow?.note ?? 'Select a shape in Map or a clip in Perform'}</p>}
    <div className={`mm-grid${follow?.rows ? ' named' : ''}`}>{cells.map((cell, i) => <Fragment key={i}>{i % 8 === 0 && follow?.rows && <b className="mm-row" title={follow.rows[i / 8]}>{follow.rows[i / 8]}</b>}<div className={`mm-cell ${cell.state}`} title={follow?.slots[i] ? `${follow.slots[i]!.control} · ${follow.slots[i]!.label}` : 'Empty'}
      data-cc={follow?.slots[i]?.cc} onContextMenu={e => menu(e, i)}>
      <span className="mm-label">{cell.label}</span><span className="mm-value">{cell.valueText}</span><i style={{ width: `${Math.round(cell.ring * 100)}%` }} />
    </div></Fragment>)}</div>
    {!!follow?.faders.length && <p className="mm-faders">{follow.faders.map(f => f.label).join(' · ')}</p>}
  </div>;
}
