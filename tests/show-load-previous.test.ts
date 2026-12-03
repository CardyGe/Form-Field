// An autosave the app could not read, with a .previous that reads, arrives as { damaged: true, kept, previous }:
// Map opens the save before it, and says so, so the operator knows the last edits may be missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShow } from '../src/map/show';
import { savedShow } from '../src/perform/grid-edit';

const asked: string[] = [];
const previous = JSON.parse(JSON.stringify(savedShow({ ...createShow(), sceneFade: 2.5 })));
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => { asked.push('save'); }, loadAutosave: async () => ({ damaged: true, kept: true, previous }),
  keepDamaged: async () => { asked.push('keepDamaged'); return true; },
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, mapSessionForTest, showLoaded } = await import('../src/ui/useMap');

test('a damaged autosave with a readable .previous opens the .previous and says so', async () => {
  showLoaded();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(showLoaded(), true);
  assert.equal(currentShow().sceneFade, 2.5, 'the save before it is open');
  assert.deepEqual(asked, [], 'nothing more is asked, and nothing is saved');
  assert.equal(mapSessionForTest.loadNotice(), 'The last save could not be read; Map opened the one before it.');
});
