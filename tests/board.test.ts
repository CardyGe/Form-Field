import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, readParameterDefinitions, visibleParameterDefinitions } from '../src/core/project';
import { KIND_LABELS } from '../src/core/library';
import type { LayerKind, Project } from '../src/shared/types';
import { FINISH_EFFECTS, addFinishEffect, finishRackEffects, isMuted, muteFinishEffect } from '../src/ui/finish-rack';
import { BoardHand, amountOf, atRest, boardLayer, boardList, controlOf, pace, reachOf, settled, shareIn, typeOf, withShare, type Target } from '../src/mix/board';
import { BOARD, type Board } from '../src/mix/mix';
import { MixSession, presetDeck } from '../src/mix/session';

const effect = (id: string) => FINISH_EFFECTS.find(e => e.id === id)!;
const withEffect = (id: string, kind: LayerKind = 'iris') => { const layer = createLayer(kind); return addFinishEffect(layer, effect(id), visibleParameterDefinitions(layer)); };
const board = (more: Partial<Board>): Board => ({ ...BOARD, layer: 'a', ...more });
const project = (layer: ReturnType<typeof createLayer>): Project => ({ ...createProject(), layers: [layer] });

test('every instrument but Meridian and Image has a list, every effect has one, and each names real settings, types and controls', () => {
  const faults: string[] = [];
  const check = (name: string, kind: LayerKind, device: string) => {
    const list = boardList(kind, device), defs = new Map(readParameterDefinitions(kind).map(d => [d.key, d]));
    if (!list) { faults.push(`${name}: no list`); return; }
    const inside = (key: string, ...values: (number | null)[]) => { const d = defs.get(key); if (!d) faults.push(`${name}: ${key}`); else for (const v of values) if (v !== null && (v < d.min || v > d.max)) faults.push(`${name}: ${key} ${v}`); };
    if (list.type) { const d = defs.get(list.type[0]); if (!d || list.type[1].length !== d.max - d.min + 1) faults.push(`${name}: types`); }
    for (const control of [...list.controls, ...Object.values(list.swap ?? {}).flatMap(s => Object.values(s))]) for (const [key, low, high] of (control?.slice(1) ?? []) as unknown as Target[]) inside(key, low, high);
    for (const [, x, y] of list.pads) if (!list.controls[x] || !list.controls[y]) faults.push(`${name}: pad`);
    for (const hit of list.hits) for (const [key, value] of hit.slice(1) as unknown as [string, number][]) inside(key, value);
  };
  for (const kind of Object.keys(KIND_LABELS) as LayerKind[]) if (kind !== 'meridian' && kind !== 'image') check(KIND_LABELS[kind], kind, 'src');
  for (const e of FINISH_EFFECTS) check(e.label, 'iris', e.id);
  assert.deepEqual(faults, []);
});

test('at rest the very same look comes back, and a control moves only its own settings, each way', () => {
  const layer = withEffect('chrome'); assert.equal(boardLayer(layer, BOARD), layer); assert.equal(boardLayer(layer, { to: { 'src.0': 0 }, type: {} }), layer);
  const hand = new BoardHand(BOARD), look = project(layer); hand.follow(BOARD, .1); assert.equal(hand.wear(look), look);
  const control = controlOf(layer, 'src.0')!, [low, high] = reachOf(layer, control), to = high || low, moved = boardLayer(layer, { to: { 'src.0': to }, type: {} });
  const keys = Object.keys(moved.params).filter(k => moved.params[k] !== layer.params[k]); assert.ok(keys.length); assert.ok(keys.every(k => control.slice(1).some(t => t[0] === k)));
  assert.equal(boardLayer(layer, { to: { 'nothing.0': 1, 'src.99': 1, 'chrome.x': 1 }, type: { nothing: 3 } }), layer, 'what is not there does nothing');
});

test('a control glides to the hand, gets there, and glides home; another layer or a settled look goes there at once', () => {
  const layer = { ...withEffect('chrome'), id: 'a' }, look = project(layer), to = reachOf(layer, controlOf(layer, 'src.0')!)[1] || -1, up = board({ to: { 'src.0': to } }), hand = new BoardHand(BOARD);
  const there = JSON.stringify(boardLayer(layer, up).params), now = () => JSON.stringify(hand.wear(look).layers[0].params);
  assert.equal(hand.follow(up, .016), true); assert.notEqual(now(), there); assert.notEqual(hand.wear(look), look);
  for (let i = 0; i < 60; i++) hand.follow(up, .016); assert.equal(now(), there); assert.equal(hand.follow(up, .016), false, 'nothing more to draw anew');
  const home = board({}); for (let i = 0; i < 60; i++) hand.follow(home, .016); assert.equal(hand.wear(look), look);
  hand.follow({ ...up, cut: 1 }, .001); assert.equal(now(), there, 'at once');
  hand.follow({ ...up, layer: 'b', cut: 1 }, .001); assert.equal(hand.wear(look), look, 'they are on the other look now');
  assert.equal(new BoardHand(up).wear(look).layers[0].params !== layer.params, true, 'a window that opens finds them where they are');
});

test('a hold brings in an effect that is out or off, and leaves nothing when it is let go', () => {
  for (const off of [false, true]) {
    let layer = { ...withEffect('chrome'), id: 'a' }; if (off) layer = muteFinishEffect(withShare(layer, 'chrome', .8), effect('chrome'), visibleParameterDefinitions(layer));
    const hand = new BoardHand(BOARD), look = project(layer), { d, usual } = amountOf(layer, 'chrome')!, amount = () => hand.wear(look).layers[0].params[d.key];
    assert.equal(shareIn(layer, 'chrome'), 0); for (let i = 0; i < 60; i++) hand.follow(board({ down: ['chrome.0'] }), .016);
    assert.ok(Math.abs(amount() - usual) < 1e-6, `${amount()}`); for (let i = 0; i < 80; i++) hand.follow(board({}), .016); assert.equal(hand.wear(look), look);
  }
});

test('a type held shows in its place, and what it does can become the look without the picture changing', () => {
  const kind = (Object.keys(KIND_LABELS) as LayerKind[]).find(k => boardList(k, 'src')?.type && Object.keys(boardList(k, 'src')!.swap ?? {}).length)!, layer = createLayer(kind), own = typeOf(layer, 'src'), other = own ? 0 : 1;
  assert.equal(typeOf(boardLayer(layer, { to: {}, type: { src: other } }), 'src'), other);
  const held = board({ to: { 'src.0': reachOf(layer, controlOf(layer, 'src.0'))[1] || -1 }, type: { src: other } }), seen = boardLayer(layer, held), kept = settled(layer, held);
  assert.deepEqual(kept.layer.params, seen.params); assert.equal(atRest(kept.board), true); assert.equal(kept.board.cut, 1);
});

test('up is how much: an effect that is off comes on for it', () => {
  const layer = withEffect('mirror'), defs = visibleParameterDefinitions(layer), off = muteFinishEffect(withShare(layer, 'mirror', .7), effect('mirror'), defs);
  assert.ok(isMuted(off, effect('mirror'))); const on = withShare(off, 'mirror', .25); assert.equal(isMuted(on, effect('mirror')), false); assert.ok(Math.abs(shareIn(on, 'mirror') - .25) < .02);
});

test('the pace: as made in the middle, still half-way left, backwards all the way, four times right', () => {
  assert.deepEqual([pace(0), pace(-.5), pace(-1), pace(1)], [1, 0, -1, 4]);
  const hand = new BoardHand(BOARD); for (let i = 0; i < 80; i++) hand.follow(board({ speed: -1 }), .016); assert.equal(hand.rate, -1);
  const ink = createLayer('livingink'); assert.equal(hand.paceOf(project({ ...ink, params: { ...ink.params, inkMode: 2, loopReturn: 0 } })), 0, 'what grows to an end never runs back');
});

// ---- the session ----
const ids = (s: MixSession, side: 0 | 1) => finishRackEffects(s.layerOf(side)!, visibleParameterDefinitions(s.layerOf(side)!)).map(e => e.id);
Object.assign(globalThis, { window: {} });
const started = async () => { const s = new MixSession(); await s.start(); return s; };
const params = (s: MixSession, side: 0 | 1 = 0) => s.shown(side)!.params;
/** A control of the instrument on deck 1, how far it goes, and a setting it moves. */
const first = (s: MixSession) => { const layer = s.layerOf(0)!, control = controlOf(layer, 'src.0')!, to = reachOf(layer, control)[1] || -1, seen = boardLayer(layer, { to: { 'src.0': to }, type: {} }); return { id: 'src.0', to, key: (control.slice(1) as unknown as Target[]).map(t => t[0]).find(k => seen.params[k] !== layer.params[k])! }; };

test('one drag, up and across, is one step of Undo; Keep is one more, and neither changes what is seen', async () => {
  const s = await started(); s.load(presetDeck('eye-amber'), 0); const look = s.layerOf(0)!, { id, to } = first(s);
  s.turn(0, { [id]: to / 2 }, 'drag'); s.editDeck(0, l => withShare(l, ids(s, 0)[0], .5), 'drag'); s.turn(0, { [id]: to }, 'drag');
  const seen = params(s); s.undo(); assert.deepEqual(params(s), look.params); s.redo(); assert.deepEqual(params(s), seen);
  s.keep(0); assert.deepEqual(s.layerOf(0)!.params, seen); assert.equal(atRest(s.board(0)), true); assert.deepEqual(params(s), seen);
  s.undo(); assert.notDeepEqual(s.layerOf(0)!.params, seen); assert.deepEqual(params(s), seen);
});

test('another hand on a setting the board holds is never masked: the rest of that control stays, and what was asked for is seen', async () => {
  const s = await started(); s.load(presetDeck('eye-amber'), 0); const { id, to, key } = first(s), was = s.layerOf(0)!.params[key]; s.turn(0, { [id]: to });
  const others = { ...params(s) }; s.editDeck(0, l => ({ ...l, params: { ...l.params, [key]: was } }));
  assert.equal(params(s)[key], was); assert.equal(s.board(0).to[id], undefined); for (const k of Object.keys(others)) if (k !== key) assert.equal(params(s)[k], others[k], k);
});

test('nothing stays pressed: another look, the effect taken off, the screen left, or a view changed', async () => {
  const s = await started(); s.load(presetDeck('eye-amber'), 0); const fx = ids(s, 0)[0], down = () => [...s.board(0).down, s.hands().thrown].filter(Boolean);
  const hold = () => { s.press(0, `${fx}.0`, true); s.throwIn('liquid'); assert.equal(down().length, 2); };
  hold(); s.letGo(); assert.deepEqual(down(), []); hold(); s.show(false); assert.deepEqual(down(), []);
  hold(); s.throwIn(null); s.editDeck(0, l => ({ ...l, rack: Object.fromEntries(Object.entries(l.rack!).filter(([id]) => id !== fx)), params: { ...createLayer(l.kind).params } })); assert.deepEqual(down(), []);
  s.press(0, 'src.0', true); s.load(presetDeck('medusa-bloom'), 0); assert.deepEqual(down(), []);
  hold(); s.setView('edit'); assert.deepEqual(down(), []);
});

test('Edit shows what was seen in Play, as one step of Undo, and Undo never changes the view', async () => {
  const s = await started(); s.load(presetDeck('eye-amber'), 0); const { id, to } = first(s); s.turn(0, { [id]: to }); const seen = params(s);
  s.setView('edit'); assert.deepEqual(s.layerOf(0)!.params, seen); s.undo(); assert.equal(s.get().set.view, 'edit'); assert.deepEqual(params(s), seen);
});

test('in Play a deck keeps its effects under a new look; a look with its own keeps those; a copy is exact; in Edit nothing is added', async () => {
  const s = await started(); assert.equal(ids(s, 0).length, 7); assert.deepEqual(ids(s, 0).filter(id => shareIn(s.layerOf(0)!, id)), ['glow'], 'Bloom has a little Glow of its own');
  s.load(null, 0); s.load(presetDeck('eye-amber'), 0); assert.equal(ids(s, 0).length, 7);
  const mine = ids(s, 0); s.editDeck(0, l => withShare(l, 'mirror', .5)); s.turn(0, { 'mirror.0': .4, 'src.0': .4 }); s.load(presetDeck('eye-amber'), 0);
  assert.deepEqual(ids(s, 0), mine); assert.ok(Math.abs(shareIn(s.layerOf(0)!, 'mirror') - .5) < .02); assert.deepEqual(s.board(0).to, { 'mirror.0': .4 }); assert.equal(s.board(0).layer, s.layerOf(0)!.id);
  s.load(presetDeck('medusa-bloom'), 0); assert.equal(ids(s, 0).length, 8); assert.equal(shareIn(s.layerOf(0)!, 'mirror'), 0); assert.ok(shareIn(s.layerOf(0)!, 'glow') > .1);
  s.load(s.shownDeck(0), 1, true); assert.deepEqual(s.layerOf(1)!.params, s.shown(0)!.params);
  s.setView('edit'); s.load(presetDeck('eye-amber'), 0); assert.equal(ids(s, 0).length, 0);
});
