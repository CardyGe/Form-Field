// The session layout each machine remembers: the inspector, the layer list and the library panel (shared looks library, task 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseChip, preferencesFrom } from '../src/ui/useWorkspace';

test('with nothing saved the library is shown at 232 px on All, and starts collapsed at the minimum window', () => {
  const wide = preferencesFrom(null, 1440);
  assert.equal(wide.libraryShown, true);
  assert.equal(wide.libraryWidth, 232);
  assert.equal(wide.libraryChip, 'all');
  assert.equal(preferencesFrom(null, 960).libraryShown, false);
});

test('a saved choice wins over the window size; widths stay within 184–360 and an unknown chip falls back to All', () => {
  assert.equal(preferencesFrom({ libraryShown: true }, 960).libraryShown, true);
  assert.equal(preferencesFrom({ libraryShown: false }, 1920).libraryShown, false);
  assert.equal(preferencesFrom({ libraryWidth: 300 }, 1440).libraryWidth, 300);
  assert.equal(preferencesFrom({ libraryWidth: 20 }, 1440).libraryWidth, 184);
  assert.equal(preferencesFrom({ libraryWidth: 900 }, 1440).libraryWidth, 360);
  assert.equal(preferencesFrom({ libraryWidth: 'wide' }, 1440).libraryWidth, 232);
  assert.equal(preferencesFrom({ libraryChip: 'show' }, 1440).libraryChip, 'show');
  assert.equal(preferencesFrom({ libraryChip: 'mine' }, 1440).libraryChip, 'all');
});

test('the inspector and layer list are read as before', () => {
  assert.deepEqual([preferencesFrom(null, 1440).inspectorOpen, preferencesFrom(null, 800).inspectorOpen, preferencesFrom(null, 1440).layersExpanded], [true, false, false]);
  assert.equal(preferencesFrom({ inspectorOpen: false, layersExpanded: true }, 1440).inspectorOpen, false);
  assert.equal(preferencesFrom({ inspectorOpen: false, layersExpanded: true }, 1440).layersExpanded, true);
});

test('Create remembers its own chip, Instruments with nothing saved; its two chips never reach the other workspaces', () => {
  assert.equal(preferencesFrom(null, 1440).libraryChipCreate, 'instruments');
  assert.equal(preferencesFrom({ libraryChipCreate: 'layer-presets' }, 1440).libraryChipCreate, 'layer-presets');
  assert.equal(preferencesFrom({ libraryChipCreate: 'show' }, 1440).libraryChipCreate, 'show');
  assert.equal(preferencesFrom({ libraryChipCreate: 'mine' }, 1440).libraryChipCreate, 'instruments');
  assert.equal(preferencesFrom({ libraryChip: 'instruments' }, 1440).libraryChip, 'all');
  assert.equal(preferencesFrom({ libraryChip: 'layer-presets', libraryChipCreate: 'show' }, 1440).libraryChip, 'all');
});

test('a chip of the looks chosen anywhere is the chip everywhere; a chip of Create\'s is Create\'s, and All elsewhere', () => {
  const start = preferencesFrom(null, 1440);
  const show = chooseChip(start, 'show', false);
  assert.deepEqual([show.libraryChip, show.libraryChipCreate], ['show', 'show']);
  const presets = chooseChip(start, 'presets', true);
  assert.deepEqual([presets.libraryChip, presets.libraryChipCreate], ['presets', 'presets']);
  const instruments = chooseChip(show, 'instruments', true);
  assert.deepEqual([instruments.libraryChip, instruments.libraryChipCreate], ['all', 'instruments']);
  assert.equal(chooseChip(show, 'layer-presets', false), show, 'Create\'s chips are not chosen elsewhere');
});
