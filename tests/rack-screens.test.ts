import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, visibleParameterDefinitions } from '../src/core/project';
import { LOOK_LABELS, defaultLiveSettings, type LiveSettings } from '../src/live/settings';
import { fitOpen, RACK } from '../src/rack/layout';
import { soloSwitch, soloedNow } from '../src/ui/effect-solo';
import { FINISH_EFFECTS, addFinishEffect, finishAmount, setFinishEffectsOn, toggleFinishEffect } from '../src/ui/finish-rack';
import { lookDials } from '../src/ui/look-dials';
import { playedOf } from '../src/ui/rack/DeviceRack';
import { chainKnobs } from '../src/ui/useRackKnobs';

const panel = (id: string, dials: number) => ({ id, name: id, accent: '#fff', content: null, dials: Array.from({ length: dials }, (_, i) => ({ key: `${id}.${i}`, label: `${i}`, value: .5, min: 0, max: 1, step: .01, reset: 0, set: () => {} })) });

test('the dials play the chosen device, or the main one when it has none', () => {
  const panels = [panel('source', 2), panel('look', 8), panel('output', 0)], ids = ['source', 'look', 'glow', 'output'];
  assert.equal(playedOf(ids, 'source', panels), 'source');
  assert.equal(playedOf(ids, 'glow', panels), 'glow');
  assert.equal(playedOf(ids, 'output', panels), 'look');
  assert.equal(playedOf(ids, 'gone', panels), 'look');
  assert.equal(playedOf(['output'], 'output', panels), null);
});

test('every Camera look has dials, each inside its reach and changing its own setting only', () => {
  for (const look of Object.keys(LOOK_LABELS) as LiveSettings['look'][]) {
    const s = { ...defaultLiveSettings(), look };
    let now = s;
    const dials = lookDials(s, change => { now = change(now); });
    if (look !== 'none' as string && look !== 'feed' as string) assert.ok(dials.length > 0, `${look} has no dials`);
    for (const d of dials) {
      assert.ok(d.value >= d.min && d.value <= d.max, `${look} ${d.key} starts at ${d.value}`);
      now = s; d.set(d.max);
      const key = d.key.split('.')[1], group = (now as unknown as Record<string, Record<string, unknown>>)[look], was = (s as unknown as Record<string, Record<string, unknown>>)[look];
      assert.deepEqual(group, { ...was, [key]: d.max }, d.key);
    }
  }
});

test('over a Camera look the knobs play its dials in two rows and the effect amounts in the third; on a Map shape one row', () => {
  const glow = FINISH_EFFECTS.find(e => e.id === 'glow')!, base = createLayer('iris'), layer = addFinishEffect(base, glow, visibleParameterDefinitions(base));
  const read = (instrument: boolean) => chainKnobs({ layer, played: 'look', panels: [panel('look', 12)], effects: [glow], sets: {}, edit: () => {}, scope: 'x', instrument });
  const camera = read(false);
  assert.deepEqual(camera.map(k => k ? 1 : 0).join(''), '1'.repeat(12) + '0000' + '10000000');
  assert.equal(camera[16]!.slot.key, finishAmount(glow)!.key);
  assert.equal(read(true).length, 8);
});

test('solo pressed twice gives back what was on, though the edit itself runs twice', () => {
  let layer = createLayer('agate'); const list = visibleParameterDefinitions(layer), effects = ['glow', 'led'].map(id => FINISH_EFFECTS.find(e => e.id === id)!);
  for (const e of effects) layer = toggleFinishEffect(addFinishEffect(layer, e, list), e, list);
  const press = (l: typeof layer) => { const on = soloSwitch(l, effects, list, effects[1]), edit = (x: typeof layer) => setFinishEffectsOn(x, effects, list, on); edit(l); return edit(l); };
  const alone = press(layer);
  assert.ok(soloedNow(alone, effects, list, effects[1]));
  assert.deepEqual(press(alone).params, layer.params);
});

test('a narrow device folded on the way opens again where there is still room for it', () => {
  const ids = ['src', 'a', 'b'], width = (id: string) => ({ src: 400, a: 100, b: 300 })[id]!;
  assert.deepEqual(fitOpen(ids, ['src', 'b', 'a'], 400 + 100 + RACK.strip + 3 * RACK.gap, width), ['src', 'a']);
});
