import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMaster, clampMaster, isMasterLevel, masterGain, masterStyle } from '../src/shared/master';
import { createMasterStore, type MasterPipe } from '../src/ui/shell/master-store';
import { applyMapMessage, initialWall } from '../src/map/wall';
import { acceptMapMessage } from '../src/map/messages';

test('the gain at 100 is exactly 1, so Master at 100 changes nothing', () => {
  assert.equal(masterGain(1), 1);
  assert.ok(Object.is(masterGain(1), 1));
  // Above 1 never brightens; Master only dims.
  for (const level of [1.0000001, 2, 1e9, Infinity]) assert.equal(masterGain(level), 1, String(level));
  // At 1 the page is left exactly as it was: no opacity, no backdrop.
  assert.deepEqual(masterStyle(1), { opacity: '', backdrop: '' });
});

test('the gain dims as light does: half the level is half the light, and never above the level it is given', () => {
  assert.equal(masterGain(0), 0);
  assert.equal(masterGain(-5), 0);
  assert.ok(Math.abs(masterGain(0.5) ** 2.2 - 0.5) < 1e-12, 'the multiplier on the stored picture is level^(1/2.2)');
  let last = 0;
  for (let percent = 1; percent <= 100; percent++) {
    const gain = masterGain(percent / 100);
    assert.ok(gain > last, `${percent} is brighter than ${percent - 1}`);
    assert.ok(gain >= percent / 100 && gain <= 1);
    last = gain;
  }
});

test('anything that is not a finite number is no change, never a dark room', () => {
  for (const bad of [NaN, '0.5', null, undefined, {}, [0.5], -Infinity]) {
    assert.equal(isMasterLevel(bad), false, String(bad));
    assert.equal(masterGain(bad as number), 1, String(bad));
  }
  assert.equal(masterGain(Infinity), 1);
  assert.equal(clampMaster(7), 1);
  assert.equal(clampMaster(-7), 0);
  assert.equal(clampMaster(0.25), 0.25);
});

function fakeCanvas() {
  const parent = { style: { backgroundColor: '' } };
  return { style: { opacity: '' }, parentElement: parent };
}

test('a dimmed canvas fades to black, and 100 puts the page back exactly as it was', () => {
  const canvas = fakeCanvas();
  applyMaster(canvas, 0.4);
  assert.equal(canvas.style.opacity, String(masterGain(0.4)));
  assert.equal(canvas.parentElement.style.backgroundColor, '#000');
  applyMaster(canvas, 1);
  assert.equal(canvas.style.opacity, '');
  assert.equal(canvas.parentElement.style.backgroundColor, '');
  applyMaster(canvas, 0);
  assert.equal(canvas.style.opacity, '0');
  applyMaster(null, 0.5);
  applyMaster({ style: { opacity: '' }, parentElement: null }, 0.5);
});

test('the wall starts at 100 and holds Master apart from every other message', () => {
  let wall = initialWall();
  assert.equal(wall.master, 1);
  wall = applyMapMessage(wall, { type: 'master', level: 0.4 });
  assert.equal(wall.master, 0.4);
  const kept = [{ type: 'blackout', on: true }, { type: 'blackout', on: false }, { type: 'testGrid', on: true }, { type: 'freeze', on: true }, { type: 'flashGuard', on: false }, { type: 'show', show: { format: 'formshow', version: 4, shapes: [], sources: [], groups: [], stageCorners: null } }] as const;
  for (const message of kept) { wall = applyMapMessage(wall, message as never); assert.equal(wall.master, 0.4, message.type); }
  // Blackout keeps its own switch: Master never touches it, and it never touches Master.
  assert.equal(wall.options.blackout, false);
  wall = applyMapMessage(wall, { type: 'master', level: 1 });
  assert.equal(wall.master, 1);
});

test('the wall clamps a level to 0..1 and ignores one that is not a number', () => {
  let wall = applyMapMessage(initialWall(), { type: 'master', level: 0.3 });
  wall = applyMapMessage(wall, { type: 'master', level: 4 });
  assert.equal(wall.master, 1);
  wall = applyMapMessage(wall, { type: 'master', level: -4 });
  assert.equal(wall.master, 0);
  wall = applyMapMessage(wall, { type: 'master', level: 0.3 });
  for (const level of [NaN, Infinity, '0.9', null, undefined]) {
    assert.equal(applyMapMessage(wall, { type: 'master', level } as never).master, 0.3, String(level));
  }
});

test('the page refuses a Master message that is not a finite number', () => {
  assert.equal(acceptMapMessage({ type: 'master', level: 0.5 }), true);
  for (const level of [NaN, Infinity, '0.5', null, undefined, {}]) assert.equal(acceptMapMessage({ type: 'master', level }), false, String(level));
});

function fakePipe() {
  const sent: number[] = [];
  const listeners = new Set<(open: boolean) => void>();
  const pipe: MasterPipe = {
    send: message => { assert.equal(message.type, 'master'); sent.push(message.level); },
    onOutputChanged: callback => { listeners.add(callback); return () => { listeners.delete(callback); }; },
  };
  return { pipe, sent, listeners, open: (open: boolean) => { for (const listener of [...listeners]) listener(open); } };
}

test('Master is 100 at every start, whatever a past session did', () => {
  assert.equal(createMasterStore().get(), 1);
  const first = createMasterStore();
  first.set(0.2);
  assert.equal(createMasterStore().get(), 1, 'a new store (a new launch) starts at 1');
});

test('the store holds 0..1, ignores what is not a number, and tells listeners only when it changes', () => {
  const store = createMasterStore();
  let heard = 0;
  store.subscribe(() => heard++);
  store.set(0.5); assert.equal(store.get(), 0.5);
  store.set(0.5); assert.equal(heard, 1, 'the same level is not news');
  store.set(9); assert.equal(store.get(), 1);
  store.set(-1); assert.equal(store.get(), 0);
  store.set(NaN); store.set(Infinity); store.set('1' as never);
  assert.equal(store.get(), 0);
  assert.equal(heard, 3);
});

test('both windows hear the level as it moves, and the current level goes out when the studio page connects', () => {
  const store = createMasterStore();
  const map = fakePipe(), live = fakePipe();
  store.set(0.4);
  store.connect([map.pipe, live.pipe]);
  assert.deepEqual(map.sent, [0.4], 'a page that reloaded tells a window left open where it stands');
  assert.deepEqual(live.sent, [0.4]);
  store.set(0.6);
  assert.deepEqual(map.sent, [0.4, 0.6]);
  assert.deepEqual(live.sent, [0.4, 0.6]);
});

test('a projector opened later is told the level at once: it is never at 100 while the fader says 40', () => {
  const store = createMasterStore();
  const map = fakePipe(), live = fakePipe();
  store.connect([map.pipe, live.pipe]);
  store.set(0.4);
  map.sent.length = 0; live.sent.length = 0;
  map.open(true);
  assert.deepEqual(map.sent, [0.4]);
  assert.deepEqual(live.sent, [], 'only the window that opened is told');
  map.open(false);
  assert.deepEqual(map.sent, [0.4], 'a close says nothing');
  map.open(true); live.open(true);
  assert.deepEqual(map.sent, [0.4, 0.4]);
  assert.deepEqual(live.sent, [0.4]);
});

test('at the very start the windows are told 100, so a stale dim cannot outlive a reload', () => {
  const store = createMasterStore();
  const map = fakePipe();
  store.connect([map.pipe]);
  assert.deepEqual(map.sent, [1]);
});

test('disconnecting stops the sending, and listening for a window opening', () => {
  const store = createMasterStore();
  const map = fakePipe();
  const off = store.connect([map.pipe]);
  off();
  map.sent.length = 0;
  store.set(0.3);
  map.open(true);
  assert.deepEqual(map.sent, []);
  assert.equal(map.listeners.size, 0);
  assert.equal(store.get(), 0.3);
});
