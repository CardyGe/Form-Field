'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { userDataFor, seedUserData, FOLDER } = require('./user-data.cjs');

const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ff-user-data-'));

test('this build uses a folder of its own beside the show build\'s', () => {
  assert.equal(userDataFor('/a'), path.join('/a', FOLDER));
  assert.notEqual(FOLDER, 'Form & Field');
});

test('the show build\'s working files are copied once, and never written to', () => {
  const from = temporary(), to = temporary();
  fs.writeFileSync(path.join(from, 'map-autosave.formshow'), 'show');
  fs.writeFileSync(path.join(from, 'live-settings.json'), 'live');
  fs.writeFileSync(path.join(from, 'Cookies'), 'not carried');
  assert.deepEqual(seedUserData(from, to).sort(), ['live-settings.json', 'map-autosave.formshow']);
  assert.equal(fs.readFileSync(path.join(to, 'map-autosave.formshow'), 'utf8'), 'show');
  assert.equal(fs.existsSync(path.join(to, 'Cookies')), false);
  // Edited here, then seeded again: the edit stays, and the source is as it was.
  fs.writeFileSync(path.join(to, 'map-autosave.formshow'), 'edited here');
  assert.deepEqual(seedUserData(from, to), []);
  assert.equal(fs.readFileSync(path.join(to, 'map-autosave.formshow'), 'utf8'), 'edited here');
  assert.equal(fs.readFileSync(path.join(from, 'map-autosave.formshow'), 'utf8'), 'show');
});

test('a missing source folder copies nothing and throws nothing', () => {
  assert.deepEqual(seedUserData(path.join(os.tmpdir(), 'ff-no-such-folder'), temporary()), []);
});
