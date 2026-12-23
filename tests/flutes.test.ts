import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { FLUTE_CHOICES, FLUTE_TIERS, fluteLimitNote, capContrast, lobeAt, fluteFrame, type FluteFrame } from '../src/core/flutes';
import { INSTRUMENT_PARAMETERS } from '../src/core/instruments';
import { PRESETS, applyPreset, createLayer, varyLayer, visibleParameterDefinitions } from '../src/core/project';
import { instrumentFragment } from '../src/rendering/instrument-shaders';

const TAU = Math.PI * 2;
const fract = (v: number) => v - Math.floor(v);
const lcg = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
// Task 2's table: key -> [min, max, step, default]. Own keys only; the shared ones are added below.
const RANGES: Record<string, [number, number, number, number]> = {
  glassSafety: [0, 2, 1, 1], marbleDrift: [0, 1, .01, .5], marbleFlow: [0, 1, .01, .5], fluteWidth: [0, 1, .005, .285], fluteRib: [.1, .6, .01, .3],
  fluteSoft: [0, 1, .01, .2], paneOpen: [.35, 1, .01, .7], paneBreath: [0, 1, .01, .8], paneSeamA: [.2, .7, .005, .5], paneSeamB: [.6, .95, .005, .86],
  fluteSway: [0, 1, .01, .3], warp: [0, 1, .01, 0], warpScale: [.25, 6, .01, 1.2], motion: [0, 1, .01, 1], cycles: [1, 8, 1, 1], phaseOffset: [0, 1, .01, 0],
};
const DEFAULTS: Record<string, number> = Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, r[3]]));
const randomParams = (rnd: () => number): Record<string, number> => Object.fromEntries(Object.entries(RANGES).map(([k, [lo, hi, step]]) => { const v = lo + rnd() * (hi - lo); return [k, step >= 1 ? Math.round(v) : v]; }));
const circ = (a: number, b: number) => { const d = Math.abs(fract(a) - fract(b)); return Math.min(d, 1 - d); };
// The governed warp moves the field by up to warp*.7*.3*motion/warpScale per radian of the orbit (domainAt).
const warpReach = (f: FluteFrame, p: Record<string, number>) => f.warp * .7 * .3 * (p.motion ?? 1) / (p.warpScale ?? 1.2);
const flowRateOf = (f: FluteFrame, cycles: number, loop: number, p: Record<string, number> = {}) => (f.flowDist * cycles / loop + (f.orbit + f.swayAmp + warpReach(f, p)) * TAU * cycles / loop) / lobeAt(p.marbleSpread ?? 1.4);

test('the tiers are Gentle, Show, Open', () => {
  assert.deepEqual(FLUTE_TIERS.map(t => t.name), ['Gentle', 'Show', 'Open']);
  assert.equal(FLUTE_TIERS[2].edgeHz, Infinity);
  const { name: _g, ...gentle } = FLUTE_TIERS[0], { name: _s, ...show } = FLUTE_TIERS[1];
  assert.deepEqual(gentle, { contrast: .2, flowHz: 1, edgeHz: 3, pixelFloor: 3, driftRate: .05, breathFloor: 8 });
  assert.deepEqual(show, { contrast: .4, flowHz: 2.5, edgeHz: 3, pixelFloor: 2, driftRate: .12, breathFloor: 4 });
});

test('the pitch holds 12 to 60 ribs across the window at every shape', () => {
  for (const aspect of [9 / 16, 1, 16 / 9, 32 / 9]) for (let i = 0; i < 100; i++) {
    const f = fluteFrame(DEFAULTS, i / 100 * TAU, 20, aspect, 1080), ribs = f.window * aspect / f.pitch;
    assert.ok(ribs >= 12 - 1e-9 && ribs <= 60 + 1e-9, `${ribs} ribs at aspect ${aspect}`);
  }
});

// Rib counts (window * aspect / pitch) over one full cycle at the default Breath, motion 1.
const cycleRibs = (aspect: number, w: number, extra: Record<string, number> = {}) => {
  const ribs = Array.from({ length: 128 }, (_, i) => { const f = fluteFrame({ ...DEFAULTS, fluteWidth: w, ...extra }, i / 128 * TAU, 20, aspect, 1080); return f.window * aspect / f.pitch; });
  return { min: Math.min(...ribs), max: Math.max(...ribs) };
};
const widest = (aspect: number, w: number, extra: Record<string, number> = {}) => { const f = fluteFrame({ ...DEFAULTS, fluteWidth: w, ...extra }, Math.PI, 20, aspect, 1080); return f.window * aspect / f.pitch; };

test('flute width reaches both ends over a breath cycle at the default Breath, at every shape', () => {
  for (const aspect of [9 / 16, 1, 16 / 9, 32 / 9]) {
    assert.ok(Math.abs(cycleRibs(aspect, 0).max - 60) <= .5, `w 0 max ${cycleRibs(aspect, 0).max} at ${aspect}`); // 60 at the narrowest window, fewer when it opens
    assert.ok(Math.abs(cycleRibs(aspect, 1).min - 12) <= .5, `w 1 min ${cycleRibs(aspect, 1).min} at ${aspect}`); // 12 at the widest window
    const wide = [0, .25, .5, .75, 1].map(w => widest(aspect, w));
    for (let i = 1; i < wide.length; i++) assert.ok(wide[i] < wide[i - 1], `${wide} at ${aspect}`);
    assert.ok(new Set(wide.map(Math.round)).size >= 4, `${wide} at ${aspect}`);
    assert.ok(Math.abs(cycleRibs(aspect, .05).max - cycleRibs(aspect, .5).max) >= 8 || Math.abs(cycleRibs(aspect, .05).min - cycleRibs(aspect, .5).min) >= 8, `w .05 vs .5 at ${aspect}`);
    let last = cycleRibs(aspect, 0);
    for (let i = 1; i <= 20; i++) {
      const r = cycleRibs(aspect, i * .05);
      assert.ok(Math.abs(r.min - last.min) > 1e-6 || Math.abs(r.max - last.max) > 1e-6, `w ${i * .05} repeats the range of ${(i - 1) * .05} at ${aspect}`);
      last = r;
    }
  }
});

test('flute width spans 60 to 12 ribs with the window held, at every shape', () => {
  for (const aspect of [9 / 16, 1, 16 / 9, 32 / 9]) {
    const ribs = (w: number) => widest(aspect, w, { motion: 0, paneOpen: .7, paneBreath: 0 });
    assert.ok(Math.abs(ribs(0) - 60) <= .5 && Math.abs(ribs(1) - 12) <= .5, `${ribs(0)} ${ribs(1)} at ${aspect}`);
    assert.ok(new Set([0, .25, .5, .75, 1].map(ribs).map(Math.round)).size >= 5);
  }
});

test('the widest-window pitch does not depend on motion (the clamp is idle)', () => {
  for (const aspect of [9 / 16, 16 / 9]) for (const w of [.1, .5, .9]) {
    const at = (motion: number) => fluteFrame({ ...DEFAULTS, fluteWidth: w, motion }, Math.PI, 20, aspect, 1080).pitch;
    assert.ok(Math.abs(at(1) - at(0)) < 1e-12, `w ${w} at ${aspect}`);
  }
});

test('ribs stay still while the window breathes', () => {
  const at = (breath: number, i: number) => fluteFrame({ ...DEFAULTS, fluteWidth: .5, motion: 1, paneBreath: breath }, i / 40 * TAU, 20, 16 / 9, 1080);
  for (let i = 0; i < 40; i++) assert.ok(Math.abs(at(0, i).pitch - at(0, 0).pitch) < 1e-9);
  assert.ok(Math.abs(at(.8, 0).pitch - at(.8, 20).pitch) > 1e-4, 'breath narrows the ribs');
  // pitch / (1 - .47 * breath * (1 - b)) is the base the ribs are anchored to, constant over the whole cycle; b comes back from the window.
  const breath = .8, open = DEFAULTS.paneOpen, base = (i: number) => { const f = at(breath, i), b = (f.window - open) / ((1 - open) * breath); return f.pitch / (1 - .47 * breath * (1 - b)); };
  for (let i = 0; i < 40; i++) assert.ok(Math.abs(base(i) - base(0)) < 1e-9, `phase ${i}`);
});

const sweep = (seed: number, each: (p: Record<string, number>, loop: number, aspect: number, height: number, view: number, tier: typeof FLUTE_TIERS[number]) => void) => {
  const rnd = lcg(seed);
  for (const tier of [0, 1]) for (let i = 0; i < 200; i++) {
    const p = { ...randomParams(rnd), glassSafety: tier };
    each(p, 1 + rnd() * 299, .6 + rnd() * 2.4, 400 + rnd() * 3000, 1 + rnd() * 3, FLUTE_TIERS[tier]);
  }
};

test('rib edges never cycle faster than the tier cap', () => {
  sweep(7, (p, loop, aspect, height, view) => {
    let last = 1 / fluteFrame(p, 0, loop, aspect, height, view).pitch, fastest = 0;
    for (let k = 1; k <= 600; k++) { const now = 1 / fluteFrame(p, k / 600 * TAU, loop, aspect, height, view).pitch; fastest = Math.max(fastest, .5 * aspect * Math.abs(now - last) / (loop / 600)); last = now; }
    assert.ok(fastest <= 3 * 1.02, `measured ${fastest} Hz`);
    assert.ok(fluteFrame(p, 0, loop, aspect, height, view).edgeHz <= 3 + 1e-9);
  });
});

test('flow, sway and warp never exceed the tier rate', () => {
  let limited = 0;
  sweep(11, (p, loop, aspect, height, view, tier) => {
    const f = fluteFrame(p, 1, loop, aspect, height, view), rate = flowRateOf(f, p.cycles, loop, p);
    assert.ok(f.warp <= p.warp + 1e-12, 'the governed warp never grows');
    assert.ok(rate <= tier.flowHz * 1.001, `${rate} > ${tier.flowHz}`);
    assert.ok(Math.abs(f.flowRate - rate) <= 1e-12 * Math.max(1, rate));
    if (f.limits.includes('flow')) { limited++; assert.ok(rate >= tier.flowHz * .999, 'the governor took more than it had to'); }
  });
  assert.ok(limited > 0, 'the sweep never reached the flow cap');
});

test('colour drift never exceeds the tier rate', () => {
  let limited = 0;
  sweep(13, (p, loop, aspect, height, view, tier) => {
    let peak = 0;
    for (let i = 0; i < 200; i++) peak = Math.max(peak, Math.abs(fluteFrame(p, i / 200 * TAU, loop, aspect, height, view).drift));
    const f = fluteFrame(p, 0, loop, aspect, height, view);
    assert.ok(f.driftRate <= tier.driftRate * (1 + 1e-9), `${f.driftRate} > ${tier.driftRate}`);
    assert.ok(peak * TAU * p.cycles / loop <= tier.driftRate * (1 + 1e-9) + 1e-12);
    assert.ok(peak <= .6 + 1e-12);
    if (f.limits.includes('drift')) { limited++; assert.ok(f.driftRate >= tier.driftRate * .999); }
  });
  assert.ok(limited > 0, 'the sweep never reached the drift cap');
});

test('the contrast cap keeps Michelson at or under the cap', () => {
  const rnd = lcg(3);
  for (const cap of [.2, .4]) for (let i = 0; i < 1000; i++) {
    const rib = .01 + rnd() * .99, body = .01 + rnd() * .99, r = capContrast(rib, body, cap), inside = Math.abs(rib - body) / (rib + body) <= cap;
    assert.ok(Math.abs(r - body) / (r + body) <= cap + 1e-9, `${r} vs ${body}`);
    if (inside) assert.equal(r, rib);
    assert.equal(Math.sign(r - body), Math.sign(rib - body));
    assert.equal(capContrast(rib, body, 1), rib);
  }
  assert.ok(capContrast(1, .1, .2) < 1 && capContrast(.1, 1, .2) > .1, 'both sides are moved');
});

test('the breath swing follows the period floor, never the loop', () => {
  const at = (tier: number, x: number) => fluteFrame({ ...DEFAULTS, glassSafety: tier }, x * TAU, 2, 9 / 16, 1080);
  const swing = (tier: number) => Math.abs(at(tier, .5).pitch - at(tier, 0).pitch);
  assert.ok(swing(2) > 1e-3, 'Open swings');
  assert.ok(swing(0) <= .25 * swing(2) + 1e-12, `${swing(0)} vs ${swing(2)}`);
  assert.ok(at(0, 0).limits.includes('breath'));
  assert.ok(!at(2, 0).limits.includes('breath'));
});

test('the frame closes over the loop', () => {
  const rnd = lcg(5);
  for (const tier of [0, 1, 2]) for (let cycles = 1; cycles <= 8; cycles++) for (let i = 0; i < 6; i++) {
    const p = { ...randomParams(rnd), glassSafety: tier, cycles, phaseOffset: i % 2 ? 0 : rnd() }, loop = 1 + rnd() * 299;
    const a = fluteFrame(p, 0, loop, 16 / 9, 1080), b = fluteFrame(p, TAU, loop, 16 / 9, 1080);
    for (const key of Object.keys(a) as (keyof FluteFrame)[]) {
      if (key === 'limits') { assert.deepEqual(a.limits, b.limits); continue; }
      if (key === 'flowA' || key === 'flowB') { assert.ok(circ(a[key], b[key]) < 1e-9, `${key} ${a[key]} vs ${b[key]}`); continue; }
      assert.ok(Math.abs(a[key] - b[key]) < 1e-9, `${key} ${a[key]} vs ${b[key]} (tier ${tier}, cycles ${cycles})`);
    }
  }
});

test('the two flow copies cross-fade to zero at their wrap', () => {
  const mixOf = (flowA: number) => 1 - Math.abs(2 * flowA - 1);
  const f0 = fluteFrame(DEFAULTS, 0, 20, 16 / 9, 1080), fHalf = fluteFrame(DEFAULTS, TAU / 2, 20, 16 / 9, 1080);
  assert.equal(f0.flowA, 0); assert.equal(f0.flowMix, 0);
  assert.equal(fHalf.flowA, .5); assert.equal(fHalf.flowMix, 1);
  for (let i = 0; i < 50; i++) {
    const f = fluteFrame(DEFAULTS, (i + .37) / 50 * TAU, 20, 16 / 9, 1080);
    assert.equal(f.flowMix, mixOf(f.flowA));
    assert.ok(Math.abs(f.flowMix + mixOf(f.flowB) - 1) < 1e-12);
  }
});

test('motion 0 holds one picture', () => {
  const p: Record<string, number> = { ...DEFAULTS, motion: 0, fluteWidth: .5 }, a = fluteFrame(p, 0, 20, 16 / 9, 1080);
  assert.deepEqual(fluteFrame(p, 1, 20, 16 / 9, 1080), a);
  assert.deepEqual(fluteFrame(p, 4, 20, 16 / 9, 1080), a);
  assert.equal(a.window, p.paneOpen + (1 - p.paneOpen) * p.paneBreath);
  const nar = 1 - .47 * p.paneBreath, pMin = p.paneOpen * 16 / 9 / 60 / nar, pMax = a.window * 16 / 9 / 12;
  assert.ok(Math.abs(a.pitch - pMin * (pMax / pMin) ** p.fluteWidth) < 1e-12); // the clamp is idle at a held window
  for (const key of ['flowDist', 'orbit', 'swayAmp', 'drift'] as const) assert.equal(a[key], 0, key);
});

test('seam B stays at least .1 below seam A', () => {
  const f = fluteFrame({ ...DEFAULTS, paneSeamA: .9, paneSeamB: .2 }, 1, 20, 16 / 9, 1080);
  assert.ok(Number.isFinite(f.seamA) && Number.isFinite(f.seamB));
  assert.ok(f.seamB >= f.seamA + .1 - 1e-12 && f.seamB <= .98);
});

test('the pixel floor follows height and view scale', () => {
  const p = { ...DEFAULTS, glassSafety: 0, fluteWidth: 0, fluteRib: .1 };
  assert.ok(fluteFrame(p, 0, 20, 16 / 9, 270).limits.includes('ribs'));
  assert.ok(!fluteFrame(p, 0, 20, 16 / 9, 2160).limits.includes('ribs'));
  assert.deepEqual(fluteFrame(p, 0, 20, 16 / 9, 1080, 8), fluteFrame(p, 0, 20, 16 / 9, 135, 1));
  assert.equal(fluteFrame(p, 0, 20, 16 / 9, 270).floorPx, 3);
});

test('missing keys and non-finite inputs fall back', () => {
  for (const f of [fluteFrame({}, 0, 20, 16 / 9, 1080), fluteFrame({}, NaN, NaN, NaN, NaN, NaN), fluteFrame(DEFAULTS, 1, 0, 0, 0, 0), fluteFrame(DEFAULTS, 1, -3, -2, -1, -1)])
    for (const [key, v] of Object.entries(f)) if (key !== 'limits') assert.ok(Number.isFinite(v), `${key} = ${v}`);
  assert.deepEqual(fluteFrame({}, 1, 20, 16 / 9, 1080), fluteFrame(DEFAULTS, 1, 20, 16 / 9, 1080));
  assert.deepEqual(fluteFrame(DEFAULTS, 1, NaN, NaN, NaN, NaN), fluteFrame(DEFAULTS, 1, 20, 16 / 9, 1080, 1));
});

test('every output is finite across a 10,000-value fuzz', () => {
  const rnd = lcg(99), wild = () => { const r = rnd(); return r < .03 ? NaN : r < .05 ? Infinity : r < .07 ? -Infinity : (rnd() - .5) * 20; };
  for (let i = 0; i < 10000; i++) {
    const p = i % 2 ? Object.fromEntries(Object.keys(RANGES).map(k => [k, wild()])) : randomParams(rnd);
    const f = fluteFrame(p, wild() * 3, i % 3 ? rnd() * 400 : wild(), i % 5 ? .3 + rnd() * 4 : wild(), i % 7 ? 100 + rnd() * 4000 : wild(), i % 11 ? .1 + rnd() * 20 : wild());
    for (const [key, v] of Object.entries(f)) if (key !== 'limits') assert.ok(Number.isFinite(v), `${key} = ${v}`);
    assert.ok(f.seamB >= f.seamA + .1 - 1e-12 && f.seamB <= .98 + 1e-12);
  }
});

test('the fluted kind has the spec parameters and hides what does not apply', () => {
  const layer = createLayer('fluted'), shown = (fluteGlass: number) => visibleParameterDefinitions({ ...layer, params: { ...layer.params, fluteGlass } }).map(d => d.key), keys = shown(.5), mine = /^(flute|pane[A-Z]|marble|glass)/, own = INSTRUMENT_PARAMETERS.fluted.filter(d => mine.test(d.key));
  for (const k of [...own.filter(d => !d.advanced).map(d => d.key), 'scale', 'motion', 'cycles', 'hue', 'flowDirection']) assert.ok(keys.includes(k), k);
  for (const k of ['lightHeight', 'fillLight', 'anisotropy', 'sheenAngle', 'clearcoat', 'lightAngle', 'roughness', 'travel', 'eddyScale', 'phrase', 'organic']) assert.ok(!keys.includes(k), k);
  // Fully clear ribs draw no band of their own and one unbroken sheet, so those dials would do nothing.
  const clear = shown(1); for (const k of ['fluteLens', 'fluteRib', 'fluteTint', 'paneJag', 'paneSeamA', 'paneSeamB']) assert.ok(!clear.includes(k), k);
  assert.equal(layer.params.glassSafety, 1);
  assert.equal(layer.params.scale, 1);
  assert.equal(layer.params.motion, 1);
  for (const [kind, defs] of Object.entries(INSTRUMENT_PARAMETERS)) if (kind !== 'fluted') for (const d of defs) assert.ok(!mine.test(d.key), `${kind}.${d.key}`);
  assert.match(own.find(d => d.key === 'glassSafety')!.description!, /certified/);
  assert.deepEqual(INSTRUMENT_PARAMETERS.fluted.filter(d => d.step >= 1 && (mine.test(d.key) || d.key === 'cycles')).map(d => d.key).sort(), ['cycles', 'glassSafety', 'glassScene']);
  const banned = /^(columns|gap|stagger|depth|edge|lens|wobble|fade|split|colourDrift|flow|splitAngle|hold|contrast|breath|ring|prism)/;
  for (const d of own) assert.ok(!banned.test(d.key), d.key);
});

test('the fallback defaults equal the declared defaults', () => {
  const declared = Object.fromEntries(INSTRUMENT_PARAMETERS.fluted.map(d => [d.key, d.default]));
  for (const k of Object.keys(RANGES)) if (k !== 'phaseOffset') assert.equal(declared[k], DEFAULTS[k], k);
  for (const phase of [0, 1.3, 4, TAU * .9]) for (const aspect of [16 / 9, 9 / 16]) assert.deepEqual(fluteFrame({}, phase, 20, aspect, 1080), fluteFrame(declared, phase, 20, aspect, 1080), `${phase} ${aspect}`);
});

test('instrumentFragment("fluted") declares every uGlass uniform the hook sets', () => {
  const source = instrumentFragment('fluted');
  for (const name of ['uGlassWindow', 'uGlassPitch', 'uGlassSeam', 'uGlassFlowA', 'uGlassFlowB', 'uGlassFlowMix', 'uGlassFlowDist', 'uGlassOrbit', 'uGlassSwayAmp', 'uGlassAngle', 'uGlassDrift', 'uGlassContrast', 'uGlassSoft', 'uGlassFloor'])
    assert.match(source, new RegExp(`uniform (float|vec2) [^;]*\\b${name}\\b`), name);
});

test('a high Warp at Gentle with cycles 8 and a 2 s loop is scaled down so the total rate stays at or under 1 luminance cycle/s', () => {
  const p = { ...DEFAULTS, glassSafety: 0, cycles: 8, warp: 1, warpScale: .25 }, f = fluteFrame(p, 1, 2, 16 / 9, 1080);
  assert.ok(f.warp < p.warp, `${f.warp}`);
  assert.ok(flowRateOf(f, 8, 2, p) <= FLUTE_TIERS[0].flowHz * 1.001, `${flowRateOf(f, 8, 2, p)}`);
  assert.ok(f.limits.includes('flow'));
});

test('warp 0 leaves the frame unchanged', () => {
  for (const phase of [0, 1.3, 4]) {
    const { warp, ...a } = fluteFrame({ ...DEFAULTS, warp: 0 }, phase, 20, 16 / 9, 1080);
    const { warp: _w, ...b } = fluteFrame((({ warp: _x, ...rest }) => rest)(DEFAULTS), phase, 20, 16 / 9, 1080);
    assert.equal(warp, 0);
    assert.deepEqual(a, b);
  }
});

test('at motion 0 the warp passes through and adds no flow', () => {
  const p = { ...DEFAULTS, motion: 0, warp: .8 }, f = fluteFrame(p, 2, 20, 16 / 9, 1080);
  assert.equal(f.warp, .8);
  assert.equal(flowRateOf(f, 1, 20, p), 0);
  assert.equal(f.flowRate, 0);
});

test('every fluted look keeps the safe tier and a unique palette', () => {
  const looks = PRESETS.filter(p => p.kind === 'fluted');
  assert.deepEqual(looks.map(l => l.id), ['marble-glass', 'lamp-glass', 'night-beams', 'glacier', 'indigo-ink', 'neon-ribs', 'moss-gold', 'pastel-calm']);
  for (const look of looks) {
    const layer = applyPreset(createLayer('fluted'), look.id);
    assert.ok(layer.params.scale <= 1, `${look.id}: above 1 the colour moves faster than the Safety tier counts`);
    assert.equal(layer.params.glassSafety, 1, look.id);
  }
  assert.equal(new Set(looks.map(l => JSON.stringify(l.palette))).size, looks.length);
});

test('Randomize never moves the Safety tier', () => {
  for (const tier of [0, 1, 2]) for (const strength of [.65, 1]) {
    const layer = createLayer('fluted'); layer.params.glassSafety = tier;
    assert.equal(varyLayer(layer, strength, { palette: false, structure: false, motion: false, material: false }).params.glassSafety, tier);
  }
});

test('a wide Spread tightens the flow governor so luminance cycles stay under the cap', () => {
  const base = { ...DEFAULTS, glassSafety: 0, cycles: 8, marbleFlow: 1, fluteSway: 1 }, wide = { ...base, marbleSpread: 3 }, def = { ...base, marbleSpread: 1.4 };
  const a = fluteFrame(def, 1, 20, 16 / 9, 1080), b = fluteFrame(wide, 1, 20, 16 / 9, 1080);
  assert.ok(flowRateOf(b, 8, 20, wide) <= FLUTE_TIERS[0].flowHz * 1.001, `${flowRateOf(b, 8, 20, wide)}`);
  assert.ok(flowRateOf(a, 8, 20, def) <= FLUTE_TIERS[0].flowHz * 1.001);
  assert.ok(a.limits.includes('flow') && b.limits.includes('flow'));
  assert.ok(b.flowDist < a.flowDist, `${b.flowDist} >= ${a.flowDist}`);
  assert.equal(fluteFrame({ ...def, marbleSpread: .5 }, 1, 20, 16 / 9, 1080).flowDist, a.flowDist, 'below the default Spread nothing changes');
});

test('limits never names contrast', () => {
  const rnd = lcg(5);
  for (let i = 0; i < 300; i++) for (const tier of [0, 1, 2]) for (const loop of [2, 10, 60]) for (const aspect of [9 / 16, 1, 16 / 9, 32 / 9]) {
    const limits: string[] = fluteFrame({ ...randomParams(rnd), glassSafety: tier }, rnd() * TAU, loop, aspect, 1080).limits;
    assert.ok(!limits.includes('contrast'), `${tier} ${loop} ${aspect}`);
  }
});

test('limits is empty when nothing binds', () => {
  assert.deepEqual(fluteFrame({ ...DEFAULTS, glassSafety: 2, motion: 0 }, 0, 10, 16 / 9, 2160).limits, []);
  const calm = fluteFrame({ ...DEFAULTS, glassSafety: 0, marbleFlow: 0, marbleDrift: 0, paneBreath: 0, motion: 1 }, 0, 60, 16 / 9, 2160).limits;
  for (const k of ['breath', 'flow', 'drift']) assert.ok(!calm.includes(k as never), k);
});

test('FLUTE_CHOICES lists the tier names in order', () => {
  assert.deepEqual(FLUTE_CHOICES.glassSafety, ['Gentle', 'Show', 'Open']);
});

test('the limit note lists what is limited in a fixed order, and is empty when nothing is', () => {
  assert.equal(fluteLimitNote({ ...DEFAULTS, glassSafety: 2, motion: 0 }, 10, 16 / 9, 2160), '');
  const note = fluteLimitNote(DEFAULTS, 10, 16 / 9, 2160);
  assert.match(note, /^Limited here: (breath|flow|drift|ribs)(, (breath|flow|drift|ribs))*$/);
  assert.ok(note.indexOf('breath') < note.indexOf('drift'));
});

test('the limit note follows the layer zoom: zoomed out, fine ribs fall under the pixel floor', () => {
  const fine = { ...DEFAULTS, fluteWidth: .1 }; // 1080 px tall: the thinnest rib is about 9 px at scale 1 and 1.9 px at scale .2, under Show's 2 px floor
  assert.ok(!fluteLimitNote(fine, 10, 16 / 9, 1080).includes('ribs'));
  assert.ok(fluteLimitNote(fine, 10, 16 / 9, 1080, 1 / .2).includes('ribs'));
});

test('limits names breath, flow and drift only when the layer has that motion', () => {
  const at = (extra: Record<string, number>, loop: number, tier: number) => fluteFrame({ ...DEFAULTS, glassSafety: tier, cycles: 2, ...extra }, 0, loop, 16 / 9, 2160).limits;
  for (const tier of [0, 1]) for (const loop of [3, 10]) for (const extra of [{ motion: 0 }, { paneBreath: 0 }] as Record<string, number>[]) assert.ok(!at(extra, loop, tier).includes('breath'), `${tier} ${loop} ${JSON.stringify(extra)}`);
  assert.ok(at({ motion: 1, paneBreath: .8 }, 10, 0).includes('breath'));
  for (const tier of [0, 1]) for (const loop of [3, 10]) {
    assert.ok(!at({ marbleDrift: 0 }, loop, tier).includes('drift'), `drift ${tier} ${loop}`);
    assert.ok(!at({ marbleFlow: 0, fluteSway: 0, warp: 0 }, loop, tier).includes('flow'), `flow ${tier} ${loop}`);
    assert.ok(!at({ motion: 0 }, loop, tier).some(l => l !== 'ribs'), `motion 0 ${tier} ${loop}`);
  }
});
