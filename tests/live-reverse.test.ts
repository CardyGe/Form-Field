import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findWall } from '../src/live/wall-find';
import { linear, SHADOW_SIZE, WallShadow } from '../src/live/WallShadow';
import { isWall, pictureToCamera, type WallCorners } from '../src/live/wall';
import { LOOK_LABELS, defaultLiveSettings, mirrored, personStillTimeout, usesEmptyRoom, usesPeople, validateLiveSettings } from '../src/live/settings';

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
test('in Reverse every look finds people, and nothing forgets a still person or trusts an empty room', () => {
  const d = defaultLiveSettings(), on = { ...d.reverse, on: true };
  for (const look of Object.keys(LOOK_LABELS) as (keyof typeof LOOK_LABELS)[]) {
    const s = { ...d, look, reverse: on, mirror: true, people: { ignoreStillSeconds: 30, useEmptyRoom: true } };
    assert.equal(usesPeople(s), true); assert.equal(personStillTimeout(s), null); assert.equal(usesEmptyRoom(s), false);
  }
});
test('Mirror works in Reverse too, until the camera is lined up with the wall', () => {
  const d = defaultLiveSettings(), at = (mirror: boolean, on: boolean, wall: typeof WALL | null) => mirrored({ ...d, mirror, reverse: { ...d.reverse, on, wall } });
  assert.equal(at(true, true, null), true); assert.equal(at(false, true, null), false);
  assert.equal(at(true, true, WALL), false);
  assert.equal(at(true, false, WALL), true); assert.equal(at(true, false, null), true);
});

test('whoever blocks the projection is found, whatever is on the wall, and the picture never is', () => {
  const [W, H] = SHADOW_SIZE, N = W * H, px = (fill: (x: number, y: number) => number[]) => { const out = new Uint8Array(N * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out.set(fill(x, y), (y * W + x) * 4); return out; };
  const light = (v: number) => (v / 255) ** 2.2, code = (v: number) => Math.round(255 * Math.min(1, v) ** (1 / 2.2));
  // A wall lit unevenly, in a dim room.
  const wall = (x: number) => .55 + .3 * x / W, room = .02, art = (t: number) => (x: number, y: number) => [0, 1, 2].map(k => Math.round(127 + 127 * Math.sin(x * .13 + y * .07 * (k + 1) + t * 3 + k)));
  const body = (cx: number) => (x: number, y: number) => ((x - cx) / 16) ** 2 + ((y - 45) / 40) ** 2 < 1;
  const camera = (shown: ((x: number, y: number) => number[]) | null, who: ((x: number, y: number) => boolean) | null, exposure = 1, master = 1) =>
    px((x, y) => [...[0, 1, 2].map(k => { const beam = shown ? light(shown(x, y)[k]) : 0; return code(exposure * (who?.(x, y) ? .04 : wall(x)) * (room + beam * master)); }), 255]);
  const levels = { dark: linear(camera(null, null)), white: linear(camera(() => [255, 255, 255], null)), delayMs: 100, master: 1 };
  let now = 0; const finder = new WallShadow(levels, () => now);
  const run = (frames: number, who: ((x: number, y: number) => boolean) | null, exposure = 1, master = 1) => {
    for (let i = 0; i < frames; i++) { now += 33; const t = now / 1000; finder.show(px((x, y) => [...art(t)(x, y), 255]), now, master); finder.see(camera(art(t - .1), who, exposure, master), i, now); }
    const mask = finder.latest()!; let hit = 0, on = 0, wrong = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const found = mask.data[(H - 1 - y) * W + x] > 127; if (who?.(x, y)) { on++; if (found) hit++; } else if (found && !(who && [-3, 3].some(o => who(x + o, y) || who(x, y + o)))) wrong++; }
    return { hit: on ? hit / on : 1, wrong: wrong / N };
  };
  assert.equal(run(20, null).wrong, 0, 'an empty wall has nobody in front of it');
  const found = run(10, body(90)); assert.ok(found.hit > .9, `found ${found.hit}`); assert.ok(found.wrong < .002, `${found.wrong} of the wall mistaken`);
  assert.ok(run(30, body(60), .8).hit > .9, 'the camera changed its exposure');
  assert.equal(run(40, null, .8).wrong, 0, 'they left');
  finder.show(px((x, y) => [...art(now / 1000)(x, y), 255]), now, .1);
  assert.equal(run(40, null, .8, .1).wrong, 0, 'Master pulled down');
  assert.ok(run(20, body(90), .8, .3).hit > .9, 'and somebody in the dimmer light');
});
