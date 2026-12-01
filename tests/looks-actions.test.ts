// The library's tile menu and Perform's Make unique: what the status line says, and the copy a clip is given (shared looks library, task 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShow, MAX_SOURCES, type ShowDocument } from '../src/map/show';
import { applyEdit, presetComposition, type EditAction } from '../src/map/editor';
import { addRow, placeClip, uniqueCopy } from '../src/perform/grid-edit';
import { createPerformanceSet } from '../src/perform/set';
import { PRESETS } from '../src/core/project';
import { deleteRefusal, sharedBeyond, usedByText, whereUsed, type Use } from '../src/looks/looks';
import { onReveal, requestReveal } from '../src/looks/reveal';
import { openLookRefusal, openLook, setOpenLook } from '../src/looks/open-look';

const look = (seed = 1) => presetComposition(PRESETS[0].id, seed)!;
const edit = (show: ShowDocument, action: EditAction): ShowDocument => { const r = applyEdit(show, action); assert.ok(r.ok, r.ok ? '' : `refused: ${r.reason}`); return r.show; };
const uses = (...names: string[]): Use[] => names.map((name, i) => ({ kind: 'shape', id: `u${i}`, name }));
const clip = (id: string, sourceId: string) => ({ id, name: 'Opener', sourceId, hueOffset: 0.25, blend: { kind: 'fade' as const, bars: 2 }, audioBand: 'bass' as const });

/** One look, named Meridian, played by two clips in one scene: zone 1 and zone 2. */
function twoClips(): ShowDocument {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: { ...look(), name: 'Meridian' } });
  let set = addRow(createPerformanceSet(), 'r1');
  set = placeClip(placeClip(set, 0, 0, clip('c1', 's1')), 0, 1, clip('c2', 's1'));
  show = edit(show, { type: 'setPerformance', performance: set });
  return show;
}

test('Show where used names up to four uses, then how many more; nothing is "Not used."', () => {
  assert.equal(usedByText([]), 'Not used.');
  assert.equal(usedByText(uses('A')), 'Used by A');
  assert.equal(usedByText(uses('A', 'B')), 'Used by A and B');
  assert.equal(usedByText(uses('A', 'B', 'C', 'D')), 'Used by A, B, C and D');
  assert.equal(usedByText(uses('A', 'B', 'C', 'D', 'E', 'F')), 'Used by A, B, C, D and 2 more');
  assert.equal(usedByText(uses('Hot Mandala', 'Hot Mandala')), 'Used by Hot Mandala (2)');
  assert.equal(usedByText(uses('Shape 1', 'Hot Mandala', 'Hot Mandala')), 'Used by Shape 1 and Hot Mandala (2)');
});

test('Delete refused on a used look names the first two uses, then how many more', () => {
  assert.equal(deleteRefusal(uses('A')), 'Used by A. Clear those first.');
  assert.equal(deleteRefusal(uses('A', 'B')), 'Used by A and B. Clear those first.');
  assert.equal(deleteRefusal(uses('A', 'B', 'C')), 'Used by A, B and 1 more. Clear those first.');
  assert.equal(deleteRefusal(uses('A', 'B', 'C', 'D', 'E')), 'Used by A, B and 3 more. Clear those first.');
  assert.equal(deleteRefusal(uses('A', 'A', 'B', 'C')), 'Used by A (2), B and 1 more. Clear those first.');
});

test('a clip\'s look is shared when another placed clip or any shape plays it, never by the clip alone', () => {
  const show = twoClips();
  assert.equal(sharedBeyond(show, 's1', 'c1'), true);
  const alone = edit(show, { type: 'setPerformance', performance: { ...show.performance, scenes: show.performance.scenes.map(s => ({ ...s, cells: s.cells.map((c, z) => z === 0 ? c : null) })) } });
  assert.equal(sharedBeyond(alone, 's1', 'c1'), false);
  let withShape = edit(alone, { type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' });
  withShape = edit(withShape, { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } });
  assert.equal(sharedBeyond(withShape, 's1', 'c1'), true);
});

test('Make unique gives the clip its own copy of the look, in the same cell, with the same settings: 2 uses become 1 and 1', () => {
  const show = twoClips();
  const action = uniqueCopy(show, 0, 1, { sourceId: 's2', clipId: 'c3' });
  assert.ok(action);
  const next = edit(show, action);
  assert.equal(whereUsed(next, 's1').length, 1);
  assert.equal(whereUsed(next, 's2').length, 1);
  const copy = next.sources.find(s => s.id === 's2')!;
  assert.equal(copy.project.name, 'Meridian copy');
  assert.deepEqual(copy.project.layers, next.sources.find(s => s.id === 's1')!.project.layers);
  assert.equal(next.performance.scenes[0].cells[1], 'c3');
  assert.equal(next.performance.scenes[0].cells[0], 'c1');
  const made = next.performance.clips.find(c => c.id === 'c3')!;
  assert.deepEqual({ ...made, id: 'c2', sourceId: 's1' }, clip('c2', 's1'), 'the clip settings changed');
  assert.equal(next.performance.clips.some(c => c.id === 'c2'), false, 'the old clip stayed with no cell');
});

test('Make unique on a cell with no clip, the camera or a video gives nothing to do', () => {
  const show = twoClips();
  assert.equal(uniqueCopy(show, 0, 3, { sourceId: 's2', clipId: 'c3' }), null);
  const live = { ...show, performance: { ...show.performance, clips: show.performance.clips.map(c => c.id === 'c1' ? { ...c, sourceId: 'live' } : c) } };
  assert.equal(uniqueCopy(live, 0, 0, { sourceId: 's2', clipId: 'c3' }), null);
});

test('Make unique in a full show is refused as too many sources', () => {
  let show = twoClips();
  for (let i = show.sources.length; i < MAX_SOURCES; i++) show = edit(show, { type: 'addLook', sourceId: `k${i}`, project: look(i) });
  const r = applyEdit(show, uniqueCopy(show, 0, 1, { sourceId: 's2', clipId: 'c3' })!);
  assert.equal(r.ok, false);
  assert.equal(r.ok ? '' : r.reason, 'too-many-sources');
});

test('a reveal reaches every screen listening, until it stops', () => {
  const heard: Use[][] = [];
  const stop = onReveal(u => heard.push(u));
  requestReveal(uses('A'));
  stop();
  requestReveal(uses('B'));
  assert.deepEqual(heard.map(h => h.map(u => u.name)), [['A']]);
});

test('Delete leaves the look open in Create alone, draft or not, and says so; other looks may go', () => {
  assert.equal(openLookRefusal('s1', 's1'), 'Close the look in Create first.');
  assert.equal(openLookRefusal('s2', 's1'), null);
  assert.equal(openLookRefusal('s1', null), null);
  setOpenLook('s1');
  assert.equal(openLook(), 's1');
  assert.equal(openLookRefusal('s1'), 'Close the look in Create first.');
  setOpenLook(null);
  assert.equal(openLookRefusal('s1'), null);
});
