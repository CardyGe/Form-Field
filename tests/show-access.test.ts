// The show can be read, followed and edited from anywhere in the app, not only from Map's screen (stage 4a).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetComposition } from '../src/map/editor';
import { createShow } from '../src/map/show';
import { initialMapState, mapReducer } from '../src/map/state';
import { PRESETS } from '../src/core/project';

type Sent = { type: string; [key: string]: unknown };
const sent: Sent[] = [];
const saved: string[] = [];
let outputChanged: (open: boolean, held?: { blackout: boolean; flashGuard: boolean }) => void = () => {};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  onState: () => () => {},
  saveAutosave: async (text: string) => { saved.push(text); },
  loadAutosave: async () => null,
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, editShow, mapSessionForTest, mapStatus, onShowChange, runningRefusal, showLoaded, toggleMapBlackout } = await import('../src/ui/useMap');
const { performService } = await import('../src/perform/service');

const look = () => presetComposition(PRESETS[0].id, 1)!;
function fresh(): void {
  mapSessionForTest.load(mapReducer(initialMapState(createShow()), { type: 'load', show: createShow() }));
  sent.length = 0;
}

test('an edit from outside Map changes the show, tells each listener once, and can be undone', () => {
  fresh();
  assert.equal(showLoaded(), true);
  let told = 0;
  const off = onShowChange(() => { told++; });
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), null);
  assert.deepEqual(currentShow().sources.map(s => s.id), ['s1']);
  assert.equal(told, 1);
  assert.equal(mapSessionForTest.state().past.length, 1, 'one undo step, in the same history Map uses');
  mapSessionForTest.step({ type: 'undo' });
  assert.equal(currentShow().sources.length, 0);
  assert.equal(told, 2);
  off();
  assert.equal(editShow({ type: 'addLook', sourceId: 's2', project: look() }), null);
  assert.equal(told, 2, 'a listener that left hears nothing');
});

test('a refused edit, or one that changes nothing, returns its reason and tells no one', () => {
  fresh();
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), null);
  let told = 0;
  const off = onShowChange(() => { told++; });
  const before = mapSessionForTest.state();
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), 'duplicate-id');
  assert.equal(editShow({ type: 'removeLook', sourceId: 'ghost' }), 'not-found');
  assert.equal(told, 0);
  assert.equal(mapSessionForTest.state(), before, 'a refusal leaves the session as it was');
  off();
});

test('an edit from outside Map is saved and, with no Map screen open, sent to an open wall', async () => {
  fresh();
  outputChanged(true);
  sent.length = 0; saved.length = 0;
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), null);
  assert.deepEqual(sent.map(m => m.type), ['show'], 'a look nothing plays yet stays off the wall');
  await mapSessionForTest.flush();
  assert.equal(JSON.parse(saved.at(-1)!).sources[0].id, 's1');
  outputChanged(false);
});

test('during a Perform show only adding, keeping, renaming and copying looks, and removing an unused one, get through', () => {
  fresh();
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), null);
  assert.equal(editShow({ type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' }), null);
  assert.equal(editShow({ type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } }), null);
  const service = performService() as unknown as { isRunning: boolean };
  service.isRunning = true;
  try {
    assert.equal(editShow({ type: 'addLook', sourceId: 's2', project: look() }), null);
    assert.equal(editShow({ type: 'renameLook', sourceId: 's2', name: 'Two' }), null);
    assert.equal(editShow({ type: 'duplicateLook', sourceId: 's2', newId: 's3' }), null);
    assert.equal(editShow({ type: 'keepLook', sourceId: 's3', keep: true }), null);
    assert.equal(editShow({ type: 'removeLook', sourceId: 's3' }), null);
    assert.equal(editShow({ type: 'removeLook', sourceId: 's1' }), 'in-use');
    const before = currentShow();
    assert.equal(editShow({ type: 'setContent', shapeId: 'a', content: { kind: 'colour' } }), 'show-running');
    assert.equal(currentShow(), before);
  } finally { service.isRunning = false; }
});

test('Map refuses deleting or splitting shapes during a Perform show, and deletes and undoes them as before outside one', () => {
  fresh();
  assert.equal(editShow({ type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' }), null);
  const service = performService() as unknown as { isRunning: boolean };
  service.isRunning = true;
  try {
    for (const type of ['deleteShapes', 'delete', 'makeGrid'] as const) assert.equal(runningRefusal(type), 'End the Perform show before deleting or splitting shapes.', type);
    assert.match(runningRefusal('switchScene') ?? '', /Map scenes are paused/);
    assert.equal(runningRefusal('moveShapes'), null, 'other shape edits still pass');
  } finally { service.isRunning = false; }
  for (const type of ['delete', 'deleteShapes', 'makeGrid', 'switchScene'] as const) assert.equal(runningRefusal(type), null);
  mapSessionForTest.step({ type: 'edit', action: { type: 'deleteShapes', shapeIds: ['a'] } });
  assert.deepEqual(currentShow().shapes, []);
  mapSessionForTest.step({ type: 'undo' });
  assert.deepEqual(currentShow().shapes.map(s => s.id), ['a']);
});

test('Blackout with the wall closed is armed only when asked, and nothing is sent to a wall that is not there', () => {
  fresh();
  assert.equal(toggleMapBlackout(), false, 'B never arms by itself');
  assert.equal(mapStatus().blackout, false);
  assert.equal(toggleMapBlackout(true), true);
  assert.equal(mapStatus().blackout, true, 'kept, so the wall opens dark');
  assert.deepEqual(sent.filter(m => m.type === 'blackout'), []);
  assert.equal(toggleMapBlackout(true), true);
  assert.equal(mapStatus().blackout, false);
});

test('a wall that reopens during a show is told the Output guard and Blackout as they are, on or off, before the show', () => {
  fresh();
  const service = performService() as unknown as { isRunning: boolean };
  service.isRunning = true;
  try {
    sent.length = 0;
    outputChanged(true);
    let types = sent.map(m => m.type);
    assert.deepEqual(sent.filter(m => m.type === 'flashGuard'), [{ type: 'flashGuard', on: false }], 'the guard is said, off at launch');
    assert.deepEqual(sent.filter(m => m.type === 'blackout'), [{ type: 'blackout', on: false }]);
    assert.ok(types.indexOf('flashGuard') < types.indexOf('show'), `before the show: ${types.join(', ')}`);
    outputChanged(false);
    sent.length = 0;
    // Both on (as the app says after this page reloads under a dark, guarded wall): said on, still before the show.
    outputChanged(true, { blackout: true, flashGuard: true });
    types = sent.map(m => m.type);
    assert.deepEqual(sent.filter(m => m.type === 'flashGuard'), [{ type: 'flashGuard', on: true }]);
    assert.deepEqual(sent.filter(m => m.type === 'blackout'), [{ type: 'blackout', on: true }]);
    assert.ok(types.indexOf('flashGuard') < types.indexOf('show') && types.indexOf('blackout') < types.indexOf('show'), `before the show: ${types.join(', ')}`);
  } finally { service.isRunning = false; outputChanged(true, { blackout: false, flashGuard: false }); outputChanged(false); }
});
