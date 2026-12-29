'use strict';

// Live mode in the main process: camera permission, the artwork window, and
// the relay between it and the studio window. Camera video never passes
// through here; only settings and a small preview picture do. (Looks with
// depth send small camera pictures to depth.cjs, which never keeps them.)

/** A permission request: only camera video, only from this app's own windows. */
function allowPermission(permission, details, isOurWindow, isStudioWindow = false) {
  if (isOurWindow !== true) return false;
  const types = details?.mediaTypes;
  if (permission === 'media' && Array.isArray(types) && types.length === 1 && types[0] === 'video') return true;
  // Sound and MIDI for the reactivity engine, which listens in the studio window only.
  if (isStudioWindow !== true) return false;
  // Asking for this Mac's own sound. displayMedia() below decides what is given.
  if (permission === 'display-capture') return true;
  if (permission === 'media') return Array.isArray(types) && types.length === 1 && types[0] === 'audio';
  // Chromium labels the first permission request midiSysex even for requestMIDIAccess({ sysex: false }).
  // Allow that request in the studio's top-level document. The app asks for basic MIDI only.
  return permission === 'midi' || (permission === 'midiSysex' && details?.isMainFrame === true);
}

/**
 * The app's own windows that may use the camera: the studio, Live's output, and Map's output (which plays Live in
 * Map's shapes). Only the studio window may also hear sound and MIDI.
 */
function isCameraWindow(contents, { studio, isLiveOutput, isMapOutput }) {
  if (!contents) return false;
  const s = studio();
  return (!!s && !s.isDestroyed?.() && contents === (s.webContents ?? s)) || !!isLiveOutput?.(contents) || !!isMapOutput?.(contents);
}

/** A permission check (made before and while the camera is used): the same rule. */
function allowPermissionCheck(permission, details, isOurWindow, isStudioWindow = false) {
  if (isOurWindow !== true) return false;
  if (permission === 'media' && details?.mediaType === 'video') return true;
  if (isStudioWindow !== true) return false;
  return (permission === 'media' && details?.mediaType === 'audio') || permission === 'display-capture' || permission === 'midi';
}

/** What the page gets when it asks to capture this Mac: its sound, for the studio window only. Never the screen. */
function displayMedia(request, isStudioWindow) {
  return isStudioWindow === true && request?.audioRequested === true && request.videoRequested !== true ? { audio: 'loopback' } : {};
}

/** Asks macOS for the microphone the first time only, for the reactivity engine. */
async function ensureMicrophoneAccess(systemPreferences) {
  const status = typeof systemPreferences.getMediaAccessStatus === 'function' ? systemPreferences.getMediaAccessStatus('microphone') : 'granted';
  if (status === 'granted') return 'granted';
  if (status !== 'not-determined' || typeof systemPreferences.askForMediaAccess !== 'function') return 'refused';
  return await systemPreferences.askForMediaAccess('microphone') ? 'granted' : 'refused';
}

/** Asks macOS for the camera the first time only. A refusal can only be changed in System Settings. */
async function ensureCameraAccess(systemPreferences) {
  const status = typeof systemPreferences.getMediaAccessStatus === 'function' ? systemPreferences.getMediaAccessStatus('camera') : 'granted';
  if (status === 'granted') return 'granted';
  if (status !== 'not-determined' || typeof systemPreferences.askForMediaAccess !== 'function') return 'refused';
  return await systemPreferences.askForMediaAccess('camera') ? 'granted' : 'refused';
}

const fs = require('node:fs/promises');
const { createOutputWindow, sameDisplay } = require('./output-window.cjs');
const path = require('node:path');

const MESSAGE_LIMIT = 64 * 1024; // LIVE_SETTINGS_LIMIT
const PREVIEW_LIMIT = 512 * 1024;
const MESSAGE_TYPES = new Set(['settings', 'blackout', 'master', 'flashGuard', 'glide', 'clear', 'retry', 'captureRoom', 'findWall', 'signals', 'installation']);
const PEOPLE_STATES = new Set(['loading', 'running', 'failed', 'behind']);
const SOURCE_STATES = new Set(['idle', 'starting', 'running', 'refused', 'none', 'lost', 'error']);
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const small = value => { try { return JSON.stringify(value).length < MESSAGE_LIMIT; } catch { return false; } };

/** The saved Live settings, or null when there are none or the file is damaged. The page repairs the fields. */
async function loadSettings(file) {
  try { const value = JSON.parse(await fs.readFile(file, 'utf8')); return plain(value) ? value : null; }
  catch { return null; }
}

/** Writes to a temporary file, then renames, so a crash cannot leave half a file. */
async function saveSettings(file, settings) {
  if (!plain(settings) || !small(settings)) throw new Error('These Live settings cannot be saved.');
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(file), { recursive: true });
  try { await fs.writeFile(temporary, JSON.stringify(settings)); await fs.rename(temporary, file); }
  catch (error) { await fs.rm(temporary, { force: true }); throw error; }
}

/** What the studio window may send to the artwork window. Values are range-checked by the page that receives them. */
function acceptMessage(message) {
  if (!plain(message) || !MESSAGE_TYPES.has(message.type) || !small(message)) return false;
  // Master is the one level here that must never arrive as anything but a number: the page clamps it to 0..1.
  return message.type !== 'master' || (typeof message.level === 'number' && Number.isFinite(message.level));
}

/** What the artwork window may tell the studio about its camera. */
function acceptState(state) {
  if (!plain(state) || !SOURCE_STATES.has(state.status) || !small(state)) return false;
  if ('people' in state && !(plain(state.people) && PEOPLE_STATES.has(state.people.state))) return false;
  if ('roomCaptured' in state && typeof state.roomCaptured !== 'boolean') return false;
  return true;
}

function acceptPreview(bytes) {
  const size = bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes) ? bytes.byteLength : 0;
  return size > 0 && size <= PREVIEW_LIMIT;
}

function pickDisplay(displays, id) {
  return displays.find(display => display.id === id) ?? null;
}

/**
 * Registers Live in the main process. `studio()` returns the studio window (or undefined);
 * `closeOtherOutput()` closes Map's artwork window before Live opens its own.
 * `open(window)` loads the app page into the artwork window with the hash #live-output.
 */
function setupLive({ BrowserWindow, ipcMain, screen, systemPreferences, powerSaveBlocker, settingsFile, preload, studio, open, closeOtherOutput, allowChecks = true }) {
  let output = null;
  const alive = window => !!window && !window.isDestroyed();
  const fromStudio = event => alive(studio()) && event.sender === studio().webContents && event.senderFrame === studio().webContents.mainFrame;
  const fromOutput = event => alive(output) && event.sender === output.webContents && event.senderFrame === output.webContents.mainFrame;
  const tellStudio = (channel, ...args) => { if (alive(studio())) studio().webContents.send(channel, ...args); };
  const handle = (name, operation) => ipcMain.handle(`studio:live:${name}`, async (event, ...args) => {
    if (!fromStudio(event)) throw new Error('This window cannot control Live.');
    return operation(...args);
  });
  const closeWindow = () => { if (alive(output)) output.close(); };
  // The display the output was on when it was unplugged, to reopen it there when it comes back. Any deliberate open or close forgets it.
  let lost = null;
  const closeOutput = () => { lost = null; closeWindow(); };
  // Blackout and the Output guard as last sent to the open output: a studio page that reloads takes them back, so neither is lost.
  let held = { blackout: false, flashGuard: false };
  const tellReloaded = () => { if (alive(output)) tellStudio('studio:live:output', true, { ...held }); };

  // Saves and loads run one after another: Map opening as the Live screen closes must read the Live screen's last save.
  let settingsQueue = Promise.resolve();
  const queued = work => { const next = settingsQueue.then(work, work); settingsQueue = next.catch(() => {}); return next; };
  handle('loadSettings', () => { tellReloaded(); return queued(() => loadSettings(settingsFile)); });
  handle('saveSettings', settings => queued(() => saveSettings(settingsFile, settings)));
  handle('cameraAccess', () => ensureCameraAccess(systemPreferences));
  handle('microphoneAccess', () => ensureMicrophoneAccess(systemPreferences));
  // Running anything as if the operator had clicked lets the page ask for the computer's sound for a few seconds.
  handle('computerSound', async () => { await studio()?.webContents.executeJavaScript('0', true); });
  handle('displays', () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display, index) => ({ id: display.id, primary: display.id === primary,
      label: `${display.label || `Display ${index + 1}`} · ${display.size.width} × ${display.size.height}${display.id === primary ? ' (this screen)' : ''}` }));
  });
  handle('openOutput', displayId => {
    const display = pickDisplay(screen.getAllDisplays(), displayId);
    if (!display) throw new Error('That display is no longer connected.');
    // Already open there (reopened after a replug as installation mode asks again): never a second window.
    if (alive(output) && output.displayId === display.id) return;
    openOn(display);
  });
  function openOn(display) {
    // Only one artwork window at a time: Live and Map never share the screen.
    if (closeOtherOutput) closeOtherOutput();
    closeOutput();
    // The scripted checks open the artwork as an ordinary window so they do not take over the screen.
    // Never in a packaged app: the check window carries the scripted checks' hooks.
    const windowed = allowChecks && process.env.STUDIO_LIVE_TEST_WINDOW === '1';
    const controls = studio();
    const framed = !windowed && alive(controls) && typeof controls.getBounds === 'function' && typeof screen.getDisplayMatching === 'function' && screen.getDisplayMatching(controls.getBounds())?.id === display.id;
    const { window, release } = createOutputWindow({ BrowserWindow, powerSaveBlocker, display, preload, title: 'Form & Field Live', windowed, framed });
    output = window;
    held = { blackout: false, flashGuard: false };
    window.on('closed', () => {
      release();
      if (output === window) { output = null; tellStudio('studio:live:output', false); }
    });
    open(window);
  }
  handle('closeOutput', () => closeOutput());

  // The artwork page says when it is ready; only then is the studio told the output is open.
  // A page that says ready is new or reloaded itself: it has neither until the studio sends them.
  ipcMain.on('studio:live:ready', event => { if (fromOutput(event)) { held = { blackout: false, flashGuard: false }; tellStudio('studio:live:output', true); } });
  // B pressed on the artwork window: the studio runs Blackout. Escape no longer closes the window.
  ipcMain.on('studio:live:to-studio', (event, message) => { if (fromOutput(event) && message?.type === 'blackout-toggle') tellStudio('studio:live:from-output', { type: 'blackout-toggle' }); });
  ipcMain.on('studio:live:send', (event, message) => {
    if (!fromStudio(event) || !alive(output) || !acceptMessage(message)) return;
    if (message.type === 'blackout' || message.type === 'flashGuard') held[message.type] = message.on === true;
    output.webContents.send('studio:live:message', message);
  });
  ipcMain.on('studio:live:state', (event, state) => { if (fromOutput(event) && acceptState(state)) tellStudio('studio:live:state', state); });
  ipcMain.on('studio:live:preview', (event, bytes, fps) => { if (fromOutput(event) && acceptPreview(bytes)) tellStudio('studio:live:preview', bytes, Number.isFinite(fps) ? fps : 0); });
  screen.on('display-removed', (_event, display) => { if (alive(output) && output.displayId === display.id) { closeWindow(); lost = { id: display.id, bounds: display.bounds }; } });
  // The projector is back: the output reopens there, and says ready, so the studio sends it its settings.
  screen.on('display-added', (_event, display) => { if (lost && !alive(output) && sameDisplay(lost, display)) openOn(display); });
  // The studio keeps its list of displays current, so a projector can be plugged in or pulled out at any time.
  for (const change of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(change, () => tellStudio('studio:live:displays'));

  return { closeOutput, isOpen: () => alive(output), isOutput: contents => alive(output) && contents === output.webContents,
    // A studio page that reloaded with the output still open is told it is open, as when the output first said ready.
    studioReloaded: tellReloaded };
}

module.exports = { displayMedia, isCameraWindow, allowPermission, allowPermissionCheck, ensureCameraAccess, ensureMicrophoneAccess, loadSettings, saveSettings, acceptMessage, acceptState, acceptPreview, pickDisplay, setupLive };
