/** What the knobs do right now, published by Map's and Perform's knob hooks and drawn by the MIDI overlay. */
import { useSyncExternalStore } from 'react';
import type { KnobSlot } from '../map/knob-layout';
import type { LayerKind } from '../shared/types';

export interface FollowState {
  surface: 'map' | 'perform' | 'create' | 'camera' | 'mix';
  /** Names for the three rows of knobs, where they have jobs of their own. */
  rows?: string[];
  /** The shape or clip the knobs follow. */
  title: string;
  /** Why the knobs are idle ('Select a clip'), or null. */
  note: string | null;
  slots: (KnobSlot | null)[];
  /** The instrument each slot belongs to: its hand pins are kept by kind. */
  kinds: (LayerKind | null)[];
  values: (number | null)[];
  /** How a value reads where it is not its plain number. */
  texts?: (string | null)[];
  /** True until a knob has reached its setting (pickup). */
  waiting: boolean[];
  /** For a waiting knob, which way to turn it. */
  turn: ('up' | 'down' | null)[];
  /** True where a hand pin put the setting. */
  pinned: boolean[];
  faders: { label: string }[];
}

export type PinKnob = (kind: LayerKind, knob: number, key: string | null) => void;
let current: FollowState | null = null, pinKnob: PinKnob = () => {}, open = false;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
export const subscribeFollow = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const getFollow = (): FollowState | null => current;
/** Republishing the same content does nothing, so a hook can publish every render. */
export function publishFollow(next: FollowState | null, pin: PinKnob = () => {}): void {
  pinKnob = pin;
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  emit();
}
/** Pins or clears a knob on the screen the overlay follows now. */
export const pinFollowed: PinKnob = (kind, knob, key) => pinKnob(kind, knob, key);
export const useFollow = (): FollowState | null => useSyncExternalStore(subscribeFollow, getFollow);

export const getOverlayOpen = (): boolean => open;
export function setOverlayOpen(value: boolean): void { if (value !== open) { open = value; emit(); } }
export const toggleOverlay = (): void => setOverlayOpen(!open);
export const useOverlayOpen = (): boolean => useSyncExternalStore(subscribeFollow, getOverlayOpen);
