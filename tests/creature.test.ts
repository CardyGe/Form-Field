import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, MAX, build, type When } from '../src/core/creature-bodies';
import { CREATURE_BODIES, CreatureHold, creatureFrame, individual, loopBeats, type CreatureFrame } from '../src/core/creature';
import { INSTRUMENT_PARAMETERS } from '../src/core/instruments';

const TAU = Math.PI * 2, base: Record<string, number> = { seed: 1729, ...Object.fromEntries(INSTRUMENT_PARAMETERS.creature.map(d => [d.key, d.default])) };
const draw = (f: CreatureFrame) => Object.values(build(f.id, f.body, f.t, f.shape, f.when)).flatMap(v => typeof v === 'number' ? [v] : [...v]);
const far = (a: number[], b: number[]) => { assert.equal(a.length, b.length); return a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0); };
const at = (p: Record<string, number>, beat: number) => creatureFrame(p, beat / loopBeats(p) * TAU, 10);

test('the Body control lists every body', () => {
  const d = (key: string) => INSTRUMENT_PARAMETERS.creature.find(d => d.key === key)!;
  assert.equal(d('critBody').max, BODIES.length); assert.equal(CREATURE_BODIES.length, BODIES.length + 1); assert.equal(d('critCross').max, BODIES.length + 1);
});

test('every body has whole numbers of parts the shader has room for, and stays the same creature through its life', () => {
  for (let body = 0; body < BODIES.length; body++) for (let id = 1; id < 40; id += 3) for (const s of [0, 1]) {
    let mark: number | undefined;
    for (const t of [0, .05, .2, .37, .5, .62, .7, .85, .95, 1]) {
      const P = build(id, body, t, { swell: s * 1.3, holes: s, tear: s, strange: 1, cross: id % 3 ? -1 : id % 13 }, { n: 3, k: 1 } as When);
      assert.ok(Object.values(P).flatMap(v => typeof v === 'number' ? [v] : [...v]).every(Number.isFinite), `${BODIES[body]} ${id} ${t}`);
      assert.ok(P.over.every(n => n <= 0), `${BODIES[body]} ${id}: over ${P.over}`); assert.equal(P.hole.length, MAX.hole * 4);
      assert.equal(mark ??= P.mark, P.mark);
    }
  }
});

test('a loop closes: the same drawings one loop later, and no jump where its end meets its start', () => {
  for (const critLife of [0, 1]) for (const critBars of [1, 3, 4]) for (const critCast of [1, 2]) for (let critBody = 1; critBody <= BODIES.length; critBody += 2) {
    const p = { ...base, critLife, critBars, critCast, critBody, critStrange: 1 }, L = loopBeats(p);
    for (const beat of [.5, 1.75, L * .6]) assert.equal(far(draw(at(p, beat)), draw(at(p, beat + L))), 0);
    if (critLife || critCast > 1) continue;
    const smooth = { ...p, critHold: 0, critPulse: 0 }, e = 1e-5;
    assert.ok(far(draw(at(smooth, L - e)), draw(at(smooth, 0))) < .01, `${CREATURE_BODIES[critBody]} jumps at the join, ${critBars} bars`);
  }
});

test('creatures take turns on the bar, and each bursts on its first beat', () => {
  const p = { ...base, critBars: 5, critCast: 3 }, w = { body: 0, cross: 0, who: 0, seed: 1729 };
  const seen: string[] = []; for (let b = 0; b < 20; b += .5) { const f = at(p, b), who = `${f.id}${f.when.te! >= .81 ? ' bursts' : ''}`; if (seen.at(-1)?.slice(3) !== who) seen.push(`${String(Math.floor(b)).padStart(2, '0')} ${who}`); }
  const [a, b, c] = [0, 1, 2].map(i => individual(w, i).id);
  assert.ok(seen.some(s => s === `08 ${a} bursts`) && seen.some(s => s === `12 ${b} bursts`) && seen[0] === `00 ${c} bursts`, seen.join());
  assert.equal(new Set([a, b, c]).size, 3);
});

test('one always lands on the beat, at any loop length', () => {
  for (const seconds of [2, 6.3, 10, 47]) for (const critBars of [1, 4, 16]) for (const critHold of [.1, .5, 1]) {
    const p = { ...base, critBars, critHold }; for (let b = 0; b < loopBeats(p); b++) assert.equal(creatureFrame(p, (b + 1e-6) / loopBeats(p) * TAU, seconds).phase * loopBeats(p), b);
  }
});

/** Plays from one beat to another, sixty pictures a second at 120 BPM. */
function play(hold: CreatureHold, p: Record<string, number>, from: number, to: number): { beat: number; f: CreatureFrame }[] {
  const out = [], L = loopBeats(p); for (let b = from; b < to; b += 1 / 30) out.push({ beat: b, f: creatureFrame(p, b % L / L * TAU, L / 2, hold, true) }); return out;
}
test('live: a new creature waits for the beat or the bar, the old one bursts, the new one grows', () => {
  for (const [critSwap, lands] of [[1, 3], [2, 4]]) for (const critLife of [0, 1]) {
    const hold = new CreatureHold(), p = { ...base, critBody: 1, critSwap, critLife }, next = { ...p, critBody: 5 }; play(hold, p, 1, 2.2);
    const run = play(hold, next, 2.2, 14), old = run.filter(r => r.f.body === 0), young = run.filter(r => r.f.body === 4);
    assert.ok(Math.abs(young[0].beat - lands - 2) < .2, `born at ${young[0].beat}`); assert.ok(old.at(-1)!.beat < young[0].beat);
    const first = old.find(r => r.f.when.te! >= .81)!; assert.ok(Math.abs(first.beat - lands) < .2, `burst at ${first.beat}`);
    assert.ok(young[0].f.t < .1 && young.some(r => r.f.t >= .5)); assert.ok(old.at(-1)!.f.when.te! > .95);
    let last = old[0]; for (const r of [...old, ...young].slice(1)) { if (r.f.body === last.f.body && r.f.when.te! < .8) assert.ok(r.f.t - last.f.t < .2 && last.f.t - r.f.t < .3 || critLife === 1 && last.f.t > .75, `jumps from ${last.f.t} to ${r.f.t} at ${r.beat}`); last = r; }
  }
});
test('live: Next counts each press once, Cut changes at once, a choice taken back changes nothing', () => {
  const hold = new CreatureHold(), p = { ...base, critBody: 3 }, id = (n: number) => individual({ body: 3, cross: 0, who: n, seed: 1729 }, 0).id;
  play(hold, p, 0, 1); play(hold, { ...p, critNext: 1 }, 1, 2); assert.equal(play(hold, p, 2, 6).at(-1)!.f.id, id(1));
  play(hold, { ...p, critNext: 1 }, 6, 7); assert.equal(play(hold, p, 7, 11).at(-1)!.f.id, id(2));
  assert.equal(play(hold, { ...p, critSwap: 0, critWho: 9 }, 11, 11.2)[0].f.id, id(11));
  const calm = new CreatureHold(); play(calm, p, 0, 1); play(calm, { ...p, critBody: 7 }, 1.1, 1.5); assert.ok(play(calm, p, 1.5, 8).every(r => r.f.body === 2 && r.f.when.te! < .81));
});
test('live: paused it stays as it is, a choice shows at once, and moving through the loop shows the loop', () => {
  const hold = new CreatureHold(), p = { ...base, critBody: 1 }, L = loopBeats(p); play(hold, p, 0, 1); play(hold, { ...p, critBody: 5 }, 1, 4.6);
  const q = { ...p, critBody: 5 }, phase = 4.6 / L * TAU, live = creatureFrame(q, phase, 8, hold, true);
  assert.deepEqual(draw(creatureFrame(q, phase, 8, hold, false)), draw(live)); assert.ok(live.t < .5);
  assert.equal(creatureFrame({ ...q, critBody: 9 }, phase, 8, hold, false).body, 8);
  const there = 11 / L * TAU; assert.deepEqual(draw(creatureFrame(q, there, 8, hold, false)), draw(creatureFrame(q, there, 8)));
});
test('live: a clock that steps back a little, or stalls, does not lose the change', () => {
  const hold = new CreatureHold(), p = { ...base, critBody: 1, critHold: 0 }, L = loopBeats(p), see = (q: Record<string, number>, b: number) => creatureFrame(q, b % L / L * TAU, 8, hold, true);
  for (let b = 0; b < 1; b += .05) see(p, b); see({ ...p, critNext: 1 }, 1);
  let f = see(p, 1.05); for (let b = 1.1; b < 9; b += .05) f = see(p, b - (Math.round(b * 20) % 7 ? 0 : .12));
  const next = individual({ body: 1, cross: 0, who: 1, seed: 1729 }, 0).id; assert.equal(f.id, next); assert.equal(see(p, 13).id, next);
});
