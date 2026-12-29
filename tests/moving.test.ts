import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, validateProject } from '../src/core/project';
import { defaultMod } from '../src/ui/MotionEditor';
import { evaluateLayer } from '../src/core/timeline';
import { carry, motionNow, stretchOf } from '../src/rack/moving';
import { NO_PINS, keysIn, mainPlaces, nextShown } from '../src/rack/rail';
import { createEffects } from '../src/rack/knobs';
import { visibleParameterDefinitions } from '../src/core/project';
import { dialsOf, readSetting, writeSetting } from '../src/rack/dials';
import type { Layer } from '../src/shared/types';

const moving = (key: string, mod: object): Layer => { const l = createLayer('cathedral'); return { ...l, modulations: { [key]: { ...defaultMod('sine'), ...mod } } }; };

test('the mark on a moving setting is where the picture has it, inside the stretch that is drawn', () => {
  for (const [key, mod] of [['naveMist', { amount: .4 }], ['naveMist', { range: { min: .1, max: .3 } }], ['opacity', { amount: .5 }], ['transform.rotation', { amount: .1 }]] as const) {
    const layer = moving(key, mod), { from, to } = stretchOf(layer, key)!;
    for (const phase of [0, 1, 2.5, 4, 6]) { const now = motionNow(layer, key, phase)!; assert.ok(Math.abs(now - readSetting(evaluateLayer(layer, phase), 'src', key)) < 1e-9, key); assert.ok(now >= from - 1e-9 && now <= to + 1e-9, key); }
  }
  assert.equal(stretchOf(createLayer('cathedral'), 'naveMist'), null);
});
test('a hand carries a movement between two endpoints along with the setting, and stops where one end has no room', () => {
  const layer = moving('naveMist', { range: { min: .2, max: .5 } }), at = layer.params.naveMist;
  const on = carry(layer, 'src', 'naveMist', at + .1).modulations.naveMist.range!; assert.ok(Math.abs(on.min - .3) < 1e-9 && Math.abs(on.max - .6) < 1e-9);
  const low = carry(layer, 'src', 'naveMist', 0).modulations.naveMist.range!; assert.ok(low.min >= 0 && Math.abs(low.max - low.min - .3) < 1e-9);
  assert.equal(carry(moving('naveMist', { amount: .4 }), 'src', 'naveMist', .3).params.naveMist, .3);
});
test('the middle row plays Main in reading order, and only what is on no dial', () => {
  const layer = createLayer('cathedral'), next = nextShown(layer, 'src', {}, NO_PINS).map(d => d[0].key), main = keysIn(mainPlaces(layer));
  assert.equal(next.length, 8); assert.deepEqual([...next].sort((a, b) => main.indexOf(a) - main.indexOf(b)), next);
  const dialled = dialsOf(layer, 'src', {}).flat().map(t => t.key); assert.ok(next.every(key => !dialled.includes(key) && main.includes(key)));
});
test('no setting of the instrument brings a Colour device in; adding it, or a file that lists it, does', () => {
  const layer = writeSetting(createLayer('iris'), 'src', 'saturation', .3), ids = (l: Layer) => createEffects(l, visibleParameterDefinitions(l)).map(e => e.id);
  assert.deepEqual(ids(layer), []);
  const listed = { ...layer, rack: { colour: {} } }; assert.deepEqual(ids(listed), ['colour']);
  const project = createProject(); assert.deepEqual(ids(validateProject({ ...project, layers: [listed] }).layers[0]), ['colour']);
});
