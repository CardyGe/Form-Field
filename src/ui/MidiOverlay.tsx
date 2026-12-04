import { useEffect } from 'react';
import { setOverlayOpen, useFollow, useOverlayOpen, type FollowState } from './midi-follow-store';

export interface OverlayCell { row: number; strip: number; label: string; valueText: string; ring: number; state: 'on' | 'empty' | 'waiting' | 'pinned' }

const decimals = (step: number) => step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));

/** The 24 knobs, row by row, as the overlay draws them. Pure. */
export function overlayCells(follow: FollowState): OverlayCell[] {
  return follow.slots.map((slot, knob) => {
    const row = Math.floor(knob / 8), strip = knob % 8;
    if (!slot) return { row, strip, label: '', valueText: '', ring: 0, state: 'empty' };
    const value = follow.values[knob];
    const ring = value === null ? 0 : Math.max(0, Math.min(1, (value - slot.min) / (slot.max - slot.min)));
    return { row, strip, label: slot.label, valueText: value === null ? '' : value.toFixed(decimals(slot.step)), ring,
      state: follow.waiting[knob] ? 'waiting' : follow.pinned[knob] ? 'pinned' : 'on' };
  });
}

/** What every MIDImix control does for the selected shape or clip. Opens with ⇧⌘M; follows the selection live. */
export default function MidiOverlay() {
  const open = useOverlayOpen(), follow = useFollow();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOverlayOpen(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  if (!open) return null;
  const cells = follow ? overlayCells(follow) : [];
  return <div className="mm-overlay" role="dialog" aria-label="MIDI map">
    <div className="mm-head"><b>{follow?.title || 'MIDI map'}</b><span>{follow?.surface === 'perform' ? 'Perform' : follow?.surface === 'map' ? 'Map' : ''}</span>
      <button type="button" aria-label="Close MIDI map" onClick={() => setOverlayOpen(false)}>×</button></div>
    {(follow?.note || !follow) && <p className="mm-note">{follow?.note ?? 'Select a shape in Map or a clip in Perform'}</p>}
    <div className="mm-grid">{cells.map((cell, i) => <div key={i} className={`mm-cell ${cell.state}`} title={follow?.slots[i] ? `${follow.slots[i]!.control} · ${follow.slots[i]!.label}` : 'Empty'}
      data-cc={follow?.slots[i]?.cc}>
      <span className="mm-label">{cell.label}</span><span className="mm-value">{cell.valueText}</span><i style={{ width: `${Math.round(cell.ring * 100)}%` }} />
    </div>)}</div>
    {!!follow?.faders.length && <p className="mm-faders">{follow.faders.map(f => f.label).join(' · ')}</p>}
  </div>;
}
