// Create opens a look of the show from the library and edits it in place (shared looks library, Task 7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetComposition } from '../src/map/editor';
import { createShow } from '../src/map/show';
import { initialMapState, mapReducer } from '../src/map/state';
import { PRESETS } from '../src/core/project';

type Sent = { type: string; [key: string]: unknown };
const sent: Sent[] = [];
let outputChanged: (open: boolean) => void = () => {};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: (open: boolean) => void) => { outputChanged = fn; return () => {}; },
  onState: () => () => {},
  saveAutosave: async () => {},
  loadAutosave: async () => null,
} } };
globals.requestAnimationFrame = () => 0;

const { applyClipDraft, beginLookEdit, currentShow, editShow, endStudioEdit, lookOnWall, mapSessionForTest, studioEdit } = await import('../src/ui/useMap');
const { performService } = await import('../src/perform/service');

const look = (name = 'Shutters') => ({ ...presetComposition(PRESETS[0].id, 1)!, name });
function fresh(): void {
  endStudioEdit();
  mapSessionForTest.load(mapReducer(initialMapState(createShow()), { type: 'load', show: createShow() }));
  assert.equal(editShow({ type: 'addLook', sourceId: 's1', project: look() }), null);
  sent.length = 0;
}
const revision = () => currentShow().sources.find(s => s.id === 's1')!.revision;

test('a look opened from the library is named by its composition, and each change reaches the show at once', () => {
  fresh();
  const begun = beginLookEdit('s1', false);
  assert.ok(begun);
  assert.equal(begun.shapeName, 'Shutters');
  assert.equal(begun.project, currentShow().sources[0].project);
  const before = revision(), changed = structuredClone(begun.project);
  changed.layers[0].opacity = 0.5;
  assert.equal(studioEdit(changed), null);
  assert.equal(revision(), before + 1);
  assert.equal(currentShow().sources[0].project.layers[0].opacity, 0.5);
  endStudioEdit();
  assert.equal(beginLookEdit('ghost', false), null, 'a look not in the show cannot be opened');
});

test('a look change after the show was undone under it is an undo step of its own', () => {
  fresh();
  const begun = beginLookEdit('s1', false)!, at = (opacity: number) => { const p = structuredClone(begun.project); p.layers[0].opacity = opacity; return p; };
  const past = () => mapSessionForTest.state().past.length, start = past();
  studioEdit(at(.5)); studioEdit(at(.6));
  assert.equal(past(), start + 1, 'one look session is one step');
  mapSessionForTest.step({ type: 'undo' });
  assert.equal(past(), start);
  studioEdit(at(.7));
  assert.equal(past(), start + 1);
  endStudioEdit();
});

test('a look opened as a draft changes nothing until Apply', () => {
  fresh();
  const begun = beginLookEdit('s1', true)!;
  const before = revision(), changed = structuredClone(begun.project);
  changed.layers[0].opacity = 0.25;
  assert.equal(studioEdit(changed), null);
  assert.equal(revision(), before, 'the draft reached the show');
  assert.equal(applyClipDraft(), null);
  assert.equal(revision(), before + 1);
  assert.equal(currentShow().sources[0].project.layers[0].opacity, 0.25);
});

test('a look is on the projector only while the wall is open and a shown shape, or a playing clip, plays it', () => {
  fresh();
  assert.equal(editShow({ type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' }), null);
  assert.equal(lookOnWall('s1'), false, 'nothing plays it');
  assert.equal(editShow({ type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } }), null);
  assert.equal(lookOnWall('s1'), false, 'the wall is closed');
  outputChanged(true);
  try {
    assert.equal(lookOnWall('s1'), true);
    assert.equal(editShow({ type: 'setVisible', shapeId: 'a', visible: false }), null);
    assert.equal(lookOnWall('s1'), false, 'a hidden shape is not on the wall');
    assert.equal(editShow({ type: 'setVisible', shapeId: 'a', visible: true }), null);
    // During a show the wall plays the show's clips: no clip of this look is playing.
    const service = performService() as unknown as { isRunning: boolean };
    service.isRunning = true;
    try { assert.equal(lookOnWall('s1'), false); } finally { service.isRunning = false; }
  } finally { outputChanged(false); }
});
