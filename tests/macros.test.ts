import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, fineStep, visibleParameterDefinitions, macroDefinitions, parameterDefinitions, snapParameter, validateProject, MACRO_PINS_MAX } from '../src/core/project';
import { RANDOMISE_REACH, pinMacro, pinsOf, visiblePinsOf, randomisePinned, recallSnapshot, setPinned, snapshotFilled, storeSnapshot, undoRandomise, unpinMacro } from '../src/core/macros';
import type { Layer } from '../src/shared/types';

const defs = (layer: Layer) => macroDefinitions(layer.kind);
/** Continuous settings (not whole-number choices) of a layer, with room to move. */
const continuous = (layer: Layer) => defs(layer).filter(d => visibleParameterDefinitions(layer).some(v => v.key === d.key)).filter(d => d.step < 1 && d.max - d.min > 0 && !['seed'].includes(d.key));
const pinned = (layer: Layer, count: number) => continuous(layer).slice(0, count).reduce((l, d) => pinMacro(l, d.key), layer);
/** A layer whose maker emptied its bar: no default pins. */
const fresh = (kind: Layer['kind']): Layer => ({ ...createLayer(kind), macros: { pins: [] } });
const reopen = (layer: Layer) => validateProject(JSON.parse(JSON.stringify({ ...createProject(), layers: [layer] }))).layers[0];

test('pinning keeps order, ignores duplicates and unknown keys, and stops at 16', () => {
  let layer = fresh('surface');
  const keys = continuous(layer).slice(0, 20).map(d => d.key);
  assert.ok(keys.length >= 20);
  assert.equal(pinMacro(layer, 'noSuchControl'), layer);
  assert.equal(pinMacro(layer, 'seed'), layer, 'the layer seed is not a definition');
  layer = pinMacro(pinMacro(layer, keys[0]), keys[1]);
  assert.deepEqual(layer.macros?.pins, [keys[0], keys[1]]);
  assert.equal(pinMacro(layer, keys[0]), layer);
  for (const key of keys) layer = pinMacro(layer, key);
  assert.equal(pinsOf(layer).length, MACRO_PINS_MAX);
  assert.deepEqual(pinsOf(layer), keys.slice(0, MACRO_PINS_MAX));
  assert.equal(pinMacro(layer, keys[19]), layer);
});

test('pinning never touches the input layer, and a button that acts on a press cannot be pinned', () => {
  const layer = createLayer('meridian'), before = structuredClone(layer);
  const moment = parameterDefinitions('meridian').find(d => d.momentary);
  assert.ok(moment, 'Meridian has momentary moves');
  assert.equal(pinMacro(layer, moment!.key), layer);
  assert.ok(!defs(layer).some(d => d.momentary));
  const key = continuous(layer)[0].key;
  pinMacro(layer, key);
  assert.deepEqual(layer, before);
  assert.equal(layer.macros, undefined);
});

test('unpinning removes the pin and its snapshot values, and the last one leaves an empty bar, not the defaults', () => {
  const [a, b] = continuous(createLayer('surface')).map(d => d.key);
  let layer = pinMacro(pinMacro(fresh('surface'), a), b);
  layer = storeSnapshot(storeSnapshot(layer, 'A'), 'B');
  layer = unpinMacro(layer, a);
  assert.deepEqual(layer.macros, { pins: [b], snapshots: { A: { [b]: layer.params[b] }, B: { [b]: layer.params[b] } } });
  assert.equal(unpinMacro(layer, a), layer);
  layer = unpinMacro(layer, b);
  assert.deepEqual(layer.macros, { pins: [] });
  assert.deepEqual(pinsOf(layer), []);
  assert.deepEqual(reopen(layer).macros, { pins: [] }, 'the file keeps the empty bar too');
});

test('setPinned snaps to the step like a slider, clamps to the range, and only moves pinned settings', () => {
  const base = fresh('surface'), d = continuous(base).find(x => x.step === .01 && x.min >= 0)!;
  assert.ok(d);
  const layer = pinMacro(base, d.key);
  assert.equal(setPinned(base, d.key, d.max), base, 'not pinned: nothing happens');
  assert.equal(setPinned(layer, d.key, d.max + 100).params[d.key], d.max);
  assert.equal(setPinned(layer, d.key, d.min - 100).params[d.key], d.min);
  assert.equal(setPinned(layer, d.key, d.min + .1234).params[d.key], snapParameter(d, d.min + .1234));
  assert.equal(setPinned(layer, d.key, d.min + .1234).params[d.key], Number((d.min + .12).toFixed(7)));
  assert.equal(setPinned(layer, d.key, d.min + .1234, fineStep(d)).params[d.key], Number((d.min + .123).toFixed(7)));
  assert.equal(setPinned(layer, d.key, NaN), layer);
  assert.deepEqual(Object.keys(setPinned(layer, d.key, d.max).params), Object.keys(layer.params));
});

test('whole-number settings stay whole', () => {
  const layer = fresh('surface'), d = defs(layer).find(x => x.step === 1 && x.max - x.min >= 3)!;
  assert.ok(d);
  assert.equal(setPinned(pinMacro(layer, d.key), d.key, d.min + 1.6).params[d.key], d.min + 2);
});

test('snapshots store the pinned values, recall them, and leave other settings alone', () => {
  const [a, b, c] = continuous(createLayer('surface'));
  let layer = pinMacro(pinMacro(fresh('surface'), a.key), b.key);
  assert.equal(snapshotFilled(layer, 'A'), false);
  assert.equal(recallSnapshot(layer, 'A'), layer, 'an empty slot recalls nothing');
  layer = setPinned(setPinned(layer, a.key, a.max, fineStep(a)), b.key, b.min, fineStep(b));
  const stored = storeSnapshot(layer, 'A');
  assert.equal(snapshotFilled(stored, 'A'), true);
  assert.equal(snapshotFilled(stored, 'B'), false);
  assert.deepEqual(Object.keys(stored.macros!.snapshots!.A!).sort(), [a.key, b.key].sort());
  let moved = setPinned(setPinned(stored, a.key, a.min, fineStep(a)), b.key, b.max, fineStep(b));
  moved = { ...moved, params: { ...moved.params, [c.key]: c.max } };
  const back = recallSnapshot(moved, 'A');
  assert.equal(back.params[a.key], layer.params[a.key]);
  assert.equal(back.params[b.key], layer.params[b.key]);
  assert.equal(back.params[c.key], c.max, 'unpinned settings are not recalled');
  // Storing again replaces the slot; another slot is independent.
  const second = storeSnapshot(setPinned(stored, a.key, a.min, fineStep(a)), 'B');
  assert.equal(second.macros!.snapshots!.A![a.key], layer.params[a.key]);
  assert.equal(second.macros!.snapshots!.B![a.key], a.min);
  // A setting pinned after the slot was stored keeps its value on recall.
  const late = pinMacro(setPinned(stored, a.key, a.min, fineStep(a)), c.key);
  assert.equal(recallSnapshot(late, 'A').params[c.key], late.params[c.key]);
});

test('randomise is deterministic, stays inside the window and the range, and moves only pinned settings', () => {
  const base = fresh('surface'), layer = pinned(base, 10);
  const first = randomisePinned(layer, 1234), again = randomisePinned(layer, 1234), other = randomisePinned(layer, 99);
  assert.deepEqual(first, again);
  assert.notDeepEqual(first.layer.params, other.layer.params);
  const keys = pinsOf(layer);
  for (const d of defs(layer)) {
    const now = layer.params[d.key], next = first.layer.params[d.key];
    if (!keys.includes(d.key)) { assert.equal(next, now, `${d.key} is not pinned`); continue; }
    const reach = (d.max - d.min) * RANDOMISE_REACH;
    assert.ok(next >= d.min && next <= d.max, `${d.key} stays in range`);
    assert.ok(Math.abs(next - now) <= reach + d.step, `${d.key} stays within the window`);
    assert.equal(next, snapParameter(d, next), `${d.key} lands on its step`);
    assert.equal(first.before[d.key], now);
  }
  assert.deepEqual(Object.keys(first.before), keys);
  assert.equal(first.layer.macros, layer.macros);
  assert.ok(keys.some(k => first.layer.params[k] !== layer.params[k]), 'something moved');
});

test('randomise at an end of the range moves inward and never leaves the range', () => {
  const base = fresh('surface'), d = continuous(base).find(x => x.step === .01)!;
  for (const edge of [d.min, d.max]) {
    const layer = setPinned(pinMacro(base, d.key), d.key, edge);
    for (let seed = 1; seed <= 40; seed++) {
      const v = randomisePinned(layer, seed).layer.params[d.key];
      assert.ok(v >= d.min && v <= d.max);
      assert.ok(Math.abs(v - edge) <= (d.max - d.min) * RANDOMISE_REACH + d.step);
    }
  }
});

test('randomise with nothing pinned changes nothing', () => {
  const layer = fresh('surface');
  const { layer: next, before } = randomisePinned(layer, 5);
  assert.equal(next, layer);
  assert.deepEqual(before, {});
});

test('undo randomise restores the values from before, for settings still pinned', () => {
  const layer = pinned(fresh('oil'), 6), { layer: random, before } = randomisePinned(layer, 77);
  assert.notDeepEqual(random.params, layer.params);
  assert.deepEqual(undoRandomise(random, before).params, layer.params);
  const [first, ...rest] = pinsOf(random);
  const less = unpinMacro(random, first);
  const undone = undoRandomise(less, before);
  assert.equal(undone.params[first], random.params[first], 'an unpinned setting is left as it is');
  for (const key of rest) assert.equal(undone.params[key], layer.params[key]);
});

test('macros survive validateProject unchanged and the file keeps no empty field', () => {
  let layer = pinned(fresh('sculpture'), 5);
  layer = storeSnapshot(randomisePinned(layer, 3).layer, 'C');
  layer = storeSnapshot(layer, 'A');
  assert.deepEqual(reopen(layer), layer);
  assert.deepEqual(reopen(layer).macros, layer.macros);
  const plain = createLayer('sculpture');
  assert.equal('macros' in reopen(plain), false);
});

test('validateProject cleans a damaged macro bar instead of refusing the file', () => {
  const base = createLayer('surface'), real = continuous(base).slice(0, 18).map(d => d.key), d0 = continuous(base)[0];
  const open = (macros: unknown) => reopen({ ...base, macros } as Layer);
  const cleaned = open({
    pins: [real[0], real[0], 'nonsense', 7, null, ...real.slice(1)],
    snapshots: { A: { [real[0]]: 1e9, [real[1]]: -1e9, nonsense: 3, [real[2]]: 'x', [real[17]]: .5 }, B: {}, C: 'no', E: { [real[0]]: 1 }, D: null },
    extra: 'dropped',
  });
  assert.deepEqual(cleaned.macros!.pins, real.slice(0, MACRO_PINS_MAX));
  assert.deepEqual(Object.keys(cleaned.macros!), ['pins', 'snapshots']);
  assert.deepEqual(Object.keys(cleaned.macros!.snapshots!), ['A']);
  assert.deepEqual(cleaned.macros!.snapshots!.A, { [real[0]]: d0.max, [real[1]]: continuous(base)[1].min }, 'clamped, and only pinned numeric values kept');
  for (const bad of [undefined, null, 5, 'x', [], {}, { pins: 'a' }, { pins: ['nonsense'] }, { snapshots: { A: { [real[0]]: 1 } } }]) {
    assert.equal('macros' in open(bad), false, JSON.stringify(bad));
  }
  assert.deepEqual(open({ pins: [], snapshots: { A: { [real[0]]: 1 } } }).macros, { pins: [] }, 'an empty bar is the maker\'s own');
  // A pin for another kind of layer is dropped, and a button that acts on a press is not a macro.
  const meridian = createLayer('meridian'), momentary = parameterDefinitions('meridian').find(d => d.momentary)!;
  const m = reopen({ ...meridian, macros: { pins: [momentary.key, real[0]] } } as Layer);
  assert.equal('macros' in m, false);
  // Snapshot values are snapped to the fine step.
  const fine = open({ pins: [d0.key], snapshots: { D: { [d0.key]: d0.min + fineStep(d0) * 3.4 } } });
  assert.equal(fine.macros!.snapshots!.D![d0.key], snapParameter(d0, d0.min + fineStep(d0) * 3.4, fineStep(d0)));
});

test('a project without macros opens exactly as it was', () => {
  const project = createProject();
  project.layers.push(createLayer('fractal'));
  const saved = JSON.parse(JSON.stringify(project));
  const opened = validateProject(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(opened, project);
  assert.deepEqual(JSON.parse(JSON.stringify(opened)), saved);
  assert.ok(opened.layers.every(l => !('macros' in l)));
});

test('a layer with no bar of its own plays its kind\'s default pins, and the first edit makes them its own', () => {
  const layer = createLayer('oil'), defaults = pinsOf(layer);
  assert.ok(defaults.length >= 6);
  assert.equal(layer.macros, undefined);
  const extra = continuous(layer).find(d => !defaults.includes(d.key))!.key;
  assert.deepEqual(pinMacro(layer, extra).macros, { pins: [...defaults, extra] });
  assert.deepEqual(unpinMacro(layer, defaults[0]).macros, { pins: defaults.slice(1) });
  const stored = storeSnapshot(layer, 'A');
  assert.deepEqual(stored.macros!.pins, defaults);
  assert.deepEqual(Object.keys(stored.macros!.snapshots!.A!), defaults);
  assert.notEqual(setPinned(layer, defaults[0], continuous(layer).find(d => d.key === defaults[0])!.max), layer, 'a default pin plays');
  assert.deepEqual(Object.keys(randomisePinned(layer, 9).before), defaults);
  assert.deepEqual(pinsOf(reopen(layer)), defaults, 'an old file opens with the defaults');
});

test('hidden pins stay saved but dials, snapshot recall and randomise leave them alone', () => {
  const layer = createLayer('surface');
  const hidden = macroDefinitions(layer.kind).find(d => !visibleParameterDefinitions(layer).some(v => v.key === d.key))!;
  assert.ok(hidden);
  const pinnedLayer = { ...layer, macros: { pins: [hidden.key], snapshots: { A: { [hidden.key]: hidden.max } } } };
  assert.deepEqual(visiblePinsOf(pinnedLayer), []);
  assert.deepEqual(pinsOf(pinnedLayer), [hidden.key]);
  assert.deepEqual(randomisePinned(pinnedLayer, 123).layer, pinnedLayer);
  assert.deepEqual(recallSnapshot(pinnedLayer, 'A').params, pinnedLayer.params);
  assert.deepEqual(reopen(pinnedLayer).macros, pinnedLayer.macros);
});

test('pre-X/Y scope fields open without adding new motion and explicit values survive', () => {
  const project = createProject(), layer = createLayer('scope');
  const added = ['overtones', 'figureB', 'sway', 'wiggle', 'wiggleFrequency', 'dash', 'dashCount', 'dashLength', 'drift', 'morph', 'hold', 'wiggleBursts', 'float', 'dashSpeed', 'afterglow'];
  for (const key of added) delete layer.params[key];
  const recovered = validateProject({ ...project, layers: [layer] }).layers[0];
  for (const key of ['sway', 'drift', 'float']) assert.equal(recovered.params[key], 0);
  const complete = createLayer('scope');
  assert.deepEqual(validateProject({ ...project, layers: [complete] }).layers[0].params, complete.params);
});

test('angle controls snap exactly to their default around zero at normal and fine resolution', () => {
  const d = parameterDefinitions('surface').find(d => d.key === 'hue')!;
  for (const step of [d.step, fineStep(d)]) {
    assert.equal(snapParameter(d, d.default, step), d.default);
    assert.equal(snapParameter(d, d.default + step * .49, step), d.default);
  }
});

test('a snapshot that brings a mode back brings that mode\'s own settings with it, and so does undoing a randomise', () => {
  // A mode, and a setting only one of its values shows.
  const layer = createLayer('surface'), shows = (params: Record<string, number>) => new Set(visibleParameterDefinitions({ ...layer, params }).map(d => d.key));
  const here = shows(layer.params);
  const found = macroDefinitions('surface').filter(d => d.step === 1).flatMap(mode => Array.from({ length: mode.max - mode.min + 1 }, (_, i) => mode.min + i).flatMap(value => {
    const there = shows({ ...layer.params, [mode.key]: value });
    return [...here].filter(k => !there.has(k) && k !== mode.key && there.has(mode.key) && macroDefinitions('surface').some(d => d.key === k)).map(key => ({ mode: mode.key, value, key }));
  }))[0];
  assert.ok(found);
  const stored = storeSnapshot({ ...layer, macros: { pins: [found.mode, found.key] } }, 'A'), was = layer.params[found.key];
  const d = macroDefinitions('surface').find(x => x.key === found.key)!, other = was === d.max ? d.min : d.max;
  const away = { ...stored, params: { ...stored.params, [found.mode]: found.value, [found.key]: other } };
  assert.equal(recallSnapshot(away, 'A').params[found.key], was);
  assert.equal(undoRandomise(away, { [found.mode]: layer.params[found.mode], [found.key]: was }).params[found.key], was);
});
