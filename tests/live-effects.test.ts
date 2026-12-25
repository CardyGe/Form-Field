/** Camera's effects: saved as what differs from rest, repaired field by field, within the message limit, heard on the wall. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EFFECTS_BUDGET, defaultEffects, effectsDefinitions, effectsLayer, effectsPalette, hasEffects, keepEffects, readEffects } from '../src/live/effects';
import { LINKS_BUDGET, defaultLiveSettings, usesDepth, usesPeople, validateLiveSettings, type LiveSettings } from '../src/live/settings';
import { LIVE_SETTINGS_LIMIT, wallInputs } from '../src/map/messages';
import { LIVE_SOURCE_ID, createShow } from '../src/map/show';
import { setLayerLink } from '../src/core/layer-links';
import { linkFor } from '../src/ui/ReactControls';
import { addFinishEffect, finishEffectsFor, finishRackEffects, removeFinishEffect, toggleFinishEffect } from '../src/ui/finish-rack';
import type { Layer } from '../src/shared/types';

const PALETTE = defaultLiveSettings().palette;
const blank = () => effectsLayer(defaultEffects(), PALETTE);
const every = (layer: Layer, change: (l: Layer, e: ReturnType<typeof finishEffectsFor>[number]) => Layer) => finishEffectsFor(layer, effectsDefinitions(layer)).reduce(change, layer);

test('an effect added, moved and linked comes back as it was, and removing it leaves nothing', () => {
  const layer = blank(), definitions = effectsDefinitions(layer), all = finishEffectsFor(layer, definitions), crt = all.find(e => e.id === 'crt')!, glow = all.find(e => e.id === 'glow')!;
  let next = toggleFinishEffect(addFinishEffect(addFinishEffect(layer, crt, definitions), glow, definitions), glow, definitions);
  next = { ...setLayerLink(next, 'crtAmount', linkFor('a', 'audio.bass', 'crtAmount', '')), order: ['crt', 'warp', 'glow', 'print'] };
  const kept = keepEffects(next, 'people')!, saved = validateLiveSettings(JSON.parse(JSON.stringify({ ...defaultLiveSettings(), effects: kept }))).effects;
  assert.deepEqual(saved, kept);
  const back = effectsLayer(saved, PALETTE);
  assert.deepEqual(finishRackEffects(back, definitions).map(e => e.id).sort(), ['crt', 'glow']); assert.equal(back.params.glowMix, next.params.glowMix); assert.equal(back.links!.length, 1);
  const gone = keepEffects(removeFinishEffect(removeFinishEffect(back, crt, definitions), glow, definitions), 'all')!;
  assert.ok(!hasEffects(gone)); assert.ok(!gone.links?.length);
});

test('Time is not offered, because a camera has no earlier moments to draw, and neither is a saved one kept', () => {
  const layer = blank(); assert.ok(!finishEffectsFor(layer, effectsDefinitions(layer)).some(e => e.id === 'time'));
  assert.deepEqual(readEffects({ params: { slitShift: 1, moshJump: .5, glowMix: .4 } }).params, { glowMix: .4 });
});

test('damaged effects are repaired and never throw', () => {
  for (const raw of [null, 5, [], 'x', { params: 3, rack: [], links: {}, order: 'a', modulations: 4, on: 'constructor' }, { params: { glowMix: NaN, nothing: 1, __proto__: { a: 1 } } }]) assert.deepEqual(readEffects(raw), defaultEffects());
  assert.equal(readEffects({ params: { glowMix: 99 } }).params.glowMix, effectsDefinitions(blank()).find(d => d.key === 'glowMix')!.max);
});

test('every effect at once, each switched off with its settings kept, still fits; with all the links too, or it is refused', () => {
  let layer = every(blank(), (l, e) => toggleFinishEffect(toggleFinishEffect(addFinishEffect(l, e, effectsDefinitions(l)), e, effectsDefinitions(l)), e, effectsDefinitions(l)));
  layer = { ...layer, params: Object.fromEntries(effectsDefinitions(layer).map(d => [d.key, d.step === 1 ? d.default === d.max ? d.min : d.max : Math.min(d.max, Math.max(d.min, d.min + (d.max - d.min) * .3712))])) };
  const kept = keepEffects(layer, 'background');
  assert.ok(kept, 'a full rack was refused'); assert.ok(JSON.stringify(kept).length < EFFECTS_BUDGET - 6000, `${JSON.stringify(kept).length}`);
  for (const d of effectsDefinitions(layer).filter(d => d.step !== 1).slice(0, 32)) layer = setLayerLink(layer, d.key, linkFor(`link-${crypto.randomUUID()}`, 'midi.cc.10.120', d.key, 'x'.repeat(40)));
  const full = keepEffects(layer, 'background');
  if (full) assert.ok(JSON.stringify(full).length <= EFFECTS_BUDGET);
  const rest = JSON.stringify({ ...defaultLiveSettings(), links: [] }).length;
  assert.ok(rest * 1.6 + LINKS_BUDGET + EFFECTS_BUDGET < LIVE_SETTINGS_LIMIT, 'the shares do not add up');
});

test('the main process takes messages as large as the page may send', () => {
  const live = readFileSync('electron/live.cjs', 'utf8'), map = readFileSync('electron/map.cjs', 'utf8');
  for (const source of [live, map]) assert.ok(new RegExp(`${LIVE_SETTINGS_LIMIT / 1024} \\* 1024\\)?; // LIVE_SETTINGS_LIMIT`).test(source));
});

test('what effects listen to reaches the wall and the output, and a link switched off does not', () => {
  const show = createShow(); show.performance.clips = [{ id: 'c', name: 'Live', sourceId: LIVE_SOURCE_ID, hueOffset: 0, blend: null, audioBand: 'level' }];
  const link = linkFor('a', 'audio.highs', 'glowMix', ''), live = (on: boolean): LiveSettings => ({ ...defaultLiveSettings(), effects: { ...defaultEffects(), params: { glowMix: .2 }, links: [{ ...link, on }] } });
  assert.ok(wallInputs(show, live(true)).has('audio.highs')); assert.ok(!wallInputs(show, live(false)).has('audio.highs'));
});

test('effects on a part of the picture ask for what finds it, and take the colours of the look', () => {
  const s = { ...defaultLiveSettings(), look: 'kaleidoscope' as const, source: { kind: 'file' as const, deviceId: null } }, on = (part: 'all' | 'people' | 'far') => ({ ...s, effects: { ...defaultEffects(), on: part } });
  assert.ok(!usesPeople(on('all')) && usesPeople(on('people')) && !usesDepth(on('people')) && usesDepth(on('far')) && usesPeople(on('far')));
  assert.deepEqual(effectsPalette({ ...s, look: 'orbit' }), s.orbit.palette);
  for (const look of ['morphogen', 'relief', 'kaleidoscope'] as const) assert.equal(effectsPalette({ ...s, look }).length, 6);
});
