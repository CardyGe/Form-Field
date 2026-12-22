import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { CAMERA_FAILED, LiveSource } from '../src/live/source';
import { defaultLiveSettings, MERIDIAN_LIVE_MOVES, readSavedLive, type LiveSettings } from '../src/live/settings';
import { LiveLookControls } from '../src/ui/LiveLookControls';

/** A machine with these cameras plugged in; `plug` changes them as macOS does, and `fail` makes opening fail. */
function machine(...ids: string[]) {
  const changed = new Set<() => unknown>(), opened: string[] = [];
  let tracks: { id: string; ended: () => void }[] = [];
  const m = { fail: '', opened, listeners: changed,
    async plug(...next: string[]) {
      ids = next;
      for (const t of tracks.filter(t => !ids.includes(t.id))) t.ended();
      tracks = tracks.filter(t => ids.includes(t.id));
      await Promise.all([...changed].map(run => run()));
    } };
  const error = (name: string) => Object.assign(new Error(name), { name });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
    addEventListener: (_: string, run: () => unknown) => changed.add(run), removeEventListener: (_: string, run: () => unknown) => changed.delete(run),
    enumerateDevices: async () => ids.map(deviceId => ({ kind: 'videoinput', deviceId, label: deviceId })),
    getUserMedia: async ({ video }: { video: { deviceId?: { exact: string } } }) => {
      if (m.fail) throw error(m.fail);
      const wanted = video.deviceId?.exact, id = wanted ?? ids[0];
      if (!id) throw error('NotFoundError');
      if (!ids.includes(id)) throw error('OverconstrainedError');
      opened.push(id);
      const track = { label: id, stop() {}, getSettings: () => ({ deviceId: id }), addEventListener: (_: string, ended: () => void) => tracks.push({ id, ended }) };
      return { getTracks: () => [track], getVideoTracks: () => [track] };
    } } } });
  (globalThis as { document?: unknown }).document = { createElement: () => ({ play: async () => {}, pause() {}, load() {}, removeAttribute() {}, requestVideoFrameCallback() {}, videoWidth: 1280, videoHeight: 720 }) };
  return m;
}
const source = () => { const s = new LiveSource(), seen: string[] = []; s.onState = state => seen.push(state.status); return { s, now: () => seen[seen.length - 1] }; };

test('a camera that drops out comes back by itself, and no other camera takes its place', async () => {
  const m = machine('front', 'desk'), { s, now } = source();
  await s.openCamera(null);
  await m.plug('desk');
  assert.equal(now(), 'lost');
  assert.deepEqual(m.opened, ['front']);
  await m.plug('desk', 'front');
  assert.equal(now(), 'running'); assert.deepEqual(m.opened, ['front', 'front']);
  assert.equal(m.listeners.size, 0);
});

test('with no camera, or one that would not open, the next one connected is opened', async () => {
  const m = machine(), { s, now } = source();
  await s.openCamera('saved');
  assert.equal(now(), 'none');
  await m.plug('other');
  assert.equal(now(), 'running');
  m.fail = 'NotReadableError';
  await s.openCamera(null);
  assert.equal(now(), 'error');
  m.fail = '';
  await m.plug('other');
  assert.equal(now(), 'running');
});

test('a camera closed on purpose stays closed when devices change', async () => {
  const m = machine('front'), { s, now } = source();
  await s.openCamera(null); await m.plug(); s.close(); await m.plug('front');
  assert.equal(now(), 'idle'); assert.deepEqual(m.opened, ['front']); assert.equal(m.listeners.size, 0);
});

test('a camera that cannot be opened says what to do, not an error name', async () => {
  const m = machine('front'), s = new LiveSource(); let message = '';
  s.onState = state => { if (state.status === 'error') message = state.message; };
  m.fail = 'NotReadableError';
  await s.openCamera(null);
  assert.equal(message, CAMERA_FAILED);
  s.close();
});

test('a Meridian move saved while held is let go when the settings are opened again', () => {
  const s = defaultLiveSettings(); s.meridian.moveHold = 1; s.meridian.macroHeat = .7;
  const opened = readSavedLive(s);
  for (const key of MERIDIAN_LIVE_MOVES) assert.equal(opened.meridian[key], 0, key);
  assert.equal(opened.meridian.macroHeat, .7);
});

test('Kaleidoscope shows its own controls, each with a link and a value, and none of Paint’s', () => {
  const named = (k: Partial<LiveSettings['kaleidoscope']>) => {
    const d = defaultLiveSettings(), s: LiveSettings = { ...d, look: 'kaleidoscope', kaleidoscope: { ...d.kaleidoscope, ...k } };
    const html = renderToString(createElement(LiveLookControls, { s, update() {}, onClear() {}, reactFor: (target: string) => ({ target, linked: 0, engine: null, onStart() {}, onAdd() {}, onStop() {} }) }));
    return { names: [...html.matchAll(/type="range"/g)].length, has: (label: string) => html.includes(`aria-label="${label}"`), links: (html.match(/class="react-to[" ]/g) ?? []).length };
  };
  const rosette = named({}), tiled = named({ group: 4 }), spiral = named({ spiral: true });
  assert.ok(rosette.has('Symmetry') && rosette.has('Mirrors') && rosette.has('Mirrors value') && rosette.has('Spin') && !rosette.has('Movement response'));
  assert.ok(tiled.has('Repeat size') && !tiled.has('Mirrors'));
  assert.ok(spiral.has('Spiral') && spiral.has('Zoom') && !spiral.has('Symmetry'));
  for (const look of [rosette, tiled, spiral]) { assert.equal(look.names, 2); assert.equal(look.links, 2); }
});
