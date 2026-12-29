/** What Create does to a composition's layers from its library and layer list, apart from the screen. */
import type { Layer, LayerKind, Project } from '../shared/types';
import { applyPreset, createLayer, PRESETS } from '../core/project';
import { isInstrument } from '../core/instruments';

/** The look an instrument starts with when Create adds it, where that is not its first one. */
export const startingLooks: Partial<Record<LayerKind, string>> = { surface: 'combed-silk', sculpture: 'neon-knot', fractal: 'prismatic-fold', oil: 'petrol-slick', liquid: 'ember-cells', scope: 'twin-orbit', super8: 'hand-painted-film', fluted: 'lamp-glass', livingink: 'tidal-pigment', relief: 'breathing-facade', kaleidoscope: 'kaleido-neon-bloom', orbital: 'orbital-wall-blueprint', louvre: 'louvre-totem', strands: 'wave-strands', lantern: 'lens-lantern', agate: 'agate-film', dotlattice: 'dot-blackbody', chromablocks: 'chroma-hall', strata: 'strata-pillar', moire: 'moire-rings', solidlight: 'light-fan', cathedral: 'nave-vesper', fracture: 'shard-strike', iris: 'eye-amber', eventhorizon: 'hole-gargantua', infinity: 'infinity-portal', ferro: 'ferro-heart', medusa: 'medusa-drift', lightning: 'bolt-sea', swarm: 'swarm-murmur', corridor: 'hall-white', voxels: 'vox-red', afterimage: 'after-wings', arabesque: 'lace-jade', blacklight: 'doodle-tapestry', rosettes: 'rose-field', opfold: 'crease-ink', creature: 'creature-sprout', masks: 'masks-swallow', clay: 'clay-trio', paperstage: 'stage-street', brush: 'brush-loose', dancers: 'dance-trio', soundtunnel: 'tunnel-afterglow' };

/** A new layer of this kind, exactly as its look was authored. */
export function startingLayer(kind: LayerKind): Layer {
  const look = startingLooks[kind];
  return look ? applyPreset(createLayer(kind), look) : createLayer(kind);
}

/** The kinds with presets that the preset filter lists one by one: the rest have a group of their own. */
export const SINGLE_PRESET_KINDS = [...new Set(PRESETS.map(p => p.kind))].filter(kind => !isInstrument(kind) && !['surface', 'sculpture', 'fractal', 'graphic'].includes(kind));

/**
 * A preset on the selected layer: a look of its own kind keeps the layer, any other kind takes its place.
 * `stack` puts it on a layer of its own instead. Null when there is no room for one.
 */
export function pickPreset(project: Project, selected: Layer | undefined, presetId: string, stack = false): { project: Project; layerId: string } | null {
  const preset = PRESETS.find(p => p.id === presetId)!, over = stack ? undefined : selected;
  const layer = applyPreset(over?.kind === preset.kind ? over : createLayer(preset.kind), presetId);
  const layers = placeLayer(project.layers, over, layer);
  return layers && { layerId: layer.id, project: { ...project, layers,
    // Flat looks are authored as exact palette colour; soft highlight roll-off would dull them.
    ...((preset.params.toonMix ?? 0) > 0 ? { highlights: 'exact' as const } : {}) } };
}

/** The layer in the place of another, or on top. Null when a composition already has its four. */
export function placeLayer(layers: Layer[], over: Layer | undefined, layer: Layer): Layer[] | null {
  if (over) return layers.map(l => l.id === over.id ? layer : l);
  return layers.length < 4 ? [...layers, layer] : null;
}

/** The layer to select once Undo or Redo changes the stack: the same one, else whichever now holds its place. */
export function selectionAfter(from: Layer[], to: Layer[], id: string | undefined): string {
  return (to.find(l => l.id === id) ?? to[Math.min(Math.max(from.findIndex(l => l.id === id), 0), to.length - 1)])?.id ?? '';
}

/** A copy directly above its original. */
export function duplicateLayer(layers: Layer[], id: string, copyId: string): Layer[] {
  return layers.flatMap(l => l.id === id ? [l, { ...structuredClone(l), id: copyId, name: `${l.name.slice(0, 54)} copy` }] : [l]);
}

/** The layer shown alone, and the ones that were hidden before it was. */
export interface Solo { id: string; hidden: string[] }
/** Shows one layer alone; the same layer again puts the others back. Moving the solo to another layer keeps what to put back. */
export function soloLayer(layers: Layer[], id: string, solo: Solo | null): { layers: Layer[]; solo: Solo | null } {
  const alone = (x: string) => layers.every(l => l.visible === (l.id === x));
  const hidden = solo && alone(solo.id) ? solo.hidden : null;
  if (alone(id)) return { layers: layers.map(l => ({ ...l, visible: !hidden?.includes(l.id) })), solo: null };
  return { layers: layers.map(l => ({ ...l, visible: l.id === id })), solo: { id, hidden: hidden ?? layers.filter(l => !l.visible).map(l => l.id) } };
}
