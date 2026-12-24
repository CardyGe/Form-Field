import assert from 'node:assert/strict';
import test from 'node:test';
import { shatter } from '../src/core/fracture';

test('every way of breaking fills the wall exactly, with no overlap, and the same seed breaks it the same way', () => {
  const area = (points: [number, number][]) => Math.abs(points.reduce((sum, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]; return sum + x * b - a * y; }, 0)) / 2;
  for (const cut of [0, 1, 2, 3]) for (const count of [4, 14, 40]) {
    const shards = shatter(cut, count, 1, .56, .2, -.1, 7), total = shards.reduce((sum, s) => sum + area(s.points), 0);
    assert.ok(Math.abs(total / (2 * 1.12) - 1) < 1e-3, `cut ${cut}, ${count} pieces cover ${total}`);
    assert.ok(shards.length <= 1400 && shards.every(s => s.points.length >= 3 && s.points.flat().every(Number.isFinite)));
    assert.deepEqual(shatter(cut, count, 1, .56, .2, -.1, 7), shards);
  }
  assert.notDeepEqual(shatter(0, 14, 1, .56, 0, 0, 1), shatter(0, 14, 1, .56, 0, 0, 2));
});
