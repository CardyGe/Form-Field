'use strict';

// Mix in the main process: the saved set, the mix window, and the relay between it and the studio window. The mix window
// draws both decks itself; the studio sends it a deck when that changes, and the hands as they move.

const fs = require('node:fs/promises');
const { acceptPreview, pickDisplay } = require('./live.cjs');
const { createOutputWindow, sameDisplay } = require('./output-window.cjs');

/** A deck may hold imported pictures, as a project may; nothing else is large. */
const DECK_LIMIT = 256 * 1024 * 1024, MESSAGE_LIMIT = 48 * 1024;
const MESSAGE_TYPES = new Set(['deck', 'effects', 'play', 'phases', 'quality', 'signals', 'blackout', 'master', 'flashGuard', 'glide']);
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const within = (value, limit) => { try { return JSON.stringify(value).length < limit; } catch { return false; } };
const share = value => typeof value === 'number' && value >= 0 && value <= 1;
/** Play's controls on one deck, or on the master: a few dozen numbers under short names. */
const short = value => typeof value === 'string' && value.length <= 80;
const few = (value, good) => plain(value) && Object.keys(value).length <= 256 && Object.entries(value).every(([key, n]) => short(key) && good(n));
const acceptBoard = board => plain(board) && (board.layer === null || short(board.layer)) && few(board.to, n => Number.isFinite(n) && Math.abs(n) <= 1) && few(board.type, n => Number.isInteger(n) && n >= 0 && n < 256)
  && Array.isArray(board.down) && board.down.length <= 32 && board.down.every(short) && Number.isFinite(board.speed) && Math.abs(board.speed) <= 1 && Number.isInteger(board.cut);
/** Hands: the fader, both levels, three EQ knobs a deck, the effects' hold and how far in each effect is, all 0 to 1. */
const acceptHands = hands => plain(hands) && share(hands.fader) && share(hands.grip) && Array.isArray(hands.levels) && hands.levels.length === 2 && hands.levels.every(share) && Array.isArray(hands.eq) && hands.eq.length === 2 && hands.eq.every(eq => Array.isArray(eq) && eq.length === 3 && eq.every(share)) && plain(hands.pads) && Object.values(hands.pads).every(share)
  && (hands.board === undefined || Array.isArray(hands.board) && hands.board.length === 3 && hands.board.every(acceptBoard));

/** What the studio window may send to the mix window. The page that receives a deck draws it with the same code Create does. */
function acceptMessage(message) {
  if (!plain(message) || !MESSAGE_TYPES.has(message.type)) return false;
  if (message.type === 'deck') return (message.side === 0 || message.side === 1) && (message.project === null || plain(message.project)) && acceptHands(message.hands) && within(message, DECK_LIMIT);
  if (!within(message, MESSAGE_LIMIT)) return false;
  if (message.type === 'effects') return plain(message.project) && acceptHands(message.hands);
  if (message.type === 'play') return acceptHands(message.hands) && typeof message.style === 'string';
  if (message.type === 'phases') return Array.isArray(message.phases) && message.phases.length === 2 && message.phases.every(Number.isFinite);
  if (message.type === 'quality') return message.height === 1080 || message.height === 720;
  return message.type !== 'master' || Number.isFinite(message.level);
}
const failure = value => value === null || typeof value === 'string';
function acceptState(state) {
  return plain(state) && within(state, MESSAGE_LIMIT) && Array.isArray(state.failed) && state.failed.length === 2 && state.failed.every(failure)
    && Array.isArray(state.phases) && state.phases.length === 2 && state.phases.every(Number.isFinite) && Number.isFinite(state.dropped) && typeof state.dimmed === 'boolean';
}

/** `closeOtherOutput()` closes Camera's and Map's windows; `open(window)` loads the app page with the hash #mix-output. */
function setupMix({ BrowserWindow, ipcMain, screen, powerSaveBlocker, atomicWrite, setFile, preload, studio, open, closeOtherOutput, allowChecks = true }) {
  let output = null, lost = null;
  const alive = window => !!window && !window.isDestroyed();
  const from = (window, event) => alive(window) && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;
  const tellStudio = (channel, ...args) => { if (alive(studio())) studio().webContents.send(`studio:mix:${channel}`, ...args); };
  const handle = (name, operation) => ipcMain.handle(`studio:mix:${name}`, async (event, ...args) => {
    if (!from(studio(), event)) throw new Error('This window cannot control Mix.');
    return operation(...args);
  });
  const closeWindow = () => { if (alive(output)) output.close(); };
  // The display the window was on when that was unplugged, to reopen it there. Any deliberate open or close forgets it.
  const closeOutput = () => { lost = null; closeWindow(); };
  // As last sent to the open window: a studio page that reloads takes them back, so the room sees no jump.
  const nothing = () => ({ blackout: false, flashGuard: false, play: null });
  let held = nothing();
  const tellReloaded = () => { if (alive(output)) tellStudio('output', true, { ...held }); };

  let queue = Promise.resolve();
  const queued = work => { const next = queue.then(work, work); queue = next.catch(() => {}); return next; };
  handle('load', () => queued(async () => {
    tellReloaded();
    let text;
    try { text = await fs.readFile(setFile, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    try { return JSON.parse(text); } catch { return { damaged: true }; }
  }));
  handle('save', text => queued(async () => {
    if (typeof text !== 'string' || !plain(JSON.parse(text))) throw new Error('This mix cannot be saved.');
    await atomicWrite(setFile, text);
  }));
  handle('keepDamaged', () => queued(async () => {
    try { await fs.copyFile(setFile, `${setFile}.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}`); return true; }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }));
  handle('displays', () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display, index) => ({ id: display.id, primary: display.id === primary,
      label: `${display.label || `Display ${index + 1}`} · ${display.size.width} × ${display.size.height}${display.id === primary ? ' (this screen)' : ''}` }));
  });
  handle('openOutput', displayId => {
    const display = pickDisplay(screen.getAllDisplays(), displayId);
    if (!display) throw new Error('That display is no longer connected.');
    if (alive(output) && output.displayId === display.id) return;
    openOn(display);
  });
  handle('closeOutput', () => closeOutput());
  function openOn(display) {
    closeOtherOutput();
    closeOutput();
    // The scripted checks open an ordinary window, so they do not take over the screen. Never in a packaged app.
    const windowed = allowChecks && process.env.STUDIO_LIVE_TEST_WINDOW === '1', controls = studio();
    const framed = !windowed && alive(controls) && typeof controls.getBounds === 'function' && typeof screen.getDisplayMatching === 'function' && screen.getDisplayMatching(controls.getBounds())?.id === display.id;
    const { window, release } = createOutputWindow({ BrowserWindow, powerSaveBlocker, display, preload, title: 'Form & Field Mix', windowed, framed });
    output = window; held = nothing();
    window.on('closed', () => { release(); if (output === window) { output = null; tellStudio('output', false); } });
    open(window);
  }

  // A page that says ready is new, or reloaded itself: the studio sends it everything.
  ipcMain.on('studio:mix:ready', event => { if (from(output, event)) { held = nothing(); tellStudio('output', true); } });
  ipcMain.on('studio:mix:to-studio', (event, message) => { if (from(output, event) && message?.type === 'blackout-toggle') tellStudio('from-output', { type: 'blackout-toggle' }); });
  ipcMain.on('studio:mix:send', (event, message) => {
    if (!from(studio(), event) || !alive(output) || !acceptMessage(message)) return;
    if (message.type === 'blackout' || message.type === 'flashGuard') held[message.type] = message.on === true;
    if (message.type === 'deck' && held.play) held.play = { ...held.play, hands: message.hands };
    if (message.type === 'play') held.play = { hands: message.hands, style: message.style, follow: message.follow === true };
    output.webContents.send('studio:mix:message', message);
  });
  ipcMain.on('studio:mix:state', (event, state) => { if (from(output, event) && acceptState(state)) tellStudio('state', state); });
  ipcMain.on('studio:mix:preview', (event, bytes, fps) => { if (from(output, event) && acceptPreview(bytes)) tellStudio('preview', bytes, Number.isFinite(fps) ? fps : 0); });
  screen.on('display-removed', (_event, display) => { if (alive(output) && output.displayId === display.id) { closeWindow(); lost = { id: display.id, bounds: display.bounds }; } });
  screen.on('display-added', (_event, display) => { if (lost && !alive(output) && sameDisplay(lost, display)) openOn(display); });
  for (const change of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(change, () => tellStudio('displays'));

  return { closeOutput, isOpen: () => alive(output), studioReloaded: tellReloaded };
}

module.exports = { acceptMessage, acceptState, setupMix };
