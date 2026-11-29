import assert from 'node:assert/strict';
import test from 'node:test';
import type { ControlEvent } from '../src/perform/controls';
import { PerformMidimix } from '../src/perform/midimix';
import { MidiInput } from '../src/react/midi';

// A Send All capture from the hardware, in wire order.
const dump = [
  [0x10, 0x47], [0x11, 0x4f], [0x12, 0x29], [0x13, 0x5f],
  [0x14, 0x2a], [0x15, 0x36], [0x16, 0x44], [0x17, 0x00],
  [0x18, 0x2d], [0x19, 0x00], [0x1a, 0x00], [0x1b, 0x00],
  [0x1c, 0x09], [0x1d, 0x39], [0x1e, 0x2e], [0x1f, 0x54],
  [0x2e, 0x01], [0x2f, 0x00], [0x30, 0x00], [0x31, 0x73],
  [0x32, 0x00], [0x33, 0x00], [0x34, 0x00], [0x35, 0x70],
  [0x36, 0x00], [0x37, 0x27], [0x38, 0x00], [0x39, 0x21],
  [0x3a, 0x00], [0x3b, 0x00], [0x3c, 0x00], [0x3d, 0x3d], [0x3e, 0x1c],
];

function makeInput(name: string) {
  return {
    name,
    state: 'connected',
    onmidimessage: null as ((event: { data: Uint8Array }) => void) | null,
    play(...bytes: number[]) { this.onmidimessage?.({ data: Uint8Array.from(bytes) }); },
  };
}

test('the MIDImix uses its own ports, recognises Send All, and releases them after Perform', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const input = makeInput('MIDI Mix'), other = makeInput('Other Controller');
  const led: number[][] = [];
  const output = { name: 'MIDI Mix', state: 'connected', send: (bytes: number[]) => led.push(bytes) };
  const access = {
    inputs: new Map([['other', other], ['physical', input]]),
    outputs: new Map([['physical-out', output]]),
    onstatechange: null as (() => void) | null,
  };
  t.mock.getter(globalThis, 'navigator', () => ({
    requestMIDIAccess: async (options: MIDIOptions) => {
      assert.deepEqual(options, { sysex: false });
      return access;
    },
  }));
  const clock = { midiTick() {}, midiStart() {}, midiContinue() {}, midiStop() {} };
  const midi = new MidiInput(clock);
  const changes: boolean[] = [];
  const messages: (readonly ControlEvent[])[] = [];
  const controller = new PerformMidimix(midi, connected => changes.push(connected), events => messages.push(events));
  t.after(() => controller.close());
  await Promise.resolve();
  assert.deepEqual(changes, [true]);
  input.play(0xb0, 19, 127);
  assert.equal(messages.length, 0, 'idle Perform has no effect on a show');
  controller.setPlaying(true);
  other.play(0xb0, 19, 127);
  input.play(0xb1, 19, 127);
  input.play(0xb0, 45, 127);
  assert.equal(messages.length, 0);
  input.play(0xb0, 19, 127);
  assert.deepEqual(messages.pop(), [{ kind: 'fader', strip: 0, value: 1, hardware: true }]);
  assert.deepEqual(midi.values, {}, 'dedicated Perform access leaves generic MIDI signals off');
  t.mock.timers.tick(100);
  assert.equal(messages.length, 0, 'individual movement does not arm the show');

  for (const [cc, value] of dump.slice(0, -1)) input.play(0xb0, cc, value);
  t.mock.timers.tick(100);
  assert.ok(messages.every(batch => batch.length === 1), 'a partial dump does not arm the show');
  messages.length = 0;
  for (const [cc, value] of dump) input.play(0xb0, cc, value);
  t.mock.timers.tick(99);
  assert.equal(messages.length, 33);
  t.mock.timers.tick(1);
  const snapshot = messages.pop()!;
  assert.deepEqual(snapshot, [
    { kind: 'sendAllStart' },
    ...messages.map(batch => batch[0]),
    { kind: 'sendAllEnd' },
  ]);
  assert.deepEqual(snapshot[1], { kind: 'knob', strip: 0, knob: 0, value: 0x47 / 127, hardware: true });
  assert.deepEqual(snapshot[32], { kind: 'fader', strip: 7, value: 0x3d / 127, hardware: true });
  assert.deepEqual(snapshot[33], { kind: 'master', value: 0x1c / 127, hardware: true });

  messages.length = 0;
  input.play(0x90, 27, 127);
  input.play(0x90, 2, 127);
  input.play(0x90, 2, 127);
  input.play(0x80, 2, 127);
  input.play(0x80, 27, 127);
  input.play(0x90, 3, 127);
  input.play(0x90, 3, 0);
  input.play(0x90, 25, 127);
  input.play(0x90, 26, 127);
  assert.deepEqual(messages.flat(), [
    { kind: 'solo', down: true },
    { kind: 'amber', strip: 0, down: true },
    { kind: 'amber', strip: 0, down: false },
    { kind: 'solo', down: false },
    { kind: 'red', strip: 0, down: true },
    { kind: 'red', strip: 0, down: false },
    { kind: 'bankBack', down: true },
    { kind: 'bankNext', down: true },
  ]);

  controller.setLights([true], [true]);
  assert.equal(led.length, 16);
  assert.deepEqual(led.filter(bytes => bytes[2] > 0), [[0x90, 1, 127], [0x90, 3, 127]]);
  controller.setLights([true], [true]);
  assert.equal(led.length, 16, 'unchanged lights are not resent');
  controller.setLights([false], [true]);
  assert.deepEqual(led.at(-1), [0x90, 1, 0]);

  for (const [cc, value] of dump) input.play(0xb0, cc, value);
  access.inputs.delete('physical');
  access.outputs.delete('physical-out');
  access.onstatechange?.();
  assert.deepEqual(changes, [true, false]);
  assert.equal(input.onmidimessage, null);
  assert.equal(controller.connected, false);
  t.mock.timers.tick(100);
  assert.ok(messages.every(batch => batch.length === 1), 'a disconnected Send All is discarded');
  access.inputs.set('physical', input);
  access.outputs.set('physical-out', output);
  access.onstatechange?.();
  assert.deepEqual(changes, [true, false, true]);
  input.play(0x90, 26, 127);
  assert.deepEqual(messages.at(-1), [{ kind: 'bankNext', down: true }], 'reconnect clears held buttons');

  controller.setPlaying(false);
  assert.equal(led.at(-1)?.[2], 0, 'the lights are cleared when the show ends');
  await midi.start();
  input.play(0xb0, 19, 127);
  assert.equal(midi.values['midi.cc.1.19'], 1, 'generic input can be used alongside Perform');
  midi.stop();
  assert.equal(midi.status.state, 'on', 'generic input off does not close Perform’s ports');
});
