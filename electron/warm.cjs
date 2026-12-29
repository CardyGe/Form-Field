'use strict';

// Getting every look ready ahead of time. macOS builds a shader for good on its first draw and keeps it on disk for the app; that
// first draw holds up every window's picture. A hidden second copy of the app makes those draws, so none is left for a show.
// The app that is open meanwhile is not slowed, but it finds the finished shaders only the next time it is opened.

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const DONE = 'looks-ready.json';

/** In the hidden copy: draws the looks, says how it went by its exit code, and leaves with the app that started it. */
function runWarm({ app, BrowserWindow, folder, page, parent = process.ppid }) {
  if (!path.isAbsolute(folder)) throw new Error('--warm-looks must be an absolute path.');
  app.setPath('userData', folder);
  app.setActivationPolicy?.('prohibited');
  setInterval(() => { if (process.ppid !== parent) app.exit(1); }, 1000).unref();
  app.whenReady().then(async () => {
    const window = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, sandbox: true } });
    window.webContents.on('render-process-gone', () => app.exit(1));
    await window.loadFile(page, { hash: 'warm-looks' });
    const missed = await window.webContents.executeJavaScript('window.__warmLooks()');
    if (missed.length) console.error(`Looks not drawn ahead: ${missed.join(', ')}`);
    app.exit(0);
  }).catch(error => { console.error(error); app.exit(1); });
}

/** Once for each build of the app and version of macOS. Returns what stops it. */
async function startWarm({ userData, page, run = spawn, command = process.execPath }) {
  // The page names its own scripts by their content, so it differs with every build.
  const key = crypto.createHash('sha256').update(await fs.readFile(page)).update(os.release()).digest('hex'), done = path.join(userData, DONE);
  try { if (JSON.parse(await fs.readFile(done, 'utf8')).key === key) return () => {}; } catch { /* never done, or not readable: done again */ }
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'form-field-looks-'));
  const child = run('/usr/bin/nice', ['-n', '15', command, `--warm-looks=${folder}`], { stdio: 'ignore' });
  child.on('error', error => console.error('Looks could not be drawn ahead.', error));
  child.on('close', async code => {
    try { if (code === 0) await fs.writeFile(done, JSON.stringify({ key })); await fs.rm(folder, { recursive: true, force: true }); }
    catch (error) { console.error(error); }
  });
  return () => child.kill();
}

module.exports = { DONE, runWarm, startWarm };
