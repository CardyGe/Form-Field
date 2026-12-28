/**
 * Macros for every look: a layer pins up to 16 of its own settings to a bar of dials, keeps four snapshots (A to D) of
 * their values, and can randomise them. All of it is plain layer data (layer.macros), so it follows the look into
 * Perform clips and Map shapes, and every change is an ordinary layer edit. The functions return a new layer, or the
 * same one when there is nothing to do. A layer with no macros of its own plays its kind's DEFAULT_PINS; the first edit
 * to its bar copies them into layer.macros, and an emptied bar is kept as `{ pins: [] }` so the defaults stay away.
 */
import type { Layer, LayerMacros, MacroSlot, ParameterDefinition } from '../shared/types';
import { DEFAULT_PINS } from './default-pins';
import { MACRO_PINS_MAX, fineStep, kaleidoscopeHidden, macroDefinitions, seededRandom, snapParameter } from './project';
import { steadyDefinitions } from './steady';

/** Randomise moves a setting by at most this share of its full range, either way, and never past its ends. */
export const RANDOMISE_REACH = 0.3;

export const pinsOf = (layer: Layer): string[] => layer.macros?.pins ?? DEFAULT_PINS[layer.kind] ?? [];
export const visiblePinsOf = (layer: Layer): string[] => {
  const visible = new Set(steadyDefinitions(layer).map(d => d.key)), idle = layer.kind === 'kaleidoscope' ? kaleidoscopeHidden(layer.params) : null;
  return pinsOf(layer).filter(key => visible.has(key) && !idle?.has(key));
};
const definitionOf = (layer: Layer, key: string): ParameterDefinition | undefined => macroDefinitions(layer.kind).find(d => d.key === key);
const valueOf = (layer: Layer, d: ParameterDefinition) => layer.params[d.key] ?? d.default;

/** The macro bar of a layer. An empty bar is kept (as `{ pins: [] }`), so the defaults do not come back. */
function withMacros(layer: Layer, macros: LayerMacros): Layer {
  return { ...layer, macros };
}

export function isPinnable(layer: Layer, key: string): boolean { return !!definitionOf(layer, key); }

/** Pins a setting. Does nothing for a key this layer does not have, one already pinned, or a full bar. */
export function pinMacro(layer: Layer, key: string): Layer {
  const pins = pinsOf(layer);
  if (pins.includes(key) || pins.length >= MACRO_PINS_MAX || !definitionOf(layer, key)) return layer;
  return withMacros(layer, { ...layer.macros, pins: [...pins, key] });
}

/** Unpins a setting and forgets its value in every snapshot. */
export function unpinMacro(layer: Layer, key: string): Layer {
  if (!pinsOf(layer).includes(key)) return layer;
  const snapshots: NonNullable<LayerMacros['snapshots']> = {};
  for (const [slot, values] of Object.entries(layer.macros?.snapshots ?? {}) as [MacroSlot, Record<string, number>][]) {
    const { [key]: _gone, ...rest } = values;
    if (Object.keys(rest).length) snapshots[slot] = rest;
  }
  return withMacros(layer, { pins: pinsOf(layer).filter(k => k !== key), ...(Object.keys(snapshots).length ? { snapshots } : {}) });
}

/** Sets a pinned setting, snapped like its slider (to `step`, the setting's own step unless a fine one is given). */
export function setPinned(layer: Layer, key: string, value: number, step?: number): Layer {
  const d = definitionOf(layer, key);
  if (!d || !pinsOf(layer).includes(key) || !Number.isFinite(value)) return layer;
  const next = snapParameter(d, value, step ?? d.step);
  return next === layer.params[key] ? layer : { ...layer, params: { ...layer.params, [key]: next } };
}

/** Keeps the current values of the pinned settings in a slot, replacing what was there. */
export function storeSnapshot(layer: Layer, slot: MacroSlot): Layer {
  const defs = visiblePinsOf(layer).map(key => definitionOf(layer, key)).filter((d): d is ParameterDefinition => !!d);
  if (!defs.length) return layer;
  const values = Object.fromEntries(defs.map(d => [d.key, valueOf(layer, d)]));
  return withMacros(layer, { pins: pinsOf(layer), ...layer.macros, snapshots: { ...layer.macros?.snapshots, [slot]: values } });
}

export const snapshotFilled = (layer: Layer, slot: MacroSlot): boolean => !!layer.macros?.snapshots?.[slot];

/** Puts a slot's values back. A setting pinned after the slot was stored keeps its value. */
export function recallSnapshot(layer: Layer, slot: MacroSlot): Layer {
  const stored = layer.macros?.snapshots?.[slot];
  if (!stored) return layer;
  const params = { ...layer.params };
  // Judged on the look the slot brings back: a mode it restores brings that mode's own settings with it.
  for (const key of visiblePinsOf({ ...layer, params: { ...layer.params, ...Object.fromEntries(pinsOf(layer).filter(k => Number.isFinite(stored[k])).map(k => [k, stored[k]])) } })) {
    const d = definitionOf(layer, key);
    if (d && key in stored && Number.isFinite(stored[key])) params[key] = snapParameter(d, stored[key], fineStep(d));
  }
  return { ...layer, params };
}

/** New values for these settings, each within RANDOMISE_REACH of where it is now. */
export function wander(params: Record<string, number>, definitions: readonly ParameterDefinition[], seed: number): Record<string, number> {
  const random = seededRandom(seed);
  return Object.fromEntries(definitions.map(d => {
    const now = params[d.key] ?? d.default, reach = (d.max - d.min) * RANDOMISE_REACH;
    const lo = Math.max(d.min, now - reach), hi = Math.min(d.max, now + reach);
    return [d.key, snapParameter(d, lo + random() * (hi - lo))];
  }));
}

/**
 * Randomises the pinned settings and nothing else. Each one is drawn uniformly from the window of RANDOMISE_REACH of
 * its range either side of where it is now, cut off at the setting's own limits (so a value at an end moves inward
 * instead of piling up there), then snapped to the setting's step. The same layer and seed always give the same
 * result. `before` holds the old values, for undoRandomise.
 */
export function randomisePinned(layer: Layer, seed: number): { layer: Layer; before: Record<string, number> } {
  const defs = visiblePinsOf(layer).map(key => definitionOf(layer, key)).filter((d): d is ParameterDefinition => !!d);
  const before = Object.fromEntries(defs.map(d => [d.key, valueOf(layer, d)]));
  return { layer: defs.length ? { ...layer, params: { ...layer.params, ...wander(layer.params, defs, seed) } } : layer, before };
}

/** Restores the values randomisePinned replaced, for the settings that are still pinned. */
export function undoRandomise(layer: Layer, before: Record<string, number>): Layer {
  const params = { ...layer.params };
  for (const key of pinsOf(layer)) if (key in before && Number.isFinite(before[key])) params[key] = before[key];
  return { ...layer, params };
}
