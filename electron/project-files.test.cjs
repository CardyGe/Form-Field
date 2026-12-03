'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createProjectFile } = require('./project-files.cjs');

test('nothing is saved in place before a file is opened or saved', () => {
  const file = createProjectFile();
  assert.equal(file.inPlace('A'), null);
});

test('an opened file becomes the save-in-place target only once the window confirms it with the same id', () => {
  const file = createProjectFile();
  file.read('/b.formfield', 'B');
  assert.equal(file.inPlace('B'), null, 'reading alone adopts nothing');
  assert.equal(file.adopt('B'), true);
  assert.equal(file.inPlace('B'), '/b.formfield');
});

test('a file the window refused does not change the saved-in-place path', () => {
  const file = createProjectFile();
  file.saved('/a.formfield', 'A');
  file.read('/b.formfield', 'B'); // the window's strict check refuses B: it never confirms it
  assert.equal(file.inPlace('A'), '/a.formfield', 'project A still saves to A');
  assert.equal(file.inPlace('B'), null);
  // A confirmation for another id, or a second confirmation, adopts nothing.
  assert.equal(file.adopt('X'), false);
  assert.equal(file.adopt('B'), false, 'the read was used up by the refused confirmation');
  assert.equal(file.inPlace('A'), '/a.formfield');
});

test('a project whose id is not the opened file\'s is saved with a dialog, never in place (an Open undone)', () => {
  const file = createProjectFile();
  file.saved('/a.formfield', 'A');
  file.read('/b.formfield', 'B');
  file.adopt('B');
  assert.equal(file.inPlace('A'), null, 'Undo brought A back: Save asks where');
  assert.equal(file.inPlace('B'), '/b.formfield', 'Redo brings B back: it saves to B again');
});

test('ids are checked as strings; forget clears both the target and a pending read', () => {
  const file = createProjectFile();
  file.read('/b.formfield', 'B');
  assert.equal(file.adopt({ toString: () => 'B' }), false);
  file.read('/b.formfield', 'B');
  file.forget();
  assert.equal(file.adopt('B'), false);
  file.saved('/a.formfield', 'A');
  file.forget();
  assert.equal(file.inPlace('A'), null);
  assert.equal(file.inPlace(undefined), null);
});
