// After the studio page reloads (a crash) with Camera's output still open, the page opens on Create with no Live screen.
// It still learns the output is open, with the Blackout and Output guard it has, and B reaches the output from there.
import test from 'node:test';
import assert from 'node:assert/strict';

type Sent = { type: string; on?: unknown };
const sent: Sent[] = [];
let outputChanged: (open: boolean, held?: { blackout: boolean; flashGuard: boolean }) => void = () => {};
let asked = 0;
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { live: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  // As the app does: an open output is told before the settings come back.
  loadSettings: async () => { asked++; outputChanged(true, { blackout: true, flashGuard: true }); return null; },
} } };

const { followLiveOutput, liveKept, liveOutputControl, liveOutputStatus } = await import('../src/ui/live-output');

test('a reloaded page on Create follows the open Camera output, takes its Blackout and guard, and B toggles it', async () => {
  assert.equal(liveOutputControl.toggleBlackout?.(), false, 'no output known: B changes nothing');
  followLiveOutput(); followLiveOutput();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(asked, 1, 'asked once');
  assert.deepEqual(liveKept, { open: true, blackout: true, flashGuard: true });
  assert.deepEqual(liveOutputStatus(), { open: true, fps: 0, blackout: true }, 'the top bar shows the output dark');
  assert.deepEqual(sent, [], 'nothing is sent by the reload');

  assert.equal(liveOutputControl.toggleBlackout?.(), true);
  assert.deepEqual(sent, [{ type: 'blackout', on: false }], 'B lights it, from the state it really has');
  assert.equal(liveOutputStatus().blackout, false);
  assert.equal(liveOutputControl.toggleBlackout?.(true), true);
  assert.deepEqual(sent.at(-1), { type: 'blackout', on: true });

  outputChanged(false);
  assert.equal(liveOutputStatus().open, false);
  sent.length = 0;
  assert.equal(liveOutputControl.toggleBlackout?.(true), false, 'Create has no Camera output to arm');
  assert.deepEqual(sent, []);
});
