import assert from 'node:assert/strict';
import test from 'node:test';
import { RAIL, railRoom, waitingWidth, type RoomFor } from '../src/rack/room';
import { readPins } from '../src/ui/rack/rack-store';

const effects = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, two: true, face: false }));
const room = (width: number, n: number, more: Partial<RoomFor> = {}) => railRoom({ width, dials: true, main: 4, effects: effects(n), open: effects(n).map(e => e.id), face: false, waiting: 0, ...more });
const used = (r: ReturnType<typeof room>, main = 4) => r.column * (main + r.open.size + r.two.size + Number(r.face) + r.extra + Number(r.options) + r.faces.size);

test('two and six effects at the usual window sizes, as the design has them', () => {
  const seen = (width: number, n: number) => { const r = room(width, n); return [r.open.size, r.two.size, Math.round(r.column)]; };
  assert.deepEqual(seen(1280, 2), [2, 0, 139]); assert.deepEqual(seen(1280, 6), [1, 0, 141]);
  assert.deepEqual(seen(1512, 2), [2, 2, 133]); assert.deepEqual(seen(1512, 6), [3, 0, 134]);
  assert.deepEqual([room(1920, 6).open.size, Math.round(room(1920, 6).column)], [6, 134]);
});
test('columns fill the width, and none is under the least', () => {
  for (const width of [1100, 1280, 1512, 1920, 2560]) for (let n = 0; n < 9; n++) for (const main of [2, 3, 4]) for (const dials of [true, false]) {
    const r = room(width, n, { main, dials, face: true, waiting: 5, effects: effects(n).map((e, i) => ({ ...e, face: !(i % 2) })) });
    if (r.scrolls) { assert.ok(r.column >= RAIL.least && r.open.size < 2); continue; }
    assert.ok(r.column >= RAIL.least); assert.ok(Math.abs(used(r, main) - r.across) < 1e-6);
  }
});
test('the last opened comes first, first columns before second ones, and the picture before what waits', () => {
  assert.deepEqual([...room(1280, 6, { open: ['e4', 'layer', 'e1'] }).open], ['e4']);
  const three = room(1512, 6, { open: ['e4', 'layer', 'e1'] }); assert.deepEqual([...three.open], ['e4', 'layer', 'e1']); assert.equal(three.two.size, 0);
  assert.equal(room(1512, 0, { face: true, waiting: 4 }).face, true); assert.equal(room(1512, 0, { face: false, waiting: 1 }).extra, 1);
});
test('with more rails than fit the effects scroll and Main keeps its width', () => { const r = room(1280, 14); assert.ok(r.scrolls && r.column === RAIL.least); assert.deepEqual([...r.open], ['e0'], 'one is open still'); });
test('waiting columns fill the room, or are cut through', () => { assert.equal(waitingWidth(3, 450, 1512), 150); const w = waitingWidth(8, 450, 1512); assert.ok(w >= RAIL.least && 450 / w % 1 > .2); });
test('what was kept in Main is read back, and what is no such thing is left out', () => {
  assert.deepEqual(readPins({ iris: { kept: ['eyeSize', 'eyeSize', 3], out: 'x' }, agate: 5, rings: { kept: [], out: ['hue'] } }), { iris: { kept: ['eyeSize'], out: [] }, rings: { kept: [], out: ['hue'] } });
  for (const bad of [null, 'x', [1]]) assert.deepEqual(readPins(bad), {});
});
