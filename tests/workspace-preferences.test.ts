// The session layout each machine remembers: the inspector, the layer list and the library panel (shared looks library, task 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseChip, preferencesFrom } from '../src/ui/useWorkspace';

test('with nothing saved the library is shown at 252 px on All, and starts collapsed at the minimum window', () => {
  const wide = preferencesFrom(null, 1440);
  assert.equal(wide.libraryShown, true);
  assert.equal(wide.libraryWidth, 252);
  assert.equal(wide.libraryChip, 'all');
  assert.equal(preferencesFrom(null, 960).libraryShown, false);
});

test('a saved choice wins over the window size; widths stay within 184–360 and an unknown chip falls back to All', () => {
  assert.equal(preferencesFrom({ libraryShown: true }, 960).libraryShown, true);
  assert.equal(preferencesFrom({ libraryShown: false }, 1920).libraryShown, false);
  assert.equal(preferencesFrom({ libraryWidth: 300 }, 1440).libraryWidth, 300);
  assert.equal(preferencesFrom({ libraryWidth: 20 }, 1440).libraryWidth, 184);
  assert.equal(preferencesFrom({ libraryWidth: 900 }, 1440).libraryWidth, 360);
  assert.equal(preferencesFrom({ libraryWidth: 'wide' }, 1440).libraryWidth, 252);
  assert.equal(preferencesFrom({ libraryWidth: 232 }, 1440).libraryWidth, 252, 'the old default grows; a chosen width stays');
  assert.equal(preferencesFrom({ libraryWidth: 240 }, 1440).libraryWidth, 240);
  assert.deepEqual([undefined, 200, 20].map(libraryWidthMix => preferencesFrom({ libraryWidth: 240, libraryWidthMix }, 1440).libraryWidthMix), [132, 200, 124], 'Mix has a width of its own');
  assert.equal(preferencesFrom({ libraryChip: 'show' }, 1440).libraryChip, 'show');
  assert.equal(preferencesFrom({ libraryChip: 'mine' }, 1440).libraryChip, 'all');
});

test('the inspector and layer list are read as before', () => {
  assert.deepEqual([preferencesFrom(null, 1440).inspectorOpen, preferencesFrom(null, 800).inspectorOpen, preferencesFrom(null, 1440).layersExpanded], [true, false, false]);
  assert.equal(preferencesFrom({ inspectorOpen: false, layersExpanded: true }, 1440).inspectorOpen, false);
  assert.equal(preferencesFrom({ inspectorOpen: false, layersExpanded: true }, 1440).layersExpanded, true);
});

test('Create remembers its own chip, Instruments with nothing saved; a chip saved before December 2026 opens on the nearest one', () => {
  const create = (chip: unknown) => preferencesFrom({ libraryChipCreate: chip }, 1440).libraryChipCreate;
  assert.equal(preferencesFrom(null, 1440).libraryChipCreate, 'instruments');
  assert.deepEqual(['layer-presets', 'show', 'presets', 'all', 'media', 'camera', 'mine'].map(create),
    ['layer-presets', 'show', 'layer-presets', 'instruments', 'instruments', 'instruments', 'instruments']);
  assert.equal(preferencesFrom({ libraryChip: 'instruments' }, 1440).libraryChip, 'all');
});

test('Camera, Map and Perform share a chip and Create keeps its own', () => {
  const start = preferencesFrom(null, 1440);
  const map = chooseChip(start, 'show', false), create = chooseChip(map, 'layer-presets', true);
  assert.deepEqual([map.libraryChip, map.libraryChipCreate], ['show', 'instruments']);
  assert.deepEqual([create.libraryChip, create.libraryChipCreate], ['show', 'layer-presets']);
  assert.equal(chooseChip(map, 'layer-presets', false), map);
  assert.equal(chooseChip(map, 'media', true), map);
});

test('the library size and the side panel are remembered, and unknown ones fall back', () => {
  const now = preferencesFrom({}, 1440); assert.equal(now.librarySize, 'pictures'); assert.equal(now.sidePanel, false);
  assert.equal(preferencesFrom({ librarySize: 'list', sidePanel: true }, 1440).librarySize, 'list'); assert.equal(preferencesFrom({ sidePanel: true }, 1440).sidePanel, true);
  assert.equal(preferencesFrom({ librarySize: 'huge' }, 1440).librarySize, 'pictures');
});
