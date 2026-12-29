'use strict';

/** Show file I/O for the Map. The page validates the fields; the main process only checks the file is a JSON object. */
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { atomicWrite } = require('./export-manager.cjs');

async function exists(file) {
  try { await fs.access(file); return true; } catch { return false; }
}

// What readShowFile says of a file that is not a show: it is not one JSON object, or it is larger than any save (never read).
const UNREADABLE = 'unreadable', TOO_LARGE = 'too large', READ_ERROR = 'read error';

/** The parsed show; null when there is no file; UNREADABLE or TOO_LARGE otherwise. Other read errors are thrown. */
async function readShowFile(file) {
  let stat;
  try { stat = await fs.stat(file); }
  catch (error) { if (error && error.code === 'ENOENT') return null; throw error; }
  // The save limit, so every show saved here can be opened again.
  if (stat.size > SHOW_TEXT_LIMIT) return TOO_LARGE;
  const bytes = await fs.readFile(file);
  try { const parsed = JSON.parse(bytes.toString('utf8')); if (plain(parsed)) return parsed; } catch { /* not a show */ }
  return UNREADABLE;
}

/**
 * Keeps a show file that cannot be read under a new `${file}.damaged-<time>-<random>` name, so no copy ever replaces another.
 * Copied, or moved when `move` (a file too large to read is never copied). False when there is no file to keep. A file the same
 * as the newest copy is not copied again (one left damaged would be copied at every launch), and only the newest ten copies stay.
 */
async function keepDamagedFile(file, move = false) {
  if (!(await exists(file))) return false;
  const dir = path.dirname(file), prefix = `${path.basename(file)}.damaged-`;
  // The time in the name sorts the copies oldest first.
  const copies = async () => (await fs.readdir(dir)).filter(name => name.startsWith(prefix)).sort().map(name => path.join(dir, name));
  const newest = (await copies()).at(-1);
  if (!move && newest && (await fs.stat(newest)).size === (await fs.stat(file)).size && (await fs.readFile(newest)).equals(await fs.readFile(file))) return true;
  const kept = `${file}.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 8)}`;
  if (move) await fs.rename(file, kept);
  else await fs.copyFile(file, kept, require('node:fs').constants.COPYFILE_EXCL);
  for (const old of (await copies()).slice(0, -DAMAGED_COPIES)) await fs.rm(old, { force: true });
  return true;
}
const DAMAGED_COPIES = 10;

/** The parsed show, or null when the file is missing, too large, or not a JSON object. One that does not parse is copied aside first. */
async function loadShowFile(file) {
  const show = await readShowFile(file);
  if (show === UNREADABLE) await keepDamagedFile(file);
  return show === UNREADABLE || show === TOO_LARGE ? null : show;
}

/**
 * Durable save (fsync, a unique temporary file, then rename). The file it replaces is kept as `${file}.previous` only when it is
 * a readable show, so a damaged file never replaces the last good copy: `rotate` says so when the caller knows, else the file is read.
 */
async function saveShowFile(file, text, rotate) {
  if (rotate === undefined) { try { rotate = plain(await readShowFile(file)); } catch { rotate = false; } }
  if (rotate && await exists(file)) await fs.copyFile(file, `${file}.previous`);
  await atomicWrite(file, text);
}

const { createOutputWindow, sameDisplay } = require('./output-window.cjs');
const { acceptPreview } = require('./live.cjs');

// A copy of acceptMapMessage in src/map/messages.ts (the main process cannot load TypeScript).
// tests/map-messages.test.ts runs one table of messages against both copies, so they stay in step.
const MESSAGE_LIMIT = 512 * 1024; // MAP_MESSAGE_LIMIT
const SOURCE_MESSAGE_LIMIT = 256 * 1024 * 1024; // up to four layers, each with images of up to 20 MB, as text
const SIGNALS_LIMIT = 16 * 1024; // SIGNALS_LIMIT
// A copy of acceptSignals in src/react/signals.ts.
const SIGNAL_NAME = /^[a-z]+(\.[a-z0-9]+){1,3}$/;
const acceptSignals = value => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length <= 600
  && Object.entries(value).every(([k, v]) => k.length <= 32 && SIGNAL_NAME.test(k) && typeof v === 'number' && Number.isFinite(v));
const SHOW_TEXT_LIMIT = 1024 * 1024 * 1024; // a show's compositions can hold many images
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const within = (value, limit) => { try { const text = JSON.stringify(value); return typeof text === 'string' && text.length < limit; } catch { return false; } };
const idOrNull = value => value === null || typeof value === 'string';
const finite = value => typeof value === 'number' && Number.isFinite(value);

// Perform's limits and checks, as in src/map/messages.ts.
const ZONE_COUNT = 8;
const MAX_SHAPES = 64;
const MAX_ID_LENGTH = 64;
const PERFORM_ARMED_LIMIT = 8;
const LAUNCH_ID_LIMIT = 128;
const BAR_MS_LIMIT = 60000;
const BLEND_MS_LIMIT = 3600000;
const LANDED_LIMIT = 32; // MAX_WALL_LAUNCHES in src/perform/wall-perform.ts: the most the wall lands in one step
const BLEND_KINDS = ['cut', 'fade', 'dip', 'dissolve'];
// Array.from first: every() skips the holes of a sparse array, and structured clone keeps them.
const listOf = (value, limit, check) => Array.isArray(value) && value.length <= limit && Array.from(value).every(item => check(item));
const sized = (value, limit) => typeof value === 'string' && value !== '' && value.length <= limit;
const performId = value => sized(value, MAX_ID_LENGTH);
const performIdOrNull = value => value === null || performId(value);
const zoneIndex = value => Number.isInteger(value) && value >= 0 && value < ZONE_COUNT;
const everyZone = (value, check) => Array.isArray(value) && value.length === ZONE_COUNT && listOf(value, ZONE_COUNT, check);
const acceptPicture = z => plain(z) && listOf(z.shapeIds, MAX_SHAPES, performId) && performIdOrNull(z.sourceId) && typeof z.launched === 'boolean';
const acceptBlend = b => plain(b) && BLEND_KINDS.includes(b.kind) && finite(b.durationMs) && b.durationMs >= 0 && b.durationMs <= BLEND_MS_LIMIT;
const acceptChange = c => plain(c) && zoneIndex(c.zone) && performIdOrNull(c.sourceId) && listOf(c.shapeIds, MAX_SHAPES, performId) && acceptBlend(c.blend) && finite(c.phaseOffsetBeats);
const acceptLaunch = l => plain(l) && sized(l.id, LAUNCH_ID_LIMIT) && finite(l.atMs) && finite(l.barMs) && l.barMs >= 1 && l.barMs <= BAR_MS_LIMIT
  && listOf(l.changes, ZONE_COUNT, acceptChange) && new Set(l.changes.map(c => c.zone)).size === l.changes.length;
const acceptValueZone = z => plain(z) && finite(z.brightness) && finite(z.hueDeg) && finite(z.speed);
const acceptValues = v => plain(v) && finite(v.master) && everyZone(v.zones, acceptValueZone);
// At most one offset per zone's source. Object.entries reads own keys only, so __proto__ is checked like any other id.
const acceptOffsets = o => o === undefined || (plain(o) && Object.keys(o).length <= ZONE_COUNT && Object.entries(o).every(([id, beats]) => performId(id) && finite(beats)));
const acceptLanded = l => plain(l) && sized(l.launchId, LAUNCH_ID_LIMIT) && listOf(l.zones, ZONE_COUNT, zoneIndex);

/** What the output may report to the studio: its frame rate, the governor level, failing sources, prepare counts, and Perform's armed sources, landings and what each zone draws. */
function acceptState(value) {
  if (!plain(value) || !within(value, 16 * 1024)) return false;
  return finite(value.fps) && Number.isInteger(value.level) && value.level >= 0 && value.level <= 3 && Array.isArray(value.failing) && (value.prepares === undefined || plain(value.prepares))
    && (value.armed === undefined || listOf(value.armed, PERFORM_ARMED_LIMIT, performId))
    && (value.landed === undefined || listOf(value.landed, LANDED_LIMIT, acceptLanded))
    && (value.drawing === undefined || everyZone(value.drawing, performIdOrNull))
    && (value.swapResults === undefined || listOf(value.swapResults, PERFORM_ARMED_LIMIT, r => plain(r) && performId(r.id) && Number.isInteger(r.revision) && r.revision >= 0 && ['started', 'failed', 'lost'].includes(r.result)));
}

function acceptMapMessage(value) {
  if (!plain(value)) return false;
  if (!within(value, value.type === 'source' ? SOURCE_MESSAGE_LIMIT : MESSAGE_LIMIT)) return false;
  switch (value.type) {
    case 'show': return plain(value.show) && (value.fadeMs === undefined || (finite(value.fadeMs) && value.fadeMs >= 0 && value.fadeMs <= 30000));
    case 'source': return typeof value.id === 'string' && value.id !== '' && Number.isInteger(value.revision) && value.revision >= 0 && plain(value.project) && (value.crossfade === undefined || value.crossfade === true);
    case 'master': return finite(value.level);
    case 'blackout':
    case 'flashGuard':
    case 'testGrid':
    case 'freeze': return typeof value.on === 'boolean';
    case 'identify': return idOrNull(value.shapeId);
    case 'crosshair': return idOrNull(value.shapeId) && (value.point === null || (plain(value.point) && finite(value.point.x) && finite(value.point.y)));
    case 'marks': return listOf(value.ids, MAX_SHAPES, id => typeof id === 'string') && Number.isInteger(value.ring) && (value.index === null || (Number.isInteger(value.index) && (value.index) >= 0));
    case 'glide': return plain(value.glide) && within(value, SIGNALS_LIMIT); // its contents are checked where it is used
    case 'solo': return Array.isArray(value.ids) && value.ids.every(id => typeof id === 'string');
    case 'signals': return within(value, SIGNALS_LIMIT) && acceptSignals(value.signals);
    case 'fade': return finite(value.ms) && value.ms >= 0 && value.ms <= 30000;
    case 'liveSettings': return (value.settings === null || plain(value.settings)) && within(value, 64 * 1024); // LIVE_SETTINGS_LIMIT
    case 'liveClear': case 'liveCaptureRoom': case 'liveRetry': case 'videoRetry': case 'performanceReset': return true;
    case 'installation': return typeof value.autopilot === 'boolean' && finite(value.everyBeats) && value.everyBeats >= 16 && value.everyBeats <= 128;
    case 'performStart': return everyZone(value.zones, acceptPicture) && acceptOffsets(value.phaseOffsets);
    case 'performEnd': return true;
    case 'performArm': return listOf(value.sourceIds, PERFORM_ARMED_LIMIT, performId);
    case 'performLaunch': return acceptLaunch(value.launch);
    case 'performCancel': return sized(value.launchId, LAUNCH_ID_LIMIT);
    case 'performValues': return acceptValues(value.values);
    default: return false;
  }
}

const FILTERS = [{ name: 'Form & Field Map show', extensions: ['formshow'] }];

/**
 * Registers Map in the main process, mirroring setupLive. `studio()` returns the studio window;
 * `open(window)` loads the app page into the output window with the hash #map-output;
 * `closeLiveOutput()` closes Live's output window. Map never holds Live's window.
 */
function setupMap({ BrowserWindow, ipcMain, screen, powerSaveBlocker, dialog, autosavePath, preload, studio, open, closeLiveOutput, videoFiles, allowChecks = true }) {
  let output = null;
  let showPath = null;
  // Whether the autosave on disk may become .previous: false once it could not be read, until a save replaces it; null until loaded.
  let autosaveReadable = null;
  // The autosave was there but could not be read at launch: nothing may replace it this session.
  let autosaveReadError = false;
  // Every write, and the autosave read, goes through one queue, so two saves never overlap
  // and a read never sees a half-finished write (the same pattern as the studio autosave).
  let saveQueue = Promise.resolve();
  const queued = work => {
    const operation = saveQueue.then(work);
    saveQueue = operation.catch(() => {});
    return operation;
  };
  const queuedSave = (file, text, rotate) => queued(() => saveShowFile(file, text, rotate));
  const alive = window => !!window && !window.isDestroyed();
  const fromStudio = event => alive(studio()) && event.sender === studio().webContents && event.senderFrame === studio().webContents.mainFrame;
  const fromOutput = event => alive(output) && event.sender === output.webContents && event.senderFrame === output.webContents.mainFrame;
  const tellStudio = (channel, ...args) => { if (alive(studio())) studio().webContents.send(channel, ...args); };
  const handle = (name, operation) => ipcMain.handle(`studio:map:${name}`, async (event, ...args) => {
    if (!fromStudio(event)) throw new Error('This window cannot control Map.');
    return operation(...args);
  });
  const closeWindow = () => { if (alive(output)) output.close(); };
  // The display the wall was on when it was unplugged, to reopen it there when it comes back. Any deliberate open or close forgets it.
  let lost = null;
  const closeOutput = () => { lost = null; closeWindow(); };
  // Blackout and the Output guard as last sent to the open wall: a studio page that reloads takes them back, so neither is lost.
  let held = { blackout: false, flashGuard: false };
  const sameScreenAsStudio = display => {
    const window = studio();
    if (!alive(window) || typeof window.getBounds !== 'function' || typeof screen.getDisplayMatching !== 'function') return false;
    return screen.getDisplayMatching(window.getBounds())?.id === display.id;
  };
  const checkText = text => { if (typeof text !== 'string' || text.length > SHOW_TEXT_LIMIT) throw new Error('This show cannot be saved.'); };

  // Stage 6: the videos a show names may play once the show is opened through the app (Open, or its own autosave).
  // The autosave is written by the page, so it only restores videos granted before; a show Greg opens grants its own.
  const grantVideos = (show, trusted) => { if (show && videoFiles) videoFiles.allowFromShow(show, { trusted }); return show; };
  // The autosave; when it cannot be read it is kept aside and the .previous one is used if that reads; with neither,
  // { damaged: true, kept } so the page says the show could not be read. A read error is taken as damage, never as no file.
  // A file there that could not be read just now (a permission error, a busy disk) is not damage: it is neither copied nor saved over.
  const loadAutosave = async () => {
    let show;
    try { show = await readShowFile(autosavePath); } catch { autosaveReadError = true; return READ_ERROR; }
    autosaveReadable = show !== UNREADABLE && show !== TOO_LARGE;
    if (autosaveReadable && show !== null) return show;
    // Damaged, too large, or missing (lost, or moved aside as too large at the last launch): the save before it, if it reads.
    const kept = show === null ? false : await keepDamagedFile(autosavePath, show === TOO_LARGE).catch(() => false);
    let previous = null;
    try { previous = await readShowFile(`${autosavePath}.previous`); } catch { /* none to fall back on */ }
    if (plain(previous)) return { damaged: true, kept, previous };
    return show === null ? null : { damaged: true, kept };
  };
  const refuseAfterReadError = () => { if (autosaveReadError) throw new Error('The saved show could not be read just now, so it is not saved over. Quit and open the app again.'); };
  handle('loadAutosave', async () => {
    // The studio's Map session follows the wall just before it asks for the autosave, once per page: a page that reloaded
    // (after a crash) with the wall still open learns here that it is open, so Blackout and the show reach it again.
    if (alive(output)) tellStudio('studio:map:output', true, { ...held });
    await videoFiles?.ready;
    const show = await queued(loadAutosave);
    if (show === READ_ERROR) return { readError: true };
    if (show && show.damaged === true && !('shapes' in show)) return show.previous ? { ...show, previous: grantVideos(show.previous, false) } : show;
    return grantVideos(show, false);
  });
  // The page could not read the autosave: it is kept before the empty show that replaces it is saved. Takes nothing from the page.
  handle('keepDamaged', () => queued(async () => { refuseAfterReadError(); autosaveReadable = false; return keepDamagedFile(autosavePath); }));
  // Whether to keep the file on disk as .previous is decided in the queue, after the saves before this one.
  handle('saveAutosave', text => {
    checkText(text);
    return queued(async () => { refuseAfterReadError(); await saveShowFile(autosavePath, text, autosaveReadable ?? undefined); autosaveReadable = true; });
  });
  // The parsed show; null when the person cancelled; { damaged: true } when the chosen file cannot be read.
  handle('openShow', async () => {
    const result = await dialog.showOpenDialog(studio(), { properties: ['openFile'], filters: FILTERS });
    if (result.canceled || !result.filePaths?.length) return null;
    const file = result.filePaths[0];
    let show = null;
    try { show = await queued(() => loadShowFile(file)); } catch { show = null; }
    if (!show) return { damaged: true };
    showPath = file;
    return grantVideos(show, true);
  });
  // Returns the file written, or null when the person cancelled the dialog.
  handle('saveShow', async (text, saveAs) => {
    checkText(text);
    let target = showPath;
    if (saveAs || !target) {
      const result = await dialog.showSaveDialog(studio(), { defaultPath: showPath || 'Untitled.formshow', filters: FILTERS });
      if (result.canceled || !result.filePath) return null;
      target = result.filePath;
    }
    // The file opened or saved here was read or written as a show; any other is read before it may become .previous.
    await queuedSave(target, text, target === showPath ? true : undefined);
    showPath = target;
    return target;
  });
  // The show file last opened or saved, so the studio can name it; null until then.
  handle('showPath', () => showPath);
  handle('displays', () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display, index) => ({ id: display.id, primary: display.id === primary,
      label: `${display.label || `Display ${index + 1}`} · ${display.size.width} × ${display.size.height}${display.id === primary ? ' (this screen)' : ''}` }));
  });
  handle('openOutput', displayId => {
    const display = screen.getAllDisplays().find(candidate => candidate.id === displayId);
    if (!display) throw new Error('That display is no longer connected.');
    // Already open there (reopened after a replug as installation mode asks again): never a second window.
    if (alive(output) && output.displayId === display.id) return;
    openOn(display);
  });
  function openOn(display) {
    if (closeLiveOutput) closeLiveOutput();
    closeOutput();
    // Never in a packaged app: the check window carries the scripted checks' hooks.
    const windowed = allowChecks && process.env.STUDIO_LIVE_TEST_WINDOW === '1';
    // On the screen the controls are on, full screen would hide them: open an ordinary window there instead.
    const framed = !windowed && sameScreenAsStudio(display);
    const { window, release } = createOutputWindow({ BrowserWindow, powerSaveBlocker, display, preload, title: 'Form & Field Map', windowed, framed });
    output = window;
    held = { blackout: false, flashGuard: false };
    window.on('closed', () => {
      release();
      if (output === window) { output = null; tellStudio('studio:map:output', false); }
    });
    open(window);
  }
  handle('closeOutput', () => closeOutput());
  // The studio says whether a show is running or holds the wall: only then does an unplugged projector get the wall back.
  let keepWall = false;
  handle('keepWall', on => { keepWall = on === true; });
  // Video… and Find…: a video file Greg picks may be played from now on.
  const VIDEO_FILTERS = [{ name: 'Video', extensions: ['mp4', 'mov', 'm4v', 'webm'] }];
  const pickVideo = async title => {
    const result = await dialog.showOpenDialog(studio(), { title, properties: ['openFile'], filters: VIDEO_FILTERS });
    if (result.canceled || !result.filePaths?.length) return null;
    const file = result.filePaths[0];
    if (!videoFiles || !videoFiles.allow(file, { record: true })) return null;
    return { path: file, name: path.basename(file) };
  };
  handle('chooseVideo', () => pickVideo('Choose a video'));
  handle('findVideo', name => pickVideo(typeof name === 'string' && name ? `Find ${name.slice(0, 120)}` : 'Find the video'));

  // The output page says when it is ready; only then is the studio told the output is open (and sends the show).
  // A page that says ready is new or reloaded itself: it has neither until the studio sends them.
  ipcMain.on('studio:map:ready', event => { if (fromOutput(event)) { held = { blackout: false, flashGuard: false }; tellStudio('studio:map:output', true); } });
  // B pressed on the wall: the studio runs Blackout. Escape no longer closes the wall.
  ipcMain.on('studio:map:to-studio', (event, message) => { if (fromOutput(event) && message?.type === 'blackout-toggle') tellStudio('studio:map:from-output', { type: 'blackout-toggle' }); });
  ipcMain.on('studio:map:state', (event, state) => { if (fromOutput(event) && acceptState(state)) tellStudio('studio:map:state', state); });
  // A small picture of the wall, so the operator screen shows what the projector really has.
  ipcMain.on('studio:map:preview', (event, bytes) => { if (fromOutput(event) && acceptPreview(bytes)) tellStudio('studio:map:preview', bytes); });
  ipcMain.on('studio:map:send', (event, message) => {
    if (!fromStudio(event) || !alive(output) || !acceptMapMessage(message)) return;
    if (message.type === 'blackout' || message.type === 'flashGuard') held[message.type] = message.on === true;
    output.webContents.send('studio:map:message', message);
  });
  screen.on('display-removed', (_event, display) => { if (alive(output) && output.displayId === display.id) { closeWindow(); lost = keepWall ? { id: display.id, bounds: display.bounds } : null; } });
  // The projector is back (a cable knocked out and in) during a show, or with the wall held after one: the wall reopens there,
  // and says ready, so the studio sends it the show. A wall open with no show is left closed.
  screen.on('display-added', (_event, display) => { if (lost && !alive(output) && sameDisplay(lost, display)) openOn(display); });
  for (const change of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(change, () => tellStudio('studio:map:displays'));

  return { closeOutput, isOpen: () => alive(output), isOutput: contents => alive(output) && contents === output.webContents };
}

module.exports = { loadShowFile, saveShowFile, keepDamagedFile, acceptMapMessage, acceptState, setupMap };
