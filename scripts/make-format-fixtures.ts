// Writes the frozen saved-format fixtures in tests/fixtures/formats. Run once; the output is committed and never regenerated,
// so the fixtures keep recording how files saved by earlier versions look.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPreset, createLayer, createProject } from '../src/core/project';
import { createPerformanceSet } from '../src/perform/set';
import { defaultLiveSettings } from '../src/live/settings';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'fixtures', 'formats');
mkdirSync(out, { recursive: true });
const write = (name: string, value: unknown) => writeFileSync(join(out, name), JSON.stringify(value, null, 2) + '\n');

// Studio v1: built as tests/core.test.ts builds legacy projects, with later-added parameters absent.
const v1 = createProject();
v1.layers = [createLayer('sculpture'), createLayer('surface')];
delete v1.layers[0].params.opening; delete v1.layers[0].params.twist;
delete v1.layers[1].params.roundness; delete v1.layers[1].params.relief;
write('studio-v1.formfield', v1);

// Studio v2: schemaVersion 2 with a current preset layer on top of a plain one.
const v2 = createProject();
v2.schemaVersion = 2;
v2.layers = [createLayer('sculpture'), applyPreset(createLayer('relief'), 'porcelain-shutters')];
write('studio-v2.formfield', v2);

// Map show helpers, copying the shapes of tests/map-show.test.ts.
const sq = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const tri = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.5, y: 0.9 }];
const shape = (over: Record<string, unknown> = {}) => ({ id: 'a', name: 'A', points: tri, colour: '#ff0000', visible: true, locked: false, ...over });
const stage = { width: 1920, height: 1080 };
const composition = (preset: string) => { const p = createProject(); p.layers = [applyPreset(createLayer('relief'), preset)]; return p; };

// Show v1: shapes only.
write('show-v1.formshow', { format: 'formshow', version: 1, stage, shapes: [shape(), shape({ id: 'b', name: 'B', points: sq(.2, .2, .6, .6), colour: '#00aaff', locked: true })] });

// Show v5: sources, groups, a photo-less stage, scenes with a fade, a link and a trigger.
const sceneState = (sourceId: string | null) => ({ sourceId, fill: 'colour', placement: { kind: 'fit', zoom: 1, offset: { x: 0, y: 0 }, turn: 0, pin: null }, brightness: 1, tint: '#ffffff', softEdge: 0, border: { width: 0, colour: 'shape', glow: 0 }, visible: true, blocker: false });
write('show-v5.formshow', {
  format: 'formshow', version: 5, stage,
  shapes: [shape({ sourceId: 'inst-a', groupId: 'g1' }), shape({ id: 'b', name: 'B', points: sq(.2, .2, .6, .6), colour: '#00aaff', groupId: 'g1' })],
  sources: [{ id: 'inst-a', kind: 'instrument', project: composition('porcelain-shutters'), speed: 1, revision: 0 }],
  groups: [{ id: 'g1', name: 'Group', visible: true, locked: false }], photo: null, stageCorners: null,
  scenes: [{ id: 's1', name: 'Scene 1', fadeSeconds: 3, shapes: { a: sceneState('inst-a'), b: sceneState(null) } }], sceneId: 's1', sceneFade: 4,
  links: [{ id: 'l1', input: 'audio.bass', target: 'shape.a.brightness', mode: 'modulate', amount: 1, low: 0, high: 1, attackMs: 10, releaseMs: 100, on: true, name: 'Bass to A' }],
  triggers: [],
});

// Show v9: three shapes, one group, two instruments, one video, Perform (two zones, two scenes, three clips), Live in one shape.
const perf = createPerformanceSet();
perf.zones[0].target = { kind: 'group', id: 'g1' };
perf.zones[1].target = { kind: 'shape', id: 'c' };
perf.clips = [
  { id: 'clip-1', name: 'Shutters', sourceId: 'inst-a', hueOffset: 0, blend: null, audioBand: 'bass' },
  { id: 'clip-2', name: 'Video', sourceId: 'video-1', hueOffset: 90, blend: { kind: 'dip', bars: 2 }, audioBand: 'mid' },
  { id: 'clip-3', name: 'Live', sourceId: 'live', hueOffset: 0, blend: null, audioBand: 'level' },
];
const cells = (...c: (string | null)[]) => [...c, ...Array.from({ length: 8 - c.length }, () => null)];
perf.scenes = [
  { id: 'ps1', name: 'Open', cells: cells('clip-1', 'clip-3'), includeProtected: false, follow: { afterBars: 8, to: 'next' } },
  { id: 'ps2', name: 'Drop', cells: cells('clip-2', 'clip-1'), includeProtected: false, follow: null },
];
perf.launchQuantize = '2bar';
write('show-v9.formshow', {
  format: 'formshow', version: 9, stage,
  shapes: [
    shape({ sourceId: 'inst-a', groupId: 'g1' }),
    shape({ id: 'b', name: 'B', points: sq(.2, .2, .6, .6), colour: '#00aaff', sourceId: 'inst-b', groupId: 'g1' }),
    shape({ id: 'c', name: 'C', points: sq(.5, .5, .9, .9), colour: '#22cc66', sourceId: 'live' }),
  ],
  sources: [
    { id: 'inst-a', kind: 'instrument', project: composition('porcelain-shutters'), speed: 1, revision: 0 },
    { id: 'inst-b', kind: 'instrument', project: composition('porcelain-shutters'), speed: 2, revision: 1, tempoSync: 4 },
  ],
  groups: [{ id: 'g1', name: 'Group', visible: true, locked: false }], photo: null, stageCorners: null,
  videos: [{ id: 'video-1', path: '/clips/loop.mp4', name: 'loop.mp4', speed: 1, tempoSync: null }],
  scenes: [], sceneId: null, sceneFade: 2, links: [], triggers: [], performance: perf,
});

// Live settings: the current defaults with the Smoke look.
write('live-settings.json', { ...defaultLiveSettings(), look: 'smoke' });
console.log(`Wrote fixtures to ${out}`);
