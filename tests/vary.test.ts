import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, applyPreset, createLayer, createProject, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { FINISH_EFFECTS, addFinishEffect, finishAmount, muteFinishEffect } from '../src/ui/finish-rack';
import { NO_HOLD, glideBetween, lookOf, partOf, partsOf, sameLook, varied, varyDevice, varyDials, wearLook, type Hold } from '../src/rack/vary';
import { readVary, settled } from '../src/ui/rack/vary-store';
import { deviceDefinitions, deviceOfKey } from '../src/rack/dials';
import { acceptGlide, glided, glidedLayer, glideAt, gliding, startGlide } from '../src/core/glide';
import type { Layer, LayerKind } from '../src/shared/types';

const KINDS = [...new Set(PRESETS.map(p => p.kind))] as LayerKind[];
const start = (kind: LayerKind) => applyPreset(createLayer(kind), PRESETS.find(p => p.kind === kind)!.id);
const valid = (layer: Layer) => validateProject({ ...createProject(), layers: [layer] });
const withEffect = (layer: Layer, id: string) => { const effect = FINISH_EFFECTS.find(e => e.id === id)!, defs = visibleParameterDefinitions(layer), on = addFinishEffect(layer, effect, defs), a = finishAmount(effect); return a ? { ...on, params: { ...on.params, [a.key]: a.usual } } : on; };
const moved = (a: Layer, b: Layer) => Object.keys({ ...a.params, ...b.params }).filter(key => a.params[key] !== b.params[key]);

test('every instrument varies into a valid look, at any amount, and only its own settings', () => {
  for (const kind of KINDS) {
    let changed = false;
    for (const amount of [.05, .6, 1]) for (let i = 1; i <= 2; i++) {
      const layer = withEffect(start(kind), 'mirror'), next = varyDevice(layer, 'src', amount, NO_HOLD, i * 7919, true);
      valid(next);
      for (const key of moved(layer, next)) assert.ok(key === 'seed' || deviceOfKey(layer, key) === 'src', `${kind} ${key}`);
      changed ||= !sameLook(lookOf(layer, 'src'), lookOf(next, 'src'));
      if (i === 1) assert.deepEqual(varyDevice(layer, 'src', amount, NO_HOLD, i * 7919, true), next);
    }
    assert.ok(changed, kind);
  }
});

test('another form comes only over 60, and always at 100', () => {
  const layer = start('arabesque'), form = (l: Layer) => ['laceMade', 'laceForm', 'laceWall', 'laceGrid'].map(key => l.params[key]).join();
  for (let i = 0; i < 40; i++) assert.equal(form(varyDevice(layer, 'src', .6, NO_HOLD, i * 101)), form(layer));
  const far = Array.from({ length: 40 }, (_, i) => form(varyDevice(layer, 'src', 1, NO_HOLD, i * 101)));
  assert.ok(far.filter(f => f !== form(layer)).length > 30);
  // A locked choice stays whatever comes with it.
  const hold: Hold = { ...NO_HOLD, locks: new Set(['laceForm']) };
  for (let i = 0; i < 40; i++) assert.equal(varyDevice(layer, 'src', 1, hold, i * 101).params.laceForm, layer.params.laceForm);
});

test('locks, parts at 0 and limits hold on every instrument, far out too', () => {
  for (const kind of KINDS) {
    const layer = start(kind), defs = varied(layer, 'src'), one = defs.find(d => d.step < 1 && moved(layer, varyDevice(layer, 'src', .6, NO_HOLD, 3)).includes(d.key));
    if (!one) continue;
    const span = one.max - one.min, limits = { [one.key]: [one.min + span * .4, one.min + span * .5] as const };
    for (let i = 1; i <= 4; i++) {
      const next = varyDevice(layer, 'src', 1, { ...NO_HOLD, limits }, i * 31), v: number = next.params[one.key];
      assert.ok(v === layer.params[one.key] || v >= limits[one.key][0] - 1e-6 && v <= limits[one.key][1] + 1e-6, `${kind} ${one.key} ${v}`);
      assert.equal(varyDevice(layer, 'src', 1, { ...NO_HOLD, locks: new Set([one.key]) }, i * 31).params[one.key], layer.params[one.key]);
      const part = partOf(layer, 'src', one.key), still = varyDevice(layer, 'src', 1, { ...NO_HOLD, shares: { [part]: 0 } }, i * 31);
      for (const key of moved(layer, still)) assert.notEqual(partOf(layer, 'src', key), part, `${kind} ${key}`);
      assert.deepEqual(varyDevice(layer, 'src', 1, { ...NO_HOLD, locks: new Set(['Colour']) }, i * 31).palette, layer.palette);
    }
    assert.deepEqual(varyDevice(layer, 'src', 1, { ...NO_HOLD, locks: new Set(partsOf(layer, 'src').map(p => p.id)) }, 5, true), layer);
  }
});

test('an effect varies all but its amount, and nothing that flashes, moves or is held', () => {
  for (const effect of FINISH_EFFECTS) {
    const layer = withEffect(start('graphic'), effect.id);
    for (let i = 1; i <= 6; i++) {
      const next = varyDevice(layer, effect.id, 1, NO_HOLD, i * 577);
      valid(next);
      for (const key of moved(layer, next)) assert.ok(effect.keys.includes(key) && !(key in effect.power) && key !== 'toonCycles', `${effect.id} ${key}`);
      assert.deepEqual(next.palette, layer.palette);
    }
  }
  const mirror = withEffect(start('graphic'), 'mirror'), swung: Layer = { ...mirror, modulations: { mirrorAngle: { kind: 'sine', cycles: 1, amount: .2, phase: 0, points: [] } } };
  for (let i = 1; i <= 10; i++) { const next = varyDevice(swung, 'mirror', 1, NO_HOLD, i, false, d => d.key === 'mirrorSegments'); assert.equal(next.params.mirrorAngle, mirror.params.mirrorAngle); assert.equal(next.params.mirrorSegments, mirror.params.mirrorSegments); }
  // Muted, it is still made ready, and stays muted.
  const muted = muteFinishEffect(mirror, FINISH_EFFECTS.find(e => e.id === 'mirror')!, visibleParameterDefinitions(mirror)), next = varyDevice(muted, 'mirror', 1, NO_HOLD, 9);
  assert.ok(moved(muted, next).length); assert.deepEqual(next.rack, muted.rack);
  assert.deepEqual(varyDevice(mirror, 'layer', 1, NO_HOLD, 9), mirror);
});

test('a look from the history leaves locked settings, other devices and an effect\'s amount', () => {
  const layer = withEffect(start('graphic'), 'mirror'), kept = lookOf(layer, 'src'), next = varyDevice(layer, 'src', 1, NO_HOLD, 4, true), turned = { ...next, params: { ...next.params, mirrorAngle: 40 } };
  assert.ok(sameLook(lookOf(wearLook(turned, 'src', kept), 'src'), kept));
  assert.equal(wearLook(turned, 'src', kept).params.mirrorAngle, 40);
  const key = moved(layer, next).find(k => k !== 'seed')!;
  assert.equal(wearLook(next, 'src', kept, { ...NO_HOLD, locks: new Set([key]) }).params[key], next.params[key]);
  assert.ok(!Object.keys(lookOf(layer, 'mirror').params).includes(finishAmount(FINISH_EFFECTS.find(e => e.id === 'mirror')!)!.key));
});

test('a glide starts at the first frame of the new look, ends on it, and lets go of what a hand takes', () => {
  const layer = { ...start('graphic'), id: 'g1' }, next = varyDevice(layer, 'src', 1, NO_HOLD, 12), glide = glideBetween(layer, next, 'src', 1000)!;
  assert.ok(acceptGlide(JSON.parse(JSON.stringify(glide))));
  const before = { ...createProject(), layers: [layer] }, after = { ...before, layers: [next] };
  const [key, [from, to]] = Object.entries(glide.params).find(([k]) => !glide.cut.includes(k))!;
  startGlide(glide, 0);
  assert.equal(glided(before, 400), before, 'the look before is drawn as it is until the new one is ready');
  assert.equal(glided(after, 500).layers[0].params[key], from);
  assert.ok(Math.abs(glided(after, 1000).layers[0].params[key] - (from + to) / 2) < 1e-9);
  assert.equal(glideAt('g1', 'src', 1000), .5);
  for (const cut of glide.cut) { assert.equal(glided(after, 990).layers[0].params[cut], glide.params[cut][0]); assert.equal(glided(after, 1001).layers[0].params[cut], glide.params[cut][1]); }
  const held = { ...after, layers: [{ ...next, params: { ...next.params, [key]: deviceDefinitions(next, 'src').find(d => d.key === key)!.min } }] };
  assert.equal(glided(held, 1100).layers[0].params[key], held.layers[0].params[key]);
  assert.equal(glided(before, 1200), before, 'Undo shows at once');
  assert.ok(gliding(after));
  assert.equal(glided(after, 1501), after); assert.ok(!gliding(after)); assert.equal(glided(after, 1600), after);
  assert.equal(glideBetween(layer, next, 'src', 0), null);
  // One that never met its look is forgotten, and two devices of a layer glide apart.
  startGlide(glide, 0); glided(before, 30000); assert.ok(!gliding(after));
  const mirrored = withEffect(next, 'mirror'), both = varyDevice(mirrored, 'mirror', 1, NO_HOLD, 3), second = glideBetween(mirrored, both, 'mirror', 500)!;
  startGlide(glide, 0); startGlide(second, 0);
  const p = { ...after, layers: [both] }; glided(p, 0); assert.ok(glided(p, 600).layers[0].params[key] !== to); assert.equal(glideAt('g1', 'mirror', 600), null); assert.equal(glideAt('g1', 'src', 500), .5);
  // A picture that comes late (a clip launched, Camera's output closed) never plays it again.
  startGlide(glide, 0); assert.equal(glided(after, 30000), after); assert.ok(!gliding(after));
  // One no picture here draws (Camera's, while its output is open) still counts from the press.
  startGlide(glide, 0); assert.equal(glidedLayer(next, 0, true).params[key], glide.params[key][0]); assert.equal(glidedLayer(next, glide.ms, true), next);
  for (const bad of [null, {}, { ...glide, ms: 1e9 }, { ...glide, params: { a: [1] } }, { ...glide, params: { a: [1, 'x'] } }, { ...glide, palette: [['red'], ['blue']] }]) assert.equal(acceptGlide(bad), false);
});

test('a Camera look varies by its dials: those that sleep, move or have no share stay, and a menu of counts only over 60', () => {
  const dial = (key: string, more = {}) => ({ key, value: .5, min: 0, max: 1, step: .01, ...more }), dials = [dial('a'), dial('b', { asleep: true }), dial('c', { moving: true }), dial('d'), dial('e', { value: 3, min: 1, max: 9, step: 1 })];
  for (let seed = 1; seed < 60; seed++) {
    const near = varyDials(dials, .5, { ...NO_HOLD, shares: { d: 0 } }, seed); assert.ok(Object.keys(near).every(key => key === 'a')); if (near.a !== undefined) assert.ok(near.a >= .2 - 1e-9 && near.a <= .8 + 1e-9);
    for (const [key, value] of Object.entries(varyDials(dials, 1, NO_HOLD, seed))) { const d = dials.find(x => x.key === key)!; assert.ok(value >= d.min && value <= d.max && ['a', 'd', 'e'].includes(key)); if (key === 'e') assert.equal(value, Math.round(value)); }
  }
});

test('the looks tried: a hand belongs to its look, Undo steps back to one, and a look from elsewhere gets a place', () => {
  const look = (a: number, b = 0, c = 0, d = 0) => ({ params: { a, b, c, d } }), tried = { at: 1, list: [look(1), look(2)], worn: look(2) };
  assert.equal(settled(tried, look(2)), tried);
  assert.deepEqual(settled(tried, look(2, 5)), { at: 1, list: [look(1), look(2, 5)], worn: look(2, 5) });
  assert.deepEqual(settled(tried, look(1)), { at: 0, list: tried.list, worn: look(1) });
  assert.equal(settled(tried, look(9, 9, 9, 9)).list.length, 3);
  assert.deepEqual(readVary({ amount: 900, glide: 'x', folded: 1 }), { amount: 100, glide: 2, folded: null });
});
