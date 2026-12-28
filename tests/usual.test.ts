import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, applyPreset, createLayer, createProject, readParameterDefinitions, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { deviceDefinitions } from '../src/rack/dials';
import { MAIN_LISTS } from '../src/rack/main-lists';
import { plainUnits, unitsOf } from '../src/rack/units';
import { isUsual, usualOf } from '../src/rack/usual';
import { LAYER_SETTINGS } from '../src/rack/dials';
import type { Layer, LayerKind } from '../src/shared/types';
import { FINISH_EFFECTS, addFinishEffect, finishAmount } from '../src/ui/finish-rack';

const KINDS = Object.keys(MAIN_LISTS).filter(k => !k.includes('@')) as LayerKind[];
const changed = (layer: Layer, device: string) => deviceDefinitions(layer, device).filter(d => !isUsual(layer, d.key, layer.params[d.key] ?? d.default)).map(d => d.key);

test('an instrument as it starts, and every look, has nothing changed', () => {
  for (const layer of [...KINDS.map(k => createLayer(k)), ...PRESETS.map(p => applyPreset(createLayer(p.kind), p.id))]) assert.deepEqual(changed(layer, 'src'), [], layer.name);
});
test('a second look forgets the first one, and an effect just added has only its amount to bring up', () => {
  const kind = PRESETS[0].kind, [a, b] = PRESETS.filter(p => p.kind === kind);
  assert.deepEqual(applyPreset(applyPreset(createLayer(kind), a.id), b.id).usual, applyPreset(createLayer(kind), b.id).usual);
  for (const e of FINISH_EFFECTS) {
    const layer = addFinishEffect(createLayer('iris'), e, visibleParameterDefinitions(createLayer('iris'))), amount = finishAmount(e);
    assert.deepEqual(changed(layer, e.id).filter(key => key !== amount?.key), [], e.id);
    if (amount) assert.equal(usualOf(layer, amount.key), amount.usual);
  }
});
test('a file keeps what a look goes back to; a damaged one still opens, and an older one uses the start', () => {
  const project = createProject(), layer = project.layers[0], read = (usual: unknown) => validateProject({ ...project, layers: [{ ...layer, usual }] }).layers[0];
  assert.ok(layer.usual); assert.deepEqual(validateProject(JSON.parse(JSON.stringify(project))).layers[0].usual, layer.usual);
  for (const bad of ['x', null, [1], { nothing: 1 }, { scale: 'a' }, { scale: 1e9 }]) assert.equal(read(bad).usual, undefined);
  assert.deepEqual(read({ ...layer.usual, scale: 1e9, nothing: 2 }).usual, Object.fromEntries(Object.entries(layer.usual!).filter(([key]) => key !== 'scale')));
  const { usual: _gone, ...old } = layer;
  assert.equal(usualOf(validateProject({ ...project, layers: [old] }).layers[0], 'scale'), createLayer(layer.kind).params.scale);
});
test('a number is typed as it is shown, and 100 is a full bar', () => {
  for (const kind of KINDS) for (const d of [...readParameterDefinitions(kind), ...LAYER_SETTINGS]) {
    const units = unitsOf(d);
    for (const at of [0, .13, .5, .77, 1]) { const raw = d.min + at * (d.max - d.min), value = d.step === 1 ? Math.round(raw) : raw, back = units.parse(units.show(value))!; assert.equal(units.show(back), units.show(value), `${kind} ${d.key} ${value}`); assert.ok(back >= d.min && back <= d.max); if (d.step === 1) assert.equal(back, value); }
  }
  const d = (kind: LayerKind, key: string) => unitsOf(readParameterDefinitions(kind).find(d => d.key === key)!), layer = (key: string) => unitsOf(LAYER_SETTINGS.find(d => d.key === key)!);
  assert.equal(d('cathedral', 'naveGlass').show(readParameterDefinitions('cathedral').find(d => d.key === 'naveGlass')!.max), '100'); assert.equal(d('cathedral', 'rotation').show(Math.PI / 4), '45°'); assert.equal(d('cathedral', 'cycles').show(2), '×2'); assert.equal(d('swarm', 'swarmCount').show(3), '3');
  assert.equal(unitsOf({ key: 'x', min: 0, max: 2, step: .01 }).show(2), '100');
  assert.equal(layer('transform.scale').show(1), '100%'); assert.equal(layer('transform.x').show(-1), '-50'); assert.equal(layer('transform.x').show(-0), '0'); assert.equal(layer('transform.x').parse('50'), 1);
  assert.equal(d('cathedral', 'rotation').parse('90°'), Number((Math.PI / 2).toFixed(7))); assert.equal(d('cathedral', 'cycles').parse('× 3'), 3); assert.equal(d('cathedral', 'cycles').parse(''), null);
  const camera = (min: number, max: number, step: number, unit?: string) => plainUnits({ min, max, step, unit });
  assert.equal(camera(0, 1, .01).show(.5), '50'); assert.equal(camera(0, 1, .01).parse('50'), .5); assert.equal(camera(1, 60, 1, ' s').show(30), '30 s'); assert.equal(camera(1, 60, 1, ' s').parse('45 s'), 45); assert.equal(camera(-180, 180, 1, '°').parse('-90°'), -90); assert.equal(camera(0, 3, .1, ' s').show(1.4), '1.4 s'); assert.equal(camera(0, 3, .1, ' s').parse(''), null);
});
