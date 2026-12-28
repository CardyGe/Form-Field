/** Every look and effect that listens to sound in Create hears the same on the wall: what each one really reads is among what the wall is sent. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createLayer, createProject, PRESETS } from '../src/core/project';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { defaultLiveSettings } from '../src/live/settings';
import { presetComposition } from '../src/map/editor';
import { wallInputs } from '../src/map/messages';
import { createShow, LIVE_SOURCE_ID, type ShowDocument } from '../src/map/show';
import { Conductor } from '../src/meridian/conductor';
import { EmberSmokeAudio, usesEmberSmokeAudio } from '../src/react/ember-smoke';
import type { Signals } from '../src/react/signals';
import { TileLightAudio, usesTileLightAudio } from '../src/react/tile-light';
import { TunnelAudio, usesTunnelAudio } from '../src/react/tunnel-audio';
import type { LayerKind, Project } from '../src/shared/types';
import { showReacts } from '../src/ui/show-reacts';

/** Signals that note which of them are read. */
function recorder() {
  const read = new Set<string>();
  let beat = 0;
  const signals = new Proxy({} as Signals, { get: (_, key) => { read.add(String(key)); return key === 'beat.count' ? ++beat : 0.5; } });
  return { read, signals };
}
const hearMeridian = (signals: Signals) => { const c = new Conductor(); for (let i = 0; i < 3; i++) c.update({ dt: 1 / 60, signals, params: {}, externalTempo: signals['tempo.external'] === 1 }); };
/** The readers StudioRenderer runs for a composition, by its own rules. */
function heardBy(project: Project): Set<string> {
  const { read, signals } = recorder(), { layers } = project;
  for (let now = 0; now < 100; now += 16) {
    if (layers.some(usesEmberSmokeAudio)) { const ember = new EmberSmokeAudio(); ember.advance(signals, now); ember.advance(signals, now + 16); }
    if (layers.some(usesTileLightAudio)) new TileLightAudio().advance(signals, now);
    if (layers.some(usesTunnelAudio)) new TunnelAudio().advance(signals, now);
  }
  if (layers.some(l => l.visible && l.kind === 'meridian')) hearMeridian(signals);
  return read;
}
const showWith = (project: Project): ShowDocument => ({ ...createShow(), sources: [{ id: 's', kind: 'instrument', project, speed: 1, revision: 0, tempoSync: null }] });

test('every instrument kind and preset gets on the wall all the sound it reads', () => {
  const listening = new Set<string>();
  const projects: [string, Project][] = [
    ...(Object.keys(DEFAULT_PINS) as LayerKind[]).map(kind => [kind, { ...createProject(), layers: [createLayer(kind)] }] as [string, Project]),
    // Packed Tiles listens only once its Audio highlight is turned up, which no preset does.
    ...[4, 5, 6].map(variant => { const layer = createLayer('graphic'); layer.params = { ...layer.params, style: 2, variant, cellAudioAmount: 1 }; return [`tiles ${variant}`, { ...createProject(), layers: [layer] }] as [string, Project]; }),
    ...PRESETS.flatMap(p => { const project = presetComposition(p.id, 7); return project ? [[p.id, project as Project] as [string, Project]] : []; }),
  ];
  assert.ok(projects.length > 100, `${projects.length} looks`);
  for (const [name, project] of projects) {
    const read = heardBy(project), sent = wallInputs(showWith(project), null, true);
    if (!read.size) continue;
    for (const l of project.layers) listening.add(l.kind);
    assert.deepEqual([...read].filter(k => !sent.has(k)), [], `${name} is not sent all it reads`);
    assert.ok(showReacts(showWith(project)), `${name}: Map does not listen for it`);
  }
  for (const kind of ['scope', 'smokecloud', 'graphic', 'soundtunnel', 'meridian']) assert.ok(listening.has(kind), `${kind} never listened`);
});

test('Live Meridian gets on the wall all the sound it reads, while Live is in the show', () => {
  const live = { ...defaultLiveSettings(), look: 'meridian' as const }, { read, signals } = recorder();
  live.meridian = { ...live.meridian, liveMusic: 1 };
  hearMeridian(signals);
  const show = createShow();
  show.performance.clips = [{ id: 'c', name: 'Live', sourceId: LIVE_SOURCE_ID, hueOffset: 0, blend: null, audioBand: 'level' }];
  const sent = wallInputs(show, live, true);
  assert.deepEqual([...read].filter(k => !sent.has(k)), []);
});

test('a library look that listens gets its sound on the wall, and only while it uses it', () => {
  const show = createShow(), live = defaultLiveSettings();
  show.performance.clips = [{ id: 'c', name: 'Live', sourceId: LIVE_SOURCE_ID, hueOffset: 0, blend: null, audioBand: 'level' }];
  for (const [look, file] of [['strings', 'Strings'], ['pool', 'Pool'], ['statue', 'Statue'], ['scan', 'Scan'], ['corridor', 'Corridor'], ['voxels', 'Voxels'], ['net', 'Net'], ['bender', 'Bender']] as const) {
    const read = [...readFileSync(`src/live/${file}.ts`, 'utf8').matchAll(/signals\['([a-z.]+)'\]/g)].map(m => m[1]), sent = wallInputs(show, { ...live, look, bender: { ...live.bender, room: 1 } });
    assert.ok(read.length); assert.deepEqual(read.filter(k => !sent.has(k)), [], look);
  }
  assert.ok(!wallInputs(show, { ...live, look: 'strings', strings: { ...live.strings, sound: 0 } }).has('audio.bass'));
  for (const off of [{ look: 'statue', statue: { ...live.statue, jump: 0 } }, { look: 'scan', scan: { ...live.scan, beat: 0 } }, { look: 'bender', bender: { ...live.bender, room: 0 } }] as const)
    assert.ok(!wallInputs(show, { ...live, ...off }).has('beat.pulse'), off.look);
});

test('no other drawing code reads the sound itself, so the list above is whole', () => {
  const readers = ['rendering', 'meridian', 'live', 'core', 'map'].flatMap(dir => readdirSync(`src/${dir}`).filter(f => f.endsWith('.ts')).map(f => `src/${dir}/${f}`))
    .filter(f => /signals\??\.?\[['"](audio|beat)\./.test(readFileSync(f, 'utf8')));
  assert.deepEqual(readers.sort(), ['src/live/Bender.ts', 'src/live/Corridor.ts', 'src/live/Meridian.ts', 'src/live/Net.ts', 'src/live/Pool.ts', 'src/live/Scan.ts', 'src/live/Statue.ts', 'src/live/Strings.ts', 'src/live/Voxels.ts', 'src/meridian/conductor.ts', 'src/rendering/StudioRenderer.ts']);
});
