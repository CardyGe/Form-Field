/** Instruments and effects on the tempo or the hits heard: where the picture's phase is taken, frame by frame. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { canClock, clockLink, clockOf, pulsesIn } from '../src/core/clocks';
import { LayerLinks, setLayerLink } from '../src/core/layer-links';
import { createLayer, createProject, validateProject } from '../src/core/project';
import { createShow } from '../src/map/show';
import { wallInputs } from '../src/map/messages';
import { RATES } from '../src/rack/units';
import type { Signals } from '../src/react/signals';
import type { Layer, LayerKind } from '../src/shared/types';

const TAU = Math.PI * 2, FPS = 60;
function project(layer: Layer) { const p = createProject(); p.layers = [layer]; return p; }
/** Pulses a device has made, 0 to 1 within each, at every frame: `signals` says what is heard then. */
function played(layer: Layer, device: string, seconds: number, signals: (t: number) => Signals | undefined, hold = (_t: number) => false) {
  const links = new LayerLinks(), p = project(layer), out: { t: number; at: number }[] = [];
  for (let f = 0; f < seconds * FPS; f++) {
    const t = f / FPS, phase = t / p.duration % 1 * TAU, by = links.apply(p, signals(t), t * 1000, phase, hold(t)).layers[0].clocks?.[device];
    out.push({ t, at: (((phase + (by ?? 0)) / TAU * pulsesIn(layer, device, clockOf(layer, device)!, p.duration).perLoop) % 1 + 1) % 1 });
  }
  return out;
}
const on = (kind: LayerKind, device: string, input: string, params = {}) => { const layer = createLayer(kind); Object.assign(layer.params, params); return setLayerLink(layer, `clock.${device}`, clockLink('c', device, input)); };
const near = (a: number, b: number) => Math.abs((a - b + 1.5) % 1 - 0.5);

test('on the tempo, a pulse falls on every beat, bar or half beat, whatever the loop and the number of pulses in it', () => {
  for (const [every, beats] of [[2, 0.5], [4, 1], [16, 4]]) for (const punchHits of [1, 7, 8]) {
    const layer = on('surface', 'punch', `tempo.every.${every}`, { punchAmount: 1, punchHits });
    for (const { t, at } of played(layer, 'punch', 12, t => { const b = t * 127 / 60; return { 'tempo.beat': Math.floor(b), 'tempo.phase': b % 1 }; })) assert.ok(near(at, t * 127 / 60 / beats % 1) < 1e-6, `${every}, ${punchHits} hits, ${t} s: ${at}`);
  }
});
test('on the kick, a pulse starts within two frames of each kick, however unevenly they come, and never without one', () => {
  const kicks = [1, 1.5, 2, 2.75, 3, 3.5, 5.5, 6], layer = on('surface', 'punch', 'kick.count', { punchAmount: 1, punchHits: 8 });
  const run = played(layer, 'punch', 9, t => ({ 'kick.count': kicks.filter(k => k <= t).length }));
  const starts = run.filter((f, i) => i > 0 && f.at < 0.1 && run[i - 1].at > 0.1).map(f => f.t);
  assert.equal(starts.length, kicks.length, `${starts}`);
  kicks.forEach((k, i) => assert.ok(starts[i] >= k && starts[i] - k <= 2.5 / FPS, `${k}: ${starts[i]}`));
});
test('with no hits for a while an instrument moves on with the loop, and with nothing heard at all it is the loop', () => {
  const layer = on('swarm', 'src', 'kick.count'), quiet = played(layer, 'src', 12, () => ({ 'kick.count': 3 }));
  assert.ok(new Set(quiet.filter(f => f.t > 4).map(f => f.at.toFixed(3))).size > 50, 'it moves');
  const p = project(layer), links = new LayerLinks();
  assert.equal(links.apply(p, {}, 0, 1).layers[0].clocks, undefined);
  assert.equal(links.apply(p, undefined, 20, 1).layers[0].clocks, undefined);
});
test('paused, nothing moves', () => {
  const layer = on('swarm', 'src', 'kick.count'), links = new LayerLinks(), p = project(layer), heard = (n: number) => ({ 'kick.count': n });
  links.apply(p, heard(0), 0, 1); links.apply(p, heard(1), 100, 1);
  const at = links.apply(p, heard(1), 120, 1).layers[0].clocks!.src;
  assert.equal(links.apply(p, heard(5), 500, 1, true).layers[0].clocks!.src, at);
});
test('the clock is saved with the layer, and is offered only where time can be moved', () => {
  const layer = on('surface', 'punch', 'tempo.every.16');
  assert.equal(clockOf(validateProject(project(layer)).layers[0], 'punch'), 'tempo.every.16');
  assert.ok(canClock(layer, 'src', [], RATES) && canClock(layer, 'punch', ['punchAmount', 'punchHits'], RATES));
  assert.ok(!canClock(layer, 'glow', ['glow'], RATES) && !canClock(layer, 'feedback', ['feedback'], RATES) && !canClock(createLayer('orbital'), 'src', [], RATES));
});

test('Map sends the wall the hits and the tempo a device keeps time with', () => {
  for (const input of ['kick.count', 'tempo.every.4']) {
    const show = createShow(), source = project(on('surface', 'punch', input, { punchAmount: 1 }));
    show.sources.push({ id: 's', kind: 'instrument', project: source, speed: 1, revision: 0, tempoSync: null });
    for (const signal of [input, 'tempo.beat', 'tempo.phase']) assert.ok(wallInputs(show, null).has(signal), signal);
  }
});

test('told in a show where the bar starts, a device on the bar slides to it and lands with the sliders', () => {
  const layer = on('surface', 'punch', 'tempo.every.16', { punchAmount: 1, punchHits: 8 }), out = played(layer, 'punch', 16, t => { const b = t * 2; return { 'tempo.beat': Math.floor(b), 'tempo.phase': b % 1, 'tempo.start': t < 6 ? 0 : 3 }; });
  for (let i = 1; i < out.length; i++) assert.ok(near(out[i].at, out[i - 1].at) < 0.02, `a jump at ${out[i].t}`);
  for (const { t, at } of out) if (t < 6 || t > 10) assert.ok(near(at, (t * 2 - (t < 6 ? 0 : 3) + 4) / 4 % 1) < 1e-6, `${t} s`);
});
