'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { loadShowFile, saveShowFile, setupMap, acceptMapMessage } = require('./map.cjs');

async function inTempDir(body) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'map-show-'));
  try { await body(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

test('a missing show file loads as null', async () => {
  await inTempDir(async dir => {
    assert.equal(await loadShowFile(path.join(dir, 'show.json')), null);
  });
});

test('a valid show file loads as its parsed object', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    await fs.writeFile(file, '{"version":1,"surfaces":[]}');
    assert.deepEqual(await loadShowFile(file), { version: 1, surfaces: [] });
  });
});

// The copies kept of a damaged file, `${file}.damaged-<time>-<random>`, oldest first.
const damagedCopies = async file => (await fs.readdir(path.dirname(file))).filter(name => name.startsWith(`${path.basename(file)}.damaged-`)).sort().map(name => path.join(path.dirname(file), name));
const DAMAGED_NAME = /\.damaged-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[0-9a-f]{8}$/;

test('a file that does not parse is copied byte for byte to .damaged and loads as null', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    const bytes = Buffer.from([0x7b, 0x22, 0x61, 0xff, 0xfe, 0x00]);
    await fs.writeFile(file, bytes);
    assert.equal(await loadShowFile(file), null);
    const copies = await damagedCopies(file);
    assert.equal(copies.length, 1);
    assert.match(copies[0], DAMAGED_NAME, 'a timestamped name with no colons');
    assert.deepEqual(await fs.readFile(copies[0]), bytes);
  });
});

test('valid JSON that is not a plain object is treated as damaged', async () => {
  for (const text of ['[]', '"x"', 'null', '3']) {
    await inTempDir(async dir => {
      const file = path.join(dir, 'show.json');
      await fs.writeFile(file, text);
      assert.equal(await loadShowFile(file), null, text);
      const copies = await damagedCopies(file);
      assert.equal(copies.length, 1, text);
      assert.equal(await fs.readFile(copies[0], 'utf8'), text);
    });
  }
});

test('a second damaged file never replaces the first copy: each gets its own name', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    await fs.writeFile(file, '{"first":');
    assert.equal(await loadShowFile(file), null);
    await fs.writeFile(file, '{"second":');
    assert.equal(await loadShowFile(file), null);
    const copies = await damagedCopies(file);
    assert.equal(copies.length, 2);
    assert.deepEqual((await Promise.all(copies.map(c => fs.readFile(c, 'utf8')))).sort(), ['{"first":', '{"second":']);
  });
});

test('a save never makes a file that does not parse the .previous copy', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    await fs.writeFile(`${file}.previous`, '{"good":1}');
    await fs.writeFile(file, '{"trunc');
    await saveShowFile(file, '{"n":1}');
    assert.equal(await fs.readFile(file, 'utf8'), '{"n":1}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"good":1}', 'the last good copy stays');
    await saveShowFile(file, '{"n":2}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"n":1}', 'a readable file is kept as .previous as before');
  });
});

test('a save is durable: written to a unique temporary file, flushed to disk, then renamed', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    const realOpen = fs.open, opened = [];
    fs.open = async (name, flags, ...rest) => {
      const handle = await realOpen(name, flags, ...rest);
      if (String(name).endsWith('.tmp')) { opened.push({ name: String(name), flags }); const sync = handle.sync.bind(handle); handle.sync = async () => { opened.at(-1).synced = true; return sync(); }; }
      return handle;
    };
    try {
      await saveShowFile(file, '{"n":1}');
      await saveShowFile(file, '{"n":2}');
    } finally { fs.open = realOpen; }
    assert.equal(opened.length, 2);
    assert.notEqual(opened[0].name, opened[1].name, 'never a shared temporary name');
    assert.ok(opened.every(o => o.flags === 'wx' && o.synced), 'created exclusively and flushed before the rename');
    assert.equal(await fs.readFile(file, 'utf8'), '{"n":2}');
  });
});

test('saving twice keeps the first version as .previous', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    await saveShowFile(file, '{"n":1}');
    await saveShowFile(file, '{"n":2}');
    assert.equal(await fs.readFile(file, 'utf8'), '{"n":2}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"n":1}');
  });
});

test('a failed rename leaves the original untouched and removes the temporary file', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'show.json');
    await saveShowFile(file, '{"n":1}');
    const real = fs.rename;
    fs.rename = async (from, to) => {
      if (to === file) throw new Error('disk full');
      return real(from, to);
    };
    try {
      await assert.rejects(saveShowFile(file, '{"n":2}'), /disk full/);
    } finally { fs.rename = real; }
    assert.equal(await fs.readFile(file, 'utf8'), '{"n":1}');
    const left = (await fs.readdir(dir)).filter(name => name.endsWith('.tmp'));
    assert.deepEqual(left, []);
  });
});

function harness(overrides = {}) {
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
  const calls = { closeLive: 0 };
  const control = setupMap({
    BrowserWindow, screen, preload: '/preload.cjs', studio: () => studio, open() {}, autosavePath: '/nonexistent/map-autosave.formshow',
    closeLiveOutput: () => { calls.closeLive += 1; },
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: true }) },
    ipcMain: { handle: (name, fn) => handlers.set(name, fn), on: (name, fn) => listeners.set(name, fn) },
    powerSaveBlocker: { start: kind => { blocker.started.push(kind); return 42; }, stop: id => blocker.stopped.push(id), isStarted: () => true },
    ...overrides,
  });
  const fromStudio = { sender: studio.webContents, senderFrame: studio.webContents.mainFrame };
  const fromOutput = () => ({ sender: windows.at(-1).webContents, senderFrame: windows.at(-1).webContents.mainFrame });
  return { handlers, listeners, screen, sent, blocker, windows, control, fromStudio, fromOutput, displays, calls, studio };
}
const stranger = { sender: {}, senderFrame: {} };

test('a window that is not the studio cannot control Map', async () => {
  const h = harness();
  for (const name of ['loadAutosave', 'saveAutosave', 'openShow', 'saveShow', 'showPath', 'displays', 'openOutput', 'closeOutput']) {
    await assert.rejects(async () => h.handlers.get(`studio:map:${name}`)(stranger, 7), { message: 'This window cannot control Map.' }, name);
  }
});

test('opening a display that is gone throws', async () => {
  const h = harness();
  await assert.rejects(async () => h.handlers.get('studio:map:openOutput')(h.fromStudio, 99), { message: 'That display is no longer connected.' });
  assert.equal(h.windows.length, 0);
});

test('opening Map output closes Live output first, once, and uses the Map title', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  assert.equal(h.calls.closeLive, 1);
  assert.equal(h.windows[0].options.title, 'Form & Field Map');
  assert.deepEqual(h.blocker.started, ['prevent-display-sleep']);
  h.windows[0].close();
  assert.deepEqual(h.blocker.stopped, [42]);
});

test('unplugging the display closes the output and tells the studio', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  h.screen.emit('display-removed', {}, h.displays[1]);
  assert.equal(h.windows[0].destroyed, true);
  assert.ok(h.sent.some(([channel, open]) => channel === 'studio:map:output' && open === false));
  assert.ok(h.sent.some(([channel]) => channel === 'studio:map:displays'));
});

test('only the output window can say it is ready, and only the studio can send messages', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  h.listeners.get('studio:map:ready')(h.fromStudio);
  assert.equal(h.sent.some(([channel]) => channel === 'studio:map:output'), false);
  h.listeners.get('studio:map:ready')(h.fromOutput());
  assert.ok(h.sent.some(([channel, open]) => channel === 'studio:map:output' && open === true));
  const out = h.windows[0].webContents;
  const sentToOutput = () => h.sent.filter(([channel]) => channel === 'studio:map:message').length;
  h.listeners.get('studio:map:send')(h.fromOutput(), { type: 'blackout', on: true });
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'bogus' });
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'blackout', on: 'yes' });
  assert.equal(sentToOutput(), 0);
  const delivered = [];
  out.send = (...args) => delivered.push(args);
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'blackout', on: true });
  assert.deepEqual(delivered, [['studio:map:message', { type: 'blackout', on: true }]]);
  // Master: from the studio and a finite number only.
  delivered.length = 0;
  h.listeners.get('studio:map:send')(h.fromOutput(), { type: 'master', level: 0.2 });
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'master', level: NaN });
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'master', level: '0.2' });
  assert.deepEqual(delivered, []);
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'master', level: 0.2 });
  assert.deepEqual(delivered, [['studio:map:message', { type: 'master', level: 0.2 }]]);
});

test('B on the wall reaches the studio as a Blackout toggle; nothing else does, and only from the wall', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  const relay = h.listeners.get('studio:map:to-studio');
  const relayed = () => h.sent.filter(([channel]) => channel === 'studio:map:from-output');
  relay(h.fromStudio, { type: 'blackout-toggle' });
  relay(stranger, { type: 'blackout-toggle' });
  relay(h.fromOutput(), { type: 'close' });
  relay(h.fromOutput(), null);
  assert.equal(relayed().length, 0);
  relay(h.fromOutput(), { type: 'blackout-toggle', extra: 'x'.repeat(10) });
  assert.deepEqual(relayed(), [['studio:map:from-output', { type: 'blackout-toggle' }]]);
  assert.equal(h.windows[0].destroyed, false, 'the wall stays open');
  assert.equal(h.listeners.has('studio:map:close'), false, 'the wall can no longer close itself');
});

test('acceptMapMessage checks the envelope and size', () => {
  assert.equal(acceptMapMessage({ type: 'show', show: {} }), true);
  assert.equal(acceptMapMessage({ type: 'show', show: 'x' }), false);
  assert.equal(acceptMapMessage({ type: 'identify', shapeId: null }), true);
  assert.equal(acceptMapMessage({ type: 'crosshair', shapeId: 'a', point: { x: 1, y: 2 } }), true);
  assert.equal(acceptMapMessage({ type: 'crosshair', shapeId: 'a', point: { x: 1 } }), false);
  assert.equal(acceptMapMessage({ type: 'show', show: { big: 'x'.repeat(600000) } }), false);
  assert.equal(acceptMapMessage({ type: 'show', show: { big: 'x'.repeat(400000) } }), true); // Map's limit is 512 KB (the largest stage 3 show is about 360 KB)
  assert.equal(acceptMapMessage(null), false);
});

test('an autosave the page cannot read is kept as .damaged: the first copy stays, and with no autosave nothing happens', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    const h = harness({ autosavePath: file }), keep = () => h.handlers.get('studio:map:keepDamaged')(h.fromStudio);
    assert.equal(await keep(), false);
    assert.deepEqual(await damagedCopies(file), []);
    await fs.writeFile(file, '{"shapes":"unreadable"}');
    assert.equal(await keep(), true);
    const [first] = await damagedCopies(file);
    assert.equal(await fs.readFile(first, 'utf8'), '{"shapes":"unreadable"}');
    await fs.writeFile(file, '{"shapes":[]}');
    assert.equal(await keep(), true);
    assert.equal(await fs.readFile(first, 'utf8'), '{"shapes":"unreadable"}', 'a later empty show never replaces the first copy');
    const copies = await damagedCopies(file);
    assert.equal(copies.length, 2, 'the later one is kept too, under its own name, never skipped');
    assert.equal(await fs.readFile(copies.find(c => c !== first), 'utf8'), '{"shapes":[]}');
    assert.equal(await fs.readFile(file, 'utf8'), '{"shapes":[]}', 'the autosave itself is left alone');
    await assert.rejects(async () => h.handlers.get('studio:map:keepDamaged')(stranger), { message: 'This window cannot control Map.' });
  });
});

test('an autosave that is empty or cut short loads as damaged, with a copy kept, so the page can say so', async () => {
  for (const text of ['', '{"format":"formshow","shapes":[{"id":"a"']) {
    await inTempDir(async dir => {
      const file = path.join(dir, 'auto.formshow');
      await fs.writeFile(file, text);
      const h = harness({ autosavePath: file });
      assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: true }, JSON.stringify(text));
      const copies = await damagedCopies(file);
      assert.equal(copies.length, 1);
      assert.equal(await fs.readFile(copies[0], 'utf8'), text);
    });
  }
});

test('an autosave damaged a second time, with a .damaged copy already there, is kept again: both copies stay', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    await fs.writeFile(file, '{"one":');
    const first = harness({ autosavePath: file });
    assert.deepEqual(await first.handlers.get('studio:map:loadAutosave')(first.fromStudio), { damaged: true, kept: true });
    await fs.writeFile(file, '{"two":');
    const h = harness({ autosavePath: file });
    assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: true });
    const copies = await damagedCopies(file);
    assert.equal(copies.length, 2);
    assert.deepEqual((await Promise.all(copies.map(c => fs.readFile(c, 'utf8')))).sort(), ['{"one":', '{"two":']);
  });
});

test('an autosave that does not parse falls back to a .previous that does', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    await fs.writeFile(`${file}.previous`, '{"format":"formshow","shapes":[]}');
    await fs.writeFile(file, '{"format":"formsh');
    const h = harness({ autosavePath: file });
    // Said as a fallback, so the page can tell the operator which save it opened.
    assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: true, previous: { format: 'formshow', shapes: [] } });
    assert.equal((await damagedCopies(file)).length, 1, 'the damaged file is still kept');
    // A .previous that does not parse either: damaged, and the page is told.
    await fs.writeFile(`${file}.previous`, '[]');
    const again = harness({ autosavePath: file });
    assert.deepEqual(await again.handlers.get('studio:map:loadAutosave')(again.fromStudio), { damaged: true, kept: true });
  });
});

test('after a load that found the autosave damaged, saves never put the damaged file in .previous', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    await fs.writeFile(`${file}.previous`, '{"good":1}');
    await fs.writeFile(file, '{"good":2');
    const h = harness({ autosavePath: file });
    assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: true, previous: { good: 1 } });
    await h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"edit":1}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"good":1}', 'the last good copy is not clobbered');
    assert.equal(await fs.readFile(file, 'utf8'), '{"edit":1}');
    await h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"edit":2}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"edit":1}', 'once a good save is on disk, it becomes .previous as before');
    // Both unreadable: the empty show's first save keeps .previous as it was too.
    await fs.writeFile(`${file}.previous`, 'nope');
    await fs.writeFile(file, 'nope either');
    const again = harness({ autosavePath: file });
    assert.deepEqual(await again.handlers.get('studio:map:loadAutosave')(again.fromStudio), { damaged: true, kept: true });
    await again.handlers.get('studio:map:saveAutosave')(again.fromStudio, '{"empty":true}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), 'nope');
  });
});

test('a show file larger than any save is refused without being read: the autosave is moved aside, an opened file is left alone', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow'), opened = path.join(dir, 'big.formshow');
    for (const name of [file, opened]) { await fs.writeFile(name, '{}'); await fs.truncate(name, 1024 * 1024 * 1024 + 1); }
    const realRead = fs.readFile, read = [];
    fs.readFile = async (name, ...rest) => { read.push(String(name)); return realRead(name, ...rest); };
    try {
      const h = harness({ autosavePath: file, dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [opened] }), showSaveDialog: async () => ({ canceled: true }) } });
      assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: true });
      assert.deepEqual(await h.handlers.get('studio:map:openShow')(h.fromStudio), { damaged: true });
    } finally { fs.readFile = realRead; }
    assert.deepEqual(read.filter(name => name === file || name === opened), [], 'neither large file was read into memory');
    const [kept] = await damagedCopies(file);
    assert.equal((await fs.stat(kept)).size, 1024 * 1024 * 1024 + 1);
    assert.equal(await fs.access(file).then(() => true, () => false), false, 'moved, not copied');
    assert.equal((await fs.stat(opened)).size, 1024 * 1024 * 1024 + 1);
    assert.deepEqual(await damagedCopies(opened), []);
  });
});

test('autosave and show saves are serialised: overlapping saves never run at once', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    const h = harness({ autosavePath: file });
    const saves = ['{"a":1}', '{"a":2}', '{"a":3}'].map(text => h.handlers.get('studio:map:saveAutosave')(h.fromStudio, text));
    await Promise.all(saves);
    assert.equal(await fs.readFile(file, 'utf8'), '{"a":3}');
    assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { a: 3 });
  });
});

test('Save As writes to the chosen file; Save reuses it; cancel does nothing', async () => {
  await inTempDir(async dir => {
    const chosen = path.join(dir, 'show.formshow');
    let asked = 0;
    const h = harness({ autosavePath: path.join(dir, 'auto.formshow'), dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => { asked += 1; return asked === 1 ? { canceled: true } : { canceled: false, filePath: chosen }; } } });
    const save = h.handlers.get('studio:map:saveShow');
    assert.equal(await save(h.fromStudio, '{"a":1}', true), null);
    assert.equal(await save(h.fromStudio, '{"a":2}', true), chosen);
    assert.equal(await fs.readFile(chosen, 'utf8'), '{"a":2}');
    assert.equal(await save(h.fromStudio, '{"a":3}', false), chosen);
    assert.equal(asked, 2);
    assert.equal(await fs.readFile(chosen, 'utf8'), '{"a":3}');
  });
});

test('Open Show loads the chosen file', async () => {
  await inTempDir(async dir => {
    const chosen = path.join(dir, 'show.formshow');
    await fs.writeFile(chosen, '{"version":1}');
    const h = harness({ dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [chosen] }), showSaveDialog: async () => ({ canceled: true }) } });
    assert.equal(await h.handlers.get('studio:map:showPath')(h.fromStudio), null);
    assert.deepEqual(await h.handlers.get('studio:map:openShow')(h.fromStudio), { version: 1 });
    assert.equal(await h.handlers.get('studio:map:showPath')(h.fromStudio), chosen);
  });
});

test('Open Show tells a damaged file apart from a cancel, and a damaged file does not become the save target', async () => {
  await inTempDir(async dir => {
    const chosen = path.join(dir, 'show.formshow');
    await fs.writeFile(chosen, 'not json');
    let pick = [chosen];
    const target = path.join(dir, 'other.formshow');
    const h = harness({ autosavePath: path.join(dir, 'auto.formshow'), dialog: {
      showOpenDialog: async () => (pick ? { canceled: false, filePaths: pick } : { canceled: true, filePaths: [] }),
      showSaveDialog: async () => ({ canceled: false, filePath: target }) } });
    assert.deepEqual(await h.handlers.get('studio:map:openShow')(h.fromStudio), { damaged: true });
    pick = [path.join(dir, 'missing.formshow')];
    assert.deepEqual(await h.handlers.get('studio:map:openShow')(h.fromStudio), { damaged: true });
    pick = null;
    assert.equal(await h.handlers.get('studio:map:openShow')(h.fromStudio), null);
    // Save (not Save As) still asks for a file, because no show file was opened.
    assert.equal(await h.handlers.get('studio:map:saveShow')(h.fromStudio, '{"a":1}', false), target);
    assert.equal(await fs.readFile(chosen, 'utf8'), 'not json');
  });
});

test('loading the autosave waits for a save that is still being written', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    const h = harness({ autosavePath: file });
    await h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"n":1}');
    const real = fs.rename;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    fs.rename = async (from, to) => { await gate; return real(from, to); };
    try {
      const saving = h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"n":2}');
      const loading = h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
      await new Promise(resolve => setTimeout(resolve, 30));
      release();
      await saving;
      assert.deepEqual(await loading, { n: 2 });
    } finally { fs.rename = real; }
  });
});

test('the wall picture goes from the output window to the studio, and only from there', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  const pictures = () => h.sent.filter(([channel]) => channel === 'studio:map:preview');
  const relay = h.listeners.get('studio:map:preview');
  relay(h.fromStudio, new ArrayBuffer(100));
  relay(stranger, new ArrayBuffer(100));
  relay(h.fromOutput(), new ArrayBuffer(0));
  relay(h.fromOutput(), new ArrayBuffer(600 * 1024)); // over Live's 512 KB picture limit
  assert.equal(pictures().length, 0);
  relay(h.fromOutput(), new ArrayBuffer(100));
  assert.equal(pictures().length, 1);
});

test('output on the studio\'s own screen opens as an ordinary window; on another display it fills the screen', async () => {
  const h = harness();
  h.studio.getBounds = () => ({ x: 100, y: 100, width: 1200, height: 800 });
  h.screen.getDisplayMatching = () => h.displays[0]; // the studio is on the built-in screen
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 1);
  assert.equal(h.windows.at(-1).options.frame, true);
  assert.equal(h.windows.at(-1).options.resizable, true);
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  assert.equal(h.windows.at(-1).options.frame, false);
  assert.equal(h.windows.at(-1).options.width, 1920);
});

test('the output reports its frame rate to the studio, and only small, well-formed reports pass', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  const reports = () => h.sent.filter(([channel]) => channel === 'studio:map:state');
  const relay = h.listeners.get('studio:map:state');
  const good = { fps: 60, level: 0, failing: [], prepares: { a: 1 } };
  relay(h.fromStudio, good);
  relay(stranger, good);
  relay(h.fromOutput(), { fps: 'fast', level: 0, failing: [] });
  relay(h.fromOutput(), { fps: 60, level: 9, failing: [] });
  relay(h.fromOutput(), { fps: 60, level: 0, failing: 'x' });
  relay(h.fromOutput(), { ...good, padding: 'x'.repeat(20000) });
  assert.equal(reports().length, 0);
  relay(h.fromOutput(), good);
  assert.deepEqual(reports(), [['studio:map:state', good]]);
});

test('the output may report what is armed and what landed, and only in a well-formed shape', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  const reports = () => h.sent.filter(([channel]) => channel === 'studio:map:state');
  const relay = h.listeners.get('studio:map:state');
  const base = { fps: 60, level: 0, failing: [] };
  for (const bad of [
    { armed: 'x' }, { armed: [3] }, { armed: [''] }, { armed: Array(9).fill('a') }, { armed: [, 'a'] },
    { landed: 'x' }, { landed: [{ launchId: '', zones: [] }] }, { landed: [{ launchId: 3, zones: [] }] },
    { landed: [{ launchId: 'a', zones: [8] }] }, { landed: [{ launchId: 'a', zones: [1.5] }] }, { landed: [{ launchId: 'a', zones: 'x' }] },
    { landed: [{ launchId: 'a', zones: Array(9).fill(0) }] }, { landed: Array(33).fill({ launchId: 'a', zones: [] }) }, { landed: [, { launchId: 'a', zones: [] }] },
  ]) relay(h.fromOutput(), { ...base, ...bad });
  assert.equal(reports().length, 0);
  const good = { ...base, armed: ['a'], landed: [{ launchId: 'l:ceiling', zones: [7] }, { launchId: 'empty', zones: [] }] };
  relay(h.fromOutput(), good);
  assert.deepEqual(reports(), [['studio:map:state', good]]);
  // The most the wall can land in one step (MAX_WALL_LAUNCHES) always passes, even with the longest ids and every zone.
  const full = { ...base, landed: Array.from({ length: 32 }, () => ({ launchId: 'x'.repeat(128), zones: [0, 1, 2, 3, 4, 5, 6, 7] })) };
  relay(h.fromOutput(), full);
  assert.equal(reports().length, 2);
});

test('the output may report what each zone draws, eight sources or nulls and nothing else', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  const reports = () => h.sent.filter(([channel]) => channel === 'studio:map:state');
  const relay = h.listeners.get('studio:map:state');
  const base = { fps: 60, level: 0, failing: [] };
  for (const bad of [
    { drawing: 'x' }, { drawing: Array(7).fill(null) }, { drawing: Array(9).fill(null) }, { drawing: [3, null, null, null, null, null, null, null] },
    { drawing: ['', null, null, null, null, null, null, null] }, { drawing: ['x'.repeat(200), null, null, null, null, null, null, null] }, { drawing: [, null, null, null, null, null, null, null] },
  ]) relay(h.fromOutput(), { ...base, ...bad });
  assert.equal(reports().length, 0);
  const good = { ...base, drawing: ['a', null, '__proto__', null, null, null, null, 'video-1'] };
  relay(h.fromOutput(), good);
  assert.deepEqual(reports(), [['studio:map:state', good]]);
});

test('a packaged app never gives the wall window the check hooks, even with the test window asked for', async () => {
  const before = process.env.STUDIO_LIVE_TEST_WINDOW;
  process.env.STUDIO_LIVE_TEST_WINDOW = '1';
  try {
    const packaged = harness({ allowChecks: false });
    await packaged.handlers.get('studio:map:openOutput')(packaged.fromStudio, 7);
    assert.deepEqual(packaged.windows[0].options.webPreferences.additionalArguments, []);
    const checks = harness();
    await checks.handlers.get('studio:map:openOutput')(checks.fromStudio, 7);
    assert.deepEqual(checks.windows[0].options.webPreferences.additionalArguments, ['--form-field-checks']);
  } finally { if (before === undefined) delete process.env.STUDIO_LIVE_TEST_WINDOW; else process.env.STUDIO_LIVE_TEST_WINDOW = before; }
});

test('a projector unplugged and plugged back in gets its output back; a deliberate close or another display does not', async () => {
  const h = harness();
  await h.handlers.get('studio:map:keepWall')(h.fromStudio, true); // a show is running, or the wall is held after one
  const projector = h.displays[1], open = () => h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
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
  await h.handlers.get('studio:map:closeOutput')(h.fromStudio);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 3);
  // Closed on the wall itself (Cmd+Escape), with the display still there: nothing to reopen.
  await open();
  h.windows.at(-1).close();
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 4);
  assert.equal(h.control.isOpen(), false);
});

test('a studio page that reloaded with the wall open learns it is open when it asks for the autosave', async () => {
  await inTempDir(async dir => {
    const h = harness({ autosavePath: path.join(dir, 'auto.formshow') });
    const told = () => h.sent.filter(([channel, open]) => channel === 'studio:map:output' && open === true).length;
    await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
    assert.equal(told(), 0, 'no wall: nothing said');
    await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
    await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
    assert.equal(told(), 1);
  });
});

test('a reloaded studio page is told the Blackout and Output guard the wall has, as last relayed; the wall\'s own ready says nothing of them', async () => {
  await inTempDir(async dir => {
    const h = harness({ autosavePath: path.join(dir, 'auto.formshow') });
    const reloadTold = () => h.sent.filter(([channel, open]) => channel === 'studio:map:output' && open === true).at(-1);
    await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
    h.listeners.get('studio:map:ready')(h.fromOutput());
    assert.equal(reloadTold()[2], undefined, 'the studio holds the state when the wall itself reloads');
    h.listeners.get('studio:map:send')(h.fromStudio, { type: 'blackout', on: true });
    h.listeners.get('studio:map:send')(h.fromStudio, { type: 'flashGuard', on: true });
    await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
    assert.deepEqual(reloadTold()[2], { blackout: true, flashGuard: true });
    h.listeners.get('studio:map:send')(h.fromStudio, { type: 'blackout', on: false });
    await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
    assert.deepEqual(reloadTold()[2], { blackout: false, flashGuard: true });
    // A new wall starts with neither.
    await h.handlers.get('studio:map:closeOutput')(h.fromStudio);
    await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
    await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
    assert.deepEqual(reloadTold()[2], { blackout: false, flashGuard: false });
  });
});

test('damaged copies of the autosave: an unchanged file is not copied again, and only the newest ten are kept', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    const load = () => { const h = harness({ autosavePath: file }); return h.handlers.get('studio:map:loadAutosave')(h.fromStudio); };
    await fs.writeFile(file, '{"same":');
    assert.deepEqual(await load(), { damaged: true, kept: true });
    assert.deepEqual(await load(), { damaged: true, kept: true }, 'the copy already kept is the file\'s copy');
    assert.equal((await damagedCopies(file)).length, 1, 'a file left damaged is not copied at every launch');
    for (let i = 0; i < 12; i++) await fs.writeFile(`${file}.damaged-2020-01-01T00-00-00-0${String(i).padStart(2, '0')}Z-0000000${i % 10}`, `old ${i}`);
    await fs.writeFile(file, '{"new":');
    assert.deepEqual(await load(), { damaged: true, kept: true });
    const copies = await damagedCopies(file);
    assert.equal(copies.length, 10);
    assert.equal(await fs.readFile(copies.at(-1), 'utf8'), '{"new":', 'the newest copy is kept');
    assert.equal(await fs.readFile(copies.at(-2), 'utf8'), '{"same":');
    assert.equal(await fs.readFile(copies[0], 'utf8'), 'old 4', 'the oldest go');
  });
});

test('a missing autosave with a .previous opens the .previous, also after a file too large was moved aside', async () => {
  await inTempDir(async dir => {
    const file = path.join(dir, 'auto.formshow');
    await fs.writeFile(`${file}.previous`, '{"good":1}');
    const h = harness({ autosavePath: file });
    assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { damaged: true, kept: false, previous: { good: 1 } });
    await h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"edit":1}');
    assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"good":1}', 'the first save leaves .previous alone');
    await fs.rm(file);
    await fs.writeFile(file, '{}'); await fs.truncate(file, 1024 * 1024 * 1024 + 1);
    const big = harness({ autosavePath: file });
    assert.deepEqual(await big.handlers.get('studio:map:loadAutosave')(big.fromStudio), { damaged: true, kept: true, previous: { good: 1 } });
    const next = harness({ autosavePath: file });
    assert.deepEqual(await next.handlers.get('studio:map:loadAutosave')(next.fromStudio), { damaged: true, kept: false, previous: { good: 1 } }, 'the next launch still finds it');
    // With neither, a first launch: nothing to say.
    await fs.rm(`${file}.previous`);
    const empty = harness({ autosavePath: file });
    assert.equal(await empty.handlers.get('studio:map:loadAutosave')(empty.fromStudio), null);
  });
});

test('an autosave that cannot be read for now (a permission error) is not damage: nothing is copied or replaced, and saves are refused', async () => {
  for (const step of ['stat', 'readFile']) {
    await inTempDir(async dir => {
      const file = path.join(dir, 'auto.formshow');
      await fs.writeFile(file, '{"real":1}');
      await fs.writeFile(`${file}.previous`, '{"older":1}');
      const real = fs[step];
      fs[step] = async (name, ...rest) => { if (String(name) === file) throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }); return real(name, ...rest); };
      let h;
      try {
        const rescue = path.join(dir, 'rescue.formshow');
        h = harness({ autosavePath: file, dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showSaveDialog: async () => ({ canceled: false, filePath: rescue }) } });
        assert.deepEqual(await h.handlers.get('studio:map:loadAutosave')(h.fromStudio), { readError: true }, step);
        // The notice's way out: Save as still writes the show to a file of its own.
        assert.equal(await h.handlers.get('studio:map:saveShow')(h.fromStudio, '{"rescued":1}', true), rescue, step);
        assert.equal(await fs.readFile(rescue, 'utf8'), '{"rescued":1}', step);
      } finally { fs[step] = real; }
      await assert.rejects(async () => h.handlers.get('studio:map:saveAutosave')(h.fromStudio, '{"empty":true}'), /could not be read/, step);
      await assert.rejects(async () => h.handlers.get('studio:map:keepDamaged')(h.fromStudio), /could not be read/, step);
      assert.equal(await fs.readFile(file, 'utf8'), '{"real":1}', step);
      assert.equal(await fs.readFile(`${file}.previous`, 'utf8'), '{"older":1}', step);
      assert.deepEqual(await damagedCopies(file), [], step);
    });
  }
});

test('a wall unplugged while no show runs or holds it stays closed when the projector comes back', async () => {
  const h = harness();
  const projector = h.displays[1], keep = on => h.handlers.get('studio:map:keepWall')(h.fromStudio, on);
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  h.screen.emit('display-removed', {}, projector);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 1, 'idle: not reopened');
  await keep(true);
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  await keep(false); // the show ended and the wall is no longer held
  h.screen.emit('display-removed', {}, projector);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 2);
  await keep('yes');
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  h.screen.emit('display-removed', {}, projector);
  h.screen.emit('display-added', {}, projector);
  assert.equal(h.windows.length, 3, 'only true keeps it');
  await assert.rejects(async () => h.handlers.get('studio:map:keepWall')(stranger, true), { message: 'This window cannot control Map.' });
});

test('asking to open the wall on the display it is already open on opens no second window (installation mode after a replug)', async () => {
  const h = harness();
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  assert.equal(h.windows.length, 1);
  assert.equal(h.windows[0].destroyed, false);
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 1);
  assert.equal(h.windows.length, 2, 'another display still moves it');
  assert.equal(h.windows[0].destroyed, true);
});

test('map: an output that reloaded itself starts with neither Blackout nor guard, so a later studio reload is not told it has them', async () => {
  const h = harness({ autosavePath: '/nonexistent/auto.formshow' });
  await h.handlers.get('studio:map:openOutput')(h.fromStudio, 7);
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'blackout', on: true });
  h.listeners.get('studio:map:send')(h.fromStudio, { type: 'flashGuard', on: true });
  h.listeners.get('studio:map:ready')(h.fromOutput()); // the output crashed and reloaded in place
  await h.handlers.get('studio:map:loadAutosave')(h.fromStudio);
  assert.deepEqual(h.sent.filter(([channel, open]) => channel === 'studio:map:output' && open === true).at(-1)[2], { blackout: false, flashGuard: false });
});

test('Save As starts with the current show filename', async () => {
  await inTempDir(async dir => {
    const chosen = path.join(dir, 'My show.formshow'), defaults = [];
    const h = harness({ dialog: { showSaveDialog: async (_window, options) => {
      defaults.push(options.defaultPath); return { canceled: false, filePath: chosen };
    } } });
    const save = h.handlers.get('studio:map:saveShow');
    await save(h.fromStudio, '{"a":1}', true);
    await save(h.fromStudio, '{"a":2}', true);
    assert.deepEqual(defaults, ['Untitled.formshow', chosen]);
  });
});
