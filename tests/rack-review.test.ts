import assert from 'node:assert/strict';
import test from 'node:test';
import { pinsOf } from '../src/core/macros';
import { createLayer, visibleParameterDefinitions } from '../src/core/project';
import { dialState, dialsOf, keptBy, readSetting, storeDeviceSnapshot, turnDial, writeSetting } from '../src/rack/dials';
import { rackEffects, rackKnobs } from '../src/rack/knobs';
import { ScaledPickup } from '../src/rack/pickup';
import { FINISH_EFFECTS, addFinishEffect, isMuted, muteFinishEffect, restoreFinishEffect, swapFinishEffect } from '../src/ui/finish-rack';
import type { Layer } from '../src/shared/types';

const fx = (id: string) => FINISH_EFFECTS.find(e => e.id === id)!, defs = (l: Layer) => visibleParameterDefinitions(l);
const add = (l: Layer, id: string) => addFinishEffect(l, fx(id), defs(l));

test('a snapshot keeps every pin the look had', () => {
  for (const kind of ['strata', 'image', 'iris'] as const) {
    const layer = createLayer(kind), before = pinsOf(layer), after = pinsOf(storeDeviceSnapshot(layer, 'src', 'A', {}));
    assert.ok(before.every(key => after.includes(key)), kind);
  }
});
test('while Colour is muted the instrument’s Hue shows and sets the value it keeps', () => {
  let layer = writeSetting(add(createLayer('iris'), 'colour'), 'colour', 'hue', .4);
  layer = muteFinishEffect(layer, fx('colour'), defs(layer));
  assert.ok(isMuted(layer, fx('colour'))); assert.equal(readSetting(layer, 'src', 'hue'), .4); assert.equal(keptBy(layer, 'src', 'hue')?.id, 'colour');
  const seen = layer.params.hue; layer = writeSetting(layer, 'src', 'hue', .6);
  assert.equal(readSetting(layer, 'colour', 'hue'), .6); assert.equal(layer.params.hue, seen, 'the picture stays');
});
test('swapping a muted effect leaves the new one muted', () => {
  let layer = writeSetting(add(createLayer('agate'), 'neon'), 'neon', 'neonAmount', .5); layer = muteFinishEffect(layer, fx('neon'), defs(layer));
  assert.ok(isMuted(swapFinishEffect(layer, fx('neon'), fx('polar'), defs(layer)), fx('polar')));
});
test('a value set beyond a dial’s stretch does not jump on the first turn', () => {
  const layer = writeSetting(createLayer('iris'), 'layer', 'transform.scale', 6), dial = dialState(layer, 'layer', dialsOf(layer, 'layer', {})[1])!;
  const next = turnDial(layer, dial, dial.at - .02).transform.scale; assert.ok(next < 6 && next > 5.5, String(next));
});
test('a knob near its end stop closes a wide gap in parts, and still gets there', () => {
  const pickup = new ScaledPickup(); pickup.move(1, 'a', 126 / 127, 0); const first = pickup.move(1, 'a', 1, 0)!;
  assert.ok(first > 0 && first < .06, String(first));
  let at = first; for (let sweep = 0; sweep < 3; sweep++) for (const v of [100, 60, 100, 127]) at = pickup.move(1, 'a', v / 127, at) ?? at;
  assert.equal(at, 1);
});
test('Colour stays out while only the instrument’s own dials moved it, and comes in when added', () => {
  const layer = writeSetting(createLayer('iris'), 'src', 'hue', .4);
  assert.ok(!rackEffects(layer, defs(layer), {}).some(e => e.id === 'colour') || !dialsOf(layer, 'src', {}).flat().some(t => t.key === 'hue'));
  const with_ = add(layer, 'colour'); assert.ok(rackEffects(with_, defs(with_), {}).some(e => e.id === 'colour'));
});
test('turning a dial up from nothing deals no other knob a new job', () => {
  for (const effect of FINISH_EFFECTS) {
    const layer = add(createLayer(effect.id === 'strata' ? 'iris' : 'agate'), effect.id), jobs = (l: Layer) => rackKnobs(l, effect.id, rackEffects(l, defs(l), {}), {}).slice(0, 16).map(k => k?.state.targets[0].d.key);
    const before = jobs(layer), state = dialState(layer, effect.id, dialsOf(layer, effect.id, {})[0])!;
    assert.deepEqual(jobs(turnDial(layer, state, .7)), before, effect.id);
  }
});
test('taking back one effect leaves what changed meanwhile', () => {
  const before = createLayer('agate'), faded = { ...writeSetting(add(before, 'polar'), 'polar', 'polarAmount', .4), opacity: .5 }, back = restoreFinishEffect(faded, before, fx('polar'));
  assert.equal(back.opacity, .5); assert.equal(back.params.polarAmount ?? 0, before.params.polarAmount ?? 0); assert.equal(back.rack?.polar, undefined);
});
