import assert from 'node:assert/strict';
import test from 'node:test';
import { createLayer, visibleParameterDefinitions } from '../src/core/project';
import { pinsOf } from '../src/core/macros';
import { KNOB_COUNT, KNOB_JUMPS, knobCc, knobLayout, knobOfCc } from '../src/map/knob-layout';
import { reactable } from '../src/map/targets';
import { MERIDIAN_SAFETY } from '../src/meridian/parameters';
import { MIDIMIX_STRIP_CCS } from '../src/react/midimix';
import type { LayerKind } from '../src/shared/types';

const KINDS: LayerKind[] = ['surface', 'sculpture', 'fractal', 'oil', 'liquid', 'scope', 'super8', 'graphic', 'orbital', 'image', 'smokecloud',
  'meridian', 'morphogen', 'kaleidoscope', 'livingink', 'relief', 'resonance', 'texturecuts', 'glitchtunnel', 'rings', 'fluted', 'soundtunnel', 'louvre', 'strands', 'lantern', 'agate', 'dotlattice', 'chromablocks', 'strata', 'moire', 'solidlight', 'cathedral', 'fracture', 'iris', 'eventhorizon', 'infinity', 'ferro', 'medusa', 'lightning', 'swarm', 'corridor', 'voxels', 'afterimage', 'arabesque', 'blacklight', 'rosettes', 'opfold', 'creature','masks','clay','paperstage','brush','dancers'];
const keysOf = (slots: ReturnType<typeof knobLayout>) => slots.map(slot => slot?.key ?? null);

test('knob numbers and MIDImix CCs map both ways', () => {
  assert.equal(KNOB_COUNT, 24);
  assert.equal(knobCc(0), MIDIMIX_STRIP_CCS[0]);
  assert.equal(knobCc(8), MIDIMIX_STRIP_CCS[0] + 1);
  assert.equal(knobCc(9), MIDIMIX_STRIP_CCS[1] + 1);
  for (let n = 0; n < KNOB_COUNT; n++) assert.equal(knobOfCc(knobCc(n)), n);
  assert.equal(knobOfCc(MIDIMIX_STRIP_CCS[0] + 3), undefined, 'a fader is not a knob');
  assert.equal(knobOfCc(127), undefined);
});

test('row 1 is the layer pins, left to right, for every instrument', () => {
  for (const kind of KINDS) {
    const layer = createLayer(kind);
    const slots = knobLayout(layer, { layerIndex: 0 });
    assert.equal(slots.length, 24, kind);
    const defs = new Map(visibleParameterDefinitions(layer).map(d => [d.key, d]));
    const expected = pinsOf(layer).filter(key => { const d = defs.get(key); return d && d.max > d.min && reactable(d).ok && !d.structural && !d.momentary; }).slice(0, 8);
    assert.deepEqual(keysOf(slots).slice(0, expected.length), expected, kind);
    const placed = keysOf(slots).filter(key => key !== null);
    assert.equal(new Set(placed).size, placed.length, `${kind}: no setting on two knobs`);
    slots.forEach((slot, knob) => { if (slot) { assert.equal(slot.knob, knob); assert.equal(slot.cc, knobCc(knob)); assert.equal(slot.layer, 0); } });
  }
});

test('only settings that can move live are placed', () => {
  for (const kind of KINDS) {
    const layer = createLayer(kind);
    const defs = new Map(visibleParameterDefinitions(layer).map(d => [d.key, d]));
    for (const slot of knobLayout(layer, { layerIndex: 2, perform: true })) {
      if (!slot) continue;
      const d = defs.get(slot.key)!;
      assert.ok(d.max > d.min && reactable(d).ok && !d.structural && !d.momentary, `${kind}.${slot.key}`);
      assert.ok(!MERIDIAN_SAFETY.includes(slot.key), `${kind}.${slot.key} is a safety setting`);
      assert.equal(slot.layer, 2);
    }
  }
});

test('a temporarily unavailable setting leaves its knob empty and nothing slides', () => {
  const layer = createLayer('fractal');
  const base = knobLayout(layer, { layerIndex: 0 });
  const gone = base[0]!.key;
  const masked = knobLayout(layer, { layerIndex: 0, unavailable: new Set([gone]) });
  assert.equal(masked[0], null);
  assert.deepEqual(masked.slice(1), base.slice(1));
});

test('a layer with nothing usable gives 24 empty knobs', () => {
  const layer = createLayer('image');
  const all = new Set(visibleParameterDefinitions(layer).map(d => d.key));
  assert.deepEqual(knobLayout(layer, { layerIndex: 0, unavailable: all }), Array(24).fill(null));
});

test('a hand pin swaps with what was there and changes nothing else', () => {
  const layer = createLayer('surface');
  const base = knobLayout(layer, { layerIndex: 0 });
  const hue = base.findIndex(slot => slot?.key === 'hue');
  assert.ok(hue >= 0);
  const pinned = knobLayout(layer, { layerIndex: 0, pins: { '3': 'hue' } });
  assert.equal(pinned[3]!.key, 'hue');
  assert.equal(pinned[hue]?.key, base[3]?.key, 'the displaced setting takes the pinned setting\'s old place');
  pinned.forEach((slot, knob) => { if (knob !== 3 && knob !== hue) assert.equal(slot?.key ?? null, base[knob]?.key ?? null); });
  assert.equal(keysOf(pinned).filter(key => key === 'hue').length, 1);
});

test('hand pins to a missing setting, or the same setting twice, are ignored without a crash', () => {
  const layer = createLayer('surface');
  const base = keysOf(knobLayout(layer, { layerIndex: 0 }));
  assert.deepEqual(keysOf(knobLayout(layer, { layerIndex: 0, pins: { '5': 'noSuchSetting', '99': 'hue', x: 'hue' } })), base);
  const twice = knobLayout(layer, { layerIndex: 0, pins: { '20': 'hue', '21': 'hue' } });
  assert.equal(twice[20]!.key, 'hue');
  assert.equal(keysOf(twice).filter(key => key === 'hue').length, 1);
});

test('a hand pin on a Perform safety setting leaves its knob empty', () => {
  const layer = createLayer('meridian');
  const slots = knobLayout(layer, { layerIndex: 0, perform: true, pins: { '23': 'safetyRedLimit' } });
  assert.equal(slots[23], null);
  assert.equal(knobLayout(layer, { layerIndex: 0, pins: { '23': 'safetyRedLimit' } })[23], null, 'safety settings are never linkable, on Map either');
});

test('the active finish amount takes the first knob of row 3', () => {
  const layer = createLayer('fractal');
  const slots = knobLayout(layer, { layerIndex: 0, finish: 'printMix' });
  assert.equal(slots[16]?.key, 'printMix');
});

test('changing mode empties the knobs it hides and moves no other', () => {
  const changes: [LayerKind, Record<string, number>, Record<string, number>][] = [['agate', { agateView: 0 }, { agateView: 1 }], ['strata', { formKind: 2 }, { formKind: 0 }],
    ['chromablocks', { barLine: .4, barPulse: .5 }, { barLine: 0, barPulse: 0 }], ['moire', { moireForm: 0 }, { moireForm: 2 }]];
  for (const [kind, from, to] of changes) {
    const layer = createLayer(kind), slots = (params: Record<string, number>, pins?: Record<string, string>) => keysOf(knobLayout({ ...layer, params: { ...layer.params, ...params } }, { layerIndex: 0, pins }));
    const a = slots(from), b = slots(to);
    a.slice(0, 8).forEach((key, knob) => assert.ok(b[knob] === key || b[knob] === null, `${kind} knob ${knob + 1}: ${key} became ${b[knob]}`));
    if (kind !== 'strata') a.forEach((key, knob) => assert.ok(key === null || b[knob] === null || b[knob] === key, `${kind} knob ${knob + 1}: ${key} became ${b[knob]}`));
  }
  const layer = createLayer('agate'), pins = { '20': 'agateLobes' };
  assert.equal(knobLayout(layer, { layerIndex: 0, pins })[20]!.key, 'agateLobes');
  assert.equal(knobLayout({ ...layer, params: { ...layer.params, agateView: 1 } }, { layerIndex: 0, pins })[20], null, 'a hidden hand pin keeps its knob too');
});

test('settings that jump at the end of their range reach a knob only when pinned by hand', () => {
  for (const [kind, jumps] of Object.entries(KNOB_JUMPS) as [LayerKind, string[]][]) for (const key of jumps) {
    const layer = createLayer(kind);
    assert.ok(!keysOf(knobLayout(layer, { layerIndex: 0 })).includes(key), `${kind}.${key}`);
    assert.equal(knobLayout(layer, { layerIndex: 0, pins: { '9': key } })[9]?.key, key, `${kind}.${key} on a hand-pinned knob`);
    assert.equal(knobLayout({ ...layer, macros: { pins: [key] } }, { layerIndex: 0 })[0]?.key, key, `${kind}.${key} on the maker's own bar`);
  }
});
