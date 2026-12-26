import assert from 'node:assert/strict';
import test from 'node:test';
import { INSTRUMENT_KINDS } from '../src/core/instruments';
import { createLayer, readParameterDefinitions } from '../src/core/project';
import { flowGroups, groupsOf, nameIn } from '../src/rack/groups';
import { FINISH_EFFECTS } from '../src/ui/finish-rack';
import type { LayerKind } from '../src/shared/types';

const FINISH = new Set(FINISH_EFFECTS.flatMap(e => e.keys));
const KINDS: LayerKind[] = ['surface', 'sculpture', 'fractal', 'kaleidoscope', 'super8', 'oil', 'liquid', 'scope', 'smokecloud', 'morphogen', 'orbital', 'graphic', 'meridian', ...INSTRUMENT_KINDS];

test('every setting of every instrument and effect is in one group, and keeps a name of its own there', () => {
  const check = (where: string, layer: ReturnType<typeof createLayer>, device: string, defs: ReturnType<typeof readParameterDefinitions>) => {
    const groups = groupsOf(layer, device, defs);
    assert.deepEqual(groups.flatMap(g => g.keys).sort(), defs.map(d => d.key).sort(), where);
    for (const g of groups) { const names = g.keys.map(key => nameIn(g.title, defs.find(d => d.key === key)!.label, device)); assert.equal(new Set(names).size, names.length, `${where} ${g.title}: ${names}`); assert.ok(names.every(Boolean)); }
  };
  for (const kind of KINDS) if (kind !== 'meridian') { const layer = createLayer(kind); check(kind, layer, 'src', readParameterDefinitions(kind).filter(d => !FINISH.has(d.key))); }
  const iris = createLayer('iris'), all = readParameterDefinitions('iris');
  for (const e of FINISH_EFFECTS) check(e.id, iris, e.id, all.filter(d => e.keys.includes(d.key)));
});
test('no instrument leans on its rough sections: every setting is placed by name', () => {
  for (const kind of KINDS) if (kind !== 'meridian') {
    const defs = readParameterDefinitions(kind).filter(d => !FINISH.has(d.key)), odd = groupsOf(createLayer(kind), 'src', defs.map(({ section: _, group: __, ...d }) => d as typeof defs[number])).find(g => g.title === 'More');
    assert.equal(odd, undefined, `${kind}: ${odd?.keys}`);
  }
});
test('groups run down the columns, stay whole, and a short one fills a gap', () => {
  const ones = (n: number) => Array(n).fill(1), flow = flowGroups([ones(3), ones(6), ones(2)], 7, true);
  assert.deepEqual(flow.heads, [{ col: 0, row: 0, span: 1 }, { col: 1, row: 0, span: 1 }, { col: 0, row: 4, span: 1 }]); assert.equal(flow.columns, 2);
  const long = flowGroups([ones(9), ones(2)], 7, true);
  assert.deepEqual(long.heads, [{ col: 0, row: 0, span: 2 }, { col: 1, row: 4, span: 1 }]); assert.deepEqual(long.spots[0][6], { col: 1, row: 1 });
  assert.equal(flowGroups([ones(7)], 7, false).columns, 1); assert.equal(flowGroups([ones(8)], 7, false).columns, 2);
  for (const rows of [1, 3, 4, 8]) { const all = flowGroups([[1, 2, 1], ones(5), [2, 2]], rows, true).spots.flat(); assert.equal(new Set(all.map(s => `${s.col} ${s.row}`)).size, all.length); }
});
test('a name leaves out what its group has said', () => {
  assert.equal(nameIn('Path', 'Path length', 'src'), 'Length'); assert.equal(nameIn('Lines', 'Line width', 'src'), 'Width'); assert.equal(nameIn('Motion', 'Cycles per loop', 'src'), 'Cycles/loop');
});
