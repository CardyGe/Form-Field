import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, isInstrument } from '../src/core/instruments';
import { KIND_LABELS } from '../src/core/library';
import { applyPreset, createLayer, createProject, PRESETS } from '../src/core/project';
import { SINGLE_PRESET_KINDS, duplicateLayer, pickPreset, selectionAfter, soloLayer, startingLayer, startingLooks } from '../src/looks/layers';
import { typedNumber } from '../src/ui/LayerControls';
import type { Layer } from '../src/shared/types';

test('every instrument is added exactly as one of its looks was authored', () => {
  for (const { kind, looks } of INSTRUMENTS) {
    const { seed: _seed, ...params } = startingLayer(kind).params, look = PRESETS.find(p => p.id === (startingLooks[kind] ?? looks[0].id))!;
    const { seed: _authored, ...authored } = look.params;
    assert.deepEqual(params, authored, kind);
  }
});

test('the preset filter reaches every kind that has presets, by name', () => {
  for (const kind of new Set(PRESETS.map(p => p.kind))) {
    assert.ok(KIND_LABELS[kind], `${kind} has a name`);
    assert.ok(isInstrument(kind) || ['surface', 'sculpture', 'fractal', 'graphic'].includes(kind) || SINGLE_PRESET_KINDS.includes(kind), kind);
  }
  for (const kind of ['kaleidoscope', 'smokecloud', 'morphogen', 'meridian', 'orbital', 'oil', 'liquid', 'scope', 'super8'] as const) assert.ok(SINGLE_PRESET_KINDS.includes(kind), kind);
});

const stack = (...names: string[]): Layer[] => names.map(name => ({ ...createLayer('surface'), id: name, name }));

test('a flat preset sets the look and Exact colour together, and changes nothing when there is no room', () => {
  const flat = PRESETS.find(p => p.id === 'neon-strata')!, other = stack('a', 'b', 'c', 'd').map(l => ({ ...createLayer(flat.kind === 'oil' ? 'liquid' : 'oil'), id: l.id }));
  const full = { ...createProject(), layers: other };
  assert.equal(pickPreset(full, other[0], flat.id, true), null);
  const added = pickPreset({ ...full, layers: other.slice(1) }, other[1], flat.id, true)!;
  assert.equal(added.project.highlights, 'exact');
  assert.deepEqual(added.project.layers.map(l => l.id), ['b', 'c', 'd', added.layerId]);
  const own = { ...createLayer(flat.kind), id: 'own' }, applied = pickPreset({ ...full, layers: [...other.slice(1), own] }, own, flat.id)!;
  assert.deepEqual([applied.layerId, applied.project.layers.at(-1)], ['own', applyPreset(own, flat.id)]);
  // Stacked, a look of the same kind leaves the selected layer alone.
  const above = pickPreset({ ...full, layers: [own] }, own, flat.id, true)!;
  assert.deepEqual([above.project.layers.length, above.project.layers[0]], [2, own]);
  // Any other kind takes the selected layer's place, also in a full composition.
  const swapped = pickPreset(full, other[1], flat.id)!;
  assert.deepEqual(swapped.project.layers.map(l => l.id), ['a', swapped.layerId, 'c', 'd']);
  assert.equal(pickPreset({ ...full, layers: [] }, undefined, 'acid-slide')!.project.highlights, full.highlights, 'other looks leave the highlights alone');
});

test('Undo keeps the selected layer, or selects the one that took its place', () => {
  const from = stack('a', 'b', 'c');
  assert.equal(selectionAfter(from, stack('a', 'b'), 'b'), 'b');
  assert.equal(selectionAfter(from, stack('a', 'old', 'c'), 'b'), 'old');
  assert.equal(selectionAfter(from, stack('a', 'b'), 'c'), 'b');
  assert.equal(selectionAfter(from, [], 'c'), '');
});

test('a duplicate lands directly above its original', () => {
  const copy = duplicateLayer(stack('back', 'middle', 'front'), 'back', 'new');
  assert.deepEqual(copy.map(l => [l.id, l.name]), [['back', 'back'], ['new', 'back copy'], ['middle', 'middle'], ['front', 'front']]);
});

test('solo shows one layer alone and again puts back what was showing, also after moving to another layer', () => {
  const layers = stack('a', 'b', 'c').map(l => ({ ...l, visible: l.id !== 'c' })), shown = (all: Layer[]) => all.filter(l => l.visible).map(l => l.id);
  const first = soloLayer(layers, 'a', null);
  assert.deepEqual(shown(first.layers), ['a']);
  assert.deepEqual(soloLayer(first.layers, 'a', first.solo), { layers, solo: null });
  const moved = soloLayer(first.layers, 'b', first.solo);
  assert.deepEqual(shown(moved.layers), ['b']);
  assert.deepEqual(shown(soloLayer(moved.layers, 'b', moved.solo).layers), ['a', 'b']);
  // Undone or edited since: what is showing now counts, not the old solo.
  assert.deepEqual(soloLayer(layers.map(l => ({ ...l, visible: true })), 'b', first.solo).solo, { id: 'b', hidden: [] });
  assert.deepEqual(shown(soloLayer(stack('a', 'b').map(l => ({ ...l, visible: l.id === 'a' })), 'a', null).layers), ['a', 'b'], 'already alone with nothing remembered: all come back');
});

test('a typed number is held inside its limits, and an empty or broken one is no number', () => {
  assert.deepEqual(['25', '100', '0', '', ' ', '-'].map(text => typedNumber(text, 1, 60)), [25, 60, 1, null, null, null]);
});
