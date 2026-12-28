import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { INFINITY_AXES, infinitySolid } from '../src/core/infinity';
import { BOLT_STRIDE, growBolt, growTree, strikeLight, strikesOf } from '../src/core/lightning';
import { createLayer } from '../src/core/project';

test('Infinity: every step of Cut is a closed solid the shader has room for', () => {
  for (const form of [0, 1, 2]) for (let cut = 0; cut <= 1; cut += .05) {
    const planes = infinitySolid(form, cut);
    assert.ok(planes.length >= 3 && planes.length <= INFINITY_AXES, `${form} ${cut}`);
    for (const [x, y, z, out] of planes) { assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9); assert.ok(out > .05 && out < 1.3); }
    // From the middle, every way out meets a mirror before long.
    for (let i = 0; i < 200; i++) {
      const h = 1 - (2 * i + 1) / 200, r = Math.sqrt(1 - h * h), a = i * 2.39996, d = [Math.cos(a) * r, h, Math.sin(a) * r];
      const reach = Math.min(...planes.map(p => p[3] / Math.max(1e-9, Math.abs(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]))));
      assert.ok(reach > .2 && reach < 1.75, `${form} ${cut} ${reach}`);
    }
  }
});

test('Lightning: a bolt runs unbroken from root to foot, every branch hangs on, and the same seed always grows the same one', () => {
  for (const fan of [false, true]) for (const [jag, branch] of [[0, 0], [.8, .5], [1.5, 1]]) {
    const { segments: s, count } = growBolt(7, jag, branch, growTree(7, fan), fan), key = (i: number, at: number) => [...s.slice(i * BOLT_STRIDE + at, i * BOLT_STRIDE + at + 3)].join();
    assert.deepEqual(growBolt(7, jag, branch, growTree(7, fan), fan).segments, s); assert.equal(s.length, count * BOLT_STRIDE); assert.ok(s.every(Number.isFinite));
    // Every piece starts where an earlier one ended, and one of them reaches the foot.
    const reached = new Set(['0,0,0']); let foot = false;
    for (let i = 0; i < count && s[i * BOLT_STRIDE + 8] > 0; i++) { assert.ok(reached.has(key(i, 0)), `${fan} ${jag} ${branch} ${i}`); reached.add(key(i, 3)); foot ||= key(i, 3) === '0,1,0'; }
    assert.ok(foot);
  }
  const pieces = [0, .25, .5, 1].map(branch => growBolt(7, .8, branch).count); assert.deepEqual(pieces, [...pieces].sort((a, b) => a - b));
});

test('Lightning: a strike flashes once, never goes dark and back in between, and is out before the next', () => {
  for (const linger of [0, .3, .6, 1]) {
    const light = Array.from({ length: 1000 }, (_, i) => strikeLight(i / 1000, linger).light);
    assert.ok(light.every(l => l >= 0 && l < 1.7)); assert.ok(light[999] < .02); assert.equal(strikeLight(1, linger).light, 0);
    // The second stroke may lift the light a little, never back to a new flash.
    let low = Infinity, back = 0; for (const l of light.slice(150)) { low = Math.min(low, l); back = Math.max(back, l - low); }
    assert.ok(back < .35, `${linger} ${back}`);
  }
});

test('Lightning: every scene closes with the loop', () => {
  for (const boltForm of [0, 1, 2, 3]) for (const boltLinger of [0, .5, 1]) {
    const p = { ...createLayer('lightning').params, boltForm, boltLinger, boltCount: 6 };
    for (const t of [0, .13, .77]) {
      const a = strikesOf(p, t, 16 / 9), b = strikesOf(p, t + 1, 16 / 9); assert.equal(a.length, 6);
      a.forEach((s, i) => { assert.ok(Math.abs(s.age - b[i].age) < 1e-6 && s.pick === b[i].pick); assert.deepEqual(s.from, b[i].from); assert.deepEqual(s.to, b[i].to); });
    }
  }
});
