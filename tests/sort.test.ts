import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, applyPreset, createLayer, createProject, validateProject, varyLayer, visibleParameterDefinitions } from '../src/core/project';
import { SORT_KEYS } from '../src/core/finishing';
import { layerTileBlocker } from '../src/core/tile-edges';
import { inRange, runStarts, sortActive, sortControlVisible, sortLine, sortLineLength, swingRange } from '../src/rendering/sort';

test('pixel sort is off by default and older projects migrate without it', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.equal(sortActive(layer), false); for (const key of SORT_KEYS) delete layer.params[key]; }
  assert.equal(validateProject(JSON.parse(JSON.stringify(project))).layers[0].params.sortAmount, 0);
});
test('any amount or an animated amount runs the sort, never on graphic layers', () => {
  const layer = createLayer('surface');
  assert.equal(sortActive({ ...layer, params: { ...layer.params, sortAmount: .3 } }), true);
  assert.equal(sortActive({ ...layer, modulations: { sortAmount: {} as never } }), true);
  const graphic = createLayer('graphic');
  assert.equal(sortActive({ ...graphic, params: { ...graphic.params, sortAmount: 1 } }), false);
  assert.equal(visibleParameterDefinitions(graphic).some(d => SORT_KEYS.includes(d.key)), false);
});
test('a sorted layer cannot use Tile Edges, naming the effect', () => {
  const layer = createLayer('surface'); layer.params.sortAmount = .5;
  assert.match(layerTileBlocker(layer) ?? '', /Pixel sort can't use Tile Edges/);
});
test('the range picks values between Low and High, or outside them when inverted', () => {
  assert.equal(inRange(.5, .25, .8, false), true);
  assert.equal(inRange(.9, .25, .8, false), false);
  assert.equal(inRange(.9, .25, .8, true), true);
  assert.equal(inRange(.5, .25, .8, true), false);
});
test('runs start at the first active sample and restart after Max run', () => {
  const a = [false, true, true, true, true, false, true];
  assert.deepEqual(runStarts(a, 99), [0, 1, 1, 1, 1, 5, 6]);
  assert.deepEqual(runStarts(a, 2), [0, 1, 1, 3, 3, 5, 6]);
});
test('a line sorts within each run and leaves inactive samples in place', () => {
  const v = [.9, .7, .2, .5, .1, .3], act = [true, true, true, false, true, true];
  assert.deepEqual(sortLine(v, act, 99, false), [2, 1, 0, 3, 4, 5]);
  assert.deepEqual(sortLine(v, act, 99, true), [0, 1, 2, 3, 5, 4]);
});
test('equal values keep their order', () => {
  assert.deepEqual(sortLine([.5, .5, .5], [true, true, true], 99, false), [0, 1, 2]);
});
test('the range swing closes the loop', () => {
  const a = swingRange(.25, .8, .15, 2, 0), b = swingRange(.25, .8, .15, 2, Math.PI * 2 - 1e-6);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4);
  assert.deepEqual(swingRange(.25, .8, .15, 0, 1.3), [.25, .8]);
});
test('sort lines are powers of two up to 4096', () => {
  assert.equal(sortLineLength(960), 1024);
  assert.equal(sortLineLength(1920), 2048);
  assert.equal(sortLineLength(3840), 4096);
  assert.equal(sortLineLength(5000), 4096);
  assert.equal(sortLineLength(5), 8);
});
test('variations never switch pixel sort on or change its choices', () => {
  for (const preset of PRESETS) {
    const layer = applyPreset(createLayer(preset.kind), preset.id);
    for (let entropy = 0; entropy < 4; entropy++) {
      const varied = varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, entropy);
      for (const key of SORT_KEYS) assert.equal(varied.params[key], layer.params[key], `${preset.id} ${key}`);
    }
  }
});
test('controls appear only for the shape and options that use them', () => {
  const base = createLayer('surface');
  const on = (params: Record<string, number>) => ({ ...base, params: { ...base.params, sortAmount: .5, ...params } });
  assert.equal(sortControlVisible(base, 'sortAmount'), true);
  assert.equal(sortControlVisible(base, 'sortAngle'), false);
  assert.equal(sortControlVisible(on({ sortShape: 0 }), 'sortAngle'), true);
  assert.equal(sortControlVisible(on({ sortShape: 0 }), 'sortCentreX'), false);
  assert.equal(sortControlVisible(on({ sortShape: 1 }), 'sortCentreX'), true);
  assert.equal(sortControlVisible(on({ sortShape: 1 }), 'sortAngle'), false);
  assert.equal(sortControlVisible(on({ sortSwing: 0 }), 'sortSwingDepth'), false);
  assert.equal(sortControlVisible(on({ sortSwing: 2 }), 'sortSwingDepth'), true);
  assert.equal(sortControlVisible(on({}), 'unknownKey'), false);
});
