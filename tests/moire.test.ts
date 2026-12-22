import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { MOIRE_TIERS, MoireHold, SPOKE_CORE, moireFrame, moireLimitNote } from '../src/core/moire';
import { fluteFrame } from '../src/core/flutes';
import { CPU_UNIFORMS } from '../src/rendering/InstrumentRenderer';
import { INSTRUMENTS, INSTRUMENT_PARAMETERS } from '../src/core/instruments';
import { PRESETS, applyPreset, createLayer, varyLayer } from '../src/core/project';

const TAU = Math.PI * 2, ASPECT = 16 / 9;
const lcg = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const base = () => createLayer('moire').params;
const own = INSTRUMENT_PARAMETERS.moire.filter(d => d.key.startsWith('moire') || ['cycles', 'motion', 'scale'].includes(d.key));
const random = (rnd: () => number) => Object.fromEntries(own.map(d => { const v = d.min + rnd() * (d.max - d.min); return [d.key, d.step >= 1 ? Math.round(v) : v]; }));

/** The second grating's rulings passing a point, written out again from the shader. */
const count = (p: Record<string, number>, phase: number, loop: number, x: number, y: number, frame?: ReturnType<typeof moireFrame>): number[] => {
  const f = frame ?? moireFrame(p, phase, loop, ASPECT), c = Math.cos(f.angle), s = Math.sin(f.angle), dx = x - f.shift[0], dy = y - f.shift[1];
  const g = (1 + p.moireSwell * (x * x + y * y)) * (p.moireForm === 2 ? 1 : 1 + p.moireDetune), qx = (c * dx - s * dy) * g, qy = (s * dx + c * dy) * g, n = p.moireLines;
  return (p.moireForm === 0 ? [qx * n] : p.moireForm === 1 ? [Math.hypot(qx, qy) * n] : p.moireForm === 2 ? [Math.atan2(qy, qx) / TAU * f.spokesB] : [qx * n, qy * n]).map(v => v + f.slide);
};

test('no fringe passes any point faster than the tier allows', () => {
  const rnd = lcg(7);
  for (let i = 0; i < 400; i++) {
    const tier = i % 2, p = { ...random(rnd), moireSafety: tier } as Record<string, number>, loop = .5 + rnd() * 30, cap = MOIRE_TIERS[tier].fringeHz, e = 1e-5;
    const f = moireFrame(p, 1, loop, ASPECT);
    assert.ok(f.fringeHz <= cap + 1e-6 && f.colourHz <= cap + 1e-6, `reported ${f.fringeHz} / ${f.colourHz}`);
    for (let k = 0; k < 24; k++) {
      const x = (rnd() - .5) * ASPECT * p.scale, y = (rnd() - .5) * p.scale, phase = rnd() * TAU;
      const at = moireFrame(p, phase, loop, ASPECT).shift;
      if (p.moireForm === 2 && Math.hypot(x - at[0], y - at[1]) < SPOKE_CORE) continue;
      const a = count(p, phase, loop, x, y), b = count(p, phase + e, loop, x, y), wrap = p.moireForm === 2 ? moireFrame(p, 0, loop, ASPECT).spokesB : 0;
      const hz = a.reduce((sum, v, j) => { let d = Math.abs(b[j] - v); if (wrap) d = Math.min(d, Math.abs(wrap - d)); return sum + d; }, 0) / (e / TAU * loop);
      assert.ok(hz <= cap * 1.001 + 1e-3, `form ${p.moireForm} tier ${tier} loop ${loop.toFixed(2)}: ${hz.toFixed(3)} > ${cap}`);
    }
  }
});

test('every motion closes the loop, and Motion 0 holds one picture', () => {
  const rnd = lcg(3), whole = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;
  for (let i = 0; i < 200; i++) {
    const p = { ...random(rnd), moireSafety: i % 3, phaseOffset: rnd() } as Record<string, number>, a = moireFrame(p, .4, 10, ASPECT), b = moireFrame(p, .4 + TAU, 10, ASPECT);
    assert.ok(Math.abs(a.angle - b.angle) < 1e-9 && Math.abs(a.shift[0] - b.shift[0]) < 1e-9 && Math.abs(a.shift[1] - b.shift[1]) < 1e-9);
    assert.ok(whole(b.slide - a.slide) && whole(b.colour - a.colour));
    assert.deepEqual(moireFrame({ ...p, motion: 0 }, 1, 10, ASPECT), moireFrame({ ...p, motion: 0 }, 4, 10, ASPECT));
  }
});

test('Spokes only take whole colour runs, so their own seam cannot show', () => {
  for (const moireBands of [.05, .35, 1.4, 2.6]) assert.ok(Number.isInteger(moireFrame({ ...base(), moireForm: 2, moireBands }, 1, 10, ASPECT).bands));
  assert.equal(moireFrame({ ...base(), moireBands: .35 }, 1, 10, ASPECT).bands, .35);
});

test('the note names what is held back; Open holds nothing', () => {
  const wild = { ...base(), moireSlide: 6, moireCycle: 6, moireOrbit: 1, cycles: 8 };
  assert.equal(moireLimitNote(wild, 2, ASPECT), 'Limited here: slide, colour, orbit and sweep');
  assert.equal(moireLimitNote({ ...wild, moireSafety: 2 }, 2, ASPECT), '');
  assert.equal(moireLimitNote({ ...wild, motion: 0 }, 2, ASPECT), '');
});

test('every look runs unlimited at Show on the default 10 s loop, and Vary leaves Safety alone', () => {
  for (const look of INSTRUMENTS.find(i => i.kind === 'moire')!.looks) {
    assert.ok(PRESETS.some(p => p.id === look.id));
    const layer = applyPreset(createLayer('moire'), look.id);
    assert.equal(layer.params.moireSafety, 1);
    assert.equal(moireLimitNote(layer.params, 10, ASPECT), '', look.id);
  }
  const layer = createLayer('moire'); layer.params.moireSafety = 0;
  assert.equal(varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }).params.moireSafety, 0);
});

test('no Rings or Spokes look lets its two centres meet, where the fan would collapse into one flat fringe', () => {
  for (const look of INSTRUMENTS.find(i => i.kind === 'moire')!.looks) {
    const p = applyPreset(createLayer('moire'), look.id).params;
    if (p.moireForm !== 1 && p.moireForm !== 2) continue;
    for (let i = 0; i < 64; i++) assert.ok(Math.hypot(...moireFrame(p, i / 64 * TAU, 10, ASPECT).shift) * p.moireLines * 2 >= 3, look.id);
  }
});

test('in a live show Safety follows the real loop, and a new loop length changes the speed, never the place', () => {
  const layer = { ...createLayer('moire'), id: 'live' }, holds = new Map<string, MoireHold>(), state = new Map(), at = (phase: number, loop?: number) => CPU_UNIFORMS.moire!(layer, phase, 1920, 1080, 10, { state, holds, loop });
  Object.assign(layer.params, { moireSafety: 1, moireSlide: 6, moireCycle: 4, moireOrbit: 1 });
  assert.equal(at(1).uMoireRun, moireFrame(layer.params, 1, 10, ASPECT).slide, 'Create and export keep the authored loop');
  assert.equal(holds.size, 0);
  assert.ok(Math.abs(at(5, 10).uMoireRun as number - moireFrame(layer.params, 5, 10, ASPECT).slide) < 1e-9, 'the first live frame too');
  // Four times faster, late in the loop: six fringes a loop become five, and nothing steps.
  const step = .002, gap = (a: unknown, b: unknown) => { const d = Math.abs((a as number) - (b as number)) % 1; return Math.min(d, 1 - d); };
  let last = at(5.2, 10), phase = 5.2;
  for (const loop of [2, 2.01, 1.99, 2.7, 1.2, 10]) for (let i = 0; i < 40; i++) {
    const next = at((phase += step) % TAU, loop);
    assert.ok(gap(next.uMoireRun, last.uMoireRun) < .01 && gap(next.uMoireColour, last.uMoireColour) < .01, `loop ${loop}`);
    last = next;
  }
  assert.equal(moireFrame(layer.params, 1, 2, ASPECT).counts[0], 5);
  assert.ok(moireFrame(layer.params, 1, 1, ASPECT).fringeHz <= 2.5 + 1e-9);
  // Room given back to Orbit fills slowly.
  const hold = new MoireHold(), p = { ...layer.params, moireSlide: 5, moireCycle: 0 };
  assert.ok(hold.frame(p, 1, 2, ASPECT, 1).gain < 1e-6);
  assert.ok(hold.frame(p, 1 + TAU / 100, 1.9, ASPECT, 1).gain < .011, 'one hundredth of a loop later');
});

test('Fluted Glass Safety follows the real loop too', () => {
  const layer = createLayer('fluted'), state = new Map(), at = (loop?: number) => CPU_UNIFORMS.fluted!(layer, 2, 1920, 1080, 20, { state, loop }).uGlassFlowDist;
  assert.equal(at(), fluteFrame(layer.params, 2, 20, ASPECT, 1080).flowDist);
  assert.equal(at(1), fluteFrame(layer.params, 2, 1, ASPECT, 1080).flowDist);
  assert.notEqual(at(), at(1));
});

// Measure the actual Lines shader coordinate, including the governor's changing gain.
test('live gain recovery budgets its derivative across slower loop changes', () => {
  const p: Record<string, number> = { ...base(), moireForm: 0, moireLines: 48, moireSlide: 5, moireCycle: 0, moireOrbit: 1, moireSweep: 0, moireSafety: 1 };
  for (const start of [0, .4, Math.PI, TAU - .01]) {
    const hold = new MoireHold(); let phase = start;
    let previous = hold.frame(p, phase, 2, ASPECT, 1);
    const coordinate = (f: ReturnType<typeof moireFrame>) => -f.shift[0] * p.moireLines * (1 + p.moireDetune) + f.slide;
    for (const loop of [10, 20, 30]) {
      const same = hold.frame(p, phase, loop, ASPECT, 1);
      assert.ok(Math.abs(coordinate(same) - coordinate(previous)) < 1e-9, 'loop change preserves position');
      previous = same;
      for (let i = 0; i < 2000; i++) {
        const dt = .001; phase += TAU / loop * dt;
        const next = hold.frame(p, phase, loop, ASPECT, 1);
        const hz = Math.abs(coordinate(next) - coordinate(previous)) / dt;
        assert.ok(hz <= 2.5 + .002, `actual fringe ${hz}, reported ${next.fringeHz}, loop ${loop}`);
        assert.ok(next.fringeHz <= 2.5 + 1e-9);
        previous = next;
      }
    }
  }
});

test('recovery respects fringe and colour budgets for every form and safety tier', () => {
  for (const form of [0, 1, 2, 3]) for (const tier of [0, 1]) for (const dt of [.001, 1 / 60]) {
    const p = { ...base(), moireForm: form, moireSafety: tier, moireLines: 48, moireSlide: 5, moireCycle: 3, moireOrbit: 1, moireSweep: 1, moireBands: 2 };
    const hold = new MoireHold(), cap = MOIRE_TIERS[tier].fringeHz;
    let phase = .01, previous = hold.frame(p, phase, 2, ASPECT, 1);
    for (const loop of [10, 20, 30]) {
      previous = hold.frame(p, phase, loop, ASPECT, 1);
      for (let i = 0; i < 300; i++) {
        const oldPhase = phase; phase += TAU / loop * dt;
        const next = hold.frame(p, phase, loop, ASPECT, 1);
        assert.ok(next.fringeHz <= cap + 1e-9 && next.colourHz <= cap + 1e-9);
        for (const [x, y] of [[-.7, -.4], [.7, .4], [0, .45]]) {
          if (form === 2 && Math.min(Math.hypot(x - previous.shift[0], y - previous.shift[1]), Math.hypot(x - next.shift[0], y - next.shift[1])) < SPOKE_CORE) continue;
          const a = count(p, oldPhase, loop, x, y, previous), b = count(p, phase, loop, x, y, next);
          const delta = (v: number) => v - Math.round(v);
          const fringeHz = a.reduce((sum, v, k) => sum + Math.abs(delta(b[k] - v)), 0) / dt;
          const spatialDelta = a.reduce((sum, v, k) => sum + b[k] - v - (next.slide - previous.slide), 0);
          const colourHz = Math.abs(delta(spatialDelta * next.bands + next.colour - previous.colour)) / dt;
          assert.ok(fringeHz <= cap + .002 && colourHz <= cap + .002, `form ${form}, tier ${tier}: fringe ${fringeHz}, colour ${colourHz}`);
        }
        previous = next;
      }
    }
    assert.ok(previous.gain > 0, 'recovery makes progress');
    const echo = hold.frame(p, phase + .5, 30, ASPECT, 1, true);
    assert.ok(echo.gain <= previous.gain, 'echo cannot advance recovery');
    const held = hold.frame(p, phase, 30, ASPECT, 1);
    assert.equal(held.gain, previous.gain, 'echo leaves the main clock and gain unchanged');
    assert.deepEqual(held.shift, previous.shift);
  }
});
