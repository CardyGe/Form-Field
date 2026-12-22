import test from 'node:test';
import assert from 'node:assert/strict';
import { builtInSound, tunnelFrame, TUNNEL_BANDS } from '../src/core/sound-tunnel';
import { SPECTRUM_BANDS, SpectrumGain, spectrumBands } from '../src/react/features';
import { SPECTRUM_INPUTS, TunnelAudio, usesTunnelAudio } from '../src/react/tunnel-audio';
import { acceptSignals, type Signals } from '../src/react/signals';
import { applyPreset, createLayer, createProject, PRESETS } from '../src/core/project';
import { createShow, validateShow } from '../src/map/show';
import { wallInputs } from '../src/map/messages';
import { showReacts } from '../src/ui/show-reacts';

const TAU = Math.PI * 2;

test('the built-in rhythm stays in range and closes the loop at every speed', () => {
  assert.equal(TUNNEL_BANDS, SPECTRUM_BANDS);
  for (const beats of [1, 5, 32]) for (const away of [0, 3.4, 47]) for (let b = 0; b < TUNNEL_BANDS; b++) {
    for (const phase of [0, 1.3, 4]) {
      const v = builtInSound(phase, beats, away, b);
      assert.ok(v >= 0 && v <= 1);
      assert.ok(Math.abs(v - builtInSound(phase + TAU, beats, away, b)) < 1e-9);
    }
  }
});

test('discs travel a whole number of places a loop, and keep their own number as they move up', () => {
  for (const look of PRESETS.filter(p => p.kind === 'soundtunnel')) {
    const { params } = applyPreset(createLayer('soundtunnel'), look.id), a = tunnelFrame(params, 0), b = tunnelFrame(params, TAU);
    assert.ok(Math.abs(a.slide - b.slide) < 1e-9 && Math.abs(a.yaw - b.yaw) < 1e-9 && Math.abs(a.tilt - b.tilt) < 1e-9, look.name);
    if (a.wrap) assert.equal(Math.abs((b.shift - a.shift) % a.wrap), 0);
  }
  const { params } = createLayer('soundtunnel');
  assert.deepEqual(tunnelFrame({ ...params, motion: 0 }, 2), tunnelFrame({ ...params, motion: 0 }, 5));
});

test('a tone lands in one place in the spectrum: low notes first, high notes last', () => {
  const rate = 48000, size = 2048;
  const loudest = (hz: number) => { const db = new Float32Array(size / 2).fill(-120); db[Math.round(hz / (rate / size))] = -10; const s = spectrumBands(db, rate, size); assert.equal(s.length, SPECTRUM_BANDS); return s.indexOf(Math.max(...s)); };
  assert.ok(loudest(60) < 4 && loudest(1000) > loudest(200) && loudest(9000) > 13);
  assert.ok(spectrumBands(new Float32Array(1024).fill(-Infinity), rate, size).every(v => v === 0));
});

test('live sound takes over, travels, and hands back to the built-in rhythm when the music stops', () => {
  const audio = new TunnelAudio(), quiet: Signals = Object.fromEntries(SPECTRUM_INPUTS.map(k => [k, 0])), loud = { ...quiet, 'audio.band.2': 1 };
  assert.ok(acceptSignals(loud));
  let now = 0;
  const run = (signals: Signals, seconds: number) => { for (let i = 0; i < seconds * 60; i++) audio.advance(signals, now += 1000 / 60); };
  run(quiet, 1); assert.ok(audio.mix < .01);
  run(loud, .5); run(quiet, 1);
  assert.ok(audio.mix > .9);
  assert.ok(audio.at(1.1, 2) > .9 && audio.at(0, 2) < .05 && audio.at(1.1, 9) === 0);
  run(quiet, 6); assert.ok(audio.mix < .05);
  audio.advance({ 'audio.band.2': NaN }, now + 1e9); assert.ok(Number.isFinite(audio.at(0, 2)));
});

test('only a visible layer that responds to sound asks for it', () => {
  const layer = createLayer('soundtunnel');
  assert.equal(usesTunnelAudio(layer), true);
  assert.equal(usesTunnelAudio({ ...layer, visible: false }), false);
  assert.equal(usesTunnelAudio({ ...layer, params: { ...layer.params, soundReact: 0 } }), false);
  assert.equal(usesTunnelAudio(createLayer('rings')), false);
});

test('Map and Perform send the wall the spectrum only for a show that plays Sound Tunnel', () => {
  const show = (kind: 'soundtunnel' | 'rings') => validateShow(JSON.parse(JSON.stringify({ ...createShow(), sources: [{ id: 's', kind: 'instrument', speed: 1, revision: 0, project: { ...createProject(), layers: [createLayer(kind)] } }],
    shapes: [{ id: 'a', name: 'a', points: [{ x: .1, y: .1 }, { x: .3, y: .1 }, { x: .3, y: .3 }, { x: .1, y: .3 }], colour: '#ff0000', visible: true, locked: false, sourceId: 's' }] }))).show;
  for (const perform of [false, true]) {
    assert.ok(SPECTRUM_INPUTS.every(k => wallInputs(show('soundtunnel'), null, perform).has(k)));
    assert.ok(!SPECTRUM_INPUTS.some(k => wallInputs(show('rings'), null, perform).has(k)));
  }
  assert.equal(showReacts(show('soundtunnel')), true);
  assert.equal(showReacts(show('rings')), false);
});

test('hi-hats show beside a kick a hundred times louder in the bass, but faint noise is not drawn as music', () => {
  const gain = new SpectrumGain(), bands = new Array(SPECTRUM_BANDS).fill(0);
  bands[1] = 1; bands[14] = .03; bands[8] = .0005;
  const out = gain.update(bands, 1 / 60);
  assert.equal(out[1], 1); assert.ok(out[14] > .4 && out[8] < .05);
  assert.ok(new SpectrumGain().update(new Array(SPECTRUM_BANDS).fill(1e-5), 1 / 60).every(v => v < .15));
  assert.ok(gain.update(new Array(SPECTRUM_BANDS).fill(NaN), 1 / 60).every(v => v === 0));
});

test('Journey ends inside the tunnel looking straight down it, and starts and ends outside', () => {
  const params = { ...createLayer('soundtunnel').params, soundJourney: 1, soundSwing: 0 }, half = tunnelFrame(params, Math.PI), start = tunnelFrame(params, 0);
  assert.ok(Math.abs(half.yaw) < 1e-9 && Math.abs(half.distance) < 1e-9);
  assert.ok(start.distance > 2 && start.yaw > .5);
});
