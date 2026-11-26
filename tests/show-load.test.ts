// A saved show that cannot be read at all still leaves the app with a show to edit (stage 4a: the show loads as the app starts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetComposition } from '../src/map/editor';
import { PRESETS } from '../src/core/project';

const unreadable = { get shapes(): unknown { throw new Error('unreadable'); } };
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => {}, loadAutosave: async () => unreadable,
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, editShow, mapSessionForTest, showLoaded } = await import('../src/ui/useMap');

test('a saved show that throws while it is read loads as an empty show, says so, and can be edited', async () => {
  assert.equal(showLoaded(), false);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(showLoaded(), true);
  assert.equal(currentShow().shapes.length, 0);
  assert.match(mapSessionForTest.loadNotice() ?? '', /could not be read/);
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: presetComposition(PRESETS[0].id, 1)! }), null);
});
