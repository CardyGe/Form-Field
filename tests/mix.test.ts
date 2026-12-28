import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer } from '../src/core/project';
import { FINISH_EFFECTS, hasPower } from '../src/ui/finish-rack';
import { HANDS, freeSide, glideAt, gripLayer, gripNow, onAir, startGlide } from '../src/mix/mix';
import { Pace, UNSEEN } from '../src/mix/pace';
import { MixSession, firstSet, masterLayer, presetDeck, readSet } from '../src/mix/session';

test('a deck reaches the picture only with its level up and the fader off the other end', () => {
  assert.deepEqual([onAir(HANDS, 0, 'blend'), onAir(HANDS, 1, 'blend')], [true, false]);
  assert.equal(onAir({ ...HANDS, fader: .01 }, 1, 'blend'), true);
  assert.equal(onAir({ ...HANDS, fader: .49 }, 1, 'cut'), false); assert.equal(onAir({ ...HANDS, fader: .5 }, 0, 'cut'), false);
  assert.equal(onAir({ ...HANDS, levels: [0, 1] }, 0, 'blend'), false);
});

test('a new look goes to the deck nobody sees; with both seen, to the one being edited', () => {
  assert.equal(freeSide(HANDS, 'blend', 0), 1); assert.equal(freeSide({ ...HANDS, fader: 1 }, 'blend', 1), 0);
  assert.equal(freeSide({ ...HANDS, fader: .5 }, 'blend', 1), 1); assert.equal(freeSide({ ...HANDS, fader: .5 }, 'blend', 0), 0);
});

test('the master effects let go leave every amount at exactly nothing, and held they are as set', () => {
  for (const effect of FINISH_EFFECTS.filter(hasPower)) {
    const layer = { ...createLayer('image'), rack: { [effect.id]: {} }, params: { ...createLayer('image').params, ...effect.power }, modulations: {} } as ReturnType<typeof createLayer>;
    const let_go = gripLayer(layer, 0), held = gripLayer(layer, 1);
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

test('the deck nobody sees is drawn small, and late frames shrink only what is on screen', () => {
  const pace = new Pace(), go = (seen: [boolean, boolean], ms: number, n: number) => { let s = pace.shares(seen, ms); for (let i = 1; i < n; i++) s = pace.shares(seen, ms); return s; };
  assert.deepEqual(go([true, false], 16.7, 200), [{ scale: 1, every: 1 }, UNSEEN]);
  assert.equal(go([true, false], 33.4, 21)[0].scale, .75); go([false, false], 16.7, 1); assert.equal(go([true, false], 16.7, 400)[0].scale, .75, 'it does not go up and down');
  const both = go([true, true], 33.4, 200); assert.equal(both[0].every, 2, 'they take turns at the last');
  assert.equal(go([false, true], 16.7, 5)[1].scale, 1, 'alone it is whole again');
  pace.fresh(0); assert.equal(go([true, false], 16.7, 5)[0].scale, 1);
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

test('emptying the master and adding to it again keeps working', () => {
  const s = new MixSession(); assert.ok(masterLayer(s.get().set.effects).params.liquidAmount > 0);
  s.editMaster(l => ({ ...l, params: {}, rack: {} })); assert.equal(s.hands().grip, 0);
  s.editMaster(l => ({ ...l, rack: { glow: {} } })); assert.equal(s.hands().grip, 1);
});
