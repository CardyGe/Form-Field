import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, isMac, type Context, type KeyLike } from '../src/commands/registry';
import { mapCommands, sceneNumber, type MapKeyApi } from '../src/commands/map-commands';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';
import type { Shortcut } from '../src/map/keys';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
const mod = (code: string, o: Partial<KeyLike> = {}) => k({ code, ...(isMac() ? { metaKey: true } : { ctrlKey: true }), ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'map', typing: false, mapOnStage: true, ...o });

function setup(handled = true) {
  const acts: Shortcut[] = [];
  const api: MapKeyApi = { act: shortcut => { acts.push(shortcut); return handled; } };
  const r = createRegistry();
  r.register(studioCommands({} as StudioApi));
  r.register(mapCommands(api));
  /** The shortcut the key asks Map to act on, or null when no Map command takes it. */
  const press = (key: KeyLike, c: Context = ctx()) => {
    acts.length = 0;
    const cmd = r.resolve(key, c);
    if (!cmd?.id.startsWith('map.')) return null;
    const result = cmd.run(c, true, key as KeyboardEvent);
    return { shortcut: acts[0], handled: result !== false, id: cmd.id, repeat: !!cmd.repeat };
  };
  return { r, press };
}

const EVERY: [string, KeyLike, Shortcut][] = [
  ['V', k({ code: 'KeyV', key: 'v' }), 'select'], ['R', k({ code: 'KeyR', key: 'r' }), 'rectangle'],
  ['T', k({ code: 'KeyT', key: 't' }), 'triangle'], ['E', k({ code: 'KeyE', key: 'e' }), 'ellipse'], ['P', k({ code: 'KeyP', key: 'p' }), 'pen'],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => [`${n}`, k({ code: `Digit${n}`, key: `${n}` }), 'scene'] as [string, KeyLike, Shortcut]),
  ['Enter', k({ code: 'Enter', key: 'Enter' }), 'close'], ['Escape', k({ code: 'Escape', key: 'Escape' }), 'deselect'],
  ['Delete', k({ code: 'Delete', key: 'Delete' }), 'delete'], ['Backspace', k({ code: 'Backspace', key: 'Backspace' }), 'delete'],
  ['Tab', k({ code: 'Tab', key: 'Tab' }), 'next-corner'], ['Shift+Tab', k({ code: 'Tab', key: 'Tab', shiftKey: true }), 'previous-corner'],
  ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].flatMap(a => [
    [a, k({ code: a, key: a }), 'arrow'], [`Shift+${a}`, k({ code: a, key: a, shiftKey: true }), 'arrow']] as [string, KeyLike, Shortcut][]),
  ['Mod+Z', mod('KeyZ', { key: 'z' }), 'undo'], ['Shift+Mod+Z', mod('KeyZ', { key: 'z', shiftKey: true }), 'redo'],
  ['Mod+D', mod('KeyD', { key: 'd' }), 'duplicate'], ['Mod+A', mod('KeyA', { key: 'a' }), 'select-all'],
  ['Mod+G', mod('KeyG', { key: 'g' }), 'group'], ['Shift+Mod+G', mod('KeyG', { key: 'g', shiftKey: true }), 'ungroup'],
  ['Space', k({ code: 'Space', key: ' ' }), 'tap'],
];

test('map commands cover every Map shortcut and only in Map', () => {
  const { r, press } = setup();
  for (const [name, key, shortcut] of EVERY) {
    assert.equal(press(key)?.shortcut, shortcut, `${name} in Map`);
    for (const workspace of ['studio', 'live', 'perform'] as const) assert.equal(press(key, ctx({ workspace })), null, `${name} in ${workspace}`);
  }
  assert.equal(press(k({ code: 'KeyB', key: 'b' })), null, 'B no longer taps');
  assert.equal(press(k({ code: 'Space', key: ' ' }))?.id, 'map.tap');
  assert.deepEqual(r.conflicts(ctx()), []);
  assert.deepEqual(r.conflicts(ctx({ mapOnStage: false })), []);
});

test('map commands rest while a menu or the look browser is open, and while typing', () => {
  const { press } = setup();
  for (const [name, key] of EVERY) {
    assert.equal(press(key, ctx({ mapMenuOpen: true })), null, `${name} with the menu open`);
    assert.equal(press(key, ctx({ typing: true })), null, `${name} while typing`);
  }
});

test('Delete, Backspace, Tab, Shift+Tab and Enter act only from the stage', () => {
  const { press } = setup();
  const off = ctx({ mapOnStage: false });
  for (const [name, key] of EVERY) {
    const stageOnly = ['Enter', 'Delete', 'Backspace', 'Tab', 'Shift+Tab'].includes(name);
    assert.equal(press(key, off) === null, stageOnly, `${name} off the stage`);
  }
});

test('Space taps, but not on a focused button or summary', () => {
  const { press } = setup();
  const space = k({ code: 'Space', key: ' ' });
  assert.equal(press(space, ctx({ focusTag: 'BUTTON' })), null);
  assert.equal(press(space, ctx({ focusTag: 'SUMMARY' })), null);
  assert.equal(press(space, ctx({ focusTag: 'CANVAS' }))?.shortcut, 'tap');
});

test('act decides whether the key is taken; arrows, undo, redo, Tab and Delete repeat', () => {
  assert.equal(setup(false).press(k({ code: 'Escape', key: 'Escape' }))?.handled, false, 'false lets the key through');
  const { press } = setup();
  assert.equal(press(k({ code: 'Escape', key: 'Escape' }))?.handled, true);
  for (const [name, key] of EVERY) {
    const repeats = /Arrow|Tab|Delete|Backspace|Mod\+Z/.test(name);
    assert.equal(press(key)?.repeat, repeats, `${name} repeat`);
  }
});

test('a key aimed at the page body counts as on the stage', () => {
  const { press } = setup();
  assert.equal(press(k({ code: 'Delete', key: 'Delete' }), ctx({ mapOnStage: false, focusTag: 'BODY' }))?.shortcut, 'delete');
  assert.equal(press(k({ code: 'Delete', key: 'Delete' }), ctx({ mapOnStage: false, focusTag: 'BUTTON' })), null);
});

test('a scene key is read by its physical digit, so other layouts and Shift still pick scenes 1 to 9', () => {
  for (let n = 1; n <= 9; n++) assert.equal(sceneNumber(k({ code: `Digit${n}`, key: `${n}` })), n);
  // AZERTY: the 1 key gives & unshifted; Shift+1 on QWERTY gives !.
  assert.equal(sceneNumber(k({ code: 'Digit1', key: '&' })), 1);
  assert.equal(sceneNumber(k({ code: 'Digit1', key: '!', shiftKey: true })), 1);
  assert.equal(sceneNumber(k({ code: 'KeyA', key: '1' })), null);
});
