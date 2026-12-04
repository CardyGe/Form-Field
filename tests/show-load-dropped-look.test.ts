// A look that no longer reads (a value out of range, a setting from a newer build) is left out on load, with every clip
// that plays it. Map says how many, and the raw file is kept aside before any save can replace it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShow, type ShowDocument } from '../src/map/show';
import { presetComposition } from '../src/map/editor';
import { PRESETS } from '../src/core/project';

const look = (id: string) => ({ id, kind: 'instrument' as const, project: presetComposition(PRESETS[0].id, 1)!, speed: 1, revision: 0, tempoSync: null });
const show: ShowDocument = createShow();
show.sources = [look('bad'), look('good')] as ShowDocument['sources'];
const clip = (id: string, sourceId: string) => ({ id, name: id, sourceId, hueOffset: 0, blend: null, audioBand: 'level' as const });
show.performance.clips = [clip('c-bad', 'bad'), clip('c-good', 'good')];
show.performance.scenes = [{ id: 'row', name: 'Row', cells: ['c-bad', 'c-good', null, null, null, null, null, null], includeProtected: false, follow: null }];
const raw = JSON.parse(JSON.stringify(show));
raw.sources[0].project = 'from a newer build';

const asked: string[] = [];
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: () => {}, onOutputChanged: () => () => {}, onState: () => () => {},
  saveAutosave: async () => { asked.push('save'); }, loadAutosave: async () => raw,
  keepDamaged: async () => { asked.push('keepDamaged'); return true; },
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, mapSessionForTest, openedNotice, showLoaded } = await import('../src/ui/useMap');
const { validateShow } = await import('../src/map/show');

test('a look that cannot be read is left out with its clip, Map says how many, and the file is kept first', async () => {
  showLoaded();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(showLoaded(), true);
  assert.deepEqual(currentShow().sources.map(s => s.id), ['good']);
  assert.deepEqual(currentShow().performance.clips.map(c => c.id), ['c-good']);
  assert.deepEqual(asked, ['keepDamaged'], 'kept aside, and nothing saved over it while loading');
  assert.equal(mapSessionForTest.loadNotice(), '1 look and 1 clip in this show could not be loaded and were left out. The original file is kept.');
});

test('Open show file says the same of looks and clips it had to leave out', () => {
  assert.equal(openedNotice(raw, validateShow(raw)), 'Show opened. 1 look and 1 clip in this show could not be loaded and were left out.');
  const both = { ...raw, shapes: [{ id: 'broken' }] };
  assert.equal(openedNotice(both, validateShow(both)), 'Show opened. 1 shape could not be read and was left out. 1 look and 1 clip in this show could not be loaded and were left out.');
  const good = JSON.parse(JSON.stringify(show));
  assert.equal(openedNotice(good, validateShow(good)), 'Show opened');
});
