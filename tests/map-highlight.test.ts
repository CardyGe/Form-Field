import test from 'node:test';
import assert from 'node:assert/strict';
import { onHighlight, setHighlight } from '../src/ui/mapHighlight';

test('highlight notifies on change only, and stops after unsubscribe', () => {
  const heard: string[][] = [];
  const off = onHighlight(ids => heard.push(ids));
  setHighlight(['a']); setHighlight(['a']); setHighlight(['a', 'b']); setHighlight([]);
  assert.deepEqual(heard, [['a'], ['a', 'b'], []]);
  off(); setHighlight(['c']);
  assert.equal(heard.length, 3);
  setHighlight([]);
});
