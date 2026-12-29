/**
 * What the rack remembers between its parts: the selected device, which the MIDImix follows, the effect that plays alone, and
 * the dial sets that were changed. Only the sets are kept; they belong to the app, so an instrument's knobs stay the same in
 * every show.
 */
import { useSyncExternalStore } from 'react';
import { DIAL_COUNT, type DeviceId, type Dial, type DialSets } from '../../rack/dials';
import type { Pins } from '../../rack/rail';

const SETS = 'formfield-dial-sets-v1', PINS = 'formfield-rack-main-v1';
export interface RackState {
  device: DeviceId;
  /** One effect shown alone, on this screen only. */
  solo: { layer: string; effect: string } | null;
  sets: DialSets;
  /** What a hand has kept in an instrument's Main or taken out of it, by instrument. Kept on this computer, like the sets. */
  pins: Readonly<Record<string, Pins>>;
  /** The sets as they were when Assign was pressed. Main follows these, so nothing moves until it is done. */
  assigning: DialSets | null;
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

/** Saved pins as read back. A key an instrument does not have is passed over where Main is made. */
export function readPins(raw: unknown): Record<string, Pins> {
  const keys = (list: unknown) => Array.isArray(list) ? [...new Set(list.filter((key): key is string => typeof key === 'string' && !!key && key.length <= 40))] : [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([kind, pins]) => { const kept = keys(pins?.kept), out = keys(pins?.out).filter(key => !kept.includes(key)); return kept.length || out.length ? [[kind, { kept, out }]] : []; }));
}

const stored = <T,>(name: string, as: (raw: unknown) => T): T => { try { return as(typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(name) ?? 'null')); } catch { return as(null); } };
const store = (name: string, value: unknown) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* Kept until the app closes. */ } };
let state: RackState = { device: 'src', solo: null, sets: stored(SETS, readDialSets), pins: stored(PINS, readPins), assigning: null };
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
  store(SETS, sets);
}
export function setAssigning(on: boolean): void { if (!!state.assigning !== on) set({ assigning: on ? state.sets : null }); }
/** Keeps a setting in this instrument's Main, or takes it out. */
export function pinInMain(kind: string, key: string, keep: boolean): void {
  const now = state.pins[kind] ?? { kept: [], out: [] }, kept = now.kept.filter(k => k !== key), out = now.out.filter(k => k !== key);
  const pins = readPins({ ...state.pins, [kind]: keep ? { kept: [...kept, key], out } : { kept, out: [...out, key] } });
  set({ pins }); store(PINS, pins);
}
