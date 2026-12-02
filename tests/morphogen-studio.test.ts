import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { applyPreset, createLayer, createProject, parameterDefinitions, PRESETS, validateProject, varyLayer, visibleParameterDefinitions } from '../src/core/project';
import { GLOW_KEYS, FEEDBACK_KEYS } from '../src/core/finishing';
import { MORPH_LOOKS } from '../src/morphogen/looks';
import { MORPH_CONTROLS } from '../src/morphogen/params';
import { MORPH_CHOICES, MORPH_PARAMETERS } from '../src/morphogen/studio';
import { canLinkParameter } from '../src/map/targets';
import { supportsGlow } from '../src/rendering/bloom';
import { supportsFeedback } from '../src/rendering/feedback';
import { supportsSlitScan } from '../src/rendering/slitscan';

test('the Studio instrument reads the same parameter table as the Live look, with the layer seed in place of its own', () => {
  const definitions = parameterDefinitions('morphogen');
  for (const c of MORPH_CONTROLS.filter(c => c.key !== 'seed')) {
    const d = definitions.find(x => x.key === c.key);
    assert.ok(d, c.key);
    assert.deepEqual([d.min, d.max, d.step, d.default], [c.min, c.max, c.step, c.default], c.key);
  }
  assert.equal(definitions.some(d => d.key === 'seed'), false);
});

test('a new layer and every look survive saving and opening, and a large varied seed still validates', () => {
  const layer = createLayer('morphogen');
  assert.equal(layer.name, 'Morphogen');
  assert.equal(PRESETS.filter(p => p.kind === 'morphogen').length, MORPH_LOOKS.length);
  for (const look of MORPH_LOOKS) {
    const project = { ...createProject(), layers: [applyPreset(layer, look.id)] };
    assert.deepEqual(validateProject(JSON.parse(JSON.stringify(project))), project, look.name);
    for (const [key, value] of Object.entries(look.params)) assert.equal(project.layers[0].params[key], value, `${look.name} ${key}`);
  }
  const varied = varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, 7);
  validateProject(JSON.parse(JSON.stringify({ ...createProject(), layers: [varied] })));
});

test('it keeps its own bloom and grain: the shared glow, echo and time slices stay off', () => {
  const layer = createLayer('morphogen');
  assert.equal(supportsGlow(layer), false);
  assert.equal(supportsFeedback(layer), false);
  assert.equal(supportsSlitScan(layer), false);
  const shown = visibleParameterDefinitions(layer).map(d => d.key);
  assert.equal(shown.some(key => GLOW_KEYS.includes(key) || FEEDBACK_KEYS.includes(key)), false);
});

test('sound links move the continuous controls, never a choice', () => {
  const layer = createLayer('morphogen');
  for (const key of Object.keys(MORPH_CHOICES)) assert.equal(canLinkParameter(layer, key), false, key);
  assert.equal(canLinkParameter(layer, 'growth'), true);
});

test('Studio shows only the macros up front; the choices stay in their own dropdowns', () => {
  const upFront = MORPH_PARAMETERS.filter(d => !d.advanced && !(d.key in MORPH_CHOICES));
  assert.equal(upFront.length, 8);
  assert.ok(upFront.every(d => d.group === 'Macros'));
  assert.equal(MORPH_PARAMETERS.length, MORPH_CONTROLS.length - 1);
  for (const key of Object.keys(MORPH_CHOICES)) assert.ok(MORPH_PARAMETERS.some(d => d.key === key), key);
});
