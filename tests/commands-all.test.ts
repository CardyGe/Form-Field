import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, isEnabled, isMac, type Command, type Context, type KeyLike, type Workspace } from '../src/commands/registry';
import { createDispatcher } from '../src/commands/CommandProvider';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';
import { mapCommands, type MapKeyApi } from '../src/commands/map-commands';
import { performCommands, type PerformKeyApi } from '../src/commands/perform-commands';
import { meridianCommands, type MeridianKeyApi } from '../src/commands/meridian-commands';
import { mixCommands, type MixKeyApi } from '../src/commands/mix-commands';
import { outputCommands, type OutputKeyApi } from '../src/commands/output-commands';
import { viewCommands, workspaceCommands } from '../src/commands/view-commands';
import { accelerator, menuModel } from '../src/commands/menu';
import { handContext, keyGlyphs, searchCommands } from '../src/commands/search';

/** Every command module, registered as App, MapPanel and PerformPanel register them, with stub APIs. */
function everything() {
  const r = createRegistry(), went: string[] = [], viewed: string[] = [], library: string[] = [];
  r.register(studioCommands({} as StudioApi));
  r.register(meridianCommands({} as MeridianKeyApi));
  r.register(outputCommands({} as OutputKeyApi));
  r.register(workspaceCommands({ go: w => { went.push(w); }, addEffect: () => {}, toggleLibrary: () => { library.push('toggle'); } }));
  r.register(viewCommands({ search: () => { viewed.push('search'); }, shortcuts: () => { viewed.push('shortcuts'); }, colours: () => { viewed.push('colours'); } }));
  r.register(mapCommands({} as MapKeyApi));
  r.register(performCommands({} as PerformKeyApi));
  r.register(mixCommands({} as MixKeyApi));
  return { r, went, viewed, library };
}

const WORKSPACES: Workspace[] = ['studio', 'live', 'map', 'perform', 'mix'];

test('no two enabled commands share a key in any reachable context', () => {
  const { r } = everything();
  for (const workspace of WORKSPACES) for (const typing of [false, true]) for (const meridianSelected of [false, true]) for (const mapOnStage of [false, true]) {
    const c: Context = { workspace, typing, meridianSelected, mapOnStage, mapMenuOpen: false, focusTag: 'BODY', exportOpen: false, exporting: false };
    assert.deepEqual(r.conflicts(c), [], JSON.stringify(c));
  }
});

test('every title is one or two words, with no exclamation mark', () => {
  for (const command of everything().r.all()) {
    assert.ok(command.title.trim().split(/\s+/).length <= 2, `${command.id}: "${command.title}"`);
    assert.ok(!command.title.includes('!'), `${command.id}: "${command.title}"`);
  }
});

test('⌘1–⌘5 go to the five screens; the four show screens wait while an export runs, as their buttons do', () => {
  const { r, went } = everything();
  const mod = (n: number): KeyLike => ({ key: String(n), code: `Digit${n}`, metaKey: isMac(), ctrlKey: !isMac(), altKey: false, shiftKey: false });
  const titles = WORKSPACES.map(w => r.all().find(c => c.id === `workspace.${w}`)?.title);
  assert.deepEqual(titles, ['Create', 'Camera', 'Map', 'Perform', 'Mix']);
  for (const n of [1, 2, 3, 4, 5]) {
    const c: Context = { workspace: 'studio', typing: true };
    r.resolve(mod(n), c)?.run(c, true);
  }
  assert.deepEqual(went, WORKSPACES);
  const exporting: Context = { workspace: 'studio', typing: false, exporting: true };
  assert.equal(r.resolve(mod(1), exporting)?.id, 'workspace.studio');
  for (const n of [2, 3, 4, 5]) assert.equal(r.resolve(mod(n), exporting), null);
});

test('L shows and hides the library on every workspace, never while typing or over the export dialog', () => {
  const { r, library } = everything();
  const l: KeyLike = { key: 'l', code: 'KeyL', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };
  for (const workspace of WORKSPACES) {
    const c: Context = { workspace, typing: false, focusTag: 'BODY', meridianSelected: true, mapOnStage: true };
    const command = r.resolve(l, c);
    assert.equal(command?.id, 'view.library', workspace);
    command?.run(c, true);
  }
  assert.deepEqual(library, ['toggle', 'toggle', 'toggle', 'toggle', 'toggle']);
  assert.equal(r.resolve(l, { workspace: 'map', typing: true })?.run({ workspace: 'map', typing: true }, true, { target: { tagName: 'INPUT', type: 'text' } } as unknown as KeyboardEvent), false, 'l types in a text field');
  assert.equal(r.resolve(l, { workspace: 'studio', typing: false, exportOpen: true }), null, 'the export dialog keeps its keys');
  for (const workspace of WORKSPACES) assert.equal(r.resolve(l, { workspace, typing: false, focusMode: true })?.id, workspace === 'studio' ? undefined : 'view.library', `focus mode in Create hides the library there only: ${workspace}`);
  assert.equal(r.all().find(c => c.id === 'view.library')?.title, 'Library');
});

test('⌘K opens the search, also from a text field; ? opens the shortcut sheet', () => {
  const { r, viewed } = everything();
  const search: KeyLike = { key: 'k', code: 'KeyK', metaKey: isMac(), ctrlKey: !isMac(), altKey: false, shiftKey: false };
  const typing: Context = { workspace: 'map', typing: true };
  r.resolve(search, typing)?.run(typing, true);
  const question: KeyLike = { key: '?', code: 'Slash', metaKey: false, ctrlKey: false, altKey: false, shiftKey: true };
  assert.equal(r.resolve(question, typing)?.run(typing, true, { target: { tagName: 'INPUT', type: 'text' } } as unknown as KeyboardEvent), false, '? types in a text field');
  const page: Context = { workspace: 'perform', typing: false };
  r.resolve(question, page)?.run(page, true);
  assert.deepEqual(viewed, ['search', 'shortcuts']);
});

test('the dispatcher runs no single-key command while a command dialog is open', () => {
  const r = createRegistry(), log: string[] = [];
  r.register([
    { id: 'b', title: 'B', group: 'Output', keys: ['B'], inText: true, run: () => { log.push('b'); } },
    { id: 'space', title: 'Space', group: 'Tempo', keys: ['Space'], inText: true, run: () => { log.push('space'); } },
    { id: 'k', title: 'K', group: 'View', keys: ['Mod+K'], inText: true, run: () => { log.push('k'); } },
  ]);
  let open = true;
  const d = createDispatcher(r, () => ({ workspace: 'map', commandDialog: open }));
  const ev = (o: Partial<KeyLike> & { target?: unknown }) => {
    const e = { key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, repeat: false, target: { tagName: 'INPUT' }, prevented: false, ...o, preventDefault() { e.prevented = true; } };
    return e;
  };
  const b = ev({ code: 'KeyB', key: 'b' }), space = ev({ code: 'Space', key: ' ' });
  d.keydown(b as unknown as KeyboardEvent); d.keydown(space as unknown as KeyboardEvent);
  assert.deepEqual(log, []);
  assert.equal(b.prevented || space.prevented, false, 'b and Space type into the search field');
  d.keydown(ev({ code: 'KeyK', metaKey: isMac(), ctrlKey: !isMac() }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['k'], '⌘K still closes the search');
  open = false;
  d.keydown(ev({ code: 'KeyB', key: 'b', target: null }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['k', 'b']);
});

test('search lists only enabled commands that are not hidden, and finds Blackout from "black"', () => {
  const { r } = everything();
  const c: Context = { workspace: 'perform', typing: false, focusTag: 'BODY' };
  const listed = r.all().filter(cmd => isEnabled(cmd, c) && !cmd.hidden);
  assert.ok(!listed.some(cmd => cmd.id.startsWith('map.') || cmd.id.startsWith('file.')), 'Map and Studio commands rest on Perform');
  assert.ok(!listed.some(cmd => /^perform\.(amber\.|red\.|bank|solo|sendAll)/.test(cmd.id)), 'held strips are not searchable');
  assert.ok(listed.some(cmd => cmd.id === 'perform.tap'));
  assert.equal(searchCommands(listed, 'black')[0]?.id, 'output.blackout');
  assert.equal(searchCommands(listed, 'blk')[0]?.id, 'output.blackout', 'letters in order match too');
  assert.equal(searchCommands(listed, 'studio')[0]?.id, 'workspace.studio', 'aliases match');
  assert.equal(searchCommands(listed, 'zzzz').length, 0);
  assert.ok(searchCommands(r.all(), '').length <= 12);
  const studio: Context = { workspace: 'studio', typing: false, meridianSelected: true, focusTag: 'BODY' };
  assert.ok(!r.all().some(cmd => cmd.id.startsWith('meridian.') && !cmd.hidden), 'Meridian holds are hidden');
  assert.ok(r.all().filter(cmd => isEnabled(cmd, studio)).some(cmd => cmd.id === 'meridian.next'), 'but still enabled for their keys');
});

test('keys read as mac glyphs', () => {
  assert.equal(keyGlyphs(['Mod+K']), '⌘K');
  assert.equal(keyGlyphs(['Shift+Mod+S']), '⇧⌘S');
  assert.equal(keyGlyphs(['Shift+Alt+Ctrl+Mod+X']), '⌃⌥⇧⌘X');
  assert.equal(keyGlyphs(['Space', 'Shift+Space']), 'Space');
  assert.equal(keyGlyphs(['Escape']), 'Esc');
  assert.equal(keyGlyphs(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), '← → ↑ ↓');
  assert.equal(keyGlyphs(['Mod+Digit3']), '⌘3');
  assert.equal(keyGlyphs(['Digit1', '1']), '1');
  assert.equal(keyGlyphs(['?']), '?');
  assert.equal(keyGlyphs(['Shift']), '⇧');
  assert.equal(keyGlyphs([]), '');
});

test('accelerators: Mod is CmdOrCtrl, digits drop Digit', () => {
  assert.equal(accelerator('Mod+K'), 'CmdOrCtrl+K');
  assert.equal(accelerator('Shift+Mod+S'), 'Shift+CmdOrCtrl+S');
  assert.equal(accelerator('Space'), 'Space');
  assert.equal(accelerator('Mod+Digit1'), 'CmdOrCtrl+1');
  assert.equal(accelerator('?'), 'Shift+/');
  assert.equal(accelerator('B'), 'B');
  assert.equal(accelerator('ArrowLeft'), 'Left');
});

test('the menu is built from the list: File, Edit, View, Output, Tempo, first key only, hidden commands left out', () => {
  const { r } = everything();
  const model = menuModel(r.all());
  assert.deepEqual(model.map(g => g.label), ['File', 'Edit', 'View', 'Output', 'Tempo']);
  const file = model[0].items;
  assert.deepEqual(file.find(i => i.id === 'file.saveAs'), { id: 'file.saveAs', title: 'Save as', accelerator: 'Shift+CmdOrCtrl+S' });
  const view = model.find(g => g.label === 'View')!.items;
  assert.deepEqual(view.find(i => i.id === 'workspace.map'), { id: 'workspace.map', title: 'Map', accelerator: 'CmdOrCtrl+3' });
  assert.deepEqual(view.find(i => i.id === 'view.shortcuts'), { id: 'view.shortcuts', title: 'Shortcuts' }, '? is not a ⌘ key: no accelerator');
  assert.deepEqual(model.find(g => g.label === 'Output')!.items, [{ id: 'output.blackout', title: 'Blackout' }], 'a bare key gets no accelerator');
  assert.deepEqual(view.find(i => i.id === 'studio.play'), { id: 'studio.play', title: 'Play' });
  assert.deepEqual(model.find(g => g.label === 'Edit')!.items.find(i => i.title === 'Undo')?.accelerator, 'CmdOrCtrl+Z');
  for (const item of model.flatMap(g => g.items)) assert.ok(!item.accelerator || /CmdOrCtrl\+/.test(item.accelerator), `${item.id}: ${item.accelerator}`);
  assert.equal(view.some(i => i.id === 'view.escape'), false, 'Close (Esc) is a key only, not a menu item');
  // One Undo, one Tap: the same title in a group is one item, whichever module is enabled runs it.
  const edit = model.find(g => g.label === 'Edit')!.items;
  assert.equal(edit.filter(i => i.title === 'Undo').length, 1);
  // Select all is the Edit menu's native item: the menu never lists it twice, and search and the sheet still have it.
  assert.equal(edit.some(i => i.id === 'map.selectAll'), false, 'map.selectAll is in the menu beside the native Select All');
  assert.ok(r.all().some(c => c.id === 'map.selectAll' && !c.hidden), 'map.selectAll stays in search and the sheet');
  assert.equal(model.find(g => g.label === 'Tempo')!.items.filter(i => i.title === 'Tap').length, 1);
  const ids = model.flatMap(g => g.items.map(i => i.id));
  const hidden = new Set(r.all().filter(c => c.hidden).map(c => c.id));
  assert.ok(ids.every(id => !hidden.has(id)));
  const noKey: Command = { id: 'x.none', title: 'None', group: 'Output', run: () => {} };
  assert.deepEqual(menuModel([noKey]), [{ label: 'Output', items: [{ id: 'x.none', title: 'None' }] }]);
});

test('a command run by name ignores the focused button: Play and Tap are there from search and the menu', () => {
  const { r } = everything();
  const listed = (c: Context) => r.all().filter(cmd => !cmd.hidden && isEnabled(cmd, c)).map(cmd => cmd.id);
  for (const focusTag of ['BUTTON', 'SUMMARY', 'INPUT']) {
    assert.ok(listed(handContext({ workspace: 'studio', typing: true, focusTag, commandDialog: true })).includes('studio.play'), focusTag);
    assert.ok(listed(handContext({ workspace: 'map', typing: false, focusTag, mapOnStage: false })).includes('map.tap'), focusTag);
  }
  const c = handContext({ workspace: 'map', typing: true, focusTag: 'BUTTON', commandDialog: true });
  assert.equal(c.typing, false); assert.equal(c.commandDialog, false); assert.equal(c.focusTag, 'BODY');
  // The key itself still leaves Space to a focused button.
  assert.ok(!listed({ workspace: 'studio', typing: false, focusTag: 'BUTTON' }).includes('studio.play'));
});

test('Shift+B is Blackout too: Solo (Shift) held in Perform never stops it; Shift+B in a text field types', () => {
  let toggled = 0;
  const r = createRegistry();
  r.register(outputCommands({ blackout: () => { toggled++; return 'map'; } }));
  r.register(performCommands({ running: () => true } as PerformKeyApi));
  const shiftB = { key: 'B', code: 'KeyB', metaKey: false, ctrlKey: false, altKey: false, shiftKey: true };
  for (const workspace of WORKSPACES) {
    const c: Context = { workspace, typing: false };
    const command = r.resolve(shiftB, c);
    assert.equal(command?.id, 'output.blackout', workspace);
    command!.run(c, true, { ...shiftB, target: null } as unknown as KeyboardEvent);
  }
  assert.equal(toggled, WORKSPACES.length);
  const typed = r.resolve(shiftB, { workspace: 'map', typing: true })!.run({ workspace: 'map', typing: true }, true, { ...shiftB, target: { tagName: 'INPUT', type: 'text' } } as unknown as KeyboardEvent);
  assert.equal(typed, false);
  assert.equal(toggled, WORKSPACES.length);
});

test('built for a context, the menu greys out what does not run there; the same title is live if any of its commands is', () => {
  const { r } = everything();
  const item = (model: ReturnType<typeof menuModel>, id: string) => model.flatMap(g => g.items).find(i => i.id === id);
  const studio = menuModel(r.all(), handContext({ workspace: 'studio', typing: false }));
  assert.equal(item(studio, 'file.save')?.enabled, true);
  assert.equal(item(studio, 'output.blackout')?.enabled, true);
  const live = menuModel(r.all(), handContext({ workspace: 'live', typing: false }));
  assert.equal(item(live, 'file.save')?.enabled, false, 'Save is Create\'s');
  assert.equal(item(live, 'edit.undo')?.enabled, false, 'no undo on Camera');
  const map = menuModel(r.all(), handContext({ workspace: 'map', typing: false }));
  assert.equal(map.flatMap(g => g.items).find(i => i.title === 'Undo')?.enabled, true, 'Undo is Map\'s there');
  assert.equal(map.flatMap(g => g.items).find(i => i.title === 'Tap')?.enabled, true);
  const exporting = menuModel(r.all(), handContext({ workspace: 'studio', typing: false, exporting: true }));
  assert.equal(item(exporting, 'workspace.map')?.enabled, false);
  assert.equal(item(exporting, 'workspace.studio')?.enabled, true);
  assert.equal(item(exporting, 'file.new')?.enabled, false);
  // Without a context the model says nothing about it (main treats that as enabled).
  assert.equal(item(menuModel(r.all()), 'file.save')?.enabled, undefined);
});
