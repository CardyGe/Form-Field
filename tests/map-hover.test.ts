import test from 'node:test';
import assert from 'node:assert/strict';
import { hoverCursor } from '../src/map/hover';
import { pointOnSide } from '../src/map/outline';
import type { CurvePoint } from '../src/map/show';

const base = { tool: 'select', alt: false, cornersMode: false };
const ring: CurvePoint[] = [{ x: .2, y: .2 }, { x: .6, y: .2 }, { x: .6, y: .6 }, { x: .2, y: .6 }];

test('cursors: nw and se resize on the nwse diagonal, ne and sw on nesw', () => {
  assert.equal(hoverCursor({ kind: 'box', handle: 'nw' }, base), 'nwse-resize');
  assert.equal(hoverCursor({ kind: 'box', handle: 'se' }, base), 'nwse-resize');
  assert.equal(hoverCursor({ kind: 'box', handle: 'ne' }, base), 'nesw-resize');
  assert.equal(hoverCursor({ kind: 'box', handle: 'sw' }, base), 'nesw-resize');
  assert.equal(hoverCursor({ kind: 'box', handle: 'turn' }, base), 'grab');
});

test('cursors: point, handle and pin are pointer; shape and side are move; Alt over a shape or side is copy; empty and null are default', () => {
  assert.equal(hoverCursor({ kind: 'point', shapeId: 'a', ring: -1, index: 0 }, base), 'pointer');
  assert.equal(hoverCursor({ kind: 'handle', shapeId: 'a', ring: -1, index: 0, which: 'in' }, base), 'pointer');
  assert.equal(hoverCursor({ kind: 'pin', shapeId: 'a', index: 0 }, base), 'pointer');
  const side = { kind: 'side', shapeId: 'a', ring: -1, index: 0, t: .5 } as const;
  assert.equal(hoverCursor({ kind: 'shape', shapeId: 'a' }, base), 'move');
  assert.equal(hoverCursor(side, base), 'move');
  assert.equal(hoverCursor({ kind: 'shape', shapeId: 'a' }, { ...base, alt: true }), 'copy');
  assert.equal(hoverCursor(side, { ...base, alt: true }), 'copy');
  assert.equal(hoverCursor({ kind: 'empty' }, base), 'default');
  assert.equal(hoverCursor(null, base), 'default');
});

test('cursors: a drawing tool or Stage corners is crosshair whatever is under it', () => {
  assert.equal(hoverCursor({ kind: 'shape', shapeId: 'a' }, { ...base, tool: 'rectangle' }), 'crosshair');
  assert.equal(hoverCursor(null, { ...base, tool: 'rectangle' }), 'crosshair');
  assert.equal(hoverCursor({ kind: 'box', handle: 'nw' }, { ...base, cornersMode: true }), 'crosshair');
});

test('pointOnSide: halfway along a straight side is its middle; a curved side stays on the curve', () => {
  const mid = pointOnSide(ring, 0, .5);
  assert.ok(Math.abs(mid.x - .4) < 1e-9 && Math.abs(mid.y - .2) < 1e-9);
  const curved = pointOnSide([{ ...ring[0], out: { x: 0, y: .1 } }, ...ring.slice(1)], 0, .5);
  assert.ok(Math.abs(curved.y - .2) > 1e-3);
});
