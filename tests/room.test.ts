import assert from 'node:assert/strict';
import test from 'node:test';
import { flowWaiting, runOn } from '../src/rack/rail';
import { RAIL, mostRows, railRoom, shareWidth, tightRoom, wholeRoom, type RoomDevice, type RoomFor } from '../src/rack/room';
import { readPins } from '../src/ui/rack/rack-store';

const effects = (n: number): RoomDevice[] => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, columns: 1, two: true }));
/** Create's row: the instrument, its effects and the layer. `open` leaves the instrument out only where it is folded. */
const row = (n: number, src: Partial<RoomDevice> = {}, list = effects(n)): RoomDevice[] => [{ id: 'src', columns: 4, ...src }, ...list, { id: 'layer', columns: 1 }];
const room = (width: number, n: number, more: Partial<RoomFor> = {}) => railRoom({ width, dials: true, add: true, keep: true, devices: row(n), open: ['src', ...effects(n).map(e => e.id)], ...more });
const used = (r: ReturnType<typeof room>, devices: readonly RoomDevice[]) => r.column * (devices.reduce((sum, d) => sum + (r.open.has(d.id) ? d.columns : 0), 0) + r.two.size + r.faces.size + [...r.extra.values()].reduce((a, b) => a + b, 0) + Number(r.options)) + r.free;

test('two and six effects at the usual window sizes, as the design has them', () => {
  const seen = (width: number, n: number) => { const r = room(width, n); return [r.open.size - 1, r.two.size, Math.round(r.column)]; };
  assert.deepEqual(seen(1280, 2), [2, 0, 139]); assert.deepEqual(seen(1280, 6), [1, 0, 141]);
  assert.deepEqual(seen(1512, 2), [2, 2, 133]); assert.deepEqual(seen(1512, 6), [3, 0, 134]);
  assert.deepEqual([room(1920, 6).open.size - 1, Math.round(room(1920, 6).column)], [6, 134]);
});
test('columns fill the width, and none is under the least', () => {
  for (const width of [1100, 1280, 1512, 1920, 2560]) for (let n = 0; n < 9; n++) for (const main of [2, 3, 4]) for (const dials of [true, false]) {
    const devices = row(n, { columns: main, face: true, waiting: 5 }, effects(n).map((e, i) => ({ ...e, face: !(i % 2) }))), r = room(width, n, { dials, devices });
    if (r.scrolls) { assert.ok(r.column >= RAIL.least && r.open.size < 3); continue; }
    assert.ok(r.column >= RAIL.least); assert.ok(Math.abs(used(r, devices) - r.across) < 1e-6);
  }
});
test('the last opened comes first, first columns before second ones, and the picture before what waits', () => {
  assert.deepEqual([...room(1280, 6, { open: ['src', 'e4', 'layer', 'e1'] }).open], ['src', 'e4']);
  const three = room(1512, 6, { open: ['src', 'e4', 'layer', 'e1'] }); assert.deepEqual([...three.open], ['src', 'e4', 'layer', 'e1']); assert.equal(three.two.size, 0);
  assert.ok(room(1512, 0, { devices: row(0, { face: true, waiting: 4 }) }).faces.has('src')); assert.equal(room(1512, 0, { devices: row(0, { waiting: 1 }) }).extra.get('src'), 1);
});
test('with more rails than fit the effects scroll and Main keeps its width', () => { const r = room(1280, 14); assert.ok(r.scrolls && r.column === RAIL.least); assert.deepEqual([...r.open], ['src', 'e0'], 'one is open still'); });
test('a folded instrument gives its room away: second columns, then what waits', () => {
  const list = effects(4).map(e => ({ ...e, waiting: 2 })), open = list.map(e => e.id), devices = row(4, {}, list), r = room(1512, 4, { devices, open });
  assert.ok(!r.open.has('src')); assert.equal(r.open.size, 4); assert.equal(r.two.size, 3); assert.ok(room(2560, 4, { devices, open }).extra.get('e0')! > 0);
  const none = room(1512, 0, { open: [] }); assert.deepEqual([none.column, none.open.size, none.free, none.scrolls], [RAIL.least, 0, none.across, false], 'nothing is open and nothing is endless');
  const one = room(1920, 1, { open: ['e0'] }); assert.equal(one.column, RAIL.most); assert.ok(one.free > 0);
});
test('a screen of its own devices: the one asked for last opens whole, whatever else must fold', () => {
  const devices: RoomDevice[] = [{ id: 'plays', columns: 2, waiting: 1, whole: true }, { id: 'src', columns: 4 }, { id: 'picture', columns: 2 }, { id: 'shape', columns: 3 }, { id: 'sound', columns: 1 }];
  const map = (width: number, open: string[]) => railRoom({ width, dials: true, add: true, devices, open });
  assert.deepEqual([...map(1280, ['shape', 'src', 'picture']).open], ['shape', 'picture']); assert.deepEqual([...map(1280, ['src', 'shape', 'picture']).open], ['src', 'picture']);
  for (const width of [1100, 1280, 1512, 1920, 2560]) for (const first of devices) { const r = map(width, [first.id, ...devices.map(d => d.id)]); assert.ok(r.open.has(first.id)); assert.ok(Math.abs(used(r, devices) - r.across) < 1e-6 || r.scrolls); }
});
test('with All open the columns share the room with what is wider, and the rack grows only when it must', () => {
  assert.equal(shareWidth(450, 3), 150); assert.equal(shareWidth(900, 3, [287, 160]), 151); assert.equal(shareWidth(300, 0, [147]), 260); assert.equal(shareWidth(100, 4), RAIL.least); assert.equal(shareWidth(500, 0), 0);
  const take = (settings: number, room = 900, keep = false) => wholeRoom(11, { way: true, dials: true, vary: false }, { dials: keep, vary: false }, w => Math.ceil(settings / (w.packed ? w.rows + 1 : w.rows)) * RAIL.least <= room + (w.way ? 500 : 0) + (w.dials ? 0 : 280) + (w.alone ? 300 : 0));
  assert.deepEqual(take(30), { packed: false, way: false, dials: true, vary: false, alone: false, rows: 6 }); assert.deepEqual(take(42), { packed: true, way: false, dials: true, vary: false, alone: false, rows: 6 });
  assert.deepEqual(take(60), { packed: false, way: true, dials: true, vary: false, alone: false, rows: 6 }); assert.deepEqual(take(80), { packed: true, way: true, dials: true, vary: false, alone: false, rows: 7 });
  assert.deepEqual(take(105), { packed: true, way: true, dials: false, vary: false, alone: false, rows: 8 }); assert.ok(take(105, 900, true).dials); assert.ok(take(140).alone); assert.equal(take(999).rows, 11); assert.ok(mostRows(640) >= 9 && mostRows(300) === 6);
});
test('small groups fill the gaps, a long one runs on, and nothing is lost or higher than the rack', () => {
  const group = (title: string, n: number) => ({ title, keys: Array.from({ length: n }, (_, i) => title + i) }), groups = [group('a', 4), group('b', 5), group('c', 1), group('d', 9), group('e', 2)];
  for (const rows of [6, 7, 9]) { const columns = flowWaiting(groups, rows); assert.ok(columns.every(c => c.reduce((n, g) => n + 1 + g.keys.length, 0) <= rows + 1)); assert.deepEqual(columns.flat().flatMap(g => g.keys).sort(), groups.flatMap(g => g.keys).sort()); }
  assert.deepEqual(flowWaiting(groups)[0].map(g => g.title), ['a', 'c']); assert.deepEqual(flowWaiting(groups, 6, [{ title: 'x', used: 2 }, { title: 'y', used: 7 }]).slice(0, 2).map(c => c.map(g => g.title)), [['a'], []]);
  assert.deepEqual(flowWaiting([group('long', 8)], 6, [{ title: 'x', used: 3 }]).map(c => c.map(g => [g.title, g.keys.length])), [[['long', 3]], [['long', 5]]]);
  assert.deepEqual(flowWaiting([group('a', 2), group('Motion', 3)], 6, [{ title: 'Shape', used: 7 }, { title: 'Motion', used: 3 }]).map(c => c.map(g => [g.title, g.keys.length])), [[], [['', 3]], [['a', 2]]], 'more of the same goes under its own name');
});
test('what was kept in Main is read back, and what is no such thing is left out', () => {
  assert.deepEqual(readPins({ iris: { kept: ['eyeSize', 'eyeSize', 3], out: 'x' }, agate: 5, rings: { kept: [], out: ['hue'] } }), { iris: { kept: ['eyeSize'], out: [] }, rings: { kept: [], out: ['hue'] } });
  for (const bad of [null, 'x', [1]]) assert.deepEqual(readPins(bad), {});
});

test('a panel with more columns than the rack holds shows those that fit', () => {
  const room = railRoom({ width: 1512, dials: false, add: false, devices: [{ id: 'source', columns: 3 }, { id: 'look', columns: 14 }, { id: 'sound', columns: 1 }], open: ['look', 'source', 'sound'] });
  const shown = 14 + room.extra.get('look')!;
  assert.deepEqual([...room.open], ['look']);
  assert.ok(shown < 14 && shown * room.column <= room.across + .01 && (shown + 1) * 132 > room.across);
});

test('Vary at the end takes its width from the columns, and nothing where there is none', () => {
  const without = room(1512, 2), at = room(1512, 2, { vary: RAIL.vary }), folded = room(1512, 2, { vary: RAIL.rail });
  assert.equal(without.across - at.across, RAIL.vary + RAIL.gap); assert.equal(without.across - folded.across, RAIL.rail + RAIL.gap);
  assert.deepEqual(room(1512, 2, { vary: 0 }), without);
});

test('with All open Vary folds before the dials go, and stays while its limits are being set', () => {
  const take = (room: number, limits = false) => wholeRoom(11, { way: true, dials: true, vary: true }, { dials: false, vary: limits }, w => room + (w.vary ? 0 : 144) + (w.dials ? 0 : 280) + (w.alone ? 300 : 0) + w.rows >= 1008);
  assert.ok(take(1002).vary); const folded = take(900); assert.ok(!folded.vary && folded.dials && !folded.alone);
  assert.ok(!take(600).dials); const held = take(900, true); assert.ok(held.vary && !held.dials);
});

test("Play's low rack: groups run on over columns with nothing lost, and it is as low as the room allows", () => {
  const group = (title: string, n: number) => ({ title, keys: Array.from({ length: n }, (_, i) => `${title}${i}`) }), groups = [group('A', 6), group('B', 6), group('C', 1), group('D', 4)];
  for (const rows of [3, 4, 5, 6]) {
    const columns = runOn(groups, rows); assert.deepEqual(columns.flatMap(c => c.flatMap(g => g.keys)), groups.flatMap(g => g.keys));
    for (const c of columns) { assert.ok(c.reduce((n, g, i) => n + g.keys.length + Number(i > 0), 0) <= rows); if (c.length > 1) assert.ok(c.at(-1)!.keys.length > 1 || c.at(-1)!.title === 'C'); }
  }
  assert.equal(runOn(groups, 5).length, 4);
  const low = (vary: boolean, columns: number) => tightRoom(12, false, vary, w => runOn(groups, w.rows).length <= columns).rows;
  assert.deepEqual([low(false, 9), low(false, 4), low(true, 9)], [3, 5, 6]);
});
