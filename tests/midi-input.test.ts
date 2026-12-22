/** MIDI input on fake ports: whose clock is used, when a tick counts as sent, and what an unplugged device leaves behind. */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { MidiInput } from '../src/react/midi';
import { TempoClock } from '../src/react/tempo';

async function rig(t: TestContext, names: string[]) {
  let now = 10_000;
  const ports = names.map(name => ({ name, state: 'connected', onmidimessage: null as null | ((e: unknown) => void) }));
  const access = { inputs: new Map(ports.map(p => [p.name, p])), outputs: new Map(), onstatechange: null as null | (() => void) };
  t.mock.getter(globalThis, 'navigator', () => ({ requestMIDIAccess: async () => access }));
  t.mock.method(performance, 'now', () => now);
  const clock = new TempoClock();
  clock.setSource('midi');
  const midi = new MidiInput(clock);
  await midi.start();
  const send = (port: number, bytes: number[], at = now) => ports[port].onmidimessage?.({ data: Uint8Array.from(bytes), timeStamp: at });
  return {
    clock, midi, send, wait: (ms: number) => { now += ms; }, now: () => now,
    /** 120 BPM on these ports for this many beats. */
    beats: (n: number, on: number[]) => { for (let i = 0; i < n * 24; i++) { now += 500 / 24; for (const p of on) send(p, [0xf8]); } },
    unplug: (port: number) => { ports[port].state = 'disconnected'; access.onstatechange?.(); },
  };
}
const START = [0xfa], STOP = [0xfc];

test('two ports sending the same MIDI clock keep one tempo', async t => {
  const r = await rig(t, ['A', 'B']);
  r.send(0, START); r.send(1, START);
  r.beats(10, [0, 1]);
  assert.ok(Math.abs(r.clock.bpm - 120) < 0.5, `${r.clock.bpm}`);
  assert.equal(r.clock.advance(r.now() / 1000).beat, 10);
});

test('the other port takes over once the first is silent, is unplugged, or is stopped while the other is started', async t => {
  const silent = await rig(t, ['A', 'B']);
  silent.send(0, START);
  silent.beats(4, [0]);
  silent.beats(8, [1]);
  assert.equal(silent.clock.advance(silent.now() / 1000).beat, 8, 'two silent seconds, then the other port');

  const unplugged = await rig(t, ['A', 'B']);
  unplugged.send(0, START);
  unplugged.beats(4, [0, 1]);
  unplugged.unplug(0);
  unplugged.beats(4, [1]);
  assert.equal(unplugged.clock.advance(unplugged.now() / 1000).beat, 8);

  // Many devices send clock all the time without ever being started.
  const idle = await rig(t, ['A', 'B']);
  idle.beats(2, [0]);
  idle.send(1, START);
  idle.beats(4, [0, 1]);
  assert.equal(idle.clock.advance(idle.now() / 1000).beat, 4);
  idle.send(0, STOP);
  idle.beats(1, [0, 1]);
  assert.equal(idle.clock.advance(idle.now() / 1000).beat, 5, 'the idle one cannot stop it');
});

test('ticks held up by a busy moment count from when they were sent', async t => {
  const r = await rig(t, ['A']);
  r.send(0, START);
  r.beats(4, [0]);
  for (const stall of [240, 300, 650]) {
    const from = r.now(), tick = 500 / 24;
    r.wait(stall);
    for (let at = from + tick; at <= r.now(); at += tick) r.send(0, [0xf8], at);
    assert.ok(Math.abs(r.clock.bpm - 120) < 0.5, `${stall} ms: ${r.clock.bpm}`);
    r.wait(tick - (r.now() - from) % tick);
    r.send(0, [0xf8]);
    r.beats(1, [0]);
    assert.ok(Math.abs(r.clock.bpm - 120) < 0.5, `after ${stall} ms: ${r.clock.bpm}`);
  }
});

test('a note held as its device is unplugged is let go; its knobs and other devices stay', async t => {
  const r = await rig(t, ['A', 'B']);
  r.send(0, [0x90, 60, 127]); r.send(0, [0xb0, 7, 127]); r.send(1, [0x90, 61, 127]);
  r.unplug(0);
  assert.deepEqual({ ...r.midi.values }, { 'midi.note.1.60': 0, 'midi.cc.1.7': 1, 'midi.note.1.61': 1 });
  r.midi.stop();
  assert.equal(r.midi.values['midi.note.1.61'], 0, 'and as MIDI is switched off');
});
