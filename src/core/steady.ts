/**
 * Which settings a panel draws. A setting that does nothing until a slider is up stays in its place, dimmed, so no slider
 * ever moves the controls around it. Only a menu may bring settings in or take them away. Pure.
 */
import type { Layer, ParameterDefinition } from '../shared/types';
import { readParameterDefinitions, visibleParameterDefinitions } from './project';

/** Whole numbers that are sliders and that other settings wait on. Any other whole number something waits on is a menu. */
const COUNTS = new Set(('patLayers lampCopies agateEyes barSteps eyeRows infLamps medusaCount swarmMorphs afterCrew laceGrows critBars strokeBars danceBars danceEchoes traces sculptCopies ' +
  'sortSwing shatterHits domeHits punchHits charSwaps').split(' '));

/** The layer as it is, and with every slider low, between and high: what any of these shows, a slider can bring up. */
function stances(layer: Layer): Layer[] {
  const sliders = readParameterDefinitions(layer.kind).filter(d => d.step !== 1 || COUNTS.has(d.key));
  return [layer, ...[0, .6, 1].map(at => ({ ...layer, params: { ...layer.params, ...Object.fromEntries(sliders.map(d => {
    const value = d.min + (d.max - d.min) * at;
    return [d.key, d.step === 1 ? Math.round(value) : value];
  })) } }))];
}

/** A test of what shows now, turned into one of what could show with the menus as they are. */
export function steadily(layer: Layer, shows: (layer: Layer, key: string) => boolean): (key: string) => boolean {
  const all = stances(layer);
  return key => all.some(l => shows(l, key));
}

/** Kept for as long as the layer is: a panel, its dials and 24 knobs all ask on every move of a drag. An edit makes a new layer. */
const kept = new WeakMap<Layer, readonly ParameterDefinition[]>();
export function steadyDefinitions(layer: Layer): readonly ParameterDefinition[] {
  let list = kept.get(layer);
  if (!list) {
    const found = new Map(stances(layer).reverse().flatMap(l => visibleParameterDefinitions(l)).map(d => [d.key, d]));
    kept.set(layer, list = readParameterDefinitions(layer.kind).flatMap(d => found.get(d.key) ?? []));
  }
  return list;
}
