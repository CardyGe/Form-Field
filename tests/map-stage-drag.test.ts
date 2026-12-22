import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit } from '../src/map/editor';
import { dragEdit, dragReadout, type EditDrag } from '../src/map/stageDrag';
import { createShow, shapeExtras, STAGE_SIZE, type CurvePoint, type Shape } from '../src/map/show';

const W = STAGE_SIZE.width, H = STAGE_SIZE.height;
const sq = (x0: number, y0: number, x1: number, y1: number): CurvePoint[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const shape = (id: string, points: CurvePoint[], over: Partial<Shape> = {}): Shape => ({ id, name: id, colour: '#ffffff', visible: true, locked: false, sourceId: null, points, ...shapeExtras(), ...over });
const show = (...shapes: Shape[]) => ({ ...createShow(), shapes });
const at = (x: number, y: number) => ({ x: x / W, y: y / H });
const press = { down: { x: 0, y: 0 }, armed: true };
const free = { shift: false, alt: false, snap: null };
const move = (over: Partial<Extract<EditDrag, { kind: 'move' }>> = {}): EditDrag => ({ kind: 'move', pressed: 'a', shapeIds: ['a'], start: at(500, 300), copies: null, ...press, ...over });

test('a move follows the pointer one to one; Shift keeps to the direction moved further', () => {
  const s = show(shape('a', sq(.2, .2, .4, .4)));
  const r = dragEdit(s, move(), at(530, 310), free).action;
  assert.ok(r?.type === 'moveShapes' && Math.abs(r.dx * W - 30) < 1e-9 && Math.abs(r.dy * H - 10) < 1e-9);
  const across = dragEdit(s, move(), at(530, 310), { ...free, shift: true }).action;
  assert.ok(across?.type === 'moveShapes' && Math.abs(across.dx * W - 30) < 1e-9 && across.dy === 0);
  const down = dragEdit(s, move(), at(490, 340), { ...free, shift: true }).action;
  assert.ok(down?.type === 'moveShapes' && down.dx === 0 && Math.abs(down.dy * H - 40) < 1e-9);
});

test('an Alt-drag copies by the same distance; a grabbed point keeps its offset from the pointer', () => {
  const s = show(shape('a', sq(.2, .2, .4, .4)));
  const copy = dragEdit(s, move({ copies: { ids: ['x'], sourceIds: ['sx'] } }), at(530, 300), free).action;
  assert.ok(copy?.type === 'duplicateShapes' && Math.abs(copy.offset!.dx * W - 30) < 1e-9);
  const point = dragEdit(s, { kind: 'point', shapeId: 'a', ring: -1, index: 0, start: at(384, 216), alt: false, grab: at(3, -2), ...press }, at(400, 220), free).action;
  assert.ok(point?.type === 'movePoint' && Math.abs(point.to.x * W - 403) < 1e-9 && Math.abs(point.to.y * H - 218) < 1e-9);
});

test('a tiny drawn box makes nothing; Alt scales a box about its centre', () => {
  const s = show(shape('a', sq(.2, .2, .4, .4)));
  const draw: EditDrag = { kind: 'draw', tool: 'rectangle', start: at(100, 100), id: 'n', hole: null, colour: '#ff0000' };
  assert.equal(dragEdit(s, draw, at(103, 200), free).action, null);
  assert.equal(dragEdit(s, draw, at(200, 200), free).action?.type, 'addShape');
  const box = { x0: 400, y0: 200, x1: 600, y1: 400 };
  const r = dragEdit(s, { kind: 'box', handle: 'se', start: { x: 600, y: 400 }, box, shapeIds: ['a'], ...press }, at(650, 400), { ...free, alt: true }).action;
  assert.ok(r?.type === 'transformShapes');
  const [a, , , , e] = r.matrix;
  assert.ok(Math.abs(a * 500 + e - 500) < 1e-9, 'the centre stays'); assert.ok(Math.abs(a - 1.5) < 1e-9);
});

test('scaling by a box corner: the corner follows the pointer and snaps; Shift keeps the proportions and stops at the line', () => {
  const s = show(shape('a', sq(400 / W, 200 / H, 600 / W, 300 / H)), shape('b', sq(800 / W, 700 / H, 1000 / W, 900 / H)));
  // The handle sits 20 px outside the corner.
  const d: EditDrag = { kind: 'box', handle: 'se', start: { x: 620, y: 320 }, box: { x0: 400, y0: 200, x1: 600, y1: 300 }, shapeIds: ['a'], ...press };
  const corner = (r: ReturnType<typeof dragEdit>) => { assert.ok(r.action?.type === 'transformShapes'); const m = r.action.matrix; return [600 * m[0] + m[4], 300 * m[3] + m[5]].map(n => Math.round(n * 1e6) / 1e6); };
  assert.deepEqual(corner(dragEdit(s, d, at(720, 350), free)), [700, 330], 'one to one');
  const snap = { ...free, snap: 8 };
  const r = dragEdit(s, d, at(815, 400), snap);
  assert.deepEqual(corner(r), [800, 380], 'its edge meets b’s'); assert.equal(r.snapped.guides[0].axis, 'x');
  assert.deepEqual(corner(dragEdit(s, d, at(815, 330), { ...snap, shift: true })), [800, 400], 'still two to one');
  assert.deepEqual(corner(dragEdit(s, d, at(815, 400), { ...snap, unseen: ['b'] })), [795, 380], 'a shape Solo hides pulls nothing');
});

test('the numbers beside the pointer: where, how large, or how far turned', () => {
  const s = show(shape('a', sq(400 / W, 200 / H, 600 / W, 300 / H)));
  const read = (d: EditDrag, to: { x: number; y: number }) => { const { action } = dragEdit(s, d, to, free); assert.ok(action); const r = applyEdit(s, action); assert.ok(r.ok); return dragReadout(d, action, r.show); };
  assert.equal(read(move(), at(530, 310)), 'X 430  Y 210');
  assert.equal(read({ kind: 'point', shapeId: 'a', ring: -1, index: 0, start: at(400, 200), alt: false, grab: { x: 0, y: 0 }, ...press }, at(390, 190)), 'X 390  Y 190');
  const box = { x0: 400, y0: 200, x1: 600, y1: 300 };
  assert.equal(read({ kind: 'box', handle: 'se', start: { x: 600, y: 300 }, box, shapeIds: ['a'], ...press }, at(620, 330)), 'W 220  H 130');
  assert.equal(read({ kind: 'box', handle: 'turn', start: { x: 500, y: 150 }, box, shapeIds: ['a'], ...press }, at(600, 250)), '90°');
  assert.equal(read({ kind: 'draw', tool: 'rectangle', start: at(700, 700), id: 'n', hole: null, colour: '#ff0000' }, at(800, 750)), 'W 100  H 50');
});
