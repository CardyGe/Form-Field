import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { createLayer, createProject, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { EFFECT_DIALS, canDial, dialState, dialsOf, randomDials, readSetting, readyDials, recallDeviceSnapshot, snapshotOf, storeDeviceSnapshot, turnDial, writeSetting, shortName } from '../src/rack/dials';
import { rackEffects } from '../src/rack/knobs';
import { FINISH_EFFECTS, addFinishEffect, auditionFinishEffect, finishAmount, finishEffectOn, isMuted, muteFinishEffect, removeFinishEffect, toggleFinishEffect, placeFinishEffect, swapFinishEffect, finishRackEffects } from '../src/ui/finish-rack';
import type { Layer, LayerKind } from '../src/shared/types';

const fx = (id: string) => FINISH_EFFECTS.find(e => e.id === id)!;
const defs = (l: Layer) => visibleParameterDefinitions(l);
const added = (id: string, kind: LayerKind = 'agate') => { const l = createLayer(kind); return addFinishEffect(l, fx(id), defs(l)); };
const reopened = (l: Layer): Layer => validateProject(JSON.parse(JSON.stringify({ ...createProject(), layers: [l] }))).layers[0];

test('every effect has ready-made dials, all its own, playable, and there the moment it is added at 0%', () => {
  assert.deepEqual(Object.keys(EFFECT_DIALS).sort(), FINISH_EFFECTS.map(e => e.id).sort());
  for (const effect of FINISH_EFFECTS) {
    const layer = added(effect.id, effect.id === 'strata' ? 'iris' : 'agate'), dials = readyDials(layer, effect.id), keys = dials.flat().map(t => t.key);
    assert.equal(new Set(keys).size, keys.length, `${effect.id} repeats a setting`);
    for (const key of keys) assert.ok(effect.keys.includes(key), `${effect.id} does not own ${key}`);
    for (const dial of dials) { const state = dialState(layer, effect.id, dial); assert.ok(state, `${effect.id} ${dial[0].key} is not playable at 0%`); assert.ok(canDial(state!.targets[0].d)); }
    const amount = finishAmount(effect);
    if (amount) { assert.equal(keys[0], amount.key); assert.equal(readSetting(layer, effect.id, amount.key), 0); }
  }
});

test('every instrument has ready-made dials that show on a new layer', () => {
  for (const kind of Object.keys(DEFAULT_PINS) as LayerKind[]) {
    const layer = createLayer(kind), dials = readyDials(layer, 'src');
    assert.ok(dials.length >= (kind === 'image' ? 6 : kind === 'texturecuts' ? 7 : 8), `${kind} has ${dials.length}`);
    for (const dial of dials) assert.ok(dialState(layer, 'src', dial), `${kind} ${dial[0].key}`);
  }
});

test('a look’s own pins are its dials, and a changed set wins over both', () => {
  const layer = { ...createLayer('iris'), macros: { pins: ['eyeSlit', 'eyeGlow'] } };
  assert.deepEqual(dialsOf(layer, 'src', {}), [[{ key: 'eyeSlit' }], [{ key: 'eyeGlow' }]]);
  assert.deepEqual(dialsOf(layer, 'src', { iris: [[{ key: 'hue' }]] }), [[{ key: 'hue' }]]);
});

test('one dial moves several settings, each over its own stretch and either way round', () => {
  const layer = added('glow'), dial = [{ key: 'glowMix' }, { key: 'glowSize', from: 1, to: .5 }];
  const end = turnDial(layer, dialState(layer, 'glow', dial)!, 1), start = turnDial(end, dialState(end, 'glow', dial)!, 0);
  assert.equal(end.params.glowMix, 2); assert.ok(Math.abs(end.params.glowSize - .5) < .02);
  assert.equal(start.params.glowMix, 0); assert.equal(start.params.glowSize, 1);
});

test('a muted effect shows and changes the level it will come back at, and stays muted', () => {
  let layer = turnDial(added('mirror'), dialState(added('mirror'), 'mirror', [{ key: 'mirrorAmount' }])!, .7);
  layer = muteFinishEffect(layer, fx('mirror'), defs(layer));
  assert.equal(layer.params.mirrorAmount, 0); assert.ok(isMuted(layer, fx('mirror')));
  assert.equal(readSetting(layer, 'mirror', 'mirrorAmount'), .7);
  layer = writeSetting(layer, 'mirror', 'mirrorAmount', .4);
  assert.equal(layer.params.mirrorAmount, 0); assert.ok(isMuted(layer, fx('mirror')));
  layer = muteFinishEffect(layer, fx('mirror'), defs(layer));
  assert.equal(layer.params.mirrorAmount, .4); assert.ok(!isMuted(layer, fx('mirror')));
});

test('muting an effect that stands at 0% never brings it in', () => {
  const layer = added('neon'), muted = muteFinishEffect(layer, fx('neon'), defs(layer));
  assert.ok(isMuted(muted, fx('neon')));
  const back = muteFinishEffect(muted, fx('neon'), defs(muted));
  assert.equal(back.params.neonAmount ?? 0, 0); assert.ok(!isMuted(back, fx('neon')));
});

test('a muted Colour keeps its settings and stays muted when hue changes from the instrument', () => {
  let layer = writeSetting(added('colour'), 'colour', 'saturation', 1.5);
  layer = muteFinishEffect(layer, fx('colour'), defs(layer));
  assert.equal(readSetting(layer, 'colour', 'saturation'), 1.5); assert.equal(layer.params.saturation, 1);
  assert.ok(isMuted(writeSetting(layer, 'src', 'hue', 1), fx('colour')));
});

test('an effect faded to 0 stays in the rack, also in an old look that never listed it', () => {
  const old = createLayer('iris'); old.params.mirrorAmount = .5;
  assert.equal(old.rack, undefined);
  const faded = writeSetting(old, 'mirror', 'mirrorAmount', 0);
  assert.deepEqual(rackEffects(faded, defs(faded), {}).map(e => e.id), ['mirror']);
});

test('turning the instrument’s own Hue does not push a Colour device in; saturation from elsewhere does show it', () => {
  const layer = createLayer('agate'), hue = writeSetting(layer, 'src', 'hue', 1);
  assert.equal(hue.params.hue, 1); assert.deepEqual(rackEffects(hue, defs(hue), {}), []);
  const other = writeSetting({ ...hue, macros: { pins: [] } }, 'colour', 'saturation', .3);
  assert.deepEqual(rackEffects(other, defs(other), {}).map(e => e.id), ['colour']);
});

test('snapshots of an effect and of an instrument come back, survive the switch, and open again from a file', () => {
  let layer = turnDial(added('glow'), dialState(added('glow'), 'glow', [{ key: 'glowMix' }])!, .3);
  layer = storeDeviceSnapshot(layer, 'glow', 'A', {});
  layer = writeSetting(writeSetting(layer, 'glow', 'glowMix', .1), 'glow', 'glowSize', .9);
  layer = toggleFinishEffect(toggleFinishEffect(layer, fx('glow'), defs(layer)), fx('glow'), defs(layer));
  layer = reopened(layer);
  const size = snapshotOf(layer, 'glow', 'A')!.glowSize;
  const back = recallDeviceSnapshot(layer, 'glow', 'A');
  assert.equal(back.params.glowMix, .6); assert.equal(back.params.glowSize, size);
  let iris = storeDeviceSnapshot(createLayer('iris'), 'src', 'B', {});
  const pupil = iris.params.eyePupil;
  iris = recallDeviceSnapshot(reopened(writeSetting(iris, 'src', 'eyePupil', 0)), 'src', 'B');
  assert.equal(iris.params.eyePupil, pupil);
});

test('damaged snapshots in a file are left out and the look still opens', () => {
  const layer = added('glow');
  (layer.rack as Record<string, unknown>).glow = { snapshots: { A: { glowMix: 9, nope: 1, glowSize: 'x' }, Z: { glowMix: 1 }, B: 4 } };
  assert.deepEqual(reopened(layer).rack!.glow, { snapshots: { A: { glowMix: 2 } } });
});

test('Random leaves the amount alone and moves the rest within reach', () => {
  const layer = auditionFinishEffect(createLayer('iris'), fx('neon'), defs(createLayer('iris'))), next = randomDials(layer, 'neon', {}, 7);
  assert.equal(next.params.neonAmount, layer.params.neonAmount); assert.notDeepEqual(next.params, layer.params);
  assert.ok(finishEffectOn(next, fx('neon'), defs(next)));
});

test('removing an effect takes its snapshots with it', () => {
  const layer = storeDeviceSnapshot(added('glow'), 'glow', 'A', {});
  assert.equal(removeFinishEffect(layer, fx('glow'), defs(layer)).rack, undefined);
});

test('an effect lands at the place it is put, and one already there moves', () => {
  let layer = createLayer('agate'); const defs = () => visibleParameterDefinitions(layer), effect = (id: string) => FINISH_EFFECTS.find(e => e.id === id)!, order = () => finishRackEffects(layer, defs()).map(e => e.id);
  for (const id of ['mirror', 'neon', 'glow']) layer = addFinishEffect(layer, effect(id), defs());
  layer = placeFinishEffect(layer, effect('polar'), null, defs()); assert.deepEqual(order(), ['mirror', 'neon', 'glow', 'polar']); assert.equal(layer.params.polarAmount ?? 0, 0);
  layer = placeFinishEffect(layer, effect('mirror'), 'glow', defs()); assert.deepEqual(order(), ['neon', 'mirror', 'glow', 'polar']);
  layer = placeFinishEffect(layer, effect('feedback'), null, defs()); assert.deepEqual(order(), ['feedback', 'neon', 'mirror', 'glow', 'polar'], 'one that always comes first stays first');
});
test('swapping keeps the place and the share of the amount', () => {
  let layer = createLayer('agate'); const defs = () => visibleParameterDefinitions(layer), effect = (id: string) => FINISH_EFFECTS.find(e => e.id === id)!;
  for (const id of ['mirror', 'neon', 'glow']) layer = addFinishEffect(layer, effect(id), defs());
  layer = swapFinishEffect({ ...layer, params: { ...layer.params, neonAmount: .5 } }, effect('neon'), effect('polar'), defs());
  assert.deepEqual(finishRackEffects(layer, defs()).map(e => e.id), ['mirror', 'polar', 'glow']);
  assert.equal(layer.params.neonAmount, 0); assert.equal(layer.params.polarAmount, .5);
});
test('a dial reads as its setting does; an amount and a dial of several read as a share', () => {
  let layer = createLayer('agate'); const mirror = FINISH_EFFECTS.find(e => e.id === 'mirror')!, defs = visibleParameterDefinitions(layer);
  layer = addFinishEffect(layer, mirror, defs); layer = { ...layer, params: { ...layer.params, mirrorAmount: .5, mirrorSegments: 6 } };
  assert.equal(dialState(layer, 'mirror', [{ key: 'mirrorSegments' }])!.read, '6'); assert.equal(dialState(layer, 'mirror', [{ key: 'mirrorAmount' }])!.read, '50');
  assert.equal(dialState(layer, 'mirror', [{ key: 'mirrorAmount' }])!.label, 'Amount');
});

test('a setting drops its own effect’s name, one or many', () => {
  assert.equal(shortName('Mirror segments', 'mirror'), 'Segments'); assert.equal(shortName('Character size', 'chars'), 'Size'); assert.equal(shortName('Mirror segments', 'src'), 'Mirror segments'); assert.equal(shortName('Glow', 'glow'), 'Glow');
});

test('ready-made dials follow the effect’s mode: none of them is dead', () => {
  let layer = createLayer('agate'); const warp = FINISH_EFFECTS.find(e => e.id === 'warp')!; layer = addFinishEffect(layer, warp, visibleParameterDefinitions(layer));
  const keys = (mode: number) => dialsOf({ ...layer, params: { ...layer.params, bendField: mode } }, 'warp', {}).flat().map(t => t.key);
  const sets = [0, 1, 2, 3].map(keys); assert.ok(sets.every(set => set[0] === 'bendAmount'), sets.join(' | ')); assert.ok(new Set(sets.map(String)).size > 1, 'other modes, other dials');
  for (const effect of FINISH_EFFECTS) { const with_ = addFinishEffect(createLayer('agate'), effect, visibleParameterDefinitions(createLayer('agate'))); assert.ok(dialsOf(with_, effect.id, {}).length >= 2, effect.id); }
});
