// The show keeps looks the library holds even when nothing plays them (stage 4a).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShow, validateShow, inShow, MAX_SOURCES, type ShowDocument } from '../src/map/show';
import { applyEdit, presetComposition, type EditAction } from '../src/map/editor';
import { savedShow } from '../src/perform/grid-edit';
import { toWire, sourcesToSend } from '../src/map/messages';
import { PRESETS } from '../src/core/project';
import { needsPrepare } from '../src/map/playout';

const PRESET = PRESETS[0].id;
const look = (seed = 1) => presetComposition(PRESET, seed)!;
const edit = (show: ShowDocument, action: EditAction): ShowDocument => { const r = applyEdit(show, action); assert.ok(r.ok, r.ok ? '' : `refused: ${r.reason}`); return r.show; };
const refusal = (show: ShowDocument, action: EditAction): string => { const r = applyEdit(show, action); assert.equal(r.ok, false); return r.ok ? '' : r.reason; };
const rect = (id: string): EditAction => ({ type: 'addRectangle', id, a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' });
const withLook = () => edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });

test('a kept look survives with nothing playing it, through edits, save and reopen', () => {
  let show = withLook();
  assert.deepEqual(show.kept, ['s1']);
  show = edit(show, rect('a'));
  assert.equal(show.sources.length, 1);
  assert.equal(savedShow(show).sources.length, 1);
  const reopened = validateShow(JSON.parse(JSON.stringify(show)));
  assert.equal(reopened.show.sources.length, 1);
  assert.deepEqual(reopened.show.kept, ['s1']);
  assert.equal(reopened.repaired, false);
  assert.equal(inShow(show, 's1'), true);
});

test('a show saved before this change opens the same and writes no kept field', () => {
  const { show } = validateShow(JSON.parse(readFileSync(new URL('./fixtures/formats/show-v9.formshow', import.meta.url), 'utf8')));
  assert.equal('kept' in show, false);
  assert.equal('kept' in createShow(), false);
});

test('kept ids that name nothing are dropped on open', () => {
  const raw = { ...JSON.parse(JSON.stringify(withLook())), kept: ['s1', 'ghost', 's1', 7] };
  const { show, repaired } = validateShow(raw);
  assert.deepEqual(show.kept, ['s1']);
  assert.equal(repaired, true);
  const none = validateShow({ ...JSON.parse(JSON.stringify(createShow())), kept: ['ghost'] });
  assert.equal('kept' in none.show, false);
  assert.equal(none.repaired, true);
});

test('removeLook is refused while a shape plays it, and works once nothing does', () => {
  let show = edit(withLook(), rect('a'));
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } });
  assert.equal(show.shapes[0].sourceId, 's1');
  assert.equal(refusal(show, { type: 'removeLook', sourceId: 's1' }), 'in-use');
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'colour' } });
  assert.equal(show.sources.length, 1, 'kept, so it stays when the shape leaves it');
  show = edit(show, { type: 'removeLook', sourceId: 's1' });
  assert.equal(show.sources.length, 0);
  assert.equal('kept' in show, false);
  assert.equal(refusal(show, { type: 'removeLook', sourceId: 's1' }), 'not-found');
});

test('unkeeping a look nothing plays removes it; unkeeping a played look leaves it', () => {
  let show = withLook();
  assert.equal(edit(show, { type: 'keepLook', sourceId: 's1', keep: false }).sources.length, 0);
  show = edit(edit(show, rect('a')), { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } });
  show = edit(show, { type: 'keepLook', sourceId: 's1', keep: false });
  assert.equal(show.sources.length, 1);
  assert.equal('kept' in show, false);
  show = edit(show, { type: 'keepLook', sourceId: 's1', keep: true });
  assert.deepEqual(show.kept, ['s1']);
});

test('the 65th look is refused with too-many-sources', () => {
  let show = createShow();
  const project = look();
  for (let i = 0; i < MAX_SOURCES; i++) show = edit(show, { type: 'addLook', sourceId: `s${i}`, project });
  assert.equal(refusal(show, { type: 'addLook', sourceId: 'over', project }), 'too-many-sources');
  assert.equal(refusal(show, { type: 'duplicateLook', sourceId: 's0', newId: 'over' }), 'too-many-sources');
  assert.equal(refusal(withLook(), { type: 'addLook', sourceId: 's1', project }), 'duplicate-id');
});

test('renameLook changes project.name only, not the revision; an empty name is refused', () => {
  const show = edit(withLook(), { type: 'renameLook', sourceId: 's1', name: '  Night \u0007tide ' });
  assert.equal(show.sources[0].project.name, 'Night tide');
  assert.equal(show.sources[0].revision, 0, 'a name is not part of the picture');
  assert.equal(refusal(show, { type: 'renameLook', sourceId: 's1', name: '   ' }), 'bad-name');
  assert.equal(refusal(show, { type: 'renameLook', sourceId: 's1', name: 'x'.repeat(81) }), 'bad-name');
  assert.equal(refusal(show, { type: 'renameLook', sourceId: 'nope', name: 'A' }), 'not-found');
});

test('renaming a look a shape plays sends the wall nothing', () => {
  let show = edit(withLook(), rect('a'));
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } });
  const { sent } = sourcesToSend(show, new Map());
  show = edit(show, { type: 'renameLook', sourceId: 's1', name: 'Night tide' });
  assert.deepEqual(sourcesToSend(show, sent).messages, []);
});

test('a composition that differs only in its name is never prepared again', () => {
  const before = look(), after = { ...before, name: `${before.name} renamed` };
  assert.equal(needsPrepare(before, after), false);
  assert.equal(needsPrepare(before, { ...after, seed: before.seed + 1 }), true, 'any other change still prepares it again');
});

test('duplicateLook makes a kept copy with its own id and "copy" in the name', () => {
  const show = edit(withLook(), { type: 'duplicateLook', sourceId: 's1', newId: 's2' });
  assert.deepEqual(show.sources.map(s => s.id), ['s1', 's2']);
  assert.deepEqual(show.kept, ['s1', 's2']);
  assert.equal(show.sources[1].project.name, `${show.sources[0].project.name} copy`);
  assert.notEqual(show.sources[1].project, show.sources[0].project);
});

test('setContent look: the shape plays the existing look, and the look it left goes unless kept', () => {
  let show = edit(createShow(), rect('a'));
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'preset', presetId: PRESET, sourceId: 'old', seed: 3 } });
  show = edit(show, { type: 'addLook', sourceId: 's1', project: look() });
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 's1' } });
  assert.equal(show.shapes[0].sourceId, 's1');
  assert.deepEqual(show.sources.map(s => s.id), ['s1'], 'the unkept look the shape left is gone');
  assert.equal(refusal(show, { type: 'setContent', shapeId: 'a', content: { kind: 'look', sourceId: 'ghost' } }), 'not-found');
});

test('a kept look nothing plays is not in the show sent to the wall', () => {
  let show = edit(withLook(), rect('a'));
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'preset', presetId: PRESET, sourceId: 'played', seed: 3 } });
  const wire = toWire(show);
  assert.deepEqual(wire.sources.map(s => s.id), ['played']);
  assert.equal(wire.clipSourceIds.includes('s1'), false);
  assert.deepEqual(sourcesToSend(show, new Map()).messages.map(m => m.type === 'source' ? m.id : ''), ['played'], 'its composition is not sent either');
});
