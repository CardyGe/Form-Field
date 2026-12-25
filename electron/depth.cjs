'use strict';

// How near everything in the camera's picture is, from the native helper (native/depth-helper.swift). A page sends a small
// picture and gets its depth back; both stay in memory on this Mac. One helper serves every window, started when first wanted.
const path = require('node:path');
const { existsSync } = require('node:fs');
const { spawn } = require('node:child_process');

const WIDTH = 364, HEIGHT = 210, FRAME_BYTES = WIDTH * HEIGHT * 4, DEPTH_BYTES = WIDTH * HEIGHT * 2, HEAD = 20, READY = 0xFFFFFFFF, MAGIC = 0x48545044;
/** The first start on a Mac prepares the model for its Neural Engine, which takes seconds; after that a picture takes milliseconds. */
const LOAD_MS = 60000, ANSWER_MS = 3000, TRIES = 3;

function resolveDepthTools() {
  for (const directory of [typeof process.resourcesPath === 'string' ? path.join(process.resourcesPath, 'depth') : null, path.join(__dirname, '..', 'build', 'depth')]) {
    if (!directory) continue;
    const helper = path.join(directory, 'depth-helper'), model = path.join(directory, 'depth-anything-v2-small.mlmodelc');
    if (existsSync(helper) && existsSync(model)) return { command: helper, args: [model] };
  }
  return null;
}

const acceptFrame = (id, bytes) => Number.isInteger(id) && id >= 0 && id < READY && ArrayBuffer.isView(bytes) && bytes.byteLength === FRAME_BYTES;

/** Takes the helper's bytes as they come and calls back once per whole answer. */
function answerReader(onAnswer, onBroken) {
  let held = Buffer.alloc(0);
  return chunk => {
    held = held.length ? Buffer.concat([held, chunk]) : chunk;
    while (held.length >= HEAD) {
      if (held.readUInt32LE(0) !== MAGIC || held.readUInt32LE(8) !== WIDTH || held.readUInt32LE(12) !== HEIGHT) { held = Buffer.alloc(0); onBroken(); return; }
      const id = held.readUInt32LE(4), size = id === READY ? HEAD : HEAD + DEPTH_BYTES;
      if (held.length < size) return;
      onAnswer(id, held.readUInt32LE(16) / 1000, new Uint8Array(held.subarray(HEAD, size)));
      held = held.subarray(size);
    }
  };
}

/** `isOurs(contents)`: the windows that may use the camera, and nothing else, may ask. */
function setupDepth({ ipcMain, isOurs, tools = resolveDepthTools(), log = console.error, loadMs = LOAD_MS, answerMs = ANSWER_MS }) {
  let child = null, ready = false, failures = 0, stopped = false, timer = null, asked = null;
  /** The newest picture of each window that is waiting its turn. */
  const waiting = new Map();
  const tell = (contents, channel, ...args) => { if (!contents.isDestroyed()) contents.send(channel, ...args); };
  const watch = ms => { clearTimeout(timer); timer = setTimeout(() => lost('it stopped answering'), ms); };

  function lost(why) {
    if (!child) return;
    const old = child; child = null; ready = false; clearTimeout(timer);
    old.removeAllListeners(); old.on('error', () => {}); old.stdout.removeAllListeners(); old.kill('SIGKILL');
    if (stopped) return;
    failures++;
    log(`Depth helper: ${why}${failures < TRIES ? '; starting it again' : '; depth is off until the app is opened again'}`);
    const windows = new Set([...waiting.keys(), ...(asked ? [asked.contents] : [])]);
    asked = null; waiting.clear();
    // The page offers its next picture, which starts the helper again; after the last try it goes on without depth.
    for (const contents of windows) tell(contents, 'studio:depth:lost', failures >= TRIES);
  }
  function start() {
    if (child || stopped || !tools || failures >= TRIES) return;
    const made = child = spawn(tools.command, tools.args, { stdio: ['pipe', 'pipe', 'pipe'], shell: false });
    made.on('error', error => { if (child === made) lost(error.message); });
    made.on('exit', code => { if (child === made) lost(`it stopped (${code})`); });
    made.stdin.on('error', () => {}); // The exit says it too.
    made.stderr.on('data', data => log(`Depth helper: ${String(data).trim().slice(0, 300)}`));
    made.stdout.on('data', answerReader((id, ms, depth) => {
      if (child !== made) return;
      clearTimeout(timer);
      if (id === READY) { ready = true; next(); return; }
      failures = 0;
      const { contents, id: wanted } = asked ?? {}; asked = null;
      if (contents && wanted === id) tell(contents, 'studio:depth:found', id, depth, ms);
      next();
    }, () => lost('its answer made no sense')));
    watch(loadMs);
  }
  function next() {
    if (!ready || asked || !waiting.size) return;
    const [contents, frame] = waiting.entries().next().value;
    waiting.delete(contents);
    if (contents.isDestroyed()) { next(); return; }
    asked = { contents, id: frame.id };
    const head = Buffer.alloc(16);
    head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(frame.id, 4); head.writeUInt32LE(WIDTH, 8); head.writeUInt32LE(HEIGHT, 12);
    child.stdin.write(head); child.stdin.write(frame.bytes);
    watch(answerMs);
  }
  const allowed = event => isOurs(event.sender) && event.senderFrame === event.sender.mainFrame;
  // A look with depth was chosen, or a camera page opened: be ready before the first picture.
  ipcMain.on('studio:depth:warm', event => { if (!allowed(event)) return; if (!tools || failures >= TRIES) tell(event.sender, 'studio:depth:lost', true); else start(); });
  ipcMain.on('studio:depth:frame', (event, id, bytes) => {
    if (!allowed(event) || !acceptFrame(id, bytes)) return;
    if (!tools || failures >= TRIES) { tell(event.sender, 'studio:depth:lost', true); return; }
    start();
    waiting.set(event.sender, { id, bytes: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
    next();
  });
  return { stop: () => { stopped = true; clearTimeout(timer); child?.stdin.end(); child?.kill(); child = null; } };
}

module.exports = { setupDepth, resolveDepthTools, acceptFrame, answerReader, WIDTH, HEIGHT };
