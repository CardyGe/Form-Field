import assert from 'node:assert/strict';
import test from 'node:test';
import { RAIL, railRoom, waitingWidth, type RoomDevice, type RoomFor } from '../src/rack/room';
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
test('waiting columns fill the room, or are cut through', () => { assert.equal(waitingWidth(3, 450, 1512), 150); const w = waitingWidth(8, 450, 1512); assert.ok(w >= RAIL.least && 450 / w % 1 > .2); });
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
