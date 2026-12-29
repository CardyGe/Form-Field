import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESETS, applyPreset, createLayer, readParameterDefinitions, visibleParameterDefinitions } from '../src/core/project';
import { asleep, deviceDefinitions, deviceOfKey, dialState, turnDial, dialsOf } from '../src/rack/dials';
import { FINISH_EFFECTS, finishAmount } from '../src/ui/finish-rack';
import type { Layer, ParameterDefinition } from '../src/shared/types';

/** The menus that may bring settings in or take them away. A slider must never be added here: it would shove the controls around under the hand. */
const MENUS = new Set(('patMade patLayout inkMode reliefMode panelMove totemFigure agateStyle agateView dotRelief formKind moireForm rayForm ferroForm boltForm laceMade doodleView swarmFrom swarmTo voxForm afterForm creaseForm faceView stageForm orbitLayout orbitPlayback orbitBackdrop orbitFinish orbitSpinMode ' +
  'style variant fill colorMode radial autoTravel mode scopeMode layout foldShape foldPath form foilBody keyMode splitShape splitOrder neonFlow bokehShape pointsForm bendField liquidStyle lumaWarpMode polarMode mirrorMode ' +
  'sortShape strataShape printType printColour printArea charColour tileStyle cutupInside slitShape slitMode crtMask databendMode chamberForm defocusForm extrudeForm hyperForm meterForm scanForm silkForm smearForm terrainForm vaultMove wobbForm').split(' '));
/** Every step of a short count, both ends and the middle of anything longer. */
const places = (d: ParameterDefinition) => d.step === 1 && d.max - d.min <= 12 ? Array.from({ length: d.max - d.min + 1 }, (_, i) => d.min + i) : [d.min, d.min + (d.max - d.min) * .47, d.max];
const at = (layer: Layer, key: string, value: number): Layer => ({ ...layer, params: { ...layer.params, [key]: value } });
const drawn = (layer: Layer, device: string) => deviceDefinitions(layer, device).map(d => d.key).join(' ');

test('no slider of any instrument adds a control or takes one away', () => {
  for (const kind of new Set(PRESETS.map(p => p.kind))) {
    const looks = PRESETS.filter(p => p.kind === kind);
    for (const look of new Set([looks[0], looks.at(-1)!])) {
      const layer = applyPreset(createLayer(kind), look.id), before = drawn(layer, 'src');
      for (const d of readParameterDefinitions(kind)) if (!MENUS.has(d.key) && deviceOfKey(layer, d.key) === 'src')
        for (const value of places(d)) assert.equal(drawn(at(layer, d.key, value), 'src'), before, `${kind} · ${look.id} · ${d.key} at ${value}`);
    }
  }
});

test('no slider of any effect adds a control or takes one away', () => {
  const layer = createLayer('agate');
  for (const effect of FINISH_EFFECTS) {
    const amount = finishAmount(effect), on = amount ? at(layer, amount.key, amount.usual) : layer, before = drawn(on, effect.id);
    for (const d of readParameterDefinitions('agate')) if (effect.keys.includes(d.key) && !MENUS.has(d.key))
      for (const value of places(d)) assert.equal(drawn(at(on, d.key, value), effect.id), before, `${effect.id} · ${d.key} at ${value}`);
  }
});

test('a setting that waits is dimmed in its place, and wakes there', () => {
  const plain = at(createLayer('opfold'), 'creaseTint', 0), lit = at(plain, 'creaseTint', .5);
  assert.deepEqual([...asleep(plain, 'src')].filter(key => key.startsWith('crease')), ['creaseBack', 'creaseHues', 'creaseCycle']);
  assert.equal(asleep(lit, 'src').has('creaseHues'), false);
  assert.equal(visibleParameterDefinitions(plain).some(d => d.key === 'creaseHues'), false, 'the randomiser still leaves it alone');
  // Its dial can be set ready before it wakes.
  const dial = dialState(plain, 'src', [{ key: 'creaseHues' }])!;
  assert.equal(dial.asleep, true);
  assert.notEqual(turnDial(plain, dial, 1).params.creaseHues, plain.params.creaseHues);
  assert.equal(dialsOf(plain, 'src', {}).length, dialsOf(lit, 'src', {}).length);
});
