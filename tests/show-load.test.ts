// A saved show that cannot be read at all still leaves the app with a show to edit (stage 4a: the show loads as the app starts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetComposition } from '../src/map/editor';
import { PRESETS } from '../src/core/project';

const unreadable = { get shapes(): unknown { throw new Error('unreadable'); } };
const asked: string[] = [];
let loadedWhenAsked: boolean | null = null;
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => { asked.push('save'); }, loadAutosave: async () => unreadable,
  keepDamaged: async () => { asked.push('keepDamaged'); loadedWhenAsked = showLoaded(); await new Promise(resolve => setTimeout(resolve, 5)); return true; },
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, editShow, mapSessionForTest, showLoaded } = await import('../src/ui/useMap');

test('a saved show that throws while it is read is kept as .damaged first, then loads as an empty show, says so, and can be edited', async () => {
  assert.equal(showLoaded(), false);
  for (let i = 0; i < 400 && !showLoaded(); i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(asked, ['keepDamaged'], 'the old file is kept before anything can be saved');
  assert.equal(loadedWhenAsked, false, 'the copy is asked for before the session is loaded');
  assert.equal(showLoaded(), true);
  assert.equal(currentShow().shapes.length, 0);
  assert.equal(mapSessionForTest.loadNotice(), 'The saved show could not be read, so Map starts with an empty show. The old file is kept, its name starting map-autosave.formshow.damaged.');
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: presetComposition(PRESETS[0].id, 1)! }), null);
});
