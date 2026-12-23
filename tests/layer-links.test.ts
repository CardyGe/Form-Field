/** A layer's own sound links: kept in the file, applied to what is drawn only, and heard on the wall. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { LayerLinks, dropLayerLinks, layerLink, layerLinkRange, setLayerLink, withoutLayerLinks } from '../src/core/layer-links';
import { FINISH_LOOKS, applyFinish, createLayer, createProject, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { wallInputs } from '../src/map/messages';
import { createShow, type ShowDocument } from '../src/map/show';
import type { Layer, Project } from '../src/shared/types';
import { newLayerLink } from '../src/ui/SoundLink';
import { FINISH_EFFECTS, finishEffectOn, resetFinishEffect, toggleFinishEffect } from '../src/ui/finish-rack';
import { showReacts } from '../src/ui/show-reacts';

const linked = (key: string, input = 'audio.bass', base = 0): Layer => { const layer = createLayer('surface'); return setLayerLink(layer, key, newLayerLink('l', input, key, base, layerLinkRange(layer, key)!)); };
const project = (...layers: Layer[]): Project => ({ ...createProject(), layers });
const loud = { 'audio.bass': 1 };

test('a link moves what is drawn, by its amount of the range, and never the project', () => {
  const p = project(linked('glowMix')), before = structuredClone(p), links = new LayerLinks(), range = layerLinkRange(p.layers[0], 'glowMix')!;
  const drawn = links.apply(p, loud, 0, 0).layers[0];
  assert.ok(Math.abs(drawn.params.glowMix - .3 * (range.max - range.min)) < 1e-9);
  assert.equal(links.value(p.layers[0].id, 'glowMix'), drawn.params.glowMix);
  assert.deepEqual(p, before); assert.equal(drawn.links, undefined, 'the drawing code sees plain values');
  assert.equal(links.apply(p, {}, 16, 0).layers[0].params.glowMix, p.layers[0].params.glowMix, 'no sound: the set value');
});

test('a link falls at its own speed, and holds while playback is paused', () => {
  const p = project(linked('glowMix')), links = new LayerLinks();
  const at = (level: number, now: number, hold = false) => links.apply(p, { 'audio.bass': level }, now, 0, hold).layers[0].params.glowMix;
  const top = at(1, 0), later = at(0, 100);
  assert.ok(later < top && later > 0);
  assert.equal(at(1, 200, true), later); assert.equal(at(0, 5000, true), later);
});

test('opacity and placement can be linked, and stay inside their limits', () => {
  const layer = linked('opacity', 'audio.bass', 1);
  assert.ok(layerLink(layer, 'opacity')!.amount < 0, 'full opacity has no room above, so the bass pulls it down');
  const p = project(setLayerLink(layer, 'transform.scale', newLayerLink('s', 'audio.bass', 'transform.scale', 0, layerLinkRange(layer, 'transform.scale')!)));
  const drawn = new LayerLinks().apply(p, loud, 0, 0).layers[0];
  assert.ok(Math.abs(drawn.opacity - .7) < 1e-9); assert.ok(Math.abs(drawn.transform.scale - 1.3) < 1e-9);
});

test('two copies of a layer keep their own rise and fall', () => {
  const layer = linked('glowMix'), copy = { ...structuredClone(layer), id: 'copy' }, links = new LayerLinks();
  links.apply(project(layer), loud, 0, 0);
  const both = links.apply(project(layer, copy), { 'audio.bass': 0 }, 16, 0).layers;
  assert.ok(both[0].params.glowMix > 0); assert.equal(both[1].params.glowMix, 0);
});

test('settings that restart or choose cannot be linked; a setting between two endpoints is left to its motion', () => {
  const layer = createLayer('surface');
  assert.equal(layerLinkRange(layer, 'seed'), null); assert.equal(layerLinkRange(layer, 'printCell') ?? layerLinkRange(layer, 'nope'), null);
  for (const d of visibleParameterDefinitions(layer)) if (d.step >= 1) assert.equal(layerLinkRange(layer, d.key), null, d.key);
  const moving = linked('glowMix'); moving.modulations.glowMix = { kind: 'sine', cycles: 1, phase: 0, amount: .2, points: [], range: { min: 0, max: 1 } };
  assert.equal(new LayerLinks().apply(project(moving), loud, 0, 0).layers[0].params.glowMix, moving.params.glowMix);
});

test('links are saved with the composition; damaged ones are left out and the look still opens', () => {
  const p = project(linked('glowMix'));
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(p))).layers[0].links, p.layers[0].links);
  const good = p.layers[0].links![0];
  const damaged = { ...p, layers: [{ ...p.layers[0], links: [good, { ...good }, { ...good, id: 'b', target: 'gone' }, { ...good, id: 'c', input: '<x>' }, null] }] };
  assert.deepEqual(validateProject(damaged).layers[0].links, [good]);
  assert.equal('links' in validateProject({ ...p, layers: [{ ...p.layers[0], links: 'no' }] } as unknown).layers[0], false);
  assert.equal('links' in withoutLayerLinks(p).layers[0], false);
});

test('an effect resting at zero under a link is on; off silences the link, and removing the effect removes it', () => {
  const glow = FINISH_EFFECTS.find(e => e.id === 'glow')!, layer = linked('glowMix'), defs = visibleParameterDefinitions(layer);
  assert.ok(finishEffectOn(layer, glow, defs));
  const off = toggleFinishEffect(layer, glow, defs);
  assert.equal(finishEffectOn(off.layer, glow, defs), false);
  assert.ok(toggleFinishEffect(off.layer, glow, defs, off.stored).layer.links![0].on);
  assert.equal(resetFinishEffect(layer, glow, defs).links, undefined);
  assert.equal(applyFinish(layer, FINISH_LOOKS[0].id).links, undefined);
  assert.equal(dropLayerLinks(layer, ['glowMix']).links, undefined);
});

test('the wall listens for a composition\'s own links', () => {
  const show = (p: Project): ShowDocument => ({ ...createShow(), sources: [{ id: 's', kind: 'instrument', project: p, speed: 1, revision: 0, tempoSync: null }] });
  const plain = show(project(createLayer('surface'))), with_ = show(project(linked('glowMix', 'midi.cc.1.7')));
  assert.equal(showReacts(plain), false); assert.equal(showReacts(with_), true);
  assert.ok(wallInputs(with_, null).has('midi.cc.1.7')); assert.equal(wallInputs(plain, null).has('midi.cc.1.7'), false);
});
