import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISH_LOOKS, applyFinish, createLayer, createProject, parameterDefinitions, validateProject } from '../src/core/project';
import { EFFECT_LOOKS } from '../src/core/effect-looks';
import { EXTRAS } from '../src/rendering/extras';

const examples = FINISH_LOOKS.filter(look => look.effect), definitions = parameterDefinitions('surface');

test('every example turns its own effect up, with values its sliders can hold', () => {
  assert.equal(new Set(FINISH_LOOKS.map(look => look.id)).size, FINISH_LOOKS.length, 'no two looks share an id');
  for (const [effect, looks] of Object.entries(EFFECT_LOOKS)) {
    const own = EXTRAS.find(e => e.label === effect);
    assert.ok(own || effect === 'Stacks', `${effect} is an effect`); assert.ok(looks.length >= 3, effect);
    for (const look of looks) {
      if (own) assert.ok(look.params[own.keys[0]] > 0, `${look.name} turns ${effect} up`);
      for (const [key, value] of Object.entries(look.params)) {
        const d = definitions.find(d => d.key === key); assert.ok(d, `${look.name}: ${key}`);
        assert.ok(value >= d.min && value <= d.max && Math.abs((value - d.min) / d.step - Math.round((value - d.min) / d.step)) < 1e-6, `${look.name}: ${key} ${value}`);
      }
    }
  }
});

test('an example replaces the one before it, and No finish clears it', () => {
  const plain = applyFinish(createLayer('surface'), 'finish-none'); let layer = plain;
  for (const look of examples) {
    layer = applyFinish(layer, look.id); validateProject({ ...createProject(), layers: [layer] });
    assert.deepEqual(layer.params, { ...plain.params, ...look.params }, look.name);
  }
  assert.deepEqual(applyFinish(layer, 'finish-none').params, plain.params);
});

test('the other finishes leave an effect that was added alone', () => {
  const layer = createLayer('surface'); layer.params.laserAmount = .6;
  assert.equal(applyFinish(layer, 'finish-soft-glow').params.laserAmount, .6);
});
