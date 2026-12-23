import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findWall } from '../src/live/wall-find';
import { isWall, pictureToCamera, type WallCorners } from '../src/live/wall';
import { defaultLiveSettings, mirrored, personStillTimeout, usesEmptyRoom, usesPeople, validateLiveSettings } from '../src/live/settings';

const W = 320, H = 180;
const apply = (h: readonly number[], x: number, y: number) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
const WALL: WallCorners = [[.14, .12], [.83, .2], [.8, .79], [.17, .9]];

/** The camera's view of a dark room and the same room with the picture white, with sensor noise and light spilling off the wall. */
function room(corners: WallCorners, { level = 120, cover = null as null | [number, number, number, number], seed = 7 } = {}) {
  let n = seed; const noise = () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return (n / 0x7fffffff - .5) * 6; };
  const dark = new Float32Array(W * H), lit = new Float32Array(W * H), covered = (x: number, y: number) => !!cover && x > cover[0] && x < cover[2] && y > cover[1] && y < cover[3];
  const inside = (x: number, y: number) => corners.every(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 4]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + .5) / W, v = (y + .5) / H, k = y * W + x;
    dark[k] = 24 + 18 * u + noise();
    lit[k] = 24 + 18 * u + noise() + (covered(u, v) ? 4 : inside(u, v) ? level : level * .12);
  }
  return [dark, lit] as const;
}
const worst = (found: WallCorners, want: WallCorners) => Math.max(...found.flatMap(([x, y], i) => [Math.abs(x - want[i][0]), Math.abs(y - want[i][1])]));

test('the wall is found where the picture lands, through noise, spill and somebody in the way of its bottom edge', () => {
  for (const options of [{}, { level: 40 }, { cover: [.42, .35, .56, 1] as [number, number, number, number] }]) {
    const found = findWall(...room(WALL, options), W, H);
    assert.ok('corners' in found, JSON.stringify(found));
    assert.ok(worst(found.corners, WALL) < .012, `off by ${worst(found.corners, WALL)}`);
  }
});
test('no picture, a picture the camera cuts off, and a view that did not change are refused', () => {
  const [dark, lit] = room(WALL);
  assert.deepEqual(findWall(dark, dark, W, H), { failed: 'dim' });
  assert.deepEqual(findWall(lit, dark, W, H), { failed: 'dim' });
  assert.deepEqual(findWall(...room([[-.2, .1], [.8, .1], [.8, .9], [-.2, .9]]), W, H), { failed: 'cut' });
});
test('the picture lines up with the camera corner for corner, with up kept up', () => {
  const h = pictureToCamera(WALL)!;
  // The picture's corners as the shaders have them: 0..1 from the bottom left.
  for (const [picture, i] of [[[0, 1], 0], [[1, 1], 1], [[1, 0], 2], [[0, 0], 3]] as [[number, number], number][]) {
    const [x, y] = apply(h, ...picture);
    assert.ok(Math.abs(x - WALL[i][0]) < 1e-9 && Math.abs(1 - y - WALL[i][1]) < 1e-9);
  }
  assert.equal(pictureToCamera(null), null);
  assert.equal(isWall([[0, 0], [1, 1], [1, 0], [0, 1]]), false);
  assert.equal(isWall([[0, 0], [1, 0], [1, NaN], [0, 1]]), false);
});
test('Reverse loads off from old settings, keeps a good wall and drops a bad one', () => {
  const { reverse: _none, ...old } = defaultLiveSettings();
  assert.deepEqual(validateLiveSettings(old).reverse, { on: false, gap: .015, wall: null });
  assert.deepEqual(validateLiveSettings({ reverse: { on: true, gap: 5, wall: WALL } }).reverse, { on: true, gap: .1, wall: WALL });
  assert.equal(validateLiveSettings({ reverse: { on: 'yes', wall: [[0, 0]] } }).reverse.on, false);
  assert.equal(validateLiveSettings({ reverse: { on: true, wall: [[0, 0], [0, 0], [0, 0], [0, 0]] } }).reverse.wall, null);
});
test('in Reverse every look finds people, and nothing mirrors, forgets a still person or trusts an empty room', () => {
  const d = defaultLiveSettings(), on = { ...d.reverse, on: true };
  for (const look of ['paint', 'smoke', 'relief', 'signal', 'morphogen', 'meridian', 'kaleidoscope', 'strata'] as const) {
    const s = { ...d, look, reverse: on, mirror: true, people: { ignoreStillSeconds: 30, useEmptyRoom: true } };
    assert.equal(usesPeople(s), true); assert.equal(mirrored(s), false); assert.equal(personStillTimeout(s), null); assert.equal(usesEmptyRoom(s), false);
  }
  assert.equal(mirrored({ ...d, mirror: true }), true);
});
