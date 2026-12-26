import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { createLayer, visibleParameterDefinitions } from '../src/core/project';
import { dialState, turnDial } from '../src/rack/dials';
import { bareView, rackEffects, rackKnobs, soloView } from '../src/rack/knobs';
import { ScaledPickup } from '../src/rack/pickup';
import { RACK, fillRoom, fitOpen, openWidth } from '../src/rack/layout';
import { FINISH_EFFECTS, addFinishEffect, muteFinishEffect, toggleFinishEffect } from '../src/ui/finish-rack';
import { readDialSets, withDial } from '../src/ui/rack/rack-store';
import type { LayerKind } from '../src/shared/types';

const sweep = (pickup: ScaledPickup, from: number, to: number, start: number, step = 0) => {
  let at = start, biggest = 0;
  for (let n = from; n !== to;) { n += Math.sign(to - n); const next = pickup.move(16, 'a', n / 127, at, step); if (next !== undefined) { biggest = Math.max(biggest, Math.abs(next - at)); at = step ? Math.round(next / step) * step : next; } }
  return { at, biggest };
};

test('the first touch of a knob moves nothing', () => assert.equal(new ScaledPickup().move(16, 'a', .9, .2), undefined));

test('from any start, both ends are reached and no turn is dead', () => {
  for (const knob of [0, 30, 64, 100, 127]) for (const start of [0, .05, .5, .93, 1]) for (const end of [0, 127]) {
    const pickup = new ScaledPickup(); pickup.move(16, 'a', knob / 127, start);
    if (knob === end) continue;
    const { at } = sweep(pickup, knob, end, start);
    assert.equal(at, end / 127, `knob ${knob}, setting ${start}, to ${end}`);
    const early = new ScaledPickup(); early.move(16, 'a', knob / 127, start);
    const first = early.move(16, 'a', (knob + Math.sign(end - knob)) / 127, start)!;
    if (start !== end / 127) assert.ok(first !== start, 'the first turn already moves it');
  }
});

test('the picture never jumps: one step of the knob from the middle moves the setting a few steps at most', () => {
  const pickup = new ScaledPickup(); pickup.move(16, 'a', 64 / 127, .1);
  assert.ok(sweep(pickup, 64, 127, .1).biggest < .02);
});

test('a setting with coarse steps still gets there', () => {
  const pickup = new ScaledPickup(); pickup.move(16, 'a', 0, .25);
  assert.equal(sweep(pickup, 0, 127, .25, .25).at, 1);
});

test('after the mouse, undo or another device, the knob carries on from where things stand', () => {
  const pickup = new ScaledPickup(); pickup.move(16, 'a', .5, .5); pickup.move(16, 'a', .6, .5);
  const moused = pickup.move(16, 'a', .61, .1)!; assert.ok(moused > .1 && moused < .14);
  const other = pickup.move(16, 'b', .62, .9)!; assert.ok(other > .9 && other < .91);
});

test('three rows: the device, its next settings, and the effect amounts whatever is selected', () => {
  let layer = createLayer('eventhorizon');
  for (const id of ['mirror', 'neon', 'glow']) layer = addFinishEffect(layer, FINISH_EFFECTS.find(e => e.id === id)!, visibleParameterDefinitions(layer));
  const effects = rackEffects(layer, visibleParameterDefinitions(layer), {});
  const names = (device: string) => rackKnobs(layer, device, effects, {}).map(k => k?.state.targets[0].d.key ?? null);
  assert.deepEqual(names('src').slice(0, 8), DEFAULT_PINS.eventhorizon);
  assert.equal(names('neon')[0], 'neonAmount'); assert.equal(names('neon')[1], 'neonTrail');
  const amounts = effects.map(e => Object.keys(e.power)[0]);
  assert.deepEqual(names('src').slice(16, 19), amounts); assert.deepEqual(names('neon').slice(16), names('src').slice(16));
  assert.equal(new Set(names('neon').slice(0, 16).filter(Boolean)).size, names('neon').slice(0, 16).filter(Boolean).length);
});

test('every instrument fills its top row, and no two knobs of the first two rows move the same setting', () => {
  for (const kind of Object.keys(DEFAULT_PINS) as LayerKind[]) {
    const keys = rackKnobs(createLayer(kind), 'src', [], {}).slice(0, 16).filter(k => k !== null).map(k => k.state.targets[0].d.key);
    assert.equal(new Set(keys).size, keys.length, kind);
  }
});

test('a knob on a freshly added effect moves that effect', () => {
  let layer = createLayer('agate'); const glow = FINISH_EFFECTS.find(e => e.id === 'glow')!;
  layer = addFinishEffect(layer, glow, visibleParameterDefinitions(layer));
  const [amount] = rackKnobs(layer, 'glow', [glow], {});
  layer = turnDial(layer, amount!.state, .5);
  assert.equal(layer.params.glowMix, 1); assert.equal(dialState(layer, 'glow', amount!.dial)!.at, .5);
});

test('solo shows one effect alone, a muted one at its kept level, and leaves the look itself untouched', () => {
  let layer = createLayer('agate'); const list = () => visibleParameterDefinitions(layer);
  for (const id of ['mirror', 'neon']) layer = toggleFinishEffect(addFinishEffect(layer, FINISH_EFFECTS.find(e => e.id === id)!, list()), FINISH_EFFECTS.find(e => e.id === id)!, list());
  layer = muteFinishEffect({ ...layer, params: { ...layer.params, neonAmount: .3 } }, FINISH_EFFECTS.find(e => e.id === 'neon')!, list());
  const before = JSON.stringify(layer), alone = soloView(layer, 'neon', list());
  assert.equal(alone.params.neonAmount, .3); assert.equal(alone.params.mirrorAmount, 0); assert.equal(JSON.stringify(layer), before);
  assert.equal(bareView(layer, list()).params.mirrorAmount, 0);
});
test('opening a device folds the ones to its right first, the longest unused first, and the instrument last', () => {
  const ids = ['src', 'a', 'b', 'c', 'd', 'layer'], width = (id: string) => openWidth(id, 'iris');
  assert.deepEqual(fitOpen(ids, ['src', 'a', 'b'], 2000, width), ['src', 'a', 'b']);
  const room = 3 * 250 + 3 * 60;
  assert.deepEqual(fitOpen(ids, ['b', 'src', 'a', 'c'], room, width), ['b', 'src', 'a']);
  assert.deepEqual(fitOpen(ids, ['d', 'c', 'b', 'src'], room, width).sort(), ['c', 'd', 'src']);
  assert.deepEqual(fitOpen(ids, ['d', 'src'], 10, width), ['d']);
});
test('the open devices share out all the room, never more than there is, and one held still keeps its size', () => {
  const width = (id: string) => openWidth(id, 'iris'), cells = (id: string, rows: number) => Math.ceil((id === 'src' ? 33 : 9) / rows);
  for (const open of [['src'], ['src', 'layer'], ['src', 'a', 'layer'], ['src', 'a', 'b', 'c']]) for (const extra of [0, 1, 115, 300, 977, 2400]) for (const fixed of [null, 'a']) {
    const need = open.reduce((sum, id) => sum + width(id) + RACK.gap, 0), shapes = fillRoom(open, need + extra, width, cells, () => true, fixed, false);
    assert.equal(open.reduce((sum, id) => sum + shapes.get(id)!.width + RACK.gap, 0), need + extra, `${open} ${extra} ${fixed}`);
    if (fixed && open.includes('a')) assert.equal(shapes.get('a')!.width, width('a'));
  }
  assert.equal(fillRoom(['src'], 1200, width, cells, () => true, null, false).get('src')!.beside, true);
  assert.equal(fillRoom(['src'], 1200, width, cells, () => false, null, false).get('src')!.beside, false, 'without a display nothing stands beside the settings');
  assert.equal(openWidth('a', 'iris', 1, false), RACK.narrow); assert.equal(openWidth('a', 'iris', 1, true), RACK.open); assert.equal(openWidth('a', 'iris', 2, false), RACK.open);
  assert.equal(fillRoom(['src'], 100, width, cells, () => true, null, false).get('src')!.width, width('src'));
});
test('a changed dial set: a setting sits on one dial at most, and damaged saved sets are left out', () => {
  assert.deepEqual(withDial([[{ key: 'x' }], [{ key: 'y' }]], 1, [{ key: 'x' }]).slice(0, 2), [[], [{ key: 'x' }]]);
  assert.deepEqual(readDialSets({ iris: [[{ key: 'a', from: 2 }, { key: 'a' }], 'no', [{ nope: 1 }]], bad: 4 }), { iris: [[{ key: 'a' }], [], []] });
  assert.deepEqual(readDialSets('x'), {});
});
