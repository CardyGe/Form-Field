import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP_FADE_MS, stepLeft, steppedBetween, steppedSettings } from '../src/core/step-fade';
import { Carry } from '../src/core/carry';
import { PRESETS, applyPreset, createLayer, createProject } from '../src/core/project';
import type { Layer, LayerKind, Project } from '../src/shared/types';

const TAU = Math.PI * 2;
const look = (kind: LayerKind, params: Record<string, number> = {}): Layer => { const l = applyPreset(createLayer(kind), PRESETS.find(p => p.kind === kind)!.id); return { ...l, params: { ...l.params, ...params } }; };
const of = (...layers: Layer[]): Project => ({ ...createProject(), layers });
const set = (p: Project, params: Record<string, number>): Project => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, ...params } })) });

test('a count, a choice or a rate asks for a fade; a slider, an angle and a seed do not', () => {
  const p = of(look('dancers', { bendAmount: .5, mirrorAmount: 1, neonAmount: 1, arcAmount: 1, crtAmount: 1, sortAmount: 1 }));
  for (const key of ['danceBars', 'danceCrew', 'bendCycles', 'neonPulses', 'arcStrikes']) assert.ok(steppedBetween(p, set(p, { [key]: (p.layers[0].params[key] ?? 0) + 1 })), key);
  for (const key of ['danceLag', 'danceKick', 'danceNext', 'mirrorAngle', 'crtLines', 'sortLength', 'seed', 'hue']) assert.ok(!steppedBetween(p, set(p, { [key]: (p.layers[0].params[key] ?? 0) + 1 })), key);
  assert.ok(!steppedBetween(p, p)); assert.ok(!steppedBetween(p, structuredClone(p)));
});
test('an effect that is out asks for nothing, whatever its settings', () => {
  const p = of(look('dancers', { mirrorAmount: 0 })); assert.ok(!steppedBetween(p, set(p, { mirrorMode: 3 })));
  const on = set(p, { mirrorAmount: 1 }); assert.ok(steppedBetween(on, set(on, { mirrorMode: 3 }))); assert.ok(steppedBetween(on, set(p, { mirrorMode: 3 })));
});
test('another look or another layer is a cut, and what waits for the beat needs no fade', () => {
  const p = of(look('dancers', { danceSwap: 1 })), named = (l: Layer, name: string): Layer => ({ ...l, name });
  assert.ok(!steppedBetween(p, of(named({ ...p.layers[0], params: { ...p.layers[0].params, danceBars: 9 } }, 'Other'))));
  assert.ok(!steppedBetween(p, of(look('dancers', { danceBars: 9 }))));
  assert.ok(!steppedBetween(p, set(p, { danceWho: 40 }))); const now = set(p, { danceSwap: 0 }); assert.ok(steppedBetween(now, set(now, { danceWho: 40 })));
});
test('Cycles carries on by itself, except where the time of an instrument cannot be moved', () => {
  const p = of(look('iris')); assert.ok(!steppedBetween(p, set(p, { cycles: p.layers[0].params.cycles + 1 })));
  const m = of(look('moire')); assert.ok(steppedSettings('moire').has('cycles')); assert.ok(steppedBetween(m, set(m, { cycles: m.layers[0].params.cycles + 1 })));
});
test('the old picture goes fastest at first, and is gone in time', () => {
  assert.equal(stepLeft(0), 1); assert.equal(stepLeft(STEP_FADE_MS), 0); assert.ok(stepLeft(STEP_FADE_MS / 2) < .3);
});

/** Where the instrument is, in turns of its own. */
const turn = (c: Carry, p: Project, phase: number, now: number, playing = true) => { const l = c.apply(p, phase, now, playing).layers[0]; return (((phase + (l.clocks?.src ?? 0)) / TAU * Math.round(l.params.cycles)) % 1 + 1) % 1; };
const apart = (a: number, b: number, n = 1) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };

test('Cycles: the picture stays where it is, then ends up whole pulses from the loop', () => {
  const c = new Carry(), p = of(look('soundtunnel', { cycles: 1, soundBeats: 8 })), next = set(p, { cycles: 5 }), phase = 1.234;
  const was = turn(c, p, phase, 0); assert.ok(apart(turn(c, next, phase, 16), was) < 1e-9);
  const later = turn(c, next, phase, 5000), plain = 5 * phase / TAU % 1; assert.ok(Math.abs((later - plain) * 8 - Math.round((later - plain) * 8)) < 1e-9);
  // A window opened now goes on from there, on the plain loop.
  assert.ok(apart(turn(new Carry(), next, phase + c.first(next), 5000), later) < 1e-9);
  // A second change on the way starts from where it was shown.
  c.apply(next, phase, 5000, true); const half = turn(c, set(p, { cycles: 3 }), phase, 5100), mid = turn(c, set(p, { cycles: 3 }), phase, 5200); assert.ok(apart(turn(c, set(p, { cycles: 7 }), phase, 5200), mid) < 1e-9); assert.ok(Number.isFinite(half));
});
test('Bars: a dance goes on from its beat, and lands on the beats again', () => {
  for (const [kind, key, every] of [['dancers', 'danceBars', 2], ['creature', 'critBars', 2], ['clay', 'clayBars', 1]] as const) for (const bars of [1, 3, 8, 16]) {
    const c = new Carry(), p = of(look(kind, { [key]: 4, ...kind === 'creature' ? { critLife: 0, critCast: 1 } : { danceEvery: 2 } })), next = set(p, { [key]: bars }), phase = 2.9, cycles = p.layers[0].params.cycles;
    const was = turn(c, p, phase, 0) * 16, now = turn(c, next, phase, 16) * bars * 4; assert.ok(apart(now, was, bars * 4) < 1e-6 || apart(now, was % (bars * 4), bars * 4) < 1e-6, `${kind} ${bars}: beat ${was} became ${now}`);
    const off = turn(c, next, phase, 5000) * bars * 4 - (cycles * phase / TAU % 1) * bars * 4; assert.ok(Math.abs(off / every - Math.round(off / every)) < 1e-6, `${kind} ${bars}: off the beat by ${off}`);
  }
});
test('no change leaves the project alone; a paused loop moved by hand, or another look, is the plain loop again', () => {
  const c = new Carry(), p = of(look('iris', { cycles: 1 })), next = set(p, { cycles: 4 });
  assert.equal(c.apply(p, 1, 0, true), p); assert.equal(c.apply(p, 2, 16, true), p);
  const held = turn(c, next, 2, 32); c.apply(next, 2, 5000, true); const rest = turn(c, next, 2, 5000, false); assert.equal(turn(c, next, 2, 6000, false), rest); assert.ok(Number.isFinite(held));
  assert.equal(c.apply(next, 2.5, 6000, false), next);
  assert.equal(c.apply(set(p, { cycles: 2 }), 2.5, 6000, false).layers[0].clocks, undefined);
});
