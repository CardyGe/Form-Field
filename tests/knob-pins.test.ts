import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer } from '../src/core/project';
import { applyEdit } from '../src/map/editor';
import { knobCc } from '../src/map/knob-layout';
import { mapMidiBindings } from '../src/map/midimix';
import { createShow, validateShow, type ShowDocument } from '../src/map/show';
import { knobPinsFor } from '../src/map/knob-pins';

const pin = (show: ShowDocument, kind: string, knob: number, key: string | null) => {
  const r = applyEdit(show, { type: 'setKnobPin', kind: kind as 'surface', knob, key });
  assert.ok(r.ok, JSON.stringify(r));
  return r.show;
};

test('a pin is set, replaced and cleared, and the input show is never changed', () => {
  const show = createShow();
  const a = pin(show, 'surface', 3, 'hue');
  assert.deepEqual(knobPinsFor(a, 'surface'), { '3': 'hue' });
  assert.deepEqual(knobPinsFor(show, 'surface'), {}, 'the original is untouched');
  const b = pin(a, 'surface', 3, 'warp');
  assert.deepEqual(knobPinsFor(b, 'surface'), { '3': 'warp' });
  const c = pin(b, 'surface', 3, null);
  assert.deepEqual(knobPinsFor(c, 'surface'), {});
  assert.equal(c.knobPins, undefined, 'an empty table is not kept');
});

test('one setting sits on one knob: pinning it again moves it', () => {
  const show = pin(pin(createShow(), 'surface', 3, 'hue'), 'surface', 9, 'hue');
  assert.deepEqual(knobPinsFor(show, 'surface'), { '9': 'hue' });
});

test('a knob outside 0 to 23, or an unknown instrument, is refused', () => {
  const show = createShow();
  assert.equal(applyEdit(show, { type: 'setKnobPin', kind: 'surface', knob: 24, key: 'hue' }).ok, false);
  assert.equal(applyEdit(show, { type: 'setKnobPin', kind: 'surface', knob: -1, key: 'hue' }).ok, false);
  assert.equal(applyEdit(show, { type: 'setKnobPin', kind: 'nonsense' as 'surface', knob: 1, key: 'hue' }).ok, false);
});

test('a show without pins loads, and damaged pins load with the bad entries dropped', () => {
  assert.deepEqual(knobPinsFor(validateShow(createShow()).show, 'surface'), {});
  const good = pin(createShow(), 'surface', 3, 'hue');
  const round = validateShow(JSON.parse(JSON.stringify(good)));
  assert.deepEqual(knobPinsFor(round.show, 'surface'), { '3': 'hue' });
  const damaged = { ...JSON.parse(JSON.stringify(good)), knobPins: { surface: { '3': 'hue', '99': 'x', abc: 'y', '4': 7 }, nonsense: { '1': 'z' }, fractal: 'no' } };
  const loaded = validateShow(damaged);
  assert.deepEqual(knobPinsFor(loaded.show, 'surface'), { '3': 'hue' });
  assert.deepEqual(knobPinsFor(loaded.show, 'fractal'), {});
  assert.equal(loaded.repaired, true);
  for (const junk of [5, 'x', null, [], { surface: 3 }]) assert.doesNotThrow(() => validateShow({ ...JSON.parse(JSON.stringify(good)), knobPins: junk }));
});

test('Map puts a pinned setting on its knob', () => {
  const layer = createLayer('surface');
  const show = pin(createShow(), 'surface', 3, 'hue');
  const bindings = mapMidiBindings(show, 'shape', 'source', 0, layer);
  assert.equal(bindings.find(binding => binding.cc === knobCc(3))?.key, 'hue');
});
