'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createProjectFile } = require('./project-files.cjs');

test('nothing is saved in place before a file is opened or saved', () => {
  const file = createProjectFile();
  assert.equal(file.inPlace('A', ''), null);
});

test('an opened file becomes the save-in-place target only once the window confirms it with the same id', () => {
  const file = createProjectFile();
  file.read('/b.formfield', 'B');
  assert.equal(file.inPlace('B', '/b.formfield'), null, 'reading alone adopts nothing');
  assert.equal(file.adopt('B'), true);
  assert.equal(file.inPlace('B', '/b.formfield'), '/b.formfield');
});

test('a file the window refused does not change the saved-in-place path', () => {
  const file = createProjectFile();
  file.saved('/a.formfield', 'A');
  file.read('/b.formfield', 'B'); // the window's strict check refuses B: it never confirms it
  assert.equal(file.inPlace('A', '/a.formfield'), '/a.formfield', 'project A still saves to A');
  assert.equal(file.inPlace('B', '/b.formfield'), null);
  // A confirmation for another id, or a second confirmation, adopts nothing.
  assert.equal(file.adopt('X'), false);
  assert.equal(file.adopt('B'), false, 'the read was used up by the refused confirmation');
  assert.equal(file.inPlace('A', '/a.formfield'), '/a.formfield');
});

test('a project whose id is not the opened file\'s is saved with a dialog, never in place (an Open undone)', () => {
  const file = createProjectFile();
  file.saved('/a.formfield', 'A');
  file.read('/b.formfield', 'B');
  file.adopt('B');
  assert.equal(file.inPlace('A', '/a.formfield'), null, 'Undo brought A back: Save asks where');
  assert.equal(file.inPlace('B', '/b.formfield'), '/b.formfield', 'Redo brings B back: it saves to B again');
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
  assert.equal(file.inPlace('A', '/a.formfield'), null);
  assert.equal(file.inPlace(undefined, '/a.formfield'), null);
});

test('two files with the same id: a project is saved in place only to the file the window shows it came from', () => {
  const file = createProjectFile();
  // Save As A to A2 (same id), edit, Open A, Undo: the window shows A2's edits and names A2 again.
  file.saved('/a2.formfield', 'X');
  file.read('/a.formfield', 'X');
  file.adopt('X');
  assert.equal(file.inPlace('X', '/a2.formfield'), null, 'A2\'s edits never go into A');
  assert.equal(file.inPlace('X', '/a.formfield'), '/a.formfield', 'Redo: A saves to A');
  assert.equal(file.inPlace('X', ''), null, 'a window that shows no file (reloaded, or a new project) is asked where');
  assert.equal(file.inPlace('X', { toString: () => '/a.formfield' }), null, 'paths are checked as strings');
});
