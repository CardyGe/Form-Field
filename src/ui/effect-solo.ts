import { finishEffectOn, type FinishEffect } from './finish-rack';
import type { Layer, ParameterDefinition } from '../shared/types';

/** The effects that were on before one switch turned them all off, or a solo left one alone, by layer. It outlives the panel. */
export const wasOn = new Map<string, ReadonlySet<string>>();
/** Whether this effect is alone because it was soloed. */
export const soloedNow = (layer: Layer, effects: readonly FinishEffect[], definitions: readonly ParameterDefinition[], item: FinishEffect): boolean => {
  if (!wasOn.has(layer.id)) return false;
  const on = effects.filter(e => finishEffectOn(layer, e, definitions));
  return on.length === 1 && on[0].id === item.id;
};
/** The effects to leave on: this one alone, or, when it already is, the ones that were on before it. */
export function soloSwitch(layer: Layer, effects: readonly FinishEffect[], definitions: readonly ParameterDefinition[], item: FinishEffect): ReadonlySet<string> {
  const before = wasOn.get(layer.id), on = effects.filter(e => finishEffectOn(layer, e, definitions));
  const alone = on.length === 1 && on[0].id === item.id;
  if (alone && before) { wasOn.delete(layer.id); return before; }
  if (!alone) wasOn.set(layer.id, new Set(on.map(e => e.id)));
  return new Set([item.id]);
}
