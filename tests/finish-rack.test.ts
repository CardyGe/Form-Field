import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISH_KEYS, FINISH_PARAMETERS } from '../src/core/finishing';
import { needsPrepare } from '../src/map/playout';
import { KIND_LABELS } from '../src/core/library';
import type { LayerKind } from '../src/shared/types';
import { warpControlVisible, visibleBelow } from '../src/rendering/warp';
import { createLayer, createProject, readParameterDefinitions, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { FINISH_GROUPS, FINISH_EFFECTS, addFinishEffect, applyEffectPreset, effectPresets, onEffectPreset, auditionFinishEffect, canToggle, copyFinishEffects, finishAmount, finishEffectOn, finishEffectsFor, finishRackEffects, finishSummary, pasteFinishEffects, removeFinishEffect, resetFinishEffect, searchFinishEffects, setFinishEffectsOn, toggleFinishEffect } from '../src/ui/finish-rack';

const effect = (id: string) => FINISH_EFFECTS.find(item => item.id === id)!;
const defs = (layer = createLayer('surface')) => visibleParameterDefinitions(layer);

test('every finish setting belongs to exactly one effect', () => {
  const owned = FINISH_EFFECTS.flatMap(item => item.keys).filter(key => FINISH_KEYS.includes(key));
  assert.deepEqual([...owned].sort(), [...FINISH_KEYS].sort());
  assert.equal(new Set(owned).size, owned.length);
});

test('a new layer shows every effect switched off', () => {
  const layer = createLayer('surface'), shown = finishEffectsFor(layer, defs(layer));
  assert.equal(shown.length, FINISH_EFFECTS.length);
  for (const item of shown) {
    assert.equal(finishEffectOn(layer, item, defs(layer)), false, item.id);
    assert.equal(finishSummary(layer, item, defs(layer)), '', item.id);
  }
});

test('graphic patterns take every effect; Meridian all but its own glow and echoes', () => {
  const missing = (kind: 'graphic' | 'meridian') => { const layer = createLayer(kind), got = finishEffectsFor(layer, defs(layer)); return FINISH_EFFECTS.filter(item => !got.includes(item)).map(item => item.id); };
  assert.deepEqual(missing('graphic'), []);
  assert.deepEqual(missing('meridian'), ['colour', 'glow', 'feedback', 'mosh']);
});

const sine = () => ({ kind: 'sine' as const, cycles: 1, phase: 0, amount: .5, points: [] });

test('the switch restores the exact amount and leaves the other settings alone', () => {
  const layer = createLayer('surface');
  layer.params.glowMix = 1.37; layer.params.glowSize = .22;
  const off = toggleFinishEffect(layer, effect('glow'), defs(layer));
  assert.equal(off.params.glowMix, 0);
  assert.equal(off.params.glowSize, .22);
  assert.equal(toggleFinishEffect(off, effect('glow'), defs(layer)).params.glowMix, 1.37);
  assert.equal(layer.params.glowMix, 1.37, 'The original layer is not mutated.');
});

test('an effect is added at 0%, with its opening look ready and nothing switched on', () => {
  for (const item of FINISH_EFFECTS) {
    const layer = createLayer('surface');
    if (!item.supported(layer)) continue;
    const added = addFinishEffect(layer, item, defs(layer));
    // Colour, Tone and Colour balance have no amount: they are added at rest.
    assert.equal(finishEffectOn(added, item, defs(added)), false, item.id);
    assert.deepEqual(finishRackEffects(added, defs(added)).map(e => e.id), [item.id]);
    for (const [key, value] of Object.entries(item.start ?? {})) {
      const d = FINISH_PARAMETERS.find(p => p.key === key)!;
      assert.ok(item.keys.includes(key) && value >= d.min && value <= d.max, key);
      assert.equal(added.params[key], key in item.power ? 0 : value, key);
    }
  }
});

test('the switch takes an added effect to the look it was made for', () => {
  for (const item of FINISH_EFFECTS.filter(e => finishAmount(e))) {
    const layer = createLayer('surface'), on = toggleFinishEffect(addFinishEffect(layer, item, defs(layer)), item, defs(layer));
    assert.equal(finishEffectOn(on, item, defs(layer)), true, item.id);
    for (const [key, value] of Object.entries({ ...item.power, ...item.start })) assert.equal(on.params[key], value, `${item.id} ${key}`);
    assert.deepEqual(auditionFinishEffect(layer, item, defs(layer)).params, on.params);
  }
});

test('adding never writes over settings already made, and adding twice changes nothing', () => {
  for (const item of FINISH_EFFECTS.filter(e => e.start)) {
    const layer = createLayer('surface');
    const [key] = Object.keys(item.start!).filter(k => !(k in item.power)), d = FINISH_PARAMETERS.find(p => p.key === key)!;
    layer.params[key] = d.min === d.default ? d.max : d.min;
    const added = addFinishEffect(layer, item, defs(layer));
    assert.equal(added.params[key], layer.params[key], `${item.id} keeps ${key}`);
    assert.equal(addFinishEffect(added, item, defs(layer)), added);
  }
});

test('Colour split counts channel order as on, and its switch clears both', () => {
  const layer = createLayer('surface'); layer.params.splitOrder = 2;
  assert.equal(finishSummary(layer, effect('split'), defs(layer)), 'Channels');
  const off = toggleFinishEffect(layer, effect('split'), defs(layer));
  assert.equal(finishEffectOn(off, effect('split'), defs(layer)), false);
  assert.equal(toggleFinishEffect(off, effect('split'), defs(layer)).params.splitOrder, 2);
});

test('an animated amount can be switched off, and its motion comes back with it', () => {
  const layer = createLayer('surface'); layer.modulations.glowMix = sine();
  const off = toggleFinishEffect(layer, effect('glow'), defs(layer));
  assert.equal(finishEffectOn(off, effect('glow'), defs(layer)), false);
  assert.deepEqual(toggleFinishEffect(off, effect('glow'), defs(layer)).modulations.glowMix, sine());
});

test('an effect without an amount is bypassed by its switch, once it does something', () => {
  const layer = createLayer('surface'), tone = effect('tone');
  assert.equal(canToggle(addFinishEffect(layer, tone, defs(layer)), tone, defs(layer)), false);
  layer.params.toneContrast = 1.2;
  const off = toggleFinishEffect(layer, tone, defs(layer));
  assert.equal(off.params.toneContrast, 1);
  assert.equal(canToggle(off, tone, defs(layer)), true);
  assert.equal(toggleFinishEffect(off, tone, defs(layer)).params.toneContrast, 1.2);
});

test('one switch turns every effect off and back as it was, and one can stand alone', () => {
  const layer = createLayer('surface'), all = FINISH_EFFECTS;
  layer.params.glowMix = .7; layer.params.crtAmount = .5;
  const off = setFinishEffectsOn(layer, all, defs(layer), new Set());
  assert.equal(all.some(e => finishEffectOn(off, e, defs(layer))), false);
  assert.deepEqual(setFinishEffectsOn(off, all, defs(layer), new Set(['glow', 'crt'])).params, layer.params);
  const solo = setFinishEffectsOn(layer, all, defs(layer), new Set(['crt']));
  assert.deepEqual([solo.params.glowMix, solo.params.crtAmount], [0, .5]);
});

test('the rack is saved with the project, and damage in it never stops the project opening', () => {
  const project = createProject(), [layer] = project.layers, glow = effect('glow');
  layer.params.glowMix = 1.1; layer.modulations.glowMix = sine();
  project.layers = [addFinishEffect(toggleFinishEffect(layer, glow, defs(layer)), effect('crt'), defs(layer))];
  const read = validateProject(JSON.parse(JSON.stringify(project))).layers[0];
  assert.deepEqual(read.rack, project.layers[0].rack);
  assert.ok(finishRackEffects(read, defs(read)).some(e => e.id === 'crt'), 'An effect waiting at 0% is still listed.');
  assert.equal(toggleFinishEffect(read, glow, defs(read)).params.glowMix, 1.1);
  const damaged = { ...project, layers: [{ ...project.layers[0], rack: { glow: { amounts: { glowMix: 99, nope: 1, glowSize: 'x' }, motion: { glowMix: { kind: 'wrong' } } }, 'a b': {}, crt: 4 } }] };
  assert.deepEqual(validateProject(damaged).layers[0].rack, { glow: { amounts: { glowMix: 2 } } });
  assert.equal(validateProject({ ...project, layers: [{ ...project.layers[0], rack: 'x' }] }).layers[0].rack, undefined);
});

test('copied effects land on another layer with their settings, motion, links and switch', () => {
  const from = createLayer('surface'), crt = effect('crt'), glow = effect('glow');
  Object.assign(from.params, { crtAmount: .6, crtLines: 420, glowMix: .9 }); from.modulations.crtCurve = sine();
  from.links = [{ id: 'a', target: 'crtAmount', input: 'audio.bass', on: true } as never];
  const copied = copyFinishEffects(toggleFinishEffect(from, glow, defs(from)), [crt, glow]);
  const to = createLayer('meridian'), pasted = pasteFinishEffects(to, copied, defs(to));
  assert.deepEqual([pasted.params.crtAmount, pasted.params.crtLines], [.6, 420]);
  assert.deepEqual(pasted.modulations.crtCurve, sine());
  assert.equal(pasted.links!.length, 1); assert.notEqual(pasted.links![0].id, 'a');
  assert.equal(pasted.rack!.glow, undefined, 'Meridian takes no glow.');
  const again = createLayer('fractal'), both = pasteFinishEffects(again, copied, defs(again));
  assert.equal(toggleFinishEffect(both, glow, defs(both)).params.glowMix, .9);
});

test('effects without a switch report how many settings changed', () => {
  const layer = createLayer('surface'); layer.params.toneContrast = 1.2; layer.params.vibrance = .3;
  assert.equal(finishSummary(layer, effect('tone'), defs(layer)), '2 changed');
});

test('remove clears only that effect; reset goes back to its opening look and keeps the amount', () => {
  const layer = toggleFinishEffect(addFinishEffect(createLayer('surface'), effect('crt'), defs()), effect('crt'), defs());
  Object.assign(layer.params, { crtAmount: .4, crtLines: 900, printMix: 1 }); layer.modulations.crtCurve = sine(); layer.modulations.crtAmount = sine();
  const gone = removeFinishEffect(layer, effect('crt'), defs(layer));
  assert.deepEqual([gone.params.crtAmount, gone.modulations.crtCurve, gone.rack, gone.params.printMix], [0, undefined, undefined, 1]);
  const reset = resetFinishEffect(layer, effect('crt'), defs(layer));
  assert.deepEqual([reset.params.crtAmount, reset.params.crtLines, reset.modulations.crtCurve], [.4, effect('crt').start!.crtLines, undefined]);
  assert.deepEqual(reset.modulations.crtAmount, sine());
});

test('a new layer lists no effects until one is added', () => {
  const layer = createLayer('surface');
  assert.deepEqual(finishRackEffects(layer, defs(layer)), []);
  assert.deepEqual(finishRackEffects(addFinishEffect(layer, effect('tone'), defs(layer)), defs(layer)).map(item => item.id), ['tone']);
});

test('the list keeps effects that are on or have changed settings', () => {
  const layer = createLayer('surface'); layer.params.glowMix = .5; layer.params.printSize = 12;
  assert.deepEqual(finishRackEffects(layer, defs(layer)).map(item => item.id), ['print', 'glow']);
});

test('the list never shows an effect the layer cannot take', () => {
  const layer = createLayer('meridian');
  layer.rack = { glow: {} };
  assert.deepEqual(finishRackEffects(layer, defs(layer)), []);
});

test('search matches names, groups and descriptions, with every word required', () => {
  const ids = (query: string) => searchFinishEffects(FINISH_EFFECTS, query).map(item => item.id);
  assert.deepEqual(ids('glow'), ['glow', 'neon', 'aura', 'vapour', 'cloud', 'led', 'burn']); // the others say "glowing"
  assert.ok(ids('time').includes('feedback'));
  assert.ok(ids('halftone').includes('print'));
  assert.deepEqual(ids('halftone glow'), []);
  assert.equal(ids('  ').length, FINISH_EFFECTS.length);
});

test('warp controls appear only for the type that uses them', () => {
  const base = createLayer('surface');
  const on = (params: Record<string, number>) => ({ ...base, params: { ...base.params, bendAmount: .2, ...params } });
  assert.equal(warpControlVisible(base, 'bendAmount'), true);
  assert.equal(warpControlVisible(base, 'bendField'), false);
  assert.equal(warpControlVisible(on({ bendField: 1 }), 'bendDetail'), true);
  assert.equal(warpControlVisible(on({ bendField: 0 }), 'bendDetail'), false);
  assert.equal(warpControlVisible(on({ bendField: 3 }), 'bendPoints'), true);
  assert.equal(warpControlVisible(on({ bendField: 2 }), 'bendFalloff'), true);
  assert.equal(warpControlVisible(on({ bendField: 1 }), 'bendFalloff'), false);
  assert.equal(warpControlVisible(on({ bendField: 0 }), 'bendAngle'), true);
  assert.equal(warpControlVisible(on({ bendField: 4 }), 'bendAngle'), false);
});

test('the other warps show their extras only for the choice that uses them', () => {
  const base = createLayer('surface');
  const p = (params: Record<string, number>) => ({ ...base, params: { ...base.params, ...params } });
  assert.equal(warpControlVisible(p({ liquidStyle: 1 }), 'liquidTrail'), false);
  assert.equal(warpControlVisible(p({ liquidAmount: .3, liquidStyle: 1 }), 'liquidTrail'), true);
  assert.equal(warpControlVisible(p({ liquidAmount: .3, liquidStyle: 0 }), 'liquidTrail'), false);
  assert.equal(warpControlVisible(p({ lumaWarpAmount: .3, lumaWarpMode: 0 }), 'lumaWarpAngle'), true);
  assert.equal(warpControlVisible(p({ lumaWarpAmount: .3, lumaWarpMode: 1 }), 'lumaWarpAngle'), false);
  assert.equal(warpControlVisible(p({ mirrorAmount: 1, mirrorMode: 3 }), 'mirrorSegments'), true);
  assert.equal(warpControlVisible(p({ mirrorAmount: 1, mirrorMode: 2 }), 'mirrorSegments'), false);
  assert.equal(warpControlVisible(p({ polarAmount: 1 }), 'polarTwist'), true);
  assert.equal(warpControlVisible(p({}), 'polarTwist'), false);
  assert.equal(warpControlVisible({ ...base, modulations: { mirrorAmount: { kind: 'sine', amount: .2, cycles: 1, phase: 0, points: [] } } }, 'mirrorMode'), true);
});

test('a layer below means a visible layer under this one', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(id => ({ ...createLayer('surface'), id }));
  assert.equal(visibleBelow([a, b, c], 'a'), false);
  assert.equal(visibleBelow([a, b, c], 'c'), true);
  assert.equal(visibleBelow([{ ...a, visible: false }, b], 'b'), false);
  assert.equal(visibleBelow([a, b], 'missing'), false);
});

test('warp labels and descriptions avoid the technical words', () => {
  const banned = /displacement|domain|curl|divergence|gradient|advection/i;
  for (const id of ['warp', 'liquid', 'lumaWarp', 'polar', 'mirror', 'sort', 'strata']) {
    const item = effect(id), defs = visibleParameterDefinitions(createLayer('surface')).filter(d => item.keys.includes(d.key));
    for (const text of [item.label, item.description, ...defs.flatMap(d => [d.label, d.description ?? ''])]) assert.doesNotMatch(text, banned, `${id}: ${text}`);
  }
});

test('Print controls follow the screen and colour choices', async () => {
  const { printControlShown, printDisabledOptions } = await import('../src/ui/finish-rack');
  const layer = (params: Record<string, number>) => { const l = createLayer('surface'); Object.assign(l.params, { printMix: 1 }, params); return l; };
  // Shimmer moves dither and blue-noise cells only.
  for (const [type, shown] of [[0, false], [1, false], [2, true], [3, true]] as const) assert.equal(printControlShown(layer({ printType: type }), 'printShimmer'), shown, `type ${type}`);
  // Invert flips the whole-colour screen and the retro palette; RGB light and CMYK ink ignore it.
  for (const [colour, shown] of [[0, true], [1, true], [2, false], [3, false], [4, true]] as const) assert.equal(printControlShown(layer({ printColour: colour }), 'printInvert'), shown, `colour ${colour}`);
  // Retro spans the whole palette with hard edges and no paper, so Largest mark, Mark softness and Paper do nothing.
  for (const key of ['printMax', 'printSoft', 'printPaper']) {
    assert.equal(printControlShown(layer({ printColour: 4 }), key), false, key);
    assert.equal(printControlShown(layer({ printColour: 0 }), key), true, key);
  }
  assert.equal(printControlShown(layer({ printColour: 4 }), 'printRetro'), true);
  // Retro draws the Classic dot as Round, so Classic is offered only without it.
  assert.deepEqual(printDisabledOptions(layer({ printColour: 4 }), 'printDot'), [1]);
  assert.equal(printDisabledOptions(layer({ printColour: 0 }), 'printDot'), undefined);
  assert.equal(printDisabledOptions(layer({ printColour: 4 }), 'printType'), undefined);
  // Everything but the amount hides while Print is off.
  assert.equal(printControlShown(layer({ printMix: 0 }), 'printType'), false);
  assert.equal(printControlShown(layer({ printMix: 0 }), 'printMix'), true);
});

test('the Signal group is last and lists the signal effects in order', () => {
  assert.equal(FINISH_GROUPS[FINISH_GROUPS.length - 1], 'Signal');
  assert.deepEqual(FINISH_EFFECTS.filter(item => item.group === 'Signal').map(item => item.id), ['mosh', 'vhs', 'drop', 'crt', 'jpeg', 'databend', 'jolt', 'aerial', 'circuit', 'meter', 'wobb']);
});

test('no finish shares a setting name with an instrument', () => {
  for (const kind of Object.keys(KIND_LABELS) as LayerKind[]) { const keys = readParameterDefinitions(kind).map(d => d.key); assert.equal(new Set(keys).size, keys.length, `${kind}: ${keys.filter((k, i) => keys.indexOf(k) !== i)}`); }
});

test('adding an effect never restarts a clip that is playing, and its whole-step settings still do once it shows', () => {
  for (const kind of ['surface', 'morphogen', 'graphic'] as LayerKind[]) {
    const layer = createLayer(kind), project = { ...createProject(), layers: [layer] }, with_ = (l: typeof layer) => ({ ...project, layers: [l] });
    for (const item of finishEffectsFor(layer, defs(layer))) {
      const added = addFinishEffect(layer, item, defs(layer));
      assert.equal(needsPrepare(project, with_(added)), false, `${kind} ${item.id} added`);
      assert.equal(needsPrepare(with_(added), with_(removeFinishEffect(added, item, defs(layer)))), false, `${kind} ${item.id} removed at 0%`);
      const key = finishAmount(item)?.key;
      if (key && !(key in (item.start ?? {}))) assert.equal(needsPrepare(with_(added), with_({ ...added, params: { ...added.params, [key]: .5 } })), false, `${kind} ${item.id} raised`);
    }
    const mirror = toggleFinishEffect(addFinishEffect(layer, effect('mirror'), defs(layer)), effect('mirror'), defs(layer));
    assert.equal(needsPrepare(with_(mirror), with_({ ...mirror, params: { ...mirror.params, mirrorMode: 1 } })), true);
  }
});

test('a preset sets its own effect alone, keeps the amount, and comes in at 0% where the effect is new', () => {
  let layer = addFinishEffect(createLayer('surface'), effect('chrome'), defs()); layer = addFinishEffect(layer, effect('blob'), defs());
  layer = { ...layer, order: ['blob', 'chrome'], params: { ...layer.params, chromeAmount: .7, blobAmount: .4 } };
  const rods = effectPresets(effect('blob')).find(p => p.name === 'Glass Rods')!, next = applyEffectPreset(layer, effect('blob'), rods, defs());
  assert.equal(next.params.blobAmount, .4); assert.equal(next.params.blobForm, 4);
  assert.ok(onEffectPreset(next, effect('blob'), rods, defs())); assert.ok(!onEffectPreset(layer, effect('blob'), rods, defs()));
  assert.equal(next.params.chromeAmount, .7); assert.deepEqual(next.order, layer.order); assert.deepEqual(Object.keys(next.rack!).sort(), ['blob', 'chrome']);
  const fresh = applyEffectPreset(createLayer('surface'), effect('blob'), rods, defs());
  assert.equal(fresh.params.blobAmount, 0); assert.ok(fresh.rack!.blob);
});

test('no preset of an effect touches another effect', () => {
  for (const item of FINISH_EFFECTS) for (const preset of effectPresets(item)) assert.ok(Object.keys(preset.params).every(key => item.keys.includes(key)), preset.name);
  assert.ok(FINISH_EFFECTS.filter(item => effectPresets(item).length).length >= 30);
});
