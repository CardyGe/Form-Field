import test from 'node:test';
import assert from 'node:assert/strict';
import { stillLeaving, type Part } from '../src/ui/rack/glide';

const parts = (...keys: string[]): Part[] => keys.map(key => ({ key, draw: () => null })), names = (all: Part[]) => all.map(p => p.key).join();

test('what goes stays drawn in its order, once, and not after it is back', () => {
  assert.equal(names(stillLeaving(parts('a', 'b', 'c'), [], parts('a'))), 'b,c');
  // Folded while its extra columns were still leaving, then opened again halfway.
  assert.equal(names(stillLeaving(parts('a'), parts('b', 'c'), [])), 'a,b,c');
  assert.equal(names(stillLeaving([], parts('a', 'b', 'c'), parts('a', 'b'))), 'c');
  assert.equal(names(stillLeaving(parts('a'), parts('a'), [])), 'a');
});
