import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOP_KINDS, LOOP_PREFIX, LoopHold, loopFrame, loopGenes, loopLength, type LoopKind } from '../src/core/loop-looks';
import { PulseClock, phaseShift, pulsesIn } from '../src/core/clocks';
import { createLayer } from '../src/core/project';
import { INSTRUMENT_PARAMETERS } from '../src/core/instruments';
import { LOOP_SHADERS } from '../src/rendering/loop-looks-glsl';

const TAU = Math.PI * 2;
const base = (kind: LoopKind, own: Record<string, number> = {}): Record<string, number> => ({ seed: 1729, ...Object.fromEntries(INSTRUMENT_PARAMETERS[kind].map(d => [d.key, d.default])), ...Object.fromEntries(Object.entries(own).map(([k, v]) => [LOOP_PREFIX[kind] + k, v])) });
const at = (kind: LoopKind, p: Record<string, number>, beat: number, seconds = 8) => loopFrame(kind, p, beat / loopLength(kind, p) * TAU, seconds);
const numbers = (f: ReturnType<typeof loopFrame>) => [f.beat % f.beats, f.hit, ...f.options, ...Object.values(f.parts).flat()];
const menus: Record<LoopKind, Record<string, number>[]> = { masks: [{}], clay: [{}], paperstage: [{}], brush: [1, 2, 3, 4, 5, 6, 7].map(Kind => ({ Kind })).concat([{ Kind: 0, Fold: 4, Rate: 2 } as never]), dancers: [0, 1, 2, 3, 4].flatMap(Dress => [1, 2].map(Every => ({ Dress, Every, Echoes: Dress, Crew: Dress }))) };

test('every number is finite and every list is as long as the shader says, for any choice', () => {
  for (const kind of LOOP_KINDS) for (const own of menus[kind]) for (const Bars of [1, 3, 4]) for (const Who of [0, 17, 99]) for (const Kick of [0, 1]) for (const beat of [0, .3, 1.7, 3.99]) {
    const f = at(kind, base(kind, { ...own, Bars, Who, Kick, Strange: 1, Energy: 1 }), beat);
    assert.ok(numbers(f).every(Number.isFinite), `${kind} ${JSON.stringify(own)} ${beat}`); assert.equal(f.options.length, 8); assert.equal(f.genes.length, 24);
    for (const [name, list] of Object.entries(f.parts)) {
      const [, size, count] = LOOP_SHADERS[kind].match(new RegExp(`uniform (vec\\d|float) [^;]*\\b${name}\\[(\\d+)\\]`))!;
      assert.equal(list.length, (size === 'float' ? 1 : +size[3]) * +count, `${kind} ${name}`);
    }
  }
});

test('a loop closes: the same drawing one loop later, and the join is no harder than any other beat', () => {
  for (const kind of LOOP_KINDS) for (const own of menus[kind]) for (const Bars of [1, 2, 3, 5, 8]) {
    const p = base(kind, { ...own, Bars, Strange: 1 }), L = loopLength(kind, p);
    for (const beat of [.5, 1.75]) assert.deepEqual(numbers(at(kind, p, beat + L)), numbers(at(kind, p, beat)));
    if (kind !== 'dancers') continue;
    // Landing dips on every beat; the join must be no harder than the hardest beat inside.
    const smooth = { ...p, danceHold: 0 }, list = (beat: number) => Object.values(at(kind, smooth, beat).parts).flat(), hit = (beat: number) => { const y = list(beat + 1e-9); return Math.max(...list((beat || L) - 1e-5).map((v, i) => Math.abs(v - y[i]))); };
    assert.ok(hit(0) <= Math.max(...Array.from({ length: L - 1 }, (_, b) => hit(b + 1))) + .001, `dancers jump at the join, ${Bars} bars ${JSON.stringify(own)}`);
  }
});

test('one drawing always lands on the beat, at any loop length', () => {
  for (const kind of LOOP_KINDS) for (const seconds of [2, 6.3, 47]) for (const Bars of [1, 3, 16]) for (const Hold of [.1, 1]) {
    const p = base(kind, { Bars, Hold }); for (let b = 0; b < loopLength(kind, p); b++) assert.equal(at(kind, p, b + 1e-6, seconds).beat, b);
  }
});

test('Motion 0 stands still, and each number is its own', () => {
  for (const kind of LOOP_KINDS) {
    const p = { ...base(kind), motion: 0 }; assert.deepEqual(at(kind, p, 3.3), at(kind, p, 9.1));
    assert.equal(new Set(Array.from({ length: 100 }, (_, who) => loopGenes(kind, who, 1729).join())).size, 100);
  }
});

/** Plays from one beat to another at 120 BPM and says when another one took over. */
function play(hold: LoopHold, p: Record<string, number>, from: number, to: number, playing = true) {
  const L = loopLength('clay', p), seen: { beat: number; who: string }[] = [];
  for (let b = from; b < to; b += 1 / 30) { const who = loopFrame('clay', p, b % L / L * TAU, L / 2, hold, playing).drawing.split(' ')[0]; if (seen.at(-1)?.who !== who) seen.push({ beat: b, who }); }
  return seen;
}
test('live: another one waits for the beat or the bar, Next counts each press once', () => {
  for (const [claySwap, lands] of [[1, 3], [2, 4]]) {
    const hold = new LoopHold(), p = { ...base('clay'), claySwap }; play(hold, p, 1, 2.2);
    const run = play(hold, { ...p, clayWho: 7 }, 2.2, 6); assert.deepEqual(run.map(r => r.who), ['0', '7']); assert.ok(Math.abs(run[1].beat - lands) < .2, `came at ${run[1].beat}`);
  }
  const hold = new LoopHold(), p = base('clay'), who = (q: Record<string, number>, a: number, b: number) => play(hold, q, a, b).at(-1)!.who;
  who(p, 0, 1); who({ ...p, clayNext: 1 }, 1, 3); assert.equal(who(p, 3, 6), '1'); who({ ...p, clayNext: 1 }, 6, 7); assert.equal(who(p, 7, 20), '2');
  assert.equal(who({ ...p, claySwap: 0, clayWho: 9 }, 20, 20.02), '11');
  who({ ...p, clayWho: 30 }, 21, 21.5); assert.equal(who(p, 21.5, 30), '2', 'a choice taken back changes nothing');
});
test('live: paused, a choice shows at once; a clock that steps back a little does not lose the change', () => {
  const hold = new LoopHold(), p = base('clay'); play(hold, p, 0, 1.5); assert.equal(play(hold, { ...p, clayWho: 5 }, 1.5, 1.52, false)[0].who, '5');
  const shaky = new LoopHold(); play(shaky, p, 0, 1); let last = ''; for (let b = 1, i = 0; b < 9; b += .05, i++) last = play(shaky, { ...p, clayWho: 3 }, b - (i % 7 ? 0 : .12), b - (i % 7 ? 0 : .12) + .01)[0].who; assert.equal(last, '3');
});
test('on a clock, one beat of the drawing falls on each beat or hit', () => {
  for (const kind of LOOP_KINDS) for (const Bars of [1, 4]) { const layer = createLayer(kind); Object.assign(layer.params, base(kind, { Bars }), { cycles: 2 }); assert.deepEqual(pulsesIn(layer, 'src', 'kick.count', 8), { perLoop: Bars * 8 }); }
});
test('on Every beat the drawing is on the same beat as the music, at any tempo, whatever the loop does', () => {
  for (const kind of LOOP_KINDS) for (const bpm of [90, 128]) {
    const layer = createLayer(kind), { perLoop } = pulsesIn(layer, 'src', 'tempo.every.4', 8), clock = new PulseClock(), L = loopLength(kind, layer.params), seen = new Set<string>();
    for (let t = 0; t < 12; t += 1 / 30) {
      const music = t * bpm / 60, loop = t / 8 % 1 * TAU, pulses = clock.step('tempo.every.4', { 'tempo.beat': Math.floor(music), 'tempo.phase': music % 1 }, 1 / 30, 0)!;
      const f = loopFrame(kind, { ...layer.params, [LOOP_PREFIX[kind] + 'Hold']: 0 }, loop + phaseShift(layer, 'src', pulses, perLoop, loop), 8); seen.add(f.drawing);
      const off = Math.abs(f.beat - music % L); assert.ok(Math.min(off, L - off) < 1e-6, `${kind}: beat ${f.beat} at ${music}`);
    }
    assert.ok(seen.size > 100, `${kind} moves`);
  }
});
