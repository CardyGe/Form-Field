// Meridian (from main) and Perform together: shows saved by either branch open, and the wall hears what both need.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPerformanceSet } from '../src/perform/set';
import { createShow, validateShow, validateWireShow, type CurvePoint } from '../src/map/show';
import { toWire, wallInputs } from '../src/map/messages';
import { applyPreset, createLayer, createProject } from '../src/core/project';
import { isPerformMessage, PERFORM_WALL_MESSAGES } from '../src/perform/wall-perform';
import { applyMapMessage, initialWall } from '../src/map/wall';

test("Meridian's performanceReset and installation messages are not Perform's, so the wall passes them on to Meridian", () => {
  assert.equal(isPerformMessage('performanceReset'), false);
  assert.equal(isPerformMessage('installation'), false);
  for (const kind of ['performStart', 'performEnd', 'performArm', 'performLaunch', 'performCancel', 'performValues']) assert.ok(isPerformMessage(kind), kind);
  assert.equal(PERFORM_WALL_MESSAGES.size, 6);
  // Neither touches the wall's Perform state, during a show or not.
  const wall = initialWall();
  assert.equal(applyMapMessage(wall, { type: 'performanceReset' }), wall);
  assert.equal(applyMapMessage(wall, { type: 'installation', autopilot: true, everyBeats: 32 }), wall);
});

const sq = (x0: number, y0: number, x1: number, y1: number): CurvePoint[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const meridianProject = (flashGuard = 1) => { const p = createProject(); const l = createLayer('meridian'); l.params.safetyFlashGuard = flashGuard; p.layers = [l]; return p; };
const reliefProject = () => { const p = createProject(); p.layers = [applyPreset(createLayer('relief'), 'porcelain-shutters')]; return p; };
const source = (id: string, project = reliefProject()) => ({ id, kind: 'instrument', project, speed: 1, revision: 0 });
const shape = (id: string, sourceId: string | null) => ({ id, name: id, points: sq(.1, .1, .3, .3), colour: '#ff0000', visible: true, locked: false, sourceId });
const clip = (id: string, sourceId: string) => ({ id, name: id, sourceId, hueOffset: 0, blend: null, audioBand: 'bass' });
// Round trip through a file, as the app writes it.
const asFile = (value: unknown) => JSON.parse(JSON.stringify(value));

test('a show saved by main (version 8) with a Meridian source opens as version 9 with every Meridian setting and an empty set', () => {
  const project = meridianProject();
  const raw = asFile({ format: 'formshow', version: 8, stage: { width: 1920, height: 1080 }, shapes: [shape('sh', 'm')], sources: [source('m', project)] });
  const { show, repaired } = validateShow(raw);
  assert.equal(repaired, false);
  assert.equal(show.version, 9);
  assert.deepEqual(show.performance, createPerformanceSet());
  const layer = show.sources[0].project.layers[0];
  assert.equal(layer.kind, 'meridian');
  assert.deepEqual(layer.params, asFile(project.layers[0]).params);
  // The wall is told to limit before the compositions arrive, as on main.
  assert.equal(toWire(show).guardWall, true);
});

test('a version 9 Perform show whose only Meridian source plays in a clip keeps it, and the wall is guarded and hears the music', () => {
  const raw = asFile({ ...createShow(), shapes: [shape('sh', 'r')], sources: [source('r'), source('m', meridianProject())],
    performance: { ...createPerformanceSet(), clips: [clip('c1', 'm')] } });
  const { show, repaired } = validateShow(raw);
  assert.equal(repaired, false);
  assert.deepEqual(show.sources.map(s => s.id), ['r', 'm']);
  assert.deepEqual(show.performance.clips.map(c => c.sourceId), ['m']);
  const wire = asFile(toWire(show));
  assert.equal(wire.guardWall, true);
  assert.deepEqual(wire.clipSourceIds, ['m']);
  const read = validateWireShow(wire);
  assert.equal(read.guardWall, true);
  assert.deepEqual(read.clipSourceIds, ['m']);
  // During a show the service sends only what wallInputs names: Meridian's sound and tempo source are among them.
  const inputs = wallInputs(show, null, true);
  for (const input of ['audio.bass', 'beat.pulse', 'tempo.bpm', 'tempo.external']) assert.ok(inputs.has(input), input);
});

test('a show with no Meridian is unguarded on the wire and its wall inputs are as Perform sends them', () => {
  const show = validateShow(asFile({ ...createShow(), shapes: [shape('sh', 'r')], sources: [source('r')], performance: { ...createPerformanceSet(), clips: [clip('c1', 'r')] } })).show;
  const wire = asFile(toWire(show));
  assert.equal('guardWall' in wire, false);
  assert.equal(validateWireShow(wire).guardWall, undefined);
  assert.deepEqual([...wallInputs(show, null, true)].sort(), ['tempo.beat', 'tempo.bpm', 'tempo.phase', 'tempo.start']);
});

test('a wire show from an older wall message (version 8, no clip list) is still read, keeping its guard', () => {
  const show = validateShow(asFile({ ...createShow(), shapes: [shape('sh', 'm')], sources: [source('m', meridianProject())] })).show;
  const wire = asFile(toWire(show));
  delete wire.clipSourceIds; wire.version = 8;
  const read = validateWireShow(wire);
  assert.equal(read.guardWall, true);
  assert.deepEqual(read.clipSourceIds, []);
  assert.deepEqual(read.sources.map(s => s.id), ['m']);
});

test('a Meridian look the library only keeps never guards the wall, and the status line reads the same played looks', async () => {
  const { showGuardPolicy } = await import('../src/map/messages');
  const { show, repaired } = validateShow(asFile({ ...createShow(), shapes: [shape('sh', 'r')], sources: [source('r'), source('m', meridianProject())], kept: ['m'] }));
  assert.equal(repaired, false);
  assert.deepEqual(show.sources.map(s => s.id), ['r', 'm'], 'the kept look stays in the show');
  assert.equal('guardWall' in asFile(toWire(show)), false, 'an unplayed guarded look does not guard the wall');
  assert.deepEqual({ present: showGuardPolicy(show).present, on: showGuardPolicy(show).on }, { present: false, on: false });
  // A shape starts playing it: the next show message guards the wall, and the status line says so.
  const played = validateShow(asFile({ ...show, shapes: [...show.shapes, shape('sh2', 'm')] })).show;
  assert.equal(toWire(played).guardWall, true);
  assert.equal(showGuardPolicy(played).on, true);
  // Played only by a Perform clip counts too.
  const clipped = validateShow(asFile({ ...show, performance: { ...createPerformanceSet(), clips: [clip('c1', 'm')] } })).show;
  assert.deepEqual(clipped.performance.clips.map(c => c.sourceId), ['m']);
  assert.equal(toWire(clipped).guardWall, true);
  assert.equal(showGuardPolicy(clipped).on, true);
  // What the preview wall filters its looks with, as behaviour: the kept look is not played; a shape or a clip plays it.
  const { playedBy } = await import('../src/map/show');
  assert.deepEqual(show.sources.filter(s => playedBy(show, s.id)).map(s => s.id), ['r']);
  assert.equal(playedBy(played, 'm'), true);
  assert.equal(playedBy(clipped, 'm'), true);
  // Map's footer, Perform's status line and Map's own preview of the wall all read the played looks only. Their wiring inside
  // the panels is checked on the source: rendering MapPanel and PerformPanel needs WebGL and the whole app.
  const { readFileSync } = await import('node:fs');
  for (const file of ['src/ui/MapPanel.tsx', 'src/ui/PerformPanel.tsx']) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(/showGuardPolicy\(map\.show\)/.test(text), `${file} uses the played looks`);
    assert.ok(!/wallGuardPolicy\(/.test(text), `${file} never reads every look in the show`);
  }
  assert.ok(/local\.setShow\(picture, new Map\(picture\.sources\.filter\(s => playedBy\(picture, s\.id\)\)/.test(readFileSync(new URL('../src/ui/MapPanel.tsx', import.meta.url), 'utf8')), 'the preview wall gets only played looks');
});
