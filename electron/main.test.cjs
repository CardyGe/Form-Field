'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { FOLDER } = require('./user-data.cjs');

/** Runs main.cjs up to app.whenReady() with a stand-in for Electron, the show build's folder seeded with a show. */
async function launch(lock, body) {
  const appData = await fs.mkdtemp(path.join(os.tmpdir(), 'form-field-main-')), showBuild = path.join(appData, 'show build'), own = path.join(appData, FOLDER);
  await fs.mkdir(showBuild);
  await fs.writeFile(path.join(showBuild, 'map-autosave.formshow'), '{"a":1}');
  const calls = [], paths = { appData, userData: showBuild };
  const app = { setName() {}, on() {}, commandLine: { appendSwitch() {}, getSwitchValue: () => '' }, getPath: name => paths[name], setPath: (name, value) => { paths[name] = value; },
    requestSingleInstanceLock: () => { calls.push(`lock ${path.basename(paths.userData)}`); return lock; }, exit: () => calls.push('exit'),
    whenReady: () => { calls.push('start'); return new Promise(() => {}); } };
  const electron = { app, dialog: { showErrorBox: title => calls.push(title) }, protocol: { registerSchemesAsPrivileged() {} } };
  const load = Module._load, main = require.resolve('./main.cjs');
  Module._load = (name, ...rest) => (name === 'electron' ? electron : load(name, ...rest));
  try { delete require.cache[main]; require(main); await body({ calls, files: await fs.readdir(own) }); }
  finally { Module._load = load; delete require.cache[main]; await fs.rm(appData, { recursive: true, force: true }); }
}

test('a second copy on the same data folder says so and exits before it seeds, reads or starts anything', async () => {
  await launch(false, ({ calls, files }) => {
    assert.deepEqual(calls, [`lock ${FOLDER}`, 'Form & Field is already open', 'exit']);
    assert.deepEqual(files, []);
  });
});

test('the only copy takes the lock on its own folder, then seeds it and starts', async () => {
  await launch(true, ({ calls, files }) => {
    assert.deepEqual(calls, [`lock ${FOLDER}`, 'start']);
    assert.deepEqual(files, ['map-autosave.formshow']);
  });
});
