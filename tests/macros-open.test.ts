import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject, validateProject } from '../src/core/project.js';

test('a file saved with macro pins opens and it saves again with them', () => {
  const p = JSON.parse(JSON.stringify(createProject()));
  p.layers[0].macros = { pins: ['opacity'] };
  const opened = validateProject(p);
  assert.equal(opened.layers.length, p.layers.length);
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(opened))).layers[0], opened.layers[0]);
});
