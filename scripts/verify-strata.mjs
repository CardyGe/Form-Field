// Real Electron/WebGL checks for Strata.
// Run: node scripts/verify-strata.mjs --baseline=<checkout of the commit before it> [--only=neutral,sum,...]
// --only takes comma-separated name prefixes. Each check prints one PASS or FAIL line; any failure makes the exit code
// non-zero. Output and sheets go to work/strata. To add a check, add an entry to CHECKS; code passed to page.evaluate
// reaches the page helpers through window.sq.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const baseline = option('baseline');
const only = option('only')?.split(',').map(s => s.trim()).filter(Boolean);
const out = path.join(root, 'work/strata');
/** The most Strata may add to a frame, ms, at 1920x1080 and 3840x2160. */
const GATE_MS = [4, 12];

const CHECKS = [
  {
    name: 'neutral',
    // Every control at its default: one preset of every kind, plus an Image layer, byte for byte against the older checkout.
    run: async ({ page }) => {
      if (!baseline) return { ok: false, detail: 'needs --baseline=<checkout>' };
      const r = await page.evaluate(async () => {
        const q = window.sq, before = new q.old.StudioRenderer(document.createElement('canvas')), changed = [];
        const kinds = [...new Set(q.old.PRESETS.map(p => p.kind)), 'image'];
        const make = (m, kind) => {
          const l = kind === 'image' ? m.createLayer('image') : m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id);
          if (kind === 'image') l.image = q.picture(q.headUrl);
          l.id = 'neutral'; const p = m.createProject(); p.id = 'neutral'; p.layers = [l]; p.background = '#000000'; return p;
        };
        for (const kind of kinds) {
          const now = make(q.m, kind), then = make(q.old, kind);
          await q.renderer.prepare(now); await before.prepare(then);
          if (!q.same(await q.renderer.exportPNG(now, .9, 640, 360), await before.exportPNG(then, .9, 640, 360))) changed.push(kind);
        }
        before.dispose();
        return { kinds: kinds.length, changed };
      });
      return { ok: !r.changed.length, detail: r.changed.length ? `changed: ${r.changed.join(', ')}` : `${r.kinds} kinds byte-identical` };
    },
  },
  {
    name: 'sum',
    // The GPU's running totals against strataSum over the same laid-out samples, on frames wide enough for three and
    // four passes, both shapes.
    run: async ({ page }) => {
      const rows = await page.evaluate(() => {
        const q = window.sq, rows = [];
        for (const [name, W, H, params] of [['Across 1080, angle 0', 1920, 1080, { strataAngle: 0 }], ['Across 1080, angle 90', 1920, 1080, {}], ['Rays 1080', 1920, 1080, { strataShape: 1 }], ['Across 4K, angle 0', 3840, 2160, { strataAngle: 0 }], ['Tiny 6x4', 6, 4, {}]]) {
          const r = q.pass(params, W, H, (x, y) => { const v = .5 + .5 * Math.sin(x * .013 + y * .031) * Math.cos(y * .007); return [v, v * .6, v * .3, 1]; });
          let worst = 0, most = 0;
          for (let j = 0; j < r.rays; j += Math.max(1, r.rays >> 5)) {
            const want = q.m.strataSum(Array.from({ length: r.samples }, (_, i) => r.laid[(j * r.samples + i) * 4]));
            for (let i = 0; i < r.samples; i++) { worst = Math.max(worst, Math.abs(want[i] - r.sum[(j * r.samples + i) * 4])); most = Math.max(most, want[i]); }
          }
          rows.push({ name, samples: r.samples, rays: r.rays, worst, most });
        }
        return rows;
      });
      // A hundredth of a line at the densest setting (640 lines a unit).
      return { ok: rows.every(r => r.worst * 640 < .01 && r.most > .05), detail: rows.map(r => `${r.name}: ${r.samples}x${r.rays}, worst ${(r.worst * 640).toExponential(1)} lines of ${(r.most * 640).toFixed(0)}`).join('; ') };
    },
  },
  {
    name: 'loop',
    // Any frame repeats after seeking away, and the last instant of the loop meets the first.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        for (const [name, params] of [['Across', { strataFlow: 37, strataColourFlow: -3 }], ['Rays', { strataShape: 1, strataFlow: -20 }]]) {
          const p = q.project([q.head({ strataAmount: 1, ...params })]);
          const a = await q.shot(p, 0), end = await q.shot(p, Math.PI * 2 - 1e-4), mid = await q.shot(p, 2), again = await q.shot(p, 0);
          rows.push({ name, repeat: q.same(a, again), seam: q.difference(await q.pixels(a), await q.pixels(end)), moves: q.difference(await q.pixels(a), await q.pixels(mid)) });
        }
        return rows;
      });
      return { ok: r.every(x => x.repeat && x.seam < .2 && x.moves > 1), detail: r.map(x => `${x.name}: seek ${x.repeat ? 'byte-identical' : 'DIFFERS'}, seam ${x.seam.toFixed(3)}/255, half-way change ${x.moves.toFixed(1)}/255`).join('; ') };
    },
  },
  {
    name: 'size',
    // 1080 and 4K averaged down show the picture 540 does, so exports match the preview. Low density, so 540 can resolve the lines.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        for (const shape of [0, 1]) {
          const p = q.project([q.head({ strataAmount: 1, strataShape: shape, strataDensity: .15, strataWidth: 5 })]);
          const small = await q.thumb(await q.shot(p, .9, 960, 540)), plain = await q.thumb(await q.shot(q.project([q.head()]), .9, 960, 540));
          rows.push({ shape, full: q.difference(small, await q.thumb(await q.shot(p, .9, 1920, 1080))), big: q.difference(small, await q.thumb(await q.shot(p, .9, 3840, 2160))), effect: q.difference(small, plain) });
        }
        return rows;
      });
      return { ok: r.every(x => x.full < 3 && x.big < 3 && x.effect > 8), detail: r.map(x => `${x.shape ? 'Rays' : 'Across'}: 1080 ${x.full.toFixed(2)}, 4K ${x.big.toFixed(2)} of 255 from 540 (plain differs by ${x.effect.toFixed(1)})`).join('; ') };
    },
  },
  {
    name: 'faults',
    // One infinite, one NaN and one negative pixel must not spoil the frame past themselves, and black stays empty.
    run: async ({ page }) => {
      const r = await page.evaluate(() => {
        const q = window.sq, W = 640, H = 360, clean = (x, y) => { const v = Math.max(0, 1 - Math.hypot(x - 320, y - 180) / 120); return [v, v, v, 1]; };
        const bad = new Map([[300 + 180 * W, Infinity], [340 + 170 * W, NaN], [320 + 200 * W, -5]]);
        const a = q.pass({}, W, H, clean).output, b = q.pass({}, W, H, (x, y) => { const v = bad.get(x + y * W); return v === undefined ? clean(x, y) : [v, v, v, 1]; }).output;
        const none = q.pass({}, W, H, () => [0, 0, 0, 1]).output;
        let broken = 0, off = 0, lit = 0;
        for (let i = 0; i < b.length; i++) { if (!Number.isFinite(b[i])) broken++; if (Math.abs(a[i] - b[i]) > .25) off++; if (i % 4 < 3) lit = Math.max(lit, none[i]); }
        return { broken, off: off / b.length, lit };
      });
      return { ok: r.broken === 0 && r.off < .05 && r.lit === 0, detail: `${r.broken} non-finite values, ${(r.off * 100).toFixed(2)}% of values moved over .25 (limit 5%), black frame peaks at ${r.lit}` };
    },
  },
  {
    name: 'noise',
    // An opaque dark background with compression noise stays empty at the defaults, both shapes.
    run: async ({ page }) => {
      const r = await page.evaluate(() => {
        const q = window.sq, rows = [];
        for (const top of [.03, .05, .06]) for (const shape of [0, 1]) {
          let h = 7; const noise = Array.from({ length: 640 * 360 }, () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const v = (h >>> 8) / 16777216 * top; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
          const o = q.pass({ strataShape: shape }, 640, 360, (x, y) => { const v = noise[y * 640 + x]; return [v, v, v, 1]; }).output;
          let lit = 0; for (let i = 0; i < o.length; i += 4) if (Math.max(o[i], o[i + 1], o[i + 2]) > .01) lit++;
          rows.push([top, shape, lit / (o.length / 4)]);
        }
        return rows;
      });
      return { ok: r.every(x => x[2] < .01), detail: r.map(x => `noise to ${x[0]} ${x[1] ? 'Rays' : 'Across'} ${(x[2] * 100).toFixed(1)}% lit`).join(', ') };
    },
  },
  {
    name: 'safety',
    // The cap reaches the picture: in a 1.875 s live loop, Flow 240 on Show draws what Flow 15 does.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, R = q.renderer;
        const draw = async (flow, sound) => { const p = q.project([q.head({ strataAmount: 1, strataFlow: flow, strataColourFlow: 0 })]); await R.prepare(p); R.render(p, 2, 640, 360, sound); const d = new Float32Array(640 * 360 * 4), gl = R.renderer.getContext(); R.renderer.setRenderTarget(R.strata.output); gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.FLOAT, d); R.renderer.setRenderTarget(null); return d; };
        const live = await draw(240, { signals: {}, now: 0, loop: 1.875 }), fifteen = await draw(15), loose = await draw(240);
        return { same: q.difference(live, fifteen), differs: q.difference(live, loose) };
      });
      return { ok: r.same < 1e-4 && r.differs > .001, detail: `live 240 against 15: ${r.same.toExponential(1)}; against the project's own 10 s loop: ${r.differs.toFixed(4)}` };
    },
  },
  {
    name: 'edge',
    // The centre of Rays crosses the frame's edge without a jump, though the layout changes there.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, at = async y => q.thumb(await q.shot(q.project([q.head({ strataAmount: 1, strataShape: 1, strataCentreY: y })])));
        return { crossing: q.difference(await at(-.499), await at(-.501)), inside: q.difference(await at(-.495), await at(-.497)) };
      });
      return { ok: r.crossing < r.inside * 2 + .5, detail: `crossing ${r.crossing.toFixed(2)}, the same step inside ${r.inside.toFixed(2)} of 255` };
    },
  },
  {
    name: 'ground',
    // Ground 1 keeps the layer's own cover; Ground 0 leaves the empty side of the frame clear for the layer below.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, below = () => { const l = q.head(); l.image = q.picture(q.greenUrl); l.id = 'below'; return l; };
        const corner = async ground => { const d = await q.pixels(await q.shot(q.project([below(), q.head({ strataAmount: 1, strataGround: ground })]))); const k = (270 * 960 + 20) * 4; return [d[k], d[k + 1], d[k + 2]]; };
        return { solid: await corner(1), clear: await corner(0) };
      });
      return { ok: Math.max(...r.solid) < 6 && r.clear[1] > 60, detail: `beside the head over green: Ground 1 rgb ${r.solid.join(',')}, Ground 0 rgb ${r.clear.join(',')}` };
    },
  },
  {
    name: 'finite',
    // The extremes of every control, on every shape, give finite light with alpha in 0..1 and stay premultiplied-sane.
    run: async ({ page }) => {
      const r = await page.evaluate(() => {
        const q = window.sq, defs = q.m.STRATA_PARAMETERS.filter(d => d.key !== 'strataAmount' && d.key !== 'strataShape'), wrong = []; let runs = 0;
        for (const shape of [0, 1]) for (const d of defs) for (const v of [d.min, d.max]) {
          const o = q.pass({ strataShape: shape, [d.key]: v }, 320, 180, (x, y) => { const c = Math.max(0, 1 - Math.hypot(x - 160, y - 90) / 70); return [c * 3, c, c * .5, 1]; }).output; runs++;
          for (let i = 0; i < o.length; i += 4) if (![0, 1, 2, 3].every(c => Number.isFinite(o[i + c]) && o[i + c] >= 0) || o[i + 3] > 1.001 || o[i] > 4) { wrong.push(`${d.key} ${v} shape ${shape}`); break; }
        }
        return { runs, wrong };
      });
      return { ok: !r.wrong.length, detail: `${r.runs} extremes; wrong: ${r.wrong.join(', ') || 'none'}` };
    },
  },
  {
    name: 'turning',
    // Turning, dragging the centre and changing shape never reallocate; a moment at zero keeps the buffers, a long rest frees them, and the shaders stay.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, R = q.renderer, p = q.project([q.head({ strataAmount: 1 })]), l = p.layers[0];
        await R.prepare(p); R.render(p, 0, 960, 540); const start = R.strata.reallocations, first = R.strata;
        for (let i = 0; i < 40; i++) { Object.assign(l.params, { strataShape: i % 2, strataAngle: i * 9 - 180, strataCentreX: i / 20 - 1, strataCentreY: Math.sin(i) }); R.render(p, i * .1, 960, 540); }
        const grown = R.strata.reallocations - start; l.params.strataAmount = 0; await R.prepare(p); R.render(p, 0, 960, 540);
        const between = first.output.width; await new Promise(done => setTimeout(done, 5300));
        const after = first.output.width; l.params.strataAmount = 1; R.render(p, 0, 960, 540);
        return { grown, freed: between === 960 && after === 1, kept: R.strata === first };
      });
      return { ok: r.grown === 0 && r.freed && r.kept, detail: `${r.grown} reallocations over 40 moves; buffers kept between hits and freed after 5 idle seconds with nothing drawn: ${r.freed}; shaders kept: ${r.kept}` };
    },
  },
  {
    name: 'kinds',
    // Every kind that takes it changes and stays lit; Graphic ignores it, and the Strata instrument already is it.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        for (const kind of [...new Set(q.m.PRESETS.map(p => p.kind))]) {
          const a = await q.pixels(await q.shot(q.project([q.base(kind)]), 2, 480, 270)), b = await q.pixels(await q.shot(q.project([q.base(kind, { strataAmount: 1 })]), 2, 480, 270));
          rows.push({ kind, change: q.difference(a, b), lit: q.litShare(b) });
        }
        return rows;
      });
      const bad = r.filter(x => x.kind === 'graphic' || x.kind === 'strata' ? x.change > 0 : x.change < .5 || x.lit < .01);
      return { ok: !bad.length, detail: r.map(x => `${x.kind} ${x.change.toFixed(1)}/${(x.lit * 100).toFixed(0)}%`).join(', ') + `; failing: ${bad.map(x => x.kind).join(', ') || 'none'}` };
    },
  },
  {
    name: 'cost',
    // Added time over the plain frame: the median of five interleaved rounds.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, R = q.renderer, gl = R.renderer.getContext(), one = new Uint8Array(4), rows = [];
        const sync = () => { R.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
        const cases = [['plain', {}], ['Across', { strataAmount: 1 }], ['Rays', { strataAmount: 1, strataShape: 1 }], ['Rays, Dots', { strataAmount: 1, strataShape: 1, strataDots: 1 }]].map(([n, p]) => [n, q.project([q.head(p)])]);
        for (const [W, H, frames] of [[1920, 1080, 30], [3840, 2160, 12]]) {
          const times = cases.map(() => []);
          for (const [, p] of cases) { await R.prepare(p); for (let i = 0; i < 4; i++) R.render(p, i, W, H); }
          for (let round = 0; round < 5; round++) cases.forEach(([, p], c) => { for (let i = 0; i < 3; i++) R.render(p, i, W, H); sync(); const t = performance.now(); for (let i = 0; i < frames; i++) R.render(p, i * .01, W, H); sync(); times[c].push((performance.now() - t) / frames); });
          rows.push({ H, ms: cases.map(([n], c) => [n, times[c].map((t, i) => t - (c ? times[0][i] : 0)).sort((a, b) => a - b)[2]]) });
        }
        return rows;
      });
      const ok = rows.every((r, i) => r.ms.slice(1).every(([, ms]) => ms <= GATE_MS[i]));
      return { ok, detail: rows.map((r, i) => `${r.H}: ${r.ms.map(([n, ms], c) => `${n} ${c ? '+' : ''}${ms.toFixed(2)}`).join(', ')} ms (limit +${GATE_MS[i]})`).join('; ') };
    },
  },
  {
    name: 'forms',
    // The instrument: each form closes its loop, comes back the same after a seek, moves, is lit, and stands still at Motion 0.
    run: async ({ page }) => {
      const r = await page.evaluate(async () => {
        const q = window.sq, rows = [];
        for (let form = 0; form < 5; form++) {
          const p = q.project([q.base('strata', { formKind: form, motion: 1, strataFlow: 0, strataColourFlow: 0 })]), still = q.project([q.base('strata', { formKind: form, motion: 0, strataFlow: 0, strataColourFlow: 0 })]);
          const a = await q.shot(p, 0), end = await q.shot(p, Math.PI * 2 - 1e-5), mid = await q.shot(p, 2), again = await q.shot(p, 0), first = await q.pixels(a);
          rows.push({ form, repeat: q.same(a, again), seam: q.difference(first, await q.pixels(end)), moves: q.difference(first, await q.pixels(mid)), lit: q.litShare(first), held: q.difference(await q.pixels(await q.shot(still, 0)), await q.pixels(await q.shot(still, 2))) });
        }
        return rows;
      });
      return { ok: r.every(x => x.repeat && x.seam < .3 && x.moves > 1 && x.lit > .03 && x.held < .01), detail: r.map(x => `${x.form}: ${x.repeat ? '' : 'SEEK DIFFERS, '}seam ${x.seam.toFixed(3)}, moves ${x.moves.toFixed(1)}, lit ${(x.lit * 100).toFixed(0)}%, still ${x.held.toFixed(3)}`).join('; ') };
    },
  },
  {
    name: 'instrument-cost',
    // The whole instrument, form and lines, against an empty frame.
    run: async ({ page }) => {
      const rows = await page.evaluate(async () => {
        const q = window.sq, R = q.renderer, gl = R.renderer.getContext(), one = new Uint8Array(4), rows = [];
        const sync = () => { R.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
        const cases = [['empty', q.project([])], ...[0, 1, 2, 3, 4].map(form => [String(form), q.project([q.base('strata', { formKind: form, glowMix: 0 })])])];
        for (const [W, H, frames] of [[1920, 1080, 20], [3840, 2160, 8]]) {
          const times = cases.map(() => []);
          for (const [, p] of cases) { await R.prepare(p); for (let i = 0; i < 4; i++) R.render(p, i, W, H); }
          for (let round = 0; round < 5; round++) cases.forEach(([, p], c) => { for (let i = 0; i < 3; i++) R.render(p, i, W, H); sync(); const t = performance.now(); for (let i = 0; i < frames; i++) R.render(p, i * .3, W, H); sync(); times[c].push((performance.now() - t) / frames); });
          rows.push({ H, ms: cases.map(([n], c) => [n, times[c].map((t, i) => t - (c ? times[0][i] : 0)).sort((a, b) => a - b)[2]]).slice(1) });
        }
        return rows;
      });
      return { ok: rows.every((r, i) => r.ms.every(([, ms]) => ms <= [6, 16][i])), detail: rows.map((r, i) => `${r.H}: ${r.ms.map(([n, ms]) => `form ${n} +${ms.toFixed(2)}`).join(', ')} ms (limit +${[6, 16][i]})`).join('; ') };
    },
  },
  {
    name: 'instrument-sheet',
    // Every look of the instrument at two moments, and the plain grey forms under them.
    run: async ({ page }) => {
      const sheets = await page.evaluate(async () => {
        const q = window.sq, W = 640, H = 360, looks = q.m.PRESETS.filter(p => p.kind === 'strata'), out = [];
        const sheet = new OffscreenCanvas(W * 4, H * Math.ceil(looks.length / 2)), x = sheet.getContext('2d');
        for (const [i, look] of looks.entries()) for (const [n, phase] of [.6, 3.4].entries()) {
          const l = q.m.applyPreset(q.m.createLayer('strata'), look.id); l.id = 'sheet';
          const b = await createImageBitmap(new Blob([await q.shot(q.project([l]), phase, 1920, 1080)])), X = ((i % 2) * 2 + n) * W, Y = (i >> 1) * H;
          x.drawImage(b, X, Y, W, H); q.label(x, look.name, X, Y);
        }
        out.push(['instrument.png', await q.b64(await sheet.convertToBlob())]);
        // Below the lines: the form alone, read through its own source pass.
        const grey = new OffscreenCanvas(W * 3, H * 5), g = grey.getContext('2d'), R = q.renderer;
        for (let form = 0; form < 5; form++) for (const [n, phase] of [0, 1.6, 4.7].entries()) {
          const l = q.base('strata', { formKind: form, scale: 1, formTurn: 0, formNod: 0 }); await R.prepare(q.project([l]));
          const flat = new q.m.THREE.WebGLRenderTarget(W, H, { type: q.m.THREE.HalfFloatType }); R.instruments.draw(l, phase, W, H, flat, (m, t) => R.draw(m, t), R.renderer);
          const d = new Float32Array(W * H * 4), gl = R.renderer.getContext(); R.renderer.setRenderTarget(flat); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, d); R.renderer.setRenderTarget(null); flat.dispose();
          const im = new ImageData(W, H); for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const v = 255 * Math.pow(d[((H - 1 - y) * W + X) * 4], 1 / 2.2), k = (y * W + X) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; im.data[k + 3] = 255; }
          g.putImageData(im, n * W, form * H);
        }
        out.push(['forms.png', await q.b64(await grey.convertToBlob())]);
        return out;
      });
      for (const [name, data] of sheets) await fs.writeFile(path.join(out, name), Buffer.from(data, 'base64'));
      return { ok: true, detail: `${sheets.map(([n]) => n).join(', ')} in work/strata (look at them)` };
    },
  },
  {
    name: 'sheet',
    // Contact sheets for judging by eye: every Strata look over several layers, and 1:1 crops of a 1080 frame.
    run: async ({ page }) => {
      const sheets = await page.evaluate(async () => {
        const q = window.sq, W = 480, H = 270, looks = q.m.FINISH_LOOKS.filter(l => l.params.strataAmount);
        const sources = [['Head', p => q.head(p)], ...['surface', 'sculpture', 'liquid', 'smokecloud', 'fractal'].map(k => [k, p => q.base(k, p)])];
        const sheet = new OffscreenCanvas(W * sources.length, H * (looks.length + 1)), x = sheet.getContext('2d'), crop = new OffscreenCanvas(960 * 2, 540 * Math.ceil(looks.length / 2)), c = crop.getContext('2d');
        for (let col = 0; col < sources.length; col++) for (let row = 0; row <= looks.length; row++) {
          const look = looks[row - 1], [name, make] = sources[col], b = await createImageBitmap(new Blob([await q.shot(q.project([make(look?.params ?? {})]), 2.2, 960, 540)]));
          x.drawImage(b, col * W, row * H, W, H); q.label(x, `${name}: ${look?.name ?? 'plain'}`, col * W, row * H);
        }
        for (let i = 0; i < looks.length; i++) { const b = await createImageBitmap(new Blob([await q.shot(q.project([q.head(looks[i].params)]), 2.2, 1920, 1080)])); c.drawImage(b, 480, 200, 960, 540, (i % 2) * 960, (i >> 1) * 540, 960, 540); q.label(c, looks[i].name, (i % 2) * 960, (i >> 1) * 540); }
        const near = new OffscreenCanvas(1920, 540), n = near.getContext('2d');
        for (const [i, kind] of ['sculpture', 'surface'].entries()) { const b = await createImageBitmap(new Blob([await q.shot(q.project([q.base(kind, looks.find(l => l.params.strataDots).params)]), 2.2, 1920, 1080)])); n.drawImage(b, 480, 400, 960, 540, i * 960, 0, 960, 540); }
        return [['sparkle.png', await q.b64(await near.convertToBlob())], ['sheet.png', await q.b64(await sheet.convertToBlob())], ['crops.png', await q.b64(await crop.convertToBlob())]];
      });
      for (const [name, data] of sheets) await fs.writeFile(path.join(out, name), Buffer.from(data, 'base64'));
      return { ok: true, detail: `${sheets.map(([n]) => n).join(', ')} in work/strata (look at them)` };
    },
  },
];

const selected = only ? CHECKS.filter(c => only.some(prefix => c.name.startsWith(prefix))) : CHECKS;
if (!selected.length) { console.error(`No check matches. Checks: ${CHECKS.map(c => c.name).join(', ')}`); process.exit(2); }
await fs.mkdir(out, { recursive: true });
const bundle = (dir, file, extra = '') => build({
  stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';\nexport {createProject,createLayer,applyPreset,PRESETS,FINISH_LOOKS} from './src/core/project';\nexport {encodePNG} from './src/rendering/png';${extra}`, resolveDir: dir, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, file), nodePaths: [path.join(root, 'node_modules')], loader: { '.png': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'silent',
});
await Promise.all([bundle(root, 'renderer.js', `\nexport * from './src/rendering/strata';\nexport {StrataPass} from './src/rendering/StrataPass';\nexport {STRATA_PARAMETERS} from './src/core/finishing';\nexport * as THREE from 'three';`), baseline && bundle(path.resolve(baseline), 'baseline.js')]);
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><canvas id="a" width="960" height="540"></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');
app.setPath('userData',${JSON.stringify(path.join(out, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
const results = [];
try {
  const page = await app.firstWindow(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.evaluate(async hasBaseline => {
    const m = await import('./renderer.js'), old = hasBaseline ? await import('./baseline.js') : null, T = m.THREE;
    const renderer = new m.StudioRenderer(document.querySelector('#a'));
    // A test picture from pixel(x, y), both in frame heights from the middle, y up from the bottom.
    const dataUrl = async (w, h, pixel) => {
      const bytes = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bytes.set(pixel((x + .5) / h - w / h / 2, (y + .5) / h - .5), (y * w + x) * 4);
      const png = await m.encodePNG(bytes, w, h), parts = []; for (let i = 0; i < png.length; i += 8192) parts.push(String.fromCharCode(...png.subarray(i, i + 8192)));
      return `data:image/png;base64,${btoa(parts.join(''))}`;
    };
    // A lit head and shoulders on black: soft shading with eye sockets, nose, mouth and rim light.
    const g = (x, y, a, b, r) => Math.exp(-(((x - a) / r) ** 2) - ((y - b) / r) ** 2);
    const headUrl = await dataUrl(1920, 1080, (x, y) => {
      const e = 1 - (x / .235) ** 2 - ((y - .1) / .32) ** 2, neck = Math.max(0, 1 - (x / .1) ** 2) * (y < -.12 && y > -.4 ? 1 : 0), s = 1 - (x / .55) ** 2 - ((y + .62) / .3) ** 2;
      let v = e > 0 ? .25 + .75 * Math.sqrt(e) : s > 0 ? .5 * Math.sqrt(s) : .35 * Math.sqrt(neck);
      if (e > 0) v += -.45 * (g(x, y, -.09, .13, .05) + g(x, y, .09, .13, .05)) + .25 * g(x, y * .5, 0, .02, .03) - .35 * Math.exp(-(((x) / .07) ** 2) - ((y + .1) / .014) ** 2) + .15 * g(x, y, -.1, .01, .06);
      v *= .75 + .45 * Math.max(-1, Math.min(1, -x * 3)); v = Math.max(0, Math.min(1, v));
      const b = Math.min(1, Math.max(0, Math.max(e, s) * 30)); return [255 * v * (neck ? 1 : b), 225 * v * (neck ? 1 : b), 200 * v * (neck ? 1 : b), 255].map(Math.round);
    });
    const greenUrl = await dataUrl(64, 36, () => [0, 160, 0, 255]);
    const picture = dataUrl => ({ name: 'test.png', dataUrl, width: 1920, height: 1080, fit: 'contain' });
    const head = (params = {}) => { const l = m.createLayer('image'); l.id = 'head'; Object.assign(l.params, params); l.image = picture(headUrl); return l; };
    const base = (kind, params = {}) => { const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); l.id = `${kind}-proof`; Object.assign(l.params, params); return l; };
    const project = layers => { const p = m.createProject(); p.id = 'strata-proof'; p.layers = layers; p.background = '#000000'; return p; };
    const pixels = async bytes => { const b = await createImageBitmap(new Blob([bytes])), x = new OffscreenCanvas(b.width, b.height).getContext('2d'); x.drawImage(b, 0, 0); return x.getImageData(0, 0, b.width, b.height).data; };
    const thumb = async bytes => { const b = await createImageBitmap(new Blob([bytes]), { resizeWidth: 160, resizeHeight: 90, resizeQuality: 'high' }), x = new OffscreenCanvas(160, 90).getContext('2d'); x.drawImage(b, 0, 0); return x.getImageData(0, 0, 160, 90).data; };
    const shot = async (p, phase = .9, W = 960, H = 540) => { await renderer.prepare(p); return renderer.exportPNG(p, phase, W, H); };
    const difference = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const litShare = d => { let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 8) n++; return n / (d.length / 4); };
    const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
    const label = (x, text, X, Y) => { x.font = '600 15px sans-serif'; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(X, Y, 200, 22); x.fillStyle = '#fff'; x.fillText(text, X + 5, Y + 16); };
    // The pass alone on a half-float picture from pixel(x, y), reading back the laid-out samples, the totals and the output.
    const pass = (params, W, H, pixel) => {
      const half = new Uint16Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = pixel(x, y); for (let i = 0; i < 4; i++) half[(y * W + x) * 4 + i] = T.DataUtils.toHalfFloat(c[i]); }
      // toHalfFloat clamps infinity to the largest half, so set the real one.
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = pixel(x, y); for (let i = 0; i < 3; i++) { if (c[i] === Infinity) half[(y * W + x) * 4 + i] = 0x7c00; if (Number.isNaN(c[i])) half[(y * W + x) * 4 + i] = 0x7e00; } }
      const source = new T.DataTexture(half, W, H, T.RGBAFormat, T.HalfFloatType); source.minFilter = source.magFilter = T.LinearFilter; source.needsUpdate = true;
      const gl = renderer.renderer.getContext(), P = new m.StrataPass(), seen = {};
      const read = (rt, w, h) => { const d = new Float32Array(w * h * 4); renderer.renderer.setRenderTarget(rt); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, d); return d; };
      P.render(source, m.strataSettings({ strataAmount: 1, ...params }, ['#ff4020', '#20a0ff', '#ffe080'], .9, 10), W, H, renderer.maxTargetSize, (material, target) => {
        renderer.draw(material, target);
        const v = target.viewport;
        if (material === P.programs[0]) { seen.samples = v.z; seen.rays = v.w; seen.laid = seen.sum = read(target, v.z, v.w); }
        else if (material === P.programs[1]) seen.sum = read(target, v.z, v.w);
        else seen.output = read(target, W, H);
      });
      renderer.renderer.setRenderTarget(null); P.dispose(); source.dispose();
      return seen;
    };
    window.sq = { m, old, renderer, headUrl, greenUrl, picture, head, base, project, pixels, thumb, shot, difference, same, litShare, b64, label, pass };
  }, !!baseline);
  for (const check of selected) {
    errors.length = 0; let result;
    try { result = await check.run({ page }); } catch (error) { result = { ok: false, detail: String(error?.message ?? error).split('\n')[0] }; }
    if (errors.length) result = { ok: false, detail: `${result.detail}; page error: ${errors[0].slice(0, 400)}` };
    results.push(result); console.log(`${result.ok ? 'PASS' : 'FAIL'} ${check.name}: ${result.detail}`);
  }
} finally { await app.close(); }
const failed = results.filter(r => !r.ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
if (failed || results.length !== selected.length) process.exitCode = 1;
