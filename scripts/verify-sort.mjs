// Real Electron/WebGL checks for Pixel sort.
// Run: node scripts/verify-sort.mjs --baseline=<checkout of the commit before it> [--only=neutral,sort-cpu,sort-whole,...]
// --only takes comma-separated name prefixes. Each check prints one PASS or FAIL line, and any failure makes the exit
// code non-zero. Output goes to work/sort.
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

const needsBaseline = () => baseline ? null : { ok: false, detail: 'needs --baseline=<checkout>' };
const NO_SORT = 'Pixel sort does not change the render. ';
// Every value sorts, in one run per line as long as the frame allows.
const ALL = { sortAmount: 1, sortLow: 0, sortHigh: 1, sortLength: 2048 };
const COST_SIZES = [[960, 540], [1920, 1080], [3840, 2160]];
const COST_CASES = [['defaults (angle 90)', { sortAmount: 1 }], ['angle 0', { sortAmount: 1, sortAngle: 0 }], ['angle 45', { sortAmount: 1, sortAngle: 45 }]];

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
        const luma = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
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
          while (Math.abs(v - Math.floor(v) - .5) < .02) { g = half(g + (g < .5 ? 1 : -1) / 1024); v = luma(r, g, b) * 4095; }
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
    name: 'sort-angle',
    // Noise sorted in one run per line: at angle 0 every row brightens left to right, at angle 90 every column
    // brightens downward (ties within one 12-bit step may come in either order). At angle 45 a diagonal band that dims along itself, on black outside the range, comes out
    // brightening along itself, and its pixels stay on the band.
    run: async ({ page }) => {
      const r = await page.evaluate(async all => {
        const q = window.sq, W = 960, H = 540, luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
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
        const q = window.sq, W = 960, H = 540, luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], rows = [];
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
    // against 0) is reported beside plain's: sorting magnifies the source's own tiny change there, and Task 3 gates it.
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
          const final = t.keys.find(rt => rt.texture === q.renderer.sortBack.uniforms.uKeys.value);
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
    name: 'sort-cost',
    // Report only: mean ms per frame of a Surface-free Image layer with Pixel sort on, against plain.
    run: async ({ page }) => {
      const lines = [];
      for (const [W, H] of COST_SIZES) {
        const ms = await timeFrames(page, [['plain', {}], ...COST_CASES], W, H);
        lines.push(`${W}x${H}: plain ${ms[0].toFixed(2)}; ${COST_CASES.map(([name], i) => `${name} ${ms[i + 1].toFixed(2)} (+${(ms[i + 1] - ms[0]).toFixed(2)})`).join(', ')}`);
      }
      return { ok: true, detail: `report only, ms per frame: ${lines.join(' | ')}` };
    },
  },
  {
    name: 'sort-gate',
    // Pixel sort at its defaults may add at most GATE_MS to a 1920x1080 frame. Plain and sorted alternate within each
    // of 7 rounds of 20 frames, each round gives a difference, and the gate takes the lower quartile, so a burst of other
    // GPU work in one round cannot fail it. A loaded machine (1-minute load average over 2) makes the timing
    // inconclusive: wait and retry twice, then report inconclusive rather than fail. Angle 45 is reported beside it.
    run: async ({ page }) => {
      const loads = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await new Promise(r => setTimeout(r, 60000));
        const load = os.loadavg()[0]; loads.push(load.toFixed(2));
        if (load > 2) { console.log(`inconclusive: machine loaded (load average ${load.toFixed(2)}), attempt ${attempt + 1} of 3`); continue; }
        const r = await page.evaluate(async () => {
          const q = window.sq, gl = q.renderer.renderer.getContext(), one = new Uint8Array(4), W = 1920, H = 1080, frames = 20, rounds = 7;
          const sync = () => { q.renderer.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
          const projects = [{}, { sortAmount: 1 }, { sortAmount: 1, sortAngle: 45 }].map(params => q.project([q.smooth(params)]));
          for (const p of projects) { await q.renderer.prepare(p); for (let i = 0; i < 3; i++) q.renderer.render(p, .9, W, H); }
          const time = p => { sync(); const start = performance.now(); for (let i = 0; i < frames; i++) q.renderer.render(p, .9 + i * .01, W, H); sync(); return (performance.now() - start) / frames; };
          const defaults = [], diagonal = [], plain = [];
          for (let round = 0; round < rounds; round++) {
            const a = time(projects[0]), b = time(projects[1]), c = time(projects[0]), d = time(projects[2]);
            plain.push(a); defaults.push(b - a); diagonal.push(d - c);
          }
          const quartile = v => [...v].sort((x, y) => x - y)[Math.floor((v.length - 1) / 4)];
          return { added: quartile(defaults), diagonal: quartile(diagonal), plain: quartile(plain), rounds: defaults.map(v => v.toFixed(1)).join(' ') };
        });
        const ok = r.added <= GATE_MS && r.added > .2;
        return { ok, detail: `${r.added <= .2 ? NO_SORT : ''}load average ${load.toFixed(2)}; defaults add ${r.added.toFixed(2)} ms, lower quartile of 7 rounds (${r.rounds}) (limit ${GATE_MS}); angle 45 adds ${r.diagonal.toFixed(2)} ms (report only); plain ${r.plain.toFixed(2)} ms` };
      }
      return { ok: true, inconclusive: true, detail: `machine loaded on 3 attempts a minute apart (load averages ${loads.join(', ')}, limit 2); not timed` };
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
await bundle(root, 'renderer.js', `\nexport {inRange,sortLine} from './src/rendering/sort';\nexport * as THREE from 'three';`);
if (baseline) await bundle(path.resolve(baseline), 'baseline.js');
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
    const sortFloat = (params, W, H, pixel) => {
      const T = m.THREE, layer = m.createLayer('image'); Object.assign(layer.params, params);
      const half = new Uint16Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = pixel(x, y), k = ((H - 1 - y) * W + x) * 4; for (let i = 0; i < 4; i++) half[k + i] = T.DataUtils.toHalfFloat(c[i]); }
      const source = new T.DataTexture(half, W, H, T.RGBAFormat, T.HalfFloatType);
      source.minFilter = source.magFilter = T.LinearFilter; source.needsUpdate = true;
      const result = renderer.sortSource(layer, layer, source, .9, W, H);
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
    window.sq = { m, old, renderer, tinyUrl, image, smooth, soft, moving, project, exact, readTarget, noisePixel, sortFloat, pixels, shot, px, difference, same, loop, litShare, linearDown };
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
