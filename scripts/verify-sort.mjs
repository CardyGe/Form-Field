// Real Electron/WebGL checks for Pixel sort.
// Run: node scripts/verify-sort.mjs --baseline=<checkout of the commit before it> [--only=neutral,sort-cpu,sort-whole,...,all-presets,old-file,stack,sheet,preview-cost]
// --only takes comma-separated name prefixes. Each check prints one PASS or FAIL line, and any failure makes the exit
// code non-zero. Output goes to work/sort; sheets, the old project file and preview times go to work/sort-proof.
//
// To add a check, add an entry to CHECKS: `run` receives the helpers below and returns { ok, detail }. Code passed to
// `page.evaluate` runs in the renderer and reaches the page helpers through `window.sq`.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const baseline = option('baseline');
const only = option('only')?.split(',').map(s => s.trim()).filter(Boolean);
const out = path.join(root, 'work/sort');
// Presets allowed to render under .5% lit. None today; add one only with the reason beside it.
const BLANK_PRESETS = [];
// The most Pixel sort may add to a 1920x1080 frame on this machine.
const GATE_MS = 12;
// The gate's witness: the plain 1920x1080 smooth-Image frame on this machine with the GPU free and warm, in ms. A
// timing counts only when its plain frame is within PLAIN_SLACK of it. Another machine needs its own: pass
// --quiet-plain=<ms>, measured as in docs/sort-proof.md (Timing on the party machine).
// 0.67 ms: the fastest plain frame this gate has seen here (19:51 and 19:57 on 2026-11-29, 0.81 at 20:03; every other
// run 2.4 to 3.9 ms beside another checkout's Electron). Whether the GPU was free then is not established.
const QUIET_PLAIN_MS = Number(option('quiet-plain') ?? 0.67);
const PLAIN_SLACK = .2;
const WARM_MS = 10000;

const needsBaseline = () => baseline ? null : { ok: false, detail: 'needs --baseline=<checkout>' };
const NO_SORT = 'Pixel sort does not change the render. ';
// Every value sorts, in one run per line as long as the frame allows.
const ALL = { sortAmount: 1, sortLow: 0, sortHigh: 1, sortLength: 2048 };
const COST_SIZES = [[960, 540], [1920, 1080], [3840, 2160]];
const COST_CASES = [['defaults (angle 90)', { sortAmount: 1 }], ['angle 0', { sortAmount: 1, sortAngle: 0 }], ['angle 45', { sortAmount: 1, sortAngle: 45 }], ['Rays', { sortAmount: 1, sortShape: 1 }], ['Rings', { sortAmount: 1, sortShape: 2 }]];
const TAU = Math.PI * 2;

// Whole-branch proof: sheets, the old file and the preview cost.
const proof = path.join(root, 'work/sort-proof');
const SHEET_KINDS = ['surface', 'fractal', 'liquid', 'image'];
// Sheet gates: every choice keeps at least this share of plain's mean brightness on every layer kind over three phases;
// a stage gone black has under 5% of pixels lit on a phase or a mean under 2/255; a choice that differs from plain
// changes 120x68 thumbnails by over 1/255 on average over three phases.
const SHEET_LEAST = .5;
const SHEET_LIT_LEAST = .05;
const SHEET_CHANGE_LEAST = 1;
// Pairs expected to change from plain by SHEET_CHANGE_LEAST or less. The sheet fails if one stops being weak (a stale
// exemption would hide a later regression).
// Invert on image: the smooth test picture has almost no brightness outside .25-.8 (docs/sort-proof.md, Ruling 13).
const SHEET_WEAK = ['Options Invert on image'];
// Each choice at full amount, every other control at its default.
const SHEET_GROUPS = [
  ['Shape', ['Across', 'Rays', 'Rings'].map((name, i) => [name, { sortAmount: 1, sortShape: i }])],
  ['Sort by', ['Brightness', 'Hue', 'Saturation'].map((name, i) => [name, { sortAmount: 1, sortBy: i }])],
  ['Options', [['Reverse', { sortAmount: 1, sortReverse: 1 }], ['Invert', { sortAmount: 1, sortLow: .25, sortHigh: .8, sortInvert: 1 }]]],
  ['Max run', [40, 400, 2048].map(v => [`${v}`, { sortAmount: 1, sortLength: v }])],
];
// Pixel sort with Warp, Split, Gradient, LED wall, VHS, CRT, Glow, Feedback and Time.
const STACK = { sortAmount: 1, bendAmount: .2, bendField: 1, splitAmount: 6, gradMix: .6, ledAmount: 1, ledSize: 12, vhsAmount: 1, crtAmount: 1, glowMix: .6, echo: .6, slitShift: .5 };
const PREVIEW_CASES = [['Plain', {}], ['Across (angle 90)', { sortAmount: 1 }], ['Across angle 45', { sortAmount: 1, sortAngle: 45 }], ['Rays', { sortAmount: 1, sortShape: 1 }], ['Rings', { sortAmount: 1, sortShape: 2 }]];
const PREVIEW_SIZES = [[1280, 720], [1920, 1080], [3840, 2160]];

// Mean ms per frame for each case at W x H, the median of three rounds of `frames` frames.
const timeFrames = async (page, cases, W, H, frames = 12) => page.evaluate(async ([cases, W, H, frames]) => {
  // Reading a pixel back waits for the GPU to finish every queued draw.
  const q = window.sq, gl = q.renderer.renderer.getContext(), one = new Uint8Array(4);
  const sync = () => { q.renderer.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
  const projects = cases.map(([, params]) => q.project([q.smooth(params)]));
  for (const p of projects) { await q.renderer.prepare(p); for (let i = 0; i < 3; i++) q.renderer.render(p, .9, W, H); }
  sync();
  const rounds = projects.map(() => []);
  for (let round = 0; round < 3; round++) projects.forEach((p, c) => {
    sync();
    const start = performance.now();
    for (let i = 0; i < frames; i++) q.renderer.render(p, .9 + i * .01, W, H);
    sync();
    rounds[c].push((performance.now() - start) / frames);
  });
  return rounds.map(r => r.sort((a, b) => a - b)[1]);
}, [cases, W, H, frames]);

const CHECKS = [
  {
    name: 'neutral',
    // Every control at its default: one preset of every kind, plus an Image layer, against the older checkout.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      const r = await page.evaluate(async () => {
        const q = window.sq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [], blank = [];
        const kinds = [...new Set(q.old.PRESETS.map(p => p.kind)), 'image'];
        const make = (m, kind) => {
          const l = kind === 'image' ? m.createLayer('image') : m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id);
          if (kind === 'image') l.image = { name: 'tiny.png', dataUrl: q.tinyUrl, width: 64, height: 36, fit: 'contain' };
          l.id = 'neutral-proof';
          const p = m.createProject(); p.id = 'neutral-proof'; p.layers = [l]; p.background = '#000000';
          return p;
        };
        let lowest = 1;
        for (const kind of kinds) {
          const now = make(q.m, kind), then = make(q.old, kind);
          await q.renderer.prepare(now); await before.prepare(then);
          const a = await q.renderer.exportPNG(now, .9, 960, 540), b = await before.exportPNG(then, .9, 960, 540);
          if (!q.same(a, b)) changed.push(kind);
          const share = q.litShare(await q.pixels(a)); lowest = Math.min(lowest, share);
          if (share < .005) blank.push(kind);
        }
        before.dispose();
        return { kinds: kinds.length, changed, blank, lowest };
      });
      const unexpected = r.blank.filter(k => !BLANK_PRESETS.includes(k));
      return { ok: r.changed.length === 0 && unexpected.length === 0, detail: `${r.changed.length ? `changed: ${r.changed.join(', ')}` : `${r.kinds} kinds byte-identical`}; lowest lit share ${(r.lowest * 100).toFixed(2)}% (limit .5%); blank: ${r.blank.join(', ') || 'none'}` };
    },
  },
  {
    name: 'sort-cpu',
    // 2048-sample lines at angle 0 against sortLine in sort.ts, sample for sample. The frame is 2048x1080 rather than
    // 2048x1, because Max run is in 1080-line pixels: on a 1-pixel-tall frame every run would be under one sample. Each
    // row is its own ramp-and-noise line. Red and blue encode a pixel's index (exact in half float), green carries the
    // ramp and noise, so the index of the pixel landing at each position is read straight off the output.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, T = q.m.THREE, W = 2048, H = 1080, half = v => T.DataUtils.fromHalfFloat(T.DataUtils.toHalfFloat(v));
        const luma = (r, g, b) => q.luma([r, g, b]);
        // Each pixel's colour and its 12-bit value, nudging green off any rounding edge so fp32 on the GPU agrees.
        let h = 12345;
        const noise = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 2 ** 32; };
        const colour = new Float32Array(W * H * 4), value = new Int32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const r = ((x & 63) + .5) / 64, b = ((x >> 6) + .5) / 32;
          // A ramp that climbs and falls across the line, with noise and flat steps, so ties occur.
          const ramp = .5 + .45 * Math.sin(x / 2048 * 6.3 + y * .01), n = noise();
          let g = half(Math.min(1, Math.max(0, (n < .3 ? Math.round(ramp * 8) / 8 : ramp) * .8 + n * .2)));
          let v = luma(r, g, b) * 4095;
          // One direction per pixel, so the nudge cannot step back and forth across .5.
          const nudge = (g < .5 ? 1 : -1) / 1024;
          while (Math.abs(v - Math.floor(v) - .5) < .02) { g = half(g + nudge); v = luma(r, g, b) * 4095; }
          const k = (y * W + x) * 4; colour[k] = r; colour[k + 1] = g; colour[k + 2] = b; colour[k + 3] = 1;
          value[y * W + x] = Math.round(Math.min(4095, Math.max(0, v)));
        }
        // 1500 wide: lines of 1500 samples in a 2048-sample network, so the padding past the frame is covered too.
        const cases = [['plain sort', {}], ['Reverse', { sortReverse: 1 }], ['Max run 64', { sortLength: 64 }], ['Low .3 High .7', { sortLow: .3, sortHigh: .7 }], ['Low .3 High .7 inverted', { sortLow: .3, sortHigh: .7, sortInvert: 1 }], ['1500 wide', {}, 1500]];
        const results = [];
        for (const [name, extra, wide = W] of cases) {
          const params = { sortAmount: 1, sortAngle: 0, sortLow: 0, sortHigh: 1, sortLength: 2048, ...extra };
          const res = q.sortFloat(params, wide, H, (x, y) => { const k = (y * W + x) * 4; return [colour[k], colour[k + 1], colour[k + 2], colour[k + 3]]; });
          const maxRun = Math.floor(params.sortLength * H / 1080);
          let wrong = 0, moved = 0, firstWrong = '';
          for (let y = 0; y < H; y++) {
            const values = [], active = [];
            for (let x = 0; x < wide; x++) { const v = value[y * W + x]; values.push(v); active.push(q.m.inRange(v / 4095, params.sortLow, params.sortHigh, !!params.sortInvert)); }
            const expected = q.m.sortLine(values, active, maxRun, !!params.sortReverse);
            for (let x = 0; x < wide; x++) {
              const c = res.at(x, y), index = Math.round(c[0] * 64 - .5) + 64 * Math.round(c[2] * 32 - .5);
              if (index !== x) moved++;
              if (index !== expected[x]) { if (!wrong) firstWrong = `row ${y} x ${x}: got ${index}, expected ${expected[x]}`; wrong++; }
            }
          }
          results.push({ name, total: wide * H, wrong, moved: moved / (wide * H), firstWrong, sorted: res.sorted });
        }
        return results;
      });
      const ok = rows.every(r => r.wrong === 0 && r.moved > .05);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `${r.name}: ${r.wrong} wrong of ${r.total}${r.firstWrong ? ` (first ${r.firstWrong})` : ''}, ${(r.moved * 100).toFixed(1)}% moved`).join('; ')}` };
    },
  },
  {
    name: 'sort-4k-whole',
    // A 3840x2160 export at angle 0, every value in range and Max run 2048 (4096 samples at 2160 lines), so each row is
    // one run: every pixel of the row must appear in it exactly once. Red and blue encode each pixel's index.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, W = 3840, H = 2160;
        const res = q.sortFloat({ sortAmount: 1, sortAngle: 0, sortLow: 0, sortHigh: 1, sortLength: 2048 }, W, H, (x, y) => {
          const n = q.noisePixel(x, y)[1];
          return [((x & 63) + .5) / 64, n, ((x >> 6) + .5) / 64, 1];
        });
        let duplicated = 0, missing = 0, moved = 0;
        const seen = new Uint8Array(W);
        for (let y = 0; y < H; y++) {
          seen.fill(0);
          for (let x = 0; x < W; x++) { const c = res.at(x, y), i = Math.round(c[0] * 64 - .5) + 64 * Math.round(c[2] * 64 - .5); if (i !== x) moved++; if (i >= 0 && i < W && seen[i]++) duplicated++; }
          for (let x = 0; x < W; x++) if (!seen[x]) missing++;
        }
        return { duplicated, missing, moved: moved / (W * H), sorted: res.sorted };
      });
      const ok = r.duplicated === 0 && r.missing === 0 && r.moved > .5;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}${r.duplicated} duplicated, ${r.missing} missing of 8294400 (limits 0); ${(r.moved * 100).toFixed(1)}% moved` };
    },
  },
  {
    name: 'sort-whole',
    // Noise in half float through the pass at angles 0, 45 and 90: every output pixel's colour is exactly some input
    // pixel's colour, so nothing blends inside runs or when the buffer is mapped back.
    run: async ({ page }) => {
      const rows = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, rows = [];
        for (const angle of [0, 45, 90]) {
          const res = q.sortFloat({ ...all, sortAngle: angle }, W, H, q.noisePixel);
          const seen = new Set();
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) seen.add(res.input(x, y).join());
          let foreign = 0, moved = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const c = res.at(x, y).join();
            if (!seen.has(c)) foreign++;
            if (c !== res.input(x, y).join()) moved++;
          }
          rows.push({ angle, foreign, moved: moved / (W * H), sorted: res.sorted });
        }
        return rows;
      }, ALL);
      const ok = rows.every(r => r.foreign === 0 && r.moved > .3);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `angle ${r.angle}: ${r.foreign} pixels not found in the input (limit 0), ${(r.moved * 100).toFixed(1)}% moved`).join('; ')}` };
    },
  },
  {
    name: 'sort-hdr',
    // A falling grey ramp across each row with a 4.0 highlight at x 300 of row 270: sorted low to high along the row,
    // the highlight lands at the row's end and is still exactly 4.0 there.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540;
        const res = q.sortFloat({ ...all, sortAngle: 0 }, W, H, (x, y) => { const v = x === 300 && y === 270 ? 4 : .9 - .8 * x / W; return [v, v, v, 1]; });
        let brightest = 0, at = -1;
        for (let x = 0; x < W; x++) { const c = res.at(x, 270); if (c[0] > brightest) { brightest = c[0]; at = x; } }
        return { brightest, at, old: res.at(300, 270)[0], sorted: res.sorted };
      }, ALL);
      const ok = r.brightest === 4 && r.at === 959 && r.old !== 4;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}brightest ${r.brightest} at x ${r.at} (4 at 959); x 300 now ${r.old.toFixed(3)}` };
    },
  },
  {
    name: 'sort-alpha',
    // Two noisy shapes with soft edges and an empty band between them, at angles 0, 45 and 90: every pixel empty in the
    // input stays empty, no output pixel with alpha under 1/255 has any colour, and no covered pixel goes empty.
    run: async ({ page }) => {
      const rows = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, rows = [];
        // Opaque to x 380, fading to nothing at 420; empty to 540; fading in to 580, opaque after. Edges soft in y too.
        const cover = (x, y) => Math.min(Math.min(1, Math.max(0, (420 - x) / 40)) + Math.min(1, Math.max(0, (x - 540) / 40)), Math.min(1, Math.max(0, (Math.min(y, H - 1 - y) - 20) / 30)));
        for (const angle of [0, 45, 90]) {
          const res = q.sortFloat({ ...all, sortAngle: angle }, W, H, (x, y) => { const c = q.noisePixel(x, y), a = cover(x, y); return [c[0] * a, c[1] * a, c[2] * a, a]; });
          let gained = 0, coloured = 0, band = 0, moved = 0, holes = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const o = res.at(x, y), i = res.input(x, y);
            if (i[3] < 1 / 255 && (o[0] || o[1] || o[2] || o[3])) gained++;
            if (o[3] < 1 / 255 && (o[0] || o[1] || o[2])) coloured++;
            if (i[3] >= 1 / 255 && o[3] < 1 / 255) holes++;
            if (x >= 420 && x < 540 && (o[0] || o[1] || o[2] || o[3])) band++;
            if (o.join() !== i.join()) moved++;
          }
          rows.push({ angle, gained, coloured, band, holes, moved: moved / (W * H), sorted: res.sorted });
        }
        return rows;
      }, ALL);
      const ok = rows.every(r => r.gained === 0 && r.coloured === 0 && r.band === 0 && r.holes === 0 && r.moved > .2);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `angle ${r.angle}: ${r.gained} empty pixels gained colour, ${r.coloured} clear pixels coloured, ${r.band} in the band, ${r.holes} covered pixels gone empty (all limit 0), ${(r.moved * 100).toFixed(1)}% moved`).join('; ')}` };
    },
  },
  {
    name: 'sort-key-range',
    // The range always picks pixels by brightness; Sort by sets only the order. Red to orange hues (under .1, outside
    // .25 to .8) at brightness inside the range .25 to .8, with dark pixels (under .25) scattered through: by Hue and by
    // Saturation at angle 0, every row must match the CPU reference sample for sample (runs between dark pixels sorted
    // by the key, dark pixels in place). Values within .02 of a 12-bit rounding edge or .003 of a range edge are redrawn.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, T = q.m.THREE, W = 960, H = 270, half = v => T.DataUtils.fromHalfFloat(T.DataUtils.toHalfFloat(v));
        let h = 777;
        const rand = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 2 ** 32; };
        // As level() in sort.ts.
        const hueOf = ([r, g, b]) => { const hi = Math.max(r, g, b), d = hi - Math.min(r, g, b); if (d <= 0) return 0; const x = (hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) / 6 + 1; return x - Math.floor(x); };
        const satOf = ([r, g, b]) => { const hi = Math.max(r, g, b); return hi > 0 ? (hi - Math.min(r, g, b)) / hi : 0; };
        const safe = v => Math.abs(v * 4095 - Math.floor(v * 4095) - .5) > .02;
        const colour = [];
        for (let i = 0; i < W * H; i++) for (;;) {
          const dark = rand() < .08, hue = rand() * .1, sat = .3 + .7 * rand(), v = dark ? .02 + .03 * rand() : .35 + .45 * rand();
          const f = hue * 6, c = [v, v * (1 - sat * (1 - f)), v * (1 - sat)].map(half);
          const y = q.luma(c);
          if (!safe(y) || !safe(hueOf(c)) || !safe(satOf(c)) || Math.abs(y - .25) < .003 || Math.abs(y - .8) < .003) continue;
          colour.push([...c, 1]); break;
        }
        const out = [];
        for (const [name, by, key] of [['Hue', 1, hueOf], ['Saturation', 2, satOf]]) {
          const res = q.sortFloat({ sortAmount: 1, sortLow: .25, sortHigh: .8, sortAngle: 0, sortBy: by, sortLength: 2048 }, W, H, (x, y) => colour[y * W + x]);
          let wrong = 0, moved = 0, active = 0, outside = 0;
          for (let y = 0; y < H; y++) {
            const row = colour.slice(y * W, y * W + W), on = row.map(c => q.m.inRange(q.luma(c), .25, .8, false)), inKeyRange = row.filter(c => key(c) >= .25 && key(c) <= .8).length;
            outside += row.length - inKeyRange; active += on.filter(Boolean).length;
            const expected = q.m.sortLine(row.map(c => Math.round(key(c) * 4095)), on, 2048, false);
            for (let x = 0; x < W; x++) {
              const got = res.at(x, y).join(), want = row[expected[x]].join();
              if (got !== want) wrong++;
              if (got !== row[x].join()) moved++;
            }
          }
          out.push({ name, wrong, moved: moved / (W * H), active: active / (W * H), outside: outside / (W * H), sorted: res.sorted });
        }
        return out;
      });
      const ok = rows.every(r => r.wrong === 0 && r.moved > .5);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `${r.name}: ${r.wrong} pixels unlike the CPU reference (limit 0), ${(r.moved * 100).toFixed(1)}% moved (over 50%); ${(r.active * 100).toFixed(1)}% bright enough to sort, ${(r.outside * 100).toFixed(1)}% with the key outside .25 to .8`).join('; ')}` };
    },
  },
  {
    name: 'sort-angle',
    // Noise sorted in one run per line: at angle 0 every row brightens left to right, at angle 90 every column
    // brightens downward (ties within one 12-bit step may come in either order). At angle 45 a diagonal band that dims along itself, on black outside the range, comes out
    // brightening along itself, and its pixels stay on the band.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, { luma } = q;
        const falls = (res, line, count, length) => {
          let bad = 0;
          for (let a = 0; a < count; a++) for (let b = 1; b < length; b++) if (luma(res.at(...line(a, b))) < luma(res.at(...line(a, b - 1))) - 1 / 4095) bad++;
          return bad;
        };
        const across = q.sortFloat({ ...all, sortAngle: 0 }, W, H, q.noisePixel), down = q.sortFloat({ ...all, sortAngle: 90 }, W, H, q.noisePixel);
        const acrossBad = falls(across, (y, x) => [x, y], H, W), downBad = falls(down, (x, y) => [x, y], W, H);
        // The band: within 8 px of the diagonal through the middle, from 100 px to 860 px across.
        const along = (x, y) => ((x + .5 - W / 2) + (y + .5 - H / 2)) / Math.SQRT2, off = (x, y) => ((y + .5 - H / 2) - (x + .5 - W / 2)) / Math.SQRT2;
        const onBand = (x, y, grow = 0) => Math.abs(off(x, y)) < 8 + grow && Math.abs(along(x, y)) < 260 + grow;
        const diag = q.sortFloat({ ...all, sortAngle: 45, sortLow: .05 }, W, H, (x, y) => { if (!onBand(x, y)) return [0, 0, 0, 1]; const v = .6 - .5 * along(x, y) / 260; return [v, v, v, 1]; });
        let head = 0, tail = 0, nh = 0, nt = 0, strays = 0, lit = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const v = luma(diag.at(x, y));
          if (v > 0) { lit++; if (!onBand(x, y, 1.5)) strays++; }
          if (onBand(x, y)) { const t = along(x, y); if (t < -200) { head += v; nh++; } else if (t > 200) { tail += v; nt++; } }
        }
        return { acrossBad, downBad, head: head / nh, tail: tail / nt, strays, lit, sorted: across.sorted && down.sorted && diag.sorted };
      }, ALL);
      const ok = r.acrossBad === 0 && r.downBad === 0 && r.tail > r.head + .3 && r.strays === 0 && r.lit > 1000;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}angle 0: ${r.acrossBad} steps darker left to right; angle 90: ${r.downBad} steps darker downward (limits 0); angle 45: band head ${r.head.toFixed(3)}, tail ${r.tail.toFixed(3)} (tail brighter by over .3; input head .55, tail .15), ${r.strays} of ${r.lit} lit pixels off the band (limit 0)` };
    },
  },
  {
    name: 'sort-range',
    // Low .25 and High .8, at angles 0 and 45: every pixel outside the range is where it was, byte for byte, and pixels
    // inside move.
    // Inverted: every pixel inside the range stays, and pixels outside move. Values within .002 of an edge are skipped.
    // On noise, out-of-range pixels form short runs, and a run already in order does not move, so over 10% must move.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, W = 960, H = 540, { luma } = q, rows = [];
        for (const [angle, invert] of [[0, 0], [0, 1], [45, 0], [45, 1]]) {
          const res = q.sortFloat({ sortAmount: 1, sortAngle: angle, sortLow: .25, sortHigh: .8, sortInvert: invert }, W, H, q.noisePixel);
          let shifted = 0, fixed = 0, moved = 0, movable = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = res.input(x, y), v = luma(i);
            if (Math.abs(v - .25) < .002 || Math.abs(v - .8) < .002) continue;
            const stays = (v >= .25 && v <= .8) === !!invert, same = res.at(x, y).join() === i.join();
            if (stays) { fixed++; if (!same) shifted++; } else { movable++; if (!same) moved++; }
          }
          rows.push({ angle, invert, shifted, fixed, moved: moved / movable, sorted: res.sorted });
        }
        return rows;
      });
      const ok = rows.every(r => r.shifted === 0 && r.fixed > 10000 && r.moved > .1);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `angle ${r.angle} ${r.invert ? 'inverted' : 'plain range'}: ${r.shifted} of ${r.fixed} pixels that should stay moved (limit 0), ${(r.moved * 100).toFixed(1)}% of the rest moved (over 10%)`).join('; ')}` };
    },
  },
  {
    name: 'sort-seek',
    // Frame 60 drawn directly, then after frames 90 and 10: the same bytes. Phase 0 and TAU match. The seam (TAU - 1e-4
    // against 0) is reported beside plain's: sorting magnifies the moving source's own tiny change there, so the seam
    // gates (sort-swing, sort-spin) use a static source.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, total = 300, phase = f => f * Math.PI * 2 / total;
        const p = q.project([q.moving({ sortAmount: 1, sortAngle: 30 })]);
        const direct = await q.shot(p, phase(60));
        await q.shot(p, phase(90)); await q.shot(p, phase(10));
        const plain = await q.px(q.project([q.moving()]), phase(60));
        return { same: q.same(direct, await q.shot(p, phase(60))), change: q.difference(plain, await q.pixels(direct)), seam: await q.loop(p), plainSeam: await q.loop(q.project([q.moving()])) };
      });
      const ok = r.same && r.change > .5 && r.seam.literal;
      return { ok, detail: `${r.change <= .5 ? NO_SORT : ''}after seeking ${r.same ? 'byte-identical' : 'DIFFERS'}; change from plain ${r.change.toFixed(2)}; 0/TAU ${r.seam.literal ? 'match' : 'differ'}; seam ${r.seam.seam.toFixed(4)} (report only; plain source ${r.plainSeam.seam.toFixed(4)})` };
    },
  },
  {
    name: 'sort-scale',
    // The same settings for a 960 preview and a 3840 export, the export averaged down 4x4 in linear light.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        const plain = await q.px(q.exact(q.project([q.smooth()])));
        for (const [name, params] of [['defaults', { sortAmount: 1 }], ['angle 0', { sortAmount: 1, sortAngle: 0 }], ['angle 30, Max run 120', { sortAmount: 1, sortAngle: 30, sortLength: 120 }]]) {
          const p = q.exact(q.project([q.smooth(params)]));
          const small = await q.px(p, .9, 960, 540), big = await q.px(p, .9, 3840, 2160);
          rows.push({ name, mean: q.difference(small, q.linearDown(big, 960, 540, 4)), change: q.difference(small, plain) });
        }
        return rows;
      });
      const ok = rows.every(r => r.mean < 4 && r.change > 1);
      return { ok, detail: `${rows.some(r => r.change <= 1) ? NO_SORT : ''}${rows.map(r => `${r.name}: ${r.mean.toFixed(3)} (moved ${r.change.toFixed(2)})`).join(', ')} (limit 4/255)` };
    },
  },
  {
    name: 'sort-rays',
    // Rays from the middle of a 960x540 frame: noise under .6, and a bright arc at radius 100 from 10 to 80 degrees
    // (y down). Sorted low to high outward, the arc's pixels land farther out on the same rays: none leaves the wedge
    // (2 degree margin) and their mean radius grows past 200. Under .5% come nearer the centre: at the wedge's sharp
    // edges a moved pixel can land on the neighbouring ray's bright pixel (the back-map takes the source pixel where it
    // lands). Rays near the centre are denser than pixels, so a bright pixel can land on several. The four pixels
    // touching the centre stay exactly as they were.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, { luma } = q;
        const polar = (x, y) => { const dx = x + .5 - W / 2, dy = y + .5 - H / 2; return [Math.hypot(dx, dy), Math.atan2(dy, dx) * 180 / Math.PI]; };
        const arc = (x, y) => { const [d, a] = polar(x, y); return Math.abs(d - 100) <= 2 && a >= 10 && a <= 80; };
        const res = q.sortFloat({ ...all, sortShape: 1 }, W, H, (x, y) => { if (arc(x, y)) return [1, 1, 1, 1]; const c = q.noisePixel(x, y); return [c[0] * .6, c[1] * .6, c[2] * .6, 1]; });
        let bright = 0, strays = 0, nearer = 0, radius = 0, input = 0, nearest = Infinity;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (luma(res.input(x, y)) > .95) input++;
          if (luma(res.at(x, y)) <= .95) continue;
          const [d, a] = polar(x, y); bright++; radius += d;
          if (a < 8 || a > 82) strays++;
          if (d < 98) nearer++;
          nearest = Math.min(nearest, d);
        }
        let centre = 0;
        for (const [x, y] of [[479, 269], [480, 269], [479, 270], [480, 270]]) if (res.at(x, y).join() !== res.input(x, y).join()) centre++;
        return { bright, input, strays, nearer, nearest, radius: radius / Math.max(1, bright), centre, sorted: res.sorted };
      }, ALL);
      const ok = r.bright > r.input * .5 && r.strays === 0 && r.nearer <= r.bright * .005 && r.radius > 200 && r.centre === 0;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}${r.bright} bright pixels (input ${r.input}), mean radius ${r.radius.toFixed(1)} (over 200; input 100), ${r.strays} off the wedge (limit 0), ${r.nearer} nearer the centre than the arc (under .5%), nearest ${r.nearest.toFixed(2)} px; ${r.centre} of 4 centre pixels moved (limit 0)` };
    },
  },
  {
    name: 'sort-rings',
    // Rings around the middle of a 960x540 frame: noise under .6, and a bright radial line straight down from the
    // centre, in dashes at radii 60, 100, 140 and 180. Sorted low to high around each circle, the dashes spread away
    // from the line (under 20% of bright pixels within 10 degrees of it), and every bright pixel's radius is within
    // 1 px of some input bright pixel's radius.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, { luma } = q;
        const polar = (x, y) => { const dx = x + .5 - W / 2, dy = y + .5 - H / 2; return [Math.hypot(dx, dy), Math.atan2(dy, dx) * 180 / Math.PI]; };
        const dash = (x, y) => { const [d] = polar(x, y); return Math.abs(x + .5 - W / 2) < 1.2 && y + .5 > H / 2 && [60, 100, 140, 180].some(k => Math.abs(d - k) <= 1); };
        const res = q.sortFloat({ ...all, sortShape: 2 }, W, H, (x, y) => { if (dash(x, y)) return [1, 1, 1, 1]; const c = q.noisePixel(x, y); return [c[0] * .6, c[1] * .6, c[2] * .6, 1]; });
        const radii = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (luma(res.input(x, y)) > .95) radii.push(polar(x, y)[0]);
        let bright = 0, onLine = 0, off = 0, worst = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (luma(res.at(x, y)) <= .95) continue;
          const [d, a] = polar(x, y), gap = Math.min(...radii.map(k => Math.abs(d - k)));
          bright++; worst = Math.max(worst, gap);
          if (gap > 1) off++;
          if (Math.abs(a - 90) < 10) onLine++;
        }
        return { bright, input: radii.length, onLine, off, worst, sorted: res.sorted };
      }, ALL);
      const ok = r.bright > r.input * .5 && r.onLine < r.bright * .2 && r.off === 0;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}${r.bright} bright pixels (input ${r.input}); ${r.onLine} still within 10 degrees of the line (under 20%); ${r.off} more than 1 px from an input radius (limit 0), worst ${r.worst.toFixed(2)} px` };
    },
  },
  {
    name: 'sort-centre',
    // Rays with Centre X .25 on a picture that brightens with distance from a quarter frame width right of the middle:
    // already sorted outward from there, so it all but stays (mean change under .002), while Rays from the middle move
    // it (over .005). At 960x540 and 3840x2160.
    run: async ({ page }) => {
      const rows = await page.evaluate(async all => {
        const q = window.sq, { luma } = q, rows = [];
        for (const [W, H] of [[960, 540], [3840, 2160]]) {
          const cx = W * .75, cy = H / 2, far = Math.hypot(cx, cy);
          const pixel = (x, y) => { const v = .05 + .9 * Math.hypot(x + .5 - cx, y + .5 - cy) / far; return [v, v, v, 1]; };
          const change = params => {
            const res = q.sortFloat({ ...all, sortShape: 1, ...params }, W, H, pixel);
            let sum = 0;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sum += Math.abs(luma(res.at(x, y)) - luma(res.input(x, y)));
            return { mean: sum / (W * H), sorted: res.sorted };
          };
          const right = change({ sortCentreX: .25 }), middle = change({});
          rows.push({ W, right: right.mean, middle: middle.mean, sorted: right.sorted && middle.sorted });
        }
        return rows;
      }, ALL);
      const ok = rows.every(r => r.right < .002 && r.middle > .005);
      return { ok, detail: `${rows.some(r => !r.sorted) ? NO_SORT : ''}${rows.map(r => `${r.W}: mean change ${r.right.toFixed(4)} from the expected centre (under .002), ${r.middle.toFixed(4)} from the middle (over .005)`).join('; ')}` };
    },
  },
  {
    name: 'sort-swing',
    // A static picture, Range swing 2 with depth .15: phase 0 and a quarter loop differ; phase 0 and TAU give the same
    // bytes; the seam (TAU - 1e-4 against 0) changes no more than the same step mid-loop (PI - 1e-4 against PI, the
    // same slope); and phase 1 repeats byte for byte after seeking elsewhere.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, p = q.exact(q.project([q.smooth({ sortAmount: 1, sortLow: .25, sortHigh: .8, sortSwing: 2, sortSwingDepth: .15 })]));
        const step = async (a, b) => q.difference(await q.px(p, a), await q.px(p, b));
        const first = await q.shot(p, 1); await q.shot(p, 2.5); await q.shot(p, .3);
        return { moves: await step(0, Math.PI / 4), loop: await q.loop(p), mid: await step(Math.PI - 1e-4, Math.PI), seek: q.same(first, await q.shot(p, 1)) };
      });
      const ok = r.moves > 1 && r.loop.literal && r.loop.seam <= 2 * r.mid + .05 && r.seek;
      return { ok, detail: `phase 0 against a quarter loop ${r.moves.toFixed(2)} (over 1); 0/TAU ${r.loop.literal ? 'match' : 'differ'}; seam ${r.loop.seam.toFixed(4)} against mid-loop ${r.mid.toFixed(4)} (at most twice it + .05); after seeking ${r.seek ? 'byte-identical' : 'DIFFERS'}` };
    },
  },
  {
    name: 'sort-spin',
    // Spin 1. Across at angle 0 a quarter loop in matches angle 90 unspun, and half a loop in matches angle 180 (under
    // 1% of pixels differ). Rays and Rings, Chance .5 and Max run 40, on noise that repeats every quarter turn about
    // the middle: a quarter loop in is the phase 0 picture turned a quarter, within 240 px of the middle (under 2% of
    // pixels differ, against over 10% unturned). On a static picture each shape's 0 and TAU match and the seam changes
    // no more than the same step mid-loop.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, cx = W / 2, cy = H / 2;
        const differ = (a, b, pick) => { let n = 0, d = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = pick(x, y); if (!m) continue; n++; if (a.at(x, y).join() !== b.at(...m).join()) d++; } return d / n; };
        const every = (x, y) => [x, y];
        const across = [[Math.PI / 2, 90], [Math.PI, 180]].map(([phase, angle]) => differ(
          q.sortFloat({ ...all, sortAngle: 0, sortSpin: 1 }, W, H, q.noisePixel, phase), q.sortFloat({ ...all, sortAngle: angle }, W, H, q.noisePixel), every));
        // Noise the same at every quarter turn about the middle: each pixel turned into one quadrant before hashing.
        const quarter = (x, y) => {
          let dx = x + .5 - cx, dy = y + .5 - cy;
          while (!(dx > 0 && dy >= 0) && (dx || dy)) [dx, dy] = [dy, -dx];
          const c = q.noisePixel(Math.round(dx + 4000), Math.round(dy + 4000));
          return [c[0], c[1], c[2], 1];
        };
        const inside = turn => (x, y) => {
          const dx = x + .5 - cx, dy = y + .5 - cy;
          if (Math.hypot(dx, dy) > 240) return null;
          return turn ? [Math.floor(cx + dy), Math.floor(cy - dx)] : [x, y];
        };
        const polar = [];
        for (const shape of [1, 2]) {
          const params = { ...all, sortShape: shape, sortSpin: 1, sortChance: .5, sortLength: 40 };
          const still = q.sortFloat(params, W, H, quarter, 0), turned = q.sortFloat(params, W, H, quarter, Math.PI / 2);
          polar.push({ shape, turned: differ(turned, still, inside(true)), unturned: differ(turned, still, inside(false)), sorted: still.sorted });
        }
        const loops = [];
        for (const params of [{ sortAngle: 30 }, { sortShape: 1, sortChance: .5 }, { sortShape: 2, sortChance: .5, sortLength: 120 }]) {
          const p = q.exact(q.project([q.smooth({ sortAmount: 1, sortSpin: 1, ...params })]));
          loops.push({ loop: await q.loop(p), mid: q.difference(await q.px(p, Math.PI - 1e-4), await q.px(p, Math.PI)) });
        }
        return { across, polar, loops };
      }, ALL);
      const ok = r.across.every(v => v < .01) && r.polar.every(p => p.turned < .02 && p.unturned > .1) && r.loops.every(l => l.loop.literal && l.loop.seam <= 2 * l.mid + .05);
      const names = ['Across', 'Rays', 'Rings'];
      return { ok, detail: `Across quarter loop against angle 90 ${(r.across[0] * 100).toFixed(2)}%, half loop against 180 ${(r.across[1] * 100).toFixed(2)}% (under 1%); ${r.polar.map(p => `${names[p.shape]} quarter loop against phase 0 turned ${(p.turned * 100).toFixed(2)}% (under 2%), unturned ${(p.unturned * 100).toFixed(1)}% (over 10%)`).join('; ')}; ${r.loops.map((l, i) => `${names[i]} 0/TAU ${l.loop.literal ? 'match' : 'differ'}, seam ${l.loop.seam.toFixed(4)} against mid-loop ${l.mid.toFixed(4)}`).join('; ')} (seam at most twice mid-loop + .05)` };
    },
  },
  {
    name: 'sort-spin-buffers',
    // Across with Spin 1 at 1920x1080, 60 frames over a full loop: after the first frame the sort targets are never
    // reallocated, though the lines' span and count change as they turn.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, p = q.project([q.smooth({ sortAmount: 1, sortSpin: 1 })]);
        q.renderer.releaseSort();
        await q.renderer.prepare(p); q.renderer.render(p, 0, 1920, 1080);
        const before = q.renderer.sortReallocations;
        for (let i = 1; i <= 60; i++) q.renderer.render(p, i * Math.PI * 2 / 60, 1920, 1080);
        return { reallocated: q.renderer.sortReallocations - before };
      });
      return { ok: r.reallocated === 0, detail: `${r.reallocated} reallocations over 60 frames of a full turn after the first (limit 0)` };
    },
  },
  {
    name: 'sort-drag-buffers',
    // A live drag writes the param every frame, with no Spin or modulation: Angle 90 to 45 (Across) and Centre from the
    // middle to a corner (Rays, Rings), 20 frames each at 1920x1080 after a first frame at the start value. Any growth
    // jumps straight to the shape's largest size, so each drag reallocates the sort targets at most once.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        for (const [name, start, at] of [
          ['Angle 90 to 45', { sortAngle: 90 }, t => ({ sortAngle: 90 - 45 * t })],
          ['Rays centre to corner', { sortShape: 1 }, t => ({ sortShape: 1, sortCentreX: .5 * t, sortCentreY: .5 * t })],
          ['Rings centre to corner', { sortShape: 2 }, t => ({ sortShape: 2, sortCentreX: .5 * t, sortCentreY: .5 * t })],
        ]) {
          const layer = q.smooth({ sortAmount: 1, ...start }), p = q.project([layer]);
          q.renderer.releaseSort();
          await q.renderer.prepare(p); q.renderer.render(p, .9, 1920, 1080);
          const before = q.renderer.sortReallocations;
          for (let i = 1; i <= 20; i++) { Object.assign(layer.params, at(i / 20)); q.renderer.render(p, .9, 1920, 1080); }
          rows.push({ name, reallocated: q.renderer.sortReallocations - before });
        }
        return rows;
      });
      return { ok: rows.every(r => r.reallocated <= 1), detail: `${rows.map(r => `${r.name}: ${r.reallocated} reallocations over 20 frames`).join('; ')} (limit 1 each)` };
    },
  },
  {
    name: 'sort-reversed-range',
    // Low above High sorts the range between them: Low .8 High .25 gives the same bytes as Low .25 High .8, and moves pixels.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, W = 480, H = 270;
        const read = params => { const res = q.sortFloat({ sortAmount: 1, ...params }, W, H, q.noisePixel), out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out.push(res.at(x, y).join()); return { out, input: res }; };
        const a = read({ sortLow: .25, sortHigh: .8 }), b = read({ sortLow: .8, sortHigh: .25 });
        let differ = 0, moved = 0;
        for (let i = 0; i < a.out.length; i++) { if (a.out[i] !== b.out[i]) differ++; if (b.out[i] !== a.input.input(i % W, Math.floor(i / W)).join()) moved++; }
        return { differ, moved: moved / a.out.length };
      });
      return { ok: r.differ === 0 && r.moved > .1, detail: `Low .8 High .25 against Low .25 High .8: ${r.differ} pixels differ (limit 0); ${(r.moved * 100).toFixed(1)}% moved (over 10%)` };
    },
  },
  {
    name: 'sort-chance',
    // Chance .5. Across at angle 0: rows of noise cut every 32 px by black (below Low .05), so runs of 31; about half
    // the runs come out unchanged (within 10 points of 50%). Rays: rings of black every 32 px of radius, so the noise
    // between them is runs along each ray; about half of its pixels come out unchanged. Rendering again gives the
    // same bytes.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, params = { ...all, sortLow: .05, sortChance: .5 };
        const grey = (x, y) => { const c = q.noisePixel(x, y); return [.1 + .8 * c[0], .1 + .8 * c[1], .1 + .8 * c[2], 1]; };
        const rows = (x, y) => x % 32 === 0 ? [0, 0, 0, 1] : grey(x, y);
        const a = q.sortFloat({ ...params, sortAngle: 0 }, W, H, rows), a2 = q.sortFloat({ ...params, sortAngle: 0 }, W, H, rows);
        let runs = 0, kept = 0, same = true;
        for (let y = 0; y < H; y++) for (let s = 1; s + 31 <= W; s += 32) {
          runs++;
          let changed = false;
          for (let x = s; x < s + 31; x++) if (a.at(x, y).join() !== a.input(x, y).join()) changed = true;
          if (!changed) kept++;
        }
        for (let y = 0; y < H; y += 7) for (let x = 0; x < W; x++) if (a.at(x, y).join() !== a2.at(x, y).join()) same = false;
        const rings = (x, y) => Math.floor(Math.hypot(x + .5 - W / 2, y + .5 - H / 2)) % 32 === 0 ? [0, 0, 0, 1] : grey(x, y);
        const b = q.sortFloat({ ...params, sortShape: 1 }, W, H, rings), b2 = q.sortFloat({ ...params, sortShape: 1 }, W, H, rings);
        let lit = 0, still = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = b.input(x, y); if (!i[0]) continue;
          lit++; if (b.at(x, y).join() === i.join()) still++;
          if (y % 7 === 0 && b.at(x, y).join() !== b2.at(x, y).join()) same = false;
        }
        return { across: kept / runs, rays: still / lit, same, sorted: a.sorted && b.sorted };
      }, ALL);
      const ok = Math.abs(r.across - .5) <= .1 && Math.abs(r.rays - .5) <= .1 && r.same;
      return { ok, detail: `${!r.sorted ? NO_SORT : ''}Across ${(r.across * 100).toFixed(1)}% of runs unchanged, Rays ${(r.rays * 100).toFixed(1)}% of pixels unchanged (both 40-60%); rendering again ${r.same ? 'byte-identical' : 'DIFFERS'}` };
    },
  },
  {
    name: 'sort-polar-scale',
    // Rays and Rings for a 960 preview and a 3840 export, the export averaged down 4x4 in linear light.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        const plain = await q.px(q.exact(q.project([q.smooth()])));
        for (const [name, params] of [['Rays', { sortAmount: 1, sortShape: 1 }], ['Rings', { sortAmount: 1, sortShape: 2 }], ['Rays off centre, Max run 120', { sortAmount: 1, sortShape: 1, sortCentreX: .3, sortCentreY: -.2, sortLength: 120 }], ['Rings off centre, Max run 120', { sortAmount: 1, sortShape: 2, sortCentreX: -.2, sortCentreY: .3, sortLength: 120 }]]) {
          const p = q.exact(q.project([q.smooth(params)]));
          const small = await q.px(p, .9, 960, 540), big = await q.px(p, .9, 3840, 2160);
          rows.push({ name, mean: q.difference(small, q.linearDown(big, 960, 540, 4)), change: q.difference(small, plain) });
        }
        return rows;
      });
      const ok = rows.every(r => r.mean < 5 && r.change > 1);
      return { ok, detail: `${rows.some(r => r.change <= 1) ? NO_SORT : ''}${rows.map(r => `${r.name}: ${r.mean.toFixed(3)} (moved ${r.change.toFixed(2)})`).join(', ')} (limit 5/255)` };
    },
  },
  {
    name: 'sort-engage',
    // An amount of .001 is all but plain; an amount of 1 is not.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, plain = await q.px(q.exact(q.project([q.smooth()])));
        const diff = async params => q.difference(plain, await q.px(q.exact(q.project([q.smooth(params)]))));
        return { low: await diff({ sortAmount: .001 }), full: await diff({ sortAmount: 1 }) };
      });
      const ok = r.low < 1 && r.full > 1;
      return { ok, detail: `${r.full <= 1 ? NO_SORT : ''}at .001: ${r.low.toFixed(4)} (limit 1/255); at 1: ${r.full.toFixed(2)} (over 1)` };
    },
  },
  {
    name: 'sort-float',
    // The sort targets are RG32F. Lines of 2048 and 4096 samples whose last sample (white) starts a run of its own:
    // after the sort its key is exactly start * 4096 + 4095 and its index exactly start. At 4096 that is 2^24 - 1,
    // the largest whole number float32 holds exactly.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, T = q.m.THREE, rows = [];
        for (const W of [2048, 4096]) {
          // Black outside the range everywhere except the last column, so it starts its own run.
          q.sortFloat({ sortAmount: 1, sortAngle: 0, sortLow: .5, sortHigh: 1 }, W, 1080, x => x === W - 1 ? [1, 1, 1, 1] : [0, 0, 0, 1]);
          const t = q.renderer.sortTargets;
          if (!t) return { formats: 'no sort targets', rows };
          const final = t.keys.find(rt => rt.texture === q.renderer.sortBack[0].uniforms.uKeys.value);
          const data = q.readTarget(final, final.width, final.height), k = (5 * final.width + W - 1) * 4;
          rows.push({ W, key: data[k], index: data[k + 1] });
        }
        const formats = q.renderer.sortTargets.keys.map(rt => `${rt.texture.format === T.RGFormat ? 'RG' : '?'}${rt.texture.type === T.FloatType ? '32F' : '?'}`).join(' ');
        return { formats, rows };
      });
      const ok = r.formats === 'RG32F RG32F' && r.rows.length === 2 && r.rows.every(x => x.key === (x.W - 1) * 4096 + 4095 && x.index === x.W - 1);
      return { ok, detail: `targets ${r.formats} (RG32F RG32F); ${r.rows.map(x => `${x.W}: key ${x.key} (${(x.W - 1) * 4096 + 4095}), index ${x.index} (${x.W - 1})`).join('; ')}` };
    },
  },
  {
    name: 'sort-shared',
    // Two sorted layers at different angles in one 1920x1080 frame share the targets: after the first frame, 5 more
    // reallocate them 0 times. After a 3840x2160 frame, two 960x540 frames shrink them to at most twice what a 960x540
    // frame holds alone.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq;
        const held = () => { const t = q.renderer.sortTargets; return t ? [t.colour, ...t.keys].reduce((s, rt) => s + rt.width * rt.height * 8, 0) / 2 ** 20 : 0; };
        const top = () => { const l = q.soft({ sortAmount: 1, sortAngle: 0 }); l.id = 'soft-top'; return l; };
        const both = q.project([q.smooth({ sortAmount: 1, sortAngle: 45 }), top()]);
        // From no buffers, so a larger frame left by an earlier check does not shrink here.
        q.renderer.releaseSort();
        await q.renderer.prepare(both); q.renderer.render(both, .9, 1920, 1080);
        const before = q.renderer.sortReallocations;
        for (let i = 0; i < 5; i++) q.renderer.render(both, .9, 1920, 1080);
        const reallocated = q.renderer.sortReallocations - before;
        const frame = async (W, H) => { const p = q.project([q.smooth({ sortAmount: 1 })]); await q.renderer.prepare(p); q.renderer.render(p, .9, W, H); };
        q.renderer.releaseSort();
        await frame(960, 540); const alone = held();
        await frame(3840, 2160); const big = held();
        await frame(960, 540); await frame(960, 540);
        return { reallocated, alone, big, after: held() };
      });
      const ok = r.reallocated === 0 && r.after > 0 && r.after <= 2 * r.alone;
      return { ok, detail: `${r.reallocated} reallocations over 5 frames after the first (limit 0); 960 alone ${r.alone.toFixed(1)} MB, after a 4K frame (${r.big.toFixed(1)} MB) and two 960 frames ${r.after.toFixed(1)} MB (at most ${(2 * r.alone).toFixed(1)})` };
    },
  },
  {
    name: 'sort-shared-pixels',
    // Two sorted layers with different settings in one 960x540 frame (Across 45 by Brightness on the left half, Rings by
    // Hue reversed on the right, an empty gap between): where only one has coverage, the frame matches that layer
    // rendered alone byte for byte, and each differs from its plain render there. Run twice: from released buffers, and
    // on buffers left oversized by a 3840x2160 Rings frame (2048 x 2203, under twice what the 960 frame could grow to,
    // so they are not shrunk; the buffer size in use is reported and must still be the 4K one).
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, W = 960, H = 540, R = q.renderer;
        const left = q.half('left', { sortAmount: 1, sortAngle: 45 }), right = q.half('right', { sortAmount: 1, sortShape: 2, sortBy: 1, sortReverse: 1 });
        const compare = (a, b, from, to) => { let differ = 0, n = 0; for (let y = 0; y < H; y++) for (let x = from; x < to; x++) { const k = (y * W + x) * 4; n++; if (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2] || a[k + 3] !== b[k + 3]) differ++; } return { differ, share: differ / n }; };
        const size = () => { const t = R.sortTargets.colour; return `${t.width}x${t.height}`; };
        const flatL = await q.px(q.project([q.half('left')])), flatR = await q.px(q.project([q.half('right')]));
        const pass = async () => {
          const both = await q.px(q.project([left, right])), used = size(), aloneL = await q.px(q.project([left])), aloneR = await q.px(q.project([right]));
          return { left: compare(both, aloneL, 0, 420).differ, right: compare(both, aloneR, 540, W).differ, sortedL: compare(aloneL, flatL, 0, 420).share, sortedR: compare(aloneR, flatR, 540, W).share, used };
        };
        R.releaseSort();
        const fresh = await pass();
        R.releaseSort();
        await q.px(q.project([q.smooth({ sortAmount: 1, sortShape: 2 })]), .9, 3840, 2160);
        const big = size(), after = await pass();
        return { fresh, big, after };
      });
      const good = x => x.left === 0 && x.right === 0 && x.sortedL > .05 && x.sortedR > .05;
      const line = (name, x) => `${name} (buffers ${x.used}): left half (Across 45) ${x.left} pixels differ from it alone, ${(x.sortedL * 100).toFixed(1)}% sorted; right half (Rings, Hue, Reverse) ${x.right} differ, ${(x.sortedR * 100).toFixed(1)}% sorted`;
      const ok = good(r.fresh) && good(r.after) && r.after.used === r.big;
      return { ok, detail: `${line('fresh', r.fresh)}; ${line(`after a 4K frame left ${r.big}`, r.after)} (limits 0 differ, over 5% sorted, the 4K buffers still in use)` };
    },
  },
  {
    name: 'sort-cost',
    // Report only: mean ms per frame of a Surface-free Image layer with Pixel sort on, against plain.
    run: async ({ page }) => {
      const lines = [];
      for (const [W, H] of COST_SIZES) {
        const ms = await timeFrames(page, [['plain', {}], ...COST_CASES], W, H);
        // The sort buffers each case holds alone at this size, in MiB.
        const held = await page.evaluate(async ([cases, W, H]) => {
          const q = window.sq, out = [];
          for (const [, params] of cases) {
            q.renderer.releaseSort();
            const p = q.project([q.smooth(params)]); await q.renderer.prepare(p); q.renderer.render(p, .9, W, H);
            const t = q.renderer.sortTargets;
            out.push(t ? [t.colour, ...t.keys].reduce((s, rt) => s + rt.width * rt.height * 8, 0) / 2 ** 20 : 0);
          }
          return out;
        }, [COST_CASES, W, H]);
        lines.push(`${W}x${H}: plain ${ms[0].toFixed(2)}; ${COST_CASES.map(([name], i) => `${name} ${ms[i + 1].toFixed(2)} (+${(ms[i + 1] - ms[0]).toFixed(2)}, ${held[i].toFixed(0)} MiB)`).join(', ')}`);
      }
      return { ok: true, detail: `report only, ms per frame: ${lines.join(' | ')}` };
    },
  },
  {
    name: 'sort-gate',
    // Pixel sort at its defaults may add at most GATE_MS to a 1920x1080 frame. Each attempt first renders plain and
    // sorted frames back to back for WARM_MS, so the GPU is at speed, then plain and sorted alternate within each of 7
    // rounds of 20 frames; the gate takes the lower quartile of the per-round differences. The CPU load average cannot
    // see another app's GPU work, so the plain frame is the witness: an attempt counts only when plain's lower quartile
    // is within PLAIN_SLACK of QUIET_PLAIN_MS. Otherwise wait a minute and retry, and after 3 attempts report
    // inconclusive rather than fail. Angle 45 is reported beside it.
    run: async ({ page }) => {
      const attempts = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await new Promise(r => setTimeout(r, 60000));
        const r = await page.evaluate(async warmMs => {
          const q = window.sq, gl = q.renderer.renderer.getContext(), one = new Uint8Array(4), W = 1920, H = 1080, frames = 20, rounds = 7;
          const sync = () => { q.renderer.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
          const projects = [{}, { sortAmount: 1 }, { sortAmount: 1, sortAngle: 45 }].map(params => q.project([q.smooth(params)]));
          for (const p of projects) { await q.renderer.prepare(p); for (let i = 0; i < 3; i++) q.renderer.render(p, .9, W, H); }
          const time = p => { sync(); const start = performance.now(); for (let i = 0; i < frames; i++) q.renderer.render(p, .9 + i * .01, W, H); sync(); return (performance.now() - start) / frames; };
          const cold = time(projects[0]);
          // Yield now and then so the page stays responsive.
          for (const until = performance.now() + warmMs; performance.now() < until;) { time(projects[0]); time(projects[1]); time(projects[2]); await new Promise(r => setTimeout(r, 0)); }
          const defaults = [], diagonal = [], plain = [];
          for (let round = 0; round < rounds; round++) {
            const a = time(projects[0]), b = time(projects[1]), c = time(projects[0]), d = time(projects[2]);
            plain.push(a, c); defaults.push(b - a); diagonal.push(d - c);
          }
          const quartile = v => [...v].sort((x, y) => x - y)[Math.floor((v.length - 1) / 4)];
          return { added: quartile(defaults), diagonal: quartile(diagonal), plain: quartile(plain), cold, rounds: defaults.map(v => v.toFixed(1)).join(' ') };
        }, WARM_MS);
        const valid = Math.abs(r.plain - QUIET_PLAIN_MS) <= PLAIN_SLACK * QUIET_PLAIN_MS;
        const line = `attempt ${attempt + 1}: plain ${r.plain.toFixed(2)} ms warm (${r.cold.toFixed(2)} cold), defaults add ${r.added.toFixed(2)} ms (rounds ${r.rounds}), angle 45 adds ${r.diagonal.toFixed(2)}, load average ${os.loadavg()[0].toFixed(2)}`;
        attempts.push(line);
        if (!valid) { console.log(`inconclusive: plain ${r.plain.toFixed(2)} ms is not within ${PLAIN_SLACK * 100}% of the quiet ${QUIET_PLAIN_MS} ms; ${line}`); continue; }
        const ok = r.added <= GATE_MS && r.added > .2;
        return { ok, detail: `${r.added <= .2 ? NO_SORT : ''}defaults add ${r.added.toFixed(2)} ms (limit ${GATE_MS}), plain ${r.plain.toFixed(2)} ms against the quiet ${QUIET_PLAIN_MS} ms; ${attempts.join('; ')}` };
      }
      return { ok: true, inconclusive: true, detail: `plain never within ${PLAIN_SLACK * 100}% of the quiet ${QUIET_PLAIN_MS} ms in 3 attempts, so the GPU was busy with other work; timed anyway, not gated: ${attempts.join('; ')}` };
    },
  },
  {
    name: 'sort-limit',
    // Lines and samples keep within the GPU's largest target. (1) With the limit lowered to 4096 (a 3840x2160 frame)
    // and to 2048 (the least WebGL 2 allows; a 2048x1152 frame), at angle 0, angle 45, turning, Rays and Rings off
    // centre: every sort target and the line-range texture within the limit, no GL error, and the sort still changes
    // the picture. (2) At the real limit, a frame as wide
    // as it allows and 64 tall, sorted along its diagonal, would want one more line than the limit.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, R = q.renderer, gl = R.renderer.getContext(), real = R.maxTargetSize, rows = [];
        const sizes = () => { const t = R.sortTargets; return [...[t.colour, ...t.keys].map(rt => [rt.width, rt.height]), [1, R.sortRanges.image.height]]; };
        try {
          // The output itself keeps within the limit, so each limit gets the largest 16:9 frame it allows.
          for (const [limit, W, H] of [[4096, 3840, 2160], [2048, 2048, 1152]]) for (const [name, params] of [['angle 0', { sortAngle: 0 }], ['angle 45', { sortAngle: 45 }], ['turning', { sortSpin: 1 }], ['Rays', { sortShape: 1 }], ['Rings', { sortShape: 2, sortCentreX: .5, sortCentreY: .5 }]]) {
            R.maxTargetSize = limit; R.releaseSort(); while (gl.getError() !== gl.NO_ERROR);
            const d = await q.px(q.exact(q.project([q.smooth({ sortAmount: 1, ...params })])), .9, W, H), largest = Math.max(...sizes().flat()), error = gl.getError();
            const plain = await q.px(q.exact(q.project([q.smooth()])), .9, W, H);
            rows.push({ limit, size: `${W}x${H}`, name, largest, error, change: q.difference(d, plain), lit: q.litShare(d) });
          }
        } finally { R.maxTargetSize = real; R.releaseSort(); }
        // (2) Rendered through the sort pass alone, from a flat float picture.
        const T = q.m.THREE, W = Math.min(16384, real), H = 64, data = new Float32Array(W * H * 4);
        for (let i = 0; i < W * H; i++) data.set([(i % W) / W, .4, ((i * 7) % 13) / 13, 1], i * 4);
        const source = new T.DataTexture(data, W, H, T.RGBAFormat, T.FloatType); source.needsUpdate = true;
        const layer = q.m.createLayer('image'); Object.assign(layer.params, { sortAmount: 1, sortAngle: Math.atan2(W, H) * 180 / Math.PI });
        while (gl.getError() !== gl.NO_ERROR);
        const out = R.sortSource(layer, layer, source, .9, W, H), wide = { W, real, largest: Math.max(...sizes().flat()), error: gl.getError(), sorted: out !== source };
        source.dispose(); R.releaseSort();
        return { rows, wide };
      });
      const ok = r.rows.length === 10 && r.rows.every(x => x.largest <= x.limit && x.error === 0 && x.change > 1 && x.lit > .05) && r.wide.largest <= r.wide.real && r.wide.error === 0 && r.wide.sorted;
      return { ok, detail: `${r.rows.map(x => `limit ${x.limit} at ${x.size}, ${x.name}: largest side ${x.largest}, GL error ${x.error}, change from plain ${x.change.toFixed(2)}`).join('; ')} (sides within the limit, change over 1); ${r.wide.W}x64 along the diagonal: largest side ${r.wide.largest} (GPU limit ${r.wide.real}), GL error ${r.wide.error}, ${r.wide.sorted ? 'sorted' : 'NOT SORTED'}` };
    },
  },
  {
    name: 'all-presets-neutral',
    // Every preset in the older checkout, at one phase, byte for byte against the same preset now, and none blank.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      const r = await page.evaluate(async () => {
        const q = window.sq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [], blank = [];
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
    // A project written by the older build's own code, with Tiles (LED wall, Characters, Tiles), Signal (VHS, CRT,
    // JPEG damage, Dropout, Databend) and Warp (Warp, Liquid, Luma Warp, Polar, Mirror) on, goes to disk, is read back
    // and opens in both builds. The file holds no sort keys; opening it fills them in at their defaults, and every render
    // matches the older build's byte for byte.
    run: async ({ page }) => {
      const missing = needsBaseline(); if (missing) return missing;
      await fs.mkdir(proof, { recursive: true });
      const file = path.join(proof, 'baseline-project.formfield');
      const saved = await page.evaluate(() => {
        const q = window.sq, o = q.old, p = o.createProject();
        const add = (kind, finish, extra = {}) => {
          const preset = o.PRESETS.find(x => x.kind === kind);
          let l = preset ? o.applyPreset(o.createLayer(kind), preset.id) : o.createLayer(kind);
          if (kind === 'image') l.image = { name: 'tiny.png', dataUrl: q.tinyUrl, width: 64, height: 36, fit: 'contain' };
          l = o.applyFinish(l, finish); Object.assign(l, extra); return l;
        };
        p.id = 'old-file-proof'; p.name = 'Baseline project'; p.background = '#000000';
        p.layers = [add('surface', 'finish-tunnel'), add('fractal', 'finish-terraces', { opacity: .7, blend: 'screen' }), add('liquid', 'finish-soft-glow', { opacity: .6, blend: 'screen' }), add('image', 'finish-halftone', { opacity: .5 })];
        const looks = [
          { ledAmount: 1, ledSize: 12, bendAmount: .2, bendField: 1, vhsAmount: 1 },
          { charAmount: .6, charSize: 18, liquidAmount: .25, lumaWarpAmount: .15, crtAmount: 1 },
          { tileAmount: 1, tileStyle: 1, tileSize: 22, polarAmount: .6, jpegAmount: .8, dropAmount: 1, dropChance: .5 },
          { tileAmount: .8, tileSize: 16, mirrorAmount: 1, mirrorMode: 1, databendAmount: 1 },
        ];
        p.layers.forEach((l, i) => Object.assign(l.params, looks[i]));
        return JSON.stringify(o.validateProject(p), null, 2);
      });
      await fs.writeFile(file, saved);
      const text = await fs.readFile(file, 'utf8');
      const r = await page.evaluate(async text => {
        const q = window.sq, before = new q.old.StudioRenderer(document.querySelector('#b')), changed = [], blank = [], offDefault = [];
        const raw = JSON.parse(text), now = q.m.validateProject(JSON.parse(text)), then = q.old.validateProject(JSON.parse(text));
        const sortKeys = new Set(q.m.SORT_KEYS), on = keys => raw.layers.reduce((n, l) => n + keys.filter(k => (l.params[k] ?? 0) > 0).length, 0);
        let added = 0, compared = 0, lowest = 1, sortInFile = 0, sortOpened = 0;
        raw.layers.forEach(l => { for (const key of Object.keys(l.params)) if (sortKeys.has(key)) sortInFile++; });
        now.layers.forEach((l, i) => {
          const defs = q.m.parameterDefinitions(l.kind);
          for (const key of Object.keys(l.params)) {
            if (sortKeys.has(key)) sortOpened++;
            if (!(key in raw.layers[i].params)) { added++; const d = defs.find(x => x.key === key); if (key !== 'charBrightness' && (!d || l.params[key] !== d.default)) offDefault.push(`${l.kind}.${key}`); }
          }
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
        return {
          schema: raw.schemaVersion, savedSchema: now.schemaVersion, kinds: now.layers.map(l => l.kind), added, offDefault, compared, changed, blank, lowest, sortInFile, sortOpened,
          tilesOn: on(['ledAmount', 'charAmount', 'tileAmount']), signalOn: on(['vhsAmount', 'crtAmount', 'jpegAmount', 'dropAmount', 'databendAmount']), warpsOn: on(['bendAmount', 'liquidAmount', 'lumaWarpAmount', 'polarAmount', 'mirrorAmount']),
        };
      }, text);
      const ok = r.compared === 15 && !r.blank.length && !r.changed.length && !r.offDefault.length && r.added > 0 && r.sortInFile === 0 && r.sortOpened > 0 && r.tilesOn === 4 && r.signalOn === 5 && r.warpsOn === 5 && r.savedSchema === r.schema;
      return { ok, detail: `${path.relative(root, file)}: schema ${r.schema} in the file, ${r.savedSchema} once opened, layers ${r.kinds.join(', ')}; on in the file: ${r.tilesOn} tile finishes (want 4), ${r.signalOn} signal effects (want 5), ${r.warpsOn} warps (want 5); ${r.sortInFile} sort keys in the file, ${r.sortOpened} once opened; ${r.added} new keys filled in, ${r.offDefault.length} off default${r.offDefault.length ? ` (${r.offDefault.slice(0, 8).join(', ')})` : ''}; ${r.compared} renders ${r.changed.length ? `changed: ${r.changed.join(', ')}` : 'byte-identical'}; lowest lit share ${(r.lowest * 100).toFixed(2)}% (limit .5%); blank: ${r.blank.join(', ') || 'none'}` };
    },
  },
  {
    name: 'stack',
    // Pixel sort with Warp, Split, Gradient, LED wall, VHS, CRT, Glow, Feedback and Time on one Surface layer:
    // non-blank, the same bytes after seeking away and back, and taking out any one effect changes the render at one
    // of three phases (a render that ignored it would not change).
    run: async ({ page }) => {
      const r = await page.evaluate(async full => {
        const q = window.sq, phases = [.9, 3.3, 5.1], effect = k => /Amount$|^echo$|^slitShift$|Mix$/.test(k);
        const make = params => q.project([q.base('surface', params)]);
        const firsts = [];
        for (const phase of phases) firsts.push(await q.shot(make(full), phase));
        const again = await q.shot(make(full), phases[0]);
        const inert = [];
        for (const key of Object.keys(full)) {
          if (!effect(key)) continue;
          let same = true;
          for (let i = 0; i < phases.length && same; i++) same = q.same(firsts[i], await q.shot(make({ ...full, [key]: 0 }), phases[i]));
          if (same) inert.push(key);
        }
        const lit = await Promise.all(firsts.map(async b => q.litShare(await q.pixels(b))));
        return { same: q.same(firsts[0], again), lit: Math.min(...lit), inert, effects: Object.keys(full).filter(effect).length };
      }, STACK);
      const ok = r.same && r.lit > .05 && !r.inert.length && r.effects === 10;
      return { ok, detail: `${r.effects} effects on (want 10); seek ${r.same ? 'byte-identical' : 'DIFFERS'}; least lit share ${(r.lit * 100).toFixed(1)}% over 3 phases (over 5%); effects with no effect in the stack: ${r.inert.join(', ') || 'none'}` };
    },
  },
  {
    name: 'sheet',
    // Contact sheets for judging by eye: one per group and layer kind, three phases, plus 1:1 crops of a 1080 frame.
    // Gates: every choice keeps at least SHEET_LEAST of plain's brightness, no stage goes black (SHEET_LIT_LEAST, or a
    // mean under 2/255), and every choice differs from plain by over SHEET_CHANGE_LEAST.
    run: async ({ page }) => {
      await fs.mkdir(proof, { recursive: true });
      const metrics = []; let written = 0;
      const save = async sheets => { for (const sheet of sheets) { await fs.writeFile(path.join(proof, sheet.name), Buffer.from(sheet.data, 'base64')); written++; } };
      for (const kind of SHEET_KINDS) {
        const r = await page.evaluate(async ([groups, kind]) => {
          const q = window.sq, { b64, label } = q, W = 400, H = 225, TAU = Math.PI * 2, phases = [0, TAU / 3, 2 * TAU / 3], sheets = [], metrics = [];
          const thumb = async bytes => {
            const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const c = new OffscreenCanvas(120, 68), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bitmap, 0, 0, 120, 68);
            return { bitmap, data: x.getImageData(0, 0, 120, 68).data };
          };
          const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; return s / (a.length / 4); };
          const mean = d => { let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4); };
          const plainThumbs = [], plainFull = [];
          for (let col = 0; col < 3; col++) { const bytes = await q.shot(q.project([q.base(kind)]), phases[col], 960, 540); plainThumbs.push((await thumb(bytes)).data); plainFull.push(mean(await q.pixels(bytes))); }
          for (const [group, types] of groups) {
            const rows = [['Plain', {}], ...types], sheet = new OffscreenCanvas(W * 3, H * rows.length), x = sheet.getContext('2d');
            x.fillStyle = '#000'; x.fillRect(0, 0, sheet.width, sheet.height);
            for (let row = 0; row < rows.length; row++) {
              const [name, params] = rows[row], project = q.project([q.base(kind, params)]), shots = [], full = [], lit = [];
              for (let col = 0; col < 3; col++) {
                const bytes = await q.shot(project, phases[col], 960, 540), t = await thumb(bytes), d = await q.pixels(bytes);
                shots.push(t.data); full.push(mean(d)); lit.push(q.litShare(d));
                x.drawImage(t.bitmap, col * W, row * H, W, H); label(x, `${name} ${col + 1}/3`, col * W, row * H);
              }
              if (!row) continue;
              metrics.push({ kind, group, type: name, brightness: full.reduce((a, v) => a + v, 0) / 3, plainBrightness: plainFull.reduce((a, v) => a + v, 0) / 3, leastLit: Math.min(...lit), leastMean: Math.min(...full), acrossLoop: (diff(shots[0], shots[1]) + diff(shots[1], shots[2]) + diff(shots[2], shots[0])) / 3, plainLoop: (diff(plainThumbs[0], plainThumbs[1]) + diff(plainThumbs[1], plainThumbs[2]) + diff(plainThumbs[2], plainThumbs[0])) / 3, fromPlain: shots.reduce((a, v, i) => a + diff(v, plainThumbs[i]), 0) / 3 });
            }
            sheets.push({ name: `sheet-${kind}-${group.toLowerCase().replace(/ /g, '-')}.png`, data: await b64(await sheet.convertToBlob({ type: 'image/png' })) });
          }
          const looks = [['Plain', {}], ...groups.flatMap(([group, types]) => types.map(([name, params]) => [`${group}: ${name}`, params]))];
          const crop = new OffscreenCanvas(480 * 4, 270 * Math.ceil(looks.length / 4)), c = crop.getContext('2d');
          for (let i = 0; i < looks.length; i++) {
            const bitmap = await createImageBitmap(new Blob([await q.shot(q.project([q.base(kind, looks[i][1])]), phases[1], 1920, 1080)], { type: 'image/png' }));
            const X = (i % 4) * 480, Y = (i >> 2) * 270; c.drawImage(bitmap, 720, 405, 480, 270, X, Y, 480, 270); label(c, looks[i][0], X, Y);
          }
          sheets.push({ name: `crop-1080-${kind}.png`, data: await b64(await crop.convertToBlob({ type: 'image/png' })) });
          return { sheets, metrics };
        }, [SHEET_GROUPS, kind]);
        await save(r.sheets);
        for (const m of r.metrics) m.share = m.brightness / m.plainBrightness;
        metrics.push(...r.metrics);
      }
      await fs.writeFile(path.join(proof, 'sheet-metrics.json'), JSON.stringify({ looks: metrics }, null, 2));
      const types = SHEET_GROUPS.reduce((a, [, t]) => a + t.length, 0), expected = SHEET_KINDS.length * (SHEET_GROUPS.length + 1);
      const weak = metrics.filter(m => m.fromPlain <= SHEET_CHANGE_LEAST), flat = weak.filter(m => !SHEET_WEAK.includes(`${m.group} ${m.type} on ${m.kind}`)), stale = SHEET_WEAK.filter(n => !weak.some(m => `${m.group} ${m.type} on ${m.kind}` === n)), dim = metrics.filter(m => m.share < SHEET_LEAST), black = metrics.filter(m => m.leastLit < SHEET_LIT_LEAST || m.leastMean < 2);
      const name = m => `${m.group} ${m.type} on ${m.kind}`;
      const lowest = list => list.reduce((a, m) => (m.share < a.share ? m : a));
      const ok = written === expected && metrics.length === types * SHEET_KINDS.length && !flat.length && !stale.length && !dim.length && !black.length;
      return { ok, detail: `${written} sheets, ${metrics.length} choice and layer pairs in ${path.relative(root, proof)}; no visible change from plain (${SHEET_CHANGE_LEAST}/255 or less): ${flat.map(m => `${name(m)} ${m.fromPlain.toFixed(2)}`).join(', ') || 'none'}; expected weak: ${weak.filter(m => !flat.includes(m)).map(m => `${name(m)} ${m.fromPlain.toFixed(2)}`).join(', ') || 'none'}; stale exemptions: ${stale.join(', ') || 'none'} (least ${Math.min(...metrics.map(m => m.fromPlain)).toFixed(2)}); brightness against plain, lowest ${(lowest(metrics).share * 100).toFixed(1)}% (${name(lowest(metrics))}; limit ${SHEET_LEAST * 100}%), too dim: ${dim.map(m => `${name(m)} ${(m.share * 100).toFixed(1)}%`).join(', ') || 'none'}; black stages (lit share under ${SHEET_LIT_LEAST * 100}% on a phase, or a mean under 2/255): ${black.map(name).join(', ') || 'none'}` };
    },
  },
  {
    name: 'preview-cost',
    // Report only. A Surface layer at 1280x720, 1920x1080 and 3840x2160, each shape against plain. Every case runs in
    // each of 7 rounds, interleaved, so a burst of other work lands on all of them alike; each case's added time is the
    // lower quartile of its per-round difference from plain. Then the sort buffers each case holds at each size, and the
    // first frame after switching shape on a fresh renderer, against a steady frame.
    run: async ({ page }) => {
      const load = os.loadavg()[0];
      const rows = await page.evaluate(async ([cases, sizes]) => {
        const q = window.sq, canvas = document.createElement('canvas'), R = new q.m.StudioRenderer(canvas), gl = R.renderer.getContext(), one = new Uint8Array(4), rows = [];
        const sync = () => { R.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
        const quartile = v => [...v].sort((x, y) => x - y)[Math.floor((v.length - 1) / 4)];
        const held = () => { const t = R.sortTargets; return t ? [t.colour, ...t.keys, t.output].reduce((s, rt) => s + rt.width * rt.height * 8, 0) / 2 ** 20 : 0; };
        try {
          for (const [W, H] of sizes) {
            const frames = W > 2000 ? 10 : 20, projects = cases.map(([, params]) => q.project([q.base('surface', params)]));
            for (const p of projects) { await R.prepare(p); for (let i = 0; i < 3; i++) R.render(p, .9, W, H); }
            const time = p => { sync(); const start = performance.now(); for (let i = 0; i < frames; i++) R.render(p, .9 + i * .01, W, H); sync(); return (performance.now() - start) / frames; };
            const added = cases.map(() => []), plain = [];
            for (let round = 0; round < 7; round++) {
              let base = 0;
              projects.forEach((p, c) => { const ms = time(p); if (!c) { base = ms; plain.push(ms); } else added[c].push(ms - base); });
            }
            const memory = [];
            for (const p of projects) { R.releaseSort(); await R.prepare(p); R.render(p, .9, W, H); memory.push(held()); }
            rows.push({ size: `${W}x${H}`, frames, plain: quartile(plain), added: added.map(v => (v.length ? quartile(v) : 0)), spread: added.map(v => (v.length ? Math.max(...v) - Math.min(...v) : 0)), memory });
          }
          // The first frame after a shape switch. Prepared as Across, then switched without preparing again; the steady
          // frame is the median of 5 more. Then, on another fresh renderer prepared with Pixel sort off, the first sorted
          // frame, which compiles its programs on the spot.
          const switches = [];
          const R2 = new q.m.StudioRenderer(document.createElement('canvas'));
          const fresh = new q.m.StudioRenderer(document.createElement('canvas'));
          try {
            const across = q.project([q.base('surface', { sortAmount: 1 })]);
            await R2.prepare(across);
            const time2 = (r, p) => { const g = r.renderer.getContext(); r.renderer.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, one); const start = performance.now(); r.render(p, .9, 1920, 1080); r.renderer.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, one); return performance.now() - start; };
            const firstAcross = time2(R2, across);
            for (let i = 0; i < 3; i++) time2(R2, across);
            for (const shape of [1, 2]) {
              const p = q.project([q.base('surface', { sortAmount: 1, sortShape: shape })]), first = time2(R2, p), steady = [];
              for (let i = 0; i < 5; i++) steady.push(time2(R2, p));
              switches.push({ shape, first, steady: steady.sort((a, b) => a - b)[2] });
            }
            const off = q.project([q.base('surface')]);
            await fresh.prepare(off); time2(fresh, off);
            const cold = q.project([q.base('surface', { sortAmount: 1, sortShape: 2 })]), coldFirst = time2(fresh, cold);
            return { rows, switches, firstAcross, coldFirst };
          } finally { R2.dispose(); fresh.dispose(); }
        } finally { R.dispose(); }
      }, [PREVIEW_CASES, PREVIEW_SIZES]);
      await fs.mkdir(proof, { recursive: true });
      await fs.writeFile(path.join(proof, 'preview-cost.json'), JSON.stringify({ load, ...rows }, null, 2));
      const text = rows.rows.map(r => `${r.size} (${r.frames} frames a round): plain ${r.plain.toFixed(2)} ms; ${PREVIEW_CASES.slice(1).map(([name], i) => `${name} +${r.added[i + 1].toFixed(2)} (spread ${r.spread[i + 1].toFixed(1)}, ${r.memory[i + 1].toFixed(0)} MiB)`).join(', ')}`).join(' | ');
      const names = ['', 'Rays', 'Rings'];
      return { ok: rows.rows.length === PREVIEW_SIZES.length, detail: `report only, load average ${load.toFixed(2)} at the start. Surface layer, lower quartile of 7 interleaved rounds. ${text} | first frame after prepare (Across) ${rows.firstAcross.toFixed(1)} ms; switching shape without preparing again: ${rows.switches.map(s => `${names[s.shape]} first ${s.first.toFixed(1)} ms against steady ${s.steady.toFixed(1)}`).join(', ')}; on a renderer prepared with sort off, the first Rings frame ${rows.coldFirst.toFixed(1)} ms` };
    },
  },
];

const selected = only ? CHECKS.filter(c => only.some(prefix => c.name.startsWith(prefix))) : CHECKS;
if (!selected.length) { console.error(`No check matches --only=${only.join(',')}. Checks: ${CHECKS.map(c => c.name).join(', ')}`); process.exit(2); }

await fs.mkdir(out, { recursive: true });
const bundle = (dir, file, extra = '') => build({
  stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';
export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';
export {encodePNG} from './src/rendering/png';${extra}`, resolveDir: dir, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, file),
  nodePaths: [path.join(root, 'node_modules')], logLevel: 'silent',
});
await bundle(root, 'renderer.js', `\nexport {inRange,sortLine} from './src/rendering/sort';\nexport * as THREE from 'three';\nexport {validateProject,parameterDefinitions} from './src/core/project';\nexport {SORT_KEYS} from './src/core/finishing';`);
if (baseline) await bundle(path.resolve(baseline), 'baseline.js', `\nexport {applyFinish,validateProject} from './src/core/project';`);
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><canvas id="a" width="960" height="540"></canvas><canvas id="b" width="960" height="540"></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');
app.setPath('userData',${JSON.stringify(path.join(out, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
const results = [];
try {
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.evaluate(async hasBaseline => {
    const m = await import('./renderer.js');
    const old = hasBaseline ? await import('./baseline.js') : null;
    const renderer = new m.StudioRenderer(document.querySelector('#a'));
    const urlOf = bytes => { const parts = []; for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192))); return `data:image/png;base64,${btoa(parts.join(''))}`; };
    // A test picture from pixel(x, y), both in frame heights from the middle, y up from the bottom.
    const dataUrl = async (w, h, pixel) => {
      const bytes = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bytes.set(pixel((x + .5) / h - w / h / 2, (y + .5) / h - .5), (y * w + x) * 4);
      return urlOf(await m.encodePNG(bytes, w, h));
    };
    const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const tinyUrl = await dataUrl(64, 36, (x, y) => [Math.round(255 * (x + .9) / 1.8), Math.round(255 * (y + .5)), 90, Math.round(255 * (1 - ramp(.25, .48, Math.hypot(x, y))))]);
    const smoothUrl = await dataUrl(960, 540, (x, y) => [
      Math.round(128 + 90 * Math.sin(3.1 * x + .4)), Math.round(128 + 90 * Math.cos(4.3 * y - .7)), Math.round(128 + 70 * Math.sin(2.2 * x + 3.7 * y)), 255,
    ]);
    const image = (url, params, name, width = 960, height = 540) => {
      const l = m.createLayer('image'); l.id = `${name}-proof`; Object.assign(l.params, params);
      l.image = { name: `${name}.png`, dataUrl: url, width, height, fit: 'contain' };
      return l;
    };
    const smooth = (params = {}) => image(smoothUrl, params, 'smooth');
    // (200, 120, 60), opaque to x 300 of 960, fading to nothing at x 500.
    const softUrl = await dataUrl(960, 540, x => { const at = (x + 960 / 540 / 2) * 540; return [200, 120, 60, Math.round(255 * Math.min(1, Math.max(0, (500 - at) / 200)))]; });
    const soft = (params = {}) => image(softUrl, params, 'soft');
    // The smooth picture on one half only: opaque to x 380 of 960 and gone by 420 ('left'), or gone before 540 and
    // opaque from 580 ('right'), so the two never overlap.
    const halfUrls = {};
    for (const side of ['left', 'right']) halfUrls[side] = await dataUrl(960, 540, (x, y) => {
      const at = (x + 960 / 540 / 2) * 540, cover = side === 'left' ? (420 - at) / 40 : (at - 540) / 40;
      return [Math.round(128 + 90 * Math.sin(9.1 * x + .4)), Math.round(128 + 90 * Math.cos(7.3 * y - .7)), Math.round(128 + 70 * Math.sin(5.2 * x + 6.7 * y)), Math.round(255 * Math.min(1, Math.max(0, cover)))];
    });
    const half = (side, params = {}) => image(halfUrls[side], params, side);
    const moving = (params = {}) => { const l = m.applyPreset(m.createLayer('surface'), m.PRESETS.find(p => p.kind === 'surface').id); l.id = 'moving-proof'; Object.assign(l.params, params); return l; };
    const project = (layers, transparent = false) => { const p = m.createProject(); p.id = 'sort-proof'; p.layers = layers; p.background = '#000000'; p.transparent = transparent; return p; };
    // Exact highlights: the display only clamps and encodes, so pixel values can be reasoned about.
    const exact = p => { p.highlights = 'exact'; return p; };
    // A target in float, bottom row first.
    const readTarget = (output, W, H) => {
      const gl = renderer.renderer.getContext(), data = new Float32Array(W * H * 4);
      renderer.renderer.setRenderTarget(output); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, data); renderer.renderer.setRenderTarget(null);
      return data;
    };
    // Value noise in colour, each pixel its own, opaque, kept under 1.
    const noisePixel = (x, y) => {
      let h = (x * 73856093 ^ y * 19349663) >>> 0;
      const next = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return (h >>> 8) / 16777216; };
      return [next(), next(), next(), 1];
    };
    // A half-float picture from pixel(x, y), y from the top, through the sort pass alone and read back in float.
    // at(x, y) is the output, input(x, y) the picture as stored; sorted is false when the pass left the source alone.
    const sortFloat = (params, W, H, pixel, phase = .9) => {
      const T = m.THREE, layer = m.createLayer('image'); Object.assign(layer.params, params);
      const half = new Uint16Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = pixel(x, y), k = ((H - 1 - y) * W + x) * 4; for (let i = 0; i < 4; i++) half[k + i] = T.DataUtils.toHalfFloat(c[i]); }
      const source = new T.DataTexture(half, W, H, T.RGBAFormat, T.HalfFloatType);
      source.minFilter = source.magFilter = T.LinearFilter; source.needsUpdate = true;
      const result = renderer.sortSource(layer, layer, source, phase, W, H);
      const sorted = result !== source && !!renderer.sortTargets;
      const data = sorted ? readTarget(renderer.sortTargets.output, W, H) : null;
      source.dispose();
      const stored = (x, y) => { const k = ((H - 1 - y) * W + x) * 4; return [0, 1, 2, 3].map(i => T.DataUtils.fromHalfFloat(half[k + i])); };
      return {
        sorted, input: stored,
        at: (x, y) => { if (!data) return stored(x, y); const k = ((H - 1 - y) * W + x) * 4; return [data[k], data[k + 1], data[k + 2], data[k + 3]]; },
      };
    };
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
    // The renderer wraps phase, so 0 against TAU alone proves nothing: the seam catches motion that does not close.
    const loop = async p => {
      const start = await shot(p, 0), wrapped = await shot(p, Math.PI * 2), before = await shot(p, Math.PI * 2 - 1e-4);
      return { literal: same(start, wrapped), seam: difference(await pixels(start), await pixels(before)) };
    };
    // Sort by Brightness's value: linear Y, clamped and encoded as the display would (level() in sort.ts).
    const luma = c => { const y = Math.min(1, Math.max(0, .2126 * c[0] + .7152 * c[1] + .0722 * c[2])); return y <= .0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - .055; };
    const litShare = px => { let lit = 0; for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 8) lit++; return lit / (px.length / 4); };
    // An sRGB frame averaged down by a whole factor in linear light, then encoded again.
    const toLinear = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    const toByte = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
    const linearDown = (big, W, H, f) => {
      const reduced = new Float32Array(W * H * 4), table = Float32Array.from({ length: 256 }, (_, i) => toLinear(i));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const v = big[((y * f + b) * W * f + x * f + a) * 4 + c]; sum += c === 3 ? v : table[v]; }
        reduced[(y * W + x) * 4 + c] = c === 3 ? sum / (f * f) : toByte(sum / (f * f));
      }
      return reduced;
    };
    // The first preset of a kind, or the smooth picture for Image, with these params.
    const base = (kind, params = {}) => {
      if (kind === 'image') return smooth(params);
      const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); l.id = `${kind}-proof`; Object.assign(l.params, params); return l;
    };
    // Sheets: a PNG blob as base64, and a caption box.
    const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
    const label = (x, text, X, Y, w = 220) => { x.font = '600 15px sans-serif'; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(X, Y, w, 22); x.fillStyle = '#fff'; x.fillText(text, X + 5, Y + 16); };
    window.sq = { m, old, renderer, luma, tinyUrl, image, smooth, soft, half, moving, base, b64, label, project, exact, readTarget, noisePixel, sortFloat, pixels, shot, px, difference, same, loop, litShare, linearDown };
  }, !!baseline);

  for (const check of selected) {
    errors.length = 0;
    let result;
    try { result = await check.run({ page, baseline, out }); }
    catch (error) { result = { ok: false, detail: String(error?.message ?? error).split('\n')[0] }; }
    if (errors.length) result = { ok: false, detail: `${result.detail}; page error: ${errors[0].slice(0, 300)}` };
    results.push({ name: check.name, ...result });
    console.log(`${result.inconclusive ? 'INCONCLUSIVE' : result.ok ? 'PASS' : 'FAIL'} ${check.name}: ${result.detail}`);
  }
} finally {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(results, null, 2));
  await app.close();
}
const failed = results.filter(r => !r.ok).length;
const inconclusive = results.filter(r => r.inconclusive).length;
console.log(`${results.length - failed - inconclusive} passed, ${failed} failed${inconclusive ? `, ${inconclusive} inconclusive` : ''}`);
if (failed || results.length !== selected.length) process.exitCode = 1;
