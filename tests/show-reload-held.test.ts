// After the studio page reloads (a crash) with the wall still open, the app tells it the Blackout and Output guard the wall
// has. The session takes them before anything is sent, so the wall is never lit or unguarded behind the operator's back.
// A wall that reloads later, with no Map or Perform screen and no show to resend it, is told the whole show again (R3).
import test from 'node:test';
import assert from 'node:assert/strict';

type Sent = { type: string; on?: unknown };
const sent: Sent[] = [];
const kept: boolean[] = [];
let outputChanged: (open: boolean, held?: { blackout: boolean; flashGuard: boolean }) => void = () => {};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  onState: () => () => {},
  saveAutosave: async () => {},
  keepWall: async (on: boolean) => { kept.push(on); },
  // As the app does: an open wall is told before the saved show comes back.
  loadAutosave: async () => { outputChanged(true, { blackout: true, flashGuard: true }); return null; },
} } };
globals.requestAnimationFrame = () => 0;

const { mapStatus, onFlashGuardShown, showLoaded, toggleMapBlackout, wallStaysOpen } = await import('../src/ui/useMap');
// A Map screen mounted before the app says what the wall has (installation mode opens Map at launch).
const guardShown: boolean[] = [];
onFlashGuardShown(on => { guardShown.push(on); });

test('a reloaded page takes the wall\'s Blackout and guard; a wall reload with nothing on screen gets the whole show, held state first', async () => {
  showLoaded(); // starts the session, as App does at mount
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(showLoaded(), true);
  assert.equal(mapStatus().blackout, true, 'the top bar shows the wall dark');
  assert.equal(mapStatus().guard, true, 'the top bar follows the restored wall guard');
  assert.equal(mapStatus().wallOpen, true);
  assert.equal(sent.some(m => m.type === 'blackout' && m.on === false), false, 'the wall is never lit by the reload');
  assert.equal(sent.some(m => m.type === 'flashGuard' && m.on === false), false, 'the guard is never dropped by the reload');
  assert.deepEqual(guardShown, [true], 'a mounted Map screen follows the guard the wall has');
  assert.equal(wallStaysOpen(), true, 'the wall is held: looking at Map or Perform and leaving does not close it');
  assert.deepEqual(kept, [false, true], 'the app first hears nothing is held (its old word is stale), then that the wall is');

  sent.length = 0;
  outputChanged(true); // the wall itself reloads: it starts blank, and only the studio can tell it the show
  assert.deepEqual(sent.slice(0, 2), [{ type: 'blackout', on: true }, { type: 'flashGuard', on: true }]);
  assert.ok(sent.some(m => m.type === 'solo'), 'the whole show follows');

  sent.length = 0;
  assert.equal(toggleMapBlackout(), true);
  assert.deepEqual(sent, [{ type: 'blackout', on: false }], 'B lights the wall from the state it really has');
});
