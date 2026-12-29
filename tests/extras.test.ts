import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRA_KEYS, EXTRA_PARAMETERS } from '../src/core/extra-finishing';
import { canLinkParameter } from '../src/core/linkable';
import { createLayer, createProject, validateProject } from '../src/core/project';
import { layerTileBlocker } from '../src/core/tile-edges';
import { vaultAngles } from '../src/rendering/extras/vault';
import { activeExtras, beatAt, domesAt, EXTRA_CHOICES, EXTRAS, extraControlVisible, extrasActive, hitForce, punchMove } from '../src/rendering/extras';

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
  assert.deepEqual(EXTRA_KEYS.filter(key => extraControlVisible(layer, key)).sort(), EXTRAS.map(e => e.keys[0]).sort());
  for (const e of EXTRAS) {
    const on = createLayer('surface'); on.params[e.keys[0]] = 1;
    assert.deepEqual(activeExtras(on).map(a => a.id), [e.id]);
    const own = e.keys.filter(key => extraControlVisible(on, key));
    assert.ok(own.length >= e.keys.length - Object.keys(e.needs ?? {}).length, e.id);
  }
  layer.params.shatterAmount = 1; layer.params.shatterHits = 0;
  assert.ok(!extraControlVisible(layer, 'shatterReturn') && extraControlVisible(layer, 'shatterDrift'));
  layer.params.domeAmount = 1; layer.params.domeHits = 0;
  assert.ok(!extraControlVisible(layer, 'domeLife') && !extraControlVisible(layer, 'domeBurst') && extraControlVisible(layer, 'domeSize'), 'a dome that stands still has no pace');
  assert.ok(!extraControlVisible(layer, 'domeHold') && !extraControlVisible(layer, 'domeBuild'));
  for (const key of ['domeSize', 'domeHold', 'domeBuild']) assert.ok(canLinkParameter(layer, key), 'sound can push it');
  layer.params.bokehAmount = 1; layer.params.bokehShape = 0;
  assert.ok(!extraControlVisible(layer, 'bokehTurn'), 'a disc has no way up');
});
test('turning rings stand at the end of the loop where they began, each a whole number of turns on, and never jump on the way', () => {
  for (const vaultMove of [0, 1, 2]) for (const vaultTurns of [-3, 0, 1, 4]) {
    const p = { vaultMove, vaultTurns, vaultSwing: 1, vaultLag: 1, vaultTurn: 40 }, first = vaultAngles(p, 0), last = vaultAngles(p, TAU);
    first.forEach((a, i) => { const turns = (last[i] - a) / TAU; assert.ok(Math.abs(turns - Math.round(turns)) < 1e-6, `${vaultMove} ${vaultTurns} ring ${i}`); });
    for (let k = 0; k < 400; k++) vaultAngles(p, k / 400 * TAU).forEach((a, i) => assert.ok(Math.abs(a - vaultAngles(p, (k + .02) / 400 * TAU)[i]) < .02, `${vaultMove} ${vaultTurns} ring ${i} at ${k}`));
  }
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

test('domes at rest settings keep the pace they always had', () => {
  for (const [hits, life, burst] of [[5, 1.4, .2], [1, 4, 0], [64, 4, 1], [7, .5, .6]]) for (let i = 0; i < 200; i++) {
    const beat = (i + .37) / 200 * hits, was = [0, 1, 2, 3].map(j => ({ own: ((Math.floor(beat) - j) % hits + hits) % hits + 1, age: (beat - Math.floor(beat) + j) / life })).filter(d => d.age < 1 - 1e-9);
    const now = domesAt({ domeHits: hits, domeLife: life, domeBurst: burst, domeBuilds: 3 }, (i + .37) / 200 * TAU).filter(d => d.age < 1 - 1e-9);
    assert.equal(now.length, was.length);
    now.forEach((d, j) => { assert.equal(d.own, was[j].own); assert.ok(Math.abs(d.age - was[j].age) < 1e-9 && Math.abs(d.size - (was[j].age * (1 - burst) + (1 - (1 - was[j].age) ** 3) * burst)) < 1e-9); assert.equal(d.flare, 0); });
  }
});
test('held and building domes close the loop, never jump and never vanish before they are spent', () => {
  for (const [hits, domeBuilds] of [[1, 1], [5, 1], [8, 3], [13, 16]]) for (const domeRush of [0, 1]) for (const domeHold of [0, .02, .9]) for (const domeBuild of [0, 1]) {
    const p = { domeHits: hits, domeLife: 4, domeBurst: .2, domeBuilds, domeRush, domeHold, domeBuild, domeStop: .45 }, at = (x: number) => domesAt(p, x * TAU);
    assert.deepEqual(at(0), at(1));
    let last = at(0);
    for (let i = 1; i <= 600; i++) {
      const next = at(i / 600);
      for (const d of last) if (!next.some(n => n.own === d.own && n.age >= d.age)) assert.ok(d.force < .35 || d.age > .9, `dome ${d.own} went at ${d.age} ${JSON.stringify(p)}`);
      for (const d of next) assert.ok(Number.isFinite(d.size) && d.force >= 0 && d.force <= 1);
      last = next;
    }
  }
});
test('Hold keeps a dome in the frame for its share, and Build up ends in the one big dome', () => {
  const p = { domeHits: 5, domeLife: 1, domeBurst: .2, domeHold: .6, domeStop: .45 };
  const hung = Array.from({ length: 1000 }, (_, i) => domesAt(p, i / 1000 * TAU)[0]).filter(d => d && Math.abs(d.size - .45) < .05).length;
  assert.ok(hung > 600 && hung < 850, String(hung));
  const starts = Array.from({ length: 2000 }, (_, i) => domesAt({ domeHits: 8, domeLife: 1, domeBuild: 1, domeRush: 1 }, i / 2000 * TAU)[0]).filter((d, i, all) => d && d.own !== all[i - 1]?.own);
  assert.deepEqual(starts.filter(d => d.drop).map(d => d.own), [1]);
  const best = [2, 3, 4, 5, 6, 7, 8].map(own => Math.max(...Array.from({ length: 800 }, (_, i) => domesAt({ domeHits: 8, domeLife: 1, domeBuild: 1 }, i / 800 * TAU).find(d => d.own === own)?.force ?? 0)));
  best.forEach((f, i) => assert.ok(f < 1 && (!i || f > best[i - 1])));
});
