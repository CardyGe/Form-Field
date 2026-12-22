/**
 * Review I1: a show whose saved tempo source is MIDI clock. MIDI clock leads only while it is running; silent for two
 * seconds, the show follows the music, and a launch always lands. Tap and Follow always work, and nothing is saved.
 * The real engine, tempo clock, service and wall rules, on one fake time base (the engine's seconds are now / 1000).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { MapMessage } from '../src/map/messages';
import { createShow, type ShowDocument } from '../src/map/show';
import { clockSnapshot, PerformService } from '../src/perform/service';
import { applyPerformMessage, initialWallPerform, stepWallPerform } from '../src/perform/wall-perform';
import type { Clip, Scene } from '../src/perform/types';
import { ReactivityEngine } from '../src/react/engine';
import { TempoClock } from '../src/react/tempo';
import type { Signals } from '../src/react/signals';

const clip = (id: string, sourceId: string): Clip => ({ id, name: id, sourceId, hueOffset: 0, blend: null, audioBand: 'bass' });
const scene = (id: string, cells: Record<number, string>): Scene => ({ id, name: id, cells: Array.from({ length: 8 }, (_, i) => cells[i] ?? null), includeProtected: false, follow: null });

function makeShow(): ShowDocument {
  const show = createShow();
  show.shapes = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, groupId: null })) as unknown as ShowDocument['shapes'];
  show.sources = ['a', 'b'].map(id => ({ id, speed: 1, tempoSync: 4, project: { layers: [] } })) as unknown as ShowDocument['sources'];
  show.performance.zones = show.performance.zones.map((z, i) => ({ ...z, target: { kind: 'shape', id: `s${i}` } }));
  show.performance.clips = [clip('ca', 'a'), clip('cb', 'b')];
  show.performance.scenes = [scene('one', { 0: 'ca' }), scene('two', { 0: 'cb' })];
  return show;
}

function rig() {
  const engine = new ReactivityEngine();
  engine.setPrefs({ tempo: 'midi' });
  const saved = { ...engine.prefs };
  const show = makeShow(), sent: MapMessage[] = [];
  let now = 10_000, next = 0, frame: ((s: Signals) => void) | null = null;
  const service = new PerformService({
    wall: { send: m => { sent.push(m); }, isOpen: () => true, sendWholeShow: () => {} },
    clock: {
      snapshot: nowMs => clockSnapshot(engine.tempo, nowMs, 0),
      begin: () => engine.beginShowClock(),
      end: () => engine.endShowClock(),
      tap: () => engine.tempo.manualTap(now / 1000),
      follow: () => engine.tempo.resumeFollow(now / 1000),
      setBarStart: () => engine.tempo.setBarStart(now / 1000),
      subscribe: fn => { frame = fn; return () => { frame = null; }; },
      midiClock: () => engine.showMidiClock(),
    },
    show: () => show, now: () => now, id: () => `L${++next}`, random: () => 0,
  });
  let wall = initialWallPerform(), seen = 0, nextTick = 0, ticked = 0;
  /** One frame: the engine reads the clock, the service ticks, the wall lands what is due and reports it. */
  const step = () => {
    engine.read(now);
    frame?.({});
    for (; seen < sent.length; seen++) wall = applyPerformMessage(wall, sent[seen]);
    const out = stepWallPerform(wall, now, () => true);
    wall = out.perform;
    if (out.landed.length) service.wallState({ landed: out.landed });
  };
  /** MIDI clock at 120 BPM: 24 ticks a beat, a tick every 1/48 s. */
  const ticks = (count: number) => { for (let i = 0; i < count; i++) { now += 1000 / 48; engine.tempo.midiTick(now / 1000); step(); } };
  const run = (ms: number) => { const end = now + ms; while (now < end) { now += 1000 / 60; step(); } };
  /** Real time: 60 frames a second, with MIDI clock's ticks arriving between them, each up to `jitter` ms off. */
  const live = (ms: number, jitter = 0) => {
    const end = now + ms, tick = 1000 / 48;
    if (!nextTick) nextTick = now + tick;
    for (let i = 0; now < end; i++) {
      now += 1000 / 60;
      while (nextTick <= now) { engine.tempo.midiTick((nextTick + jitter * Math.sin(ticked++ * 12.9898)) / 1000); nextTick += tick; }
      step();
    }
  };
  const start = () => { engine.tempo.midiStart(now / 1000); nextTick = 0; };
  return { engine, saved, service, show, sent, ticks, run, live, start, step, at: () => now, wall: () => wall };
}

test('a stopped MIDI clock never leaves a launch queued: the show follows the music and the launch lands', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.ticks(24 * 2 + 7);
  r.engine.tempo.midiStop();
  r.service.startShow();
  r.service.control({ kind: 'sendAllStart' }); r.service.control({ kind: 'sendAllEnd' });
  r.run(300);
  // Pressed off the bar line.
  r.service.action({ type: 'bankNext' });
  r.run(30_000);
  const view = r.service.view();
  assert.equal(view.launcher.playing[0], 'ca', 'the launch landed');
  assert.equal(view.launcher.queue.length, 0, 'nothing is left queued');
  assert.equal(r.engine.tempo.source, 'follow');
  assert.ok(view.notices.some(n => /MIDI clock/.test(n)), `the status says so: ${view.notices.join(' | ')}`);
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('MIDI clock silent for two seconds hands the show to the music, and takes it back when it runs again', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.ticks(24);
  r.service.startShow();
  r.ticks(24);
  assert.equal(r.engine.tempo.source, 'midi', 'a running MIDI clock leads the show');
  assert.equal(r.engine.showMidiClock(), 'leading');
  r.run(1500);
  assert.equal(r.engine.tempo.source, 'midi', 'a short gap is not silence');
  r.run(600);
  assert.equal(r.engine.tempo.source, 'follow', 'two seconds without a tick is silence');
  assert.equal(r.engine.tempo.followState, 'holding');
  assert.equal(r.engine.showMidiClock(), 'silent');
  r.ticks(24);
  assert.equal(r.engine.tempo.source, 'midi', 'MIDI clock takes over again when it runs');
  r.service.endShow();
  assert.equal(r.engine.tempo.source, 'midi');
  assert.equal(r.engine.showMidiClock(), null);
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('Tap takes over from a running MIDI clock, and Follow hands the show back to it', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.service.startShow();
  r.ticks(48);
  assert.equal(r.engine.tempo.source, 'midi');
  r.service.action({ type: 'tap' });
  assert.equal(r.engine.tempo.source, 'follow');
  assert.equal(r.engine.tempo.followState, 'manual', 'Tap takes the show to MANUAL');
  r.ticks(48);
  assert.equal(r.engine.tempo.followState, 'manual', 'a running MIDI clock does not undo a tap');
  assert.equal(r.engine.showMidiClock(), 'operator');
  const before = r.engine.tempo.snapshot(r.at() / 1000).beats;
  r.service.action({ type: 'follow' });
  const after = r.engine.tempo.snapshot(r.at() / 1000).beats;
  assert.equal(r.engine.tempo.source, 'midi', 'Follow hands the show back to the running MIDI clock');
  assert.equal(r.engine.showMidiClock(), 'leading');
  assert.ok(Math.abs(after - before) <= 1 / 24, `no beat jump on the switch: ${before} -> ${after}`);
  r.ticks(48);
  assert.equal(r.engine.tempo.source, 'midi', 'and MIDI clock keeps leading');
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('Follow while MIDI clock leads changes nothing', () => {
  const s = rig();
  s.engine.tempo.midiStart(s.at() / 1000);
  s.service.startShow();
  s.ticks(48);
  const before = s.engine.tempo.snapshot(s.at() / 1000).beats;
  s.service.action({ type: 'follow' });
  assert.equal(s.engine.tempo.source, 'midi');
  assert.equal(s.engine.showMidiClock(), 'leading');
  assert.equal(s.engine.tempo.snapshot(s.at() / 1000).beats, before, 'the beat does not move');
  assert.deepEqual(s.engine.prefs, s.saved, 'saved preferences are untouched');
});

test('Tap, then the clock falls silent and runs again: one Follow goes back to MIDI clock', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.service.startShow();
  r.ticks(48);
  r.service.action({ type: 'tap' });
  r.run(2500);
  assert.equal(r.engine.showMidiClock(), 'silent');
  r.ticks(48);
  assert.equal(r.engine.showMidiClock(), 'operator', 'the tap still holds while the clock runs again');
  const before = r.engine.tempo.snapshot(r.at() / 1000).beats;
  r.service.action({ type: 'follow' });
  assert.equal(r.engine.tempo.source, 'midi', 'one press is enough');
  assert.ok(Math.abs(r.engine.tempo.snapshot(r.at() / 1000).beats - before) <= 1 / 24, 'no beat jump');
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('Tap, then Follow back to MIDI clock, then silence: the show follows the music, and MIDI clock takes it back on its own', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.service.startShow();
  r.ticks(48);
  r.service.action({ type: 'tap' });
  r.ticks(12);
  r.service.action({ type: 'follow' });
  assert.equal(r.engine.tempo.source, 'midi');
  r.run(2500);
  assert.equal(r.engine.tempo.source, 'follow');
  assert.notEqual(r.engine.tempo.followState, 'manual', 'following the music, not the old tap');
  assert.ok(!r.service.view().notices.some(n => /tapped tempo/.test(n)), r.service.view().notices.join(' | '));
  r.ticks(48);
  assert.equal(r.engine.tempo.source, 'midi', 'back on MIDI clock with no Follow press');
  assert.ok(!r.service.view().notices.some(n => /MIDI clock/.test(n)), r.service.view().notices.join(' | '));
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('Follow with no MIDI clock running follows the music', () => {
  const r = rig();
  r.service.startShow();
  r.run(100);
  r.service.action({ type: 'tap' });
  assert.equal(r.engine.tempo.followState, 'manual');
  r.service.action({ type: 'follow' });
  assert.equal(r.engine.tempo.source, 'follow');
  assert.equal(r.engine.tempo.followState, 'holding');
  assert.deepEqual(r.engine.prefs, r.saved, 'saved preferences are untouched');
});

test('while the operator has taken over from a running MIDI clock, the status says how to go back', () => {
  const r = rig();
  r.engine.tempo.midiStart(r.at() / 1000);
  r.service.startShow();
  r.ticks(48);
  const notice = (n: string) => /MIDI clock running/.test(n) && /Follow/.test(n);
  assert.ok(!r.service.view().notices.some(notice), 'no notice while MIDI clock leads');
  r.service.action({ type: 'tap' });
  r.ticks(12);
  assert.ok(r.service.view().notices.some(notice), `the notice shows: ${r.service.view().notices.join(' | ')}`);
  r.service.action({ type: 'follow' });
  r.ticks(12);
  assert.ok(!r.service.view().notices.some(notice), 'gone once MIDI clock leads again');
  // A tap, then the clock falls silent: the show keeps the tapped tempo, and the stopped notice says so.
  r.service.action({ type: 'tap' });
  r.run(2100);
  assert.equal(r.engine.tempo.source, 'follow');
  assert.equal(r.engine.showMidiClock(), 'silent');
  let notices = r.service.view().notices;
  assert.ok(!notices.some(notice) && notices.some(n => /MIDI clock stopped/.test(n) && /tapped tempo/.test(n) && !/follows the music/.test(n)), notices.join(' | '));
  assert.equal(r.service.view().midiClock, 'silent');
  // Follow with the clock still silent: now it really follows the music, and the notice says that.
  r.service.action({ type: 'follow' });
  notices = r.service.view().notices;
  assert.ok(notices.some(n => /MIDI clock stopped/.test(n) && /follows the music/.test(n)), notices.join(' | '));
});

test('without a MIDI show nothing changes: MIDI clock as a plain source still waits for its ticks', () => {
  const c = new TempoClock();
  c.setSource('midi');
  c.midiStart(0);
  c.midiStop();
  c.advance(10);
  assert.equal(c.source, 'midi');
  assert.equal(c.snapshot(10).beats, 0);
});

test('MIDI Start in the middle of a show puts the beat on MIDI clock and keeps the count', () => {
  const r = rig();
  r.service.startShow();
  r.run(10_370);
  const before = r.engine.tempo.snapshot(r.at() / 1000).beats;
  const started = r.at();
  r.start();
  r.live(4000);
  let { beats } = r.engine.tempo.snapshot(r.at() / 1000);
  const off = (position: number) => Math.abs(position - Math.round(position));
  assert.equal(r.engine.tempo.source, 'midi');
  assert.ok(off(beats - (r.at() - started) / 500) < 0.03, `the app beats with MIDI clock: ${beats}`);
  assert.ok(Math.abs(beats - before - (r.at() - started) / 500) <= 0.53, 'the count carries on');

  // Stop, a moment off the beat, and Start again.
  r.engine.tempo.midiStop();
  r.run(3210);
  const again = r.at();
  r.start();
  r.live(4000);
  ({ beats } = r.engine.tempo.snapshot(r.at() / 1000));
  assert.ok(off(beats - (r.at() - again) / 500) < 0.03, `and again after a Stop: ${beats}`);
});

test('a second MIDI Start keeps the count, so a scene that moves on by itself still does', () => {
  const r = rig();
  r.show.performance.scenes[0].follow = { afterBars: 4, to: 'next' };
  r.start();
  r.service.startShow();
  r.service.control({ kind: 'sendAllStart' }); r.service.control({ kind: 'sendAllEnd' });
  r.live(500);
  r.service.action({ type: 'bankNext' });
  r.live(4000);
  assert.equal(r.service.view().launcher.sceneIndex, 0);
  const before = r.engine.tempo.snapshot(r.at() / 1000).beats;
  r.engine.tempo.midiStop();
  r.start();
  assert.ok(Math.abs(r.engine.tempo.snapshot(r.at() / 1000).beats - before) <= 0.5, 'Start does not drop the count');
  r.live(8000);
  assert.equal(r.service.view().launcher.sceneIndex, 1);
});

for (const jitter of [0, 2]) test(`one press under MIDI clock is sent to the wall once or twice, not at every tick (ticks up to ${jitter} ms off)`, () => {
  const r = rig();
  r.show.performance.launchQuantize = '4bar';
  r.start();
  r.service.startShow();
  r.service.control({ kind: 'sendAllStart' }); r.service.control({ kind: 'sendAllEnd' });
  r.live(1300, jitter);
  r.service.action({ type: 'bankNext' });
  r.live(7000, jitter);
  assert.equal(r.service.view().launcher.playing[0], 'ca');
  const launches = r.sent.filter(m => m.type === 'performLaunch').length;
  assert.ok(launches <= 3, `${launches} sends`);
});

test('between MIDI ticks the beat moves on, and never starts a beat before its tick', () => {
  const c = new TempoClock();
  c.setSource('midi');
  c.midiStart(0);
  const tick = 0.5 / 24;
  for (let i = 1; i <= 23; i++) c.midiTick(i * tick);
  assert.ok(Math.abs(c.advance(23.5 * tick).phase - 23.5 / 24) < 0.001);
  assert.equal(c.advance(30 * tick).beat, 0, 'a late tick holds the beat');
  c.midiTick(30 * tick);
  assert.deepEqual([c.advance(30 * tick).beat, c.advance(30 * tick).phase], [1, 0]);
});
