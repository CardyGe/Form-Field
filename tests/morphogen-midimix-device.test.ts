import assert from 'node:assert/strict';
import test from 'node:test';
import { MIDIMIX_MAP } from '../src/morphogen/midimix-map';
import { MidimixLights, midimixStatusText } from '../src/morphogen/midimix-lights';
import { MORPH_LOOKS } from '../src/morphogen/looks';
import { MidiInput } from '../src/react/midi';

const cc = (n: number) => `midi.cc.1.${n}`, note = (n: number) => `midi.note.1.${n}`;

// Captured from the real MIDImix on 29 November 2026: strips 1, 4, 5 and 8, the master, both button rows, Solo and Bank.
test('the shipped control map is the one read from the real MIDImix', () => {
  assert.equal(MIDIMIX_MAP.confirmed, true);
  assert.deepEqual(MIDIMIX_MAP.knobs[0], [16, 20, 24, 28, 46, 50, 54, 58].map(cc));
  assert.deepEqual([MIDIMIX_MAP.knobs[1][0], MIDIMIX_MAP.knobs[2][0]], [cc(17), cc(18)]);
  assert.deepEqual([MIDIMIX_MAP.knobs[0][3], MIDIMIX_MAP.knobs[1][3], MIDIMIX_MAP.knobs[2][3]], [cc(28), cc(29), cc(30)]);
  assert.deepEqual([MIDIMIX_MAP.knobs[0][4], MIDIMIX_MAP.knobs[1][4], MIDIMIX_MAP.knobs[2][4]], [cc(46), cc(47), cc(48)]);
  assert.deepEqual([MIDIMIX_MAP.knobs[1][7], MIDIMIX_MAP.knobs[2][7]], [cc(59), cc(60)]);
  assert.deepEqual([MIDIMIX_MAP.faders[0], MIDIMIX_MAP.faders[3], MIDIMIX_MAP.faders[4], MIDIMIX_MAP.faders[7]], [cc(19), cc(31), cc(49), cc(61)]);
  assert.equal(MIDIMIX_MAP.master, cc(62));
  assert.deepEqual([MIDIMIX_MAP.amber[0], MIDIMIX_MAP.amber[7]], [note(1), note(22)]);
  assert.deepEqual([MIDIMIX_MAP.red[0], MIDIMIX_MAP.red[7]], [note(3), note(24)]);
  assert.equal(MIDIMIX_MAP.solo, note(27));
  assert.equal(MIDIMIX_MAP.modeSwitch, note(26), 'Bank Right');
  const all = [...MIDIMIX_MAP.knobs.flat(), ...MIDIMIX_MAP.faders, MIDIMIX_MAP.master, ...MIDIMIX_MAP.amber, ...MIDIMIX_MAP.red, MIDIMIX_MAP.solo, MIDIMIX_MAP.modeSwitch];
  assert.equal(new Set(all).size, all.length);
});

function fakePorts() {
  const sent: number[][] = [];
  const input = { name: 'MIDI Mix', state: 'connected', onmidimessage: null as ((e: { data: Uint8Array }) => void) | null,
    play(...bytes: number[]) { this.onmidimessage?.({ data: Uint8Array.from(bytes) }); } };
  const output = { name: 'MIDI Mix', state: 'connected', send: (bytes: number[]) => { sent.push(bytes); } };
  const access = { inputs: new Map([['in', input]]), outputs: new Map([['out', output]]), onstatechange: null as (() => void) | null };
  return { input, output, access, sent };
}
const clock = { midiTick() {}, midiStart() {}, midiContinue() {}, midiStop() {} };

test('while Morphogen is played, MIDImix messages reach the signals even with the MIDI preference off', async t => {
  const { input, access } = fakePorts();
  t.mock.getter(globalThis, 'navigator', () => ({ requestMIDIAccess: async () => access }));
  const midi = new MidiInput(clock);
  const release = midi.feed();
  await Promise.resolve(); await Promise.resolve();
  input.play(0x90, 26, 127);
  input.play(0xb0, 16, 127);
  assert.equal(midi.values[note(26)], 1);
  assert.equal(midi.values[cc(16)], 1);
  release();
  input.play(0xb0, 16, 0);
  assert.equal(midi.values[cc(16)], 1, 'nothing more is heard once released');
});

test('only the MIDImix is fed: another controller is still ignored while the MIDI preference is off', async t => {
  const { input, access } = fakePorts();
  const other = { ...input, name: 'DJ Mixer', onmidimessage: null as ((e: { data: Uint8Array }) => void) | null };
  other.play = function (...bytes: number[]) { this.onmidimessage?.({ data: Uint8Array.from(bytes) }); };
  access.inputs.set('other', other);
  t.mock.getter(globalThis, 'navigator', () => ({ requestMIDIAccess: async () => access }));
  const midi = new MidiInput(clock);
  const release = midi.feed();
  await Promise.resolve(); await Promise.resolve();
  other.play(0xb0, 16, 127);
  assert.equal(midi.values[cc(16)], undefined);
  input.play(0xb0, 16, 64);
  assert.ok(midi.values[cc(16)] > 0);
  release();
});

test('the lights follow the playing look and Hold, send each change once, and go dark when Morphogen leaves', () => {
  const { output, sent } = fakePorts();
  const lights = new MidimixLights({ outputs: [output as unknown as MIDIOutput] });
  lights.show({ active: true, look: 2, held: true });
  assert.deepEqual(sent.filter(m => m[2] === 127), [[0x90, 7, 127], [0x90, 3, 127]], 'Mute 3 for the look, Rec Arm 1 for Hold');
  assert.equal(sent.length, 16, 'every button light is set once');
  sent.length = 0;
  lights.show({ active: true, look: 2, held: true });
  assert.equal(sent.length, 0, 'no change, no message');
  lights.show({ active: true, look: 0, held: false });
  assert.deepEqual(sent, [[0x90, 1, 127], [0x90, 7, 0], [0x90, 3, 0]]);
  sent.length = 0;
  lights.off();
  assert.deepEqual(sent, [[0x90, 1, 0]]);
  sent.length = 0;
  lights.show(null);
  assert.equal(sent.length, 0);
});

test('the screen says plainly whether Morphogen mode is on and what it is playing', () => {
  assert.equal(midimixStatusText(null), 'MIDImix: normal. Hold Solo and press Bank Right for Morphogen mode.');
  assert.equal(midimixStatusText({ active: false, look: 2, queued: null, held: true }), 'MIDImix: normal. Hold Solo and press Bank Right for Morphogen mode.');
  assert.equal(midimixStatusText({ active: true, look: null, queued: null, held: false }), 'MIDImix: Morphogen mode on');
  assert.equal(midimixStatusText({ active: true, look: 1, queued: null, held: true }), `MIDImix: Morphogen mode on · ${MORPH_LOOKS[1].name} · Hold`);
  assert.equal(midimixStatusText({ active: true, look: 1, queued: 3, held: false }), `MIDImix: Morphogen mode on · ${MORPH_LOOKS[3].name} on the next beat`);
});

test('a light change with no MIDImix output connected does nothing', () => {
  const lights = new MidimixLights({ outputs: [] });
  assert.doesNotThrow(() => lights.show({ active: true, look: 1, held: false }));
});
