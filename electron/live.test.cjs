'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const live = require('./live.cjs');

test('the computer’s sound: only for the studio window, only sound', () => {
  assert.equal(live.allowPermission('display-capture', {}, true, true), true);
  assert.deepEqual(live.displayMedia({ audioRequested: true, videoRequested: false }, true), { audio: 'loopback' });
  assert.deepEqual(live.displayMedia({ audioRequested: true, videoRequested: true }, true), {}, 'never the screen');
  assert.deepEqual(live.displayMedia({ audioRequested: true, videoRequested: false }, false), {}, 'not an output window');
});
test('only our windows may use the camera, and only its video', () => {
  assert.equal(live.allowPermission('media', { mediaTypes: ['video'] }, true), true);
  assert.equal(live.allowPermission('media', { mediaTypes: ['video', 'audio'] }, true), false);
  assert.equal(live.allowPermission('media', { mediaTypes: ['audio'] }, true), false);
  assert.equal(live.allowPermission('media', { mediaTypes: [] }, true), false);
  assert.equal(live.allowPermission('media', undefined, true), false);
  assert.equal(live.allowPermission('media', { mediaTypes: ['video'] }, false), false);
  for (const other of ['geolocation', 'notifications', 'display-capture', 'clipboard-read', 'midi']) assert.equal(live.allowPermission(other, { mediaTypes: ['video'] }, true), false, other);
});
test('the studio window alone may listen to sound (its audio only) and to MIDI without system-exclusive messages', () => {
  assert.equal(live.allowPermission('media', { mediaTypes: ['audio'] }, true, true), true);
  assert.equal(live.allowPermission('media', { mediaTypes: ['audio'] }, true, false), false, 'not an output window');
  assert.equal(live.allowPermission('media', { mediaTypes: ['video', 'audio'] }, true, true), false);
  assert.equal(live.allowPermission('midi', {}, true, true), true);
  assert.equal(live.allowPermission('midiSysex', {}, true, true), false);
  assert.equal(live.allowPermission('midiSysex', { isMainFrame: true }, true, true), true);
  assert.equal(live.allowPermission('midiSysex', { isMainFrame: false }, true, true), false);
  assert.equal(live.allowPermission('midiSysex', { isMainFrame: true }, true, false), false);
  assert.equal(live.allowPermission('midi', {}, true, false), false);
  assert.equal(live.allowPermission('midi', {}, false, true), false);
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'audio' }, true, true), true);
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'audio' }, true, false), false);
  assert.equal(live.allowPermissionCheck('midi', {}, true, true), true);
  assert.equal(live.allowPermissionCheck('midiSysex', {}, true, true), false);
});
test('permission checks follow the same rule', () => {
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'video' }, true), true);
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'audio' }, true), false);
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'unknown' }, true), false);
  assert.equal(live.allowPermissionCheck('media', { mediaType: 'video' }, false), false);
  assert.equal(live.allowPermissionCheck('geolocation', { mediaType: 'video' }, true), false);
});
test('camera access is asked for once, and never when already refused', async () => {
  const stub = status => { const calls = []; return { calls, getMediaAccessStatus: () => status, askForMediaAccess: async kind => { calls.push(kind); return true; } }; };
  const refused = stub('denied'); assert.equal(await live.ensureCameraAccess(refused), 'refused'); assert.deepEqual(refused.calls, []);
  const restricted = stub('restricted'); assert.equal(await live.ensureCameraAccess(restricted), 'refused');
  const granted = stub('granted'); assert.equal(await live.ensureCameraAccess(granted), 'granted'); assert.deepEqual(granted.calls, []);
  const fresh = stub('not-determined'); assert.equal(await live.ensureCameraAccess(fresh), 'granted'); assert.deepEqual(fresh.calls, ['camera']);
  const declined = { getMediaAccessStatus: () => 'not-determined', askForMediaAccess: async () => false }; assert.equal(await live.ensureCameraAccess(declined), 'refused');
});

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

test('settings survive a round trip and leave no temporary file', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'live-settings-')), file = path.join(dir, 'live-settings.json');
  try {
    assert.equal(await live.loadSettings(file), null);
    await live.saveSettings(file, { version: 1, mirror: false, paint: { fadeSeconds: 12 } });
    assert.deepEqual(await live.loadSettings(file), { version: 1, mirror: false, paint: { fadeSeconds: 12 } });
    assert.deepEqual(await fs.readdir(dir), ['live-settings.json']);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
test('a damaged settings file loads as nothing', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'live-settings-')), file = path.join(dir, 'live-settings.json');
  try {
    await fs.writeFile(file, '{oops'); assert.equal(await live.loadSettings(file), null);
    await fs.writeFile(file, '[1,2]'); assert.equal(await live.loadSettings(file), null);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
test('settings that are not a small plain object are not saved', async () => {
  for (const bad of [null, 'x', [1], { blob: 'x'.repeat(70000) }]) await assert.rejects(live.saveSettings('/nonexistent/never-written.json', bad), /settings/i);
});
test('only the three known messages pass to the artwork window', () => {
  assert.equal(live.acceptMessage({ type: 'settings', settings: { version: 1 } }), true);
  assert.equal(live.acceptMessage({ type: 'blackout', on: true }), true);
  assert.equal(live.acceptMessage({ type: 'clear' }), true);
  for (const bad of [null, 'clear', [], { type: 'eval' }, {}, { type: 'settings', settings: { blob: 'x'.repeat(70000) } }]) assert.equal(live.acceptMessage(bad), false);
});
test('Master reaches the artwork window only as a finite number', () => {
  for (const level of [0, 0.4, 1, 7, -3]) assert.equal(live.acceptMessage({ type: 'master', level }), true, `${level}`);
  for (const level of [NaN, Infinity, -Infinity, '0.4', null, undefined, true, [0.4], { v: 1 }]) assert.equal(live.acceptMessage({ type: 'master', level }), false, String(level));
  assert.equal(live.acceptMessage({ type: 'master' }), false);
  assert.equal(live.acceptMessage({ type: 'master', on: true }), false);
});
test('previews are small byte buffers', () => {
  assert.equal(live.acceptPreview(new Uint8Array(1000)), true);
  assert.equal(live.acceptPreview(new ArrayBuffer(1000)), true);
  assert.equal(live.acceptPreview(new Uint8Array(600 * 1024)), false);
  assert.equal(live.acceptPreview(new Uint8Array(0)), false);
  assert.equal(live.acceptPreview('jpeg'), false);
});
test('a display is picked by id, or not at all', () => {
  const displays = [{ id: 1 }, { id: 7 }];
  assert.equal(live.pickDisplay(displays, 7), displays[1]);
  assert.equal(live.pickDisplay(displays, 3), null);
  assert.equal(live.pickDisplay(displays, null), null);
});

const { EventEmitter } = require('node:events');

test('a retry message passes to the artwork window', () => assert.equal(live.acceptMessage({ type: 'retry' }), true));
test('camera states from the artwork window are small plain objects with a known status', () => {
  assert.equal(live.acceptState({ status: 'running', label: 'FaceTime HD', width: 1280, height: 720 }), true);
  assert.equal(live.acceptState({ status: 'lost' }), true);
  for (const bad of [null, 'lost', { status: 'hacked' }, { status: 'error', message: 'x'.repeat(70000) }]) assert.equal(live.acceptState(bad), false);
});

// A stand-in main process: enough of Electron to open the artwork window and unplug its display.
function harness(extra = {}) {
  const handlers = new Map(), listeners = new Map(), screen = new EventEmitter(), sent = [], blocker = { started: [], stopped: [] };
  const displays = [{ id: 1, label: 'Built-in', size: { width: 1512, height: 982 }, bounds: { x: 0, y: 0, width: 1512, height: 982 } }, { id: 7, label: 'Projector', size: { width: 1920, height: 1080 }, bounds: { x: 1512, y: 0, width: 1920, height: 1080 } }];
  screen.getAllDisplays = () => displays; screen.getPrimaryDisplay = () => displays[0];
  const contents = () => Object.assign(new EventEmitter(), { mainFrame: {}, send: (...args) => sent.push(args), setWindowOpenHandler() {} });
  const studio = { isDestroyed: () => false, webContents: contents() };
  const windows = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) { super(); this.options = options; this.webContents = contents(); this.destroyed = false; windows.push(this); }
    isDestroyed() { return this.destroyed; } show() {} setSimpleFullScreen() {} setFullScreen() {}
    close() { if (this.destroyed) return; this.destroyed = true; this.emit('closed'); }
  }
  const control = live.setupLive({
    BrowserWindow, screen, systemPreferences: {}, settingsFile: '/nonexistent/live-settings.json', preload: '/preload.cjs', studio: () => studio, open() {}, ...extra,
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), on: (name, fn) => listeners.set(name, fn) },
    powerSaveBlocker: { start: kind => { blocker.started.push(kind); return 42; }, stop: id => blocker.stopped.push(id), isStarted: () => true },
  });
  const fromStudio = { sender: studio.webContents, senderFrame: studio.webContents.mainFrame };
  const fromOutput = () => ({ sender: windows.at(-1).webContents, senderFrame: windows.at(-1).webContents.mainFrame });
  return { handlers, listeners, screen, sent, blocker, windows, control, fromStudio, fromOutput, displays };
}
test('the display stays awake while the artwork window is open', async () => {
  const h = harness();
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  assert.deepEqual(h.blocker.started, ['prevent-display-sleep']);
  h.windows[0].close();
  assert.deepEqual(h.blocker.stopped, [42]);
});
test('the artwork window keeps the Live title', async () => {
  const h = harness();
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  assert.equal(h.windows[0].options.title, 'Form & Field Live');
});
test('opening the Live output first closes the other output', async () => {
  let closed = 0;
  const h = harness({ closeOtherOutput: () => { closed += 1; } });
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  assert.equal(closed, 1);
});
test('unplugging the projector closes the artwork window and tells the studio', async () => {
  const h = harness();
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.screen.emit('display-removed', {}, h.displays[1]);
  assert.equal(h.windows[0].destroyed, true);
  assert.ok(h.sent.some(([channel, open]) => channel === 'studio:live:output' && open === false));
  assert.ok(h.sent.some(([channel]) => channel === 'studio:live:displays'), 'the studio was not told the displays changed');
});
test('the artwork window reports its camera state to the studio, and nobody else can', async () => {
  const h = harness();
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.listeners.get('studio:live:state')(h.fromStudio, { status: 'lost' });
  assert.equal(h.sent.some(([channel]) => channel === 'studio:live:state'), false);
  h.listeners.get('studio:live:state')(h.fromOutput(), { status: 'lost' });
  assert.deepEqual(h.sent.find(([channel]) => channel === 'studio:live:state'), ['studio:live:state', { status: 'lost' }]);
});
test('a window that is not the studio cannot open the output', async () => {
  const h = harness();
  await assert.rejects(h.handlers.get('studio:live:openOutput')({ sender: {}, senderFrame: {} }, 7), /cannot control Live/);
});

test('the wall can be found from the artwork window', () => assert.equal(live.acceptMessage({ type: 'findWall' }), true));
test('the empty room can be captured in the artwork window', () => assert.equal(live.acceptMessage({ type: 'captureRoom' }), true));
test('the artwork window may report people finding alongside its camera, and only in a known shape', () => {
  assert.equal(live.acceptState({ status: 'running', label: 'x', width: 1, height: 1, people: { state: 'behind' }, roomCaptured: true }), true);
  assert.equal(live.acceptState({ status: 'running', label: 'x', width: 1, height: 1, people: { state: 'hacked' } }), false);
  assert.equal(live.acceptState({ status: 'running', label: 'x', width: 1, height: 1, people: 'running' }), false);
  assert.equal(live.acceptState({ status: 'running', label: 'x', width: 1, height: 1, roomCaptured: 'yes' }), false);
});

test('camera windows: the studio, Live’s output and Map’s output (Live in Map); nothing else', () => {
  const studio = {}, liveOut = {}, mapOut = {}, other = {};
  const windows = { studio: () => studio, isLiveOutput: c => c === liveOut, isMapOutput: c => c === mapOut };
  assert.equal(live.isCameraWindow(studio, windows), true);
  assert.equal(live.isCameraWindow(liveOut, windows), true);
  assert.equal(live.isCameraWindow(mapOut, windows), true);
  assert.equal(live.isCameraWindow(other, windows), false);
  assert.equal(live.isCameraWindow(null, windows), false);
  // Map's output gets the camera only: never sound or MIDI, which stay with the studio window.
  assert.equal(live.allowPermission('media', { mediaTypes: ['audio'] }, live.isCameraWindow(mapOut, windows), false), false);
  assert.equal(live.allowPermission('midi', {}, live.isCameraWindow(mapOut, windows), false), false);
  assert.equal(live.allowPermission('media', { mediaTypes: ['video'] }, live.isCameraWindow(mapOut, windows), false), true);
});

test('loading Live’s settings waits for a save still being written (leaving one screen for the other)', async () => {
  const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'live-settings-'));
  const h = harness({ settingsFile: path.join(dir, 'sub', 'live-settings.json') });
  const save = h.handlers.get('studio:live:saveSettings'), load = h.handlers.get('studio:live:loadSettings');
  const saving = save(h.fromStudio, { look: 'smoke' });
  const loaded = await load(h.fromStudio);
  await saving;
  assert.deepEqual(loaded, { look: 'smoke' });
  await fs.rm(dir, { recursive: true, force: true });
});

test('a packaged app never gives the artwork window the check hooks, even with the test window asked for', async () => {
  const before = process.env.STUDIO_LIVE_TEST_WINDOW;
  process.env.STUDIO_LIVE_TEST_WINDOW = '1';
  try {
    const packaged = harness({ allowChecks: false });
    await packaged.handlers.get('studio:live:openOutput')(packaged.fromStudio, 7);
    assert.deepEqual(packaged.windows[0].options.webPreferences.additionalArguments, []);
    const checks = harness();
    await checks.handlers.get('studio:live:openOutput')(checks.fromStudio, 7);
    assert.deepEqual(checks.windows[0].options.webPreferences.additionalArguments, ['--form-field-checks']);
  } finally { if (before === undefined) delete process.env.STUDIO_LIVE_TEST_WINDOW; else process.env.STUDIO_LIVE_TEST_WINDOW = before; }
});

test('B on the artwork window reaches the studio as a Blackout toggle; nothing else does, and only from that window', async () => {
  const { EventEmitter } = require('node:events');
  const handlers = new Map(), listeners = new Map(), sent = [], screen = new EventEmitter(), windows = [];
  const display = { id: 7, label: 'Projector', size: { width: 1920, height: 1080 }, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  screen.getAllDisplays = () => [display]; screen.getPrimaryDisplay = () => display;
  const contents = () => Object.assign(new EventEmitter(), { mainFrame: {}, send: (...args) => sent.push(args), setWindowOpenHandler() {} });
  const studio = { isDestroyed: () => false, webContents: contents() };
  class BrowserWindow extends EventEmitter {
    constructor(options) { super(); this.options = options; this.webContents = contents(); this.destroyed = false; windows.push(this); }
    isDestroyed() { return this.destroyed; } show() {} setSimpleFullScreen() {} setFullScreen() {}
    close() { if (this.destroyed) return; this.destroyed = true; this.emit('closed'); }
  }
  live.setupLive({ BrowserWindow, screen, preload: '/preload.cjs', studio: () => studio, open() {}, settingsFile: '/nonexistent/live.json', systemPreferences: {},
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), on: (name, fn) => listeners.set(name, fn) },
    powerSaveBlocker: { start: () => 1, stop() {}, isStarted: () => true } });
  await handlers.get('studio:live:openOutput')({ sender: studio.webContents, senderFrame: studio.webContents.mainFrame }, 7);
  const output = { sender: windows[0].webContents, senderFrame: windows[0].webContents.mainFrame };
  const relay = listeners.get('studio:live:to-studio');
  const relayed = () => sent.filter(([channel]) => channel === 'studio:live:from-output');
  relay({ sender: studio.webContents, senderFrame: studio.webContents.mainFrame }, { type: 'blackout-toggle' });
  relay({ sender: {}, senderFrame: {} }, { type: 'blackout-toggle' });
  relay(output, { type: 'close' });
  assert.equal(relayed().length, 0);
  relay(output, { type: 'blackout-toggle' });
  assert.deepEqual(relayed(), [['studio:live:from-output', { type: 'blackout-toggle' }]]);
  assert.equal(windows[0].destroyed, false, 'the artwork window stays open');
  assert.equal(listeners.has('studio:live:close'), false, 'the artwork window can no longer close itself');
});

test('a projector unplugged and plugged back in gets its output back; a deliberate close or another display does not', async () => {
  const h = harness();
  const projector = h.displays[1], open = () => h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  await open();
  assert.equal(h.control.isOpen(), true);
  h.screen.emit('display-removed', {}, projector);
  assert.equal(h.control.isOpen(), false);
  h.screen.emit('display-added', {}, { id: 3, bounds: { x: 0, y: 1000, width: 1280, height: 720 } });
  assert.equal(h.windows.length, 1, 'another display is not the projector');
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 2, 'reopened');
  assert.equal(h.windows[1].displayId, 7);
  assert.equal(h.control.isOpen(), true);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 2, 'only once');
  // Should macOS give it a new id, the same bounds still find it.
  h.screen.emit('display-removed', {}, projector);
  h.screen.emit('display-added', {}, { ...projector, id: 70 });
  assert.equal(h.windows.length, 3);
  assert.equal(h.windows[2].displayId, 70);
  // Closed by the operator while unplugged: it stays closed.
  h.screen.emit('display-removed', {}, { ...projector, id: 70 });
  await h.handlers.get('studio:live:closeOutput')(h.fromStudio);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 3);
  // Closed on the wall itself (Cmd+Escape), with the display still there: nothing to reopen.
  await open();
  h.windows.at(-1).close();
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 4);
  assert.equal(h.control.isOpen(), false);
});

test('a studio page that reloaded with the artwork window open is told it is open', async () => {
  const h = harness();
  const told = () => h.sent.filter(([channel, open]) => channel === 'studio:live:output' && open === true).length;
  h.control.studioReloaded();
  assert.equal(told(), 0);
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.control.studioReloaded();
  assert.equal(told(), 1);
});

test('a reloaded studio page that loads Live\'s settings is told the output is open, with the Blackout and Output guard it has', async () => {
  const h = harness();
  const told = () => h.sent.filter(([channel, open]) => channel === 'studio:live:output' && open === true);
  await h.handlers.get('studio:live:loadSettings')(h.fromStudio);
  assert.equal(told().length, 0, 'no output: nothing said');
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.listeners.get('studio:live:ready')(h.fromOutput());
  assert.equal(told().at(-1)[2], undefined, 'the studio holds the state when the output itself reloads');
  h.listeners.get('studio:live:send')(h.fromStudio, { type: 'blackout', on: true });
  h.listeners.get('studio:live:send')(h.fromStudio, { type: 'flashGuard', on: true });
  await h.handlers.get('studio:live:loadSettings')(h.fromStudio);
  assert.deepEqual(told().at(-1)[2], { blackout: true, flashGuard: true });
  h.control.studioReloaded();
  assert.deepEqual(told().at(-1)[2], { blackout: true, flashGuard: true });
  await h.handlers.get('studio:live:closeOutput')(h.fromStudio);
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  await h.handlers.get('studio:live:loadSettings')(h.fromStudio);
  assert.deepEqual(told().at(-1)[2], { blackout: false, flashGuard: false });
});

test('asking to open the output on the display it is already open on opens no second window (installation mode after a replug)', async () => {
  const h = harness();
  const projector = h.displays[1];
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.screen.emit('display-removed', {}, projector);
  h.screen.emit('display-added', {}, projector); // reopened here; installation mode then asks for the same display
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  assert.equal(h.windows.length, 2);
  assert.equal(h.windows[1].destroyed, false);
});

test('live: an output that reloaded itself starts with neither Blackout nor guard, so a later studio reload is not told it has them', async () => {
  const h = harness();
  await h.handlers.get('studio:live:openOutput')(h.fromStudio, 7);
  h.listeners.get('studio:live:send')(h.fromStudio, { type: 'blackout', on: true });
  h.listeners.get('studio:live:send')(h.fromStudio, { type: 'flashGuard', on: true });
  h.listeners.get('studio:live:ready')(h.fromOutput()); // the output crashed and reloaded in place
  await h.handlers.get('studio:live:loadSettings')(h.fromStudio);
  assert.deepEqual(h.sent.filter(([channel, open]) => channel === 'studio:live:output' && open === true).at(-1)[2], { blackout: false, flashGuard: false });
});

test('Live output on the controls display stays in a framed window', async () => {
  const studio = { isDestroyed: () => false, getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }), webContents: { mainFrame: {} } };
  const framed = harness({ studio: () => studio });
  framed.screen.getDisplayMatching = () => framed.displays[0];
  await framed.handlers.get('studio:live:openOutput')({ sender: studio.webContents, senderFrame: studio.webContents.mainFrame }, 1);
  assert.equal(framed.windows[0].options.frame, true);
  assert.equal(framed.windows[0].options.fullscreenable, false);
});
