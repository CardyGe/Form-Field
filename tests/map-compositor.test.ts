import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createShow, shapeExtras, type Shape } from '../src/map/show';

// The compositor's own rules, on a graphics card that says yes to everything: no pixels are judged here.
registerHooks({ resolve: (specifier, context, next) => /\?worker|\.css$/.test(specifier) ? { url: 'data:text/javascript,export default class {}', shortCircuit: true } : next(specifier, context) });
const anything: any = new Proxy({}, { get: (_t, k) => typeof k === 'string' && /^[A-Z0-9_]+$/.test(k) ? 1 : () => k === 'getShaderInfoLog' || k === 'getProgramInfoLog' ? '' : k === 'getError' ? 0 : k === 'checkFramebufferStatus' ? 1 : {} });
const canvas = (): any => ({ width: 0, height: 0, getContext: () => anything, addEventListener() {} });
(globalThis as any).document ??= { createElement: canvas, addEventListener() {} };
(globalThis as any).OffscreenCanvas ??= class { getContext() { return anything; } };
(globalThis as any).Path2D ??= class { moveTo() {} lineTo() {} closePath() {} bezierCurveTo() {} };

const square = [{ x: .2, y: .2 }, { x: .4, y: .2 }, { x: .4, y: .4 }, { x: .2, y: .4 }];
const show = (over: Partial<Shape>): any => ({ ...createShow(), shapes: [{ id: 'a', name: 'a', colour: '#ff0000', visible: true, locked: false, ...shapeExtras(), points: square, sourceId: null, ...over }], sources: ['A', 'B', 'C'].map(id => ({ id, speed: 1, revision: 0, tempoSync: null })), videos: [{ id: 'video-v', path: 'v.mp4', name: 'v', speed: 1, tempoSync: null }] });
const projects = new Map(['A', 'B', 'C'].map(id => [id, { layers: [{ kind: `kind-${id}`, params: {}, modulations: {}, palette: [] }] }])) as any;

async function stage() {
  const { MapCompositor } = await import('../src/map/compositor');
  const c: any = new MapCompositor(canvas());
  c.gpu.copy = (t: any) => ({ copyOf: t.name }); c.gpu.free = () => {}; c.gpu.hold = () => ({ mix: true });
  c.updateLive = () => {}; c.updateVideos = () => {}; c.played = (_s: unknown, p: any) => p;
  c.picturesFor = (shape: Shape) => ({ shape, box: { x: 0, y: 0, w: 100, h: 100 }, coverage: {} });
  for (const id of ['A', 'B', 'C']) c.slots.set(id, { texture: { name: id }, renderer: {}, project: projects.get(id), failedProject: null });
  /** A scene over 5 s, `ms` after the one before, drawn once. */
  const scene = (s: any, ms: number, fade: number | null = 5000) => { c.fadeClock += ms; c.setShow(s, projects, fade ?? undefined); c.drawn = { ...c.drawn, show: s }; };
  return { c, scene };
}

test('a scene change half way through a scene fade starts from the mix on the wall, not from the look that was coming', async () => {
  const { c, scene } = await stage();
  scene(show({ sourceId: 'A', brightness: 1 }), 0, null);
  scene(show({ sourceId: 'B', brightness: 0 }), 0);
  assert.deepEqual(c.fades.get('a').from, { copyOf: 'A' });
  c.fades.get('a').start = c.fadeClock;
  scene(show({ sourceId: 'C', brightness: 1 }), 2500);
  assert.deepEqual(c.fades.get('a').from, { mix: true });
  assert.ok(c.fades.get('a').fromInv, 'the held mix brings its own place');
  assert.equal(c.glides.get('a').brightness, .5, 'brightness goes on from where it was');
});

test('a shape hidden and shown again during a scene fade comes back from where it was, and a cut ends the glide', async () => {
  const { c, scene } = await stage();
  scene(show({ sourceId: 'A' }), 0, null);
  scene(show({ sourceId: 'A', visible: false }), 0);
  scene(show({ sourceId: 'A' }), 500);
  assert.equal(c.glides.get('a').alpha, .9);
  // Hidden again and given another look while still partly on the wall: the mix is held for it too.
  scene(show({ sourceId: 'B', visible: false }), 0);
  c.fades.get('a').start = c.fadeClock;
  scene(show({ sourceId: 'C' }), 1000);
  assert.deepEqual(c.fades.get('a').from, { mix: true });
  scene(show({ sourceId: 'C', visible: false }), 0, 0);
  assert.equal(c.glides.size, 0);
});

test('a video no shape on the wall shows is held, and plays again when one does', async () => {
  const { c, scene } = await stage();
  let held = 0, played = 0;
  c.videoSlots.set('video-v', { fresh: false, state: 'playing', setFrozen() {}, holdArmed() { held++; }, frame() { played++; return { name: 'v' }; } });
  c.composite = () => {}; c.limitFlashes = () => {}; c.slots.clear();
  const tick = (s: any, solo: string[] = []) => { scene(s, 0, null); c.setOptions({ solo }); held = played = 0; c.frame(0); return { held, played }; };
  assert.deepEqual(tick(show({ sourceId: 'video-v' })), { held: 0, played: 1 });
  assert.deepEqual(tick(show({ sourceId: 'video-v', visible: false })), { held: 1, played: 0 });
  assert.deepEqual(tick(show({ sourceId: 'video-v' }), ['another']), { held: 1, played: 0 }, 'soloed away');
  assert.deepEqual(tick(show({ sourceId: 'video-v' })), { held: 0, played: 1 });
});

test('the Output guard switches every wall limiter, mid-show too, and off drops the dimming at once', async () => {
  const { c } = await stage(), limited: string[] = [], corrections: number[][] = [];
  c.gpu.limitStage = (_dt: number, _fade: number, prime: boolean) => { limited.push(prime ? 'prime' : 'limit'); return true; };
  c.gpu.setOutputCorrection = (gain: number, red: number) => { corrections.push([gain, red]); };
  c.gpu.collectFlashProbe = () => null; let probes = 0; c.gpu.requestFlashProbe = () => { probes++; return true; };
  const guards: boolean[] = []; c.live = { setGuard: (on: boolean) => { guards.push(on); } };
  // A guarded Meridian look somewhere in the show, as a saved clip asks for.
  c.setShow({ ...show({ sourceId: 'A' }), guardWall: true }, projects);
  c.limitFlashes(0, true);
  assert.deepEqual([c.guardPolicy.on, limited.length, probes, c.wallLimiterReport().on], [false, 0, 0, false]);
  c.setOptions({ ...c.options, flashGuard: true });
  c.limitFlashes(16, true);
  assert.deepEqual([c.guardPolicy.on, limited, probes, c.wallLimiterReport().on, guards], [true, ['prime'], 1, true, [true]]);
  c.flashCorrection = { gain: .2, redScale: .5 };
  c.setOptions({ ...c.options, flashGuard: false });
  assert.deepEqual([c.guardPolicy.on, c.limiterFade, corrections.at(-1), c.flashCorrection, guards], [false, 0, [1, 1], { gain: 1, redScale: 1 }, [true, false]]);
});
