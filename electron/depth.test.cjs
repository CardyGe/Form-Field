'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { setupDepth, acceptFrame, answerReader, WIDTH, HEIGHT } = require('./depth.cjs');

const FRAME = WIDTH * HEIGHT * 4, DEPTH = WIDTH * HEIGHT * 2;
const answer = (id, fill = 0) => { const b = Buffer.alloc(20 + (id === 0xFFFFFFFF ? 0 : DEPTH), fill); [0x48545044, id, WIDTH, HEIGHT, 5000].forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
/** A stand-in for the native helper: answers each picture with its own first byte. `after`: dies instead of answering that many pictures in. */
const helper = (after = Infinity) => ({ command: process.execPath, args: ['-e', `
  const F=${FRAME}, D=${DEPTH}; let held=Buffer.alloc(0), n=0;
  const say=(id,fill)=>{const b=Buffer.alloc(20+(id===0xFFFFFFFF?0:D),fill);[0x48545044,id,${WIDTH},${HEIGHT},5000].forEach((v,i)=>b.writeUInt32LE(v,i*4));process.stdout.write(b);};
  say(0xFFFFFFFF,0);
  process.stdin.on('data',c=>{held=Buffer.concat([held,c]);while(held.length>=16+F){if(n++>=${after})process.exit(3);say(held.readUInt32LE(4),held[16]);held=held.subarray(16+F);}});
  process.stdin.on('end',()=>process.exit(0));`] });
function setup(options) {
  const ipcMain = new EventEmitter(), logs = [];
  const window = () => { const c = new EventEmitter(); c.mainFrame = {}; c.isDestroyed = () => false; c.send = (channel, ...args) => c.emit(channel, ...args); return c; };
  const ours = window(), depth = setupDepth({ ipcMain, isOurs: c => c !== undefined && !c.foreign, log: t => logs.push(t), ...options });
  const ask = (contents, id, fill, frame = contents.mainFrame) => ipcMain.emit('studio:depth:frame', { sender: contents, senderFrame: frame }, id, new Uint8Array(FRAME).fill(fill));
  return { ours, window, ask, depth, logs };
}

test('a picture must be exactly the size the model takes', () => {
  assert.equal(acceptFrame(1, new Uint8Array(FRAME)), true);
  for (const bad of [new Uint8Array(FRAME - 1), new Uint8Array(0), 'x'.repeat(FRAME), null, undefined, { byteLength: FRAME }]) assert.equal(acceptFrame(1, bad), false);
  for (const id of [-1, 1.5, NaN, 0xFFFFFFFF, '1']) assert.equal(acceptFrame(id, new Uint8Array(FRAME)), false);
});
test('answers are read whole however they are cut up, and nonsense is noticed', () => {
  const got = [], read = answerReader((id, ms, depth) => got.push([id, ms, depth.length, depth[0]]), () => got.push('broken'));
  const all = Buffer.concat([answer(0xFFFFFFFF), answer(7, 3), answer(8, 4)]);
  for (let i = 0; i < all.length; i += 9973) read(all.subarray(i, i + 9973));
  assert.deepEqual(got, [[0xFFFFFFFF, 5, 0, undefined], [7, 5, DEPTH, 3], [8, 5, DEPTH, 4]]);
  read(Buffer.alloc(64, 9)); assert.equal(got.at(-1), 'broken');
});
test('each window gets the depth of its own picture', async () => {
  const { ours, window, ask, depth } = setup({ tools: helper() }), other = window();
  const first = once(ours, 'studio:depth:found'), second = once(other, 'studio:depth:found');
  ask(ours, 1, 11); ask(other, 1, 22);
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual([a[0], a[1][0], b[0], b[1][0]], [1, 11, 1, 22]);
  depth.stop();
});
test('other pages and frames inside ours are refused', async () => {
  const { ours, window, ask, depth } = setup({ tools: helper() }), stranger = window(); stranger.foreign = true;
  let heard = 0; stranger.on('studio:depth:found', () => heard++); ours.on('studio:depth:found', () => heard++);
  ask(stranger, 1, 1); ask(ours, 1, 1, {});
  await new Promise(done => setTimeout(done, 300));
  assert.equal(heard, 0); depth.stop();
});
test('a helper that dies is started again, and given up on after three times', async () => {
  const { ours, ask, depth, logs } = setup({ tools: helper(0) }), lost = [];
  ours.on('studio:depth:lost', final => lost.push(final));
  for (let i = 0; i < 3; i++) { const said = once(ours, 'studio:depth:lost'); ask(ours, i, 1); await said; }
  assert.deepEqual(lost, [false, false, true]); assert.equal(logs.length, 3);
  const said = once(ours, 'studio:depth:lost'); ask(ours, 9, 1); assert.deepEqual(await said, [true]);
  depth.stop();
});
test('a helper that never gets ready counts as lost', async () => {
  const { ours, ask, depth } = setup({ tools: { command: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'] }, loadMs: 150 });
  const said = once(ours, 'studio:depth:lost'); ask(ours, 1, 1); assert.deepEqual(await said, [false]); depth.stop();
});
test('without the helper a page is told at once', async () => {
  const { ours, ask } = setup({ tools: null }), said = once(ours, 'studio:depth:lost');
  ask(ours, 1, 1); assert.deepEqual(await said, [true]);
});
