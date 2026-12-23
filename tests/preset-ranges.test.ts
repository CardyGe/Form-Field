import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPreset, createLayer, createProject, PRESETS, validateProject } from '../src/core/project';

test('every look stays inside the range of its controls, so a project that uses it opens again', () => {
  for (const preset of PRESETS) {
    const layer = applyPreset(createLayer(preset.kind), preset.id);
    assert.doesNotThrow(() => validateProject({ ...createProject(), layers: [layer] }), preset.id);
  }
});
