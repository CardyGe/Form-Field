// A dial ridden on a look that holds pictures changes its composition every frame, and each composition message copies
// the pictures. Such a look reaches the wall at most every PICTURE_SEND_MS, its latest revision always last; a look
// without pictures goes at once, as before.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createShow } from '../src/map/show';
import { initialMapState, mapReducer } from '../src/map/state';
import { PRESETS } from '../src/core/project';

type Sent = { type: string; id?: string; revision?: number };
const sent: Sent[] = [];
let outputChanged: (open: boolean) => void = () => {};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = { studio: { onBeforeClose: () => () => {}, map: {
  send: (m: Sent) => { sent.push(m); },
  onOutputChanged: (fn: typeof outputChanged) => { outputChanged = fn; return () => {}; },
  onState: () => () => {}, saveAutosave: async () => {}, loadAutosave: async () => null,
} } };
globals.requestAnimationFrame = () => 0;

const { currentShow, mapSessionForTest, PICTURE_SEND_MS } = await import('../src/ui/useMap');
const { acceptMapMessage } = await import('../src/map/messages');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const step = (action: object) => mapSessionForTest.step({ type: 'edit', action } as Parameters<typeof mapSessionForTest.step>[0]);
const deliver = (messages: object[]) => { for (const m of messages) if (acceptMapMessage(m)) (globals.window as { studio: { map: { send: (m: object) => void } } }).studio.map.send(m); };
const sources = (id: string) => sent.filter(m => m.type === 'source' && m.id === id);
// The autosave's timer (half a second) runs out before the mock goes: a handle left over from one mock would be cleared in the next.
const settle = () => { mock.timers.tick(1000); mock.timers.reset(); };
const revision = (id: string) => currentShow().sources.find(s => s.id === id)!.revision;

function setUp(): void {
  mapSessionForTest.load(mapReducer(initialMapState(createShow()), { type: 'load', show: createShow() }));
  step({ type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#ffffff' });
  step({ type: 'addRectangle', id: 'b', a: { x: .5, y: .5 }, b: { x: .8, y: .8 }, colour: '#ffffff' });
  step({ type: 'setContent', shapeId: 'a', content: { kind: 'image', sourceId: 'pic', image: { name: 'p', dataUrl: PNG, width: 1, height: 1 } } });
  step({ type: 'setContent', shapeId: 'b', content: { kind: 'preset', presetId: PRESETS[0].id, sourceId: 'plain', seed: 1 } });
  assert.deepEqual(currentShow().sources.map(s => s.id).sort(), ['pic', 'plain']);
  outputChanged(true);
  mapSessionForTest.sendSources(deliver);
  sent.length = 0;
}

test('a burst of dial moves on a look with pictures sends at most one each PICTURE_SEND_MS, and the last always', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  try {
    setUp();
    // Two seconds of a dial turned every frame.
    for (let i = 0; i < 120; i++) {
      step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: i + 1 } });
      mapSessionForTest.sendSources(deliver);
      mock.timers.tick(16);
    }
    mock.timers.tick(PICTURE_SEND_MS);
    const pictures = sources('pic');
    assert.ok(pictures.length >= 15 && pictures.length <= 21, `${pictures.length} sends in two seconds`);
    assert.equal(pictures.at(-1)!.revision, revision('pic'), 'the final dial position reached the wall');
    assert.deepEqual(pictures.map(m => m.revision), [...pictures.map(m => m.revision!)].sort((x, y) => x - y), 'never an older revision after a newer');
    const before = sent.length;
    mock.timers.tick(1000);
    assert.equal(sent.length, before, 'nothing more once the wall has the latest');
  } finally { settle(); }
});

test('a look without pictures still goes at every move', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 2_000_000 });
  try {
    setUp();
    for (let i = 0; i < 10; i++) {
      step({ type: 'setSourceLayer', sourceId: 'plain', layer: 0, params: { seed: i + 1 } });
      mapSessionForTest.sendSources(deliver);
      mock.timers.tick(16);
    }
    assert.equal(sources('plain').length, 10);
  } finally { settle(); }
});

test('a wall closed while a picture send waits is sent nothing', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 3_000_000 });
  try {
    setUp();
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 1 } });
    mapSessionForTest.sendSources(deliver);
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 2 } });
    mapSessionForTest.sendSources(deliver);
    assert.equal(sources('pic').length, 1, 'the second waits');
    outputChanged(false);
    mock.timers.tick(PICTURE_SEND_MS * 2);
    assert.equal(sources('pic').length, 1, 'nothing to a closed wall');
  } finally { settle(); }
});

test('a clock stepped back (time sync, waking from sleep) does not hold a picture look back', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 4_000_000 });
  try {
    setUp();
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 1 } });
    mapSessionForTest.sendSources(deliver);
    mock.timers.setTime(4_000_000 - 60_000);
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 2 } });
    mapSessionForTest.sendSources(deliver);
    mock.timers.tick(PICTURE_SEND_MS);
    assert.equal(sources('pic').at(-1)?.revision, revision('pic'), 'sent within PICTURE_SEND_MS, not a minute later');
    // The mock's timers run on the clock that was stepped back (real ones do not): let the first wait end before the next test.
    mock.timers.tick(60_000);
  } finally { settle(); }
});

test('a waiting send goes with the show of the screen that sent last, not of the one that started the wait', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 5_000_000 });
  try {
    setUp();
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 1 } });
    mapSessionForTest.sendSources(deliver);
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 2 } });
    // Perform's screen starts the wait, then goes; its copy of the show stays as it was.
    const perform = currentShow();
    mapSessionForTest.sendSources(deliver, () => perform);
    // Map's screen comes up and the look changes again within the wait.
    step({ type: 'setSourceLayer', sourceId: 'pic', layer: 0, params: { seed: 3 } });
    mapSessionForTest.sendSources(deliver, () => currentShow());
    mock.timers.tick(PICTURE_SEND_MS * 3);
    assert.equal(sources('pic').at(-1)?.revision, revision('pic'), 'the latest dial position reached the wall');
  } finally { settle(); }
});
