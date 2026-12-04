import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { hasOrbital, hasRings, needsClock } from '../src/core/orbital';
import { createLayer, createProject } from '../src/core/project';
import { ringFrame } from '../src/core/rings';
import { loopSeconds, realLoopSeconds, sourceLoopSeconds } from '../src/map/playout';
import { CPU_UNIFORMS, type InstrumentRenderer } from '../src/rendering/InstrumentRenderer';
import { StudioRenderer } from '../src/rendering/StudioRenderer';
import type { Layer } from '../src/shared/types';

const TAU = Math.PI * 2, W = 1920, H = 1080;
const hook = CPU_UNIFORMS.rings!;
const rings = (params: Record<string, number> = {}): Layer => { const l = createLayer('rings'); return { ...l, id: 'rings-1', params: { ...l.params, ...params } }; }; // one id: the limiter keys on it
const frame = (l: Layer, phase: number, loop: number, endless = false) => ringFrame(l.params, phase, loop, W / H, H, 1 / l.transform.scale, endless);
type State = Map<string, { n: number; t: number }>;

test('a visible rings layer needs the clock; a hidden one does not; Orbital is unchanged', () => {
  const visible = { ...createProject(), layers: [rings()] };
  const hidden = { ...createProject(), layers: [{ ...rings(), visible: false }] };
  const orbital = { ...createProject(), layers: [createLayer('orbital')] };
  assert.equal(hasRings(visible), true); assert.equal(needsClock(visible), true); assert.equal(hasOrbital(visible), false);
  assert.equal(hasRings(hidden), false); assert.equal(needsClock(hidden), false);
  assert.equal(hasOrbital(orbital), true); assert.equal(needsClock(orbital), true); assert.equal(hasRings(orbital), false);
});

test('the real loop: speed, tempo sync over the pace, fallbacks, and Endless running on speed', () => {
  assert.equal(realLoopSeconds(20, 4), 5);
  assert.equal(realLoopSeconds(20, 1, { beats: 1, pace: 1, bpm: 128 }), 60 / 128); // .46875
  assert.equal(realLoopSeconds(20, 2, { beats: 1, pace: 2, bpm: 128 }), .5 * 60 / 128); // .234375
  assert.equal(realLoopSeconds(20, 2, { beats: 1, pace: 2, bpm: undefined }), 10);
  assert.equal(realLoopSeconds(20, 2, { beats: 1, pace: 2, bpm: NaN }), 10);
  assert.equal(realLoopSeconds(20, 0), 3600);
  assert.equal(realLoopSeconds(20, 0, { beats: 1, pace: 0, bpm: 128 }), 3600); // pace 0 holds the synced loop
  // In sync the drawn speed does not move the loop: the tempo does.
  assert.equal(realLoopSeconds(20, 0, { beats: 1, pace: 1, bpm: 128 }), 60 / 128);
  // Endless ignores the sync; a source with both kinds takes the faster of the two.
  assert.equal(realLoopSeconds(20, 4, { beats: 16, pace: 1, bpm: 128 }, { loop: false, endless: true }), 5);
  assert.equal(realLoopSeconds(20, 4, { beats: 16, pace: 1, bpm: 128 }, { loop: true, endless: true }), 5);
  assert.equal(realLoopSeconds(20, 4, { beats: 1, pace: 1, bpm: 128 }, { loop: true, endless: true }), 60 / 128);
});

test('the hook governs with the clock\'s real loop, or the clip without a clock', () => {
  const l = rings(), state: State = new Map(), phase = 2.1;
  const fast = hook(l, phase, W, H, 20, { clock: { motion: 0, transition: 0, loop: .47 }, live: false, state });
  assert.equal(fast.uRingCount, frame(l, phase, .47).count);
  assert.notEqual(frame(l, phase, .47).count, frame(l, phase, 20).count);
  assert.equal(hook(l, phase, W, H, 20, { state }).uRingCount, frame(l, phase, 20).count);
  assert.equal(hook(l, phase, W, H, 20, { clock: { motion: 0, transition: 0 }, live: false, state }).uRingCount, frame(l, phase, 20).count);
  // Endless runs on the clock's motion, unwrapped, over the clip.
  const e = rings({ ringPlayback: 1 });
  const u = hook(e, 0, W, H, 20, { clock: { motion: 137, transition: 137, loop: 5 }, live: false, state });
  const ref = frame(e, TAU * 137 / 20, 5, true);
  assert.equal(u.uRingDrift, ref.drift); assert.equal(u.uRingCount, ref.count); assert.equal(u.uRingWeight, ref.weight);
  // Export (no clock): Endless draws as its Loop twin, so an export closes.
  assert.deepEqual(hook(e, 1.3, W, H, 20, { state }), hook(rings(), 1.3, W, H, 20, { state }));
  assert.notEqual(frame(e, 1.3, 20, true).drift, frame(e, 1.3, 20).drift);
});

test('live, a link jump in ring count moves at the frame\'s slope; Open, export, a time jump and bad values pass it through', () => {
  const phase = Math.PI, loop = 20, low = rings({ ringsHigh: 40, ringSafety: 1 }), high = rings({ ringsHigh: 260, ringSafety: 1 });
  const at = (t: number) => ({ motion: t, transition: t, loop });
  const state: State = new Map();
  const first = hook(low, phase, W, H, loop, { clock: at(5), live: true, state }).uRingCount as number;
  assert.equal(first, frame(low, phase, loop).count);
  // The extras (and so the slope) stay sized for the count the limiter is leaving, here Dense 40's, not the new target's.
  const target = frame(high, phase, loop), step = frame(low, phase, loop).slope * (5.016 - 5); // the clock's own dt, not the rounded .016
  assert.ok(Number.isFinite(step) && target.count - first > 2 * step);
  const second = hook(high, phase, W, H, loop, { clock: at(5.016), live: true, state }).uRingCount as number;
  assert.ok(Math.abs(second - (first + step)) < 1e-9);
  // Drawn again at the same instant (a frozen wall): it holds.
  assert.equal(hook(high, phase, W, H, loop, { clock: at(5.016), live: true, state }).uRingCount, second);
  // A jump in time resets.
  assert.equal(hook(high, phase, W, H, loop, { clock: at(6.016), live: true, state }).uRingCount, target.count);
  // Open has no slope: the jump passes.
  const openState: State = new Map();
  hook(rings({ ringsHigh: 40, ringSafety: 2 }), phase, W, H, loop, { clock: at(5), live: true, state: openState });
  assert.equal(hook(rings({ ringsHigh: 260, ringSafety: 2 }), phase, W, H, loop, { clock: at(5.016), live: true, state: openState }).uRingCount, frame(rings({ ringsHigh: 260, ringSafety: 2 }), phase, loop).count);
  // Export or no clock: no limiting and nothing kept.
  for (const ctx of [{ clock: at(5.032), live: false }, { live: true }]) {
    const s: State = new Map([[high.id, { n: first, t: 5.016 }]]);
    assert.equal(hook(high, phase, W, H, loop, { ...ctx, state: s }).uRingCount, target.count);
    assert.equal(s.size, 0);
  }
  // A broken clock resets and keeps nothing.
  const s: State = new Map([[high.id, { n: first, t: 5 }]]);
  assert.equal(hook(high, phase, W, H, loop, { clock: at(NaN), live: true, state: s }).uRingCount, target.count);
  assert.equal(s.size, 0);
});

// Feedback and slit draw the layer at many phases a frame through plainSource, so they cannot share the clock's one instant:
// they get its real loop for the cap, and Endless draws as Loop there so a slice never jumps.
test('the feedback/slit path governs with the clock\'s real loop, and Endless draws as Loop there', () => {
  const calls: Parameters<InstrumentRenderer['draw']>[] = []; // typed by draw's own signature, so a reorder there breaks tsc here
  const fake = Object.assign(Object.create(StudioRenderer.prototype), {
    width: W, height: H, tiling: false, surface: { uniforms: {} }, source: { texture: null }, previewPlaying: true, frameLoop: .47,
    instruments: { draw: (...args: Parameters<InstrumentRenderer['draw']>) => calls.push(args) },
  });
  const plain = (layer: Layer, phase: number) => {
    calls.length = 0;
    (StudioRenderer.prototype as unknown as { plainSource(l: Layer, p: number, d: number): void }).plainSource.call(fake, layer, phase, 20);
    const [l, ph, w, h, , , , , clip = 0, clock, live, path] = calls[0];
    return hook(l, ph, w, h, clip, { clock, live, plain: path, state: new Map() });
  };
  const l = rings(), e = rings({ ringPlayback: 1 }), phase = 2.1;
  assert.equal(plain(l, phase).uRingCount, frame(l, phase, .47).count);
  assert.notEqual(frame(l, phase, .47).count, frame(l, phase, 20).count);
  const u = plain(e, phase), loop = frame(e, phase, .47);
  assert.equal(u.uRingCount, loop.count); assert.equal(u.uRingDrift, loop.drift); assert.equal(u.uRingWeight, loop.weight);
  assert.notEqual(frame(e, phase, .47, true).weight, loop.weight);
  // Export has no clock: the clip.
  fake.frameLoop = undefined;
  assert.equal(plain(l, phase).uRingCount, frame(l, phase, 20).count);
});

test('a source\'s real loop: the first tempo heard, its rings layers\' playback, and no sync without tempoSync', () => {
  const project = (layers: Layer[]) => ({ ...createProject(), layers }), base = loopSeconds(project([rings()]));
  const loopOnly = project([rings()]), endless = project([rings({ ringPlayback: 1 })]), mixed = project([rings(), { ...rings({ ringPlayback: 1 }), id: 'rings-2' }]);
  assert.equal(sourceLoopSeconds(loopOnly, 4, 1, 1, [undefined, 128, 90]), 60 / 128); // carried tempo stands in for a missing live bpm
  assert.equal(sourceLoopSeconds(loopOnly, 4, 1, 1, [100, 128, 90]), 60 / 100);
  assert.equal(sourceLoopSeconds(loopOnly, 4, 1, 1, [undefined, undefined, 90]), 60 / 90);
  assert.equal(sourceLoopSeconds(loopOnly, 4, 1, 1, [undefined, undefined, undefined]), base / 4);
  assert.equal(sourceLoopSeconds(loopOnly, 4, undefined, 1, [128]), base / 4);
  assert.equal(sourceLoopSeconds(loopOnly, 4, 0, 1, [128]), base / 4);
  assert.equal(sourceLoopSeconds(endless, 4, 16, 1, [128]), base / 4);
  assert.equal(sourceLoopSeconds(mixed, 4, 16, 1, [128]), Math.min(base / 4, 16 * 60 / 128));
  assert.equal(sourceLoopSeconds(mixed, 4, 1, 1, [128]), 60 / 128);
});
