import test from 'node:test';
import assert from 'node:assert/strict';
import { draggedValue } from '../src/ui/slider-grab';

test('a slider drag starts from the value, follows the pointer one to one, and stops at the ends', () => {
  assert.equal(draggedValue(.7, 0, 112, 0, 1, false), .7);
  assert.ok(Math.abs(draggedValue(.2, 30, 112, 0, 1, false) - .5) < 1e-9);
  assert.ok(Math.abs(draggedValue(.2, 30, 112, 0, 1, true) - .23) < 1e-9);
  assert.equal(draggedValue(.7, 500, 112, 0, 1, false), 1);
  assert.equal(draggedValue(0, -500, 112, -180, 180, false), -180);
});
