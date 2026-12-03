// The app reopens an unplugged wall only while a show runs or holds it (m5): the session says so whenever that changes.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept: boolean[] = [];
const sent: { type: string }[] = [];
let outputChanged: (open: boolean) => void = () => {};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: (m: { type: string }) => { sent.push(m); }, onState: () => () => {},
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  saveAutosave: async () => {}, loadAutosave: async () => null,
  keepWall: async (on: boolean) => { kept.push(on); },
} } };
globals.requestAnimationFrame = () => 0; globals.cancelAnimationFrame = () => {};

const { endPerformShow, showLoaded, startPerformShow } = await import('../src/ui/useMap');
const { performService } = await import('../src/perform/service');

test('the wall is kept across an unplug during a show and while held after it, and not otherwise', async () => {
  showLoaded();
  await new Promise(resolve => setTimeout(resolve, 20));
  outputChanged(true); // opened for a show
  startPerformShow();
  assert.equal(performService().running, true);
  assert.deepEqual(kept, [false, true], 'nothing held when the session starts, then the show');
  endPerformShow();
  assert.deepEqual(kept, [false, true], 'held after End show: still kept');
  outputChanged(false); // closed: nothing holds it now
  assert.deepEqual(kept, [false, true, false]);
  sent.length = 0;
  outputChanged(true); // opened again (a replug) with no Map or Perform screen and no show: it is held, and told the show
  assert.ok(sent.some(m => m.type === 'solo'));
  assert.deepEqual(kept, [false, true, false, true]);
});
