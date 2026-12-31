// After the studio page reloads (a crash) with Camera's output still open, the page opens on Create with no Live screen.
// It still learns the output is open, with the Blackout and Output guard it has, and B reaches the output from there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HEALTHY } from '../src/ui/shell/status-store';

type Sent = { type: string; on?: unknown };
const sent: Sent[] = [];
let outputChanged: (open: boolean, held?: { blackout: boolean; flashGuard: boolean }) => void = () => {};
let asked = 0;
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { live: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  // As the app does: an open output is told before the settings come back.
  loadSettings: async () => { asked++; if (asked === 1) outputChanged(true, { blackout: true, flashGuard: true }); return asked === 1 ? null : { look: 'signal' }; },
} } };

const { followLiveOutput, keptToggle: keptToggleRef, liveKept, liveOutputControl, liveOutputStatus } = await import('../src/ui/live-output');

test('a reloaded page on Create follows the open Camera output, takes its Blackout and guard, and B toggles it', async () => {
  assert.equal(liveOutputControl.toggleBlackout?.(), false, 'no output known: B changes nothing');
  followLiveOutput(); followLiveOutput();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(asked, 1, 'asked once');
  assert.deepEqual(liveKept, { open: true, blackout: true, flashGuard: true });
  assert.deepEqual(liveOutputStatus(), { open: true, fps: 0, blackout: true, guard: true, ...HEALTHY }, 'the top bar shows the output dark');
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

test('the Camera output reloading itself with no Live screen gets back its Blackout, guard and settings', async () => {
  outputChanged(true, { blackout: true, flashGuard: true });
  sent.length = 0;
  outputChanged(true); // the output page crashed and reloaded: it starts unguarded on default settings
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(sent.slice(0, 2), [{ type: 'blackout', on: true }, { type: 'flashGuard', on: true }], 'guard and Blackout at once');
  const settings = sent.find(m => m.type === 'settings') as { settings?: { look?: string } } | undefined;
  assert.equal(settings?.settings?.look, 'signal', 'its saved settings follow');
  assert.deepEqual(liveKept, { open: true, blackout: true, flashGuard: true });
});

test('with the Live screen mounted, the output reloading itself leaves the top bar to the Live screen', async () => {
  const { setLiveOutput } = await import('../src/ui/live-output');
  const own = () => true;
  liveOutputControl.toggleBlackout = own; // the Live screen lends its switch while mounted
  try {
    setLiveOutput({ open: true, fps: 30, blackout: true, guard: true, ...HEALTHY }); // as useLive writes it: the room is dark
    sent.length = 0;
    outputChanged(true); // the output page reloaded: useLive resends Blackout itself
    assert.deepEqual(liveOutputStatus(), { open: true, fps: 30, blackout: true, guard: true, ...HEALTHY }, 'still shown dark');
    assert.deepEqual(sent, [], 'nothing sent from here: the Live screen resends');
    outputChanged(false);
    assert.equal(liveKept.open, false, 'open is still followed');
  } finally { liveOutputControl.toggleBlackout = keptToggleRef; }
});
