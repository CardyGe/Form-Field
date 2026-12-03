// An autosave the app could not parse (and with no readable .previous) reaches the page as { damaged: true, kept }:
// Map starts empty and says so, and the page asks for no second copy, since the app already kept one.
import test from 'node:test';
import assert from 'node:assert/strict';

const asked: string[] = [];
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => { asked.push('save'); }, loadAutosave: async () => ({ damaged: true, kept: true }),
  keepDamaged: async () => { asked.push('keepDamaged'); return true; },
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, mapSessionForTest, showLoaded } = await import('../src/ui/useMap');

test('a damaged autosave the app already kept loads as an empty show and shows the could-not-be-read notice', async () => {
  assert.equal(showLoaded(), false);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(showLoaded(), true);
  assert.equal(currentShow().shapes.length, 0);
  assert.deepEqual(asked, [], 'the app kept the copy already: nothing more is asked, and nothing is saved');
  assert.equal(mapSessionForTest.loadNotice(), 'The saved show could not be read, so Map starts with an empty show. The old file is kept, its name starting map-autosave.formshow.damaged.');
});
