import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePhase, blendAlphas, drawsThisFrame, fadeAlpha, frameCost, FrameTally, governorStep, initialGovernor, GOVERNOR_SCALES, shouldFade, sourceSize } from '../src/map/playout';
import { applyPreset, createLayer, createProject } from '../src/core/project';

const TAU = Math.PI * 2;
const square = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

test('sourceSize: the shape\'s bounding box in projector pixels, times the scale, within 64 px and the stage', () => {
  // Sizes go up in steps of 16 px, so dragging a shape does not resize (and reset) its instrument on every move.
  assert.deepEqual(sourceSize(square(0.25, 0.25, 0.75, 0.75), 1), { width: 960, height: 544 });
  assert.deepEqual(sourceSize(square(0.25, 0.25, 0.75, 0.75), 0.5), { width: 480, height: 272 });
  assert.deepEqual(sourceSize(square(0.25, 0.25, 0.751, 0.75), 1), { width: 976, height: 544 });
  assert.deepEqual(sourceSize(square(0.25, 0.25, 0.7505, 0.7505), 1), sourceSize(square(0.25, 0.25, 0.7509, 0.7509), 1));
  assert.deepEqual(sourceSize(square(0, 0, 1, 1), 1), { width: 1920, height: 1080 });
  // Small shapes are drawn at no less than 64 px, so a thin sliver still has a picture.
  assert.deepEqual(sourceSize(square(0.5, 0.5, 0.501, 0.9), 1), { width: 64, height: 432 });
  // Whole pixels, rounded up.
  const odd = sourceSize(square(0, 0, 0.3333, 0.3333), 1);
  assert.ok(Number.isInteger(odd.width) && Number.isInteger(odd.height));
  assert.ok(odd.width >= 0.3333 * 1920 && odd.width % 16 === 0);
});

test('advancePhase: one loop of the composition per its duration, times the speed; long pauses are capped', () => {
  const project = createProject();
  project.layers = [applyPreset(createLayer('relief'), 'porcelain-shutters')];
  project.duration = 10;
  // Speed 4: a quarter of the 10 s loop takes 0.625 s, here as 25 frames of 25 ms.
  let quarter = 0;
  for (let i = 0; i < 25; i++) quarter = advancePhase(quarter, 0.025, project, 4);
  assert.ok(Math.abs(quarter - TAU / 4) < 0.02, `${quarter}`);
  assert.ok(Math.abs(advancePhase(0, 0.05, project, 1) - 0.05 / 10 * TAU) < 0.002);
  // A stalled frame (the window was hidden) moves the clock at most 0.1 s.
  assert.ok(Math.abs(advancePhase(0, 5, project, 1) - 0.1 / 10 * TAU) < 0.002);
  assert.equal(advancePhase(1, -3, project, 1), 1);
  // Loops wrap.
  assert.ok(advancePhase(TAU - 0.001, 0.1, project, 1) < 0.1);
});

test('governor: 30 late frames step down, 120 easy frames step back up, and in-between frames hold', () => {
  let g = initialGovernor();
  for (let i = 0; i < 29; i++) g = governorStep(g, 20);
  assert.equal(g.level, 0);
  g = governorStep(g, 12); // one frame inside budget resets the count: no step on a short spike
  for (let i = 0; i < 29; i++) g = governorStep(g, 20);
  assert.equal(g.level, 0);
  g = governorStep(g, 20);
  assert.equal(g.level, 1);
  for (let i = 0; i < 90; i++) g = governorStep(g, 20);
  assert.equal(g.level, 3);
  g = governorStep(g, 20);
  assert.equal(g.level, 3, 'never below the last level');
  for (let i = 0; i < 119; i++) g = governorStep(g, 5);
  assert.equal(g.level, 3);
  g = governorStep(g, 5);
  assert.equal(g.level, 2);
  assert.deepEqual(GOVERNOR_SCALES, [1, 0.75, 0.5, 0.5]);
});

test('drawsThisFrame: at the last level instruments draw every other frame', () => {
  assert.ok([0, 1, 2, 3, 4].every(n => drawsThisFrame(0, n)));
  assert.deepEqual([0, 1, 2, 3].map(n => drawsThisFrame(3, n)), [true, false, true, false]);
});

test('dip goes through black', () => {
  assert.deepEqual(blendAlphas('dip', .25), { from: .5, to: 0 });
  assert.deepEqual(blendAlphas('dip', .75), { from: 0, to: .5 });
  assert.deepEqual(blendAlphas('dip', .5), { from: 0, to: 0 });
  assert.deepEqual(blendAlphas('dip', 0), { from: 1, to: 0 });
  assert.deepEqual(blendAlphas('dip', 1), { from: 0, to: 1 });
});

test('blendAlphas: a cut is done at once, fades and dissolves cross, and t stays in range', () => {
  assert.deepEqual(blendAlphas('cut', 0), { from: 0, to: 1 });
  assert.deepEqual(blendAlphas('fade', .25), { from: .75, to: .25 });
  assert.deepEqual(blendAlphas('dissolve', .5), { from: .5, to: .5 });
  assert.deepEqual(blendAlphas('fade', -1), { from: 1, to: 0 });
  assert.deepEqual(blendAlphas('fade', 2), { from: 0, to: 1 });
  assert.deepEqual(blendAlphas('fade', Number.NaN), { from: 1, to: 0 });
});

test('fadeAlpha and shouldFade', () => {
  assert.equal(fadeAlpha(1000, 1000), 0);
  assert.equal(fadeAlpha(1000, 1200), 0.5);
  assert.equal(fadeAlpha(1000, 1400), 1);
  assert.equal(fadeAlpha(1000, 9000), 1);
  assert.equal(fadeAlpha(1000, 500), 0);
  // A new source, or a different instrument in the same source, fades; a Vary or palette change does not.
  assert.equal(shouldFade(undefined, { sourceId: 'a', kinds: 'relief' }), false);
  assert.equal(shouldFade({ sourceId: 'a', kinds: 'relief' }, { sourceId: 'b', kinds: 'relief' }), true);
  assert.equal(shouldFade({ sourceId: 'a', kinds: 'relief' }, { sourceId: 'a', kinds: 'resonance' }), true);
  assert.equal(shouldFade({ sourceId: 'a', kinds: 'relief' }, { sourceId: 'a', kinds: 'relief' }), false);
  assert.equal(shouldFade({ sourceId: null, kinds: '' }, { sourceId: 'a', kinds: 'relief' }), true);
});

test('frameCost: the work of a frame, or how late it came when the screen missed its refresh', () => {
  assert.equal(frameCost(5, 16.7), 5);   // 60 Hz on time: the work counts
  assert.equal(frameCost(5, 8.3), 5);    // 120 Hz on time
  assert.equal(frameCost(5, 33), 33);    // the GPU is behind: the CPU work looks small, but frames come at 30 fps
  assert.equal(frameCost(20, 16.7), 20);
  assert.equal(frameCost(5, 900), 5);    // a stall (hidden window) is not a slow frame
});

test('on a Meridian show, Map does not halve the frame rate until Meridian has given up everything it can', async () => {
  const { meridianFirst } = await import('../src/map/playout');
  let g = initialGovernor();
  for (let i = 0; i < 400; i++) g = meridianFirst(governorStep(g, 40), 'reducing');
  assert.equal(g.level, 2, 'held at level 2 while Meridian is still reducing');
  for (let i = 0; i < 400; i++) g = meridianFirst(governorStep(g, 40), 'exhausted');
  assert.equal(g.level, 3, 'once Meridian is at its floor, Map may draw every other frame');
  let plain = initialGovernor();
  for (let i = 0; i < 400; i++) plain = meridianFirst(governorStep(plain, 40), 'none');
  assert.equal(plain.level, 3, 'shows without Meridian are as before');
  assert.equal(meridianFirst(g, 'none'), g, 'no copy when nothing changes');
});

test('Meridian quality counts only the renderers on the stage, never looks kept ready for a launch', async () => {
  const { RANK, meridianReduction, meridianQuality } = await import('../src/map/playout');
  // Level 0 is full detail and 3 is Meridian's floor, with nothing left to give up.
  const source = (rank: number, level: number, keptWarm = false) => ({ rank, keptWarm, quality: () => ({ reduced: level > 0, level }) });
  // An armed look waiting for its launch and one kept warm are never paced, so they sit at full detail and say nothing.
  const idle = [source(RANK.armed, 0), source(-1, 0, true), source(RANK.playing, 0, true)];
  assert.equal(meridianReduction([source(RANK.playing, 3), ...idle]), 'exhausted', 'only the playing source counts');
  assert.deepEqual(meridianQuality([source(RANK.playing, 3), ...idle]), { reduced: true, level: 3 });
  assert.equal(meridianReduction(idle), 'none', 'nothing on the stage plays Meridian');
  assert.equal(meridianQuality(idle), null);
  // On the stage, playing or fading out, a source with detail left still holds Map's governor back.
  assert.equal(meridianReduction([source(RANK.playing, 2)]), 'reducing');
  assert.equal(meridianReduction([source(RANK.playing, 3), source(RANK.dissolving, 1)]), 'reducing');
  assert.equal(meridianReduction([source(RANK.leaving, 0)]), 'reducing');
  assert.deepEqual(meridianQuality([source(RANK.playing, 0), source(RANK.leaving, 2)]), { reduced: true, level: 2 });
});

/** Plays `seconds` of frames `ms` apart into a tally. */
function play(tally: FrameTally, start: number, seconds: number, ms: number, drew: (i: number) => boolean = () => true, light = 1): number {
  let now = start;
  for (let i = 0; now < start + seconds * 1000; i++) { now += ms; tally.push(now, drew(i), light); }
  return now;
}

test('the wall reports the pictures it really showed and the refreshes it missed, against its own display', () => {
  const tally = new FrameTally();
  tally.push(0, true, 1);
  let now = play(tally, 0, 2.1, 1000 / 60);
  assert.equal(Math.round(tally.fps), 60); assert.equal(tally.dropped, 0);
  // Every other frame drawn (the governor's last level): the display keeps its rate, the picture does not.
  now = play(tally, now, 2.1, 1000 / 60, i => drawsThisFrame(3, i));
  assert.equal(Math.round(tally.fps), 30); assert.equal(tally.dropped, 0);
  // The same 30 frames a second because the wall is late: half the refreshes are missed.
  play(tally, now, 2.1, 1000 / 30);
  assert.equal(Math.round(tally.fps), 30); assert.ok(tally.dropped >= 28, `${tally.dropped} dropped`);
  // A 30 Hz projector shows 30 and misses none.
  const slow = new FrameTally();
  slow.push(0, true, 1); play(slow, 0, 2.1, 1000 / 30);
  assert.equal(Math.round(slow.fps), 30); assert.equal(slow.dropped, 0);
});

test('a limiter that dimmed the picture for part of a second is reported for that second, and not the end of its release', () => {
  const tally = new FrameTally();
  tally.push(0, true, 1);
  let now = play(tally, 0, .3, 1000 / 60, undefined, .09);
  now = play(tally, now, .75, 1000 / 60);
  assert.equal(tally.dimmed, true);
  play(tally, now, 1.1, 1000 / 60, undefined, .97);
  assert.equal(tally.dimmed, false);
});

test('repeated GPU stalls between cheap callbacks reduce quality; isolated spikes recover', () => {
  let g = initialGovernor();
  for (let i = 0; i < 600; i++) g = governorStep(g, i % 5 === 0 ? 142 : 5);
  assert.equal(g.level, 3);
  g = initialGovernor();
  for (let i = 0; i < 600; i++) g = governorStep(g, i % 60 === 0 ? 142 : 5);
  assert.equal(g.level, 0);
  assert.equal(governorStep(g, NaN), g);
});
