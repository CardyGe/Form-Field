import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { INSTRUMENT_PARAMETERS } from '../src/core/instruments';
import { applyPreset, createLayer, createProject, validateProject, varyLayer, visibleParameterDefinitions } from '../src/core/project';
import { INSTRUMENTS } from '../src/core/instruments';
import { DEFAULT_PINS } from '../src/core/default-pins';
import { reactable } from '../src/map/targets';
import { choiceKeys } from '../src/ui/LayerControls';
import { instrumentFragment } from '../src/rendering/instrument-shaders';
import { RING_TIERS, ringCount, ringExtent, ringFrame, ringGovernor, ringLoopSeconds, ringSlew } from '../src/core/rings';
import { CPU_UNIFORMS } from '../src/rendering/InstrumentRenderer';
import type { Layer } from '../src/shared/types';

const TAU = Math.PI * 2;
const DEFAULTS: Record<string, number> = { ringSafety: 1, ringsLow: 7, ringsHigh: 115, ringBreath: 1, ringFlow: 2, scale: 1, stretch: 1, motion: 1, cycles: 1, ringHold: 1.35 };
const ASPECT = 16 / 9;
const lcg = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const peak = (p: Record<string, number>, loop: number) => {
  const g = ringGovernor(p, loop, ASPECT, 1080);
  let m = 0;
  for (let i = 0; i < 400; i++) m = Math.max(m, ringCount(i / 400, g, p, loop));
  return m;
};
const circ = (a: number, b: number, period: number) => { const d = Math.abs(a - b) % period; return Math.min(d, period - d); };

const randomParams = (rnd: () => number): Record<string, number> => Object.fromEntries(INSTRUMENT_PARAMETERS.rings.map(d => { const v = d.min + rnd() * (d.max - d.min); return [d.key, d.step >= 1 ? Math.round(v) : v]; }));

test('peak rings at 16:9 with a 20 s breath match the checked sketch', () => {
  // Every motion counts toward the cap, so the peaks sit below the sketch's 83 and 36 (wobble, wander, patches and weight drift take their share).
  assert.ok(Math.abs(peak({ ...DEFAULTS, ringSafety: 1 }, 20) - 73) <= 3);
  assert.ok(Math.abs(peak({ ...DEFAULTS, ringSafety: 0 }, 20) - 29) <= 3);
  const still = { ringWobble: 0, ringWander: 0, prismPatches: 0, ringWeightDrift: 0 };
  assert.ok(Math.abs(peak({ ...DEFAULTS, ...still, ringSafety: 1 }, 20) - 83) <= 4);
  assert.ok(Math.abs(peak({ ...DEFAULTS, ...still, ringSafety: 0 }, 20) - 36) <= 3);
  assert.ok(peak({ ...DEFAULTS, ringSafety: 2 }, 20) >= 110);
});

test('the tiers are Gentle, Show, Open', () => {
  assert.deepEqual(RING_TIERS.map(t => t.name), ['Gentle', 'Show', 'Open']);
  assert.equal(RING_TIERS[2].edgeHz, Infinity);
});

// domain() from instrument-shaders.ts, line by line, at screen uv (u, v): turn, scale, stretch, twist, warp with its orbit; then the ring centre.
// `phase` and `motion` are what the hook sends as uPhase and uMotion.
const at = (p: Record<string, number>, f: ReturnType<typeof ringFrame>, u: number, v: number, aspect: number, view: number, phase = f.drift, motion = f.motion) => {
  const v0 = p.rotation ?? 0, sc = (p.scale ?? 1) * view;
  let x = (u - .5) * aspect * sc, y = (v - .5) * sc;
  [x, y] = [Math.cos(v0) * x - Math.sin(v0) * y, Math.sin(v0) * x + Math.cos(v0) * y];
  x /= p.stretch ?? 1;
  const tw = (p.twist ?? 0) * Math.hypot(x, y) * .5;
  [x, y] = [Math.cos(tw) * x - Math.sin(tw) * y, Math.sin(tw) * x + Math.cos(tw) * y];
  const warp = p.warp ?? 0, ws = p.warpScale ?? 1.2;
  if (warp > 0) {
    const qx = x * ws + Math.sin(phase) * motion * .3, qy = y * ws + Math.cos(phase) * motion * .3;
    x += warp * Math.cos(qy) * Math.sin(qx) * .7 / ws; y += warp * -Math.cos(qx) * Math.sin(qy) * .7 / ws;
  }
  return [x - f.centre[0], y - f.centre[1]];
};
// Farthest field distance from the ring centre over a 21 x 21 screen grid (edges included) at 12 loop phases.
const sampledExtent = (p: Record<string, number>, loop: number, aspect: number, view: number) => {
  let r = 0;
  for (let k = 0; k < 12; k++) {
    const f = ringFrame(p, k / 12 * TAU, loop, aspect, 1080, view);
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) r = Math.max(r, Math.hypot(...at(p, f, i / 20, j / 20, aspect, view)));
  }
  return r;
};

// Worst on-screen rate from first principles: Even rings cross r_max at N' * r_max; Tunnel is .18 * N' * ln r at a fixed radius r in [.02, r_max].
const worstEdge = (p: Record<string, number>, g: ReturnType<typeof ringGovernor>, loop: number, aspect: number, view: number) => {
  const tb = loop / p.cycles, rmax = sampledExtent(p, loop, aspect, view);
  let dn = 0;
  for (let k = 0; k < 600; k++) dn = Math.max(dn, Math.abs(ringCount((k + 1) / 600, g, p, loop) - ringCount(k / 600, g, p, loop)) / (tb / 600));
  let weight = rmax;
  if (p.ringSpacing > .5) { weight = 0; for (let k = 0; k <= 200; k++) weight = Math.max(weight, .18 * Math.abs(Math.log(.02 * Math.pow(Math.max(rmax, .02) / .02, k / 200)))); }
  return dn * weight + Math.abs(g.flow) / loop;
};

test('edge cycling never exceeds the tier cap', () => {
  const rnd = lcg(7);
  for (const tier of [0, 1]) {
    const cap = RING_TIERS[tier].edgeHz;
    for (let i = 0; i < 200; i++) {
      const fixed = i < 4 ? [{ scale: 1, v: 1 }, { scale: 4, v: 1 }, { scale: 1, v: 20 }, { scale: 4, v: 20 }][i] : undefined;
      const p: Record<string, number> = { ...randomParams(rnd), ringSafety: tier, motion: 1, ringBreath: rnd(), ...(fixed ? { scale: fixed.scale, ringSpacing: 1 } : {}) };
      const loop = 1 + rnd() * 300, aspect = .6 + rnd() * 2.4, view = fixed ? fixed.v : 1 + rnd() * 3;
      const g = ringGovernor(p, loop, aspect, 400 + rnd() * 3000, view);
      assert.ok(g.edgeHz <= cap + 1e-9, `governor ${g.edgeHz} > ${cap}`);
      const m = worstEdge(p, g, loop, aspect, view);
      assert.ok(m <= cap * 1.02, `measured ${m} > ${cap} (spacing ${p.ringSpacing}, scale ${p.scale}, view ${view})`);
    }
  }
});

test('a tall zoomed Tunnel stays under the Gentle cap', () => {
  for (const height of [4320, 8000]) {
    const p: Record<string, number> = { ...DEFAULTS, ringSafety: 0, ringSpacing: 1, scale: 4, ringsLow: 2, ringsHigh: 260, ringHold: 1.35, ringFlow: 0 };
    const g = ringGovernor(p, 20, ASPECT, height, 20);
    const m = worstEdge(p, g, 20, ASPECT, 20);
    assert.ok(m <= 3 * 1.02, `measured ${m} > 3 at height ${height}`);
  }
});

const NO_EXTRAS = { ringWobble: 0, ringWander: 0, prismPatches: 0 };
test('Tunnel at 16:9 and scale 1 keeps the .72 extent', () => {
  const p = { ...DEFAULTS, ...NO_EXTRAS };
  const even = ringGovernor(p, 20, ASPECT, 1080).slope, tunnel = ringGovernor({ ...p, ringSpacing: 1 }, 20, ASPECT, 1080).slope;
  assert.ok(Math.abs(tunnel / even - ringExtent(p, ASPECT) / .72) < 1e-9);
});

test('the governor clamps low to high and flow to 40% of the cap', () => {
  const g = ringGovernor({ ...DEFAULTS, ringsLow: 30, ringsHigh: 20 }, 20, ASPECT, 1080);
  assert.ok(g.low <= g.high && Number.isFinite(g.low) && Number.isFinite(g.high) && Number.isFinite(g.slope));
  const gentle = { ...DEFAULTS, ringSafety: 0, ringFlow: 6 };
  assert.equal(ringGovernor(gentle, 20, ASPECT, 1080).flow, 6);
  const tight = ringGovernor(gentle, 4, ASPECT, 1080);
  assert.ok(Math.abs(tight.flow) <= 4);
  assert.equal(tight.limited, true);
  assert.ok(Math.abs(ringGovernor({ ...gentle, ringFlow: -6 }, 4, ASPECT, 1080).flow) <= 4);
});

test('the pixel floor lowers high', () => {
  const g = ringGovernor({ ...DEFAULTS, ringsHigh: 260 }, 20, ASPECT, 360);
  assert.equal(g.high, 120);
  assert.equal(g.limited, true);
});

test('the pixel floor follows Pattern scale and view scale', () => {
  assert.equal(ringGovernor({ ...DEFAULTS, ringsHigh: 260, scale: 4 }, 20, ASPECT, 1080).high, 90);
  assert.equal(ringGovernor({ ...DEFAULTS, ringsHigh: 260 }, 20, ASPECT, 1080, 20).high, 18);
  assert.equal(ringGovernor({ ...DEFAULTS, ringsHigh: 100 }, 20, ASPECT, 1080, .1).high, 100);
  assert.ok(1080 / (ringGovernor({ ...DEFAULTS, ringsHigh: 260, scale: 4 }, 20, ASPECT, 1080).high * 4) >= 3);
});

test('a zoomed layer is limited by its view scale', () => {
  const p = { ...DEFAULTS, ...NO_EXTRAS };
  const one = ringGovernor(p, 20, ASPECT, 1080, 1).slope;
  const twenty = ringGovernor(p, 20, ASPECT, 1080, 20).slope;
  assert.ok(Math.abs(one / twenty - 20) < 1e-9);
});

test('the frame closes over the loop', () => {
  for (const cycles of [1, 3]) for (const ringSpacing of [0, 1]) for (const x of [0, .13, .5, .77]) {
    const p = { ...DEFAULTS, cycles, ringSpacing, prismSpin: 2, ringWeightDrift: .6, ringWander: .4, phaseOffset: .2 };
    const a = ringFrame(p, x * TAU, 20, ASPECT, 1080), b = ringFrame(p, x * TAU + TAU, 20, ASPECT, 1080);
    assert.ok(Math.abs(ringFrame({ ...p, motion: 0 }, x * TAU, 20, ASPECT, 1080).count - ringFrame({ ...p, motion: 0 }, x * TAU + TAU, 20, ASPECT, 1080).count) < 1e-9);
    assert.ok(Math.abs(a.count - b.count) < 1e-9);
    assert.ok(circ(a.flowPhase, b.flowPhase, 1) < 1e-9);
    assert.ok(circ(a.drift, b.drift, TAU) < 1e-9);
    assert.ok(circ(a.spin, b.spin, TAU) < 1e-9);
    for (let i = 0; i < 2; i++) { assert.ok(Math.abs(a.lo[i] - b.lo[i]) < 1e-9); assert.ok(Math.abs(a.centre[i] - b.centre[i]) < 1e-9); }
    assert.ok(Math.abs(a.weight - b.weight) < 1e-9);
    assert.equal(a.contrast, b.contrast);
    assert.equal(a.tunnel, b.tunnel);
  }
});

test('the frame reports the weight, contrast cap and spacing', () => {
  const f = ringFrame({ ...DEFAULTS, ringSafety: 0, ringContrast: 1, ringSpacing: 1, ringWeight: .95, ringWeightDrift: 1 }, 1, 20, ASPECT, 1080);
  assert.equal(f.contrast, .5);
  assert.equal(f.tunnel, 1);
  assert.ok(f.weight <= .95 && f.weight >= .05);
  assert.equal(ringFrame({}, 1, 20, ASPECT, 1080).contrast, 1);
});

test('missing keys fall back to the spec defaults', () => {
  const a = ringFrame({}, 2, 20, ASPECT, 1080), b = ringFrame({ ringSafety: 1, ringsLow: 7, ringsHigh: 115, ringBreath: 1, ringFlow: 2, ringWeight: .5, ringWeightDrift: .6, ringHold: 1.35, ringContrast: 1, scale: 1, stretch: 1, motion: 1, cycles: 1, phaseOffset: 0, ringSpacing: 0, ringWander: .4, prismSpin: 0 }, 2, 20, ASPECT, 1080);
  assert.deepEqual(a, b);
});

test('a non-finite aspect, height or view scale falls back', () => {
  const ok = ringFrame(DEFAULTS, 1, 20, ASPECT, 1080, 1);
  assert.deepEqual(ringFrame(DEFAULTS, 1, 20, NaN, NaN, NaN), ok);
  assert.deepEqual(ringFrame(DEFAULTS, 1, 20, Infinity, -5, 0), ok);
});

test('motion 0 holds one picture', () => {
  const p = { ...DEFAULTS, motion: 0, prismSpin: 2 };
  const first = ringFrame(p, 0, 20, ASPECT, 1080);
  for (const ph of [.7, 2, 5.1, 40]) assert.deepEqual(ringFrame(p, ph, 20, ASPECT, 1080), first);
  assert.equal(first.flowPhase, 0);
});

test('every output is finite across a 10,000-value fuzz', () => {
  const rnd = lcg(11), loops = [0, .01, 4, 600];
  for (let i = 0; i < 10000; i++) {
    const p = randomParams(rnd), loop = loops[i % 4];
    const bad = [NaN, Infinity, 0, -1], aspect = i % 7 === 0 ? bad[i % 4] : .3 + rnd() * 4, height = i % 11 === 0 ? bad[i % 4] : rnd() * 4400, view = i % 13 === 0 ? bad[i % 4] : .1 + rnd() * 30;
    if (i % 5 === 0) p.motion = 0;
    const g = ringGovernor(p, loop, aspect, height, view);
    const f = ringFrame(p, (rnd() - .2) * 200, loop, aspect, height, view);
    for (const v of [...Object.values(g).filter(v => typeof v === 'number'), f.count, f.flowPhase, f.drift, f.spin, ...f.lo, ...f.centre, f.weight, f.contrast, f.tunnel, f.extraScale, f.tearSteps, f.floor] as number[]) assert.ok(Number.isFinite(v), `non-finite at ${i}`);
    assert.ok(f.count >= 1 && f.weight >= .05 && f.weight <= .95);
  }
});

test('the rings kind has the spec parameters and hides what does not apply', () => {
  const layer = createLayer('rings'), keys = visibleParameterDefinitions(layer).map(d => d.key);
  const main = ['ringSafety', 'ringsLow', 'ringsHigh', 'ringBreath', 'ringFlow', 'ringWeight', 'ringWeightDrift', 'ringWobble', 'prismAmount', 'ringColour', 'ringSpacing', 'ringPlayback', 'ringContrast', 'scale', 'motion', 'cycles', 'hue'];
  for (const k of main) assert.ok(keys.includes(k), k);
  for (const k of ['lightHeight', 'fillLight', 'anisotropy', 'sheenAngle', 'clearcoat', 'lightAngle', 'roughness', 'flowDirection', 'travel', 'eddyScale', 'phrase', 'organic']) assert.ok(!keys.includes(k), k);
  assert.equal(layer.params.ringSafety, 1);
  assert.equal(layer.params.scale, 1);
  assert.equal(layer.params.motion, 1);
  assert.match(INSTRUMENT_PARAMETERS.rings.find(d => d.key === 'ringSafety')!.description!, /certified/);
});

test('instrumentFragment("rings") declares every uRing uniform the hook sets', () => {
  const source = instrumentFragment('rings');
  for (const name of ['uRingCount', 'uRingFlowPhase', 'uRingDrift', 'uRingSpin', 'uRingLo', 'uRingCentre', 'uRingWeight', 'uRingContrast', 'uRingTunnel', 'uRingFloor', 'uRingTearSteps'])
    assert.match(source, new RegExp(`uniform (float|vec2) [^;]*\\b${name}\\b`), name);
});

// Every motion from first principles: the breath and flow as above, plus the travel rates measured on the frames themselves,
// turned into rings per second with the shader's own constants (wobble 1.6*.7*speed, wander, Prism spin .0042, patches .0056*.5 per axis).
const allMotion = (p: Record<string, number>, loop: number, aspect: number, height: number, view: number, start = 0, endless = false) => {
  const g = ringGovernor(p, loop, aspect, height, view), steps = 2000, dt = loop / steps;
  let lo = 0, centre = 0, spin = 0, n = 0, last = ringFrame(p, start, loop, aspect, height, view, endless);
  for (let i = 1; i <= steps; i++) {
    const f = ringFrame(p, start + i / steps * TAU, loop, aspect, height, view, endless);
    lo = Math.max(lo, Math.hypot(f.lo[0] - last.lo[0], f.lo[1] - last.lo[1]) / dt);
    centre = Math.max(centre, Math.hypot(f.centre[0] - last.centre[0], f.centre[1] - last.centre[1]) / dt);
    spin = Math.max(spin, circ(f.spin, last.spin, TAU) / dt);
    n = Math.max(n, f.count); last = f;
  }
  const gain = n * (p.ringSpacing > .5 ? .18 / .02 : 1), slope = 2.74;
  // Warp: how fast domain() moves a point as the orbit turns, measured on a 5 x 5 grid; weight drift: the edge sits at phi = w/2.
  let warp = 0, weight = 0;
  for (let i = 1; i <= steps; i += 8) {
    const a = ringFrame(p, start + (i - 1) / steps * TAU, loop, aspect, height, view, endless), b = ringFrame(p, start + i / steps * TAU, loop, aspect, height, view, endless);
    weight = Math.max(weight, Math.abs(b.weight - a.weight) / 2 / dt);
    if (p.warp > 0) for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4; v++) {
      const pa = at(p, { ...a, centre: [0, 0] }, u / 4, v / 4, aspect, view), pb = at(p, { ...b, centre: [0, 0] }, u / 4, v / 4, aspect, view);
      warp = Math.max(warp, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / dt);
    }
  }
  const extras = 1.6 * p.ringWobble * slope * .7 * p.ringWobbleSpeed * lo + gain * centre + gain * .0042 * p.prismAmount * spin + gain * .0056 * p.prismPatches * slope * .5 * Math.SQRT2 * lo + gain * warp + weight;
  return worstEdge(p, g, loop, aspect, view) + extras;
};

test('breath, flow, wobble, wander, Prism spin, patches, warp and weight drift together stay under the cap', () => {
  const rnd = lcg(23);
  for (const tier of [0, 1]) {
    const cap = RING_TIERS[tier].edgeHz;
    for (let i = 0; i < 120; i++) {
      const extreme = i < 6;
      const p: Record<string, number> = { ...randomParams(rnd), ringSafety: tier, motion: 1, ringBreath: rnd(), ...(extreme ? { ringWobble: 1, ringWobbleSpeed: 2, cycles: 8, prismSpin: 3, prismAmount: 3, prismPatches: 3, ringWander: 1, ringsHigh: 260, ringSpacing: i % 2, ringCentreX: .5, ringCentreY: -.5, warp: 1, warpScale: .25, ringWeightDrift: 1, stretch: 4, rotation: Math.PI / 2 } : {}) };
      const loop = extreme ? 4 : 1 + rnd() * 120, aspect = .6 + rnd() * 2.4, height = 400 + rnd() * 3000, view = 1 + rnd() * 3;
      const m = allMotion(p, loop, aspect, height, view);
      assert.ok(m <= cap * 1.02, `measured ${m} > ${cap} at ${i} (tier ${tier})`);
      assert.ok(ringGovernor(p, loop, aspect, height, view).edgeHz <= cap + 1e-9);
    }
  }
});

test('Prism spin keeps whole turns and closes the loop when the cap cuts it', () => {
  const p = { ...DEFAULTS, ringSafety: 1, prismSpin: 3, prismAmount: 3 };
  const g = ringGovernor(p, 4, ASPECT, 1080);
  assert.ok(Number.isInteger(g.spinTurns) && Math.abs(g.spinTurns) < 3);
  assert.equal(ringGovernor({ ...p, ringSafety: 2 }, 4, ASPECT, 1080).spinTurns, 3);
});

test('the tear re-deals no faster than 2 a second or the cap', () => {
  // 0 steps holds one tear (k = floor(drift * 0 / TAU) = 0 in the shader), so a fast loop cannot re-deal faster.
  for (const tier of [0, 1]) for (const [cycles, loop] of [[8, 4], [8, 20], [1, 4], [1, 20], [1, .1], [8, .1], [8, 2]]) {
    const f = ringFrame({ ...DEFAULTS, ringSafety: tier, cycles, ringTear: 1 }, 1, loop, ASPECT, 1080);
    assert.ok(Number.isInteger(f.tearSteps) && f.tearSteps >= 0 && f.tearSteps <= 24);
    assert.ok(f.tearSteps * cycles / loop <= Math.min(2, RING_TIERS[tier].edgeHz), `tier ${tier} cycles ${cycles} loop ${loop}`);
  }
  assert.equal(ringFrame({ ...DEFAULTS, ringSafety: 0, cycles: 8, ringTear: 1 }, 1, 2, ASPECT, 1080).tearSteps, 0);
  assert.equal(ringFrame({ ...DEFAULTS, ringSafety: 2, cycles: 8 }, 1, 4, ASPECT, 1080).tearSteps, 24);
});

test('an off-centre ring reaches the far corner', () => {
  const p = { ...DEFAULTS, ringCentreX: .5, ringCentreY: -.5, ringWander: 0 };
  assert.ok(Math.abs(ringExtent(p, ASPECT) - Math.hypot(ASPECT / 2 + .5, 1)) < 1e-9);
  assert.ok(ringExtent(p, ASPECT) > 1.7 && ringGovernor(p, 20, ASPECT, 1080).slope < ringGovernor({ ...p, ringCentreX: 0, ringCentreY: 0 }, 20, ASPECT, 1080).slope);
});

test('the extent follows Direction with Field stretch (hand corner maths)', () => {
  const p = { ...DEFAULTS, ringWander: 0, stretch: 4 };
  // Corner (16/18, 1/2): at 0 deg x shrinks to 16/72; at 90 deg it turns to (-1/2, 16/18) and only the -1/2 shrinks.
  assert.ok(Math.abs(ringExtent({ ...p, rotation: 0 }, ASPECT) - Math.hypot(16 / 72, .5)) < 1e-9);
  assert.ok(Math.abs(ringExtent({ ...p, rotation: Math.PI / 2 }, ASPECT) - Math.hypot(.125, 16 / 18)) < 1e-9);
  // 45 deg: (16/18 - 1/2, 16/18 + 1/2) / sqrt 2, then x / 4.
  assert.ok(Math.abs(ringExtent({ ...p, rotation: Math.PI / 4 }, ASPECT) - Math.hypot((16 / 18 - .5) / Math.SQRT2 / 4, (16 / 18 + .5) / Math.SQRT2)) < 1e-9);
  // With Field twist the corner can turn to face away from the centre: |corner| + |centre|.
  assert.ok(Math.abs(ringExtent({ ...p, rotation: 0, twist: .3, ringCentreX: .3, ringCentreY: -.4 }, ASPECT) - (Math.hypot(16 / 72, .5) + .5)) < 1e-9);
  // Domain warp adds its largest push .7 * warp / Warp scale.
  assert.ok(Math.abs(ringExtent({ ...p, warp: .5, warpScale: .25 }, ASPECT) - ringExtent(p, ASPECT) - 1.4) < 1e-9);
});

test('no screen point sits farther from the centre than the extent', () => {
  const rnd = lcg(31);
  for (let i = 0; i < 150; i++) {
    const p: Record<string, number> = { ...randomParams(rnd), motion: 1 }, aspect = .6 + rnd() * 2.4, view = .5 + rnd() * 3;
    const r = sampledExtent(p, 10, aspect, view), e = ringExtent(p, aspect, view);
    assert.ok(r <= e + 1e-9, `sampled ${r} > extent ${e} at ${i}`);
  }
});

test('the breath peak never falls as Dense rises', () => {
  for (const ringSafety of [0, 1]) for (const loop of [10, 20]) {
    let last = 0;
    for (let high = 20; high <= 260; high += 5) {
      const m = peak({ ...DEFAULTS, ringSafety, ringsHigh: high }, loop);
      assert.ok(m >= last - 1e-6, `tier ${ringSafety} loop ${loop}: ${m} at Dense ${high} < ${last}`);
      last = m;
    }
  }
});

test('the warp orbit and weight drift shrink with the extras and stop at Motion 0', () => {
  const p = { ...DEFAULTS, warp: 1, warpScale: .25, motion: .8 };
  const f = ringFrame(p, 1, 10, ASPECT, 1080);
  assert.ok(f.extraScale < 1);
  assert.ok(Math.abs(f.motion - .8 * f.extraScale) < 1e-12);
  assert.equal(ringFrame({ ...p, motion: 0 }, 1, 10, ASPECT, 1080).motion, 0);
  assert.equal(ringFrame({ ...p, ringSafety: 2 }, 1, 10, ASPECT, 1080).motion, .8);
});

test('every look stays under the Show cap at a 10 s loop with all motions measured', () => {
  for (const look of INSTRUMENTS.find(i => i.kind === 'rings')!.looks) {
    const p = applyPreset(createLayer('rings'), look.id).params;
    for (const loop of [10, 20]) assert.ok(allMotion(p, loop, ASPECT, 1080, 1) <= 8 * 1.02, `${look.id} at ${loop} s`);
  }
});

test('a variation keeps Safety, Colour, Spacing and Playback and never turns the tear on', () => {
  const locks = { palette: false, structure: false, motion: false, material: false };
  for (const look of INSTRUMENTS.find(i => i.kind === 'rings')!.looks.filter(l => !l.params.ringTear)) for (const [ringSafety, ringColour, ringSpacing, ringPlayback] of [[0, 2, 1, 1], [2, 1, 0, 0]]) {
    const layer = applyPreset(createLayer('rings'), look.id);
    Object.assign(layer.params, { ringSafety, ringColour, ringSpacing, ringPlayback, ringTear: 0 });
    for (let seed = 1; seed <= 60; seed++) {
      const v = varyLayer(layer, 1, locks, seed * 7919).params;
      assert.deepEqual([v.ringSafety, v.ringColour, v.ringSpacing, v.ringPlayback, v.ringTear], [ringSafety, ringColour, ringSpacing, ringPlayback, 0], `${look.id} seed ${seed}`);
    }
  }
});

test('weight drift alone on a fast loop stays under the cap', () => {
  // .125 * drift * omega is 6.3 Hz at 8 cycles a 1 s loop, over Gentle's whole cap unless the governor counts it.
  for (const ringSafety of [0, 1]) {
    const p = { ...DEFAULTS, ...NO_EXTRAS, ringSafety, prismSpin: 0, prismAmount: 1, ringWobbleSpeed: 1, warp: 0, ringWeightDrift: 1, cycles: 8 };
    const m = allMotion(p, 1, ASPECT, 1080, 1);
    assert.ok(m <= RING_TIERS[ringSafety].edgeHz * 1.02, `measured ${m}`);
  }
});

// Stage 2: Endless, the real loop and the live slew limiter.
const MAXED = { ringWobble: 1, ringWobbleSpeed: 2, ringWander: 1, prismPatches: 3, prismSpin: 3, prismAmount: 3, ringWeightDrift: 1 };
const values = (f: ReturnType<typeof ringFrame>) => ({ weight: f.weight, spin: f.spin, lo: f.lo[0] * 7 + f.lo[1], drift: f.drift });

test('endless frame never realigns', () => {
  const p = { ...DEFAULTS, ringSafety: 1, prismSpin: 2, ringWeightDrift: .6, ringWander: .4 };
  assert.ok(ringGovernor(p, 20, ASPECT, 1080).spinTurns !== 0);
  const loop: ReturnType<typeof ringFrame>[] = [], endless: ReturnType<typeof ringFrame>[] = [];
  for (let k = 0; k <= 8; k++) { loop.push(ringFrame(p, k * TAU, 20, ASPECT, 1080)); endless.push(ringFrame(p, k * TAU, 20, ASPECT, 1080, 1, true)); }
  for (const key of ['weight', 'spin', 'lo', 'drift'] as const) {
    const l = loop.map(f => values(f)[key]), e = endless.map(f => values(f)[key]);
    assert.ok(l.every(v => circ(v, l[0], TAU) < 1e-9), `loop ${key} realigns`);
    assert.ok(e.some(v => Math.abs(v - e[0]) > 1e-3), `endless ${key} repeats`);
  }
  // the breath keeps its period: same breath position, same count
  for (let k = 0; k <= 8; k++) assert.ok(Math.abs(endless[k].count - loop[0].count) < 1e-9);
  for (const x of [.13, .5, .77]) assert.ok(Math.abs(ringFrame(p, 5 * TAU + x * TAU, 20, ASPECT, 1080, 1, true).count - ringFrame(p, x * TAU, 20, ASPECT, 1080).count) < 1e-9);
});

// Fastest change per second of weight, lo, centre and spin over 4 s of unwrapped phase.
const rates = (p: Record<string, number>, loop: number, endless: boolean) => {
  const steps = 4000, dt = 4 / steps, r = { weight: 0, lo: 0, centre: 0, spin: 0 };
  let last = ringFrame(p, 0, loop, ASPECT, 1080, 1, endless);
  for (let i = 1; i <= steps; i++) {
    const f = ringFrame(p, TAU * i * dt / loop, loop, ASPECT, 1080, 1, endless);
    r.weight = Math.max(r.weight, Math.abs(f.weight - last.weight) / dt);
    r.lo = Math.max(r.lo, Math.hypot(f.lo[0] - last.lo[0], f.lo[1] - last.lo[1]) / dt);
    r.centre = Math.max(r.centre, Math.hypot(f.centre[0] - last.centre[0], f.centre[1] - last.centre[1]) / dt);
    r.spin = Math.max(r.spin, circ(f.spin, last.spin, TAU) / dt);
    last = f;
  }
  return r;
};

test('endless terms are never faster than loop', () => {
  for (const ringSafety of [0, 1]) for (const [loop, cycles] of [[4, 1], [4, 3], [20, 1]]) {
    const p = { ...DEFAULTS, ...MAXED, ringSafety, cycles };
    const l = rates(p, loop, false), e = rates(p, loop, true);
    for (const key of ['weight', 'lo', 'centre', 'spin'] as const) assert.ok(e[key] <= l[key] + 1e-9, `tier ${ringSafety} loop ${loop} cycles ${cycles} ${key}: endless ${e[key]} > loop ${l[key]}`);
  }
});

test('endless obeys the cap over 72 h', () => {
  const start = TAU * 259200 / 20;
  for (const ringSafety of [0, 1]) {
    const p = { ...createLayer('rings').params, ...MAXED, ringSafety, warp: 1, warpScale: .25, ringTear: 1 };
    const f = ringFrame(p, start, 20, ASPECT, 1080, 1, true);
    for (const v of [f.count, f.flowPhase, f.drift, f.spin, ...f.lo, ...f.centre, f.weight, f.motion, f.tearSteps]) assert.ok(Number.isFinite(v));
    // no loss of motion from precision: a 60th of a second later the slow terms have moved
    const g = ringFrame(p, start + TAU / 20 / 60, 20, ASPECT, 1080, 1, true);
    assert.ok(Math.abs(g.weight - f.weight) > 1e-6 && Math.abs(g.lo[0] - f.lo[0]) + Math.abs(g.lo[1] - f.lo[1]) > 1e-6);
    const m = allMotion(p, 20, ASPECT, 1080, 1, start, true);
    assert.ok(m <= RING_TIERS[ringSafety].edgeHz * 1.02, `measured ${m}`);
  }
});

test('fast real loops hold the cap', () => {
  for (const ringSafety of [0, 1]) for (const loop of [.47, 5]) for (const extra of [{}, MAXED]) {
    const cap = RING_TIERS[ringSafety].edgeHz, p = { ...createLayer('rings').params, ...extra, ringSafety };
    assert.ok(ringGovernor(p, loop, ASPECT, 1080).edgeHz <= cap * 1.02, `tier ${ringSafety} loop ${loop}`);
    assert.ok(allMotion(p, loop, ASPECT, 1080, 1) <= cap * 1.02, `measured, tier ${ringSafety} loop ${loop}`);
  }
  assert.equal(ringLoopSeconds(10, 4), 10 / 4);
  assert.equal(ringLoopSeconds(20, 1, { beats: 1, bpm: 128 }), 60 / 128);
  assert.equal(ringLoopSeconds(10, 0), 3600);
  assert.equal(ringLoopSeconds(10, -2), 3600);
  assert.equal(ringLoopSeconds(10, NaN), 3600);
  assert.equal(ringLoopSeconds(10, Infinity), 3600);
  assert.equal(ringLoopSeconds(10, 2, { beats: 4, bpm: 0 }), 5);
  assert.equal(ringLoopSeconds(10, 2, { beats: 4, bpm: NaN }), 5);
});

test('slew', () => {
  for (const ringSafety of [0, 1]) for (const loop of [4, 20]) {
    const p = { ...DEFAULTS, ringSafety }, g = ringGovernor(p, loop, ASPECT, 1080), frames = Math.round(loop * 60);
    let prev: number | undefined;
    for (let i = 0; i <= frames; i++) {
      const target = ringFrame(p, i / frames * TAU, loop, ASPECT, 1080).count, out = ringSlew(prev, target, 1 / 60, g);
      assert.equal(out, target, `tier ${ringSafety} loop ${loop} frame ${i}: natural count moves faster than slope`);
      prev = out;
    }
    let n = 20;
    for (let i = 0; i < 20000 && n < 200; i++) { const next = ringSlew(n, 200, 1 / 60, g); assert.ok(next - n <= g.slope / 60 + 1e-12 && next > n); n = next; }
    assert.equal(n, 200);
    for (const dt of [0, -1, .3, NaN]) assert.equal(ringSlew(20, 200, dt, g), 200, `dt ${dt}`);
    assert.equal(ringSlew(undefined, 200, 1 / 60, g), 200);
  }
  // Open: the frame carries slope Infinity (the governor keeps the clip's 22 for the breath shape), so the limiter passes through
  const open = ringFrame({ ...DEFAULTS, ringSafety: 2 }, 1, 20, ASPECT, 1080);
  assert.equal(open.slope, Infinity);
  assert.equal(ringSlew(20, 200, 1 / 60, open), 200);
  const show = ringFrame(DEFAULTS, 1, 20, ASPECT, 1080);
  assert.equal(show.slope, ringGovernor(DEFAULTS, 20, ASPECT, 1080).slope);
});

test('slew passes the target through on non-finite values or a bad slope', () => {
  assert.equal(ringSlew(NaN, 50, .016, { slope: 10 }), 50);
  assert.equal(ringSlew(Infinity, 50, .016, { slope: 10 }), 50);
  assert.equal(ringSlew(20, NaN, .016, { slope: 10 }), NaN);
  for (const slope of [0, -3, NaN]) assert.equal(ringSlew(20, 50, .016, { slope }), 50);
});

test('Playback is a Loop or Endless choice on the main surface; only Infinite Tunnel runs Endless', () => {
  const d = INSTRUMENT_PARAMETERS.rings.find(x => x.key === 'ringPlayback')!;
  assert.deepEqual([d.label, d.min, d.max, d.step, d.default, d.advanced ?? false], ['Playback', 0, 1, 1, 0, false]);
  assert.equal(d.description, 'Loop closes exactly and exports. Endless never repeats while playing; exports, Feedback and Slit scan play it as Loop.');
  assert.ok(visibleParameterDefinitions(createLayer('rings')).some(x => x.key === 'ringPlayback'));
  assert.ok(!DEFAULT_PINS.rings.includes('ringPlayback'));
  assert.equal(reactable(d).ok, false);
  assert.ok(choiceKeys.includes('ringPlayback'));
  for (const look of INSTRUMENTS.find(i => i.kind === 'rings')!.looks) {
    const layer = applyPreset(createLayer('rings'), look.id);
    assert.equal(layer.params.ringPlayback, look.id === 'infinite-tunnel' ? 1 : 0, look.id);
    if (look.id === 'infinite-tunnel') assert.equal(layer.params.ringSpacing, 1);
  }
  for (let seed = 1; seed <= 200; seed++) {
    const layer = createLayer('rings'); layer.params.ringPlayback = seed % 2;
    assert.equal(varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, seed * 104729).params.ringPlayback, seed % 2, `seed ${seed}`);
  }
});

test('a rings project saved before Playback loads with Playback Loop and nothing else changed; a saved Playback is kept', () => {
  const project = { ...createProject(), layers: [applyPreset(createLayer('rings'), 'infinite-tunnel')] };
  const kept = validateProject(structuredClone(project)).layers[0].params;
  assert.equal(kept.ringPlayback, 1);
  const old = structuredClone(project); delete old.layers[0].params.ringPlayback;
  const loaded = validateProject(old).layers[0].params;
  assert.deepEqual(loaded, { ...project.layers[0].params, ringPlayback: 0 });
});

test('slew passes the natural breath through with cycles, Tunnel and a short Breath reach', () => {
  for (const ringSafety of [0, 1]) for (const loop of [4, 20]) for (const extra of [{ cycles: 3 }, { ringSpacing: 1 }, { ringHold: 1 }, { ringHold: 1.1, cycles: 2, ringSpacing: 1 }] as Record<string, number>[]) {
    const p: Record<string, number> = { ...DEFAULTS, ringSafety, ...extra }, g = ringGovernor(p, loop, ASPECT, 1080), frames = Math.round(loop * 60);
    let prev: number | undefined;
    for (let i = 0; i <= frames; i++) {
      const target = ringFrame(p, i / frames * TAU, loop, ASPECT, 1080).count, out = ringSlew(prev, target, 1 / 60, g);
      assert.equal(out, target, `${JSON.stringify(extra)} tier ${ringSafety} loop ${loop} frame ${i}`);
      prev = out;
    }
  }
});

// The live hook, driven like the Studio clock at 60 fps. Returns each frame's uniforms.
const LIVE = (layer: (i: number) => Layer, loopAt: (i: number) => number, frames: number, start = 0) => {
  const state = new Map(), out: Record<string, number | number[]>[] = [];
  let t = start, ph = TAU * start / loopAt(0);
  for (let i = 0; i < frames; i++) {
    const loop = loopAt(i);
    out.push(CPU_UNIFORMS.rings!(layer(i), ph % TAU, 1920, 1080, loop, { clock: { motion: t, transition: t, loop }, live: true, state }));
    t += 1 / 60; ph += TAU / 60 / loop;
  }
  return out;
};
const lookLayer = (id: string, params: Record<string, number>): Layer => { const l = applyPreset(createLayer('rings'), id); return { ...l, id: 'fall', params: { ...l.params, ...params } }; };

test('live, a Dense and Sparse fall or rise at the breath peak keeps the whole edge rate under the cap, the jump frame included', () => {
  for (const [id, loop] of [['spiral-bloom', 10], ['static-fan', 2.5], ['infinite-tunnel', 10]] as const) for (const ringSafety of [0, 1]) for (const rise of [false, true]) {
    const cap = RING_TIERS[ringSafety].edgeHz, high = lookLayer(id, { ringSafety, ringsHigh: 260, ringsLow: 40 }), low = lookLayer(id, { ringSafety, ringsHigh: 20, ringsLow: 2 });
    const p = low.params, tunnel = p.ringSpacing > .5, rmax = sampledExtent(p, loop, ASPECT, 1);
    // Even: a ring crosses r_max at N' * r_max; Tunnel: .18 * N' * |ln r| at its worst radius in [.02, r_max].
    const reach = tunnel ? .18 * Math.max(Math.abs(Math.log(.02)), Math.abs(Math.log(rmax))) : rmax;
    // Start at the peak of the Dense 260 breath (x = .5 at phase pi / cycles), held there for a second, then drop.
    const start = Math.PI / p.cycles / TAU * loop + 50 * loop, peakAt = 60, frames = 60 * (ringSafety ? 60 : 200);
    const [before, after] = rise ? [low, high] : [high, low];
    const shot = LIVE(i => i < peakAt ? before : after, () => loop, frames, start - peakAt / 60);
    assert.ok(rise || (shot[peakAt - 1].uRingCount as number) > 40, `${id}: no peak to fall from`);
    const dt = 1 / 60, num = (u: Record<string, number | number[]>, k: string) => u[k] as number, vec = (u: Record<string, number | number[]>, k: string) => u[k] as number[];
    // From the jump frame itself: the other motions are sized from a count that slews with the shown one, so nothing steps.
    for (let i = peakAt; i < frames; i++) {
      const a = shot[i - 1], b = shot[i], n = Math.max(num(a, 'uRingCount'), num(b, 'uRingCount')), gain = n * (tunnel ? .18 / .02 : 1), slope = 2.74;
      const lo = Math.hypot(vec(b, 'uRingLo')[0] - vec(a, 'uRingLo')[0], vec(b, 'uRingLo')[1] - vec(a, 'uRingLo')[1]) / dt;
      const centre = Math.hypot(vec(b, 'uRingCentre')[0] - vec(a, 'uRingCentre')[0], vec(b, 'uRingCentre')[1] - vec(a, 'uRingCentre')[1]) / dt;
      const spin = circ(num(b, 'uRingSpin'), num(a, 'uRingSpin'), TAU) / dt, weight = Math.abs(num(b, 'uRingWeight') - num(a, 'uRingWeight')) / 2 / dt;
      let warp = 0;
      if (p.warp > 0) for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4; v++) {
        const fa = { centre: [0, 0], drift: num(a, 'uPhase'), motion: num(a, 'uMotion') } as unknown as ReturnType<typeof ringFrame>, fb = { ...fa, drift: num(b, 'uPhase'), motion: num(b, 'uMotion') };
        const pa = at(p, fa, u / 4, v / 4, ASPECT, 1), pb = at(p, fb, u / 4, v / 4, ASPECT, 1);
        warp = Math.max(warp, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / dt);
      }
      const total = Math.abs(num(b, 'uRingCount') - num(a, 'uRingCount')) / dt * reach + circ(num(b, 'uRingFlowPhase'), num(a, 'uRingFlowPhase'), 1) / dt
        + 1.6 * p.ringWobble * slope * .7 * p.ringWobbleSpeed * lo + gain * centre + gain * .0042 * p.prismAmount * spin + gain * .0056 * p.prismPatches * slope * .5 * Math.SQRT2 * lo + gain * warp + weight;
      assert.ok(total <= cap * 1.02, `${id} tier ${ringSafety}: ${total.toFixed(2)} Hz > ${cap} at ${((i - peakAt) / 60).toFixed(2)} s, shown ${num(b, 'uRingCount').toFixed(1)}`);
    }
    if (rise) assert.ok(Math.max(...shot.map(u => u.uRingCount as number)) > 40, `${id} tier ${ringSafety}: the count never rose`);
    else assert.ok((shot[frames - 1].uRingCount as number) <= 20 + 1e-9, `${id} tier ${ringSafety}: the count never landed`);
  }
});

test('live, a new whole number of flow turns changes the speed, not the position', () => {
  // Gentle at 2 beats crosses .4 * 3 * loop = 2 at 72 bpm; Show at 1 beat crosses .4 * 8 * loop = 2 at 96 bpm.
  for (const [ringSafety, beats, bpm0, bpm1] of [[0, 2, 71, 73], [0, 2, 73, 71], [1, 1, 95, 97]] as const) {
    const cap = RING_TIERS[ringSafety].edgeHz, layer = lookLayer('prism-breath', { ringSafety, ringFlow: 2 });
    const loopAt = (i: number) => beats * 60 / (bpm0 + (bpm1 - bpm0) * i / 120);
    assert.notEqual(ringGovernor(layer.params, loopAt(0), ASPECT, 1080).flow, ringGovernor(layer.params, loopAt(120), ASPECT, 1080).flow);
    const shot = LIVE(() => layer, loopAt, 121);
    let moved = 0;
    for (let i = 1; i < shot.length; i++) {
      const d = circ(shot[i].uRingFlowPhase as number, shot[i - 1].uRingFlowPhase as number, 1);
      assert.ok(d <= .4 * cap / 60 + 1e-9, `tier ${ringSafety} frame ${i}: flow jumped ${d.toFixed(3)} of a ring`);
      moved += d;
    }
    assert.ok(moved > .1, 'flow stood still');
  }
});

test('live, a Dense link that changes the whole Prism spin turns changes the speed, not the position', () => {
  for (const id of ['static-fan', 'facet-halo']) for (const ringSafety of [0, 1]) for (const key of ['ringsHigh', 'ringsLow']) {
    const loop = 10, base = lookLayer(id, { ringSafety }), turns = Math.abs(base.params.prismSpin);
    const at_ = (i: number) => lookLayer(id, { ringSafety, [key]: key === 'ringsHigh' ? 20 + 240 * i / 120 : 2 + 38 * i / 120 });
    const seen = new Set(Array.from({ length: 121 }, (_, i) => ringGovernor(at_(i).params, loop, ASPECT, 1080).spinTurns));
    const shot = LIVE(at_, () => loop, 121);
    for (let i = 1; i < shot.length; i++) {
      const d = circ(shot[i].uRingSpin as number, shot[i - 1].uRingSpin as number, TAU);
      assert.ok(d <= TAU * turns / loop / 60 + 1e-9, `${id} tier ${ringSafety} ${key} frame ${i}: spin jumped ${(d / TAU).toFixed(3)} turn (turns seen ${[...seen]})`);
    }
  }
  // At least one of these sweeps really changes the whole turns, or the check above proves nothing.
  assert.ok(new Set(Array.from({ length: 121 }, (_, i) => ringGovernor(lookLayer('static-fan', { ringSafety: 1, ringsHigh: 20 + 240 * i / 120 }).params, 10, ASPECT, 1080).spinTurns)).size > 1);
});
