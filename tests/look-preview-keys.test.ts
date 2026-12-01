import test from 'node:test';
import assert from 'node:assert/strict';
import { previewKey, remember } from '../src/looks/preview-keys';
import type { LibraryEntry } from '../src/looks/looks';

const entry = (value: string, revision?: number): LibraryEntry => ({ value, name: 'n', group: 'g', chip: 'show', uses: 0, revision });

test('previewKey: presets by id, show looks by id and revision, others unchanged', () => {
  assert.equal(previewKey(entry('preset:ember')), 'preset:ember');
  assert.equal(previewKey(entry('look:a1', 3)), 'look:a1:3');
  assert.notEqual(previewKey(entry('look:a1', 3)), previewKey(entry('look:a1', 4)));
  assert.equal(previewKey(entry('video:v1')), 'video:v1');
  assert.equal(previewKey(entry('live')), 'live');
});

test('remember: the 97th insert drops the first', () => {
  const cache = new Map<string, string>();
  for (let i = 0; i < 97; i++) remember(cache, `k${i}`, `u${i}`, 96);
  assert.equal(cache.size, 96);
  assert.equal(cache.has('k0'), false);
  assert.equal(cache.get('k1'), 'u1');
  assert.equal(cache.get('k96'), 'u96');
});

test('remember: re-adding a key replaces it without growing', () => {
  const cache = new Map<string, string>();
  remember(cache, 'a', '1', 2); remember(cache, 'b', '2', 2); remember(cache, 'a', '3', 2);
  assert.equal(cache.size, 2);
  assert.equal(cache.get('a'), '3');
});
