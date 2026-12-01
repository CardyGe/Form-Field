// Picking a look by click from the library (shared looks library, task 9): the one cell or shape a click fills, and the
// mounted screen's hand that fills it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryTarget, onLibraryPick, onLibraryTarget, pickFromLibrary, setLibraryTarget, NO_TARGET } from '../src/looks/target';

test('no target to begin with', () => {
  assert.equal(libraryTarget(), null);
});

test('a target is kept and listeners hear each change, until they let go', () => {
  let heard = 0;
  const off = onLibraryTarget(() => { heard++; });
  setLibraryTarget({ kind: 'cell', row: 1, zone: 2, name: 'Scene 2 · Zone 3' });
  assert.deepEqual(libraryTarget(), { kind: 'cell', row: 1, zone: 2, name: 'Scene 2 · Zone 3' });
  assert.equal(heard, 1);
  // The same target again is no change: the header does not redraw for nothing.
  setLibraryTarget({ kind: 'cell', row: 1, zone: 2, name: 'Scene 2 · Zone 3' });
  assert.equal(heard, 1);
  setLibraryTarget({ kind: 'shape', id: 'a', name: 'Shape 1' });
  assert.equal(heard, 2);
  off();
  setLibraryTarget(null);
  assert.equal(heard, 2);
  assert.equal(libraryTarget(), null);
});

test('with no target a pick reaches nobody and says what to do', () => {
  const got: string[] = [];
  onLibraryPick(v => got.push(v));
  setLibraryTarget(null);
  assert.equal(pickFromLibrary('preset:salt-mandala'), NO_TARGET);
  assert.equal(NO_TARGET, 'Pick a cell or a shape first, or drag.');
  assert.deepEqual(got, []);
  onLibraryPick(null);
});

test('with a target the mounted screen is handed the value; with none mounted nothing happens', () => {
  const got: string[] = [];
  onLibraryPick(v => got.push(v));
  setLibraryTarget({ kind: 'shape', id: 'a', name: 'Shape 1' });
  assert.equal(pickFromLibrary('look:source-1'), null);
  assert.deepEqual(got, ['look:source-1']);
  onLibraryPick(null);
  assert.equal(pickFromLibrary('live'), null);
  assert.deepEqual(got, ['look:source-1']);
  setLibraryTarget(null);
});
