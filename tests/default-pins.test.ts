import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, macroDefinitions, snapParameter, visibleParameterDefinitions } from '../src/core/project';
import { needsPrepare } from '../src/map/playout';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { INSTRUMENT_KINDS } from '../src/core/instruments';
import { reactable } from '../src/map/targets';
import { MERIDIAN_SAFETY } from '../src/meridian/parameters';
import type { LayerKind } from '../src/shared/types';

const KINDS: LayerKind[] = ['surface', 'sculpture', 'fractal', 'oil', 'liquid', 'scope', 'super8', 'graphic', 'orbital', 'image', 'smokecloud', 'meridian', 'morphogen', 'kaleidoscope', ...INSTRUMENT_KINDS];

test('every kind of layer has default pins', () => {
  assert.deepEqual(Object.keys(DEFAULT_PINS).sort(), [...KINDS].sort());
  for (const kind of KINDS) {
    const pins = DEFAULT_PINS[kind];
    assert.ok(pins.length >= 6 && pins.length <= 8, `${kind}: 6 to 8 pins`);
    assert.equal(new Set(pins).size, pins.length, `${kind}: no repeats`);
  }
});

test('every default pin is a real, continuous control a new layer shows, and never a safety setting', () => {
  for (const kind of KINDS) {
    const defs = macroDefinitions(kind), visible = visibleParameterDefinitions(createLayer(kind)).map(d => d.key);
    for (const key of DEFAULT_PINS[kind]) {
      const d = defs.find(x => x.key === key);
      assert.ok(d, `${kind}.${key} can be pinned`);
      assert.ok(!d!.momentary, `${kind}.${key} is not a button`);
      assert.ok(reactable(d!).ok, `${kind}.${key} changes without a restart`);
      assert.ok(visible.includes(key), `${kind}.${key} shows on a new layer`);
      assert.ok(!MERIDIAN_SAFETY.includes(key), `${kind}.${key} is not a safety setting`);
    }
  }
});

test('turning any default pin is adjusted in place on the wall, never prepared again', () => {
  for (const kind of KINDS) {
    const layer = createLayer(kind), before = { ...createProject(), layers: [layer] };
    for (const d of macroDefinitions(kind).filter(x => DEFAULT_PINS[kind].includes(x.key))) {
      const now = layer.params[d.key] ?? d.default, next = snapParameter(d, now + (now + d.step <= d.max ? d.step : -d.step));
      assert.notEqual(next, now, `${kind}.${d.key} moves`);
      const after = { ...before, layers: [{ ...layer, params: { ...layer.params, [d.key]: next } }] };
      assert.equal(needsPrepare(before, after), false, `${kind}.${d.key} would restart the clip`);
    }
  }
});
