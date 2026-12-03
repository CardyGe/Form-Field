'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createOutputWindow, reloadBudget, sameDisplay } = require('./output-window.cjs');

function fakes() {
  const blocker = { started: [], stopped: [], running: new Set(),
    start(kind) { this.started.push(kind); this.running.add(7); return 7; },
    isStarted(id) { return this.running.has(id); },
    stop(id) { this.stopped.push(id); this.running.delete(id); } };
  const created = [];
  class BrowserWindow {
    constructor(options) { this.options = options; this.handlers = {}; this.destroyed = false;
      this.reloads = 0;
      this.webContents = { setWindowOpenHandler: fn => { this.openHandler = fn; }, on: (name, fn) => { this.handlers[name] = fn; }, reload: () => { this.reloads += 1; } };
      created.push(this); }
    isDestroyed() { return this.destroyed; }
    once(name, fn) { this.handlers[`once:${name}`] = fn; }
    on(name, fn) { this.handlers[name] = fn; }
    close() { this.closed = true; }
  }
  return { blocker, created, BrowserWindow };
}
const display = { id: 3, bounds: { x: 10, y: 20, width: 1920, height: 1080 } };

test('the artwork window is sandboxed, refuses new windows, and keeps the display awake', () => {
  const { blocker, created, BrowserWindow } = fakes();
  const { window, release } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'Form & Field Map', windowed: false });
  assert.equal(window, created[0]);
  assert.equal(window.options.webPreferences.sandbox, true);
  assert.equal(window.options.webPreferences.preload, '/p.js');
  assert.equal(window.options.x, 10);
  assert.equal(window.options.title, 'Form & Field Map');
  assert.equal(window.displayId, 3);
  assert.deepEqual(window.openHandler(), { action: 'deny' });
  assert.deepEqual(blocker.started, ['prevent-display-sleep']);
  release();
  assert.deepEqual(blocker.stopped, [7]);
  release();
  assert.deepEqual(blocker.stopped, [7]);
});

test('only the scripted checks window is given the check hooks flag', () => {
  const make = windowed => { const { blocker, BrowserWindow } = fakes(); return createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'T', windowed }).window.options.webPreferences.additionalArguments; };
  assert.deepEqual(make(false), []);
  assert.deepEqual(make(true), ['--form-field-checks']);
});

test('windowed mode uses a small ordinary size', () => {
  const { blocker, BrowserWindow } = fakes();
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', windowed: true });
  assert.equal(window.options.width, 960);
  assert.equal(window.options.height, 540);
});

test('on the studio\'s own screen the output is a movable, resizable window, never full screen', () => {
  const { blocker, BrowserWindow } = fakes();
  const own = { id: 1, bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 25, width: 1512, height: 957 } };
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display: own, preload: '/p.js', title: 'Form & Field Map', windowed: false, framed: true });
  assert.equal(window.options.frame, true);
  assert.equal(window.options.resizable, true);
  assert.equal(window.options.movable, true);
  assert.equal(window.options.fullscreenable, false);
  assert.equal(window.options.skipTaskbar, false);
  // 16:9, centred in the screen's work area.
  assert.equal(window.options.width, 960);
  assert.equal(window.options.height, 540);
  assert.equal(window.options.x, 276);
  assert.equal(window.options.y, 25 + Math.round((957 - 540) / 2));
  let fullScreen = false;
  Object.assign(window, { show() {}, setSimpleFullScreen() { fullScreen = true; }, setFullScreen() { fullScreen = true; } });
  window.handlers['once:ready-to-show']();
  assert.equal(fullScreen, false);
});

test('on a separate display the output still goes full screen', () => {
  const { blocker, BrowserWindow } = fakes();
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', windowed: false });
  let fullScreen = false;
  Object.assign(window, { show() {}, setSimpleFullScreen() { fullScreen = true; }, setFullScreen() { fullScreen = true; } });
  window.handlers['once:ready-to-show']();
  assert.equal(fullScreen, true);
  assert.equal(window.options.frame, false);
});

test('Escape on the artwork window never closes it', () => {
  const { blocker, BrowserWindow } = fakes();
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', windowed: false });
  let prevented = false;
  window.handlers['before-input-event']?.({ preventDefault() { prevented = true; } }, { type: 'keyDown', key: 'Escape' });
  assert.equal(window.closed, undefined);
  assert.equal(prevented, false, 'the key reaches the page');
});

test('Cmd or Ctrl+Escape closes the window from the main process; Escape alone and other keys do not', () => {
  const { blocker, BrowserWindow } = fakes();
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'T', windowed: false });
  const press = input => { let prevented = false; window.closed = false; window.handlers['before-input-event']({ preventDefault: () => { prevented = true; } }, { type: 'keyDown', ...input }); return { closed: !!window.closed, prevented }; };
  assert.deepEqual(press({ key: 'Escape' }), { closed: false, prevented: false });
  assert.deepEqual(press({ key: 'b', meta: true }), { closed: false, prevented: false });
  assert.deepEqual(press({ key: 'Escape', meta: true }), { closed: true, prevented: true });
  assert.deepEqual(press({ key: 'Escape', control: true }), { closed: true, prevented: true });
});

test('the reload budget allows three reloads in any 60 s, refuses the fourth, and refills after 60 s', () => {
  const allow = reloadBudget();
  assert.equal(allow(0), true);
  assert.equal(allow(10000), true);
  assert.equal(allow(20000), true);
  assert.equal(allow(30000), false, 'a fourth inside 60 s');
  assert.equal(allow(59999), false, 'still inside 60 s of the first');
  assert.equal(allow(60000), true, 'the first has left the window');
  assert.equal(allow(60001), false, 'the three since 10 s fill it again');
  assert.equal(allow(200000), true, 'long after, the budget is full');
});

test('a crashed artwork page is reloaded, not closed, up to the budget; then the window closes as before', () => {
  const { blocker, BrowserWindow } = fakes();
  let now = 0;
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'T', windowed: false, now: () => now });
  const crash = reason => window.handlers['render-process-gone']({}, { reason });
  for (let i = 0; i < 3; i += 1) { crash('crashed'); now += 1000; }
  assert.equal(window.reloads, 3);
  assert.equal(window.closed, undefined, 'the room keeps the projector window');
  crash('oom');
  assert.equal(window.reloads, 3);
  assert.equal(window.closed, true, 'a fourth crash inside 60 s closes it, as before');
});

test('a page that exits cleanly, or a window already gone, is never reloaded', () => {
  const { blocker, BrowserWindow } = fakes();
  const { window } = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'T', windowed: false });
  window.handlers['render-process-gone']({}, { reason: 'clean-exit' });
  assert.equal(window.reloads, 0);
  assert.equal(window.closed, true);
  const other = createOutputWindow({ BrowserWindow, powerSaveBlocker: blocker, display, preload: '/p.js', title: 'T', windowed: false }).window;
  other.destroyed = true;
  other.handlers['render-process-gone']({}, { reason: 'crashed' });
  assert.equal(other.reloads, 0);
  assert.equal(other.closed, undefined);
});

test('a display that comes back is the same one when its id or its bounds match', () => {
  const lost = { id: 7, bounds: { x: 1512, y: 0, width: 1920, height: 1080 } };
  assert.equal(sameDisplay(lost, { id: 7, bounds: { x: 0, y: 0, width: 800, height: 600 } }), true);
  assert.equal(sameDisplay(lost, { id: 9, bounds: { x: 1512, y: 0, width: 1920, height: 1080 } }), true);
  assert.equal(sameDisplay(lost, { id: 9, bounds: { x: 1512, y: 0, width: 1280, height: 720 } }), false);
  assert.equal(sameDisplay(null, { id: 7, bounds: lost.bounds }), false);
});

test('the operator window: a crash reloads it within the budget, says reloaded once per finished load, and past the budget says the app must be restarted', () => {
  const { EventEmitter } = require('node:events');
  const { watchStudioCrash } = require('./output-window.cjs');
  const contents = Object.assign(new EventEmitter(), { reloads: 0, reload() { this.reloads += 1; } });
  let t = 0, reloaded = 0, before = 0, quitting = false;
  const gaveUp = [];
  watchStudioCrash({ webContents: contents, isDestroyed: () => false, quitting: () => quitting, now: () => t,
    beforeReload: () => { before += 1; }, reloaded: () => { reloaded += 1; }, giveUp: () => gaveUp.push(t) });
  contents.emit('did-finish-load');
  assert.equal(reloaded, 0, 'the first load is not a reload');
  contents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(contents.reloads, 1); assert.equal(before, 1);
  // Loads that fail never finish: no listener is left waiting for each.
  contents.emit('render-process-gone', {}, { reason: 'crashed' });
  contents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(contents.reloads, 3);
  assert.ok(contents.listenerCount('did-finish-load') <= 1, `${contents.listenerCount('did-finish-load')} load listeners`);
  contents.emit('did-finish-load');
  contents.emit('did-finish-load');
  assert.equal(reloaded, 1, 'told once, for the load that finished');
  contents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(contents.reloads, 3, 'a fourth crash inside the minute is not reloaded');
  assert.deepEqual(gaveUp, [0], 'the operator is told to restart');
  contents.emit('render-process-gone', {}, { reason: 'clean-exit' });
  quitting = true; t = 120000;
  contents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(contents.reloads, 3); assert.deepEqual(gaveUp, [0], 'a clean exit or a quit is neither reloaded nor reported');
});
