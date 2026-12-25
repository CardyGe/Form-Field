/**
 * What the rack remembers between its parts: the selected device, which the MIDImix follows, the effect that plays alone, and
 * the dial sets that were changed. Only the sets are kept; they belong to the app, so an instrument's knobs stay the same in
 * every show.
 */
import { useSyncExternalStore } from 'react';
import { DIAL_COUNT, type DeviceId, type Dial, type DialSets } from '../../rack/dials';

const SETS = 'formfield-dial-sets-v1';
export interface RackState {
  device: DeviceId;
  /** One effect shown alone, on this screen only. */
  solo: { layer: string; effect: string } | null;
  sets: DialSets;
}

/** Saved sets as read back: what is not a set of dials is left out. */
export function readDialSets(raw: unknown): DialSets {
  const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
  const share = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1 ? value : undefined;
  const sets: Record<string, Dial[]> = {};
  for (const [name, dials] of Object.entries(record(raw) ? raw : {})) {
    if (!Array.isArray(dials)) continue;
    const used = new Set<string>();
    sets[name] = dials.slice(0, DIAL_COUNT).map(dial => (Array.isArray(dial) ? dial : []).flatMap((target: unknown) => {
      if (!record(target) || typeof target.key !== 'string' || !target.key || target.key.length > 40 || used.has(target.key)) return [];
      used.add(target.key);
      const from = share(target.from), to = share(target.to);
      return [{ key: target.key, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }];
    }));
  }
  return sets;
}
/** A set with one dial changed. A setting sits on one dial of a set at most, so it leaves the others. */
export function withDial(dials: readonly Dial[], index: number, dial: Dial): Dial[] {
  const moved = new Set(dial.map(t => t.key));
  return Array.from({ length: DIAL_COUNT }, (_, i) => i === index ? dial : (dials[i] ?? []).filter(t => !moved.has(t.key)));
}

const read = (): DialSets => { try { return readDialSets(JSON.parse(localStorage.getItem(SETS) ?? 'null')); } catch { return {}; } };
let state: RackState = { device: 'src', solo: null, sets: typeof localStorage === 'undefined' ? {} : read() };
const listeners = new Set<() => void>();
const set = (next: Partial<RackState>) => { state = { ...state, ...next }; listeners.forEach(tell => tell()); };

export const rackState = (): RackState => state;
export const useRack = (): RackState => useSyncExternalStore(tell => { listeners.add(tell); return () => { listeners.delete(tell); }; }, rackState);
export function selectDevice(device: DeviceId): void { if (state.device !== device) set({ device }); }
export function setSolo(solo: RackState['solo']): void { if (state.solo !== solo) set({ solo }); }
/** Keeps a changed set, or with null goes back to the ready-made one. */
export function setDials(name: string, dials: Dial[] | null): void {
  const { [name]: _old, ...others } = state.sets, sets = dials ? { ...others, [name]: dials } : others;
  set({ sets });
  try { localStorage.setItem(SETS, JSON.stringify(sets)); } catch { /* Kept until the app closes. */ }
}
