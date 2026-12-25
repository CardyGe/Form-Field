import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseSignals, readPose } from '../src/live/Bodies';
import { defaultLiveSettings, usesPeople, validateLiveSettings } from '../src/live/settings';
import { effectInputs } from '../src/live/effects';
import { linkFor } from '../src/ui/ReactControls';

const W = 64, H = 36;
/** Boxes of [left, bottom, right, top] in cells, moving by `motion`. */
function picture(boxes: number[][], motion = 0): Uint8Array {
  const p = new Uint8Array(W * H * 4);
  for (const [l, b, r, t] of boxes) for (let y = b; y < t; y++) for (let x = l; x < r; x++) { p[(y * W + x) * 4] = 255; p[(y * W + x) * 4 + 1] = motion; }
  return p;
}
const standing = [28, 0, 36, 26], reaching = [[28, 0, 36, 26], [28, 26, 30, 33]], wide = [[28, 0, 36, 26], [18, 18, 46, 21]];

test('the biggest person leads, and nobody is nobody', () => {
  assert.equal(readPose(picture([])), null);
  assert.equal(readPose(picture([[3, 3, 5, 6]])), null, 'a speck is not a person');
  const pose = readPose(picture([standing, [2, 0, 6, 12]]))!;
  assert.equal(pose.x, .5); assert.equal(pose.area, 8 * 26 / (W * H));
});
test('reaching up, arms out, moving, stepping aside and coming close each move their own signal', () => {
  const run = (then: number[][], motion = 0) => { const p = new PoseSignals(); for (let i = 0; i < 90; i++) p.step(readPose(picture([standing])), 1 / 30); p.step(readPose(picture(then, motion)), 1 / 30); return p.signals; };
  const rest = run([standing]);
  assert.deepEqual([rest['body.move'], rest['body.up'], rest['body.wide'], rest['body.side']], [0, 0, 0, .5]);
  assert.ok(run(reaching)['body.up'] > .7 && run(reaching)['body.wide'] === 0);
  assert.ok(run(wide)['body.wide'] > .9 && run(wide)['body.up'] === 0);
  assert.ok(run([standing], 150)['body.move'] > .9);
  assert.ok(run([[8, 0, 16, 26]])['body.side'] < .25);
  assert.ok(run([[16, 0, 48, 36]])['body.near'] > rest['body.near'] + .3);
});
test('coming closer, or somebody bigger leading, is not reaching up', () => {
  const p = new PoseSignals(), small = [[30, 4, 34, 17]];
  for (let i = 0; i < 90; i++) p.step(readPose(picture(small)), 1 / 30);
  for (let k = 1; k <= 2.7; k += .05) { p.step(readPose(picture([[Math.round(32 - 2 * k), 0, Math.round(32 + 2 * k), Math.round(13 * k)]])), 1 / 30); assert.ok(p.signals['body.up'] < .2 && p.signals['body.wide'] < .2, `${k}: ${JSON.stringify(p.signals)}`); }
  p.step(readPose(picture([small[0], [46, 0, 56, 33]])), 1 / 30);
  assert.ok(p.signals['body.up'] < .2 && p.signals['body.wide'] < .2 && p.signals['body.side'] > .7);
});
test('a pose held for long becomes the new rest, and everything rests when they leave', () => {
  const p = new PoseSignals();
  for (let i = 0; i < 90; i++) p.step(readPose(picture([i < 5 ? [30, 0, 33, 12] : standing])), 1 / 30);
  assert.ok(p.signals['body.up'] < .1 && p.signals['body.wide'] < .1, 'someone coming in is not reaching up');
  p.step(readPose(picture(reaching)), 1 / 30); assert.ok(p.signals['body.up'] > .7);
  for (let i = 0; i < 90 * 30; i++) p.step(readPose(picture(reaching)), 1 / 30);
  assert.ok(p.signals['body.up'] < .05);
  p.step(null, 1 / 30);
  const { 'body.side': side, ...rest } = p.signals;
  assert.ok(side > .4); assert.deepEqual(rest, { 'body.move': 0, 'body.up': 0, 'body.wide': 0, 'body.near': 0 });
});
test('a link to the people looks for people, never opens a sound input, and is kept', () => {
  const plain = { ...defaultLiveSettings(), look: 'signal' as const }; plain.signal = { ...plain.signal, removeBackground: false };
  assert.equal(usesPeople(plain), false);
  const s = validateLiveSettings({ ...plain, links: [linkFor('a', 'body.up', 'live.signal.response', '')] });
  assert.equal(s.links[0].input, 'body.up'); assert.equal(usesPeople(s), true);
  assert.equal(usesPeople({ ...s, links: [{ ...s.links[0], on: false }] }), false);
  assert.deepEqual(effectInputs({ params: {}, on: 'all', links: [linkFor('b', 'body.move', 'glowMix', ''), linkFor('c', 'audio.bass', 'crtAmount', '')] }), ['audio.bass']);
});
