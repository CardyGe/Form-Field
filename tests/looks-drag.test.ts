// Dragging a look from the library onto a cell or a shape (shared looks library, task 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShow, type ShowDocument } from '../src/map/show';
import { applyEdit, type EditAction } from '../src/map/editor';
import { LOOK_DRAG, parseLook, shapeForDrop, shapesTakingDrop, dropRefusal } from '../src/looks/drag';

const edit = (show: ShowDocument, action: EditAction): ShowDocument => { const r = applyEdit(show, action); assert.ok(r.ok, r.ok ? '' : `refused: ${r.reason}`); return r.show; };
const rect = (id: string, x0: number, y0: number, x1: number, y1: number): EditAction => ({ type: 'addRectangle', id, a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, colour: '#ffffff' });
/** a under b, overlapping in the middle; c on its own. */
function threeShapes(): ShowDocument {
  let show = edit(createShow(), rect('a', .1, .1, .5, .5));
  show = edit(show, rect('b', .3, .3, .7, .7));
  return edit(show, rect('c', .8, .8, .95, .95));
}

test('the drag type is the one Perform always used', () => {
  assert.equal(LOOK_DRAG, 'application/x-formfield-look');
});

test('parseLook reads each form the library drags', () => {
  assert.deepEqual(parseLook('look:source-1'), { kind: 'look', sourceId: 'source-1' });
  assert.deepEqual(parseLook('video:video-1'), { kind: 'video', videoId: 'video-1' });
  assert.deepEqual(parseLook('preset:salt-mandala'), { kind: 'preset', presetId: 'salt-mandala' });
  assert.deepEqual(parseLook('live'), { kind: 'live' });
  assert.deepEqual(parseLook('look:a:b'), { kind: 'look', sourceId: 'a:b' }, 'an id keeps everything after the first colon');
});

test('parseLook gives null for anything else', () => {
  for (const value of ['', 'look:', 'video:', 'preset:', 'preset', 'look', 'x:y', 'video', 'Live', ' live', 'colour', 'grid'])
    assert.equal(parseLook(value), null, JSON.stringify(value));
});

test('a drop lands on the topmost shown shape under the point', () => {
  const show = threeShapes();
  assert.equal(shapeForDrop(show, { x: .4, y: .4 }), 'b', 'b is drawn over a');
  assert.equal(shapeForDrop(show, { x: .15, y: .15 }), 'a');
  assert.equal(shapeForDrop(show, { x: .9, y: .9 }), 'c');
  assert.equal(shapeForDrop(show, { x: .05, y: .9 }), null, 'empty stage');
});

test('a hidden shape is passed over; a locked shape or a Blocker on top takes nothing', () => {
  let show = edit(threeShapes(), { type: 'setVisible', shapeId: 'b', visible: false });
  assert.equal(shapeForDrop(show, { x: .4, y: .4 }), 'a', 'hidden b is not there to drop on');
  assert.equal(shapeForDrop(show, { x: .6, y: .6 }), null, 'only hidden b is under the point');
  show = edit(threeShapes(), { type: 'setLocked', shapeId: 'b', locked: true });
  assert.equal(shapeForDrop(show, { x: .4, y: .4 }), null, 'locked b on top: the drop does nothing');
  show = edit(threeShapes(), { type: 'setBlocker', shapeId: 'c', blocker: true });
  assert.equal(shapeForDrop(show, { x: .9, y: .9 }), null, 'a Blocker plays nothing');
});

test('a drop changes only its own shape, unless that shape is in a multi-selection: then every selected shape takes it', () => {
  const show = threeShapes();
  assert.deepEqual(shapesTakingDrop(show, 'a', []), ['a']);
  assert.deepEqual(shapesTakingDrop(show, 'a', ['a']), ['a']);
  assert.deepEqual(shapesTakingDrop(show, 'c', ['a', 'b']), ['c'], 'c is outside the selection');
  assert.deepEqual(shapesTakingDrop(show, 'b', ['c', 'b']), ['b', 'c'], 'in show order');
  assert.deepEqual(shapesTakingDrop(show, 'b', ['a', 'b', 'c']), ['a', 'b', 'c']);
});

test('a multi-selection drop leaves out selected shapes that cannot take it', () => {
  let show = edit(threeShapes(), { type: 'setLocked', shapeId: 'a', locked: true });
  show = edit(show, { type: 'setVisible', shapeId: 'c', visible: false });
  assert.deepEqual(shapesTakingDrop(show, 'b', ['a', 'b', 'c']), ['b']);
});

test('refusals read as the library says them', () => {
  assert.equal(dropRefusal('too-many-sources'), 'The show is full. It can hold 64 looks.');
  assert.equal(dropRefusal('show-running'), 'End the show to change what plays.');
  assert.equal(dropRefusal('too-many-videos'), 'The show is full. It can hold 16 videos.');
  assert.equal(dropRefusal('something-else'), 'That look could not be placed.');
});
