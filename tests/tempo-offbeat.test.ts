/** Follow the beat (the tempo source `beat`) on synthetic bass at 60 frames a second, through the real detector. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BeatDetector } from '../src/react/beat';
import { TempoClock } from '../src/react/tempo';

interface Hits { from: number; to: number; period: number; level: number }
function play(seconds: number, hits: Hits[], resyncAt = Infinity) {
  const detector = new BeatDetector(), clock = new TempoClock();
  clock.setSource('beat');
  const frames: { t: number; beats: number }[] = [];
  for (let t = 0.0037; t < seconds; t += 1 / 60) {
    const bass = Math.max(0, ...hits.map(h => {
      const n = Math.floor((t - h.from) / h.period), at = h.from + n * h.period;
      return n < 0 || at >= h.to ? 0 : h.level * Math.exp(-(t - at) / 0.09);
    }));
    const { onset, strength } = detector.update(bass, t);
    if (onset) clock.detected(t, detector.state(t).bpm, strength);
    if (t >= resyncAt) { clock.resync(t); resyncAt = Infinity; }
    const { beat, phase } = clock.advance(t);
    frames.push({ t, beats: beat + phase });
  }
  return { bpm: clock.bpm, at: (t: number) => frames.find(f => f.t >= t)! };
}
/** How far from the kick's beat the clock is, 0 to 0.5. */
const offBeat = (beats: number, kicks: number) => { const e = beats - kicks; return Math.abs(e - Math.round(e)); };

for (const first of ['kick', 'off-beat'] as const) test(`an off-beat bass does not double the beat, starting on the ${first}`, () => {
  for (const bpm of [95, 100, 110, 118, 125, 128]) for (const level of [0.3, 0.4]) {
    const period = 60 / bpm, kick = 1 + (first === 'kick' ? 0 : period / 2);
    const run = play(40, [{ from: kick, to: 99, period, level: 0.55 }, { from: 1 + (first === 'kick' ? period / 2 : 0), to: 99, period, level }]);
    const a = run.at(10), b = run.at(39.9), rate = (b.beats - a.beats) * period / (b.t - a.t);
    assert.ok(Math.abs(rate - 1) < 0.03, `${bpm} BPM, off-beat ${level}: ${rate.toFixed(2)}x`);
    if (bpm <= 110) assert.ok(offBeat(b.beats, (b.t - kick) / period) < 0.08, `${bpm} BPM, off-beat ${level}: the beat is on the kick`);
  }
});

test('the beat finds the kick again after a breakdown of off-beats, and in a new track with another tempo', () => {
  const run = play(50, [{ from: 1, to: 15, period: 0.6, level: 0.55 }, { from: 1.3, to: 20, period: 0.6, level: 0.4 }, { from: 20.17, to: 99, period: 0.5, level: 0.55 }]);
  const end = run.at(49.9);
  assert.ok(Math.abs(run.bpm - 120) < 5, `${run.bpm}`);
  assert.ok(offBeat(end.beats, (end.t - 20.17) / 0.5) < 0.08, 'on the new kick');
});

test('Resync on the kick holds with an off-beat bass playing: the count starts from 0 there and stays on the kick', () => {
  const kick = 1 + 20 * 0.6, run = play(40, [{ from: 1, to: 99, period: 0.6, level: 0.55 }, { from: 1.3, to: 99, period: 0.6, level: 0.4 }], kick + 0.05);
  for (const t of [kick + 0.35, kick + 1, 39.9]) assert.ok(Math.abs(run.at(t).beats - (run.at(t).t - kick) / 0.6) < 0.15, `${t}: ${run.at(t).beats}`);
});
