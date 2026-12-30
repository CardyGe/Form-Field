// The library's list: looks, videos, camera and presets, with where each is used (shared looks library, task 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShow, type ShowDocument } from '../src/map/show';
import { applyEdit, presetComposition, type EditAction } from '../src/map/editor';
import { addRow, placeClip } from '../src/perform/grid-edit';
import { createPerformanceSet } from '../src/perform/set';
import { PRESETS } from '../src/core/project';
import { whereUsed, showEntries, libraryEntries, filterEntries, entryNote, instrumentEntries } from '../src/looks/looks';

const look = (seed = 1) => presetComposition(PRESETS[0].id, seed)!;
const edit = (show: ShowDocument, action: EditAction): ShowDocument => { const r = applyEdit(show, action); assert.ok(r.ok, r.ok ? '' : `refused: ${r.reason}`); return r.show; };
const rect = (id: string): EditAction => ({ type: 'addRectangle', id, a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' });
const play = (show: ShowDocument, shapeId: string, sourceId: string) => edit(show, { type: 'setContent', shapeId, content: { kind: 'look', sourceId } });
const named = (show: ShowDocument, id: string, name: string) => ({ ...show, sources: show.sources.map(s => s.id === id ? { ...s, project: { ...s.project, name } } : s) });

function twoShapesAndAClip(): ShowDocument {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });
  show = named(show, 's1', 'Meridian');
  show = play(edit(edit(show, rect('a')), rect('b')), 'a', 's1');
  show = play(show, 'b', 's1');
  let set = addRow(createPerformanceSet(), 'r1');
  set = placeClip(set, 0, 0, { id: 'c1', name: 'Opener', sourceId: 's1', hueOffset: 0, blend: null, audioBand: 'level' });
  return edit(show, { type: 'setPerformance', performance: set });
}

test('a look two shapes and a clip play has three uses, shapes first', () => {
  const show = twoShapesAndAClip();
  assert.deepEqual(whereUsed(show, 's1').map(u => u.kind), ['shape', 'shape', 'clip']);
  assert.deepEqual(whereUsed(show, 's1').map(u => u.id), ['a', 'b', 'c1']);
  assert.equal(whereUsed(show, 's1')[2].name, 'Opener');
  const [entry] = showEntries(show);
  assert.equal(entry.uses, 3);
  assert.equal(entry.value, 'look:s1');
  assert.equal(entry.name, 'Meridian');
  assert.equal(entry.group, 'This show');
  assert.equal(entry.chip, 'show');
});

test('a kept look nothing plays has no uses', () => {
  const show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });
  assert.deepEqual(whereUsed(show, 's1'), []);
  assert.equal(showEntries(show)[0].uses, 0);
});

test('a clip no scene cell holds is not a use', () => {
  const show = twoShapesAndAClip();
  const loose = { ...show, performance: { ...show.performance, scenes: show.performance.scenes.map(s => ({ ...s, cells: s.cells.map(() => null) })) } };
  assert.deepEqual(whereUsed(loose, 's1').map(u => u.kind), ['shape', 'shape']);
});

test('a look only a Map scene plays counts once, by its shape', () => {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });
  show = play(edit(show, rect('a')), 'a', 's1');
  show = edit(show, { type: 'addScene', sceneId: 'sc1', name: 'One' });
  show = edit(show, { type: 'addScene', sceneId: 'sc2', name: 'Two' });
  show = edit(show, { type: 'switchScene', sceneId: 'sc2' });
  show = edit(show, { type: 'setContent', shapeId: 'a', content: { kind: 'colour' } });
  assert.equal(show.shapes[0].sourceId, null);
  assert.ok(show.scenes.some(sc => sc.shapes.a?.sourceId === 's1'), 'a stored scene still plays it');
  const uses = whereUsed(show, 's1');
  assert.equal(uses.length, 1);
  assert.equal(uses[0].kind, 'shape');
  assert.equal(uses[0].name, show.shapes[0].name);
});

test('filterEntries by chip and by text', () => {
  const show = twoShapesAndAClip();
  const all = libraryEntries(show);
  assert.deepEqual(filterEntries(all, 'show', '').map(e => e.value), ['look:s1']);
  assert.equal(filterEntries(all, 'camera', '').length, 1);
  assert.ok(filterEntries(all, 'presets', '').length === PRESETS.length);
  assert.deepEqual(filterEntries(all, 'all', 'mer').filter(e => e.chip === 'show').map(e => e.name), ['Meridian']);
  assert.ok(filterEntries(all, 'all', 'MER').length >= 1);
  assert.equal(filterEntries(all, 'all', '').length, all.length);
});

test('videos follow looks in show order', () => {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });
  show = { ...show, videos: [{ id: 'video-1', path: '/a.mp4', name: 'Tunnel', speed: 1, tempoSync: null }] };
  const entries = showEntries(show);
  assert.deepEqual(entries.map(e => e.value), ['look:s1', 'video:video-1']);
  assert.equal(entries[1].name, 'Tunnel');
});

test('Media lists the show\'s videos, which also stay under This show', () => {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: look() });
  show = { ...show, videos: [{ id: 'video-1', path: '/a.mp4', name: 'Tunnel', speed: 1, tempoSync: null }, { id: 'video-2', path: '/b.mp4', name: 'Rain', speed: 1, tempoSync: null }] };
  const all = libraryEntries(show);
  assert.deepEqual(filterEntries(all, 'media', '').map(e => e.value), ['video:video-1', 'video:video-2']);
  assert.deepEqual(filterEntries(all, 'media', 'rain').map(e => e.value), ['video:video-2']);
  assert.deepEqual(filterEntries(all, 'show', '').map(e => e.value), ['look:s1', 'video:video-1', 'video:video-2']);
  assert.deepEqual(filterEntries(libraryEntries(createShow()), 'media', ''), [], 'a show with no videos has no media');
});

test('an empty show lists no show entries, still the camera and every preset', () => {
  const show = createShow();
  assert.deepEqual(showEntries(show), []);
  const all = libraryEntries(show);
  assert.equal(all.length, 1 + PRESETS.length);
  assert.deepEqual(all[0], { value: 'live', name: 'Camera', group: 'Camera', chip: 'camera', uses: 0 });
  assert.equal(all[1].value, `preset:${PRESETS[0].id}`);
  assert.equal(all[1].chip, 'presets');
});

test('a tile\'s second line: uses for the show\'s looks and videos, the group for presets and the camera', () => {
  const entries = libraryEntries(twoShapesAndAClip());
  assert.equal(entryNote(entries[0]), '3 uses');
  assert.equal(entryNote({ ...entries[0], uses: 1 }), '1 use');
  assert.equal(entryNote({ ...entries[0], uses: 0 }), 'Not used');
  assert.equal(entryNote({ value: 'video:v1', name: 'Clip', group: 'This show', chip: 'show', uses: 0 }), 'Not used');
  const camera = entries.find(e => e.value === 'live')!, preset = entries.find(e => e.chip === 'presets')!;
  assert.equal(entryNote({ ...camera, uses: 2 }), camera.group);
  assert.equal(entryNote(preset), preset.group);
});

test('presets fold under their instruments, each once and with every preset', () => {
  const all = libraryEntries(createShow()), listed = instrumentEntries(filterEntries(all, 'all', ''), '');
  assert.equal(listed.length, new Set(PRESETS.map(p => p.kind)).size);
  assert.equal(listed.flatMap(i => i.presets).length, PRESETS.length);
  assert.ok(listed.every(i => !i.found && i.presets.some(p => p.value === i.start.value)), 'an instrument starts with a preset of its own');
  const surface = listed.find(i => i.kind === 'surface')!;
  assert.equal(surface.start.name, 'Surface');
  assert.equal(surface.start.value, 'preset:combed-silk');
});

test('a search for an instrument leaves it folded, and one for a preset shows only what it found', () => {
  const all = libraryEntries(createShow()), search = (q: string) => instrumentEntries(filterEntries(all, 'all', q), q);
  const kind = search('surface').find(i => i.kind === 'surface')!;
  assert.equal(kind.found, false);
  assert.equal(kind.presets.length, PRESETS.filter(p => p.kind === 'surface').length);
  assert.deepEqual(search('gargantua').map(i => [i.kind, i.found, i.presets.map(p => p.name)]), [['eventhorizon', true, ['Gargantua']]]);
});
