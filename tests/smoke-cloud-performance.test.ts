import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SmokeCloudRenderer } from '../src/rendering/SmokeCloud';
import { createLayer } from '../src/core/project';

// Real pass submission and target swaps, with no GPU pixels claimed.
function fixture() {
  const submissions: any[] = [];
  let target: any;
  const renderer: any = { extensions: { has: () => true }, shadowMap: { autoUpdate: true }, autoClear: true,
    setRenderTarget(t: any) { target = t; }, render(scene: any) { submissions.push({ target, material: scene.children[0]?.material }); } };
  const clouds = new SmokeCloudRenderer(), layer = createLayer('smokecloud');
  const output = new THREE.WebGLRenderTarget(640, 360);
  const draw = (seconds: number, liveLevel: number, exact = false, audio?: any) => {
    submissions.length = 0;
    clouds.draw(renderer, layer, layer, seconds / 10 * Math.PI * 2, 640, 360, output, audio, { exact, playing: true, duration: 10, liveLevel });
    return [...submissions];
  };
  return { clouds, output, draw, renderer };
}

test('live fallback bounds real simulation submissions without clearing or replacing history', () => {
  const f = fixture();
  try {
    f.draw(0, 0);
    const cloud: any = (f.clouds as any).clouds.values().next().value;
    const fluid = cloud.fluid, targets = [cloud.state.read, cloud.state.write];
    const full = f.draw(.1, 0), one = f.draw(.2, 1);
    assert.equal(full.length - one.length, 22, 'one fluid/particle step removed');
    const held = f.draw(.21, 2);
    assert.ok(held.length < one.length, 'cadence holds simulation but still presents');
    assert.equal(held.at(-1)?.target, f.output);
    const resumed = f.draw(.24, 2);
    for (const call of [...one, ...held, ...resumed])
      assert.ok(!call.material?.fragmentShader.includes('void main(){gl_FragColor=vec4(0.);}'), 'fallback never clears history');
    assert.equal(cloud.fluid, fluid);
    assert.ok(targets.includes(cloud.state.read));
    assert.equal(f.renderer.autoClear, true);
    assert.equal(f.renderer.shadowMap.autoUpdate, true);
    const recovery = f.draw(.34, 0);
    assert.equal(recovery.length, full.length, 'normal two-step budget restored without catch-up');
  } finally { f.clouds.dispose(); f.output.dispose(); }
});

test('exact sampling submits identical passes regardless of live overload setting', () => {
  const a = fixture(), b = fixture();
  try {
    for (const seconds of [2, 2.1, 1, 0]) {
      const full = a.draw(seconds, 0, true), reduced = b.draw(seconds, 3, true);
      assert.deepEqual(reduced.map(x => x.material?.fragmentShader), full.map(x => x.material?.fragmentShader));
      const ca: any = (a.clouds as any).clouds.values().next().value;
      const cb: any = (b.clouds as any).clouds.values().next().value;
      assert.equal(ca.tick, cb.tick);
      assert.deepEqual(reduced.map(x => [x.target?.width, x.target?.height]), full.map(x => [x.target?.width, x.target?.height]));
      assert.deepEqual([...ca.checkpoints.keys()], [...cb.checkpoints.keys()]);
    }
  } finally { a.clouds.dispose(); b.clouds.dispose(); a.output.dispose(); b.output.dispose(); }
});


test('a beat arriving on a held solver frame is applied on its next step', () => {
  const f = fixture();
  try {
    f.draw(0, 2);
    const cloud: any = (f.clouds as any).clouds.values().next().value;
    // Set response only for this test; stable settings and history are otherwise unchanged.
    let kicks: number[] = [];
    const original = cloud.stepOnce.bind(cloud);
    cloud.stepOnce = (...args: any[]) => { kicks.push(args[5] ?? 0); original(...args); };
    // The default response is zero, so use a synthetic input through the real sample path.
    const layer = createLayer('smokecloud');
    layer.params.cloudResponse = 1;
    const sample = (seconds: number, audio?: any) => cloud.sample({ layer, simulation: layer.params, seconds, loopSeconds: 10, exact: false, playing: true, liveLevel: 2, audio, width: 640, height: 360 }, f.output);
    sample(.01, { beats: [{ id: 1, strength: .8 }] });
    assert.deepEqual(kicks, []);
    sample(.04);
    assert.deepEqual(kicks, [.8]);
    sample(.08, { beats: [{ id: 1, strength: .8 }] });
    assert.deepEqual(kicks, [.8, 0], 'same beat is not applied twice');
  } finally { f.clouds.dispose(); f.output.dispose(); }
});
