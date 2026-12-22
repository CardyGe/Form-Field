import test from 'node:test';
import assert from 'node:assert/strict';
import { FIT, panBy, zoomAbout, zoomToBox, ZOOM_MAX, type Fitted, type View } from '../src/map/viewport';
import { positionEdit, positionOf } from '../src/map/position';
import { applyEdit } from '../src/map/editor';
import { stageFromPointer } from '../src/map/geometry';
import { createShow, STAGE_SIZE, type CurvePoint, type ShowDocument } from '../src/map/show';

const W = STAGE_SIZE.width, H = STAGE_SIZE.height;
const f: Fitted = { left: 32, top: 40, width: 960, height: 540, areaWidth: 1024, areaHeight: 620 };
/** Where the stage is on the screen (the area at 0, 0), as the canvas's own rectangle reads. */
const rect = (v: View) => ({ left: f.left + v.x, top: f.top + v.y, width: f.width * v.scale, height: f.height * v.scale });
const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} against ${b}`);

test('zooming keeps the point under the pointer still, at every zoom', () => {
  let v = FIT;
  const at = { x: 700, y: 200 }, before = stageFromPointer(rect(v), at.x, at.y);
  for (const factor of [1.2, 1.5, 2, 2, .7, .5]) {
    v = zoomAbout(v, factor, at, f);
    const now = stageFromPointer(rect(v), at.x, at.y);
    near(now.x, before.x); near(now.y, before.y);
  }
  assert.equal(zoomAbout(v, 1000, at, f).scale, ZOOM_MAX);
});

test('the stage never gets lost: zoomed out it is centred, zoomed in some of it stays at the middle', () => {
  const small = zoomAbout(FIT, .5, { x: 100, y: 100 }, f);
  near(rect(small).left + rect(small).width / 2, f.left + f.width / 2);
  assert.deepEqual(panBy(FIT, 300, 300, f), FIT);
  const big = zoomAbout(FIT, 4, { x: 500, y: 300 }, f), far = rect(panBy(big, 1e6, -1e6, f));
  near(far.left, f.areaWidth / 2); near(far.top + far.height, f.areaHeight / 2);
  const moved = panBy(big, 10, -5, f);
  near(moved.x - big.x, 10); near(moved.y - big.y, -5);
});

test('zoom to the selection puts it in the middle with room for its handles', () => {
  const box = { x0: 1200, y0: 200, x1: 1400, y1: 300 }, r = rect(zoomToBox(box, f));
  near(r.left + (box.x0 + box.x1) / 2 / W * r.width, f.areaWidth / 2); near(r.top + (box.y0 + box.y1) / 2 / H * r.height, f.areaHeight / 2);
  near((box.x1 - box.x0) / W * r.width, f.areaWidth - 128);
});

const sq = (x0: number, y0: number, x1: number, y1: number): CurvePoint[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x: x / W, y: y / H }));
const ok = (show: ShowDocument, action: Parameters<typeof applyEdit>[1] | null): ShowDocument => { assert.ok(action); const r = applyEdit(show, action); assert.ok(r.ok, `refused: ${!r.ok && r.reason}`); return r.show; };
const base = () => ok(createShow(), { type: 'addShape', id: 'a', points: sq(400, 300, 700, 400), colour: '#ff0000' });
const read = (show: ShowDocument) => { const p = positionOf(show, ['a'])!; return [p.x, p.y, p.w, p.h, p.turn!].map(n => Math.round(n * 100) / 100 + 0); };

test('position fields: each sets its own number and leaves the others', () => {
  let show = base();
  assert.deepEqual(read(show), [400, 300, 300, 100, 0]);
  show = ok(show, positionEdit(show, ['a'], 'x', 500)); show = ok(show, positionEdit(show, ['a'], 'y', 320));
  show = ok(show, positionEdit(show, ['a'], 'w', 200)); show = ok(show, positionEdit(show, ['a'], 'h', 50));
  assert.deepEqual(read(show), [500, 320, 200, 50, 0]);
  assert.equal(positionEdit(show, ['a'], 'w', 200), null, 'the same number is no edit');
});

test('rotation is the shape’s own angle: turned in many small steps it neither drifts nor adds up wrong', () => {
  let show = base();
  for (let n = 1; n <= 90; n++) show = ok(show, positionEdit(show, ['a'], 'turn', n));
  assert.deepEqual(read(show), [500, 200, 100, 300, 90]);
  show = ok(show, positionEdit(show, ['a'], 'turn', 0));
  assert.deepEqual(read(show), [400, 300, 300, 100, 0]);
  // Flipped left to right it still lies level; a triangle has no angle, so the field turns it by the number given.
  assert.equal(Math.abs(read(ok(show, { type: 'transformShapes', shapeIds: ['a'], matrix: [-1, 0, 0, 1, 1100, 0] }))[4]), 0);
  const tri = ok(createShow(), { type: 'addShape', id: 'a', points: sq(400, 300, 700, 400).slice(0, 3), colour: '#ff0000' });
  assert.equal(positionOf(tri, ['a'])!.turn, null);
  assert.equal(positionEdit(tri, ['a'], 'turn', 30)?.type, 'transformShapes');
});
