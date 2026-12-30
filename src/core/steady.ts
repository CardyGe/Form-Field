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
  let all = stood.get(layer);
  if (!all) stood.set(layer, all = [layer, ...heights(layer.kind).map(sliders => {
    // A bare table: an ordinary object of 900 settings is laid out anew at every whole number that turns into a decimal, a fifth of a second for each new instrument.
    const params: Layer['params'] = Object.assign(Object.create(null), layer.params);
    for (const [key, value] of sliders) params[key] = value;
    return { ...layer, params };
  })]);
  return all;
}
const stood = new WeakMap<Layer, Layer[]>(), setHeights = new Map<Layer['kind'], [string, number][][]>();
/** Every slider of an instrument low, between and high. */
function heights(kind: Layer['kind']): [string, number][][] {
  let all = setHeights.get(kind);
  if (!all) {
    const sliders = readParameterDefinitions(kind).filter(d => d.step !== 1 || COUNTS.has(d.key));
    setHeights.set(kind, all = [0, .6, 1].map(at => sliders.map((d): [string, number] => {
      const value = d.min + (d.max - d.min) * at;
      return [d.key, d.step === 1 ? Math.round(value) : value];
    })));
  }
  return all;
}

/** A test of what shows now, turned into one of what could show with the menus as they are. */
export function steadily(layer: Layer, shows: (layer: Layer, key: string) => boolean, /** The layer with one of its sliders elsewhere, to begin with. */ seen = layer): (key: string) => boolean {
  const all = seen === layer ? stances(layer) : [seen, ...stances(layer).slice(1)];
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
