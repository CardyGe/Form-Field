/**
 * What a setting goes back to, everywhere: the value the look gave it, or without a look the one its instrument starts with.
 * An effect's is what the library adds it with. Pure.
 */
import { createLayer, visibleParameterDefinitions } from '../core/project';
import type { Layer, LayerKind } from '../shared/types';
import { FINISH_EFFECTS, addFinishEffect, finishAmount } from '../ui/finish-rack';
import { LAYER_SETTINGS, deviceOfKey } from './dials';

const STARTS = new Map<LayerKind, Record<string, number>>();
const AMOUNTS = new Map(FINISH_EFFECTS.flatMap(e => { const a = finishAmount(e); return a ? [[a.key, a.usual] as const] : []; }));
/** The instrument as it starts, with every effect as it comes from the library. */
function startOf(kind: LayerKind): Record<string, number> {
  let start = STARTS.get(kind);
  if (!start) {
    const layer = createLayer(kind), defs = visibleParameterDefinitions(layer);
    start = { ...layer.params };
    for (const effect of FINISH_EFFECTS) { const added = addFinishEffect(layer, effect, defs).params; for (const key of effect.keys) if (deviceOfKey(layer, key) !== 'src') start[key] = AMOUNTS.get(key) ?? added[key]; }
    STARTS.set(kind, start);
  }
  return start;
}
export function usualOf(layer: Layer, key: string): number {
  const own = LAYER_SETTINGS.find(d => d.key === key);
  if (own) return own.default;
  const look = layer.usual?.[key];
  // A look that leaves an effect off says nothing about how far it is usually turned up.
  return look !== undefined && !(look === 0 && AMOUNTS.has(key)) ? look : startOf(layer.kind)[key] ?? 0;
}
export const isUsual = (layer: Layer, key: string, value: number): boolean => Math.abs(value - usualOf(layer, key)) < 1e-6;
