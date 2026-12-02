import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, macroDefinitions } from '../src/core/project';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { LIVE_SOURCE_ID, createShow, type ShowDocument } from '../src/map/show';
import { liveDefinitions, liveTarget } from '../src/perform/live-dials';
import { createPerformanceSet } from '../src/perform/set';
import { ZONE_COUNT } from '../src/perform/types';
import type { Layer } from '../src/shared/types';

const clip = (id: string, sourceId: string) => ({ id, name: id, sourceId, hueOffset: 0, blend: null, audioBand: 'level' as const });
function fixture(): ShowDocument {
  const show = createShow(), set = createPerformanceSet();
  set.clips = [clip('a', 'src-a'), clip('b', 'src-b'), clip('live', LIVE_SOURCE_ID), clip('v', 'video-1')];
  set.scenes = [{ id: 's0', name: 'S', cells: ['a', 'b', 'live', 'v', ...Array(ZONE_COUNT - 4).fill(null)], includeProtected: false, follow: null }];
  const project = (kinds: Layer['kind'][]) => ({ ...createProject(), layers: kinds.map(createLayer) });
  show.sources = [{ id: 'src-a', project: project(['oil']), revision: 0, speed: 1 } as ShowDocument['sources'][number], { id: 'src-b', project: project(['meridian', 'surface']), revision: 0, speed: 1 } as ShowDocument['sources'][number]];
  return { ...show, performance: set };
}
const playing = (...ids: (string | null)[]) => ({ playing: [...ids, ...Array(ZONE_COUNT - ids.length).fill(null)] });

test('during a show the dials follow the focused zone, or the first zone playing', () => {
  const show = fixture();
  assert.equal(liveTarget(show, true, playing(null, 'b', 'a'), null, null)?.sourceId, 'src-b');
  assert.equal(liveTarget(show, true, playing(null, 'b', 'a'), 2, null)?.sourceId, 'src-a');
  assert.equal(liveTarget(show, true, playing(null, 'b', 'a'), 2, null)?.zone, 2);
  assert.equal(liveTarget(show, true, playing(null, 'b'), 0, null), null, 'a focused zone with nothing playing has no dials');
  assert.equal(liveTarget(show, true, playing(), null, null), null);
  assert.equal(liveTarget(show, true, playing('live', 'v'), 0, null), null, 'Live has no settings to dial');
  assert.equal(liveTarget(show, true, playing('live', 'v'), 1, null), null, 'nor does a video');
  assert.equal(liveTarget(show, true, playing('a'), null, { row: 0, zone: 1 })?.sourceId, 'src-a', 'a selected cell does not steer a show');
});

test('without a show the dials follow the selected cell', () => {
  const show = fixture();
  assert.equal(liveTarget(show, false, playing('a'), 0, null), null);
  const t = liveTarget(show, false, playing(), null, { row: 0, zone: 1 });
  assert.equal(t?.sourceId, 'src-b');
  assert.deepEqual(t?.layers.map(l => l.kind), ['meridian', 'surface'], 'one group of dials per layer');
  assert.equal(liveTarget(show, false, playing(), null, { row: 0, zone: 5 }), null, 'an empty cell');
});

test('live dials are the pinned settings that change without a restart, never a safety setting', () => {
  assert.deepEqual(liveDefinitions(createLayer('meridian')).map(d => d.key), DEFAULT_PINS.meridian);
  const restarts = macroDefinitions('surface').find(d => d.step >= 1)!;
  const layer = { ...createLayer('surface'), macros: { pins: ['warp', restarts.key, 'scale'] } };
  assert.deepEqual(liveDefinitions(layer).map(d => d.key), ['warp', 'scale']);
  const guarded = { ...createLayer('meridian'), macros: { pins: ['safetyFlashGuard', 'safetyRedLimit', 'macroSpeed'] } };
  assert.deepEqual(liveDefinitions(guarded).map(d => d.key), ['macroSpeed']);
  assert.deepEqual(liveDefinitions({ ...createLayer('oil'), macros: { pins: [] } }), []);
});
