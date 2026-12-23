/** What Create does to a composition's layers from its library and layer list, apart from the screen. */
import type { Layer, LayerKind, Project } from '../shared/types';
import { applyPreset, createLayer, PRESETS } from '../core/project';
import { isInstrument } from '../core/instruments';

/** The look an instrument starts with when Create adds it, where that is not its first one. */
export const startingLooks: Partial<Record<LayerKind, string>> = { surface: 'combed-silk', sculpture: 'neon-knot', fractal: 'prismatic-fold', oil: 'petrol-slick', liquid: 'ember-cells', scope: 'twin-orbit', super8: 'hand-painted-film', fluted: 'lamp-glass', livingink: 'tidal-pigment', relief: 'breathing-facade', kaleidoscope: 'kaleido-neon-bloom', orbital: 'orbital-wall-blueprint', louvre: 'louvre-totem', strands: 'wave-strands', lantern: 'lens-lantern', agate: 'agate-film', dotlattice: 'dot-blackbody', chromablocks: 'chroma-hall', strata: 'strata-pillar', moire: 'moire-rings', soundtunnel: 'tunnel-afterglow' };

/** A new layer of this kind, exactly as its look was authored. */
export function startingLayer(kind: LayerKind): Layer {
  const look = startingLooks[kind];
  return look ? applyPreset(createLayer(kind), look) : createLayer(kind);
}

/** The kinds with presets that the preset filter lists one by one: the rest have a group of their own. */
export const SINGLE_PRESET_KINDS = [...new Set(PRESETS.map(p => p.kind))].filter(kind => !isInstrument(kind) && !['surface', 'sculpture', 'fractal', 'graphic'].includes(kind));

/** A preset on the selected layer when it is of that kind, else on a new layer. Null when there is no room for one. */
export function pickPreset(project: Project, selected: Layer | undefined, presetId: string): { project: Project; layerId: string } | null {
  const preset = PRESETS.find(p => p.id === presetId)!, matches = selected?.kind === preset.kind;
  if (!matches && project.layers.length >= 4) return null;
  const layer = applyPreset(matches ? selected : createLayer(preset.kind), presetId);
  return { layerId: layer.id, project: { ...project, layers: matches ? project.layers.map(l => l.id === layer.id ? layer : l) : [...project.layers, layer],
    // Flat looks are authored as exact palette colour; soft highlight roll-off would dull them.
    ...((preset.params.toonMix ?? 0) > 0 ? { highlights: 'exact' as const } : {}) } };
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
