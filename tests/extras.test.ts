import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRA_KEYS, EXTRA_PARAMETERS } from '../src/core/extra-finishing';
import { canLinkParameter } from '../src/core/linkable';
import { createLayer, createProject, validateProject } from '../src/core/project';
import { layerTileBlocker } from '../src/core/tile-edges';
import { activeExtras, beatAt, EXTRA_CHOICES, EXTRAS, extraControlVisible, extrasActive, hitForce, punchMove } from '../src/rendering/extras';

const TAU = Math.PI * 2;

test('the extra effects are off by default and older projects migrate without them', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.ok(!extrasActive(layer)); for (const key of EXTRA_KEYS) delete layer.params[key]; }
  const { params } = validateProject(JSON.parse(JSON.stringify(project))).layers[0];
  for (const d of EXTRA_PARAMETERS) assert.equal(params[d.key], d.default, d.key);
});
test('every setting is named once and every choice has a name for each value', () => {
  assert.equal(new Set(EXTRA_KEYS).size, EXTRA_KEYS.length);
  for (const [key, names] of Object.entries(EXTRA_CHOICES)) { const d = EXTRA_PARAMETERS.find(d => d.key === key)!; assert.equal(names.length, d.max - d.min + 1, key); assert.equal(d.step, 1, key); }
  for (const e of EXTRAS) for (const [key, [other]] of Object.entries(e.needs ?? {})) assert.ok(e.keys.includes(key) && e.keys.includes(other), key);
});
test('only the amounts show while an effect is off, and one that is on shows its own', () => {
  const layer = createLayer('surface');
  assert.deepEqual(EXTRA_KEYS.filter(key => extraControlVisible(layer, key)), EXTRAS.map(e => e.keys[0]));
  for (const e of EXTRAS) {
    const on = createLayer('surface'); on.params[e.keys[0]] = 1;
    assert.deepEqual(activeExtras(on).map(a => a.id), [e.id]);
    const own = e.keys.filter(key => extraControlVisible(on, key));
    assert.ok(own.length >= e.keys.length - 2, e.id);
  }
  layer.params.shatterAmount = 1; layer.params.shatterHits = 0;
  assert.ok(!extraControlVisible(layer, 'shatterReturn') && extraControlVisible(layer, 'shatterDrift'));
  layer.params.domeAmount = 1; layer.params.domeHits = 0;
  assert.ok(!extraControlVisible(layer, 'domeLife') && !extraControlVisible(layer, 'domeBurst') && extraControlVisible(layer, 'domeSize'), 'a dome that stands still has no pace');
  assert.ok(canLinkParameter(layer, 'domeSize'), 'sound can push it');
  layer.params.bokehAmount = 1; layer.params.bokehShape = 0;
  assert.ok(!extraControlVisible(layer, 'bokehTurn'), 'a disc has no way up');
});
test('a layer using one cannot tile, naming the effect', () => {
  for (const e of EXTRAS) { const layer = createLayer('surface'); layer.params[e.keys[0]] = 1; assert.match(layerTileBlocker(layer) ?? '', new RegExp(e.label + " can't use Tile Edges")); }
});
test('hits are whole per loop, start and end at rest, and Punch meets itself at the end of the loop', () => {
  for (const n of [1, 5, 64]) { assert.deepEqual(beatAt(n, 0), beatAt(n, TAU)); assert.equal(beatAt(n, TAU - 1e-6).hit, n - 1); }
  for (const hold of [0, .4, 1]) { assert.equal(hitForce(0, hold), 0); assert.equal(hitForce(1, hold), 0); assert.ok(hitForce(.06, hold) > .4); }
  const near = (a: object, b: object) => Object.values(a).forEach((n, i) => assert.ok(Math.abs(n - Object.values(b)[i]) < 1e-3));
  for (const punchHits of [0, 1, 8]) { const p = { punchAmount: 1, punchHits, punchShake: 1, punchRoll: 1 }; near(punchMove(p, 0).now, punchMove(p, TAU - 1e-7).now); }
  const still = punchMove({ punchAmount: 0, punchShake: 1, punchRoll: 1 }, 1).now;
  assert.deepEqual([still.zoom, Math.abs(still.turn), Math.abs(still.x), Math.abs(still.y)], [1, 0, 0, 0]);
});
