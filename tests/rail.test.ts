import assert from 'node:assert/strict';
import test from 'node:test';
import { INSTRUMENT_KINDS } from '../src/core/instruments';
import { PRESETS, applyPreset, createLayer, readParameterDefinitions } from '../src/core/project';
import { deviceDefinitions, dialsOf } from '../src/rack/dials';
import { EFFECT_LISTS, MAIN_LISTS, STRONGEST } from '../src/rack/main-lists';
import { ROOM, effectColumns, flowWaiting, keysIn, mainPlaces, waitingGroups } from '../src/rack/rail';
import type { Layer, LayerKind } from '../src/shared/types';
import { FINISH_EFFECTS, finishAmount } from '../src/ui/finish-rack';

const KINDS: LayerKind[] = ['surface', 'sculpture', 'fractal', 'oil', 'liquid', 'scope', 'super8', 'graphic', 'orbital', 'image', 'smokecloud', 'meridian', 'morphogen', 'kaleidoscope', ...INSTRUMENT_KINDS];
const starts = KINDS.map(kind => createLayer(kind)), looks = PRESETS.map(p => ({ ...applyPreset(createLayer(p.kind), p.id), name: `${p.kind} ${p.id}` }));
const every = [...starts, ...looks];
const waiting = (layer: Layer) => waitingGroups(layer, 'src', new Set(keysIn(mainPlaces(layer))));

test('every list names real settings, once', () => {
  assert.deepEqual(KINDS.filter(kind => !MAIN_LISTS[kind]), []);
  for (const [id, text] of [...Object.entries(MAIN_LISTS), ...Object.entries(STRONGEST)]) {
    const has = new Set(readParameterDefinitions(id.split('@')[0] as LayerKind).map(d => d.key)), keys = text.split(/[|\s]+/).filter(Boolean).flatMap(p => (p.split('=')[1] ?? p).split('+'));
    assert.deepEqual(keys.filter(key => !has.has(key)), [], id); assert.equal(new Set(keys).size, keys.length, `${id} names one twice`);
  }
  for (const e of FINISH_EFFECTS) assert.deepEqual([...(EFFECT_LISTS[e.id] ?? '').split(/[|\s]+/).filter(Boolean), ...finishAmount(e) ? [finishAmount(e)!.key] : []].sort(), [...e.keys].sort(), e.id);
});

test('in every start and look Main has a dial\'s settings, keeps to its rows, and with what waits holds every setting once', () => {
  for (const layer of every) {
    const main = mainPlaces(layer), keys = keysIn(main), has = deviceDefinitions(layer, 'src').map(d => d.key);
    assert.equal(main.length, 4, layer.name);
    main.forEach((column, i) => assert.ok(column.length <= ROOM[i], `${layer.name}: ${column.length} in column ${i}`));
    assert.deepEqual([...keys, ...waiting(layer).flatMap(g => g.keys)].sort(), [...has].sort(), layer.name);
    for (const { key } of dialsOf(layer, 'src', {}).flat()) if (has.includes(key)) assert.ok(keys.includes(key), `${layer.name}: ${key} is on a dial`);
    for (const column of flowWaiting(waiting(layer))) assert.ok(column.reduce((n, g) => n + 1 + g.keys.length, 0) <= 7, layer.name);
  }
});

test('no slider changes what Main shows', () => {
  for (const layer of starts) for (const d of deviceDefinitions(layer, 'src')) if (d.step !== 1) for (const value of [d.min, d.max])
    assert.deepEqual(keysIn(mainPlaces({ ...layer, params: { ...layer.params, [d.key]: value } })), keysIn(mainPlaces(layer)), `${layer.kind} ${d.key}`);
});

test('a hand keeps a setting in Main or takes it out, but not one on a dial, and a full Main stays as it is', () => {
  const layer = createLayer('agate'), usual = keysIn(mainPlaces(layer)), wait = waiting(layer).flatMap(g => g.keys), dial = dialsOf(layer, 'src', {})[0][0].key;
  assert.ok(keysIn(mainPlaces(layer, {}, { kept: [wait[0]], out: [] })).includes(wait[0]));
  const free = usual.find(key => !dialsOf(layer, 'src', {}).flat().some(t => t.key === key))!;
  assert.deepEqual(keysIn(mainPlaces(layer, {}, { kept: [], out: [free] })), usual.filter(key => key !== free));
  assert.ok(keysIn(mainPlaces(layer, {}, { kept: [], out: [dial] })).includes(dial));
  const full = createLayer('cathedral'), more = waiting(full)[0].keys[0];
  assert.deepEqual(mainPlaces(full, {}, { kept: [more], out: [] }), mainPlaces(full));
  // A setting put on a dial comes in by the last place that is on none.
  const sets = { cathedral: dialsOf(full, 'src', {}).map((d, i) => i ? d : [{ key: more }]) }, now = keysIn(mainPlaces(full, sets));
  assert.ok(now.includes(more)); assert.equal(now.length, keysIn(mainPlaces(full)).length);
});

test('an effect shows its strongest settings first, in every mode it has, and never one twice', () => {
  for (const kind of ['iris', 'surface'] as const) for (const e of FINISH_EFFECTS) {
    const layer = createLayer(kind), menus = readParameterDefinitions(kind).filter(d => e.keys.includes(d.key) && d.step === 1 && d.max - d.min <= 12);
    for (const m of [undefined, ...menus]) for (let v = m?.min ?? 0; v <= (m?.max ?? 0); v++) {
      const now = m ? { ...layer, params: { ...layer.params, [m.key]: v } } : layer, { one, two } = effectColumns(now, e.id), amount = finishAmount(e), has = deviceDefinitions(now, e.id).map(d => d.key).filter(key => key !== amount?.key);
      assert.ok(one.length <= (amount ? 4 : 6) && two.length <= 6, e.id);
      if (one.length < (amount ? 4 : 6)) assert.equal(two.length, 0, e.id);
      assert.equal(new Set([...one, ...two]).size, one.length + two.length); assert.ok([...one, ...two].every(key => has.includes(key)), e.id);
      assert.deepEqual([...one, ...two, ...waitingGroups(now, e.id, new Set([...one, ...two, ...amount ? [amount.key] : []])).flatMap(g => g.keys)].sort(), [...has].sort(), `${e.id} ${m?.key} ${v}`);
    }
  }
});
