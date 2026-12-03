// An autosave the app could not read just now (a permission error) is not damage: Map starts empty, says so, and asks
// for no copy; the app refuses every save over the file.
import test from 'node:test';
import assert from 'node:assert/strict';

const asked: string[] = [];
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => { asked.push('save'); }, loadAutosave: async () => ({ readError: true }),
  keepDamaged: async () => { asked.push('keepDamaged'); return true; },
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, mapSessionForTest, showLoaded } = await import('../src/ui/useMap');

test('an autosave that could not be read just now starts Map empty, says so, and asks for no copy', async () => {
  showLoaded();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(showLoaded(), true);
  assert.equal(currentShow().shapes.length, 0);
  assert.deepEqual(asked, []);
  assert.equal(mapSessionForTest.loadNotice(), 'The saved show could not be read just now, so Map starts with an empty show and does not save over it. Use Save as to keep what you make, or quit and open the app again.');
});
