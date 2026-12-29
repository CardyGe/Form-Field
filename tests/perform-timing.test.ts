import test from 'node:test';
import assert from 'node:assert/strict';
import { beatAt, launchPhaseOffset, msAtBeat, nextBoundary, quantizeBeats } from '../src/perform/timing';
import { TempoClock } from '../src/react/tempo';
import { ReactivityEngine } from '../src/react/engine';

const c = { anchorMs: 0, anchorBeat: 0, bpm: 120, state: 'manual', barOffset: 0 } as const;
const BEAT_128 = 60 / 128;

/** A clock hearing music with a beat at every multiple of its beat from time 0, for `count` beats, as the tracker tells it: four times a second. */
function followed(count: number, bpm = 128, source: 'follow' | 'beat' = 'follow'): { clock: TempoClock; next: number } {
  const clock = new TempoClock(), beat = 60 / bpm;
  clock.setSource(source);
  clock.advance(0);
  hear(clock, 0, count * beat, bpm);
  return { clock, next: count * beat };
}
function hear(clock: TempoClock, from: number, to: number, bpm: number, first = 0, locked = true): void {
  for (let t = from + 0.25; t <= to; t += 0.25) clock.track(t, { bpm, at: first + Math.floor((t - first) * bpm / 60) * 60 / bpm, locked });
}
/** How far the clock's nearest beat is from time t, in milliseconds. */
function phaseErrorMs(clock: TempoClock, t: number): number {
  const { beats, bpm } = clock.snapshot(t);
  return Math.abs(beats - Math.round(beats)) * 60000 / bpm;
}
function withStorage(saved: unknown, run: (writes: string[]) => void): void {
  const writes: string[] = [];
  const owner = globalThis as unknown as { localStorage?: unknown };
  const before = owner.localStorage;
  owner.localStorage = { getItem: () => saved === null ? null : JSON.stringify(saved), setItem: (_: string, value: string) => { writes.push(value); } };
  try { run(writes); } finally { owner.localStorage = before; }
}

test('next bar', () => assert.deepEqual(nextBoundary(c, 1900, '1bar'), { beat: 4, atMs: 2000, late: false }));
test('a press within 100 ms after the bar counts as that bar and fires now', () => assert.deepEqual(nextBoundary(c, 2050, '1bar'), { beat: 4, atMs: 2050, late: true }));
test('a press later than that waits for the next bar', () => assert.deepEqual(nextBoundary(c, 2150, '1bar'), { beat: 8, atMs: 4000, late: false }));
test('bars follow the offset', () => assert.equal(nextBoundary({ ...c, barOffset: 1 }, 1900, '1bar').beat, 5));
test('quantize values', () => assert.deepEqual(quantizeBeats, { '1/4': 1, '1/2': 2, '1bar': 4, '2bar': 8, '4bar': 16 }));

test('a press exactly on the bar is that bar and is not late', () => assert.deepEqual(nextBoundary(c, 2000, '1bar'), { beat: 4, atMs: 2000, late: false }));
test('beat and time convert both ways from the anchor', () => {
  const moved = { ...c, anchorMs: 1000, anchorBeat: 10 };
  assert.equal(beatAt(moved, 2000), 12);
  assert.equal(msAtBeat(moved, 12), 2000);
});
test('a locked clip launched after a correction is shifted by the bar offset', () => {
  assert.equal(launchPhaseOffset(c), 0);
  assert.equal(launchPhaseOffset({ ...c, barOffset: 3 }), 3);
});

test('follow: takes the tempo and the beat, and holds both when the music stops', () => {
  const { clock, next } = followed(16);
  clock.advance(next);
  assert.equal(clock.followState, 'locked');
  assert.ok(Math.abs(clock.bpm - 128) < 1e-6 && phaseErrorMs(clock, next) < 1, `${clock.bpm}, ${phaseErrorMs(clock, next)} ms`);
  clock.advance(next + 3);
  assert.equal(clock.followState, 'holding');
  assert.ok(phaseErrorMs(clock, next + 20 * BEAT_128) < 1);
});
test('follow: a beat found elsewhere is reached within a few beats, the count never jumping or going back', () => {
  for (const off of [0.1, 0.3, 0.5, 0.8]) {
    const { clock, next } = followed(16), first = next + off * BEAT_128;
    let before = clock.advance(next), fastest = 0, slowest = 9;
    for (let t = next, told = next; t < next + 3; t += 1 / 60) {
      if (t - told >= 0.25) { told = t; clock.track(t, { bpm: 128, at: first + Math.floor((t - first) / BEAT_128) * BEAT_128, locked: true }); }
      const now = clock.advance(t + 1 / 60), step = (now.beat + now.phase - before.beat - before.phase) * 60 * BEAT_128;
      fastest = Math.max(fastest, step); slowest = Math.min(slowest, step); before = now;
    }
    assert.ok(slowest > 0.7 && fastest < 1.3, `${off}: ${slowest} to ${fastest}`);
    assert.ok(phaseErrorMs(clock, first + 8 * BEAT_128) < 15, `${off}: ${phaseErrorMs(clock, first + 8 * BEAT_128)} ms`);
  }
});
test('follow: news it is not sure of moves nothing', () => {
  const { clock, next } = followed(16);
  hear(clock, next, next + 4, 90, 0.2, false);
  assert.equal(clock.followState, 'holding');
  assert.ok(clock.bpm === 128 && phaseErrorMs(clock, next + 8 * BEAT_128) < 1);
});
test('÷2 and ×2 stay while the music keeps its tempo, on its beat, and go with another track', () => {
  for (const by of [0.5, 2] as const) {
    const { clock, next } = followed(32, 100, 'beat');
    clock.advance(next);
    clock.scaleTempo(by);
    const before = clock.snapshot(next).beats;
    hear(clock, next, next + 6, 100);
    assert.ok(Math.abs(clock.bpm - 100 * by) < 1e-6, `${clock.bpm}`);
    assert.ok(Math.abs(clock.snapshot(next + 6).beats - before - 6 * by * 100 / 60) < 0.01, 'the count runs on at that speed');
    hear(clock, next + 6, next + 10, 126, next + 6);
    assert.ok(Math.abs(clock.bpm - 126) < 1e-6, `another track: ${clock.bpm}`);
  }
  const fixed = new TempoClock(); fixed.setSource('fixed'); fixed.setBpm(150); fixed.scaleTempo(2);
  assert.equal(fixed.bpm, 150, 'never out of range');
});
test('Resync on the other half of the beat holds there while the same music plays', () => {
  const { clock, next } = followed(32, 128, 'beat'), pressed = next + BEAT_128 / 2;
  clock.resync(pressed);
  hear(clock, pressed, pressed + 8, 128);
  assert.ok(phaseErrorMs(clock, pressed + 16 * BEAT_128) < 1);
  assert.ok(Math.abs(clock.snapshot(pressed + 16 * BEAT_128).beats - 16) < 0.01);
});
test('follow: a tempo from before the show is folded into range as following starts, keeping the beat count', () => {
  const clock = new TempoClock();
  clock.setBpm(60);
  clock.advance(0);
  const before = clock.advance(10).beat;
  clock.setSource('follow');
  assert.equal(clock.bpm, 120);
  assert.equal(clock.advance(10).beat, before);
});
test('follow: a MIDI Start from other gear does not reset the beat count', () => {
  const { clock, next } = followed(16);
  const before = clock.snapshot(next).beats;
  clock.midiStart(next);
  assert.equal(clock.snapshot(next).beats, before);
});
test('setBarStart changes barOffset and never changes the beat count', () => {
  const clock = new TempoClock();
  clock.setBpm(120);
  clock.advance(0);
  const t = 3.5; // beat 7, so the bar now starts on 7 % 4 = 3
  const before = clock.snapshot(t).beats;
  clock.setBarStart(t);
  assert.equal(clock.barOffset, 3);
  assert.equal(clock.snapshot(t).beats, before);
  assert.equal(clock.advance(t).beat, 7);
});
test('manualTap is manual until resumeFollow', () => {
  const { clock, next } = followed(16);
  clock.manualTap(next);
  clock.manualTap(next + 0.5);
  assert.equal(clock.followState, 'manual');
  assert.equal(clock.bpm, 120);
  hear(clock, next + 0.75, next + 10, 140);
  assert.equal(clock.followState, 'manual');
  assert.equal(clock.bpm, 120);
  clock.resumeFollow(next + 11);
  assert.notEqual(clock.followState, 'manual');
});
test('a show uses follow, never saves it, and ends on the saved source and tempo', () => {
  withStorage({ audioDevice: null, midi: false, tempo: 'fixed', bpm: 97 }, writes => {
    const engine = new ReactivityEngine();
    engine.beginShowClock();
    assert.equal(engine.tempo.source, 'follow');
    engine.tempo.track(1, { bpm: 128, at: 1, locked: true });
    engine.showTap();
    engine.tap();
    engine.followAgain();
    engine.setBarStart();
    assert.equal(engine.prefs.tempo, 'fixed');
    engine.endShowClock();
    assert.equal(engine.tempo.source, 'fixed');
    assert.equal(engine.tempo.bpm, 97);
    assert.equal(writes.length, 0);
  });
});
test('a new show starts with no bar offset from the last one', () => {
  withStorage({ audioDevice: null, midi: false, tempo: 'fixed', bpm: 120 }, () => {
    const engine = new ReactivityEngine();
    engine.tempo.advance(0);
    engine.tempo.setBarStart(3.5);
    assert.equal(engine.tempo.barOffset, 3);
    engine.beginShowClock();
    assert.equal(engine.tempo.barOffset, 0);
  });
});
test('a show leaves a saved MIDI clock in charge', () => {
  withStorage({ audioDevice: null, midi: false, tempo: 'midi', bpm: 120 }, () => {
    const engine = new ReactivityEngine();
    engine.beginShowClock();
    assert.equal(engine.tempo.source, 'midi');
    assert.equal(engine.tempo.followState, 'manual');
    engine.endShowClock();
    assert.equal(engine.tempo.source, 'midi');
  });
});
test('follow in saved preferences is refused', () => {
  withStorage({ audioDevice: null, midi: false, tempo: 'follow', bpm: 120 }, () => {
    assert.equal(new ReactivityEngine().prefs.tempo, 'beat');
  });
});

test('Resync outside a show starts the beat count again, so loops and triggers start with the bar; during a show it moves only the bar', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const engine = new ReactivityEngine();
  engine.setPrefs({ tempo: 'fixed', bpm: 120 });
  engine.tempo.advance(0);
  now = 3200;
  engine.setBarStart();
  assert.deepEqual([engine.tempo.snapshot(3.2).beats, engine.tempo.snapshot(3.2).barOffset], [0, 0]);
  assert.ok(Math.abs(engine.tempo.advance(5.2).bar - 1) < 1e-9);

  engine.beginShowClock();
  now = 6200;
  engine.setBarStart();
  assert.ok(Math.abs(engine.tempo.snapshot(6.2).beats - 6) < 1e-9, 'the count carries on during a show');
  assert.equal(engine.tempo.barOffset, 2);

  const midi = new TempoClock();
  midi.setSource('midi');
  midi.midiStart(0);
  for (let i = 1; i <= 24 * 5 + 3; i++) midi.midiTick(i * 0.5 / 24);
  midi.resync((24 * 5 + 3) * 0.5 / 24);
  assert.ok(Math.abs(midi.snapshot((24 * 5 + 3) * 0.5 / 24).beats - 3 / 24) < 1e-6, 'MIDI clock keeps its place within the beat');
});
