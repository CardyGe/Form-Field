import test from 'node:test';
import assert from 'node:assert/strict';
import { createShow, LIVE_SOURCE_ID, shapeExtras } from '../src/map/show';
import { createLayer, createProject } from '../src/core/project';
import { wallInputs } from '../src/map/messages';
import { defaultLiveSettings } from '../src/live/settings';
import { showReacts } from '../src/ui/show-reacts';
import { CELL_AUDIO_SOURCES } from '../src/core/graphics';
import { usesTileLightAudio } from '../src/react/tile-light';
import { MapMidiPickup, mapMidiBindings } from '../src/map/midimix';
import { ReactivityEngine, loadPrefs } from '../src/react/engine';

test('Smoke Cloud and Packed Tiles request their sound signals on the wall and start the engine', () => {
  for (const kind of ['smokecloud', 'graphic'] as const) {
    const show = createShow(), layer = createLayer(kind);
    if (kind === 'graphic') {
      // Find the existing cell-wave variant without coupling this test to its numeric index.
      let found = false;
      for (let style = 0; style < 20 && !found; style++) for (let variant = 0; variant < 20 && !found; variant++) {
        Object.assign(layer.params, { style, variant, cellAudioAmount: 1 });
        found = usesTileLightAudio(layer);
      }
      assert.ok(found);
    }
    const project = createProject(); project.layers = [layer];
    show.sources.push({ id: 's', kind: 'instrument', project, speed: 1, revision: 0, tempoSync: null });
    assert.ok(showReacts(show));
    const inputs = wallInputs(show, null);
    const wanted = kind === 'graphic' ? CELL_AUDIO_SOURCES.map(s => s.signal) : ['audio.bass', 'audio.highs', 'beat.count', 'beat.pulse'];
    for (const signal of wanted) assert.ok(inputs.has(signal), signal);
  }
});

test('Live Meridian requests music only while a shape plays it with music enabled', () => {
  const show = createShow(), live = defaultLiveSettings(); live.look = 'meridian'; live.meridian.liveMusic = 1;
  assert.ok(!wallInputs(show, live).has('audio.bass'));
  show.shapes.push({ id: 'a', name: 'a', colour: '#ffffff', visible: true, locked: false, ...shapeExtras(), points: [], sourceId: LIVE_SOURCE_ID });
  assert.ok(wallInputs(show, live).has('audio.bass'));
  assert.ok(wallInputs(show, live).has('tempo.external'));
  live.meridian.liveMusic = 0;
  assert.ok(!wallInputs(show, live).has('audio.bass'));
});

test('pickup returns from the floating point maximum without sticking', () => {
  const binding = { ...mapMidiBindings(createShow(), 'a', null, 0)[0], min: .1, max: 1.8, step: .01 };
  const pickup = new MapMidiPickup();
  pickup.move(binding, 0, .1);
  const maximum = pickup.move(binding, 1, .1)!;
  assert.equal(maximum, 1.8);
  assert.ok(pickup.move(binding, .9, maximum)! < maximum);
});

test('MIDI tempo enables MIDI for saved preferences and a new choice; disconnected audio retries only while listening', async () => {
  const saved = new Map([['reactivity', JSON.stringify({ tempo: 'midi', midi: false, audioDevice: 'saved' })]]);
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => saved.set(key, value) }, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} });
  const devices = new EventTarget();
  Object.assign(devices, { enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'saved' }] });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: devices } });
  assert.equal(loadPrefs().midi, true);
  const engine = new ReactivityEngine();
  let midiStarts = 0, audioStarts = 0;
  engine.midi.start = async () => { midiStarts++; };
  engine.audio.start = async () => { audioStarts++; engine.audio.status = { state: 'on', label: 'saved' }; };
  engine.setPrefs({ tempo: 'midi' });
  assert.equal(midiStarts, 1);
  engine.audio.status = { state: 'lost' };
  const off = engine.subscribe(() => {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audioStarts, 1);
  engine.audio.status = { state: 'missing' };
  devices.dispatchEvent(new Event('devicechange'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audioStarts, 2);
  off();
  engine.audio.status = { state: 'lost' };
  devices.dispatchEvent(new Event('devicechange'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audioStarts, 2);
});
