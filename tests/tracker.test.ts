/** The beat of real sound: drum patterns made sample by sample, through the analyser, the tracker, the clock and the hits, as the app hears them. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Hits } from '../src/react/engine';
import { OnsetAnalyser } from '../src/react/onsets';
import { TempoClock } from '../src/react/tempo';
import { BeatTracker } from '../src/react/tracker';

const RATE = 48000;
type Kind = 'kick' | 'snare' | 'hat' | 'bass' | 'pad';
type Add = (at: number, kind: Kind, gain?: number) => void;
/** A repeatable noise, -1 to 1. */
const noise = (() => { let seed = 1; return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; }; })();
const LENGTH: Record<Kind, number> = { kick: 0.3, snare: 0.18, hat: 0.05, bass: 0.2, pad: 0.4 };
const SOUND: Record<Kind, (s: number) => number> = {
  kick: s => 0.8 * Math.sin(2 * Math.PI * (50 * s + 4 * (1 - Math.exp(-s * 30)))) * Math.exp(-s * 12),
  snare: s => 0.4 * noise() * Math.exp(-s * 25), hat: s => 0.18 * noise() * Math.exp(-s * 90),
  bass: s => 0.45 * Math.sin(2 * Math.PI * 62 * s) * Math.exp(-s * 10), pad: s => 0.3 * Math.sin(2 * Math.PI * 330 * s) * Math.exp(-s * 6),
};
function song(seconds: number, write: (add: Add) => void, hiss = 0): Float32Array {
  const out = Float32Array.from({ length: seconds * RATE }, () => hiss * noise());
  write((at, kind, gain = 1) => { const from = Math.round(at * RATE); for (let i = 0; i < LENGTH[kind] * RATE && from + i < out.length; i++) out[from + i] += gain * SOUND[kind](i / RATE); });
  return out;
}
/** A kick on every beat, a snare on every other, a hat between. */
function four(add: Add, from: number, to: number, bpm: number, bass = 0): void {
  for (let n = 0; from + n * 60 / bpm < to; n++) {
    const at = from + n * 60 / bpm;
    add(at, 'kick'); add(at + 30 / bpm, 'hat'); if (n % 2) add(at, 'snare'); if (bass) add(at + 30 / bpm, 'bass', bass);
  }
}
/** Plays it at 60 frames a second. `locked`: the share of the time it was locked. `at`: the clock's beats and tempo at a time. */
function play(sound: Float32Array) {
  const analyser = new OnsetAnalyser(RATE), tracker = new BeatTracker(), clock = new TempoClock(), hits = new Hits();
  clock.setSource('beat');
  const frames: { t: number; beats: number; bpm: number; locked: boolean }[] = [];
  for (let from = 0; from + 800 <= sound.length; from += 800) {
    const t = (from + 800) / RATE;
    analyser.push(sound.subarray(from, from + 800), hop => { hits.hear(hop); const music = tracker.push(hop); if (music) clock.track(t, music); });
    const { beat, phase, bpm } = clock.advance(t);
    frames.push({ t, beats: beat + phase, bpm, locked: clock.hearing === 'locked' });
  }
  return { kicks: hits.kick.count, snares: hits.snare.count, locked: frames.filter(f => f.locked).length / frames.length, at: (t: number) => frames.find(f => f.t >= t) ?? frames.at(-1)! };
}
/** On the beat of music at this tempo, with a beat at `first`: within 25 ms. */
function onBeat(run: ReturnType<typeof play>, t: number, bpm: number, first: number, what: string): void {
  const f = run.at(t), off = f.beats - (f.t - first) * bpm / 60, ms = Math.abs(off - Math.round(off)) * 60000 / bpm;
  assert.ok(f.locked, `${what}: locked at ${t} s`);
  assert.ok(Math.abs(f.bpm / bpm - 1) < 0.01, `${what}: ${f.bpm.toFixed(1)} BPM at ${t} s`);
  assert.ok(ms < 25, `${what}: ${ms.toFixed(0)} ms off at ${t} s`);
}

test('the tempo and the beat of dance music are known within six seconds, and stay', () => {
  for (const bpm of [85, 100, 118, 128, 140, 174]) { const run = play(song(24, add => four(add, 0.3, 24, bpm))); for (const t of [7, 12, 23]) onBeat(run, t, bpm, 0.3, `${bpm}`); }
});
test('kicks and snares are counted one by one', () => {
  const run = play(song(20, add => four(add, 0.3, 20, 120)));
  assert.ok(Math.abs(run.kicks - 40) <= 1, `${run.kicks} kicks of 40`);
  assert.ok(Math.abs(run.snares - 20) <= 2, `${run.snares} snares of 20`);
});
test('a loud off-beat bass, a noisy room, a breakbeat and a 3-3-2 are heard right', () => {
  onBeat(play(song(24, add => four(add, 0.3, 24, 124, 1.3))), 23, 124, 0.3, 'off-beat bass');
  onBeat(play(song(24, add => four(add, 0.3, 24, 124), 0.12)), 23, 124, 0.3, 'noisy room');
  const pattern = (bpm: number, hits: [number, Kind, number?][], beats: number) => song(28, add => { for (let bar = 0; bar * beats * 60 / bpm < 28; bar++) for (const [at, kind, gain] of hits) add(0.3 + (bar * beats + at) * 60 / bpm, kind, gain); });
  onBeat(play(pattern(174, [[0, 'kick'], [2.5, 'kick'], [1, 'snare', 1.4], [3, 'snare', 1.4], ...[0, 1, 2, 3, 4, 5, 6, 7].map(n => [n / 2, 'hat', 0.6] as [number, Kind, number])], 4)), 27, 174, 0.3, 'breakbeat');
  onBeat(play(pattern(100, [[0, 'kick'], [1, 'kick', 0.8], [0.75, 'snare', 0.7], [1.5, 'snare', 0.7]], 2)), 27, 100, 0.3, '3-3-2');
});
test('a breakdown of pads or of off-beat bass does not move the beat', () => {
  const beat = 60 / 128, back = 0.3 + 60 * beat;
  const run = play(song(36, add => { four(add, 0.3, 20, 128); for (let n = 43; n < 60; n++) add(0.3 + (n + 0.5) * beat, 'bass', 0.8); four(add, back, 36, 128); }));
  for (const t of [19, 24, back, 35]) { const f = run.at(t), off = f.beats - (f.t - 0.3) / beat; assert.ok(Math.abs(off - Math.round(off)) * beat < 0.03, `${t} s`); }
});
test('a new track is followed within nine seconds', () => {
  for (const [from, to] of [[128, 96], [120, 126], [128, 140]]) onBeat(play(song(42, add => { four(add, 0.3, 24, from); four(add, 24.2, 42, to); })), 34, to, 24.2, `${from} to ${to}`);
});
test('silence, hiss, and chords with no beat are never taken for one', () => {
  for (const [what, sound] of Object.entries({ silence: song(20, () => {}), hiss: song(30, () => {}, 0.2), chords: song(40, add => { for (let t = 0; t < 40; t += 1.95 + 0.85 * noise()) add(t, 'pad'); }) })) assert.equal(play(sound).locked, 0, what);
});
