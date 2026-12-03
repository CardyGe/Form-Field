// Map check for Fluted Glass on small and tilted shapes: does the pixel-floor fade keep fine ribs from striping on the wall?
// Run: npm run verify:fluted-map   (builds first; runs under tsx so it can use the Map's own sizing code). Some cases only: npm run verify:fluted-map -- glacier-25 pin
// Glacier and Neon Ribs (finest ribs), plus each at the widest ribs (Flute width 1, far above the pixel floor) as a resampling
// control (no setting turns the ribs off: each flute shows one column of the field even at Lens, Rib tint and Highlight 0), at Show,
// on a 16:9 shape 100%, 25% and 8% of the wall wide: flat, pinned as a trapezoid (top 40% of the bottom), and flat under
// stage corners pulled to the same trapezoid. The output canvas is grabbed at loop phase .3 (0.3 of the loop, 0.6π radians)
// by driving the output window's clock by hand. Each capture is compared with the same look rendered at 4× the size Map draws
// it, box-filtered in byte space to each wall pixel (8 × 8 samples through the inverse stage corners and landing).
// Prints mean absolute difference per channel (0..255) over the shape's interior, and over its top and bottom thirds; tint is
// the same after both are averaged over 8 × 8 wall-pixel blocks (ribs faded to an even tint score high on mean, low on tint),
// light is that tint averaged in linear light instead of in bytes.
// Writes work/fluted-map/*.png (capture | reference | difference × 4: at most 240 × 135 wall pixels at the top centre of the shape,
// enlarged to 480 wide) and results.json.
// Fails (exit 1) on a wrong tint: see the thresholds at the end.
// Uses a throwaway user-data folder under work/fluted-map/; never the real app data.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';
import { applyPreset, createLayer, createProject } from '../src/core/project.ts';
import { createShow, shapeExtras } from '../src/map/show.ts';
import { landing, sourceSizeFor } from '../src/map/placement.ts';
import { apply, invert, multiply, quadToQuad, IDENTITY } from '../src/map/homography.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'work/fluted-map');
const userData = path.join(out, 'user-data');
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(userData, { recursive: true });
const W = 1920, H = 1080, PHASE = .3 * Math.PI * 2, FRAMES = 180; // 3 s of the 10 s loop at 1/60 s a frame
const TRAPEZOID = [{ x: .3, y: 0 }, { x: .7, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const OFF = { fluteWidth: 1 };
const LOOKS = [['glacier', {}], ['neon-ribs', {}], ['glacier', OFF], ['neon-ribs', OFF]];
const SIZES = [1, .25, .08], MODES = ['flat', 'pin', 'corners'];

const project = (look, params) => {
  const p = createProject(), layer = applyPreset(createLayer('fluted'), look);
  Object.assign(layer.params, params, { glassSafety: 1 });
  p.schemaVersion = 2; p.layers = [layer]; p.background = '#000000'; p.duration = 10; p.fps = { num: 60, den: 1 };
  return p;
};
// A 16:9 box `size` of the wall wide, centred, its top a tenth down the wall (where stage corners squeeze most).
const cases = [];
for (const [look, params] of LOOKS) for (const size of SIZES) for (const mode of MODES) {
  const name = `${look}${params === OFF ? '-wide' : ''}-${Math.round(size * 100)}-${mode}`, id = name.replaceAll('.', '');
  const x0 = .5 - size / 2, y0 = size === 1 ? 0 : .1, x1 = x0 + size, y1 = y0 + size;
  const quad = mode === 'pin' ? TRAPEZOID.map(p => ({ x: x0 + p.x * size, y: y0 + p.y * size })) : [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const extras = shapeExtras();
  if (mode === 'pin') extras.placement = { ...extras.placement, kind: 'pin', pin: null };
  const shape = { id: `${id}-s`, name: id, points: quad, colour: '#ffffff', visible: true, locked: false, sourceId: `${id}-src`, ...extras };
  const show = { ...createShow(), shapes: [shape], sources: [{ id: `${id}-src`, kind: 'instrument', project: project(look, params), speed: 1, revision: 1, tempoSync: null }],
    stageCorners: mode === 'corners' ? TRAPEZOID : null };
  const land = landing(shape, show), tex = sourceSizeFor([land], 1);
  const corners = show.stageCorners ? quadToQuad([{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }], show.stageCorners.map(p => ({ x: p.x * W, y: p.y * H }))) : IDENTITY;
  const toWall = multiply(corners, land.h), toUv = invert(toWall);
  const wall = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => apply(toWall, { x, y }));
  const box = { x0: Math.max(0, Math.floor(Math.min(...wall.map(p => p.x)))), y0: Math.max(0, Math.floor(Math.min(...wall.map(p => p.y)))),
    x1: Math.min(W, Math.ceil(Math.max(...wall.map(p => p.x)))), y1: Math.min(H, Math.ceil(Math.max(...wall.map(p => p.y)))) };
  const file = path.join(out, `${name}.formshow`);
  await fs.writeFile(file, JSON.stringify(show));
  cases.push({ name, look, plain: params === OFF, size, mode, file, project: show.sources[0].project, tex, toUv, box });
}

// Names to run only some cases (each argument a part of a case name), e.g. glacier-wide-25-flat.
const only = process.argv.slice(2);
if (only.length) cases.splice(0, cases.length, ...cases.filter(c => only.some(o => c.name.includes(o))));
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1. The wall: each show opened in Map with the output window's clock held, then run exactly to phase .3 and grabbed.
const app = await electron.launch({ args: [root, `--user-data-dir=${userData}`], env });
await app.evaluate(({ dialog }) => { globalThis.__nextPick = null; dialog.showOpenDialog = async () => globalThis.__nextPick ? { canceled: false, filePaths: [globalThis.__nextPick] } : { canceled: true, filePaths: [] }; });
try {
  const studio = await app.firstWindow();
  await studio.setViewportSize({ width: 1500, height: 900 }).catch(() => {});
  studio.on('dialog', d => d.accept());
  await studio.getByLabel('Project name', { exact: true }).waitFor();
  await sleep(1500);
  await studio.getByRole('button', { name: 'Map', exact: true }).click();
  await studio.getByRole('region', { name: 'Map' }).waitFor();
  await studio.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Open output'); return b && !b.disabled; });
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await studio.getByRole('button', { name: 'Open output' }).click();
  const output = await opened;
  await output.waitForURL(/#map-output/);
  await output.waitForSelector('canvas');
  await output.waitForFunction(() => !!window.__mapWallLimiter, null, { timeout: 10000 });
  // The wall-wide limiters judge the whole picture; they are off here so only the shape's own drawing is measured.
  await output.evaluate(() => window.__mapWallLimiter(false));
  // The output's frame clock, held still until the harness steps it: phase only moves by the seconds the clock reports.
  await output.evaluate(() => {
    const fc = window.__fc = { t: performance.now(), steps: 0, real: -1 }, raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => raf(real => { if (real !== fc.real) { fc.real = real; if (fc.steps > 0) { fc.t += 1000 / 60; fc.steps--; } } cb(fc.t); });
  });
  // How much the shape's place varies: a plain fill or an empty wall is flat, a look is not.
  const spread = b => output.evaluate(b => {
    const c = document.querySelector('canvas'), o = new OffscreenCanvas(64, 36), x = o.getContext('2d');
    // The middle of the shape's box, which is inside the shape in every mode (a pinned trapezoid included).
    const w = b.x1 - b.x0, h = b.y1 - b.y0; x.drawImage(c, b.x0 + .38 * w, b.y0 + .2 * h, .24 * w, .6 * h, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data, l = []; for (let i = 0; i < d.length; i += 4) l.push((d[i] + d[i + 1] + d[i + 2]) / 3);
    const m = l.reduce((a, v) => a + v, 0) / l.length; return Math.sqrt(l.reduce((a, v) => a + (v - m) ** 2, 0) / l.length);
  }, b);
  const blank = path.join(out, 'blank.formshow');
  await fs.writeFile(blank, JSON.stringify(createShow()));
  const openShow = async file => { await app.evaluate((_e, f) => { globalThis.__nextPick = f; }, file); await studio.getByTitle('Open a show file; it replaces the shapes here').click(); };
  for (const c of cases) {
    // An empty wall between cases, so the last look is never read as this one.
    await openShow(blank);
    await studio.waitForFunction(() => document.querySelectorAll('.map-shape-list li:not(.map-group-row)').length === 0, null, { timeout: 8000 });
    for (let t = 0; (await spread(c.box)) > 1; t++) { if (t > 80) throw new Error(`${c.name}: the wall did not clear`); await sleep(250); }
    await openShow(c.file);
    await studio.waitForFunction(n => [...document.querySelectorAll('.map-shape-list li:not(.map-group-row)')].some(li => li.textContent.includes(n)), c.name.replaceAll('.', ''), { timeout: 8000 });
    // Held at phase 0 until the shape shows its look (its programs link first), then stepped exactly 3 s.
    for (let t = 0; (await spread(c.box)) < 6; t++) { if (t > 120) throw new Error(`${c.name}: the look never showed`); await sleep(250); }
    await sleep(500);
    c.capture = await output.evaluate(async frames => {
      const fc = window.__fc; fc.steps = frames;
      await new Promise(done => { const wait = () => fc.steps > 0 ? requestAnimationFrame(wait) : done(); requestAnimationFrame(wait); });
      // Two more held frames at phase .3, then the canvas as it is on the wall.
      const png = await new Promise(done => { let n = 0; const grab = () => { if (++n < 3) return requestAnimationFrame(grab);
        const c = document.querySelector('canvas'), o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0);
        o.convertToBlob({ type: 'image/png' }).then(done); }; requestAnimationFrame(grab); });
      const bytes = new Uint8Array(await png.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { png: btoa(s), level: window.__mapStats?.level, failing: window.__mapStats?.failing ?? [], width: document.querySelector('canvas').width };
    }, FRAMES);
    if (c.capture.level !== 0 || c.capture.width !== W) throw new Error(`${c.name}: governor level ${c.capture.level}, canvas ${c.capture.width} px; the texture size would not be the one measured`);
    console.log(`captured ${c.name}`);
  }
} finally { await app.close(); }

// 2. The reference: the same project at 4× the size Map draws it, through the app's own renderer, sampled per wall pixel.
await build({ stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', outfile: path.join(out, 'renderer.js'), logLevel: 'silent' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><canvas></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const ref = await electron.launch({ args: [path.join(out, 'main.cjs')], env }), page = await ref.firstWindow();
page.setDefaultTimeout(300000);
const rows = [];
try {
  await page.evaluate(async () => {
    const { StudioRenderer } = await import('./renderer.js'), canvas = document.querySelector('canvas'), r = new StudioRenderer(canvas), cache = new Map();
    const pause = () => new Promise(d => setTimeout(d, 30));
    // Rendered at factor × the texture size; falls back to 2× when the GPU cannot hold 4× (said in the row).
    const render = async (project, phase, w, h) => {
      const key = JSON.stringify([project.layers[0].params, w, h]);
      if (cache.has(key)) return cache.get(key);
      await r.prepare(project);
      for (const factor of [4, 2]) {
        try {
          for (let i = 0; i < 400; i++) { r.render(project, phase, w * factor, h * factor); if (!r.linking) break; await pause(); }
          r.render(project, phase, w * factor, h * factor);
          if (canvas.width !== w * factor || canvas.height !== h * factor) throw new Error('size');
          const o = new OffscreenCanvas(canvas.width, canvas.height), x = o.getContext('2d', { willReadFrequently: true });
          x.drawImage(canvas, 0, 0);
          const got = { data: x.getImageData(0, 0, o.width, o.height).data, w: o.width, h: o.height, factor };
          cache.clear(); cache.set(key, got); return got;
        } catch (e) { if (factor === 2) throw e; }
      }
    };
    const decode = async b64 => { const bin = atob(b64), bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const o = new OffscreenCanvas(bmp.width, bmp.height), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return x.getImageData(0, 0, bmp.width, bmp.height); };
    const encode = async img => { const o = new OffscreenCanvas(img.width, img.height); o.getContext('2d').putImageData(img, 0, 0);
      const bytes = new Uint8Array(await (await o.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
    window.compare = async ({ capture, project, phase, tex, toUv: m, box, margin }) => {
      const cap = await decode(capture), refImg = await render(project, phase, tex.width, tex.height), W = cap.width, S = 8;
      const bw = box.x1 - box.x0, bh = box.y1 - box.y0, refOut = new ImageData(bw, bh), diff = new ImageData(bw, bh);
      let all = 0, n = 0, top = 0, nt = 0, bottom = 0, nb = 0;
      // 8 × 8 wall-pixel blocks: the difference left once ribs are averaged away (a wrong tint, not a missing rib).
      // Also in linear light (lightTint), as light from a wall adds up; bytes are what Map's texture filtering averages.
      const blocks = new Map(), block = (px, py) => { const k = `${(px - box.x0) >> 3},${(py - box.y0) >> 3}`; if (!blocks.has(k)) blocks.set(k, new Float64Array(13)); return blocks.get(k); };
      const lin = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
      const enc = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
      for (let py = box.y0; py < box.y1; py++) for (let px = box.x0; px < box.x1; px++) {
        // The wall pixel's centre in the shape's own 0..1 square decides whether it is interior.
        const cx = px + .5, cy = py + .5, cw = m[6] * cx + m[7] * cy + m[8], cu = (m[0] * cx + m[1] * cy + m[2]) / cw, cv = (m[3] * cx + m[4] * cy + m[5]) / cw;
        if (cu < 0 || cu > 1 || cv < 0 || cv > 1) continue;
        let r = 0, g = 0, b = 0, lr = 0, lg = 0, lb = 0;
        for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
          const x = px + (sx + .5) / S, y = py + (sy + .5) / S, w = m[6] * x + m[7] * y + m[8];
          const u = (m[0] * x + m[1] * y + m[2]) / w, v = (m[3] * x + m[4] * y + m[5]) / w;
          const i = (Math.min(refImg.h - 1, Math.max(0, Math.floor(v * refImg.h))) * refImg.w + Math.min(refImg.w - 1, Math.max(0, Math.floor(u * refImg.w)))) * 4;
          r += refImg.data[i]; g += refImg.data[i + 1]; b += refImg.data[i + 2]; lr += lin[refImg.data[i]]; lg += lin[refImg.data[i + 1]]; lb += lin[refImg.data[i + 2]];
        }
        const j = ((py - box.y0) * bw + px - box.x0) * 4, k = (py * W + px) * 4;
        refOut.data.set([r / S / S, g / S / S, b / S / S, 255], j);
        const e = (Math.abs(cap.data[k] - r / S / S) + Math.abs(cap.data[k + 1] - g / S / S) + Math.abs(cap.data[k + 2] - b / S / S)) / 3;
        diff.data.set([e * 4, e * 4, e * 4, 255], j);
        if (cu < margin.u || cu > 1 - margin.u || cv < margin.v || cv > 1 - margin.v) continue;
        all += e; n++;
        const q = block(px, py); q[0] += cap.data[k]; q[1] += cap.data[k + 1]; q[2] += cap.data[k + 2]; q[3] += r / S / S; q[4] += g / S / S; q[5] += b / S / S; q[6]++;
        q[7] += lin[cap.data[k]]; q[8] += lin[cap.data[k + 1]]; q[9] += lin[cap.data[k + 2]]; q[10] += lr / S / S; q[11] += lg / S / S; q[12] += lb / S / S;
        if (cv < 1 / 3) { top += e; nt++; } else if (cv > 2 / 3) { bottom += e; nb++; }
      }
      // The picture: capture | reference | difference × 4, a crop of at most 480 × 270 at the top centre, small shapes enlarged.
      const cw = Math.min(bw, 240), ch = Math.min(bh, 135), cx0 = Math.floor((bw - cw) / 2), k = Math.floor(480 / cw);
      const sheet = new ImageData(cw * k * 3 + 8, ch * k);
      const put = (img, ox, fromCap) => { for (let y = 0; y < ch * k; y++) for (let x = 0; x < cw * k; x++) {
        const sx = cx0 + Math.floor(x / k), sy = Math.floor(y / k), src = fromCap ? ((box.y0 + sy) * W + box.x0 + sx) * 4 : (sy * bw + sx) * 4, d = fromCap ? cap.data : img.data;
        sheet.data.set([d[src], d[src + 1], d[src + 2], 255], (y * sheet.width + ox + x) * 4); } };
      put(null, 0, true); put(refOut, cw * k + 4, false); put(diff, 2 * (cw * k + 4), false);
      const full = [...blocks.values()].filter(q => q[6] >= 48), tint = full.reduce((a, q) => a + (Math.abs(q[0] - q[3]) + Math.abs(q[1] - q[4]) + Math.abs(q[2] - q[5])) / 3 / q[6], 0) / full.length;
      const lightTint = full.reduce((a, q) => a + [0, 1, 2].reduce((t, c) => t + Math.abs(enc(q[7 + c] / q[6]) - enc(q[10 + c] / q[6])), 0) / 3, 0) / full.length;
      return { mean: all / n, tint, lightTint, top: nt ? top / nt : null, bottom: nb ? bottom / nb : null, pixels: n, factor: refImg.factor, sheet: await encode(sheet) };
    };
  });
  for (const c of cases) {
    // Interior: at least 4 wall pixels in from the outline at the shape's narrowest (its top edge when pinned).
    const minW = c.mode === 'flat' ? c.size * W : .4 * c.size * W, margin = { u: Math.max(.02, 4 / minW), v: Math.max(.02, 4 / (c.size * H * (c.mode === 'flat' ? 1 : .6))) };
    const r = await page.evaluate(a => window.compare(a), { capture: c.capture.png, project: c.project, phase: PHASE, tex: c.tex, toUv: c.toUv, box: c.box, margin });
    await fs.writeFile(path.join(out, `${c.name}.png`), Buffer.from(r.sheet, 'base64'));
    const row = { look: c.look + (c.plain ? ' (wide)' : ''), size: `${Math.round(c.size * 100)}%`, mode: c.mode, texture: `${c.tex.width}x${c.tex.height}`, reference: `${r.factor}x`,
      mean: +r.mean.toFixed(2), tint: +r.tint.toFixed(2), lightTint: +r.lightTint.toFixed(2), top: r.top === null ? null : +r.top.toFixed(2), bottom: r.bottom === null ? null : +r.bottom.toFixed(2), pixels: r.pixels };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
} finally { await ref.close(); }

await fs.writeFile(path.join(out, 'results.json'), JSON.stringify(rows, null, 2));
const pad = (v, n) => String(v ?? '-').padEnd(n);
console.log(`\n${pad('look', 22)}${pad('size', 6)}${pad('mode', 9)}${pad('texture', 11)}${pad('ref', 5)}${pad('mean', 7)}${pad('tint', 7)}${pad('light', 7)}${pad('top', 7)}bottom`);
for (const r of rows) console.log(`${pad(r.look, 22)}${pad(r.size, 6)}${pad(r.mode, 9)}${pad(r.texture, 11)}${pad(r.reference, 5)}${pad(r.mean, 7)}${pad(r.tint, 7)}${pad(r.lightTint, 7)}${pad(r.top, 7)}${r.bottom ?? '-'}`);
// The check, on the fluted rows (the wide-rib controls only calibrate). Thresholds sit just above the worst values measured
// after 7e95d1b: light tint 5.55 (Neon Ribs 8% flat) and, where the floor has not engaged (25% and up), mean 5.68 (Neon Ribs 25%
// corners). The byte mean is not judged below 25%: there ribs under the floor fade to an even tint by design, the 4x reference keeps them.
const LIGHT_MAX = 7, MEAN_MAX = 7;
const failures = rows.filter(r => !r.look.includes('wide')).flatMap(r => [
  ...(r.lightTint > LIGHT_MAX ? [`${r.look} ${r.size} ${r.mode}: light tint ${r.lightTint} is ${(r.lightTint - LIGHT_MAX).toFixed(2)} over ${LIGHT_MAX}`] : []),
  ...(parseInt(r.size) >= 25 && r.mean > MEAN_MAX ? [`${r.look} ${r.size} ${r.mode}: mean ${r.mean} is ${(r.mean - MEAN_MAX).toFixed(2)} over ${MEAN_MAX}`] : []),
]);
console.log(failures.length ? `FAIL\n  ${failures.join('\n  ')}` : `ok    every fluted case within light tint ${LIGHT_MAX} and, from 25% up, mean ${MEAN_MAX} of its reference`);
if (failures.length) process.exitCode = 1;
