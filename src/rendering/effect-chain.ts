/**
 * Draws effects in any order with the passes the renderer already has: the chosen order is cut into runs that each keep
 * the usual order, and every run is one trip through the usual chain with the other effects at rest.
 */
import { CHAIN, chainOrder, chainPlace } from '../core/effect-order';
import { FINISH_PARAMETERS } from '../core/finishing';
import { moves } from '../react/links';
import { ownsStrata } from './strata';
import { FINISH_EFFECTS, type FinishEffect } from '../ui/finish-rack';
import type { Layer } from '../shared/types';

const EFFECTS = new Map(FINISH_EFFECTS.map(effect => [effect.id, effect]));
const REST: Record<string, number> = { saturation: 1, hue: 0, exposure: 1, ...Object.fromEntries(FINISH_PARAMETERS.map(d => [d.key, d.default])) };
/** The settings that decide whether an effect does anything, and the value each has at rest: its amounts, or everything for one without. */
const switches = (effect: FinishEffect): [string, number][] => {
  const amounts = Object.keys(effect.power);
  return amounts.length ? amounts.map(key => [key, 0]) : effect.keys.map(key => [key, REST[key]]);
};
const running = (layer: Layer, id: string) => switches(EFFECTS.get(id)!).some(([key, rest]) => (layer.params[key] ?? rest) !== rest || moves(layer, key));

/** Effects the compositor itself draws; a run that has one and is not the last needs a composite of its own. */
const COMPOSITED = new Set(['flat', 'print', 'colour', 'tone', 'glow']);
/** `strata`: whether this run draws contour lines. The Strata instrument has no amount to rest them with. */
export interface EffectRun { composited: boolean; strata: boolean; only: (layer: Layer) => Layer }

/** Null while one trip through the usual chain draws the layer: always so for a layer nobody rearranged. */
export function effectRuns(layer: Layer): EffectRun[] | null {
  if (!layer.order) return null;
  // Cut by the effects listed, not by those doing something now: one faded in from 0 must not change how its neighbours are drawn.
  const listed = new Set(layer.order), cuts: string[][] = [];
  let chain = chainOrder(layer).filter(id => listed.has(id) || running(layer, id));
  // The Strata instrument's lines are the look itself and not on its rack: only a warp in its usual place works before them.
  if (ownsStrata(layer)) {
    chain = chain.filter(id => id !== 'strata');
    const at = chain.findIndex(id => chainPlace(id) > chainPlace('strata'));
    chain.splice(at < 0 ? chain.length : at, 0, 'strata');
  }
  for (const id of chain) {
    const last = cuts.at(-1);
    if (last && chainPlace(last.at(-1)!) < chainPlace(id)) last.push(id); else cuts.push([id]);
  }
  const runs = cuts.map(cut => cut.filter(id => running(layer, id) || id === 'strata' && ownsStrata(layer))).filter(cut => cut.length > 0);
  if (runs.length < 2) return null;
  return runs.map(run => {
    const rest = new Map(CHAIN.filter(id => !run.includes(id)).flatMap(id => switches(EFFECTS.get(id)!)));
    return {
      composited: run.some(id => COMPOSITED.has(id)), strata: run.includes('strata'),
      only: l => ({ ...l, params: { ...l.params, ...Object.fromEntries(rest) }, modulations: Object.fromEntries(Object.entries(l.modulations).filter(([key]) => !rest.has(key))),
        ...(l.links ? { links: l.links.filter(link => !rest.has(link.target)) } : {}) }),
    };
  });
}
