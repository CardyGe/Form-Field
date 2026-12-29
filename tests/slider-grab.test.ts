import test from 'node:test';
import assert from 'node:assert/strict';
import { REST, TRAVEL, draggedValue } from '../src/ui/slider-grab';

test('a slider drag starts from the value, takes the same movement on every slider, and stops at the ends', () => {
  assert.equal(TRAVEL, 240);
  assert.equal(draggedValue(.7, 0, TRAVEL, 0, 1, false), .7);
  assert.ok(Math.abs(draggedValue(.2, 72, TRAVEL, 0, 1, false) - .5) < 1e-9);
  assert.ok(Math.abs(draggedValue(.2, 72, TRAVEL, 0, 1, true) - .23) < 1e-9);
  assert.equal(draggedValue(.7, 500, TRAVEL, 0, 1, false), 1);
  assert.equal(draggedValue(0, -500, TRAVEL, -180, 180, false), -180);
});
test('it rests on its usual value on the way past, either way, and starts from it at once', () => {
  const at = (moved: number, from = .4) => draggedValue(from, moved, TRAVEL, 0, 1, false, .537), px = (.537 - .4) * TRAVEL;
  assert.ok(at(px - 1) < .537); for (const more of [0, 2, REST - .1]) assert.equal(at(px + more), .537);
  assert.ok(Math.abs(at(px + REST + 2.4) - .547) < 1e-9, 'and goes on from there without a jump');
  const down = (.8 - .537) * TRAVEL; assert.equal(at(-down - 1, .8), .537); assert.ok(at(-down - REST - 1, .8) < .537);
  assert.ok(at(1, .537) > .537); assert.ok(at(-1, .537) < .537);
  assert.ok(draggedValue(.4, 10, TRAVEL, 0, 1, true, .401) > .401, 'fine too');
});
