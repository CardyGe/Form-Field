/** The sound input opens only for a listener: starting the engine (a tap, a typed tempo) never opens the microphone. */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ReactivityEngine } from '../src/react/engine';

const withFakes = (e: ReactivityEngine) => {
  const opened: string[] = [];
  e.audio.start = async (device: string) => { opened.push(device); };
  e.prefs = { ...e.prefs, audioDevice: 'saved-mic', midi: false };
  return opened;
};

it('begin with a saved input and nothing listening leaves the input closed', async () => {
  const e = new ReactivityEngine(), opened = withFakes(e);
  await e.begin(async () => 'granted');
  e.tap();
  assert.deepEqual(opened, []);
  assert.equal(e.listening, false);
});

it('the first listener opens the saved input, and listening says so', async () => {
  Object.assign(globalThis, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  const e = new ReactivityEngine(), opened = withFakes(e);
  await e.begin(async () => 'granted');
  const off = e.subscribe(() => {});
  await Promise.resolve();
  assert.deepEqual(opened, ['saved-mic']);
  assert.equal(e.listening, true);
  off();
  assert.equal(e.listening, false);
});
