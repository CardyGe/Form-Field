import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayer, createProject, KALEIDOSCOPE_INPUT } from '../src/core/project';
import { FINISH_PARAMETERS } from '../src/core/finishing';
import { needsPrepare } from '../src/map/playout';
import { MorphogenRenderer, morphogenKey } from '../src/rendering/MorphogenRenderer';
import { EXTRAS } from '../src/rendering/extras';
import { StudioRenderer } from '../src/rendering/StudioRenderer';
import type { Layer, Project } from '../src/shared/types';

const TAU = Math.PI * 2;
/** Private members, with the graphics card's work stubbed. */
type Rig = Record<string, any>;

test('Morphogen: an exported loop plays its own length, however often it is prepared', async () => {
  const layer = createLayer('morphogen');
  for (const fps of [24, 60]) {
    let played = 0;
    const renderer: Rig = new MorphogenRenderer();
    renderer.passes = {};
    renderer.fields.set(morphogenKey(layer), { engine: { ready: true, resize() {}, step(s: number) { played += s; }, output: null }, drawn: null, time: 0, at: null, phase: null, frame: -1 });
    for (let i = 0; i < fps * 4; i++) {
      await renderer.warm({}, [layer], 1920, 1080, async () => {}, () => true); renderer.nextFrame();
      renderer.draw({}, layer, 1920, 1080, { phase: i / (fps * 4) * TAU, duration: 4, exporting: true, playing: true });
    }
    assert.ok(Math.abs(played - 4) < .06, `${fps} fps plays ${played.toFixed(2)} s of 4`);
  }
});

test('Morphogen: preparing a formed pattern again waits for nothing, and a paused picture answers an edit once', async () => {
  const layer = createLayer('morphogen'), renderer: Rig = new MorphogenRenderer();
  let steps = 0, pauses = 0;
  renderer.passes = {};
  renderer.fields.set(morphogenKey(layer), { engine: { ready: true, resize() {}, step() { steps++; }, output: null }, drawn: null, time: 0, at: null, phase: null, frame: -1 });
  const warm = (l: Layer) => renderer.warm({}, [l], 640, 360, async () => { pauses++; }, () => true);
  const paused = (l: Layer) => { renderer.nextFrame(); renderer.draw({}, l, 640, 360, { phase: 0, duration: 4, exporting: false, playing: false }); };
  await warm(layer); assert.equal(steps, 1); assert.equal(pauses, 1);
  const edited = { ...layer, params: { ...layer.params, growth: .9 } };
  await warm(edited); assert.equal(pauses, 1);
  paused(edited); paused(edited); assert.equal(steps, 2);
});

test('Kaleidoscope folds a plain Smoke Cloud below it', () => {
  const cloud = createLayer('smokecloud'), kal = createLayer('kaleidoscope');
  Object.assign(cloud.params, { flatMix: 0, outline: 0 }); kal.params.input = KALEIDOSCOPE_INPUT.below;
  const any: any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : any, apply: () => any });
  const seen: Record<string, unknown> = {}, stop = new Error('seen');
  const rig: Rig = Object.assign(Object.create(StudioRenderer.prototype), { width: 1, height: 1, renderer: any, flat: any, resting: new Map(), strataHolds: new Map(), source: any, accumA: { texture: 'a' }, accumB: { texture: 'b' }, plainOver: any,
    meridianRuntime: {}, feedbackStates: new Map(), foldFrames: new Map(), assertUsable() {}, resize() {}, shrinkJpeg() {}, shrinkSort() {}, releaseTimeTargets() {}, draw() {},
    captureBelow: (t: unknown) => t, drawSource(this: Rig, layer: Layer) { seen[layer.kind] = this.belowInput; if (layer.kind === 'kaleidoscope') throw stop; return 'cloud'; } });
  const project: Project = { ...createProject(), layers: [cloud, kal] };
  assert.throws(() => rig.renderFrame(project, 0, 640, 360), stop);
  assert.equal(seen.kaleidoscope, 'b');
});

test('an effect that touches 0 on the beat keeps its targets; five idle seconds free them', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const layer = createLayer('surface'), project = (warp: number, echo: number): Project => ({ ...createProject(), layers: [{ ...layer, params: { ...layer.params, bendAmount: warp, echo } }] });
  const freed: string[] = [], fake = (name: string) => ({ dispose() { freed.push(name); } });
  const any: any = new Proxy({}, { get: () => any, set: () => true });
  const state = { current: fake('trail'), next: fake('trail'), spare: null, frame: 40, settle: null };
  const rig: Rig = Object.assign(Object.create(StudioRenderer.prototype), { resting: new Map(), extras: {}, strataHolds: new Map([[layer.id, {}], ['removed', {}]]), feedbackStates: new Map([[layer.id, state]]), warpTarget: fake('warp'), slit: any, timeGather: any });
  const frame = (warp: number, echo: number) => { rig.releaseFeedback(project(warp, echo)); rig.releaseTimeTargets(project(warp, echo)); };
  for (let beat = 0; beat < 20; beat++) { frame(0, 0); t.mock.timers.tick(400); frame(.3, .5); t.mock.timers.tick(400); }
  assert.deepEqual(freed, []);
  assert.equal(state.frame, -1, 'the trail itself starts again');
  frame(0, 0); t.mock.timers.tick(4900); assert.deepEqual(freed, []);
  t.mock.timers.tick(200); assert.deepEqual(freed.sort(), ['trail', 'trail', 'warp']);
  assert.equal(rig.warpTarget, null); assert.equal(rig.feedbackStates.size, 0);
  assert.deepEqual([...rig.strataHolds.keys()], [layer.id], 'a removed layer keeps nothing');
});

test('an effect raised in place before it is built stays at rest until it is; a new look is always drawn whole', () => {
  const rig = new Map(), layer = createLayer('surface'); layer.params.glowMix = 0; layer.params.bendAmount = .2;
  const project = (params: Record<string, number>): Project => ({ ...createProject(), layers: [{ ...layer, params: { ...layer.params, ...params } }] });
  const warp = {}, vhs = {}, finish = (key: string, program: object) => ({ keys: [key], takes: () => true, passes: () => [{ program }] });
  const r: Rig = Object.assign(Object.create(StudioRenderer.prototype), { gate: { on: false }, warming: true, warmFor: {}, built: new WeakSet([warp]), wanted: new Set(), shownFinishes: rig, finishes: [finish('bendAmount', warp), finish('vhsAmount', vhs)] });
  const drawn = (params: Record<string, number>) => r.holdUnbuilt(project(params), 0).layers[0].params;
  assert.equal(drawn({ vhsAmount: .5 }).vhsAmount, .5, 'the first frame is whole');
  rig.clear(); drawn({});
  const held = drawn({ vhsAmount: .5 });
  assert.equal(held.vhsAmount, 0); assert.equal(held.bendAmount, .2, 'what already shows stays'); assert.equal(r.wanted.size, 1);
  r.built.add(vhs); assert.equal(drawn({ vhsAmount: .5 }).vhsAmount, .5);
});

test('every amount an effect is built ahead for is off at its default', () => {
  const off = new Set(FINISH_PARAMETERS.filter(d => d.default === 0).map(d => d.key));
  for (const key of ['echo', 'slitShift', 'glowMix', 'glowStreak', 'splitAmount', 'gradMix', 'keyMix', 'ledAmount', 'charAmount', 'tileAmount', 'crtAmount', 'vhsAmount', 'dropAmount', 'databendAmount', 'jpegAmount', 'strataAmount', 'moshAmount', 'popAmount', 'rasterAmount', 'rayAmount', 'pointsAmount', 'neonAmount', 'sortAmount', 'bendAmount', 'liquidAmount', 'lumaWarpAmount', 'polarAmount', 'mirrorAmount', ...EXTRAS.map(e => e.keys[0])]) assert.ok(off.has(key), key);
});

test('a changed setting never turns an embedded picture into text, and a changed picture is still seen', () => {
  const image = createLayer('image'); image.image = { name: 'p', dataUrl: 'data:' + 'x'.repeat(100_000), width: 10, height: 10, fit: 'cover' };
  image.mask = { ...image.mask, kind: 'image', dataUrl: 'data:' + 'm'.repeat(100_000) };
  const before: Project = { ...createProject(), layers: [image] };
  const real = JSON.stringify; let longest = 0;
  JSON.stringify = ((...args: Parameters<typeof real>) => { const text = real(...args); longest = Math.max(longest, text?.length ?? 0); return text; }) as typeof real;
  try {
    // A copy, as the wall gets it by message: equal, but not the same objects.
    const after = structuredClone(before); after.layers[0].params.saturation = 1.3;
    assert.equal(needsPrepare(before, after), false);
    assert.ok(longest < 50_000, `${longest} characters of text`);
  } finally { JSON.stringify = real; }
  for (const change of [(l: Layer) => { l.image!.dataUrl += 'y'; }, (l: Layer) => { l.image!.fit = 'contain'; }, (l: Layer) => { l.mask.dataUrl += 'y'; }, (l: Layer) => { l.mask.softness += .1; }]) {
    const after = structuredClone(before); change(after.layers[0]);
    assert.equal(needsPrepare(before, after), true);
  }
});

test('Map listens for a restored graphics context after the renderer it prepares', () => {
  const source = readFileSync(new URL('../src/map/compositor.ts', import.meta.url), 'utf8'), made = source.indexOf('slot.renderer = new StudioRenderer(canvas)');
  assert.ok(made > 0 && source.indexOf("canvas.addEventListener('webglcontextrestored'", made) > made);
  assert.equal(source.slice(source.indexOf('const canvas = document.createElement', source.indexOf('private slot(')), made).includes('webglcontextrestored'), false);
});

test('Morphogen: a refused compilation step does not advance simulation time', () => {
  const renderer: Rig = new MorphogenRenderer(), layer = createLayer('morphogen');
  let attempts = 0;
  const field = { time: 2, drawn: null, engine: { step(_seconds: number, time: number) {
    assert.equal(time, 2 + 1 / 60);
    if (++attempts === 1) throw new Error('programs still compiling');
  } } };
  assert.throws(() => renderer.step(field, layer, 640, 360, 1 / 60, 1000 / 60));
  assert.equal(field.time, 2); assert.equal(field.drawn, null);
  renderer.step(field, layer, 640, 360, 1 / 60, 1000 / 60);
  assert.equal(field.time, 2 + 1 / 60); assert.equal(typeof field.drawn, 'string');
});
