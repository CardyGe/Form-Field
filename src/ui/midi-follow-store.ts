/** What the knobs do right now, published by Map's and Perform's knob hooks and drawn by the MIDI overlay. */
import { useSyncExternalStore } from 'react';
import type { KnobSlot } from '../map/knob-layout';

export interface FollowState {
  surface: 'map' | 'perform';
  /** The shape or clip the knobs follow. */
  title: string;
  /** Why the knobs are idle ('Select a clip'), or null. */
  note: string | null;
  slots: (KnobSlot | null)[];
  values: (number | null)[];
  /** True until a knob has reached its setting (pickup). */
  waiting: boolean[];
  /** For a waiting knob, which way to turn it. */
  turn: ('up' | 'down' | null)[];
  /** True where a hand pin put the setting. */
  pinned: boolean[];
  faders: { label: string }[];
}

let current: FollowState | null = null, open = false;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
export const subscribeFollow = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const getFollow = (): FollowState | null => current;
/** Republishing the same content does nothing, so a hook can publish every render. */
export function publishFollow(next: FollowState | null): void {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  emit();
}
export const useFollow = (): FollowState | null => useSyncExternalStore(subscribeFollow, getFollow);

export const getOverlayOpen = (): boolean => open;
export function setOverlayOpen(value: boolean): void { if (value !== open) { open = value; emit(); } }
export const toggleOverlay = (): void => setOverlayOpen(!open);
export const useOverlayOpen = (): boolean => useSyncExternalStore(subscribeFollow, getOverlayOpen);
