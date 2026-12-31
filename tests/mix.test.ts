import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer } from '../src/core/project';
import { FINISH_EFFECTS, hasPower } from '../src/ui/finish-rack';
import { HANDS, eqGain, freeSide, glideAt, gripLayer, gripNow, onAir, startGlide } from '../src/mix/mix';
import { Pace, Rhythm, UNSEEN } from '../src/mix/pace';
import { NO_STEP } from '../src/map/undo-group';
import { MixSession, firstSet, presetDeck, readSet } from '../src/mix/session';

test('a deck reaches the picture only with its level up and the fader off the other end', () => {
  assert.deepEqual([onAir(HANDS, 0, 'blend'), onAir(HANDS, 1, 'blend')], [true, false]);
  assert.equal(onAir({ ...HANDS, fader: .01 }, 1, 'blend'), true);
  assert.equal(onAir({ ...HANDS, fader: .49 }, 1, 'cut'), false); assert.equal(onAir({ ...HANDS, fader: .5 }, 0, 'cut'), false);
  assert.equal(onAir({ ...HANDS, levels: [0, 1] }, 0, 'blend'), false);
});

test('an EQ knob: nothing at the bottom, exactly as it was in the middle, always rising', () => {
  assert.deepEqual([eqGain(0), eqGain(.5), eqGain(1)], [0, 1, 3]);
  for (let i = 0; i < 100; i++) assert.ok(eqGain((i + 1) / 100) > eqGain(i / 100));
});

test('a new look goes to the deck nobody sees; with both seen, to the one being edited', () => {
  assert.equal(freeSide(HANDS, 'blend', 0), 1); assert.equal(freeSide({ ...HANDS, fader: 1 }, 'blend', 1), 0);
  assert.equal(freeSide({ ...HANDS, fader: .5 }, 'blend', 1), 1); assert.equal(freeSide({ ...HANDS, fader: .5 }, 'blend', 0), 0);
});

test('the master effects let go leave every amount at exactly nothing, and held they are as set', () => {
  for (const effect of FINISH_EFFECTS.filter(hasPower)) {
    const layer = { ...createLayer('image'), rack: { [effect.id]: {} }, params: { ...createLayer('image').params, ...effect.power }, modulations: {} } as ReturnType<typeof createLayer>;
    const let_go = gripLayer(layer, () => 0), held = gripLayer(layer, id => id === effect.id ? 1 : 0);
    for (const key of Object.keys(effect.power)) { assert.equal(let_go.params[key], 0, `${effect.id} ${key}`); assert.equal(held.params[key], layer.params[key], `${effect.id} ${key}`); }
  }
});

test('with the fader, the effects are gone at both ends and full in the middle', () => {
  assert.ok(gripNow({ fader: 0, grip: 1 }, true) === 0 && gripNow({ fader: 1, grip: 1 }, true) < 1e-9 && gripNow({ fader: .5, grip: 1 }, true) === 1);
  assert.equal(gripNow({ fader: 0, grip: .4 }, false), .4);
});

test('a timed move lands on the bar nearest to its length, and exactly on its end', () => {
  const g = startGlide(0, 1, 8, 1000, { bpm: 120, beat: 1.5 }); // bars at 4, 8, 12: 9.5 beats on is nearest 8
  assert.equal(g.duration, 6.5 * 500); assert.deepEqual(glideAt(g, 1000 + g.duration), { value: 1, done: true }); assert.equal(glideAt(g, 1000).value, 0);
  assert.equal(startGlide(0, 1, 4, 0, { bpm: 120, beat: 3.9 }).duration >= 2 * 500, true, 'never less than half of it');
  assert.deepEqual(glideAt(startGlide(0, 1, 0, 5, {}), 5), { value: 1, done: true }); assert.equal(startGlide(0, 1, 2, 0, {}).duration, 1000);
});

test('the deck nobody sees is drawn small, and late frames shrink only the scene they came in', () => {
  const pace = new Pace(), one: [boolean, boolean] = [true, false], two: [boolean, boolean] = [false, true];
  const go = (seen: [boolean, boolean], ms: number, n: number, more = {}) => { let s = pace.shares({ seen, treated: false, loading: false, ...more }, ms); for (let i = 1; i < n; i++) s = pace.shares({ seen, treated: false, loading: false, ...more }, ms); return s; };
  assert.deepEqual(go(one, 16.7, 201), [{ scale: 1, every: 1 }, UNSEEN]);
  assert.equal(go(one, 33.4, 200, { loading: true })[0].scale, 1, 'a load is not the deck being slow');
  assert.equal(go(one, 16.7, 5)[0].scale, 1);
  const both = go([true, true], 33.4, 200); assert.equal(both[0].every, 2, 'they take turns at the last');
  assert.equal(go(two, 33.4, 200, { treated: true })[1].scale, .5, 'the effects are what is slow');
  assert.equal(go(two, 16.7, 5)[1].scale, 1, 'let go, the deck they leave behind is whole');
  go(two, 33.4, 21); const soft = go(two, 16.7, 40)[1].scale; assert.ok(soft < 1); assert.equal(go(two, 16.7, 400)[1].scale, soft, 'it does not grow by itself');
  go(one, 16.7, 5); assert.equal(go(two, 16.7, 5)[1].scale, soft, 'over and back at once, it does not try what was just too much');
  go(one, 16.7, 1300); assert.ok(go(two, 16.7, 5)[1].scale > soft, 'coming back later it tries again');
});

test('frames keep an even rhythm: never piled up, every other refresh where a fast screen is too much, and all of them again when there is time', () => {
  // A graphics card that takes this long for each frame, one after another.
  const card = (rhythm: Rhythm, refresh: number, cost: (n: number) => number, refreshes: number) => { const gaps: number[] = [], sent: number[] = []; let done = 0, last = 0, most = 0;
    for (let i = 1; i <= refreshes; i++) { const now = i * refresh; while (sent.length && sent[0] <= now) sent.shift(); if (!rhythm.due(now, sent.length < 3, !sent.length)) continue; done = Math.max(now, done) + cost(i); sent.push(done); most = Math.max(most, sent.length); gaps.push(Math.round((now - last) / refresh)); last = now; }
    return { gaps, most }; };
  const easy = new Rhythm(), quick = card(easy, 8.33, () => 5, 400); assert.deepEqual([easy.every, new Set(quick.gaps).size], [1, 1]);
  const hard = new Rhythm(), slow = card(hard, 8.33, () => 13, 600); assert.equal(hard.every, 2); assert.deepEqual([...new Set(slow.gaps.slice(60, 160))], [2]); assert.ok(slow.most <= 3);
  const long = card(new Rhythm(), 8.33, () => 13, 7200).gaps.slice(60); assert.ok(long.filter(g => g !== 2).length < long.length * .04, 'a minute of too much: it seldom tries');
  const over = new Rhythm(), eased = card(over, 8.33, n => n < 300 ? 13 : 4, 900); assert.equal(over.every, 1, 'lighter again, it draws on every refresh'); assert.deepEqual([...new Set(eased.gaps.slice(-50))], [1]);
  const sixty = new Rhythm(); card(sixty, 16.67, () => 20, 600); assert.equal(sixty.every, 1, 'a 60 Hz screen shows all it can get');
});

test('a saved set reads back; a broken deck is reported and the rest kept', () => {
  const set = firstSet(); assert.ok(set.decks[0] && set.decks[1]);
  assert.deepEqual(readSet(JSON.parse(JSON.stringify({ version: 1, ...set }))), { set: JSON.parse(JSON.stringify(set)), damaged: false });
  const broken = readSet({ ...set, decks: [{ broken: true }, JSON.parse(JSON.stringify(set.decks[1]))], style: 'nonsense', length: 3 });
  assert.equal(broken.damaged, true); assert.equal(broken.set.decks[0], null); assert.equal(broken.set.decks[1]?.name, set.decks[1]!.name); assert.equal(broken.set.style, 'blend'); assert.equal(broken.set.length, 8);
  assert.equal(readSet(null).damaged, false); assert.equal(readSet('x').damaged, true);
});

test('a look goes on as a copy, one drag is one step of Undo, and the hands are not undone', () => {
  const s = new MixSession(), look = presetDeck('neon-knot')!, was = s.get().set.decks;
  assert.equal(s.load(look), 1); assert.notEqual(s.get().set.decks[1]!.id, look.id); assert.equal(s.get().part, 1);
  s.setHands({ fader: .3 });
  for (const v of [.1, .2, .3]) s.editDeck(1, l => ({ ...l, opacity: v }), 'drag');
  s.undo(); assert.equal(s.layerOf(1)!.opacity, look.layers[0].opacity); assert.equal(s.hands().fader, .3);
  s.undo(); assert.equal(s.get().set.decks[1], was[1]); s.redo(); s.redo(); assert.equal(s.layerOf(1)!.opacity, .3);
});

test('an Auto run changes a layer that is not in hand, and only its first change is a step of Undo', () => {
  const s = new MixSession(), look = presetDeck('neon-knot')!, under = { ...look.layers[0], id: 'under' }, layer = (id: string) => s.get().set.decks[1]!.layers.find(l => l.id === id)!.opacity;
  s.load({ ...look, layers: [look.layers[0], under] }, 1); const top = look.layers[0].id, auto = (opacity: number, merge?: string) => s.editLayer(1, 'under', l => ({ ...l, opacity }), merge);
  auto(.9); s.editDeck(1, l => ({ ...l, opacity: .5 }), 'drag'); auto(.8, NO_STEP); s.editDeck(1, l => ({ ...l, opacity: .4 }), 'drag'); auto(.7, NO_STEP);
  assert.deepEqual([layer(top), layer('under')], [.4, .7]);
  s.undo(); assert.deepEqual([layer(top), layer('under')], [look.layers[0].opacity, .9]); auto(.6, NO_STEP); s.redo(); assert.equal(layer(top), .4);
  s.undo(); s.undo(); assert.equal(layer('under'), under.opacity);
});

/** A session whose timed moves are taken by hand: `at` seconds on, everything is where it would be. */
function played() {
  const s = new MixSession(); let now = 0; const frames: ((t: number) => void)[] = [], real = performance.now;
  Object.assign(globalThis, { requestAnimationFrame: (f: (t: number) => void) => frames.push(f), cancelAnimationFrame: () => { frames.length = 0; } });
  performance.now = () => now; s.setLength(4); // two seconds at the usual tempo
  return { s, on(seconds: number) { now += seconds * 1000; frames.splice(0).forEach(f => f(now)); }, end() { performance.now = real; } };
}
const rounded = (pads: Readonly<Record<string, number>>) => Object.fromEntries(Object.entries(pads).filter(([, v]) => v).map(([k, v]) => [k, +v.toFixed(3)]));

test('a pad builds its effect in, several are in at once, and each leaves by itself', () => {
  const { s, on, end } = played();
  try {
    assert.equal(s.bank().length, 8); assert.equal(s.holding(), false);
    s.pad('liquid'); assert.equal(s.padIn('liquid'), true); on(1); assert.deepEqual(rounded(s.hands().pads), { liquid: .5 }); on(1); assert.deepEqual(rounded(s.hands().pads), { liquid: 1 });
    s.pad('chrome'); on(2); assert.deepEqual(rounded(s.hands().pads), { liquid: 1, chrome: 1 });
    s.pad('liquid'); on(2); assert.deepEqual(rounded(s.hands().pads), { chrome: 1 }); assert.equal(s.hands().pads.liquid, 0);
    s.pad('chrome'); on(2); assert.equal(s.holding(), false); s.toggleHold(); on(2); assert.deepEqual(rounded(s.hands().pads), { chrome: 1 }, 'Take hold brings back the last one');
  } finally { end(); }
});

test('Let go takes every effect out and Take hold brings the same ones back; a pad pressed after Let go comes in alone, without a jump', () => {
  const { s, on, end } = played(), shown = () => rounded(Object.fromEntries(Object.entries(s.hands().pads).map(([k, v]) => [k, v * s.hands().grip])));
  try {
    s.pad('liquid'); s.pad('neon'); on(2); s.toggleHold(); on(2); assert.deepEqual(shown(), {}); assert.equal(s.holding(), false);
    s.toggleHold(); on(2); assert.deepEqual(shown(), { liquid: 1, neon: 1 });
    s.toggleHold(); on(1); const before = shown(); assert.deepEqual(before, { liquid: .5, neon: .5 }); s.pad('chrome'); assert.deepEqual(shown(), before); on(2); assert.deepEqual(shown(), { chrome: 1 });
    s.toggleHold(); on(2); s.pad('mirror'); on(2); assert.deepEqual(shown(), { mirror: 1 });
  } finally { end(); }
});

test('Hold brought up by hand from rest brings an effect with it, and rests when the last one has left', () => {
  const { s, on, end } = played();
  try {
    s.setHands({ grip: .3 }); assert.equal(s.hands().pads.liquid, 1); s.setHands({ grip: .6 }); assert.deepEqual(rounded(s.hands().pads), { liquid: 1 });
    s.pad('liquid'); on(1); assert.equal(s.hands().grip, .6); on(1); assert.equal(s.hands().grip, 0); s.setHands({ grip: 1 }); assert.deepEqual(rounded(s.hands().pads), { liquid: 1 });
  } finally { end(); }
});

test('an effect that comes with an amount of its own keeps it', () => {
  const s = new MixSession(); s.editMaster(l => ({ ...l, params: {}, rack: {} }));
  s.editMaster(l => ({ ...l, params: { ...l.params, glowMix: .13 }, rack: { glow: {} } })); assert.equal(s.get().set.effects.params.glowMix, .13);
});

test('a new effect stands ready, out; the bank holds eight', () => {
  const s = new MixSession(), add = (id: string) => s.editMaster(l => ({ ...l, rack: { ...l.rack, [id]: {} } }));
  assert.equal(add('glow'), false); s.setHands({ grip: 1, pads: { glow: 1 } });
  s.editMaster(l => { const { liquid: _, ...rack } = l.rack!; return { ...l, rack, params: { ...l.params, liquidAmount: 0 } }; }); assert.equal(s.bank().length, 7);
  assert.equal(add('glow'), true); assert.ok(s.get().set.effects.params.glowMix > 0); assert.equal(s.padIn('glow'), false); assert.equal(s.hands().pads.glow, 0);
});
