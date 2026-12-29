'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { DONE, startWarm } = require('./warm.cjs');

test('the looks are drawn ahead once for each build, again if that did not finish, and stop with the app', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'form-field-warm-')), page = path.join(userData, 'index.html'), started = [];
  const run = (command, args) => { const child = new EventEmitter(); child.args = args; child.kill = () => { child.killed = true; }; started.push(child); return child; };
  const start = () => startWarm({ userData, page, run, command: 'app' });
  const end = async (child, code) => { child.emit('close', code); const folder = child.args.at(-1).split('=')[1]; for (let i = 0; i < 100; i++) { if (!await fs.stat(folder).catch(() => null)) return; await new Promise(r => setTimeout(r, 10)); } assert.fail('its folder is left behind'); };
  try {
    await fs.writeFile(page, 'build 1');
    const stop = await start(); stop(); assert.equal(started[0].killed, true); await end(started[0], null);
    await assert.rejects(fs.stat(path.join(userData, DONE)));
    await start(); assert.equal(started.length, 2, 'cut short: tried again'); await end(started[1], 0);
    await start(); assert.equal(started.length, 2, 'done');
    await fs.writeFile(page, 'build 2'); await start(); assert.equal(started.length, 3, 'a new build'); await end(started[2], 0);
  } finally { await fs.rm(userData, { recursive: true, force: true }); }
});
