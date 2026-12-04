/** Hand pins: which MIDImix knob plays which setting of an instrument kind. Saved in the show; absent means none. Pure. */
import { DEFAULT_PINS } from '../core/default-pins';
import type { LayerKind } from '../shared/types';

/** The MIDImix has 24 knobs: 3 rows of 8. */
export const KNOB_COUNT = 24;

export type KnobPins = Partial<Record<LayerKind, Record<string, string>>>;

const isKind = (kind: unknown): kind is LayerKind => typeof kind === 'string' && Object.hasOwn(DEFAULT_PINS, kind);
const isKnob = (knob: number) => Number.isInteger(knob) && knob >= 0 && knob < KNOB_COUNT;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export const knobPinsFor = (show: { knobPins?: KnobPins }, kind: LayerKind): Record<string, string> => show.knobPins?.[kind] ?? {};

/** Reads a saved table: bad kinds, knobs and keys are dropped, never thrown on. */
export function readKnobPins(value: unknown): { value: KnobPins | undefined; repaired: boolean } {
  if (value === undefined) return { value: undefined, repaired: false };
  let repaired = !isRecord(value);
  const out: KnobPins = {};
  for (const [kind, table] of Object.entries(isRecord(value) ? value : {})) {
    if (!isKind(kind) || !isRecord(table)) { repaired = true; continue; }
    const pins: Record<string, string> = {}, used = new Set<string>();
    for (const [knob, key] of Object.entries(table)) {
      if (!/^\d{1,2}$/.test(knob) || !isKnob(Number(knob)) || typeof key !== 'string' || !key || key.length > 40 || used.has(key)) { repaired = true; continue; }
      used.add(key);
      pins[String(Number(knob))] = key;
    }
    if (Object.keys(pins).length) out[kind] = pins;
  }
  return { value: Object.keys(out).length ? out : undefined, repaired };
}

/** The table after pinning `key` to `knob` (null clears the knob). A setting sits on one knob, so pinning it again moves it. Null when refused. */
export function withKnobPin(table: KnobPins | undefined, kind: LayerKind, knob: number, key: string | null): KnobPins | undefined | null {
  if (!isKind(kind) || !isKnob(knob) || (key !== null && (typeof key !== 'string' || !key || key.length > 40))) return null;
  const pins = Object.fromEntries(Object.entries(table?.[kind] ?? {}).filter(([k, v]) => k !== String(knob) && v !== key));
  if (key !== null) pins[String(knob)] = key;
  const next: KnobPins = { ...table };
  if (Object.keys(pins).length) next[kind] = pins; else delete next[kind];
  return Object.keys(next).length ? next : undefined;
}

/** The knob a setting is pinned to, if any. */
export function pinnedKnobOf(pins: Readonly<Record<string, string>>, key: string): number | undefined {
  const knob = Object.entries(pins).find(([, pinned]) => pinned === key)?.[0];
  return knob === undefined ? undefined : Number(knob);
}
