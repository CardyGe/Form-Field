'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateMenuModel, menuTemplate } = require('./menu.cjs');

const model = [
  { label: 'File', items: [{ id: 'file.save', title: 'Save', accelerator: 'CmdOrCtrl+S' }] },
  { label: 'Edit', items: [{ id: 'edit.undo', title: 'Undo', accelerator: 'CmdOrCtrl+Z' }, { id: 'map.selectAll', title: 'Select all', accelerator: 'CmdOrCtrl+A' }] },
  { label: 'View', items: [{ id: 'view.search', title: 'Search', accelerator: 'CmdOrCtrl+K' }] },
  { label: 'Output', items: [{ id: 'output.blackout', title: 'Blackout', accelerator: 'B' }] },
  { label: 'Tempo', items: [{ id: 'map.tap', title: 'Tap' }] },
];

test('a well-formed model passes, copied with only the known fields', () => {
  const extra = [{ label: 'File', more: 1, items: [{ id: 'file.save', title: 'Save', accelerator: 'CmdOrCtrl+S', click: 'x' }] }];
  assert.deepEqual(validateMenuModel(extra), [{ label: 'File', items: [{ id: 'file.save', title: 'Save', accelerator: 'CmdOrCtrl+S' }] }]);
  assert.deepEqual(validateMenuModel(model), model);
});

test('anything else is refused', () => {
  const bad = [
    null, 'File', {}, [null], [{ label: 'File' }], [{ label: 5, items: [] }], [{ label: '', items: [] }],
    [{ label: 'File', items: 'x' }], [{ label: 'File', items: [{ id: 'a' }] }], [{ label: 'File', items: [{ id: 3, title: 'A' }] }],
    [{ label: 'File', items: [{ id: 'a', title: 'A', accelerator: 7 }] }],
    [{ label: 'File', items: [{ id: 'a b', title: 'A' }] }],
    [{ label: 'x'.repeat(41), items: [] }],
    [{ label: 'File', items: [{ id: 'a', title: 'x'.repeat(61) }] }],
    [{ label: 'File', items: [{ id: 'a', title: 'A', accelerator: 'x'.repeat(41) }] }],
    [{ label: 'File', items: Array.from({ length: 101 }, (_, i) => ({ id: `a${i}`, title: 'A' })) }],
    Array.from({ length: 11 }, () => ({ label: 'File', items: [] })),
  ];
  for (const value of bad) assert.throws(() => validateMenuModel(value), /menu/i, JSON.stringify(value)?.slice(0, 80));
});

test('the template keeps the app, Edit-role and Window menus; generated items show their accelerator without registering it', () => {
  const sent = [];
  const template = menuTemplate(model, { appName: 'Form & Field', devTools: false, send: id => sent.push(id) });
  assert.deepEqual(template.map(m => m.label), ['Form & Field', 'File', 'Edit', 'View', 'Output', 'Tempo', 'Window']);
  const edit = template[2].submenu;
  assert.deepEqual(edit.filter(i => i.role).map(i => i.role), ['cut', 'copy', 'paste', 'selectAll'], 'our Undo and Redo replace the undo and redo roles');
  const generated = template.flatMap(m => m.submenu).filter(i => i.id);
  assert.equal(generated.length, 6);
  for (const item of generated) assert.equal(item.registerAccelerator, false, item.id);
  assert.equal(template[1].submenu[0].accelerator, 'CmdOrCtrl+S');
  assert.equal(template[1].submenu[0].label, 'Save');
  assert.ok(template[3].submenu.some(i => i.role === 'togglefullscreen'), 'View keeps full screen');
  assert.deepEqual(template[6].submenu.map(i => i.role), ['minimize', 'zoom', 'front']);
});

test('a click sends the id; a keystroke the page left unhandled never runs a command twice', () => {
  const sent = [], native = [];
  const template = menuTemplate(model, { appName: 'Form & Field', devTools: false, send: id => sent.push(id) });
  const item = id => template.flatMap(m => m.submenu).find(i => i.id === id);
  const contents = { undo: () => native.push('undo'), selectAll: () => native.push('selectAll') };
  item('output.blackout').click({}, { webContents: contents }, { triggeredByAccelerator: false });
  assert.deepEqual(sent, ['output.blackout']);
  // On macOS the menu still gets a key the page did not take: the page already chose not to run it.
  item('output.blackout').click({}, { webContents: contents }, { triggeredByAccelerator: true });
  assert.deepEqual(sent, ['output.blackout']);
  // ⌘Z or ⌘A the page left alone (a text field's) does what the Edit roles did.
  item('edit.undo').click({}, { webContents: contents }, { triggeredByAccelerator: true });
  item('map.selectAll').click({}, { webContents: contents }, { triggeredByAccelerator: true });
  assert.deepEqual(native, ['undo', 'selectAll']);
  assert.deepEqual(sent, ['output.blackout']);
});

test('before the page sends a model the menu still has the app, Edit roles, View and Window', () => {
  const template = menuTemplate([], { appName: 'Form & Field', devTools: true, send: () => {} });
  assert.deepEqual(template.map(m => m.label), ['Form & Field', 'Edit', 'View', 'Window']);
  assert.deepEqual(template[1].submenu.map(i => i.role), ['undo', 'redo', undefined, 'cut', 'copy', 'paste', 'selectAll']);
  assert.deepEqual(template[2].submenu.map(i => i.role), ['togglefullscreen', 'toggleDevTools']);
});
