import test from 'node:test';
import assert from 'node:assert/strict';
import { sameProjectData } from '../src/core/project-equality';
import { createProject } from '../src/core/project';

test('equivalent edits do not record history, while parameter, layer order and metadata changes do', () => {
  const project = createProject();
  assert.equal(sameProjectData(project, structuredClone(project)), true);
  assert.equal(sameProjectData(project, { ...project, name: `${project.name} copy` }), false);
  const changed = structuredClone(project);
  changed.layers[0].params.seed++;
  assert.equal(sameProjectData(project, changed), false);
  assert.equal(sameProjectData({ a: undefined }, { b: undefined }), false);
  assert.equal(sameProjectData([1, 2], [2, 1]), false);
  assert.equal(sameProjectData([], {}), false);
});
