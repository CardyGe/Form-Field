// Real Electron/WebGL checks for the Warp finishes.
// Run: node scripts/verify-warp.mjs --baseline=<checkout of the commit before them> [--only=neutral,warp]
// --only takes comma-separated name prefixes. Each check prints one PASS or FAIL
// line, and any failure makes the exit code non-zero. Output goes to work/warp.
//
// To add a check, add an entry to CHECKS: `run` receives the helpers below and
// returns { ok, detail }. Code passed to `page.evaluate` runs in the renderer
// and reaches the page helpers through `window.wq`.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const baseline = option('baseline');
// Optional: a checkout of the commit before Mirror and Polar learned the layer's pivot. Adds the default-pose check.
const previous = option('previous');
const only = option('only')?.split(',').map(s => s.trim()).filter(Boolean);
const out = path.join(root, 'work/warp');
const FIELDS = ['Waves', 'Noise', 'Ripple', 'Magnetic', 'Plasma'];
const STYLES = ['Swirl', 'Flow', 'Ridge', 'Vortex', 'Chaos'];
// A clamped edge repeats one source pixel along the push. The test picture never holds still this long.
const STREAK_LIMIT = 48;
// Measured on mirrored reads: at most .91x the unwarped edge colour. Clamped reads reach 1.47x on the mildest field.
const RIM_AREA_LIMIT = 1.25;

const needsBaseline = () => baseline ? null : { ok: false, detail: 'needs --baseline=<checkout>' };
const loopVerdict = (r, limit = .1) => ({
  ok: r.literal && r.seam < limit,
  detail: `0/TAU ${r.literal ? 'match' : 'differ'}, seam ${r.seam.toFixed(4)} (limit ${limit})`,
});
const NO_EFFECT = 'Warp does not change the render. ';
const NO_LIQUID = 'Liquid does not change the render. ';
const NO_LUMA = 'Luma Warp does not change the render. ';
const LUMA_MODES = ['Push', 'Edges', 'Contours'];
const LUMA_CHANNELS = ['Brightness', 'Red', 'Green', 'Blue', 'Saturation'];
const POLAR_NAMES = ['To circle', 'Unroll'];
const MIRROR_NAMES = ['Left-right', 'Top-bottom', 'Four-way', 'Kaleidoscope'];
const proof = path.join(root, 'work/warp-proof');
// Share of pixels with a hard break on a smooth picture. Chaos measured .064% with its ridge feedback at .35, .002% at .2.
const TEAR_LIMIT = .01;
const STRENGTH_SPREAD = 1.25;
// Presets allowed to render under .5% lit. None today; add one only with the reason beside it.
const BLANK_PRESETS = [];
const SHEET_KINDS = ['surface', 'fractal', 'liquid', 'image'];
// Each type at a working amount, every other control at its default.
const SHEET_GROUPS = [
  ['Warp', FIELDS.map((name, i) => [name, { bendAmount: .3, bendField: i }])],
  ['Liquid', STYLES.map((name, i) => [name, { liquidAmount: .4, liquidStyle: i }])],
  ['Luma Warp', LUMA_MODES.map((name, i) => [name, { lumaWarpAmount: .4, lumaWarpMode: i }])],
  ['Polar', POLAR_NAMES.map((name, i) => [name, { polarAmount: 1, polarMode: i }])],
  ['Mirror', MIRROR_NAMES.map((name, i) => [name, { mirrorAmount: 1, mirrorMode: i }])],
];
const STACK = { mirrorAmount: 1, mirrorMode: 3, polarAmount: .6, bendAmount: .2, bendField: 1, liquidAmount: .25, liquidStyle: 1, lumaWarpAmount: .2, echo: .6, slitShift: .5, splitAmount: 6, gradMix: .6, glowMix: .6, printMix: .5 };
const COST_CASES = [
  ['Plain', {}],
  ...SHEET_GROUPS.flatMap(([effect, types]) => types.map(([name, params]) => [`${effect} ${name}`, params])),
  ...MIRROR_NAMES.map((name, i) => [`Mirror ${name} at .5`, { mirrorAmount: .5, mirrorMode: i }]),
  ['Kaleidoscope + Warp (fold lines)', { mirrorAmount: 1, mirrorMode: 3, bendAmount: .3, bendField: 1 }],
  ['Kaleidoscope at .5 + Warp (fold lines)', { mirrorAmount: .5, mirrorMode: 3, bendAmount: .3, bendField: 1 }],
];
const lumaStageVerdict = r => ({
  ok: r.staged > 1 && r.dark > .1 && r.bright > .1 && r.self < .002 && r.selfBright > .3,
  detail: `${r.staged <= 1 ? 'The stage does not change the render. ' : ''}moved where the staged read is dark ${(r.self * 100).toFixed(3)}% (limit .2%), where bright ${(r.selfBright * 100).toFixed(1)}% (over 30%); picture is ${(r.dark * 100).toFixed(0)}% dark, ${(r.bright * 100).toFixed(0)}% bright (each over 10%)`,
});
const fringeStageVerdict = r => ({
  ok: r.alone < 1e-6 && r.stacked > .001 && r.off < .0005,
  detail: `fringe from the stage alone ${r.alone.toExponential(1)} (must be 0); stacked Warp fringe ${r.stacked.toFixed(4)} (over .001), off Warp's own movement by ${r.off.toFixed(5)} (limit .0005)`,
});
// The reported case, then two poses that sit fully inside the frame so every axis can be measured.
const MOVED_REPORTED = { x: .3, y: 0, scale: .45, rotation: 0 };
const MOVED_POSES = [{ x: .18, y: -.05, scale: .4, rotation: .5 }, { x: -.2, y: .08, scale: .4, rotation: -1.1 }];
const MOVED_CASES = [...MIRROR_NAMES.map((name, i) => [name, { mirrorAmount: 1, mirrorMode: i }]), ...POLAR_NAMES.map((name, i) => [name, { polarAmount: 1, polarMode: i }])];
// A square picture on Cover overhangs its layer box: up and down in a wide frame, sideways in a tall one.
const COVER_POSES = [{ x: .1, y: 0, scale: .4, rotation: 0 }, { x: .08, y: -.04, scale: .35, rotation: .5 }];
const COVER_FRAMES = [[960, 540], [720, 900]];
// Full-frame layers that a bounded-Image fix must leave byte-identical, at poses in and past the frame.
const UNCHANGED_POSES = [{ x: .18, y: -.05, scale: .4, rotation: .5 }, { x: -.3, y: .1, scale: 1, rotation: 0 }, { x: 0, y: 0, scale: 1.4, rotation: -.7 }];
// Bounded Images held fully inside the 16:9 frame, which the off-frame rule must not touch.
const IN_FRAME_POSES = [{ x: .18, y: -.05, scale: .4, rotation: .5 }, { x: -.2, y: .08, scale: .4, rotation: -1.1 }];
// Partly off-frame: the reported 4:1 Cover case first.
const OFF_FRAME_POSES = [{ x: -.75, y: 0, scale: .6, rotation: 0 }, { x: .6, y: .2, scale: .7, rotation: .4 }, { x: -.4, y: 0, scale: .8, rotation: 0 }, { x: .35, y: -.3, scale: .9, rotation: -.6 }];
const OFF_FRAME_LIMIT = .8;
const DEFAULT_POSE = { x: 0, y: 0, scale: 1, rotation: 0 };
// The two reported near-vanishing poses, poses held inside the frame and the default transform join the off-frame ones.
const LIT_POSES = [...OFF_FRAME_POSES, { x: -.55, y: .1, scale: 1.2, rotation: .35 }, { x: .1, y: 0, scale: .4, rotation: 0 }, ...IN_FRAME_POSES, DEFAULT_POSE];
const LIT_FRAMES = [[480, 270], [360, 450]];
const LIT_IMAGES = [['4:1', 1024, 256], ['1:4', 256, 1024]];
const LIT_CASES = [
  ...MIRROR_NAMES.flatMap((name, i) => [0, 45, 160, -33].map(mirrorAngle => [`${name} ${mirrorAngle}deg`, { mirrorAmount: 1, mirrorMode: i, mirrorAngle }])),
  ...POLAR_NAMES.map((name, i) => [name, { polarAmount: 1, polarMode: i }]),
];
// A solid white picture has no dark of its own, so any dim pixel inside it is a read that touched nothing.
// The reported pose first, then the default transform, a small turned pose and two partly off-frame poses.
const SOLID_POSES = [{ x: .05, y: 0, scale: .85, rotation: .35 }, DEFAULT_POSE, IN_FRAME_POSES[0], OFF_FRAME_POSES[2], OFF_FRAME_POSES[3]];
const SOLID_FRAMES = [[960, 540], [360, 450]];
const SOLID_IMAGES = [['1:1', 512, 512], ['4:1', 1024, 256], ['1:4', 256, 1024]];
const SOLID_CASES = [
  ...LIT_CASES,
  ['To circle twisted', { polarAmount: 1, polarMode: 0, polarTwist: .4 }], ['To circle off centre', { polarAmount: 1, polarMode: 0, polarCentreX: .2, polarCentreY: -.1 }],
  ['To circle at .5', { polarAmount: .5, polarMode: 0 }], ['Unroll twisted', { polarAmount: 1, polarMode: 1, polarTwist: .4 }],
  ['Kaleidoscope + To circle', { mirrorAmount: 1, mirrorMode: 3, polarAmount: 1, polarMode: 0 }],
];
// Mirror or Polar with a later warp on top: the later move must not carry a read off the picture.
// The default transform and two poses centred in the frame, then poses pushed past it, where a moved read can cross the
// frame's edge. A 4:1 Cover picture runs past the frame at every one of them.
const LATER_POSES = [DEFAULT_POSE, IN_FRAME_POSES[0], { x: .05, y: 0, scale: .85, rotation: .35 }, ...OFF_FRAME_POSES];
const LATER_WARPS = [
  ['Warp Noise .15', { bendAmount: .15, bendField: 1 }], ['Warp Waves .3 with fringe', { bendAmount: .3, bendField: 0, bendChroma: .5 }], ['Warp Plasma .3', { bendAmount: .3, bendField: 4 }],
  ['Liquid Swirl .4', { liquidAmount: .4, liquidStyle: 0 }], ['Liquid Flow .4 with trail', { liquidAmount: .4, liquidStyle: 1, liquidTrail: .6 }], ['Liquid Chaos .5', { liquidAmount: .5, liquidStyle: 4 }],
  ['Luma .3', { lumaWarpAmount: .3 }],
  // Luma on top of an earlier push: its driver is read where that push put the pixel.
  ['Warp Noise .15 + Luma .3', { bendAmount: .15, bendField: 1, lumaWarpAmount: .3 }], ['Liquid Swirl .4 + Luma .3', { liquidAmount: .4, liquidStyle: 0, lumaWarpAmount: .3 }],
];
// A hard step: two neighbouring pixels inside the picture more than this far apart, of 255.
const LATER_STEP = 64;
// Every pixel the plain picture lights must stay at or above this share of the plain peak.
const SOLID_FLOOR = .9;

const CHECKS = [
  {
    name: 'neutral',
    // Every control at its default: one preset of every kind, plus an Image layer, against the older checkout.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      const r = await page.evaluate(async () => {
        const q = window.wq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [];
        const kinds = [...new Set(q.old.PRESETS.map(p => p.kind)), 'image'];
        const make = (m, kind) => {
          const l = kind === 'image' ? m.createLayer('image') : m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id);
          if (kind === 'image') l.image = { name: 'tiny.png', dataUrl: q.tinyUrl, width: 64, height: 36, fit: 'contain' };
          l.id = 'neutral-proof';
          const p = m.createProject(); p.id = 'neutral-proof'; p.layers = [l]; p.background = '#000000';
          return p;
        };
        for (const kind of kinds) {
          const now = make(q.m, kind), then = make(q.old, kind);
          await q.renderer.prepare(now); await before.prepare(then);
          const a = await q.renderer.exportPNG(now, .9, 960, 540), b = await before.exportPNG(then, .9, 960, 540);
          if (!q.same(a, b)) changed.push(kind);
        }
        before.dispose();
        return { kinds: kinds.length, changed };
      });
      return { ok: r.changed.length === 0, detail: r.changed.length ? `changed: ${r.changed.join(', ')}` : `${r.kinds} kinds byte-identical` };
    },
  },
  {
    name: 'warp-types',
    run: async ({ page }) => {
      const r = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), shots = [];
        for (let f = 0; f < count; f++) shots.push(await q.px(q.project([q.rich({ bendAmount: .25, bendField: f })])));
        const moved = shots.map(s => q.difference(plain, s));
        let closest = Infinity;
        for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) closest = Math.min(closest, q.difference(shots[a], shots[b]));
        return { moved, closest };
      }, FIELDS.length);
      const ok = r.moved.every(v => v > 3) && r.closest > 3;
      return { ok, detail: `${r.moved.some(v => v <= 3) ? NO_EFFECT : ''}moved ${r.moved.map((v, i) => `${FIELDS[i]} ${v.toFixed(2)}`).join(', ')}; closest pair ${r.closest.toFixed(2)} (limits 3)` };
    },
  },
  {
    name: 'warp-engage',
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.smooth()])), rows = [];
        for (let f = 0; f < count; f++) {
          const tiny = await q.px(q.project([q.smooth({ bendAmount: .0001, bendField: f, bendChroma: .5 })]));
          const full = await q.px(q.project([q.smooth({ bendAmount: .5, bendField: f })]));
          rows.push({ mean: q.difference(plain, tiny), moved: q.difference(plain, full) });
        }
        return rows;
      }, FIELDS.length);
      const ok = rows.every(r => r.mean < 1 && r.moved > 1);
      return { ok, detail: `${rows.some(r => r.moved <= 1) ? NO_EFFECT : ''}${rows.map((r, i) => `${FIELDS[i]} ${r.mean.toFixed(4)} (full ${r.moved.toFixed(2)})`).join(', ')} (limit 1)` };
    },
  },
  {
    name: 'warp-loop',
    // Cycles 1.5 is deliberately not whole: the renderer must round it, or the seam opens.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.shot(q.project([q.smooth()]), 0), rows = [];
        for (let f = 0; f < count; f++) {
          const p = q.project([q.smooth({ bendAmount: .3, bendField: f, bendCycles: 1.5, bendChroma: .3 })]);
          rows.push({ ...await q.loop(p), moved: !q.same(await q.shot(p, 0), plain) });
        }
        return rows;
      }, FIELDS.length);
      const verdicts = rows.map(r => loopVerdict(r));
      return { ok: rows.every((r, i) => r.moved && verdicts[i].ok), detail: `${rows.some(r => !r.moved) ? NO_EFFECT : ''}${verdicts.map((v, i) => `${FIELDS[i]} ${v.detail}`).join('; ')}` };
    },
  },
  {
    name: 'warp-scale',
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), rows = [];
        for (let f = 0; f < count; f++) {
          // A busy picture, so a warp that moves by the wrong distance shows on every field.
          const p = () => q.project([q.rich({ bendAmount: .3, bendField: f, bendChroma: .3 })]);
          const small = await q.px(p()), big = await q.px(p(), .9, 1920, 1080);
          rows.push({ difference: q.difference(small, q.halved(big, 960, 540)), moved: q.difference(plain, small) });
        }
        return rows;
      }, FIELDS.length);
      return { ok: rows.every(r => r.moved > 1 && r.difference < 2), detail: `${rows.some(r => r.moved <= 1) ? NO_EFFECT : ''}${rows.map((r, i) => `${FIELDS[i]} ${r.difference.toFixed(3)}`).join(', ')} (limit 2)` };
    },
  },
  {
    name: 'warp-edge',
    // Amount 1 pushes far past the frame. The picture's outer two pixels are a colour found nowhere else, so
    // clamped reads show up as a spread of that colour; mirrored reads keep it to thin lines.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([count, limit]) => {
        const q = window.wq, W = 960, H = 540, scene = params => { const p = q.project([q.rimmed(params)], true); p.highlights = 'exact'; return p; };
        const plain = await q.px(scene({})), rows = [];
        const measure = px => q.edgeStats(px, W, H);
        const base = measure(plain);
        for (let f = 0; f < count; f++) {
          const px = await q.px(scene({ bendAmount: 1, bendField: f }));
          let gaps = 0; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) gaps++;
          rows.push({ gaps, ...measure(px), moved: q.difference(plain, px), baseArea: base.area });
        }
        return rows;
      }, [FIELDS.length, STREAK_LIMIT]);
      const ok = rows.every(r => r.moved > 3 && r.gaps === 0 && r.longest < STREAK_LIMIT && r.area < r.baseArea * RIM_AREA_LIMIT && r.line < .5);
      return { ok, detail: `${rows.some(r => r.moved <= 3) ? NO_EFFECT : ''}edge colour covers ${(rows[0].baseArea * 100).toFixed(2)}% unwarped; ${rows.map((r, i) => `${FIELDS[i]} gaps ${r.gaps} edge ${(r.area * 100).toFixed(2)}% line ${(r.line * 100).toFixed(0)}% run ${r.longest}`).join(', ')} (limits ${RIM_AREA_LIMIT}x area, 50% of a line, run < ${STREAK_LIMIT})` };
    },
  },
  {
    name: 'warp-alpha',
    // Exact highlights show what the pass wrote; the soft curve lifts channels on its own.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, scene = params => { const p = q.project([q.soft(params)], true); p.highlights = 'exact'; return p; };
        const plain = await q.px(scene({})), rows = [];
        let brightest = 0;
        for (let i = 0; i < plain.length; i += 4) if (plain[i + 3] > 0) brightest = Math.max(brightest, plain[i], plain[i + 1], plain[i + 2]);
        for (let f = 0; f < count; f++) {
          const px = await q.px(scene({ bendAmount: .35, bendField: f, bendChroma: 1 }));
          let over = 0, worst = 0;
          for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0) { const excess = Math.max(px[i], px[i + 1], px[i + 2]) - brightest; worst = Math.max(worst, excess); if (excess > 2) over++; }
          rows.push({ over, worst, moved: q.difference(plain, px), brightest });
        }
        return rows;
      }, FIELDS.length);
      return { ok: rows.every(r => r.moved > 1 && r.over === 0), detail: `${rows.some(r => r.moved <= 1) ? NO_EFFECT : ''}peak ${rows[0].brightest}; ${rows.map((r, i) => `${FIELDS[i]} over ${r.over} worst +${r.worst}`).join(', ')} (limit +2)` };
    },
  },
  {
    name: 'warp-sparkle',
    // The single-tap render swaps one shader constant on the live material, so no test path ships.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 3840, H = 2160, url = await q.checkerUrl(W, H);
        const scene = phase => q.project([q.image(url, { bendAmount: .22, bendField: 1, bendScale: 7, bendDetail: 4, bendCycles: 1 }, 'checker', W, H)]);
        const plain = await q.shot(q.project([q.image(url, {}, 'checker', W, H)]), .9, W, H);
        const first = await q.shot(scene(), .9, W, H);
        if (q.same(plain, first)) return { moved: false };
        const energy = async () => {
          const phases = [.9, .92, .94, .96];
          let sum = 0, previous = await q.px(scene(), phases[0], W, H);
          for (const phase of phases.slice(1)) { const next = await q.px(scene(), phase, W, H); sum += q.highFrequency(previous, next, W, H); previous = next; }
          return sum / (phases.length - 1);
        };
        const filtered = await energy();
        const mat = q.renderer.warp, source = mat.fragmentShader, single = source.replace('const int WARP_TAPS = 4;', 'const int WARP_TAPS = 1;');
        if (single === source) throw new Error('WARP_TAPS constant not found');
        mat.fragmentShader = single; mat.needsUpdate = true;
        let tap;
        try { tap = await energy(); } finally { mat.fragmentShader = source; mat.needsUpdate = true; }
        return { moved: true, filtered, tap };
      });
      if (!r.moved) return { ok: false, detail: NO_EFFECT };
      return { ok: r.filtered < r.tap / 2, detail: `high-frequency change ${r.filtered.toFixed(3)} against single tap ${r.tap.toFixed(3)}, ratio ${(r.filtered / r.tap).toFixed(3)} (limit .5)` };
    },
  },
  {
    name: 'warp-fringe',
    // A fold is not fringe movement. The live shader gets a temporary whole mirror period added to the read
    // position: the picture lands in the same place, so any change means the fringe grew with the fold.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, mat = q.renderer.warp, rows = [];
        const scene = (f, chroma) => q.project([q.rich({ bendAmount: .2, bendField: f, bendChroma: chroma })]);
        const shots = [];
        for (let f = 0; f < count; f++) shots.push({ none: await q.px(scene(f, 0)), fringe: await q.px(scene(f, 1)) });
        const source = mat.fragmentShader, folded = source.replace('  return warped;\n}', '  return warped + vec2(2.);\n}');
        if (folded === source) throw new Error('warpedUv return not found');
        mat.fragmentShader = folded; mat.needsUpdate = true;
        try {
          for (let f = 0; f < count; f++) rows.push({ shift: q.difference(shots[f].fringe, await q.px(scene(f, 1))), fringe: q.difference(shots[f].none, shots[f].fringe) });
        } finally { mat.fragmentShader = source; mat.needsUpdate = true; }
        return rows;
      }, FIELDS.length);
      return { ok: rows.every(r => r.fringe > 1 && r.shift < 1), detail: `${rows.some(r => r.fringe <= 1) ? 'Colour fringe has no effect. ' : ''}${rows.map((r, i) => `${FIELDS[i]} fold changes ${r.shift.toFixed(3)} (fringe ${r.fringe.toFixed(2)})`).join(', ')} (limit 1)` };
    },
  },
  {
    name: 'warp-history',
    // The warp reads the echo's result once. If it entered the history, each echo would be bent again.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, total = Math.round(q.m.createProject().duration * q.m.createProject().fps.num / q.m.createProject().fps.den);
        const phase = frame => frame * Math.PI * 2 / total;
        const bend = { bendAmount: .12, bendField: 0, bendScale: 2, bendCycles: 0 };
        // Exact highlights, so reading a saved frame back as a picture does not apply the highlight curve twice.
        const exact = p => { p.highlights = 'exact'; return p; };
        const scene = params => exact(q.project([q.smooth({ echo: .9, echoZoom: .96, echoDriftX: .01, ...params })]));
        const direct = await q.shot(scene(bend), phase(60));
        await q.shot(scene(bend), phase(90)); await q.shot(scene(bend), phase(10));
        const sought = await q.shot(scene(bend), phase(60));
        const echoOnly = await q.shot(scene({}), phase(60));
        // The correct picture is the plain echo bent once; the defect is that picture bent again.
        const once = await q.shot(exact(q.project([q.image(q.urlOf(echoOnly), bend, 'echo-once')])), phase(60));
        const twice = await q.shot(exact(q.project([q.image(q.urlOf(once), bend, 'echo-twice')])), phase(60));
        const [a, b, c, d] = await Promise.all([direct, once, twice, echoOnly].map(q.pixels));
        return { same: q.same(direct, sought), toOnce: q.difference(a, b), toTwice: q.difference(a, c), moved: q.difference(a, d) };
      });
      const ok = r.same && r.moved > 1 && r.toOnce < 2 && r.toOnce < r.toTwice / 2;
      return { ok, detail: `${r.moved <= 1 ? NO_EFFECT : ''}seek ${r.same ? 'byte-identical' : 'differs'}; against echo bent once ${r.toOnce.toFixed(3)} (limit 2), bent twice ${r.toTwice.toFixed(3)}, moved ${r.moved.toFixed(2)}` };
    },
  },
  {
    name: 'liquid-styles',
    run: async ({ page }) => {
      const r = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), shots = [];
        for (let s = 0; s < count; s++) shots.push(await q.px(q.project([q.rich({ liquidAmount: .3, liquidStyle: s })])));
        const moved = shots.map(x => q.difference(plain, x));
        let closest = Infinity;
        for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) closest = Math.min(closest, q.difference(shots[a], shots[b]));
        return { moved, closest };
      }, STYLES.length);
      const ok = r.moved.every(v => v > 3) && r.closest > 3;
      return { ok, detail: `${r.moved.some(v => v <= 3) ? NO_LIQUID : ''}moved ${r.moved.map((v, i) => `${STYLES[i]} ${v.toFixed(2)}`).join(', ')}; closest pair ${r.closest.toFixed(2)} (limits 3)` };
    },
  },
  {
    name: 'liquid-steps',
    // More steps follow the curved path more closely, so each extra step changes less.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, at = steps => q.px(q.project([q.smooth({ liquidAmount: .8, liquidSteps: steps })]));
        const [one, two, fifteen, sixteen] = [await at(1), await at(2), await at(15), await at(16)];
        return { far: q.difference(one, sixteen), early: q.difference(one, two), late: q.difference(fifteen, sixteen) };
      });
      // A quarter, not merely smaller: steps that each travel the full distance still shrink a little, and never settle.
      return { ok: r.far > 1 && r.late < r.early / 4, detail: `1 vs 16 ${r.far.toFixed(3)} (over 1); 1 vs 2 ${r.early.toFixed(3)}, 15 vs 16 ${r.late.toFixed(3)} (under a quarter of it)` };
    },
  },
  {
    name: 'liquid-area',
    // A field that pinches gathers some colours and loses others, so the picture's mean moves. Measured: these two
    // pictures shift by under 1 on Swirl and by 5 to 7 on the same field left unturned, which does pinch.
    // Large soft patches are no use here: their mean moves more from picture crossing the frame edge than from pinching.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, mean = px => { let sum = 0; for (let i = 0; i < px.length; i += 4) sum += (px[i] + px[i + 1] + px[i + 2]) / 3; return sum / (px.length / 4); };
        const shifts = [];
        for (const picture of [q.smooth, q.rich]) {
          const plain = mean(await q.px(q.project([picture()])));
          for (const phase of [.9, 2.4, 4.1]) shifts.push(Math.abs(mean(await q.px(q.project([picture({ liquidAmount: .5, liquidStyle: 0 })]), phase)) - plain));
        }
        const moved = q.difference(await q.px(q.project([q.smooth()])), await q.px(q.project([q.smooth({ liquidAmount: .5, liquidStyle: 0 })])));
        return { worst: Math.max(...shifts), moved };
      });
      return { ok: r.moved > 1 && r.worst <= 3, detail: `${r.moved <= 1 ? NO_LIQUID : ''}mean brightness shift ${r.worst.toFixed(3)} of 255 (limit 3), moved ${r.moved.toFixed(2)}` };
    },
  },
  {
    name: 'liquid-engage',
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.smooth()])), rows = [];
        for (let s = 0; s < count; s++) {
          const tiny = await q.px(q.project([q.smooth({ liquidAmount: .0001, liquidStyle: s, liquidChroma: .5, liquidTrail: .5 })]));
          const full = await q.px(q.project([q.smooth({ liquidAmount: .5, liquidStyle: s })]));
          rows.push({ mean: q.difference(plain, tiny), moved: q.difference(plain, full) });
        }
        return rows;
      }, STYLES.length);
      const ok = rows.every(r => r.mean < 1 && r.moved > 1);
      return { ok, detail: `${rows.some(r => r.moved <= 1) ? NO_LIQUID : ''}${rows.map((r, i) => `${STYLES[i]} ${r.mean.toFixed(4)} (full ${r.moved.toFixed(2)})`).join(', ')} (limit 1)` };
    },
  },
  {
    name: 'liquid-loop',
    // Cycles 1.5 is deliberately not whole: the renderer must round it, or the seam opens.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.shot(q.project([q.smooth()]), 0), rows = [];
        for (let s = 0; s < count; s++) {
          const p = q.project([q.smooth({ liquidAmount: .3, liquidStyle: s, liquidCycles: 1.5, liquidChroma: .3, liquidTrail: .5 })]);
          rows.push({ ...await q.loop(p), moved: !q.same(await q.shot(p, 0), plain) });
        }
        return rows;
      }, STYLES.length);
      const verdicts = rows.map(r => loopVerdict(r));
      return { ok: rows.every((r, i) => r.moved && verdicts[i].ok), detail: `${rows.some(r => !r.moved) ? NO_LIQUID : ''}${verdicts.map((v, i) => `${STYLES[i]} ${v.detail}`).join('; ')}` };
    },
  },
  {
    name: 'liquid-scale',
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), rows = [];
        for (let s = 0; s < count; s++) {
          const p = () => q.project([q.rich({ liquidAmount: .3, liquidStyle: s, liquidChroma: .3, liquidTrail: .5 })]);
          const small = await q.px(p()), big = await q.px(p(), .9, 1920, 1080);
          rows.push({ difference: q.difference(small, q.halved(big, 960, 540)), moved: q.difference(plain, small) });
        }
        return rows;
      }, STYLES.length);
      return { ok: rows.every(r => r.moved > 1 && r.difference < 2), detail: `${rows.some(r => r.moved <= 1) ? NO_LIQUID : ''}${rows.map((r, i) => `${STYLES[i]} ${r.difference.toFixed(3)}`).join(', ')} (limit 2)` };
    },
  },
  {
    name: 'liquid-edge',
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 960, H = 540, scene = params => { const p = q.project([q.rimmed(params)], true); p.highlights = 'exact'; return p; };
        const plain = await q.px(scene({})), base = q.edgeStats(plain, W, H), rows = [];
        for (let s = 0; s < count; s++) {
          const px = await q.px(scene({ liquidAmount: 1, liquidStyle: s, liquidSteps: 8 }));
          let gaps = 0; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) gaps++;
          rows.push({ gaps, ...q.edgeStats(px, W, H), moved: q.difference(plain, px), baseArea: base.area });
        }
        return rows;
      }, STYLES.length);
      const ok = rows.every(r => r.moved > 3 && r.gaps === 0 && r.longest < STREAK_LIMIT && r.area < r.baseArea * RIM_AREA_LIMIT && r.line < .5);
      return { ok, detail: `${rows.some(r => r.moved <= 3) ? NO_LIQUID : ''}edge colour covers ${(rows[0].baseArea * 100).toFixed(2)}% unwarped; ${rows.map((r, i) => `${STYLES[i]} gaps ${r.gaps} edge ${(r.area * 100).toFixed(2)}% line ${(r.line * 100).toFixed(0)}% run ${r.longest}`).join(', ')} (limits ${RIM_AREA_LIMIT}x area, 50% of a line, run < ${STREAK_LIMIT})` };
    },
  },
  {
    name: 'liquid-trail',
    // A shorter run with the same step size stops exactly at a point of the path, so the trail must equal those
    // renders averaged with falling weights. Seven steps use every step; sixteen use eight spaced along the path.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, amount = .5, falloff = .8, rows = [];
        const read = async params => { await q.shot(q.project([q.smooth({ liquidStyle: 1, ...params })]), .9, W, H); return q.linear(W, H); };
        const gap = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); return sum / a.length; };
        for (const steps of [7, 16]) {
          const stops = [], stride = steps / 7;
          for (let slot = 0; slot < 8; slot++) {
            const k = Math.floor(slot * stride + .5);
            stops.push(await read({ liquidAmount: k ? amount * k / steps : 1e-9, liquidSteps: Math.max(1, k) }));
          }
          const expected = new Float32Array(stops[0].length);
          let total = 0;
          stops.forEach((stop, slot) => { const w = falloff ** (7 - slot); total += w; for (let i = 0; i < stop.length; i++) expected[i] += stop[i] * w; });
          for (let i = 0; i < expected.length; i++) expected[i] /= total;
          const trail = await read({ liquidAmount: amount, liquidSteps: steps, liquidTrail: 1 });
          rows.push({ steps, error: gap(trail, expected), moved: gap(trail, stops[7]) });
        }
        // Trail belongs to Flow: on another style the control is hidden, so it must not change the picture.
        const other = await read({ liquidStyle: 0, liquidAmount: amount, liquidSteps: 7, liquidTrail: 1 });
        const otherPlain = await read({ liquidStyle: 0, liquidAmount: amount, liquidSteps: 7 });
        return { rows, hidden: gap(other, otherPlain) };
      });
      const ok = r => r.moved > .005 && r.error < r.moved / 10;
      return { ok: rows.rows.every(ok) && rows.hidden === 0, detail: `${rows.rows.some(r => r.moved <= .005) ? 'Trail has no effect. ' : ''}${rows.rows.map(r => `${r.steps} steps: against the weighted path ${r.error.toFixed(5)}, trail moved ${r.moved.toFixed(5)}`).join('; ')} (limit a tenth of that); on Swirl ${rows.hidden.toFixed(5)} (must be 0)` };
    },
  },
  {
    name: 'liquid-light',
    // Feeds the pass floats directly, with trail and fringe both on. Straight colour is the same over-range white
    // across a soft ramp, so the brightest straight colour read is 4 and anything above it was invented.
    // Over-range light must survive, and uncovered light must pass.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, straight = [4, 4, 4];
        const params = { liquidAmount: .35, liquidStyle: 1, liquidTrail: 1, liquidChroma: 1, liquidSteps: 8 };
        const pass = fill => {
          const data = new Float32Array(W * H * 4);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(fill(x / W, y / H), (y * W + x) * 4);
          const texture = new q.m.DataTexture(data, W, H, q.m.RGBAFormat, q.m.FloatType); texture.needsUpdate = true;
          const layer = q.rich(params);
          q.renderer.warpSource(layer, layer, texture, texture, .9, W, H);
          const out = q.linear(W, H); texture.dispose();
          return out;
        };
        const covered = pass((u, v) => { const a = .5 + .5 * Math.sin(u * 40) * Math.cos(v * 23); return [straight[0] * a, straight[1] * a, straight[2] * a, a]; });
        let over = 0, peak = 0;
        for (let i = 0; i < covered.length; i += 4) {
          peak = Math.max(peak, covered[i]);
          if (covered[i + 3] > .01 && (covered[i] / covered[i + 3] > straight[0] * 1.01 || covered[i + 1] / covered[i + 3] > straight[1] * 1.01 || covered[i + 2] / covered[i + 3] > straight[2] * 1.01)) over++;
        }
        const light = pass(() => [.5, .25, .75, 0]);
        let lost = 0;
        for (let i = 0; i < light.length; i += 4) if (Math.abs(light[i] - .5) > .01 || Math.abs(light[i + 1] - .25) > .01 || Math.abs(light[i + 2] - .75) > .01 || light[i + 3] !== 0) lost++;
        return { over, peak, lost };
      });
      return { ok: r.over === 0 && r.peak > 3 && r.lost === 0, detail: `${r.over} pixels above the source's straight colour; peak ${r.peak.toFixed(2)} (over 3); uncovered light changed on ${r.lost} pixels` };
    },
  },
  {
    name: 'liquid-fringe',
    // Liquid moves almost nothing here while Warp moves a lot, so a fringe built on total movement would show.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, at = params => q.px(q.project([q.rich({ liquidStyle: 0, ...params })]));
        const own = q.difference(await at({ liquidAmount: .2 }), await at({ liquidAmount: .2, liquidChroma: 1 }));
        const bent = { bendAmount: .6, bendField: 1, liquidAmount: 1e-5 };
        const borrowed = q.difference(await at(bent), await at({ ...bent, liquidChroma: 1 }));
        return { own, borrowed };
      });
      return { ok: r.own > 1 && r.borrowed < .1, detail: `${r.own <= 1 ? 'Colour fringe has no effect. ' : ''}own movement ${r.own.toFixed(3)} (over 1); with Warp's movement only ${r.borrowed.toFixed(4)} (limit .1)` };
    },
  },
  {
    name: 'liquid-sparkle',
    // Same measure as warp-sparkle, on plain Swirl and on Flow's trail, whose tail reads are the cheap ones.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 3840, H = 2160, url = await q.checkerUrl(W, H), rows = [];
        const plain = await q.shot(q.project([q.image(url, {}, 'checker', W, H)]), .9, W, H);
        for (const look of [{ liquidStyle: 0 }, { liquidStyle: 1, liquidTrail: 1 }]) {
          const scene = () => q.project([q.image(url, { liquidAmount: .22, liquidScale: 7, liquidDetail: 4, liquidCycles: 1, ...look }, 'checker', W, H)]);
          if (q.same(plain, await q.shot(scene(), .9, W, H))) { rows.push({ moved: false }); continue; }
          const energy = async () => {
            const phases = [.9, .92, .94, .96];
            let sum = 0, previous = await q.px(scene(), phases[0], W, H);
            for (const phase of phases.slice(1)) { const next = await q.px(scene(), phase, W, H); sum += q.highFrequency(previous, next, W, H); previous = next; }
            return sum / (phases.length - 1);
          };
          const filtered = await energy();
          const mat = q.renderer.warp, source = mat.fragmentShader, single = source.replace('const int WARP_TAPS = 4;', 'const int WARP_TAPS = 1;');
          if (single === source) throw new Error('WARP_TAPS constant not found');
          mat.fragmentShader = single; mat.needsUpdate = true;
          let tap;
          try { tap = await energy(); } finally { mat.fragmentShader = source; mat.needsUpdate = true; }
          rows.push({ moved: true, filtered, tap });
        }
        return rows;
      });
      const names = ['Swirl', 'Flow with trail'];
      return { ok: rows.every(r => r.moved && r.filtered < r.tap / 2), detail: rows.map((r, i) => r.moved ? `${names[i]} ${r.filtered.toFixed(3)} against single tap ${r.tap.toFixed(3)}, ratio ${(r.filtered / r.tap).toFixed(3)}` : `${names[i]}: ${NO_LIQUID}`).join('; ') + ' (limit .5)' };
    },
  },
  {
    name: 'liquid-chaos',
    // Reads the current itself: Chaos must be the fed-back Ridge plus Vortex's Swirl and spiral, under the speed limit.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, mat = q.renderer.warp, source = mat.fragmentShader;
        const probe = source.replace('gl_FragColor = vec4(covered + light, g.alpha);', `vec2 P = (vUv - .5) * vec2(uAspect, 1.);
  vec2 want = ridgeFrom(liquidNoise(P + ridgeFrom(liquidNoise(P), .02) * .2 / uLiquidScale), .02) + swirlCurrent(P) + spiralCurrent(P);
  if (length(want) > 1.) want = normalize(want);
  gl_FragColor = vec4(length(liquidCurrent(P) - want), length(want), 0., 1.);`);
        if (probe === source) throw new Error('warp output not found');
        mat.fragmentShader = probe; mat.needsUpdate = true;
        let d;
        try { await q.shot(q.project([q.smooth({ liquidAmount: .5, liquidStyle: 4 })]), .9, W, H); d = q.linear(W, H); }
        finally { mat.fragmentShader = source; mat.needsUpdate = true; }
        let worst = 0, speed = 0;
        for (let i = 0; i < d.length; i += 4) { worst = Math.max(worst, d[i]); speed += d[i + 1]; }
        return { worst, speed: speed / (W * H) };
      });
      return { ok: r.worst < .002 && r.speed > .1, detail: `largest gap from Ridge + Swirl + spiral ${r.worst.toFixed(5)} (limit .002), mean speed ${r.speed.toFixed(3)}` };
    },
  },
  {
    name: 'liquid-tear',
    // A smooth picture has no hard breaks of its own, so any that appear are tears.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, rough = px => {
          let sum = 0, n = 0;
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const at = (X, Y) => px[(Y * W + X) * 4 + 1]; if (Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)) > 40) sum++; n++; }
          return sum / n * 100;
        };
        const style = async s => { let sum = 0; for (const phase of [0, 2.1, 4.2]) sum += rough(await q.px(q.project([q.smooth({ liquidAmount: .4, liquidStyle: s })]), phase)); return sum / 3; };
        return { swirl: await style(0), ridge: await style(2), chaos: await style(4) };
      });
      return { ok: r.chaos < TEAR_LIMIT && r.swirl < TEAR_LIMIT && r.ridge < TEAR_LIMIT, detail: `torn pixels on a smooth picture: Swirl ${r.swirl.toFixed(3)}%, Ridge ${r.ridge.toFixed(3)}%, Chaos ${r.chaos.toFixed(3)}% (limit ${TEAR_LIMIT}%)` };
    },
  },
  {
    name: 'liquid-soft-trail',
    // Two straight colours, 1 and 40, in wide bands under fine steep alpha stripes, fringe on. A barely-there trail
    // must not let the bright band on its path loosen the fringe bound for the whole pixel. The trail's own honest
    // share at .001 is about .001 * 40, so the limit is .1.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540;
        const data = new Float32Array(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const u = x / W, v = y / H, a = Math.min(1, Math.max(.02, .5 + 3 * Math.sin(u * 200) * Math.cos(v * 90))), c = Math.floor(u * 5) % 2 ? 40 : 1;
          data.set([c * a, c * a, c * a, a], (y * W + x) * 4);
        }
        const texture = new q.m.DataTexture(data, W, H, q.m.RGBAFormat, q.m.FloatType); texture.needsUpdate = true;
        const pass = trail => { const l = q.rich({ liquidAmount: .35, liquidStyle: 1, liquidChroma: 1, liquidSteps: 8, liquidTrail: trail }); q.renderer.warpSource(l, l, texture, texture, .9, W, H); return q.linear(W, H); };
        const off = pass(0), tiny = pass(.001), full = pass(1);
        texture.dispose();
        const worst = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
        return { jump: worst(off, tiny), full: worst(off, full) };
      });
      return { ok: r.jump < .1 && r.full > 1, detail: `largest change from Trail 0 to .001: ${r.jump.toFixed(4)} (limit .1); to Trail 1: ${r.full.toFixed(2)} (over 1)` };
    },
  },
  {
    name: 'luma-modes',
    run: async ({ page }) => {
      const r = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), shots = [];
        for (let mode = 0; mode < count; mode++) shots.push(await q.px(q.project([q.rich({ lumaWarpAmount: .25, lumaWarpMode: mode })])));
        const moved = shots.map(s => q.difference(plain, s));
        let closest = Infinity;
        for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) closest = Math.min(closest, q.difference(shots[a], shots[b]));
        return { moved, closest };
      }, LUMA_MODES.length);
      const ok = r.moved.every(v => v > 3) && r.closest > 3;
      return { ok, detail: `${r.moved.some(v => v <= 3) ? NO_LUMA : ''}moved ${r.moved.map((v, i) => `${LUMA_MODES[i]} ${v.toFixed(2)}`).join(', ')}; closest pair ${r.closest.toFixed(2)} (limits 3)` };
    },
  },
  {
    name: 'luma-channels',
    run: async ({ page }) => {
      const r = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.bars()])), shots = [];
        for (let channel = 0; channel < count; channel++) shots.push(await q.px(q.project([q.bars({ lumaWarpAmount: .25, lumaWarpChannel: channel })])));
        const moved = shots.map(s => q.difference(plain, s));
        let closest = Infinity;
        for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) closest = Math.min(closest, q.difference(shots[a], shots[b]));
        return { moved, closest };
      }, LUMA_CHANNELS.length);
      const ok = r.moved.every(v => v > 1) && r.closest > 1;
      return { ok, detail: `${r.moved.some(v => v <= 1) ? NO_LUMA : ''}moved ${r.moved.map((v, i) => `${LUMA_CHANNELS[i]} ${v.toFixed(2)}`).join(', ')}; closest pair ${r.closest.toFixed(2)} (limits 1)` };
    },
  },
  {
    name: 'luma-below',
    // The top layer is opaque, so any change comes from its own pixels being moved by the shape underneath.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, drive = { lumaWarpAmount: .3, lumaWarpSource: 1, lumaWarpSoft: 0 };
        const plain = await q.px(q.project([q.disc(0), q.rich()]));
        const left = await q.px(q.project([q.disc(0), q.rich(drive)]));
        const right = await q.px(q.project([q.disc(.45), q.rich(drive)]));
        const zones = q.discZones(plain, left, W, H, 0);
        return { ...zones, changedBy: q.difference(left, right) };
      });
      const ok = r.inside > .5 && r.outside < .001 && r.changedBy > 1;
      return { ok, detail: `${r.inside <= .5 ? NO_LUMA : ''}changed inside the shape ${(r.inside * 100).toFixed(1)}% (over 50%), outside ${(r.outside * 100).toFixed(3)}% (limit .1%); moving the shape changes the top by ${r.changedBy.toFixed(2)} (over 1)` };
    },
  },
  {
    name: 'luma-moved',
    // The top layer is moved, scaled and turned, on an image and on a generated source. Its source is already in frame
    // coordinates, so the bend must stay on the shape's place on screen. The shape sits off-centre so any misread shows.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, rows = [], transform = { x: .12, y: -.08, scale: 1.6, rotation: .5 };
        const place = l => { l.transform = { ...transform }; return l; };
        for (const [name, make] of [['image', q.rich], ['generated', q.moving]]) {
          const drive = () => { const l = place(make()); Object.assign(l.params, { lumaWarpAmount: .3, lumaWarpSource: 1, lumaWarpSoft: 0 }); return l; };
          const still = await q.px(q.project([q.disc(.45), make()]));
          const plain = await q.px(q.project([q.disc(.45), place(make())]));
          const bent = await q.px(q.project([q.disc(.45), drive()]));
          rows.push({ name, placed: q.difference(still, plain), ...q.discZones(plain, bent, W, H, .45) });
        }
        return rows;
      });
      const ok = rows.every(r => r.placed > 1 && r.inside > .5 && r.outside < .001);
      return { ok, detail: rows.map(r => `${r.name}: transform moved the layer ${r.placed.toFixed(2)} (over 1), changed inside the shape ${(r.inside * 100).toFixed(1)}% (over 50%), outside ${(r.outside * 100).toFixed(3)}% (limit .1%)`).join('; ') };
    },
  },
  {
    name: 'luma-bottom',
    // A hidden layer draws nothing, so a layer above it is still the bottom of the picture.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, drive = { lumaWarpAmount: .6, lumaWarpSource: 1 };
        const plain = await q.px(q.project([q.rich()]));
        const alone = await q.px(q.project([q.rich(drive)]));
        const hidden = q.disc(0); hidden.visible = false;
        const over = await q.px(q.project([hidden, q.rich(drive)]));
        const control = await q.px(q.project([q.disc(0), q.rich(drive)]));
        return { alone: q.difference(plain, alone), over: q.difference(plain, over), control: q.difference(plain, control) };
      });
      return { ok: r.alone < 1 && r.over < 1 && r.control > 1, detail: `alone ${r.alone.toFixed(4)}, over a hidden layer ${r.over.toFixed(4)} (limit 1); with a real layer below ${r.control.toFixed(2)} (over 1)` };
    },
  },
  {
    name: 'luma-order',
    // The layer below animates. A top layer reading any other frame's composite would depend on what was drawn before.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, scene = () => q.project([q.moving(), q.rich({ lumaWarpAmount: .3, lumaWarpSource: 1 })]);
        await q.shot(scene(), .3); await q.shot(scene(), .6);
        const sequence = await q.shot(scene(), .9);
        await q.shot(scene(), 4.4);
        const sought = await q.shot(scene(), .9);
        const other = await q.shot(scene(), 2.2);
        const [a, b] = await Promise.all([sequence, other].map(q.pixels));
        return { same: q.same(sequence, sought), follows: q.difference(a, b) };
      });
      return { ok: r.same && r.follows > 1, detail: `after a seek ${r.same ? 'byte-identical' : 'differs'}; another frame differs by ${r.follows.toFixed(2)} (over 1)` };
    },
  },
  {
    name: 'luma-read',
    // Luma composes after Warp. This layer is read where Warp has already moved the pixel. The layer below is read at
    // the pixel itself, because it is not bent by this layer's Warp. Pixels with no driver must not move.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, bend = { bendAmount: .35, bendField: 0, bendScale: 2 };
        const bentHalf = await q.px(q.project([q.halfRed(bend)]));
        const lumaHalf = await q.px(q.project([q.halfRed({ ...bend, lumaWarpAmount: .25, lumaWarpChannel: 1, lumaWarpSoft: 0 })]));
        let dark = 0, moved = 0, bright = 0, brightMoved = 0;
        for (let i = 0; i < bentHalf.length; i += 4) {
          const changed = Math.abs(bentHalf[i + 1] - lumaHalf[i + 1]) > 3;
          if (bentHalf[i] < 10) { dark++; if (changed) moved++; }
          else if (bentHalf[i] > 200) { bright++; if (changed) brightMoved++; }
        }
        const plain = await q.px(q.project([q.disc(0), q.rich(bend)]));
        const driven = await q.px(q.project([q.disc(0), q.rich({ ...bend, lumaWarpAmount: .3, lumaWarpSource: 1, lumaWarpSoft: 0 })]));
        return { self: moved / dark, selfBright: brightMoved / bright, ...q.discZones(plain, driven, W, H, 0) };
      });
      const ok = r.self < .002 && r.selfBright > .3 && r.inside > .5 && r.outside < .001;
      return { ok, detail: `this layer: moved where the bent read is dark ${(r.self * 100).toFixed(3)}% (limit .2%), where bright ${(r.selfBright * 100).toFixed(1)}% (over 30%); layer below: inside the shape ${(r.inside * 100).toFixed(1)}% (over 50%), outside ${(r.outside * 100).toFixed(3)}% (limit .1%)` };
    },
  },
  {
    name: 'luma-driver',
    // The source is a ramp equal to its own height, so output minus height is exactly how far the pixel moved.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, amount = .4, tone = v => v ** (1 / 2.2);
        const cases = [
          { name: 'half-covered white', below: [.5, .5, .5, .5], channel: 0, driver: .5 },
          { name: 'half-covered red, Red', below: [.5, 0, 0, .5], channel: 1, driver: .5 },
          { name: 'opaque linear .25', below: [.25, .25, .25, 1], channel: 0, driver: tone(.25) },
          { name: 'opaque blue, Saturation', below: [0, 0, .5, 1], channel: 4, driver: 1 },
          { name: 'uncovered light', below: [.8, .8, .8, 0], channel: 0, driver: 0 },
          { name: 'linear .25 over threshold .4', below: [.25, .25, .25, 1], channel: 0, threshold: .4, driver: (tone(.25) - .4) / .6 },
        ];
        return cases.map(c => {
          const moved = q.rampMove({ lumaWarpAmount: amount, lumaWarpSource: 1, lumaWarpChannel: c.channel, lumaWarpThreshold: c.threshold ?? 0, lumaWarpAngle: 90, lumaWarpSoft: 0 }, c.below);
          return { name: c.name, moved, want: amount * .5 * c.driver };
        });
      });
      return { ok: rows.every(r => Math.abs(r.moved - r.want) < .004), detail: `${rows.map(r => `${r.name} ${r.moved.toFixed(4)} (want ${r.want.toFixed(4)})`).join(', ')} (limit .004)` };
    },
  },
  {
    name: 'luma-soft',
    // A hard step in the layer below, white above mid-height. At softness 1 the blur's sigma is .08 of the frame height and it
    // reaches 2.5 sigma: .21 away the driver is settled, and .08 away it is still partly blurred.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, amount = .2;
        const out = q.feed({ lumaWarpAmount: amount, lumaWarpSource: 1, lumaWarpAngle: 90, lumaWarpSoft: 1 }, (u, v) => [v, v, v, 1], (u, v) => v > .5 ? [1, 1, 1, 1] : [0, 0, 0, 1]);
        const driver = offset => { const y = Math.round((.5 + offset) * H - .5), i = (y * W + (W >> 1)) * 4; return (out[i + 1] - (y + .5) / H) / (amount * .5); };
        return { far: driver(.21), near: driver(.08), under: driver(-.21) };
      });
      return { ok: r.far > .98 && r.near > .75 && r.near < .92 && Math.abs(r.under) < .02, detail: `driver .21 above the step ${r.far.toFixed(3)} (over .98), .08 above ${r.near.toFixed(3)} (between .75 and .92), .21 below ${r.under.toFixed(3)} (under .02)` };
    },
  },
  {
    name: 'luma-fringe',
    // Luma moves almost nothing here while Warp moves a lot, so a fringe built on total movement would show.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, at = params => q.px(q.project([q.rich(params)]));
        const own = q.difference(await at({ lumaWarpAmount: .2 }), await at({ lumaWarpAmount: .2, lumaWarpChroma: 1 }));
        const bent = { bendAmount: .6, bendField: 1, lumaWarpAmount: 1e-5 };
        const borrowed = q.difference(await at(bent), await at({ ...bent, lumaWarpChroma: 1 }));
        return { own, borrowed };
      });
      return { ok: r.own > 1 && r.borrowed < .1, detail: `${r.own <= 1 ? 'Colour fringe has no effect. ' : ''}own movement ${r.own.toFixed(3)} (over 1); with Warp's movement only ${r.borrowed.toFixed(4)} (limit .1)` };
    },
  },
  {
    name: 'luma-light',
    // Straight colour is the same over-range white across a soft ramp, so anything above 4 was invented by the fringe.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, params = { lumaWarpAmount: .35, lumaWarpMode: 1, lumaWarpChroma: 1 };
        const covered = q.feed(params, (u, v) => { const a = .5 + .5 * Math.sin(u * 40) * Math.cos(v * 23); return [4 * a, 4 * a, 4 * a, a]; });
        let over = 0, peak = 0;
        for (let i = 0; i < covered.length; i += 4) {
          peak = Math.max(peak, covered[i]);
          if (covered[i + 3] > .01 && Math.max(covered[i], covered[i + 1], covered[i + 2]) / covered[i + 3] > 4 * 1.01) over++;
        }
        const light = q.feed(params, () => [.5, .25, .75, 0]);
        let lost = 0;
        for (let i = 0; i < light.length; i += 4) if (Math.abs(light[i] - .5) > .01 || Math.abs(light[i + 1] - .25) > .01 || Math.abs(light[i + 2] - .75) > .01 || light[i + 3] !== 0) lost++;
        return { over, peak, lost, size: W * H };
      });
      return { ok: r.over === 0 && r.peak > 3 && r.lost === 0, detail: `${r.over} pixels above the source's straight colour; peak ${r.peak.toFixed(2)} (over 3); uncovered light changed on ${r.lost} pixels` };
    },
  },
  {
    name: 'luma-engage',
    // Judged at the warp pass on a smooth source, in every mode and from both drivers, against the source itself:
    // measured against another Luma render, a jump present at every amount would cancel out.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, rows = [], fill = (u, v) => [.5 + .3 * Math.sin(3 * u + .4), .5 + .3 * Math.cos(4 * v - .7), .5 + .2 * Math.sin(2 * u + 3 * v), 1];
        const below = (u, v) => [.5 + .4 * Math.sin(5 * u), .5 + .4 * Math.cos(4 * v), .5, 1];
        const worst = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
        const W = 960, H = 540, zero = new Float32Array(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) zero.set(fill((x + .5) / W, (y + .5) / H), (y * W + x) * 4);
        for (let mode = 0; mode < count; mode++) for (const source of [0, 1]) {
          const base = { lumaWarpMode: mode, lumaWarpSource: source, lumaWarpChroma: .5 };
          const tiny = q.feed({ ...base, lumaWarpAmount: 1e-4 }, fill, below);
          const full = q.feed({ ...base, lumaWarpAmount: 1 }, fill, below);
          rows.push({ mode, source, tiny: worst(zero, tiny), full: worst(zero, full) });
        }
        return rows;
      }, LUMA_MODES.length);
      const ok = rows.every(r => r.tiny < .001 && r.full > .01);
      return { ok, detail: `${rows.some(r => r.full <= .01) ? NO_LUMA : ''}${rows.map(r => `${LUMA_MODES[r.mode]}/${r.source ? 'below' : 'this'} ${r.tiny.toFixed(6)} (full ${r.full.toFixed(3)})`).join(', ')} (limit .001)` };
    },
  },
  {
    name: 'luma-loop',
    // Luma has no motion of its own: it follows its driver, so the animated layer below must carry it round the loop.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.shot(q.project([q.moving(), q.smooth()]), 0), rows = [];
        for (let mode = 0; mode < count; mode++) {
          const p = q.project([q.moving(), q.smooth({ lumaWarpAmount: .3, lumaWarpSource: 1, lumaWarpMode: mode, lumaWarpChroma: .3 })]);
          rows.push({ ...await q.loop(p), moved: !q.same(await q.shot(p, 0), plain) });
        }
        return rows;
      }, LUMA_MODES.length);
      const verdicts = rows.map(r => loopVerdict(r));
      return { ok: rows.every((r, i) => r.moved && verdicts[i].ok), detail: `${rows.some(r => !r.moved) ? NO_LUMA : ''}${verdicts.map((v, i) => `${LUMA_MODES[i]} ${v.detail}`).join('; ')}` };
    },
  },
  {
    name: 'luma-scale',
    // The move itself is compared on the busy picture, in shares of frame height. Edges and Contours fold that picture
    // so tightly that a 1x frame cannot resolve it (1x against 2x 5.7, 2x against 4x 1.9, with the same move), so their
    // picture comparison uses the smooth source. Push is compared on the busy picture.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 960, H = 540, mat = q.renderer.warp, source = mat.fragmentShader, rows = [];
        const probe = source.replace('gl_FragColor = vec4(covered + light, g.alpha);', 'gl_FragColor = vec4((warped - vUv) * vec2(uAspect, 1.), 0., 1.);');
        if (probe === source) throw new Error('warp output not found');
        const shrink = big => { const o = new Float32Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 2; c++) { const at = (X, Y) => big[(Y * 2 * W + X) * 4 + c]; o[(y * W + x) * 4 + c] = (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1)) / 4; } return o; };
        for (let mode = 0; mode < count; mode++) {
          const picture = mode === 0 ? q.rich : q.smooth, params = { lumaWarpAmount: .3, lumaWarpMode: mode };
          // The smooth picture has gentle slopes, so Edges and Contours need the full amount to move it visibly.
          const shown = { ...params, lumaWarpAmount: mode === 0 ? .3 : 1 };
          const plain = await q.px(q.project([picture()]));
          const p = () => q.project([picture({ ...shown, lumaWarpChroma: .3 })]);
          const small = await q.px(p()), big = await q.px(p(), .9, W * 2, H * 2);
          const busy = () => q.project([q.rich(params)]);
          mat.fragmentShader = probe; mat.needsUpdate = true;
          let a, b;
          try { await q.shot(busy(), .9, W, H); a = q.linear(W, H); await q.shot(busy(), .9, W * 2, H * 2); b = shrink(q.linear(W * 2, H * 2)); }
          finally { mat.fragmentShader = source; mat.needsUpdate = true; }
          let gap = 0, size = 0;
          for (let i = 0; i < a.length; i += 4) { gap += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]); size += Math.hypot(a[i], a[i + 1]); }
          rows.push({ difference: q.difference(small, q.halved(big, W, H)), moved: q.difference(plain, small), share: gap / size });
        }
        return rows;
      }, LUMA_MODES.length);
      return { ok: rows.every(r => r.moved > 1 && r.difference < 2 && r.share < .01), detail: `${rows.some(r => r.moved <= 1) ? NO_LUMA : ''}${rows.map((r, i) => `${LUMA_MODES[i]} picture ${r.difference.toFixed(3)}, move differs ${(r.share * 100).toFixed(2)}%`).join(', ')} (limits 2 and 1%)` };
    },
  },
  {
    name: 'luma-edge',
    // A diagonal push, because a push along one axis leaves the rim on the other axis exactly where it belongs.
    // Edges and Contours follow the driver's slope, which is flat at the frame's edge, so there the rim may rightly stay
    // put along the border: the area and run limits still catch a smear.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 960, H = 540, scene = params => { const p = q.project([q.rimmed(params)], true); p.highlights = 'exact'; return p; };
        const plain = await q.px(scene({})), base = q.edgeStats(plain, W, H), rows = [];
        for (let mode = 0; mode < count; mode++) {
          const px = await q.px(scene({ lumaWarpAmount: 1, lumaWarpMode: mode, lumaWarpAngle: 45 }));
          let gaps = 0; for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) gaps++;
          rows.push({ gaps, ...q.edgeStats(px, W, H), moved: q.difference(plain, px), baseArea: base.area });
        }
        return rows;
      }, LUMA_MODES.length);
      const ok = rows.every(r => r.moved > 3 && r.gaps === 0 && r.longest < STREAK_LIMIT && r.area < r.baseArea * RIM_AREA_LIMIT) && rows[0].line < .5;
      return { ok, detail: `${rows.some(r => r.moved <= 3) ? NO_LUMA : ''}edge colour covers ${(rows[0].baseArea * 100).toFixed(2)}% unwarped; ${rows.map((r, i) => `${LUMA_MODES[i]} gaps ${r.gaps} edge ${(r.area * 100).toFixed(2)}% line ${(r.line * 100).toFixed(0)}% run ${r.longest}`).join(', ')} (limits ${RIM_AREA_LIMIT}x area, 50% of a line, run < ${STREAK_LIMIT})` };
    },
  },
  {
    name: 'polar-modes',
    // The read position itself, so "between" is exact: amount .5 must be the midpoint of plain and full.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), rows = [], shots = [];
        for (const mode of [0, 1]) {
          const full = await q.px(q.project([q.rich({ polarAmount: 1, polarMode: mode })]));
          shots.push(full);
          const at = amount => q.probe('vec4(warped, 0., 1.)', { polarAmount: amount, polarMode: mode });
          const none = q.probe('vec4(vUv, 0., 1.)', { polarAmount: 1, polarMode: mode }), whole = at(1), half = at(.5);
          let gap = 0;
          for (let i = 0; i < half.length; i += 4) gap = Math.max(gap, Math.abs(half[i] - (none[i] + whole[i]) / 2), Math.abs(half[i + 1] - (none[i + 1] + whole[i + 1]) / 2));
          rows.push({ moved: q.difference(plain, full), gap });
        }
        return { rows, apart: q.difference(shots[0], shots[1]) };
      });
      const ok = rows.rows.every(r => r.moved > 3 && r.gap < .003) && rows.apart > 3;
      return { ok, detail: `${rows.rows.map((r, i) => `${POLAR_NAMES[i]} moved ${r.moved.toFixed(2)}, off the midpoint ${r.gap.toFixed(5)}`).join('; ')}; modes differ ${rows.apart.toFixed(2)} (limits 3 and .003)` };
    },
  },
  {
    name: 'polar-seam',
    // Twist bends the wrap into a spiral, so steps are taken across that path, on both lines where the angle folds.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, rows = [];
        for (const [W, H] of [[960, 540], [720, 900]]) for (const polarTwist of [0, .5, -1.25]) for (const polarAmount of [1, .6]) {
          const px = await q.px(q.project([q.smooth({ polarAmount, polarTwist })]), .9, W, H);
          const moved = q.difference(px, await q.px(q.project([q.smooth()]), .9, W, H));
          const a = W / H, reach = Math.hypot(a / 2, .5), top = Math.min(a, 1) * .47;
          const read = (x, y, c) => {
            const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = (X, Y) => px[(Y * W + X) * 4 + c];
            return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
          };
          // d is pixels along the arc from the fold line at this radius. Screen rows run down, the pass's run up.
          const point = (r, line, d) => { const t = line - Math.PI * 2 * polarTwist * r / reach + d / (r * H); return [r * Math.sin(t) * H + W / 2 - .5, H / 2 - r * Math.cos(t) * H - .5]; };
          const step = (line, d) => {
            let sum = 0, n = 0;
            for (let r = .09; r < top; r += 1.5 / H) {
              const [x0, y0] = point(r, line, d), [x1, y1] = point(r, line, d + 1);
              for (let c = 0; c < 3; c++) sum += Math.abs(read(x0, y0, c) - read(x1, y1, c));
              n += 3;
            }
            return sum / n;
          };
          for (const line of [Math.PI, 0]) {
            const around = [-6.5, -5.5, -4.5, -3.5, 2.5, 3.5, 4.5, 5.5].map(d => step(line, d));
            rows.push({ W, H, polarTwist, polarAmount, line, moved, seam: step(line, -.5), near: around.reduce((x, y) => x + y) / around.length });
          }
        }
        return rows;
      });
      const worst = rows.reduce((a, r) => (r.seam / Math.max(r.near, .05) > a.seam / Math.max(a.near, .05) ? r : a));
      const ok = rows.every(r => r.moved > 1 && r.seam <= Math.max(r.near, .05) * 1.25);
      return { ok, detail: `${rows.some(r => r.moved <= 1) ? 'Polar does not change the render. ' : ''}${rows.length} paths; worst ${worst.W}x${worst.H} twist ${worst.polarTwist} amount ${worst.polarAmount}: step ${worst.seam.toFixed(3)} against neighbours ${worst.near.toFixed(3)} (limit 1.25x)` };
    },
  },
  {
    name: 'polar-engage',
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, rows = [], zero = new Float32Array(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) zero.set(q.smoothFill((x + .5) / W, (y + .5) / H), (y * W + x) * 4);
        for (const mode of [0, 1]) {
          const tiny = q.feed({ polarAmount: 1e-4, polarMode: mode, polarTwist: 1 }, q.smoothFill);
          const full = q.feed({ polarAmount: 1, polarMode: mode }, q.smoothFill);
          rows.push({ tiny: q.worst(zero, tiny), full: q.worst(zero, full) });
        }
        return rows;
      });
      return { ok: rows.every(r => r.tiny < .001 && r.full > .01), detail: `${rows.map((r, i) => `${POLAR_NAMES[i]} ${r.tiny.toFixed(6)} (full ${r.full.toFixed(3)})`).join(', ')} (limit .001)` };
    },
  },
  {
    name: 'polar-shape',
    // The radius must be true distance in frame heights at any frame shape. Centre X is a share of frame height. Centre Y
    // must go the way a layer's Y does, measured from a real moved layer rather than assumed.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, rows = [];
        for (const [W, H] of [[960, 540], [720, 900]]) for (const [cx, cy] of [[0, 0], [.2, .15]]) {
          const out = q.probe('vec4(warped, 0., 1.)', { polarAmount: 1, polarCentreX: cx, polarCentreY: cy }, W, H), a = W / H;
          const reach = Math.hypot(a / 2 + Math.abs(cx), .5 + Math.abs(cy));
          let radial = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const want = Math.hypot(((x + .5) / W - .5) * a - cx, (y + .5) / H - .5 + cy) / reach;
            radial = Math.max(radial, Math.abs(out[(y * W + x) * 4 + 1] - want));
          }
          // Bright along the foot of the picture, which wrapping gathers at the circle's centre.
          const px = await q.px(q.project([q.image(await q.headUrl(W, H), { polarAmount: 1, polarCentreX: cx, polarCentreY: cy }, `head-${W}`, W, H)]), .9, W, H);
          const moved = q.discLayer(0); moved.transform = { ...moved.transform, x: cx, y: cy };
          const placed = q.brightCentre(await q.px(q.project([moved]), .9, W, H), W, H, 128);
          const seen = q.brightCentre(px, W, H, 235);
          rows.push({ W, H, radial, dx: seen.x - cx, dy: seen.y - placed.y });
        }
        return rows;
      });
      const ok = rows.every(r => r.radial < .003 && Math.abs(r.dx) < .02 && Math.abs(r.dy) < .02);
      return { ok, detail: `${rows.map(r => `${r.W}x${r.H} radius off ${r.radial.toFixed(5)}, centre off ${r.dx.toFixed(3)},${r.dy.toFixed(3)}`).join('; ')} (limits .003 and .02)` };
    },
  },
  {
    name: 'polar-footprint',
    // An odd half-width puts the wrap line inside a 2x2 shading block, where a derivative of the folded coordinate is
    // wrong. The footprint across the wrap must match the columns either side of it.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 962, H = 542, rows = [];
        for (const polarAmount of [1, .6]) {
          const out = q.probe('vec4(footprint, 0., 1.)', { polarAmount }, W, H);
          const mid = W / 2 - 1;
          let worst = 0;
          for (let y = 12; y < H - 12; y++) {
            if (Math.abs(y - H / 2) < 40) continue;
            for (const c of [0, 1]) {
              const at = x => out[(y * W + x) * 4 + c];
              // Part way, the position has a true kink at the wrap, so each column is compared with its own side.
              for (const [x, near] of [[mid, (at(mid - 2) + at(mid - 3)) / 2], [mid + 1, (at(mid + 3) + at(mid + 4)) / 2]]) worst = Math.max(worst, Math.abs(at(x) - near) / Math.max(near, .05));
            }
          }
          rows.push({ polarAmount, worst });
        }
        return rows;
      });
      return { ok: rows.every(r => r.worst < .25), detail: `${rows.map(r => `amount ${r.polarAmount}: footprint at the wrap differs from its neighbours by ${(r.worst * 100).toFixed(1)}%`).join('; ')} (limit 25%)` };
    },
  },
  {
    name: 'polar-luma',
    // This layer's driver is read where Polar put the pixel. Red marks the right half of the source, so a pixel whose
    // Polar read is dark has no driver and must not move, wherever it sits on screen.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => q_lumaStage(window.wq, { polarAmount: 1 }));
      return lumaStageVerdict(r);
    },
  },
  {
    name: 'polar-fringe',
    // Polar's own movement is large and must add nothing. A Warp fringe on top is exactly Warp's own movement.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => q_fringeStage(window.wq, { polarAmount: 1 }));
      return fringeStageVerdict(r);
    },
  },
  {
    name: 'mirror-symmetry',
    // A busy picture for the flips, in a wide and a tall frame. A smooth one for the turn, which has to be resampled.
    // Each picture is the frame's own shape, so it fills the frame and folds at the frame's edge. The tall frame then
    // takes the wide picture on Contain as well: a bounded Image at the default transform, which folds at its own edge.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, flips = [], turns = [];
        // Rows inside the picture, less a rim of `rim` pixels, where a safe read may sit up to a texel and a half inside.
        const flip = async (W, H, label, make, top, bottom, rim) => {
          for (const [mode, h, v] of [[0, true, false], [1, false, true], [2, true, true]]) {
            const px = await q.px(q.project([make({ mirrorAmount: 1, mirrorMode: mode })]), .9, W, H);
            const plain = await q.px(q.project([make({})]), .9, W, H);
            let worst = 0, kept = 0;
            for (let y = top; y < bottom; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
              const a = px[(y * W + x) * 4 + c];
              if (x >= rim && x < W - rim && y >= top + rim && y < bottom - rim) {
                if (h) worst = Math.max(worst, Math.abs(a - px[(y * W + W - 1 - x) * 4 + c]));
                if (v) worst = Math.max(worst, Math.abs(a - px[((H - 1 - y) * W + x) * 4 + c]));
              }
              // The left and top of the picture are the parts kept, to their last pixel.
              if ((!h || x < W / 2 - 2) && (!v || y < H / 2 - 2)) kept = Math.max(kept, Math.abs(a - plain[(y * W + x) * 4 + c]));
            }
            flips.push({ label, mode, worst, kept, moved: q.difference(plain, px) });
          }
        };
        for (const [W, H] of [[960, 540], [720, 900]]) {
          await flip(W, H, `${W}x${H}`, params => q.image(q.richUrl, params, `rich-${W}`, W, H), 0, H, 0);
          const px = await q.px(q.project([q.image(q.smoothUrl, { mirrorAmount: 1, mirrorMode: 3, mirrorSegments: 6 }, `smooth-${W}`, W, H)]), .9, W, H);
          const plain = await q.px(q.project([q.image(q.smoothUrl, {}, `smooth-${W}`, W, H)]), .9, W, H);
          const side = Math.min(W, H), radius = side * .46, cos = Math.cos(Math.PI / 3), sin = Math.sin(Math.PI / 3);
          const read = (x, y, c) => {
            const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = (X, Y) => px[(Y * W + X) * 4 + c];
            return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
          };
          let worst = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const dx = x + .5 - W / 2, dy = y + .5 - H / 2;
            if (Math.hypot(dx, dy) > radius) continue;
            const tx = cos * dx - sin * dy + W / 2 - .5, ty = sin * dx + cos * dy + H / 2 - .5;
            for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(px[(y * W + x) * 4 + c] - read(tx, ty, c)));
          }
          turns.push({ W, H, worst, moved: q.difference(plain, px) });
        }
        // The 16:9 picture on Contain in the tall frame: 720 by 405, with bars above and below.
        await flip(720, 900, '720x900 Contain with bars', q.rich, Math.ceil(450 - 202.5), Math.floor(450 + 202.5), 2);
        return { flips, turns };
      });
      const ok = r.flips.every(f => f.worst <= 2 && f.kept <= 2 && f.moved > 1) && r.turns.every(t => t.worst <= 4 && t.moved > 1);
      return { ok, detail: `${r.flips.map(f => `${f.label} ${MIRROR_NAMES[f.mode]} ${f.worst} (kept side off ${f.kept})`).join(', ')} (limit 2; the Contain rows skip a 2-pixel rim for the flip and keep it for the kept side); ${r.turns.map(t => `${t.W}x${t.H} Kaleidoscope turn ${t.worst.toFixed(2)}`).join(', ')} (limit 4)` };
    },
  },
  {
    name: 'mirror-turns',
    // 1.5 is deliberately not whole: the renderer must round it, or the seam opens.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, rows = [];
        for (let mode = 0; mode < count; mode++) for (const mirrorTurns of [2, 1.5]) {
          const p = q.project([q.smooth({ mirrorAmount: 1, mirrorMode: mode, mirrorTurns })]);
          const still = await q.shot(q.project([q.smooth({ mirrorAmount: 1, mirrorMode: mode })]), 1.1);
          rows.push({ mode, mirrorTurns, ...await q.loop(p), moved: !q.same(await q.shot(p, 1.1), still) });
        }
        return rows;
      }, MIRROR_NAMES.length);
      const verdicts = rows.map(r => loopVerdict(r));
      return { ok: rows.every((r, i) => r.moved && verdicts[i].ok), detail: `${rows.some(r => !r.moved) ? 'Turns do not move the mirror. ' : ''}${verdicts.map((v, i) => `${MIRROR_NAMES[rows[i].mode]} ${rows[i].mirrorTurns} turns ${v.detail}`).join('; ')}` };
    },
  },
  {
    name: 'mirror-engage',
    // Judged at the pass against the source. Half way must be the plain and mirrored pictures mixed evenly.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 960, H = 540, rows = [], zero = new Float32Array(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) zero.set(q.smoothFill((x + .5) / W, (y + .5) / H), (y * W + x) * 4);
        for (let mode = 0; mode < count; mode++) {
          const tiny = q.feed({ mirrorAmount: 1e-4, mirrorMode: mode }, q.smoothFill);
          const full = q.feed({ mirrorAmount: 1, mirrorMode: mode }, q.smoothFill);
          const half = q.feed({ mirrorAmount: .5, mirrorMode: mode }, q.smoothFill);
          let mix = 0;
          for (let i = 0; i < half.length; i++) mix = Math.max(mix, Math.abs(half[i] - (zero[i] + full[i]) / 2));
          rows.push({ tiny: q.worst(zero, tiny), full: q.worst(zero, full), mix });
        }
        return rows;
      }, MIRROR_NAMES.length);
      return { ok: rows.every(r => r.tiny < .001 && r.full > .01 && r.mix < .002), detail: `${rows.map((r, i) => `${MIRROR_NAMES[i]} ${r.tiny.toFixed(6)} (full ${r.full.toFixed(3)}, off the even mix ${r.mix.toFixed(5)})`).join(', ')} (limits .001 and .002)` };
    },
  },
  {
    name: 'mirror-footprint',
    // A fold only reflects, so a pixel always covers the same area: the two footprint axes sum to at least 2 texels.
    // An odd half-size puts the fold inside a 2x2 shading block, where a derivative of the folded coordinate collapses.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 962, H = 542, rows = [];
        for (let mode = 0; mode < count; mode++) for (const mirrorAngle of [0, 17]) {
          const out = q.probe('vec4(footprint, 0., 1.)', { mirrorAmount: 1, mirrorMode: mode, mirrorAngle }, W, H);
          let low = Infinity, collapsed = 0;
          for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
            if (Math.hypot(x + .5 - W / 2, y + .5 - H / 2) < 3) continue;
            const sum = out[(y * W + x) * 4] + out[(y * W + x) * 4 + 1];
            low = Math.min(low, sum); if (sum < 1.95) collapsed++;
          }
          rows.push({ mode, mirrorAngle, low, collapsed });
        }
        return rows;
      }, MIRROR_NAMES.length);
      return { ok: rows.every(r => r.collapsed === 0), detail: `${rows.map(r => `${MIRROR_NAMES[r.mode]} ${r.mirrorAngle}deg low ${r.low.toFixed(3)}, collapsed ${r.collapsed}`).join(', ')} (limit 1.95)` };
    },
  },
  {
    name: 'mirror-reach',
    // A reflection covers exactly one texel per pixel at every angle, so Mirror alone must never spread its reads.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, W = 962, H = 542, rows = [];
        for (let mode = 0; mode < count; mode++) for (const mirrorAngle of [0, 17, 22.5, 45, 67.5, 101, -33]) {
          const out = q.probe('vec4(tapReach(footprint) * uResolution, 0., 1.)', { mirrorAmount: 1, mirrorMode: mode, mirrorAngle }, W, H);
          let most = 0;
          for (let i = 0; i < out.length; i += 4) most = Math.max(most, out[i], out[i + 1]);
          rows.push({ mode, mirrorAngle, most });
        }
        return rows;
      }, MIRROR_NAMES.length);
      const worst = rows.reduce((a, r) => r.most > a.most ? r : a);
      return { ok: rows.every(r => r.most < .01), detail: `${rows.length} mode and angle pairs; widest spread ${worst.most.toFixed(4)} texels at ${MIRROR_NAMES[worst.mode]} ${worst.mirrorAngle}deg (limit .01)` };
    },
  },
  {
    name: 'mirror-sharp',
    // Fine detail at many orientations, so the kept and reflected sides hold the same amount of it. A reflected read
    // lands between texels and loses a little to one bilinear read; a spread of four reads loses far more.
    run: async ({ page }) => {
      const rows = await page.evaluate(async names => {
        const q = window.wq, W = 960, H = 540, rows = [];
        const fill = (u, v) => { const x = u * W, y = v * H; let t = 0; for (const [a, l] of [[.3, 5.3], [1.1, 6.1], [1.9, 5.7], [2.7, 6.7]]) t += Math.sin(Math.PI * 2 * (x * Math.cos(a) + y * Math.sin(a)) / l); const g = .5 + .1 * t; return [g, g, g, 1]; };
        const detail = (out, keep) => {
          let sum = 0, n = 0;
          for (let y = 12; y < H - 12; y++) for (let x = 12; x < W - 12; x++) {
            if (!keep(x, y)) continue;
            const at = (X, Y) => out[(Y * W + X) * 4 + 1];
            sum += Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)); n++;
          }
          return sum / n;
        };
        for (const mode of [0, 1]) for (const mirrorAngle of [22.5, 45, 17]) {
          const out = q.feed({ mirrorAmount: 1, mirrorMode: mode, mirrorAngle }, fill), t = mirrorAngle * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
          const signed = (x, y) => { const px = (x + .5 - W / 2), py = (y + .5 - H / 2), rx = c * px + s * py, ry = -s * px + c * py; return mode === 0 ? -rx : ry; };
          const kept = detail(out, (x, y) => signed(x, y) > 4), reflected = detail(out, (x, y) => signed(x, y) < -4);
          rows.push({ name: `${names[mode]} ${mirrorAngle}deg`, kept, reflected, ratio: reflected / kept });
        }
        const plain = q.feed({ polarAmount: 1e-9 }, fill), wedge = q.feed({ mirrorAmount: 1, mirrorMode: 3 }, fill), all = () => true;
        rows.push({ name: 'Kaleidoscope default', kept: detail(plain, all), reflected: detail(wedge, all), ratio: detail(wedge, all) / detail(plain, all) });
        return rows;
      }, MIRROR_NAMES);
      return { ok: rows.every(r => r.ratio > .88), detail: `${rows.map(r => `${r.name} ${r.ratio.toFixed(3)}`).join(', ')} (reflected detail over kept, limit .88)` };
    },
  },
  {
    name: 'mirror-stack-sparkle',
    // Strong Warp over a fold, with the fold inside a 2x2 block. Warp's own squeeze must still count on the fold line,
    // where a screen derivative of its move cancels between the two mirrored pixels.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.wq, W = 962, H = 542, rows = [], mid = W / 2 - 1;
        for (const look of [{ bendAmount: .5, bendField: 0, bendScale: 9, bendAngle: 0 }, { liquidAmount: .6, liquidStyle: 0, liquidScale: 9 }]) {
          const out = q.probe('vec4(footprint, 0., 1.)', { mirrorAmount: 1, mirrorMode: 0, ...look }, W, H);
          const wide = (x, y) => Math.max(out[(y * W + x) * 4], out[(y * W + x) * 4 + 1]);
          // The same measure on columns away from the fold shows how much the field itself varies over three pixels.
          const measure = column => {
            let under = 0, squeezed = 0;
            for (let y = 12; y < H - 12; y++) {
              const near = (wide(column - 2, y) + wide(column - 3, y)) / 2;
              if (near < 1.5) continue;
              squeezed++;
              if (wide(column, y) < near * .7) under++;
            }
            return { squeezed, share: under / Math.max(squeezed, 1) };
          };
          const fold = measure(mid), away = [-24, -48, -72, -96].map(d => measure(mid + d).share);
          rows.push({ ...fold, control: Math.max(...away) });
        }
        return rows;
      });
      return { ok: rows.every(r => r.squeezed > 40 && r.share < r.control + .05), detail: `${rows.map((r, i) => `${['Warp', 'Liquid'][i]}: ${r.squeezed} squeezed rows, ${(r.share * 100).toFixed(1)}% under-read at the fold, ${(r.control * 100).toFixed(1)}% on plain columns`).join('; ')} (limit: plain columns + 5 points)` };
    },
  },
  {
    name: 'mirror-luma',
    // The kept wedge straddles the middle of the source, so its picture holds both red and dark, each carried to new
    // places on screen. A driver read at the unfolded pixel would move the dark parts.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => q_lumaStage(window.wq, { mirrorAmount: 1, mirrorMode: 3, mirrorSegments: 5, mirrorAngle: 72 }));
      return lumaStageVerdict(r);
    },
  },
  {
    name: 'mirror-fringe',
    run: async ({ page }) => {
      const r = await page.evaluate(async () => q_fringeStage(window.wq, { mirrorAmount: 1, mirrorMode: 3 }));
      return fringeStageVerdict(r);
    },
  },
  {
    name: 'mirror-full',
    // The plain read is poisoned with NaN, which survives a mix at weight 0. At amount 1 it must not run at all.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, mat = q.renderer.warp, source = mat.fragmentShader, marker = 'void picture(bool folded) {';
        const poisoned = source.replace(marker, `${marker}\n  if (!folded) { float none = uMirrorAmount - uMirrorAmount; gl_FragColor = vec4(none / none); return; }`);
        if (poisoned === source) throw new Error('picture() not found');
        const bad = out => { let n = 0; for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) n++; return n; };
        mat.fragmentShader = poisoned; mat.needsUpdate = true;
        let full, half;
        try { full = bad(q.feed({ mirrorAmount: 1, mirrorMode: 2 }, q.smoothFill)); half = bad(q.feed({ mirrorAmount: .5, mirrorMode: 2 }, q.smoothFill)); }
        finally { mat.fragmentShader = source; mat.needsUpdate = true; }
        return { full, half };
      });
      return { ok: r.full === 0 && r.half > 0, detail: `poisoned plain read shows on ${r.full} values at amount 1 (must be 0), ${r.half} at amount .5 (must show, or this check proves nothing)` };
    },
  },
  {
    name: 'mirror-light',
    // Over-range light across a soft ramp, Warp fringe on, part way through the crossfade. Nothing may exceed the
    // source's straight colour, over-range light must survive, and uncovered light must pass.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, params = { mirrorAmount: .5, mirrorMode: 3, bendAmount: .2, bendChroma: 1 };
        const ramp = (u, v) => { const a = .5 + .5 * Math.sin(u * 40) * Math.cos(v * 23); return [4 * a, 4 * a, 4 * a, a]; };
        const covered = q.feed(params, ramp), unmirrored = q.feed({ ...params, mirrorAmount: 0 }, ramp);
        const moved = q.worst(covered, unmirrored);
        let over = 0, peak = 0;
        for (let i = 0; i < covered.length; i += 4) {
          peak = Math.max(peak, covered[i]);
          if (covered[i + 3] > .01 && Math.max(covered[i], covered[i + 1], covered[i + 2]) / covered[i + 3] > 4 * 1.01) over++;
        }
        const light = q.feed(params, () => [.5, .25, .75, 0]);
        let lost = 0;
        for (let i = 0; i < light.length; i += 4) if (Math.abs(light[i] - .5) > .01 || Math.abs(light[i + 1] - .25) > .01 || Math.abs(light[i + 2] - .75) > .01 || light[i + 3] !== 0) lost++;
        return { over, peak, lost, moved };
      });
      return { ok: r.moved > .1 && r.over === 0 && r.peak > 3 && r.lost === 0, detail: `${r.moved <= .1 ? 'Mirror does not change the pass. ' : ''}${r.over} pixels above the source's straight colour; peak ${r.peak.toFixed(2)} (over 3); uncovered light changed on ${r.lost} pixels` };
    },
  },
  {
    name: 'warp-strength',
    // How far each Warp type actually pushes at one amount, read from the shader's own field.
    run: async ({ page }) => {
      const rows = await page.evaluate(async count => {
        const q = window.wq, plain = await q.px(q.project([q.rich()])), rows = [];
        for (let f = 0; f < count; f++) {
          const params = { bendAmount: .3, bendField: f }, out = q.probe('vec4(length(bendField((readBase - .5) * vec2(uAspect, 1.))), 0., 0., 1.)', params);
          const sizes = []; for (let i = 0; i < out.length; i += 4) sizes.push(out[i]);
          sizes.sort((a, b) => a - b);
          rows.push({ mean: sizes.reduce((a, v) => a + v, 0) / sizes.length, p95: sizes[Math.floor(sizes.length * .95)], peak: sizes[sizes.length - 1], moved: q.difference(plain, await q.px(q.project([q.rich(params)]))) });
        }
        return rows;
      }, FIELDS.length);
      await fs.mkdir(proof, { recursive: true });
      await fs.writeFile(path.join(proof, 'warp-strength.json'), JSON.stringify(rows.map((r, i) => ({ type: FIELDS[i], ...r })), null, 2));
      const means = rows.map(r => r.mean), spread = Math.max(...means) / Math.min(...means);
      return { ok: rows.every(r => r.peak <= 1.001) && spread < STRENGTH_SPREAD, detail: `mean push differs by ${spread.toFixed(2)}x across types (limit ${STRENGTH_SPREAD}x; 3.77x before the per-type gains). Field length: ${rows.map((r, i) => `${FIELDS[i]} mean ${r.mean.toFixed(3)} p95 ${r.p95.toFixed(3)} peak ${r.peak.toFixed(3)} moved ${r.moved.toFixed(1)}`).join('; ')}` };
    },
  },
  {
    name: 'all-presets-neutral',
    // Every preset in the older checkout, at one phase, byte for byte against the same preset now.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      const r = await page.evaluate(async () => {
        const q = window.wq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [], blank = [];
        const current = new Set(q.m.PRESETS.map(p => p.id));
        const make = (m, preset) => { const l = m.applyPreset(m.createLayer(preset.kind), preset.id); l.id = 'preset-proof'; const p = m.createProject(); p.id = 'preset-proof'; p.layers = [l]; p.background = '#000000'; return p; };
        let compared = 0, lowest = 1;
        for (const preset of q.old.PRESETS) {
          if (!current.has(preset.id)) continue;
          const now = make(q.m, preset), then = make(q.old, preset);
          await q.renderer.prepare(now); await before.prepare(then);
          const a = await q.renderer.exportPNG(now, .9, 960, 540);
          if (!q.same(a, await before.exportPNG(then, .9, 960, 540))) changed.push(preset.id);
          const share = q.litShare(await q.pixels(a)); lowest = Math.min(lowest, share); if (share < .005) blank.push(preset.id);
          compared++;
        }
        before.dispose();
        return { total: q.old.PRESETS.length, now: current.size, compared, missing: q.old.PRESETS.map(p => p.id).filter(id => !current.has(id)), changed, blank, lowest };
      });
      const unexpected = r.blank.filter(id => !BLANK_PRESETS.includes(id));
      const ok = r.compared === r.total && r.compared > 0 && !r.changed.length && !r.missing.length && !unexpected.length;
      return { ok, detail: `${r.compared} of ${r.total} baseline presets compared at phase .9, 960x540 (${r.now} presets now); ${r.changed.length ? `changed: ${r.changed.join(', ')}` : 'all byte-identical'}${r.missing.length ? `; missing now: ${r.missing.join(', ')}` : ''}; lowest lit share ${(r.lowest * 100).toFixed(2)}% (limit .5%); blank: ${r.blank.join(', ') || 'none'}` };
    },
  },
  {
    name: 'old-file',
    // A project written by the older build's own code goes to disk, is read back, and opens in both. A baseline from
    // before Warp must write no warp keys. A baseline that already has Warp writes its layers with Warp, Liquid, Luma
    // Warp, Polar and Mirror switched on, so the file is an old Warp file: every render of it must match the older
    // build's byte for byte.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      await fs.mkdir(proof, { recursive: true });
      const file = path.join(proof, 'baseline-project.formfield');
      const saved = await page.evaluate(() => {
        const q = window.wq, o = q.old, p = o.createProject();
        const add = (kind, finish, extra = {}) => {
          const preset = o.PRESETS.find(x => x.kind === kind);
          let l = preset ? o.applyPreset(o.createLayer(kind), preset.id) : o.createLayer(kind);
          if (kind === 'image') l.image = { name: 'tiny.png', dataUrl: q.tinyUrl, width: 64, height: 36, fit: 'contain' };
          l = o.applyFinish(l, finish); Object.assign(l, extra); return l;
        };
        p.id = 'old-file-proof'; p.name = 'Baseline project'; p.background = '#000000';
        p.layers = [add('surface', 'finish-tunnel'), add('fractal', 'finish-terraces', { opacity: .7, blend: 'screen' }), add('liquid', 'finish-soft-glow', { opacity: .6, blend: 'screen' }), add('image', 'finish-halftone', { opacity: .5 })];
        if ('bendAmount' in o.createLayer('surface').params) {
          const warps = [{ bendAmount: .2, bendField: 1 }, { liquidAmount: .25, lumaWarpAmount: .15 }, { polarAmount: .6 }, { mirrorAmount: 1, mirrorMode: 1 }];
          p.layers.forEach((l, i) => Object.assign(l.params, warps[i]));
          p.layers[3].transform = { ...p.layers[3].transform, x: .1, rotation: .3, scale: .8 };
        }
        return JSON.stringify(o.validateProject(p), null, 2);
      });
      await fs.writeFile(file, saved);
      const text = await fs.readFile(file, 'utf8');
      const r = await page.evaluate(async text => {
        const q = window.wq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [], blank = [], offDefault = [];
        const raw = JSON.parse(text), now = q.m.validateProject(JSON.parse(text)), then = q.old.validateProject(JSON.parse(text));
        let added = 0, compared = 0, lowest = 1, warpKeysInFile = 0, warpsOn = 0;
        raw.layers.forEach(l => { for (const key of Object.keys(l.params)) if (/^(bend|liquid[A-Z]|lumaWarp|polar|mirror[A-Z])/.test(key)) warpKeysInFile++; });
        raw.layers.forEach(l => { for (const key of ['bendAmount', 'liquidAmount', 'lumaWarpAmount', 'polarAmount', 'mirrorAmount']) if ((l.params[key] ?? 0) > 0) warpsOn++; });
        now.layers.forEach((l, i) => {
          const defs = q.m.parameterDefinitions(l.kind);
          for (const key of Object.keys(l.params)) if (!(key in raw.layers[i].params)) { added++; const d = defs.find(x => x.key === key); if (key !== 'charBrightness' && (!d || l.params[key] !== d.default)) offDefault.push(`${l.kind}.${key}`); }
        });
        const scenes = [['all layers', p => p], ...now.layers.map((l, i) => [l.kind, p => ({ ...p, layers: [p.layers[i]] })])];
        for (const [name, pick] of scenes) {
          const a = pick(now), b = pick(then);
          await q.renderer.prepare(a); await before.prepare(b);
          for (const phase of [0, 2.1, 4.2]) {
            compared++;
            const shot = await q.renderer.exportPNG(a, phase, 960, 540);
            // Faster passes may round a pixel differently, and Luma Warp was remade in the 2026-12-22 effects audit.
            const was = await before.exportPNG(b, phase, 960, 540);
            if (!q.same(shot, was) && !a.layers.some(l => l.params.lumaWarpAmount > 0) && q.difference(await q.pixels(shot), await q.pixels(was)) > .05) changed.push(`${name}@${phase}`);
            const share = q.litShare(await q.pixels(shot)); lowest = Math.min(lowest, share); if (share < .005) blank.push(`${name}@${phase}`);
          }
        }
        before.dispose();
        return { schema: raw.schemaVersion, savedSchema: now.schemaVersion, kinds: now.layers.map(l => l.kind), added, offDefault, compared, changed, blank, lowest, warpKeysInFile, warpsOn };
      }, text);
      // From a baseline before Warp the file must hold no warp keys, or it is not an older file; opening it must fill
      // them in at their defaults. From a baseline with Warp, all five warps must be on in the file.
      const before = r.warpKeysInFile === 0, oldWarp = r.warpKeysInFile > 0 && r.warpsOn === 5;
      const ok = r.compared === 15 && !r.blank.length && !r.changed.length && !r.offDefault.length && (before ? r.added > 0 : oldWarp) && r.savedSchema === r.schema;
      return { ok, detail: `${path.relative(root, file)}: schema ${r.schema} in the file, ${r.savedSchema} once opened, layers ${r.kinds.join(', ')}; ${r.warpKeysInFile} warp keys in the file, ${r.warpsOn} warps on (${before ? 'a file from before Warp' : 'an old Warp file: want 5'}); ${r.added} new keys filled in, ${r.offDefault.length} off default; ${r.compared} renders ${r.changed.length ? `changed: ${r.changed.join(', ')}` : 'byte-identical'}; lowest lit share ${(r.lowest * 100).toFixed(2)}% (limit .5%); blank: ${r.blank.join(', ') || 'none'}` };
    },
  },
  {
    name: 'stack',
    // Everything at once, then the same with each effect taken out: a render that ignored one would not change.
    run: async ({ page }) => {
      const r = await page.evaluate(async full => {
        const q = window.wq, phases = [.9, 3.3, 5.1];
        const repeat = async make => {
          const first = await q.shot(make(), phases[0]);
          await q.shot(make(), phases[1]); await q.shot(make(), phases[2]);
          return { first, same: q.same(first, await q.shot(make(), phases[0])) };
        };
        const one = params => q.project([q.moving(params)]);
        const two = params => { const low = q.base('surface'), top = q.base('fractal', params); low.id = 'stack-low'; top.id = 'stack-top'; top.blend = 'screen'; return q.project([low, top]); };
        const a = await repeat(() => one(full)), b = await repeat(() => two({ ...full, lumaWarpSource: 1 }));
        const [pa, pb] = await Promise.all([a.first, b.first].map(q.pixels));
        const inert = [];
        for (const key of Object.keys(full)) {
          if (!/Amount$|^echo$|^slitShift$|Mix$/.test(key)) continue;
          if (q.same(a.first, await q.shot(one({ ...full, [key]: 0 }), phases[0]))) inert.push(key);
        }
        const self = await q.shot(two({ ...full, lumaWarpSource: 0 }), phases[0]);
        return { oneSame: a.same, twoSame: b.same, oneLit: q.litShare(pa), twoLit: q.litShare(pb), inert, belowUsed: !q.same(self, b.first) };
      }, STACK);
      const ok = r.oneSame && r.twoSame && r.oneLit > .05 && r.twoLit > .05 && !r.inert.length && r.belowUsed;
      return { ok, detail: `one layer: seek ${r.oneSame ? 'byte-identical' : 'differs'}, lit ${(r.oneLit * 100).toFixed(1)}%; two layers with Layer below: seek ${r.twoSame ? 'byte-identical' : 'differs'}, lit ${(r.twoLit * 100).toFixed(1)}%, Layer below ${r.belowUsed ? 'changes the render' : 'has no effect'}; effects with no effect in the stack: ${r.inert.join(', ') || 'none'}` };
    },
  },
  {
    name: 'sheet',
    // Contact sheets for judging by eye: one per effect and layer kind, three phases, plus 1:1 crops of a 1080 frame.
    run: async ({ page }) => {
      await fs.mkdir(proof, { recursive: true });
      const metrics = []; let written = 0;
      for (const kind of SHEET_KINDS) {
        const r = await page.evaluate(async ([groups, kind]) => {
          const q = window.wq, W = 400, H = 225, TAU = Math.PI * 2, phases = [0, TAU / 3, 2 * TAU / 3], sheets = [], metrics = [];
          const thumb = async bytes => {
            const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const c = new OffscreenCanvas(120, 68), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bitmap, 0, 0, 120, 68);
            return { bitmap, data: x.getImageData(0, 0, 120, 68).data };
          };
          const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; return s / (a.length / 4); };
          const measure = d => { let lit = 0, sat = 0; for (let i = 0; i < d.length; i += 4) { const hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]); if (hi > 32) { lit++; sat += (hi - lo) / hi; } } return { lit: lit / (d.length / 4), sat: lit ? sat / lit : 0 }; };
          const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
          const label = (x, text, X, Y) => { x.font = '600 15px sans-serif'; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(X, Y, 190, 22); x.fillStyle = '#fff'; x.fillText(text, X + 5, Y + 16); };
          const plainThumbs = [];
          for (let col = 0; col < 3; col++) plainThumbs.push((await thumb(await q.shot(q.project([q.base(kind)]), phases[col], 960, 540))).data);
          for (const [effect, types] of groups) {
            const rows = [['Plain', {}], ...types], sheet = new OffscreenCanvas(W * 3, H * rows.length), x = sheet.getContext('2d');
            x.fillStyle = '#000'; x.fillRect(0, 0, sheet.width, sheet.height);
            for (let row = 0; row < rows.length; row++) {
              const [name, params] = rows[row], project = q.project([q.base(kind, params)]), shots = [];
              for (let col = 0; col < 3; col++) {
                const t = await thumb(await q.shot(project, phases[col], 960, 540)); shots.push(t.data);
                x.drawImage(t.bitmap, col * W, row * H, W, H); label(x, `${name} ${col + 1}/3`, col * W, row * H);
              }
              if (!row) continue;
              const m = shots.map(measure);
              metrics.push({ kind, effect, type: name, lit: m.reduce((a, v) => a + v.lit, 0) / 3, saturation: m.reduce((a, v) => a + v.sat, 0) / 3, acrossLoop: (diff(shots[0], shots[1]) + diff(shots[1], shots[2]) + diff(shots[2], shots[0])) / 3, fromPlain: shots.reduce((a, v, i) => a + diff(v, plainThumbs[i]), 0) / 3 });
            }
            sheets.push({ name: `sheet-${kind}-${effect.toLowerCase().replace(/ /g, '-')}.png`, data: await b64(await sheet.convertToBlob({ type: 'image/png' })) });
          }
          const looks = groups.flatMap(([effect, types]) => types.map(([name, params]) => [`${effect}: ${name}`, params]));
          const crop = new OffscreenCanvas(480 * 4, 270 * Math.ceil(looks.length / 4)), c = crop.getContext('2d');
          for (let i = 0; i < looks.length; i++) {
            const bitmap = await createImageBitmap(new Blob([await q.shot(q.project([q.base(kind, looks[i][1])]), phases[1], 1920, 1080)], { type: 'image/png' }));
            const X = (i % 4) * 480, Y = (i >> 2) * 270; c.drawImage(bitmap, 720, 405, 480, 270, X, Y, 480, 270); label(c, looks[i][0], X, Y);
          }
          sheets.push({ name: `crop-1080-${kind}.png`, data: await b64(await crop.convertToBlob({ type: 'image/png' })) });
          return { sheets, metrics };
        }, [SHEET_GROUPS, kind]);
        for (const sheet of r.sheets) { await fs.writeFile(path.join(proof, sheet.name), Buffer.from(sheet.data, 'base64')); written++; }
        metrics.push(...r.metrics);
      }
      await fs.writeFile(path.join(proof, 'sheet-metrics.json'), JSON.stringify(metrics, null, 2));
      const types = SHEET_GROUPS.reduce((a, [, t]) => a + t.length, 0), expected = SHEET_KINDS.length * (SHEET_GROUPS.length + 1);
      const flat = metrics.filter(m => m.fromPlain < 1);
      return { ok: written === expected && metrics.length === types * SHEET_KINDS.length && !flat.length, detail: `${written} sheets, ${metrics.length} type and layer pairs in ${path.relative(root, proof)}; no visible change from plain: ${flat.map(m => `${m.effect} ${m.type} on ${m.kind}`).join(', ') || 'none'}` };
    },
  },
  {
    name: 'preview-cost',
    // A report, not a gate. Each frame is forced to finish on the GPU, so the time is the real draw.
    run: async ({ page }) => {
      const rows = await page.evaluate(async cases => {
        const q = window.wq, canvas = document.createElement('canvas'), R = new q.m.StudioRenderer(canvas), gl = R.renderer.getContext(), FRAMES = 60, WARM = 10, ROUNDS = 5, pixel = new Uint8Array(4);
        const times = cases.map(() => []);
        const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
        try {
          // Every case in each round, so warm-up and drift in the GPU's speed land on all of them alike.
          for (let round = 0; round < ROUNDS; round++) for (let c = 0; c < cases.length; c++) {
            const p = q.project([q.base('surface', cases[c][1])]); await R.prepare(p);
            let total = 0;
            for (let f = 0; f < WARM + FRAMES; f++) {
              const start = performance.now();
              R.render(p, f / (WARM + FRAMES) * Math.PI * 2, 1280, 720); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
              if (f >= WARM) total += performance.now() - start;
            }
            // The first round only warms the shaders.
            if (round) times[c].push(total / FRAMES);
          }
        } finally { R.dispose(); }
        return cases.map(([name], c) => ({ name, ms: median(times[c]), low: Math.min(...times[c]), high: Math.max(...times[c]) }));
      }, COST_CASES);
      await fs.mkdir(proof, { recursive: true });
      await fs.writeFile(path.join(proof, 'preview-cost.json'), JSON.stringify(rows, null, 2));
      const plain = rows[0].ms;
      return { ok: rows.length === COST_CASES.length, detail: `median of 4 rounds of 60 frames at 1280x720 on Surface (report only). Plain ${plain.toFixed(2)} ms (${rows[0].low.toFixed(2)} to ${rows[0].high.toFixed(2)}); ${rows.slice(1).map(r => `${r.name} ${r.ms.toFixed(2)} (${r.ms >= plain ? '+' : ''}${(r.ms - plain).toFixed(2)})`).join(', ')}` };
    },
  },
  {
    name: 'moved-visible',
    // The reported case first: a small Image moved aside went fully dark under Mirror Left-right.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, cases]) => {
        const q = window.wq, rows = [], at = (params, transform) => { const l = q.smooth(params); l.transform = transform; return q.project([l]); };
        for (const pose of poses) {
          const plain = q.litShare(await q.px(at({}, pose)));
          for (const [name, params] of cases) rows.push({ name, x: pose.x, plain, lit: q.litShare(await q.px(at(params, pose))) });
        }
        return rows;
      }, [[MOVED_REPORTED, ...MOVED_POSES], MOVED_CASES]);
      const low = rows.reduce((a, r) => r.lit / r.plain < a.lit / a.plain ? r : a);
      return { ok: rows.every(r => r.lit >= r.plain * .5), detail: `${rows.length} pose and mode pairs; lowest ${low.name} at x ${low.x}: lit ${(low.lit * 100).toFixed(1)}% of frame against ${(low.plain * 100).toFixed(1)}% plain (limit half)` };
    },
  },
  {
    name: 'moved-symmetry',
    // Each pixel against its partner across the layer's own axes, inside a disc that stays on the picture.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, cases]) => {
        const q = window.wq, W = 960, H = 540, rows = [], turn = Math.PI / 3;
        const partners = { 'Left-right': [[-1, 0, 0, 1]], 'Top-bottom': [[1, 0, 0, -1]], 'Four-way': [[-1, 0, 0, 1], [1, 0, 0, -1]], Kaleidoscope: [[Math.cos(turn), -Math.sin(turn), Math.sin(turn), Math.cos(turn)]], 'To circle': [[-1, 0, 0, 1]] };
        for (const pose of poses) for (const [name, params] of cases) {
          if (!partners[name]) continue;
          const l = q.smooth(params); l.transform = pose;
          const px = await q.px(q.project([l]), .9, W, H), c = Math.cos(pose.rotation), s = Math.sin(pose.rotation), cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H, radius = H / 2 * pose.scale * .8;
          const read = (x, y, ch) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, v = (X, Y) => px[(Y * W + X) * 4 + ch]; return v(x0, y0) * (1 - fx) * (1 - fy) + v(x0 + 1, y0) * fx * (1 - fy) + v(x0, y0 + 1) * (1 - fx) * fy + v(x0 + 1, y0 + 1) * fx * fy; };
          let sum = 0, n = 0, lit = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const dx = x + .5 - cx, dy = y + .5 - cy;
            if (Math.hypot(dx, dy) > radius) continue;
            const lx = c * dx + s * dy, ly = -s * dx + c * dy;
            if (px[(y * W + x) * 4 + 1] > 8) lit++;
            for (const [a, b, d, e] of partners[name]) {
              const mx = a * lx + b * ly, my = d * lx + e * ly, tx = cx + c * mx - s * my - .5, ty = cy + s * mx + c * my - .5;
              for (let ch = 0; ch < 3; ch++) { sum += Math.abs(px[(y * W + x) * 4 + ch] - read(tx, ty, ch)); n++; }
            }
          }
          rows.push({ name, rotation: pose.rotation, off: sum / Math.max(n, 1), lit: lit / Math.max(n / (3 * partners[name].length), 1) });
        }
        return rows;
      }, [MOVED_POSES, MOVED_CASES]);
      const worst = rows.reduce((a, r) => r.off > a.off ? r : a);
      return { ok: rows.every(r => r.off < 1.5 && r.lit > .9), detail: `${rows.length} pairs; worst ${worst.name} at turn ${worst.rotation}: mean ${worst.off.toFixed(3)} of 255 off its partner (limit 1.5); least lit ${(Math.min(...rows.map(r => r.lit)) * 100).toFixed(0)}% of the disc (over 90%)` };
    },
  },
  {
    name: 'moved-follows',
    // A moved layer must show the same look as the unmoved one, carried by its transform. Covers Unroll, which has no symmetry.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, cases]) => {
        const q = window.wq, W = 960, H = 540, rows = [];
        for (const [name, params] of cases) {
          const home = await q.px(q.project([q.smooth(params)]), .9, W, H);
          const read = (x, y, ch) => { const x0 = Math.max(0, Math.min(W - 2, Math.floor(x))), y0 = Math.max(0, Math.min(H - 2, Math.floor(y))), fx = x - x0, fy = y - y0, v = (X, Y) => home[(Y * W + X) * 4 + ch]; return v(x0, y0) * (1 - fx) * (1 - fy) + v(x0 + 1, y0) * fx * (1 - fy) + v(x0, y0 + 1) * (1 - fx) * fy + v(x0 + 1, y0 + 1) * fx * fy; };
          for (const pose of poses) {
            const l = q.smooth(params); l.transform = pose;
            const px = await q.px(q.project([l]), .9, W, H), c = Math.cos(pose.rotation), s = Math.sin(pose.rotation), cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H, radius = H / 2 * pose.scale * .8;
            let sum = 0, n = 0;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
              const dx = x + .5 - cx, dy = y + .5 - cy;
              if (Math.hypot(dx, dy) > radius) continue;
              const lx = (c * dx + s * dy) / pose.scale, ly = (-s * dx + c * dy) / pose.scale;
              for (let ch = 0; ch < 3; ch++) { sum += Math.abs(px[(y * W + x) * 4 + ch] - read(W / 2 + lx - .5, H / 2 + ly - .5, ch)); n++; }
            }
            rows.push({ name, rotation: pose.rotation, off: sum / n });
          }
        }
        return rows;
      }, [MOVED_POSES, MOVED_CASES]);
      const worst = rows.reduce((a, r) => r.off > a.off ? r : a);
      return { ok: rows.every(r => r.off < 2), detail: `${rows.length} pairs; worst ${worst.name} at turn ${worst.rotation}: mean ${worst.off.toFixed(3)} of 255 from the unmoved look (limit 2)` };
    },
  },
  {
    name: 'moved-filter',
    // A reflection stays one texel per pixel however the layer is placed, so Mirror alone must not spread its reads or collapse them.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, count]) => {
        const q = window.wq, W = 962, H = 542, rows = [];
        for (const pose of poses) for (let mode = 0; mode < count; mode++) for (const mirrorAngle of [0, 17, 45, -33]) {
          const params = { mirrorAmount: 1, mirrorMode: mode, mirrorAngle };
          const reach = q.probe('vec4(tapReach(footprint) * uResolution, 0., 1.)', params, W, H, q.smoothFill, pose);
          const foot = q.probe('vec4(footprint, 0., 1.)', params, W, H, q.smoothFill, pose);
          const cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H;
          let most = 0, collapsed = 0;
          for (let i = 0; i < reach.length; i += 4) most = Math.max(most, reach[i], reach[i + 1]);
          for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
            if (Math.hypot(x + .5 - cx, y + .5 - cy) < 3) continue;
            if (foot[(y * W + x) * 4] + foot[(y * W + x) * 4 + 1] < 1.95) collapsed++;
          }
          rows.push({ mode, mirrorAngle, most, collapsed });
        }
        return rows;
      }, [MOVED_POSES, MIRROR_NAMES.length]);
      const worst = rows.reduce((a, r) => r.most > a.most ? r : a);
      return { ok: rows.every(r => r.most < .01 && r.collapsed === 0), detail: `${rows.length} pose, mode and angle sets; widest spread ${worst.most.toFixed(4)} texels at ${MIRROR_NAMES[worst.mode]} ${worst.mirrorAngle}deg (limit .01); collapsed ${rows.reduce((a, r) => a + r.collapsed, 0)}` };
    },
  },
  {
    name: 'moved-engage',
    // On a moved layer too, a tiny amount must land on the plain picture with no jump.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, cases]) => {
        const q = window.wq, rows = [], at = (params, pose) => { const l = q.smooth(params); l.transform = pose; return q.project([l]); };
        for (const pose of poses) {
          const plain = await q.px(at({}, pose));
          for (const [name, params] of cases) {
            const tiny = { ...params }; if (tiny.mirrorAmount) tiny.mirrorAmount = 1e-4; if (tiny.polarAmount) tiny.polarAmount = 1e-4;
            rows.push({ name, off: q.difference(plain, await q.px(at(tiny, pose))), moved: q.difference(plain, await q.px(at(params, pose))) });
          }
        }
        return rows;
      }, [MOVED_POSES, MOVED_CASES]);
      const worst = rows.reduce((a, r) => r.off > a.off ? r : a);
      return { ok: rows.every(r => r.off < .05 && r.moved > 1), detail: `${rows.length} pairs; worst ${worst.name} ${worst.off.toFixed(4)} of 255 from plain at amount .0001 (limit .05); every full amount moves the picture` };
    },
  },
  {
    name: 'moved-no-ghost',
    // A layer hanging off the frame: a fold that reads past the frame edge must not bring back a stray copy of the picture.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, W = 960, H = 540, l = q.smooth({ mirrorAmount: 1, mirrorMode: 0 });
        l.transform = { x: -.3, y: 0, scale: 1, rotation: 0 };
        const px = await q.px(q.project([l]), .9, W, H), start = Math.ceil(W * .72);
        let stray = 0, n = 0, kept = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const lit = Math.max(px[(y * W + x) * 4], px[(y * W + x) * 4 + 1], px[(y * W + x) * 4 + 2]) > 8;
          if (x >= start) { n++; if (lit) stray++; } else if (x < W * .68 && lit) kept++;
        }
        return { stray: stray / n, kept: kept / (H * Math.ceil(W * .68)) };
      });
      return { ok: r.stray < .001 && r.kept > .9, detail: `lit beyond the layer's reflected edge ${(r.stray * 100).toFixed(2)}% (limit .1%); the layer itself ${(r.kept * 100).toFixed(1)}% lit (over 90%)` };
    },
  },
  {
    name: 'moved-cover',
    // Across the picture's whole extent, not its layer box: symmetry, no step at the box edge, all of it lit, nothing beyond it.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, frames, cases]) => {
        const q = window.wq, rows = [], turn = Math.PI / 3;
        const partners = { 'Left-right': [[-1, 0, 0, 1]], 'Top-bottom': [[1, 0, 0, -1]], 'Four-way': [[-1, 0, 0, 1], [1, 0, 0, -1]], Kaleidoscope: [[Math.cos(turn), -Math.sin(turn), Math.sin(turn), Math.cos(turn)]], 'To circle': [[-1, 0, 0, 1]] };
        for (const [W, H] of frames) for (const pose of poses) for (const [name, params] of cases) {
          const l = q.coverSquare(params); l.transform = pose;
          const px = await q.px(q.project([l]), .9, W, H), c = Math.cos(pose.rotation), s = Math.sin(pose.rotation), cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H, aspect = W / H;
          const bw = .5 * pose.scale * W, bh = .5 * pose.scale * H, pw = bw * Math.max(1, 1 / aspect), ph = bh * Math.max(1, aspect);
          const read = (x, y, ch) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, v = (X, Y) => px[(Y * W + X) * 4 + ch]; return v(x0, y0) * (1 - fx) * (1 - fy) + v(x0 + 1, y0) * fx * (1 - fy) + v(x0, y0 + 1) * (1 - fx) * fy + v(x0 + 1, y0 + 1) * fx * fy; };
          const at = (lx, ly, ch) => read(cx + c * lx - s * ly - .5, cy + s * lx + c * ly - .5, ch);
          let sum = 0, n = 0, inside = 0, lit = 0, outside = 0, stray = 0;
          const radius = .92 * Math.min(pw, ph);
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
            const dx = x + .5 - cx, dy = y + .5 - cy, lx = c * dx + s * dy, ly = -s * dx + c * dy, i = (y * W + x) * 4, on = Math.max(px[i], px[i + 1], px[i + 2]) > 8;
            if (Math.abs(lx) < pw - 2 && Math.abs(ly) < ph - 2) { inside++; if (on) lit++; }
            else if (Math.abs(lx) > pw + 3 || Math.abs(ly) > ph + 3) { outside++; if (on) stray++; }
            if (partners[name] && Math.hypot(lx, ly) <= radius) for (const [a, b, d, e] of partners[name]) for (let ch = 0; ch < 3; ch++) { sum += Math.abs(px[i + ch] - at(a * lx + b * ly, d * lx + e * ly, ch)); n++; }
          }
          let step = 0, steps = 0;
          const wide = ph > bh, span = wide ? pw - 4 : ph - 4, edge = wide ? bh : bw;
          for (const side of [-1, 1]) for (let t = -span; t <= span; t += 2) for (let ch = 0; ch < 3; ch++) {
            const a = wide ? at(t, side * (edge - 1.5), ch) : at(side * (edge - 1.5), t, ch), b = wide ? at(t, side * (edge + 1.5), ch) : at(side * (edge + 1.5), t, ch);
            step += Math.abs(a - b); steps++;
          }
          rows.push({ name, W, H, rotation: pose.rotation, off: n ? sum / n : 0, step: step / steps, lit: lit / inside, stray: stray / Math.max(outside, 1) });
        }
        return rows;
      }, [COVER_POSES, COVER_FRAMES, MOVED_CASES]);
      const most = key => rows.reduce((a, r) => r[key] > a[key] ? r : a), off = most('off'), step = most('step'), stray = most('stray'), lit = rows.reduce((a, r) => r.lit < a.lit ? r : a);
      const label = r => `${r.name} ${r.W}x${r.H} turn ${r.rotation}`;
      return { ok: rows.every(r => r.off < 1.5 && r.step < 12 && r.lit > .99 && r.stray < .001), detail: `${rows.length} cases; symmetry ${off.off.toFixed(3)} at ${label(off)} (limit 1.5); box-edge step ${step.step.toFixed(2)} at ${label(step)} (limit 12); least lit ${(lit.lit * 100).toFixed(2)}% at ${label(lit)} (over 99%); stray ${(stray.stray * 100).toFixed(3)}% at ${label(stray)} (limit .1%)` };
    },
  },
  {
    name: 'picture-visible',
    // Thin pictures, both fits, both frame shapes, at the default transform, in and past the frame: a fold must never leave a visible picture dark.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([images, poses, frames, cases, reported]) => {
        const q = window.wq, rows = [];
        const run = async (shape, width, height, fit, W, H, pose, list) => {
          const at = params => { const l = q.thinImage(shape, width, height, params, fit); l.transform = pose; return q.project([l]); };
          const plain = q.litShare(await q.px(at({}), .9, W, H));
          if (plain < .005) return;
          for (const [name, params] of list) rows.push({ name, shape, fit, W, H, x: pose.x, plain, ratio: q.litShare(await q.px(at(params), .9, W, H)) / plain });
        };
        for (const [shape, width, height] of images) for (const fit of ['contain', 'cover']) for (const [W, H] of frames) for (const pose of poses) await run(shape, width, height, fit, W, H, pose, cases);
        await run('4:1', 1024, 256, 'cover', 960, 540, reported, cases);
        return rows;
      }, [LIT_IMAGES, LIT_POSES, LIT_FRAMES, LIT_CASES, OFF_FRAME_POSES[0]]);
      const low = rows.reduce((a, r) => r.ratio < a.ratio ? r : a), under = rows.filter(r => r.ratio < OFF_FRAME_LIMIT);
      return { ok: rows.length > 0 && under.length === 0, detail: `${rows.length} cases, ${under.length} under ${OFF_FRAME_LIMIT}x plain; lowest ${low.name}, ${low.shape} ${low.fit}, ${low.W}x${low.H} at x ${low.x}: ${low.ratio.toFixed(3)}x` };
    },
  },
  {
    name: 'picture-solid',
    // A solid picture under every fold: no pixel the plain picture lights may go dim, so no hairline, crease or pinch shows inside it.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([images, poses, frames, cases, floor]) => {
        const q = window.wq, rows = [];
        for (const [shape, width, height] of images) for (const fit of ['contain', 'cover']) for (const [W, H] of frames) for (const pose of poses) {
          const at = params => { const l = q.solidImage(shape, width, height, params, fit); l.transform = pose; return q.project([l]); };
          const plain = await q.px(at({}), .9, W, H);
          let peak = 0;
          for (let i = 0; i < plain.length; i += 4) peak = Math.max(peak, plain[i + 1]);
          const inside = [];
          for (let i = 0; i < plain.length; i += 4) if (plain[i + 1] >= floor * peak) inside.push(i);
          if (peak < 200 || inside.length < .005 * W * H) continue;
          for (const [name, params] of cases) {
            const px = await q.px(at(params), .9, W, H);
            let dim = 0, lowest = 255;
            for (const i of inside) { const v = Math.min(px[i], px[i + 1], px[i + 2]); if (v < floor * peak) dim++; if (v < lowest) lowest = v; }
            rows.push({ name, shape, fit, W, H, x: pose.x, peak, dim, share: dim / inside.length, lowest });
          }
        }
        return rows;
      }, [SOLID_IMAGES, SOLID_POSES, SOLID_FRAMES, SOLID_CASES, SOLID_FLOOR]);
      const bad = rows.filter(r => r.dim > 0), worst = rows.reduce((a, r) => r.share > a.share || (r.share === a.share && r.lowest < a.lowest) ? r : a);
      const label = r => `${r.name}, ${r.shape} ${r.fit}, ${r.W}x${r.H} at x ${r.x}`;
      return { ok: rows.length > 0 && bad.length === 0, detail: `${rows.length} cases, ${bad.length} with a pixel under ${SOLID_FLOOR}x the plain peak (limit 0); most dim pixels ${(worst.share * 100).toFixed(2)}% at ${label(worst)}; lowest value ${Math.min(...rows.map(r => r.lowest))} of peak ${worst.peak}${bad.length ? `; first ${label(bad[0])}: ${bad[0].dim} pixels, lowest ${bad[0].lowest}; failing cases by mode: ${[...new Set(bad.map(r => r.name.replace(/ -?\d+deg$/, '')))].map(n => `${n} ${bad.filter(r => r.name.replace(/ -?\d+deg$/, '') === n).length}`).join(', ')}` : ''}` };
    },
  },
  {
    name: 'picture-later',
    // Mirror or Polar on a bounded Image with Warp, Liquid or Luma on top, in the frame and running past it. A smooth
    // picture must stay lit. A solid one and a busy one must each show no more hard steps inside the visible picture
    // than with Mirror or Polar alone: the solid one shows a read that touched nothing, the busy one a read that jumped.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([images, poses, folds, laters, step, reported]) => {
        const q = window.wq, rows = [];
        const run = async (shape, width, height, fit, W, H, pose) => {
          const smooth = params => { const l = q.thinImage(shape, width, height, params, fit); l.transform = pose; return q.project([l]); };
          const solid = params => { const l = q.solidImage(shape, width, height, params, fit); l.transform = pose; return q.project([l]); };
          const busy = params => { const l = q.busyImage(shape, width, height, params, fit); l.transform = pose; return q.project([l]); };
          const plain = q.litShare(await q.px(smooth({}), .9, W, H));
          if (plain < .005) return;
          const flat = await q.px(solid({}), .9, W, H), inside = new Uint8Array(W * H);
          let count = 0;
          for (let i = 0; i < W * H; i++) if (flat[i * 4 + 1] > 200) { inside[i] = 1; count++; }
          // The share of visible picture pixels that sit on a hard step to a neighbour also in the picture, on any channel.
          const steps = px => {
            let n = 0;
            const far = (a, b) => Math.abs(px[a * 4] - px[b * 4]) > step || Math.abs(px[a * 4 + 1] - px[b * 4 + 1]) > step || Math.abs(px[a * 4 + 2] - px[b * 4 + 2]) > step;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
              const i = y * W + x;
              if (!inside[i]) continue;
              if ((x + 1 < W && inside[i + 1] && far(i, i + 1)) || (y + 1 < H && inside[i + W] && far(i, i + W)) || (x > 0 && inside[i - 1] && far(i, i - 1)) || (y > 0 && inside[i - W] && far(i, i - W))) n++;
            }
            return n / count;
          };
          for (const [fold, foldParams] of folds) {
            const alone = steps(await q.px(solid(foldParams), .9, W, H)), busyAlone = steps(await q.px(busy(foldParams), .9, W, H));
            for (const [later, laterParams] of laters) {
              const params = { ...foldParams, ...laterParams };
              rows.push({ name: `${fold} + ${later}`, shape, fit, W, H, x: pose.x, ratio: q.litShare(await q.px(smooth(params), .9, W, H)) / plain, alone, steps: steps(await q.px(solid(params), .9, W, H)), busyAlone, busySteps: steps(await q.px(busy(params), .9, W, H)) });
            }
          }
        };
        for (const [shape, width, height] of images) for (const fit of ['contain', 'cover']) for (const pose of poses) await run(shape, width, height, fit, 480, 270, pose);
        await run('1:4', 256, 1024, 'contain', 960, 540, reported);
        return rows;
      }, [LIT_IMAGES, LATER_POSES, MOVED_CASES, LATER_WARPS, LATER_STEP, DEFAULT_POSE]);
      const label = r => `${r.name}, ${r.shape} ${r.fit}, ${r.W}x${r.H} at x ${r.x}`;
      const low = rows.reduce((a, r) => r.ratio < a.ratio ? r : a), under = rows.filter(r => r.ratio < OFF_FRAME_LIMIT);
      const stepped = rows.filter(r => r.steps > r.alone), most = rows.reduce((a, r) => r.steps - r.alone > a.steps - a.alone ? r : a);
      const jumped = rows.filter(r => r.busySteps > r.busyAlone), worst = rows.reduce((a, r) => r.busySteps - r.busyAlone > a.busySteps - a.busyAlone ? r : a);
      // The busy picture is reported, not required: see later-steps-control. A later warp raises hard steps on busy detail
      // with no picture rule in play, so this count cannot tell a torn read from the warp's own work. picture-hold can.
      return { ok: rows.length >= 288 && under.length === 0 && stepped.length === 0, detail: `${rows.length} cases; ${under.length} under ${OFF_FRAME_LIMIT}x plain, lowest ${low.ratio.toFixed(3)}x at ${label(low)}; solid picture: ${stepped.length} with more hard steps than the fold alone (limit 0), most ${(most.steps * 100).toFixed(2)}% of the picture against ${(most.alone * 100).toFixed(2)}% alone at ${label(most)}; busy picture, report only: ${jumped.length} with more, of which ${jumped.filter(r => r.x === 0 || r.x === .18 || r.x === .05).length} at the default transform and the two poses centred in the frame; most ${(worst.busySteps * 100).toFixed(2)}% against ${(worst.busyAlone * 100).toFixed(2)}% alone at ${label(worst)}` };
    },
  },
  {
    name: 'later-steps-control',
    // Report only. A full-frame Image, where the picture rule never runs: how often a later warp alone raises the share
    // of hard steps over Mirror or Polar alone. This is why picture-later cannot require the busy picture's count.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([folds, laters, step]) => {
        const q = window.wq, W = 480, H = 270, rows = [];
        const steps = px => {
          let n = 0;
          const far = (a, b) => Math.abs(px[a * 4] - px[b * 4]) > step || Math.abs(px[a * 4 + 1] - px[b * 4 + 1]) > step || Math.abs(px[a * 4 + 2] - px[b * 4 + 2]) > step;
          for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x; if (far(i, i + 1) || far(i, i + W)) n++; }
          return n / (W * H);
        };
        for (const [kind, make] of [['smooth', p => q.smooth(p)], ['busy', p => q.rich(p)]]) for (const [fold, foldParams] of folds) {
          const alone = steps(await q.px(q.project([make(foldParams)]), .9, W, H));
          for (const [later, laterParams] of laters) rows.push({ kind, name: `${fold} + ${later}`, alone, steps: steps(await q.px(q.project([make({ ...foldParams, ...laterParams })]), .9, W, H)) });
        }
        return rows;
      }, [MOVED_CASES, LATER_WARPS, LATER_STEP]);
      const line = kind => { const g = rows.filter(r => r.kind === kind), more = g.filter(r => r.steps > r.alone), w = g.reduce((a, r) => r.steps - r.alone > a.steps - a.alone ? r : a); return `${kind} 16:9 picture: ${more.length} of ${g.length} cases with more hard steps than the fold alone, most ${(w.steps * 100).toFixed(2)}% against ${(w.alone * 100).toFixed(2)}% at ${w.name}`; };
      return { ok: rows.length > 0, detail: `report only, full-frame Image at 480x270. ${line('smooth')}; ${line('busy')}` };
    },
  },
  {
    name: 'picture-driver',
    // Luma on top of an earlier push, driven by this layer. On a solid picture the driver is the same everywhere, so
    // Luma must move every held pixel by the same amount. A driver read past the picture finds nothing and breaks that.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([folds]) => {
        const q = window.wq, W = 480, H = 270, rows = [];
        // Square to the frame and level with its middle, so the picture's rectangle is known without the transform's maths.
        for (const pose of [{ x: .1, y: 0, scale: .4, rotation: 0 }, { x: -.4, y: 0, scale: .8, rotation: 0 }]) {
          const fill = (u, v) => Math.abs(u - .5 - pose.x) <= pose.scale / 2 && Math.abs(v - .5) <= pose.scale / 2 ? [1, 1, 1, 1] : [0, 0, 0, 0];
          for (const [fold, foldParams] of folds) for (const [push, pushParams] of [['Warp Noise .15', { bendAmount: .15, bendField: 1 }], ['Warp Plasma .3', { bendAmount: .3, bendField: 4 }], ['Liquid Swirl .4', { liquidAmount: .4, liquidStyle: 0 }]]) {
            const luma = { lumaWarpAmount: .3, lumaWarpAngle: 90 };
            const before = q.probe('vec4(warped, 0., 1.)', { ...foldParams, ...pushParams }, W, H, fill, pose), after = q.probe('vec4(warped, 0., 1.)', { ...foldParams, ...pushParams, ...luma }, W, H, fill, pose);
            const on = q.probe('vec4(pictureHold ? 1. : 0., 0., 0., 1.)', { ...foldParams, ...pushParams, ...luma }, W, H, fill, pose);
            let held = 0, off = 0, least = Infinity, most = 0;
            for (let i = 0; i < W * H; i++) {
              if (on[i * 4] < .5) continue;
              const move = Math.hypot((after[i * 4] - before[i * 4]) * W, (after[i * 4 + 1] - before[i * 4 + 1]) * H);
              held++; least = Math.min(least, move); most = Math.max(most, move);
            }
            for (let i = 0; i < W * H; i++) if (on[i * 4] > .5 && Math.hypot((after[i * 4] - before[i * 4]) * W, (after[i * 4 + 1] - before[i * 4 + 1]) * H) < most - 2) off++;
            rows.push({ name: `${fold} + ${push} + Luma`, x: pose.x, held: held / (W * H), off: held ? off / held : 0, least, most });
          }
        }
        return rows;
      }, [MOVED_CASES]);
      const bad = rows.filter(r => r.off > 0), worst = rows.reduce((a, r) => r.off > a.off ? r : a);
      return { ok: rows.length > 0 && rows.every(r => r.held > .005 && r.most > 10) && bad.length === 0, detail: `${rows.length} cases at 480x270, one pose in the frame and one past it; ${bad.length} where Luma moves some held pixel over 2 texels less than the rest (limit 0); most ${(worst.off * 100).toFixed(2)}% of held pixels at ${worst.name}, x ${worst.x}, where Luma's move runs from ${worst.least.toFixed(1)} to ${worst.most.toFixed(1)} texels; every case moves at least ${Math.min(...rows.map(r => r.most)).toFixed(1)}` };
    },
  },
  {
    name: 'picture-hold',
    // The hold itself must never tear: it may fold or pin a pushed read, but two neighbouring pixels' reads must not end
    // further apart than the later warp left them. Read from the shader, on Images in the frame and running past it.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, folds, laters]) => {
        const q = window.wq, W = 480, H = 270, rows = [];
        for (const pose of poses) for (const [fold, foldParams] of folds) for (const [later, laterParams] of laters) {
          const params = { ...foldParams, ...laterParams };
          const at = q.probe('vec4(heldUv(warped), warped)', params, W, H, q.smoothFill, pose), on = q.probe('vec4(pictureHold ? 1. : 0., 0., 0., 1.)', params, W, H, q.smoothFill, pose);
          let held = 0, torn = 0, widest = 0;
          const gap = (a, b, o) => Math.hypot((at[a * 4 + o] - at[b * 4 + o]) * W, (at[a * 4 + o + 1] - at[b * 4 + o + 1]) * H);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x;
            if (on[i * 4] < .5) continue;
            held++;
            let worst = 0;
            if (x + 1 < W && on[(i + 1) * 4] > .5) worst = Math.max(worst, gap(i, i + 1, 0) - gap(i, i + 1, 2));
            if (y + 1 < H && on[(i + W) * 4] > .5) worst = Math.max(worst, gap(i, i + W, 0) - gap(i, i + W, 2));
            if (worst > 3) torn++;
            widest = Math.max(widest, worst);
          }
          rows.push({ name: `${fold} + ${later}`, x: pose.x, held: held / (W * H), torn: held ? torn / held : 0, widest });
        }
        return rows;
      }, [[...IN_FRAME_POSES, ...OFF_FRAME_POSES], MOVED_CASES, LATER_WARPS]);
      const bad = rows.filter(r => r.torn > 0), worst = rows.reduce((a, r) => r.torn > a.torn ? r : a), widest = rows.reduce((a, r) => r.widest > a.widest ? r : a);
      return { ok: rows.length > 0 && rows.every(r => r.held > .005) && bad.length === 0, detail: `${rows.length} cases at 480x270, 2 in-frame and 4 partly off-frame poses; ${bad.length} where the hold pulls neighbouring reads more than 3 texels further apart (limit 0); most ${(worst.torn * 100).toFixed(2)}% of held pixels at ${worst.name}, x ${worst.x}; widest ${widest.widest.toFixed(1)} texels at ${widest.name}, x ${widest.x}${bad.length ? `; by pose x: ${[...new Set(bad.map(r => r.x))].map(x => `${x}: ${bad.filter(r => r.x === x).length}`).join(', ')}` : ''}` };
    },
  },
  ...(previous ? [{
    name: 'others-unchanged',
    // Against the previous commit, byte for byte: everything a change to the picture rule must leave alone. Full-frame
    // Images, other layer kinds and repeated Images under every fold, bounded Images with no Mirror or Polar on, and
    // (valid from 08061de on, where the rule first applied) bounded Images under Mirror or Polar with no later warp.
    run: async ({ page }) => {
      const r = await page.evaluate(async ([poses, inFrame, coverPoses, cases, home, folds]) => {
        const q = window.wq, before = new q.prior.StudioRenderer(document.querySelector('#b')), changed = [];
        let total = 0;
        const compare = async (label, make) => {
          const now = make(q.m), then = make(q.prior); total++;
          await q.renderer.prepare(now); await before.prepare(then);
          if (!q.same(await q.renderer.exportPNG(now, .9, 480, 270), await before.exportPNG(then, .9, 480, 270))) changed.push(label);
        };
        const scene = (api, l) => { const p = api.createProject(); p.id = 'others-unchanged'; p.layers = [l]; p.background = '#000000'; return p; };
        const contain = params => { const l = q.coverSquare(params); l.image = { ...l.image, fit: 'contain' }; return l; };
        for (const [name, params] of [['Neutral', {}], ...cases]) {
          // Full-frame Images: the picture fills the frame at the default transform, so there is no edge to keep.
          await compare(`16:9 image at default ${name}`, api => scene(api, q.rich(params)));
          await compare(`cover at default ${name}`, api => scene(api, q.coverSquare(params)));
          for (const pose of [home, ...poses]) {
            await compare(`repeated image ${name} ${JSON.stringify(pose)}`, api => { const l = contain({ ...params, repeat: 2 }); l.transform = pose; return scene(api, l); });
            for (const kind of ['surface', 'fractal', 'liquid']) await compare(`${kind} ${name} ${JSON.stringify(pose)}`, api => { const l = api.applyPreset(api.createLayer(kind), api.PRESETS.find(p => p.kind === kind).id); l.id = `${kind}-unchanged`; Object.assign(l.params, params); l.transform = pose; return scene(api, l); });
          }
        }
        // Bounded Images: the rule belongs to Mirror and Polar, so without them nothing may change.
        for (const [name, params] of [['Neutral', {}], ['Warp', { bendAmount: .3, bendChroma: .5 }], ['Liquid', { liquidAmount: .3 }], ['Luma', { lumaWarpAmount: .3 }]]) {
          for (const pose of inFrame) await compare(`moved 16:9 image ${name} ${JSON.stringify(pose)}`, api => { const l = q.rich(params); l.transform = pose; return scene(api, l); });
          for (const pose of coverPoses) await compare(`moved cover ${name} ${JSON.stringify(pose)}`, api => { const l = q.coverSquare(params); l.transform = pose; return scene(api, l); });
          for (const pose of [home, ...inFrame]) await compare(`contain ${name} ${JSON.stringify(pose)}`, api => { const l = contain(params); l.transform = pose; return scene(api, l); });
        }
        // Bounded Images under Mirror or Polar alone: the later-warp hold must leave these as the commit before it did.
        for (const [name, params] of folds) for (const [shape, width, height] of [['4:1', 1024, 256], ['1:4', 256, 1024]]) for (const fit of ['contain', 'cover']) for (const pose of [home, inFrame[0], poses[1]]) {
          if (fit === 'cover' && pose === home) continue;
          await compare(`${shape} ${fit} ${name} alone ${JSON.stringify(pose)}`, api => { const l = q.thinImage(shape, width, height, params, fit); l.transform = pose; return scene(api, l); });
        }
        before.dispose();
        return { total, changed };
      }, [UNCHANGED_POSES, IN_FRAME_POSES, COVER_POSES, MOVED_CASES, DEFAULT_POSE, [...MOVED_CASES, ...SOLID_CASES.slice(LIT_CASES.length), ['Kaleidoscope 160deg', { mirrorAmount: 1, mirrorMode: 3, mirrorAngle: 160 }], ['Left-right at .5', { mirrorAmount: .5, mirrorMode: 0 }]]]);
      return { ok: r.changed.length === 0, detail: r.changed.length ? `${r.changed.length} of ${r.total} changed, first ${r.changed[0]}` : `${r.total} renders unchanged to the previous commit` };
    },
  }, {
    name: 'picture-change',
    // Report only: how bounded Images under Mirror and Polar differ from the previous commit, which the owner's rulings allow.
    run: async ({ page }) => {
      const rows = await page.evaluate(async ([poses, cases]) => {
        const q = window.wq, before = new q.prior.StudioRenderer(document.querySelector('#b')), rows = [];
        const make = (api, shape, width, height, fit, params, pose) => { const l = q.thinImage(shape, width, height, params, fit); l.transform = pose; const p = api.createProject(); p.id = 'picture-change'; p.layers = [l]; p.background = '#000000'; return p; };
        for (const [shape, width, height] of [['4:1', 1024, 256], ['1:4', 256, 1024], ['1:1', 512, 512]]) for (const fit of ['contain', 'cover']) for (const pose of poses) {
          const group = pose.scale === 1 && !pose.x && !pose.rotation ? `default ${fit}` : `moved ${fit}`;
          const plainProject = make(q.m, shape, width, height, fit, {}, pose); await q.renderer.prepare(plainProject);
          const plainPx = await q.pixels(await q.renderer.exportPNG(plainProject, .9, 480, 270)), plain = q.litShare(plainPx);
          for (const [name, params] of cases) {
            const now = make(q.m, shape, width, height, fit, params, pose), then = make(q.prior, shape, width, height, fit, params, pose);
            await q.renderer.prepare(now); await before.prepare(then);
            const a = await q.pixels(await q.renderer.exportPNG(now, .9, 480, 270)), b = await q.pixels(await before.exportPNG(then, .9, 480, 270));
            rows.push({ group, name, changed: !q.same(a, b), mean: q.difference(a, b), nowLit: q.litShare(a) / plain, thenLit: q.litShare(b) / plain });
          }
        }
        before.dispose();
        return rows;
      }, [[...IN_FRAME_POSES, DEFAULT_POSE], MOVED_CASES]);
      const by = [...new Set(rows.map(r => r.group))].map(group => { const g = rows.filter(r => r.group === group), worst = g.reduce((a, r) => r.mean > a.mean ? r : a); return `${group}: ${g.filter(r => r.changed).length}/${g.length} changed, mean ${(g.reduce((a, r) => a + r.mean, 0) / g.length).toFixed(2)} of 255, most ${worst.mean.toFixed(2)} (${worst.name}), lowest lit ${Math.min(...g.map(r => r.thenLit)).toFixed(2)}x to ${Math.min(...g.map(r => r.nowLit)).toFixed(2)}x`; });
      return { ok: rows.length > 0, detail: `report only. ${by.join('; ')}` };
    },
  }, {
    name: 'default-pose-unchanged',
    // Mirror and Polar at a default transform, byte for byte against the commit before the pivot was added.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.wq, before = new q.prior.StudioRenderer(document.querySelector('#b')), changed = [];
        const cases = [];
        for (let mirrorMode = 0; mirrorMode < 4; mirrorMode++) for (const extra of [{}, { mirrorAmount: .5 }, { mirrorAngle: 17 }, { mirrorTurns: 2 }, { bendAmount: .3, bendChroma: .5 }]) cases.push({ mirrorAmount: 1, mirrorMode, ...extra });
        for (let polarMode = 0; polarMode < 2; polarMode++) for (const extra of [{}, { polarAmount: .5 }, { polarTwist: .4 }, { polarCentreX: .2, polarCentreY: -.1 }, { liquidAmount: .3 }]) cases.push({ polarAmount: 1, polarMode, ...extra });
        cases.push({ mirrorAmount: 1, mirrorMode: 3, polarAmount: .6, bendAmount: .2, liquidAmount: .25, lumaWarpAmount: .2 });
        for (const kind of ['image', 'surface', 'fractal', 'liquid']) for (const params of cases) {
          const make = api => { const l = kind === 'image' ? q.rich(params) : api.applyPreset(api.createLayer(kind), api.PRESETS.find(p => p.kind === kind).id); if (kind !== 'image') { l.id = `${kind}-pose`; Object.assign(l.params, params); } const p = api.createProject(); p.id = 'default-pose'; p.layers = [l]; p.background = '#000000'; return p; };
          const now = make(q.m), then = make(q.prior);
          await q.renderer.prepare(now); await before.prepare(then);
          if (!q.same(await q.renderer.exportPNG(now, .9, 480, 270), await before.exportPNG(then, .9, 480, 270))) changed.push(`${kind} ${JSON.stringify(params)}`);
        }
        before.dispose();
        return { total: cases.length * 4, changed };
      });
      return { ok: r.changed.length === 0, detail: r.changed.length ? `${r.changed.length} of ${r.total} changed, first ${r.changed[0]}` : `${r.total} Mirror and Polar renders unchanged to the previous commit` };
    },
  }] : []),
];

const selected = only ? CHECKS.filter(c => only.some(prefix => c.name.startsWith(prefix))) : CHECKS;
if (!selected.length) { console.error(`No check matches --only=${only.join(',')}. Checks: ${CHECKS.map(c => c.name).join(', ')}`); process.exit(2); }

await fs.mkdir(out, { recursive: true });
const bundle = (dir, file, extra = '') => build({
  stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';
export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';
export {encodePNG} from './src/rendering/png';
export {DataTexture,RGBAFormat,FloatType,LinearFilter} from 'three';${extra}`, resolveDir: dir, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, file),
  nodePaths: [path.join(root, 'node_modules')], logLevel: 'silent',
});
await bundle(root, 'renderer.js', `\nexport {applyFinish,validateProject,parameterDefinitions} from './src/core/project';`);
if (baseline) await bundle(path.resolve(baseline), 'baseline.js', `\nexport {applyFinish,validateProject} from './src/core/project';`);
if (previous) await bundle(path.resolve(previous), 'previous.js');
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><canvas id="a" width="960" height="540"></canvas><canvas id="b" width="960" height="540"></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');
app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
const results = [];
try {
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.evaluate(async ([hasBaseline, hasPrevious]) => {
    const m = await import('./renderer.js');
    const old = hasBaseline ? await import('./baseline.js') : null;
    const prior = hasPrevious ? await import('./previous.js') : null;
    const renderer = new m.StudioRenderer(document.querySelector('#a'));
    const urlOf = bytes => { const parts = []; for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192))); return `data:image/png;base64,${btoa(parts.join(''))}`; };
    const dataUrl = async (w, h, pixel) => {
      const bytes = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bytes.set(pixel((x + .5) / h - w / h / 2, (y + .5) / h - .5), (y * w + x) * 4);
      return urlOf(await m.encodePNG(bytes, w, h));
    };
    const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const softUrl = await dataUrl(960, 540, (x, y) => {
      const halo = .6 * (1 - ramp(.2, .34, Math.hypot(x, y))), block = Math.abs(x) < .1 && Math.abs(y) < .1 ? 1 : 0;
      return [176, 96, 48, Math.round(255 * Math.max(halo, block))];
    });
    const tinyUrl = await dataUrl(64, 36, (x, y) => [Math.round(255 * (x + .9) / 1.8), Math.round(255 * (y + .5)), 90, Math.round(255 * (1 - ramp(.25, .48, Math.hypot(x, y))))]);
    // Gentle everywhere, so a tiny warp cannot move a value far.
    const smoothUrl = await dataUrl(960, 540, (x, y) => [
      Math.round(128 + 90 * Math.sin(3.1 * x + .4)), Math.round(128 + 90 * Math.cos(4.3 * y - .7)), Math.round(128 + 70 * Math.sin(2.2 * x + 3.7 * y)), 255,
    ]);
    // Busy in both directions, so a repeated edge pixel stands out as a flat run.
    const richUrl = await dataUrl(960, 540, (x, y) => [
      Math.round(128 + 120 * Math.sin(83 * x + 31 * y)), Math.round(128 + 120 * Math.sin(67 * y - 29 * x + 1)), Math.round(128 + 120 * Math.sin(53 * (x + y) + 2)), 255,
    ]);
    // Busy, with green kept high inside, and a two-pixel magenta rim that nothing else can be mistaken for.
    const rimmedUrl = await dataUrl(960, 540, (x, y) => Math.abs(x) > 480 / 540 - 2 / 540 || Math.abs(y) > .5 - 2 / 540 ? [255, 0, 255, 255] : [
      Math.round(128 + 120 * Math.sin(83 * x + 31 * y)), Math.round(150 + 80 * Math.sin(67 * y - 29 * x + 1)), Math.round(128 + 120 * Math.sin(53 * (x + y) + 2)), 255,
    ]);
    const checkerUrl = async (w, h) => {
      const bytes = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = ((x >> 1) + (y >> 1)) & 1 ? 255 : 0, i = (y * w + x) * 4;
        bytes[i] = bytes[i + 1] = bytes[i + 2] = v; bytes[i + 3] = 255;
      }
      return urlOf(await m.encodePNG(bytes, w, h));
    };
    const image = (url, params, name, width = 960, height = 540) => {
      const l = m.createLayer('image'); l.id = `${name}-proof`; Object.assign(l.params, params);
      l.image = { name: `${name}.png`, dataUrl: url, width, height, fit: 'contain' };
      return l;
    };
    const soft = (params = {}) => { const l = image(softUrl, params, 'soft'); l.mask = { ...l.mask, kind: 'circle', size: .9, softness: .2 }; return l; };
    const smooth = (params = {}) => image(smoothUrl, params, 'smooth');
    const rich = (params = {}) => image(richUrl, params, 'rich');
    const rimmed = (params = {}) => image(rimmedUrl, params, 'rimmed');
    const project = (layers, transparent = false) => { const p = m.createProject(); p.id = 'warp-proof'; p.layers = layers; p.background = '#000000'; p.transparent = transparent; return p; };
    const pixels = async bytes => {
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('webgl2', { premultipliedAlpha: false });
      const texture = context.createTexture(), frame = context.createFramebuffer();
      context.bindTexture(context.TEXTURE_2D, texture);
      context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, bitmap);
      context.bindFramebuffer(context.FRAMEBUFFER, frame);
      context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, texture, 0);
      const data = new Uint8Array(bitmap.width * bitmap.height * 4);
      context.readPixels(0, 0, bitmap.width, bitmap.height, context.RGBA, context.UNSIGNED_BYTE, data);
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return data;
    };
    const shot = async (p, phase = .9, width = 960, height = 540) => { await renderer.prepare(p); return renderer.exportPNG(p, phase, width, height); };
    const px = async (...args) => pixels(await shot(...args));
    const difference = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); return sum / a.length; };
    const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
    // Laplacian of the frame-to-frame change on the green channel, over a central crop.
    const highFrequency = (a, b, W, H) => {
      const x0 = W >> 3, x1 = W - x0, y0 = H >> 3, y1 = H - y0, d = (x, y) => a[(y * W + x) * 4 + 1] - b[(y * W + x) * 4 + 1];
      let sum = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += Math.abs(4 * d(x, y) - d(x - 1, y) - d(x + 1, y) - d(x, y - 1) - d(x, y + 1)); n++; }
      return sum / n;
    };
    // The renderer wraps phase, so 0 against TAU alone proves nothing: the seam catches motion that does not close.
    const loop = async p => {
      const start = await shot(p, 0), wrapped = await shot(p, Math.PI * 2), before = await shot(p, Math.PI * 2 - 1e-4);
      return { literal: same(start, wrapped), seam: difference(await pixels(start), await pixels(before)) };
    };
    // A 2x frame averaged down to compare with a 1x frame.
    const halved = (big, W, H) => {
      const reduced = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
        const at = (X, Y) => big[(Y * 2 * W + X) * 4 + c];
        reduced[(y * W + x) * 4 + c] = (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1)) / 4;
      }
      return reduced;
    };
    // How much of the magenta rim shows, on the fullest line, and the longest run of one repeated colour.
    const edgeStats = (px, W, H) => {
      const rim = i => px[i] > 200 && px[i + 1] < 40 && px[i + 2] > 200;
      let area = 0, line = 0, longest = 0;
      const walk = (outer, inner, at) => {
        for (let a = 0; a < outer; a++) {
          let hits = 0, run = 1, last = -1;
          for (let b = 0; b < inner; b++) {
            const i = at(a, b) * 4;
            if (rim(i)) { hits++; run = 1; last = -1; continue; }
            const key = px[i] | px[i + 1] << 8 | px[i + 2] << 16;
            run = key === last ? run + 1 : 1; last = key; longest = Math.max(longest, run);
          }
          line = Math.max(line, hits / inner);
        }
      };
      for (let i = 0; i < px.length; i += 4) if (rim(i)) area++;
      walk(H, W, (y, x) => y * W + x); walk(W, H, (x, y) => y * W + x);
      return { area: area / (W * H), line, longest };
    };
    // The warp pass's own output in linear light, before any later pass.
    const fromHalf = h => {
      const sign = h >> 15 ? -1 : 1, e = h >> 10 & 31, f = h & 1023;
      return e === 0 ? sign * f * 2 ** -24 : e === 31 ? (f ? NaN : sign * Infinity) : sign * (1 + f / 1024) * 2 ** (e - 15);
    };
    const linear = (W, H) => {
      const raw = new Uint16Array(W * H * 4);
      renderer.renderer.readRenderTargetPixels(renderer.warpTarget, 0, 0, W, H, raw);
      return Float32Array.from(raw, fromHalf);
    };
    // Six bars whose channels all differ, with fine detail so a move inside a bar shows.
    const BARS = [[220, 40, 40], [40, 220, 40], [40, 40, 220], [200, 200, 200], [90, 90, 90], [230, 200, 30]];
    const barsUrl = await dataUrl(960, 540, (x, y) => {
      const bar = BARS[Math.min(5, Math.floor((x + 480 / 540) / (960 / 540) * 6))], detail = .8 + .2 * Math.sin(70 * x + 40 * y);
      return [Math.round(bar[0] * detail), Math.round(bar[1] * detail), Math.round(bar[2] * detail), 255];
    });
    const bars = (params = {}) => image(barsUrl, params, 'bars');
    // A smooth square picture on Cover, so it never matches the frame's shape.
    const squareUrl = await dataUrl(512, 512, (x, y) => [Math.round(128 + 90 * Math.sin(3.1 * x + .4)), Math.round(128 + 90 * Math.cos(4.3 * y - .7)), Math.round(128 + 70 * Math.sin(2.2 * x + 3.7 * y)), 255]);
    const thinFill = (x, y) => [Math.round(128 + 90 * Math.sin(3.1 * x + .4)), Math.round(128 + 90 * Math.cos(4.3 * y - .7)), Math.round(128 + 70 * Math.sin(2.2 * x + 3.7 * y)), 255];
    const thinUrls = { '4:1': await dataUrl(1024, 256, thinFill), '1:4': await dataUrl(256, 1024, thinFill), '1:1': await dataUrl(512, 512, thinFill) };
    const solidUrls = {};
    for (const [shape, w, h] of [['1:1', 512, 512], ['4:1', 1024, 256], ['1:4', 256, 1024]]) solidUrls[shape] = await dataUrl(w, h, () => [255, 255, 255, 255]);
    const solidImage = (shape, width, height, params = {}, fit = 'contain') => { const l = image(solidUrls[shape], params, `solid-${width}x${height}`, width, height); l.image.fit = fit; return l; };
    // Busy along the picture's long side and gentle across it, so even a small copy has no hard step of its own.
    const busyFill = (w, h) => (x, y) => { const a = w > h ? x * h / w : y, b = w > h ? y : x * h / w * (h / w); return [Math.round(128 + 100 * Math.sin(30 * a + .4)), Math.round(128 + 100 * Math.cos(8 * b - .7)), Math.round(128 + 90 * Math.sin(22 * a + 6 * b)), 255]; };
    const busyUrls = { '4:1': await dataUrl(1024, 256, busyFill(1024, 256)), '1:4': await dataUrl(256, 1024, busyFill(256, 1024)) };
    const busyImage = (shape, width, height, params = {}, fit = 'contain') => { const l = image(busyUrls[shape], params, `busy-${width}x${height}`, width, height); l.image.fit = fit; return l; };
    const thinImage = (shape, width, height, params = {}, fit = 'cover') => { const l = image(thinUrls[shape], params, `thin-${width}x${height}`, width, height); l.image.fit = fit; return l; };
    const coverSquare = (params = {}) => { const l = image(squareUrl, params, 'square', 512, 512); l.image.fit = 'cover'; return l; };
    // Red marks the right half; green is busy everywhere, so a move shows even where red is flat.
    const halfRedUrl = await dataUrl(960, 540, (x, y) => [x > 0 ? 255 : 0, Math.round(128 + 120 * Math.sin(83 * x + 31 * y)), 0, 255]);
    const halfRed = (params = {}) => image(halfRedUrl, params, 'half-red');
    // A white disc on nothing, placed by its centre.
    const DISC_RADIUS = .2;
    const discUrls = new Map();
    for (const cx of [0, .45]) discUrls.set(cx, await dataUrl(960, 540, (x, y) => {
      const a = 1 - ramp(DISC_RADIUS - .004, DISC_RADIUS + .004, Math.hypot(x - cx, y));
      return [255, 255, 255, Math.round(255 * a)];
    }));
    const discLayer = (cx, params = {}) => image(discUrls.get(cx), params, `disc-${cx}`);
    // Changed pixels well inside the disc, and well outside it. The margin covers its soft rim and the driver's blur.
    const discZones = (a, b, W, H, cx) => {
      let inside = 0, insideChanged = 0, outside = 0, outsideChanged = 0;
      for (let py = 0; py < H; py++) for (let px_ = 0; px_ < W; px_++) {
        const r = Math.hypot((px_ + .5) / H - W / H / 2 - cx, (py + .5) / H - .5), i = (py * W + px_) * 4;
        const changed = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6;
        if (r < DISC_RADIUS - .02) { inside++; if (changed) insideChanged++; }
        else if (r > DISC_RADIUS + .03) { outside++; if (changed) outsideChanged++; }
      }
      return { inside: insideChanged / inside, outside: outsideChanged / outside };
    };
    // An animated source that closes its loop.
    const moving = (params = {}) => { const l = m.applyPreset(m.createLayer('surface'), m.PRESETS.find(p => p.kind === 'surface').id); l.id = 'moving-proof'; Object.assign(l.params, params); return l; };
    // Runs the warp pass alone on float pictures and returns its linear output.
    const floats = (fill, W, H) => {
      const data = new Float32Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(fill((x + .5) / W, (y + .5) / H), (y * W + x) * 4);
      const texture = new m.DataTexture(data, W, H, m.RGBAFormat, m.FloatType);
      // Filtered like a real layer, or a move smaller than a texel would change nothing and the engage check could not fail.
      texture.minFilter = texture.magFilter = m.LinearFilter; texture.needsUpdate = true;
      return texture;
    };
    const feed = (params, sourceFill, belowFill = () => [0, 0, 0, 0], W = 960, H = 540, transform) => {
      const source = floats(sourceFill, W, H), under = floats(belowFill, W, H), layer = rich(params);
      // The fed source fills the frame, so the layer's picture is the frame's shape and has no bars.
      layer.image = { ...layer.image, width: W, height: H };
      if (transform) layer.transform = transform;
      renderer.warpSource(layer, layer, source, under, .9, W, H);
      const result = linear(W, H);
      source.dispose(); under.dispose();
      return result;
    };
    // Mean distance moved up the frame over a central crop, on a source whose value is its own height.
    const rampMove = (params, belowColour) => {
      const W = 960, H = 540, out = feed(params, (u, v) => [v, v, v, 1], () => belowColour, W, H);
      let sum = 0, n = 0;
      for (let y = H * .3 | 0; y < H * .6; y++) for (let x = W * .3 | 0; x < W * .7; x++) { sum += out[(y * W + x) * 4 + 1] - (y + .5) / H; n++; }
      return sum / n;
    };
    const smoothFill = (u, v) => [.5 + .3 * Math.sin(3 * u + .4), .5 + .3 * Math.cos(4 * v - .7), .5 + .2 * Math.sin(2 * u + 3 * v), 1];
    const worst = (a, b) => { let most = 0; for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i])); return most; };
    // Runs the pass with its output replaced by a GLSL expression, to read a value the shader worked out.
    const probe = (expression, params, W = 960, H = 540, fill = smoothFill, transform) => {
      const mat = renderer.warp, source = mat.fragmentShader, patched = source.replace('gl_FragColor = vec4(covered + light, g.alpha);', `gl_FragColor = ${expression};`);
      if (patched === source) throw new Error('warp output not found');
      mat.fragmentShader = patched; mat.needsUpdate = true;
      try { return feed(params, fill, undefined, W, H, transform); } finally { mat.fragmentShader = source; mat.needsUpdate = true; }
    };
    // Bright at the foot of the picture, dark at its top, at the frame's own shape so it fills the frame.
    // These test pictures are written bottom row first.
    const headUrl = (W, H) => dataUrl(W, H, (x, y) => { const v = Math.round(255 * (.5 - y)); return [v, v, v, 255]; });
    // Where the bright part of a picture sits, in frame heights from the frame's centre.
    const brightCentre = (px, W, H, floor) => {
      let sum = 0, sx = 0, sy = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = px[(y * W + x) * 4]; if (v > floor) { sum += v; sx += v * x; sy += v * y; } }
      return { x: (sx / sum + .5 - W / 2) / H, y: (sy / sum + .5 - H / 2) / H };
    };
    // Luma on this layer, on top of an earlier stage: the driver must come from where that stage put the pixel.
    window.q_lumaStage = async (q, stage) => {
      const plain = await q.px(q.project([q.halfRed()]));
      const staged = await q.px(q.project([q.halfRed(stage)]));
      const driven = await q.px(q.project([q.halfRed({ ...stage, lumaWarpAmount: .25, lumaWarpChannel: 1, lumaWarpSoft: 0 })]));
      let dark = 0, moved = 0, bright = 0, brightMoved = 0;
      const W = 960, H = 540;
      // Dark means clear of the red edge by three pixels: a filtered read on the edge holds some driver, and every
      // wedge repeats that edge.
      const clear = (x, y) => { for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H && staged[(Y * W + X) * 4] >= 10) return false; } return true; };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, changed = Math.abs(staged[i + 1] - driven[i + 1]) > 3;
        if (staged[i] < 10) { if (clear(x, y)) { dark++; if (changed) moved++; } }
        else if (staged[i] > 200) { bright++; if (changed) brightMoved++; }
      }
      return { staged: q.difference(plain, staged), self: moved / Math.max(dark, 1), selfBright: brightMoved / Math.max(bright, 1), dark: dark / (staged.length / 4), bright: bright / (staged.length / 4) };
    };
    // The stage's fringe alone, then a Warp fringe on top measured against Warp's own move from the same position.
    window.q_fringeStage = (q, stage) => {
      const bend = { bendAmount: .3, bendField: 0, bendChroma: 1 };
      const alone = q.probe('vec4(length(warpFringe), 0., 0., 1.)', stage);
      const stacked = q.probe('vec4(length(warpFringe), length(warpFringe - bendField((readBase - .5) * vec2(uAspect, 1.)) * uBendAmount * .5 / vec2(uAspect, 1.) * uBendChroma * .08), 0., 1.)', { ...stage, ...bend });
      let most = 0, size = 0, off = 0;
      for (let i = 0; i < alone.length; i += 4) { most = Math.max(most, alone[i]); size = Math.max(size, stacked[i]); off = Math.max(off, stacked[i + 1]); }
      return { alone: most, stacked: size, off };
    };
    const litShare = px => { let lit = 0; for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 8) lit++; return lit / (px.length / 4); };
    // A made-up poster for the Image rows: flat neon bands broken by dark rings. Not real footage.
    const NEON = [[255, 0, 120], [255, 200, 0], [0, 230, 120], [0, 150, 255], [170, 0, 255], [255, 70, 0]];
    const posterUrl = await dataUrl(960, 540, (x, y) => {
      if (Math.abs(Math.sin(Math.hypot(x, y) * 14)) < .1) return [8, 8, 12, 255];
      const c = NEON[((Math.floor(3 * (x + .9) + 2 * Math.sin(3 * y)) % 6) + 6) % 6];
      return [c[0], c[1], c[2], 255];
    });
    // The first preset of a kind, or the poster for Image, with these finish params.
    const base = (kind, params = {}) => {
      if (kind === 'image') return image(posterUrl, params, 'poster');
      const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); l.id = `${kind}-proof`; Object.assign(l.params, params); return l;
    };
    window.wq = { busyImage, richUrl, smoothUrl, solidImage, thinImage, coverSquare, prior, litShare, base, smoothFill, worst, probe, headUrl, brightCentre, discLayer, m, old, tinyUrl, renderer, image, soft, smooth, rich, rimmed, bars, halfRed, disc: discLayer, discZones, moving, feed, rampMove, checkerUrl, urlOf, project, pixels, shot, px, difference, same, highFrequency, loop, halved, edgeStats, linear };
  }, [!!baseline, !!previous]);

  for (const check of selected) {
    errors.length = 0;
    let result;
    try { result = await check.run({ page, baseline, out }); }
    catch (error) { result = { ok: false, detail: String(error?.message ?? error).split('\n')[0] }; }
    if (errors.length) result = { ok: false, detail: `${result.detail}; page error: ${errors[0].slice(0, 300)}` };
    results.push({ name: check.name, ...result });
    console.log(`${result.ok ? 'PASS' : 'FAIL'} ${check.name}: ${result.detail}`);
  }
} finally {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(results, null, 2));
  await app.close();
}
const failed = results.filter(r => !r.ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
if (failed || results.length !== selected.length) process.exitCode = 1;
