// Real Electron/WebGL checks for Live mode.
// Run: node scripts/verify-live.mjs [--performance [--relief]]
// Drives LiveRenderer frame by frame with the synthetic TestSource and reads the canvas back.
// Writes work/live/*.png for review by eye.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reliefPerf = process.argv.includes('--relief');
const performanceRun = process.argv.includes('--performance');
// --only=meridian runs just the checks whose names start with that word, for working on one look.
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7) ?? null;
// Each --only run has its own folder, so several can go side by side.
const out = path.join(root, 'work/live', only ? 'only-' + only.replace(/\W+/g, '-') : '');
await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {LiveRenderer} from './src/live/LiveRenderer';
export {installLiveChecks} from './src/live/live-checks';
export {MeridianGovernor} from './src/meridian/governor';
export {TestSource, TestMaskProvider, TestDepthProvider, CROWD_SCENES} from './src/live/test-source';
export {defaultLiveSettings, RELIEF_PRESETS, STRATA_LIVE_STARTS, BENDER_STARTS, BENDER_COLOURS, LOOK_LABELS} from './src/live/settings';
export {LIBRARY_KINDS} from './src/live/library';
export {effectsLayer, keepEffects, effectsDefinitions} from './src/live/effects';
export {finishEffectsFor, addFinishEffect, toggleFinishEffect} from './src/ui/finish-rack';
export {recolourGLSL, setRamp} from './src/live/recolour';
export {Passes} from './src/live/passes';
export {audienceFragment, ricochetFragment} from './src/live/relief-shaders';
export * as THREE from 'three';
export {HOT_SIGNAL, POUR, NEON_STRATA} from './src/core/palettes';
export const fromHalf = v => { const s = v >> 15, e = (v >> 10) & 31, f = v & 1023; return (s ? -1 : 1) * (e ? Math.pow(2, e - 15) * (1 + f / 1024) : Math.pow(2, -14) * f / 1024); };`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'live.js'), logLevel: 'silent' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><canvas id="a" style="width:100vw;height:100vh;display:block"></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');
app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:${performanceRun},width:1920,height:1080,useContentSize:true,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
const page = await app.firstWindow();
const started = Date.now();
app.process().stderr?.on('data', d => { const t = String(d); if (/gpu|crash|lost|fatal|error/i.test(t)) console.error(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${t.trim().slice(0, 300)}`); });
page.on('crash', () => console.error(`[${((Date.now() - started) / 1000).toFixed(1)}s] page crashed`));
page.on('console', m => { if (performanceRun) console.error(`[${((Date.now() - started) / 1000).toFixed(1)}s] console ${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('close', () => console.error(`[${((Date.now() - started) / 1000).toFixed(1)}s] page closed`));
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); if (/effects/.test(message.text())) console.error(message.text().slice(0, 600)); });
const results = [];
const check = async (name, run) => {
  if (only && !name.startsWith(only) && name !== 'no page errors') return;
  try { await run(); results.push(`ok    ${name}`); }
  catch (error) { results.push(`FAIL  ${name}\n      ${String(error.message).split('\n')[0]}`); process.exitCode = 1; }
};
const save = async (name, base64) => fs.writeFile(path.join(out, `${name}.png`), Buffer.from(base64, 'base64'));

try {
  // In-page helpers. live.make() builds a fresh renderer on a fresh canvas with a TestSource.
  await page.evaluate(async () => {
    const m = await import('./live.js');
    const STEP = 1 / 60;
    window.live = {
      m, STEP,
      // options.figure: a person-shaped figure instead of the discs. The source can be swapped with swap().
      make(change, options = {}) {
        window.live.current?.renderer.dispose();
        const old = document.querySelector('#a'), canvas = old.cloneNode(); old.replaceWith(canvas);
        const first = new m.TestSource(); first.figure = !!options.figure;
        const holder = { source: first }, made = { providers: 0 };
        const frames = { get element() { return holder.source.element; }, get frameId() { return holder.source.frameId; } };
        const renderer = m.installLiveChecks(new m.LiveRenderer(canvas, frames, () => { made.providers++; return made.provider = new m.TestMaskProvider(() => holder.source); }, { makeDepth: () => made.depth = new m.TestDepthProvider(() => holder.source) }));
        const settings = m.defaultLiveSettings(); settings.quality = 720; change?.(settings); renderer.settings = settings;
        const current = { get source() { return holder.source; }, renderer, canvas, made,
          swap() { const next = new m.TestSource(); next.figure = holder.source.figure; holder.source = next; return next; } };
        return window.live.current = current;
      },
      run(frames) { const { source, renderer } = window.live.current; for (let i = 0; i < frames; i++) { source.advance(STEP); renderer.frame(STEP); } },
      // The canvas as 8-bit RGBA, row 0 at the top. Must be called in the same task as the last frame.
      pixels() {
        const { canvas } = window.live.current, copy = new OffscreenCanvas(canvas.width, canvas.height), context = copy.getContext('2d', { willReadFrequently: true });
        context.drawImage(canvas, 0, 0);
        return { data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
      },
      async png() {
        const { canvas, renderer } = window.live.current, copy = new OffscreenCanvas(canvas.width, canvas.height); renderer.frame(0); copy.getContext('2d').drawImage(canvas, 0, 0);
        const bytes = new Uint8Array(await (await copy.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s);
      },
      // Fraction of pixels whose colour differs from `ground` (0 or 255) by more than `tolerance` in any channel,
      // inside the band of rows [top, bottom) given as fractions of the height from the top.
      painted(ground, tolerance = 8, top = 0, bottom = 1) {
        const { data, width, height } = window.live.pixels(); let count = 0, total = 0, sx = 0, sy = 0, max = 0;
        for (let y = Math.floor(top * height); y < Math.floor(bottom * height); y++) for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4, d = Math.max(Math.abs(data[i] - ground), Math.abs(data[i + 1] - ground), Math.abs(data[i + 2] - ground));
          total++; if (d > max) max = d; if (d > tolerance) { count++; sx += x / width; sy += y / height; }
        }
        return { fraction: count / total, x: count ? sx / count : 0, y: count ? sy / count : 0, max };
      },
    };
  });

  if (performanceRun) {
    // Drive real display frames with the synthetic source and optionally encode the operator preview.
    const measure = (seconds, relay, quality = 1080, preset = null) => page.evaluate(async ([seconds, relay, quality, preset]) => {
      const { source, renderer, canvas } = window.live.make(s => { s.quality = quality; if (preset) { s.look = 'relief'; s.relief = preset.settings; } });
      let last = performance.now(), sent = 0, busy = false, running = true; const gaps = [];
      const small = new OffscreenCanvas(480, 270), context = small.getContext('2d');
      renderer.start();
      const tick = now => { if (!running) return; gaps.push(now - last); source.advance((now - last) / 1000); last = now;
        if (relay && !busy && now - sent >= 100) { sent = now; busy = true; context.drawImage(canvas, 0, 0, 480, 270); small.convertToBlob({ type: 'image/jpeg', quality: .7 }).then(b => b.arrayBuffer()).finally(() => { busy = false; }); }
        requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      await new Promise(r => setTimeout(r, 2000)); gaps.length = 0; renderer.stats();
      await new Promise(r => setTimeout(r, seconds * 1000)); running = false;
      const stats = renderer.stats(); renderer.stop(); renderer.frame(0); const painted = window.live.painted(0).fraction; gaps.sort((a, b) => a - b);
      return { seconds, relay, quality, preset: preset?.name, fps: stats.fps, worstMs: stats.worstMs, medianMs: gaps[gaps.length >> 1], p99Ms: gaps[Math.floor(gaps.length * .99)], over25ms: gaps.filter(g => g > 25).length, frames: stats.frames, painted };
    }, [seconds, relay, quality, preset]);
    const length = Number(process.env.LIVE_PERF_SECONDS) || 120;
    const runs = [];
    if (reliefPerf) {
      const presets = await page.evaluate(() => window.live.m.RELIEF_PRESETS);
      runs.push(await measure(length, true, 720, presets[0]));
      for (const preset of presets) runs.push(await measure(length, true, 1080, preset));
    } else runs.push(await measure(length, false), await measure(Math.ceil(length / 2), true));
    await fs.writeFile(path.join(out, reliefPerf ? 'relief-performance.json' : 'performance.json'), JSON.stringify(runs, null, 2));
    console.log(JSON.stringify(runs, null, 2));
    await app.close();
    process.exit(0);
  }
  // Strata: a line far from the body sits on the sum of everything before it, so camera flicker is measured in lines there.
  const strataShake = (change, trouble, seconds = 3) => page.evaluate(async ([change, trouble, seconds]) => {
    const { source, renderer, made } = window.live.make(s => { s.look = 'strata'; Object.assign(s.strata, change); }, { figure: true });
    source.moving = false; source.signalDemo = true;
    const c = source.element.getContext('2d'), w = source.element.width, h = source.element.height, tiles = [];
    let random = 7; const rand = () => (random = (random * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 6; n++) { const t = new OffscreenCanvas(w, h), x = t.getContext('2d'), d = x.createImageData(w, h);
      for (let i = 0; i < d.data.length; i += 4) { const v = rand() < .5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = rand() * trouble.noise * 510; } x.putImageData(d, 0, 0); tiles.push(t); }
    let frame = -1, patched = false;
    const tops = [], STEP = 1 / 60, W = 1280, H = 720, density = 20 * 2 ** (5 * renderer.settings.strata.density);
    for (let i = 0; i < (1 + seconds) * 60; i++) {
      source.brightness = trouble.light && i > 60 ? (Math.floor((i - 60) / 45) % 2) * trouble.light : 0;
      source.advance(STEP);
      if (source.frameId !== frame) { frame = source.frameId; if (trouble.noise) c.drawImage(tiles[frame % 6], 0, 0); }
      renderer.frame(STEP);
      if (made.provider && !patched && trouble.edge) { patched = true; const submit = made.provider.submit.bind(made.provider), latest = made.provider.latest.bind(made.provider);
        made.provider.submit = (f, id) => { submit(f, id); const m = latest(); if (!m) return; const dx = Math.round(rand() * 2 - 1), dy = Math.round(rand() * 2 - 1), old = m.data.slice();
          for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) m.data[y * m.width + x] = old[Math.min(m.height - 1, Math.max(0, y + dy)) * m.width + Math.min(m.width - 1, Math.max(0, x + dx))]; }; }
      if (i < 60 || i % 3) continue;
      const half = new Uint16Array(W * H * 4); renderer.renderer.readRenderTargetPixels(renderer.look.subject.read, 0, 0, W, H, half);
      const row = [];
      for (let x = 480; x < 800; x += 4) { let sum = 0; for (let y = Math.round(H * .55); y < H; y++) { const v = window.live.m.fromHalf(half[(y * W + x) * 4]); sum += v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055; } row.push(sum / H * density); }
      tops.push(row);
    }
    // Per column, how far the outermost line wanders from its own middle, and how far it moves between readings (50 ms).
    const wander = [], jumps = [];
    for (let x = 0; x < tops[0].length; x++) { const v = tops.map(r => r[x]), sorted = [...v].sort((a, b) => a - b), mid = sorted[v.length >> 1]; if (mid < 2) continue;
      wander.push(Math.max(...v.map(n => Math.abs(n - mid)))); for (let i = 1; i < v.length; i++) jumps.push(Math.abs(v[i] - v[i - 1])); }
    const at = (list, q) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];
    return { columns: wander.length, lines: Math.max(...tops[0]), wander: at(wander, .9), jump: at(jumps, .95) };
  }, [change, trouble, seconds]);
  await check('Strata holds its lines still over a noisy, flickering, badly cut-out camera', async () => {
    const rows = [];
    for (const [name, trouble] of [['noise', { noise: .04 }], ['edge', { edge: 1 }], ['light', { light: .08 }], ['all', { noise: .04, edge: 1, light: .08 }]])
      for (const steady of [0, .12, .3]) rows.push({ name, steady, ...await strataShake({ steady }, trouble) });
    console.log(rows.map(r => `      ${r.name} steady ${r.steady}: ${r.columns} columns, ${r.lines.toFixed(0)} lines, wander ${r.wander.toFixed(2)}, jump ${r.jump.toFixed(2)}`).join('\n'));
    const at = (name, steady) => rows.find(r => r.name === name && r.steady === steady);
    assert.ok(at('all', .12).columns > 10, 'no body found');
    assert.ok(at('all', .12).jump < .25, `lines jump ${at('all', .12).jump.toFixed(2)} of a line in 50 ms`);
  });
  await check('Strata keeps a still person, forgets a swapped source, mirrors, and is dark with nobody there', async () => {
    const r = await page.evaluate(() => {
      const lit = () => window.live.painted(0, 24), set = (change, figure = true) => { const c = window.live.make(s => { s.look = 'strata'; s.strata.angle = 90; s.strata.pivot = 0; change?.(s); }, { figure }); c.source.signalDemo = figure; return c; };
      const c = set(); c.source.moving = false; window.live.run(90); const start = lit();
      for (let i = 0; i < 45 * 60; i += 6) { c.source.advance(.1); c.renderer.frame(.1); } const late = lit();
      // A dancer off to one side, mirrored and not.
      const side = mirror => { const d = set(s => { s.mirror = mirror; }); d.source.moving = false; d.source.aim(.95, .5); window.live.run(120); return lit().x; };
      const right = side(false), left = side(true);
      const swapped = set(); swapped.source.moving = false; window.live.run(90);
      const next = swapped.swap(); next.figure = true; next.crowd = 'empty'; window.live.run(3); const gone = lit();
      const nobody = set(); nobody.source.crowd = 'empty'; window.live.run(90); const empty = lit();
      const room = set(s => { s.strata.removeBackground = false; }, false); window.live.run(90); const whole = lit(); const asked = room.made.providers;
      return { start, late, left, right, gone, empty, whole, asked };
    });
    console.log(`      still ${r.start.fraction.toFixed(3)} then ${r.late.fraction.toFixed(3)}; mirrored ${r.left.toFixed(2)} / ${r.right.toFixed(2)}; swapped ${r.gone.fraction}; nobody ${r.empty.fraction}; whole picture ${r.whole.fraction.toFixed(3)}`);
    assert.ok(r.start.fraction > .04 && Math.abs(r.late.fraction / r.start.fraction - 1) < .15, 'a still person changed');
    assert.ok(r.right > .55 && Math.abs(r.left + r.right - 1) < .06, 'mirror');
    assert.equal(r.gone.fraction, 0, 'the old source is still showing'); assert.equal(r.empty.fraction, 0);
    assert.ok(r.whole.fraction > .02 && r.asked === 0, 'without background removal');
  });
  await check('Strata draws a 1080 frame in time', async () => {
    const cost = await page.evaluate(() => {
      const time = look => { const { source, renderer } = window.live.make(s => { s.look = look; s.quality = 1080; }, { figure: true }), gl = renderer.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), runs = [];
        for (let i = 0; i < 140; i++) { source.advance(1 / 60); const at = performance.now(); renderer.frame(1 / 60); sync(); if (i > 40) runs.push(performance.now() - at); }
        return runs.sort((a, b) => a - b)[runs.length >> 1]; };
      return { paint: time('paint'), signal: time('signal'), strata: time('strata') };
    });
    console.log(`      whole Live frame: Paint ${cost.paint.toFixed(2)}, Signal Melt ${cost.signal.toFixed(2)}, Strata ${cost.strata.toFixed(2)} ms`);
    assert.ok(cost.strata < 8, `${cost.strata.toFixed(1)} ms`);
  });
  await check('Strata sheet: every start over a dancer, a crowd and a head', async () => {
    const head = await fs.readFile(process.env.STRATA_HEAD ?? path.join(root, 'work/live/head.png')).then(b => b.toString('base64'), () => null);
    const data = await page.evaluate(async head => {
      const m = window.live.m, starts = m.STRATA_LIVE_STARTS, W = 640, H = 360, sheet = new OffscreenCanvas(W * 3, H * starts.length), x = sheet.getContext('2d');
      const face = head && await createImageBitmap(await (await fetch('data:image/png;base64,' + head)).blob());
      for (const [row, start] of starts.entries()) for (let col = 0; col < 3; col++) {
        const { source, renderer, made, canvas } = window.live.make(s => { s.look = 'strata'; s.mirror = false; s.quality = 1080; Object.assign(s.strata, start.values); s.strata.shape = start.shape; }, { figure: true });
        source.signalDemo = col !== 1; if (col === 1) source.crowd = 'three';
        const c = source.element.getContext('2d');
        for (let i = 0; i < 100; i++) {
          source.advance(1 / 60);
          if (col === 2 && face) { c.drawImage(face, 0, 0, source.element.width, source.element.height);
            if (made.provider && !made.patched) { made.patched = true; const small = new OffscreenCanvas(256, 144), g = small.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(1px)'; g.drawImage(face, 0, 0, 256, 144);
              const px = g.getImageData(0, 0, 256, 144).data, mask = new Uint8Array(256 * 144); for (let k = 0; k < mask.length; k++) mask[k] = px[k * 4] > 5 ? 255 : 0;
              const latest = made.provider.latest.bind(made.provider); made.provider.latest = () => { const v = latest(); if (v) v.data.set(mask); return v; }; } }
          renderer.frame(1 / 60);
        }
        x.imageSmoothingQuality = 'high'; x.drawImage(canvas, col * W, row * H, W, H); x.fillStyle = '#fff'; x.font = 'bold 15px sans-serif'; x.fillText(start.label, col * W + 6, row * H + 18);
      }
      const bytes = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s);
    }, head);
    await save('strata-sheet', data);
  });
  await check('Bender sheet: every start over a dancer mid-swing, later, and a crowd', async () => {
    const data = await page.evaluate(async () => {
      const m = window.live.m, colours = Object.keys(m.BENDER_COLOURS), rows = [...m.BENDER_STARTS.map(s => [s, 'ember']), ...colours.slice(1).map(c => [m.BENDER_STARTS[0], c])];
      const W = 800, H = 450, sheet = new OffscreenCanvas(W * 3, H * rows.length), x = sheet.getContext('2d'); x.imageSmoothingQuality = 'high';
      for (const [row, [start, colour]] of rows.entries()) for (let col = 0; col < 3; col++) {
        const { source, canvas } = window.live.make(s => { s.look = 'bender'; s.quality = 1080; Object.assign(s.bender, start.values, { colours: colour }); }, { figure: true });
        if (col === 2) source.crowd = 'eight'; else source.signalDemo = true;
        window.live.run([155, 205, 240][col]);
        x.drawImage(canvas, col * W, row * H, W, H); x.fillStyle = '#fff'; x.font = 'bold 15px sans-serif'; x.fillText(`${start.label} ${colour}`, col * W + 6, row * H + 18);
      }
      const bytes = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s);
    });
    await save('bender-sheet', data);
  });
  await check('Bender: solid body, thrown smoke, a dark empty room, Reverse and a standing person', async () => {
    const r = await page.evaluate(() => {
      // How much is lit, and how much of that is outside people (row 0 of the canvas is the top).
      const read = () => { const { data, width, height } = window.live.pixels(), { people } = window.live.current.renderer.readPeople(); let lit = 0, outside = 0, inside = 0, body = 0;
        for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) { const i = (y * width + x) * 4, on = Math.max(data[i], data[i + 1], data[i + 2]) > 60;
          const p = people.data[(Math.floor((1 - (y + .5) / height) * people.height) * people.width + Math.floor(x / width * people.width)) * 4];
          if (p > .8) { body++; if (on) inside++; } else if (p < .05 && on) outside++; if (on) lit++; }
        const n = width * height / 16; return { lit: lit / n, outside: outside / n, inside: body ? inside / body : 0, body: body / n }; };
      const make = (change, set) => { const c = window.live.make(s => { s.look = 'bender'; change?.(s); }, { figure: true }); set?.(c.source); return c; };
      const dance = s => { s.signalDemo = true; };
      make(null, dance); window.live.run(260); const plain = read();
      make(s => { s.bender.smoke = 0; s.bender.smoulder = 0; }, dance); window.live.run(260); const dry = read();
      make(null, s => { s.crowd = 'empty'; }); window.live.run(260); const empty = read();
      const standing = make(); window.live.run(180); standing.source.standing = true; window.live.run(2700); const stood = read();
      make(s => { s.reverse.on = true; }, dance); window.live.run(260); const reverse = read();
      const c = make(null, dance); window.live.run(130); const gl = c.renderer.renderer.getContext(), px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      c.renderer.settings.quality = 1080; window.live.run(5); finish(); const t = performance.now(); window.live.run(60); finish();
      return { plain, dry, empty, stood, reverse, ms: (performance.now() - t) / 60 };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.plain.inside > .97, 'the body has holes'); assert.ok(r.plain.outside > .02 && r.plain.outside > r.dry.outside * 1.5, 'no smoke was thrown');
    assert.ok(r.empty.lit < .001, 'an empty room is lit'); assert.ok(r.stood.inside > .97 && r.stood.body > .03, 'a standing person faded');
    assert.ok(r.reverse.inside < .02 && r.reverse.outside > .02, 'Reverse lights people, or nothing else'); assert.ok(r.ms < 12, `${r.ms.toFixed(1)} ms a frame`);
  });
  // The library looks (src/live/library.ts). Every one of them answers people, is worth looking at with nobody there, keeps its light
  // off people in Reverse and leaves room in the frame.
  const LIBRARY = await page.evaluate(() => window.live.m.LIBRARY_KINDS);
  for (const look of LIBRARY) await check(`library: ${look} answers people, is alive when empty, keeps off them in Reverse and is quick`, async () => {
    const r = await page.evaluate(async look => {
      const pause = () => new Promise(done => setTimeout(done)), run = async n => { for (let i = 0; i < n; i += 20) { window.live.run(Math.min(20, n - i)); await pause(); } window.live.run(1); };
      const small = () => { const { data, width, height } = window.live.pixels(), out = []; for (let y = 4; y < height; y += 8) for (let x = 4; x < width; x += 8) { const i = (y * width + x) * 4; out.push(Math.max(data[i], data[i + 1], data[i + 2]), Math.min(data[i], data[i + 1], data[i + 2])); } return out; };
      const lit = a => a.filter((v, i) => i % 2 === 0 && v > 24).length / (a.length / 2), white = a => a.filter((v, i) => i % 2 && v > 250).length / (a.length / 2), apart = (a, b) => a.reduce((sum, v, i) => sum + (i % 2 ? 0 : Math.abs(v - b[i])), 0) / (a.length / 2);
      const make = async (set, frames, change) => { const c = window.live.make(s => { s.look = look; s.mirror = false; change?.(s); }, { figure: true }); set(c.source); await run(frames); return small(); };
      const empty = await make(s => { s.crowd = 'empty'; }, 200), later = (await run(60), small()), one = await make(s => { s.signalDemo = true; }, 250), crowd = await make(s => { s.crowd = 'eight'; }, 250);
      await make(s => { s.signalDemo = true; }, 250, s => { s.reverse.on = true; });
      const { data, width, height } = window.live.pixels(), { people } = window.live.current.renderer.readPeople(); let body = 0, inside = 0, outside = 0;
      for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) { const i = (y * width + x) * 4, on = Math.max(data[i], data[i + 1], data[i + 2]) > 40, q = people.data[(Math.floor((1 - (y + .5) / height) * people.height) * people.width + Math.floor(x / width * people.width)) * 4]; if (q > .8) { body++; if (on) inside++; } else if (q < .05 && on) outside++; }
      const c = window.live.make(s => { s.look = look; s.quality = 1080; }, { figure: true }); c.source.crowd = 'eight'; await run(150);
      const gl = c.renderer.renderer.getContext(), px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); finish();
      const runs = []; for (let k = 0; k < 4; k++) { const t = performance.now(); window.live.run(15); finish(); runs.push((performance.now() - t) / 15); }
      return { empty: lit(empty), drift: apart(empty, later), person: apart(empty, one), crowd: apart(one, crowd), white: Math.max(white(one), white(crowd)), inside: inside / body, outside: outside / (width * height / 16), ms: Math.min(...runs), gl: gl.getError() };
    }, look);
    console.log(`      ${look}: ` + JSON.stringify(r, (k, v) => typeof v === 'number' ? Number(v.toFixed(3)) : v));
    assert.ok(r.empty > .002, 'an empty room is black'); if (look !== 'feed') assert.ok(r.drift > .05, 'an empty room is a still picture'); assert.ok(r.person > 2, 'somebody dancing changes little');
    assert.ok(r.crowd > 2, 'eight people look like one'); assert.ok(r.white < .05, 'a full room is a white sheet');
    assert.ok(r.inside < .03 && r.outside > .02, 'Reverse lights people, or nothing else'); assert.ok(r.ms < 12, `${r.ms.toFixed(1)} ms a frame`); assert.equal(r.gl, 0);
  });
  await check('Reverse mirrors a camera that faces the people, and the hole in the picture goes with them', async () => {
    const at = await page.evaluate(() => [true, false].map(mirror => {
      const c = window.live.make(s => { s.look = 'signal'; s.mirror = mirror; s.reverse.on = true; }, { figure: true }); c.source.moving = false; c.source.aim(.8, .5); window.live.run(150);
      const { data, width, height } = window.live.pixels(), { people } = c.renderer.readPeople(); let n = 0, x = 0, lit = 0, body = 0;
      for (let v = 0; v < people.height; v++) for (let u = 0; u < people.width; u++) { const q = people.data[(v * people.width + u) * 4]; if (q <= .8) continue; n++; x += (u + .5) / people.width;
        const i = (Math.floor((1 - (v + .5) / people.height) * height) * width + Math.floor((u + .5) / people.width * width)) * 4; body++; if (Math.max(data[i], data[i + 1], data[i + 2]) > 40) lit++; }
      return { n, x: x / n, lit: lit / body };
    }));
    console.log('      ' + JSON.stringify(at)); const [on, off] = at;
    assert.ok(on.n > 50 && off.n > 50, 'nobody found'); assert.ok(Math.abs(off.x - .5) > .1 && Math.abs(on.x + off.x - 1) < .03, 'the figure did not swap sides');
    assert.ok(on.lit < .05 && off.lit < .05, 'the picture lands on the person');
  });
  // Camera's effects (src/live/effects.ts): Create's rack over whatever Camera shows.
  await page.evaluate(() => {
    const { m } = window.live;
    window.fx = {
      // Real time passes, so shaders being built in the background are done.
      async settle(n = 4) { for (let i = 0; i < n; i++) { window.live.run(2); await new Promise(done => setTimeout(done, 30)); } },
      async built() { const { renderer } = window.live.current; for (let i = 0; i < 600; i++) { window.live.run(1); const studio = renderer.effects?.studio; if (studio?.treatState === 'ready' && studio.warming === false && !studio.nextUnbuilt()) return true; await new Promise(done => setTimeout(done, 20)); } return false; },
      set(effects) { const { renderer } = window.live.current; renderer.settings = { ...renderer.settings, effects: { params: {}, on: 'all', ...effects } }; },
      /** One effect as its switch turns it on. */
      one(id, on = 'all') { const layer = m.effectsLayer({ params: {}, on }, m.HOT_SIGNAL), definitions = m.effectsDefinitions(layer), effect = m.finishEffectsFor(layer, definitions).find(e => e.id === id); return m.keepEffects(m.toggleFinishEffect(m.addFinishEffect(layer, effect, definitions), effect, definitions), on); },
      ids() { const layer = m.effectsLayer({ params: {}, on: 'all' }, m.HOT_SIGNAL); return m.finishEffectsFor(layer, m.effectsDefinitions(layer)).map(e => e.id); },
      /** The same moment again, so two pictures differ only by what was set: at once, without the fade a whole step gets while it plays (src/core/step-fade.ts). */
      shot() { const studio = window.live.current.renderer.effects?.studio; if (studio) { studio.stepFrom = null; studio.stepAge = Infinity; } window.live.current.renderer.frame(0); return window.live.pixels(); },
      apart(a, b, limit = 0) { let sum = 0, most = 0, over = 0, n = 0; for (let i = 0; i < a.data.length; i += 4) for (let c = 0; c < 3; c++) { const d = Math.abs(a.data[i + c] - b.data[i + c]); sum += d; if (d > most) most = d; if (d > limit) over++; n++; } return { mean: sum / n, most, over: over / n }; },
    };
  });
  const LOOKS = await page.evaluate(() => Object.keys(window.live.m.LOOK_LABELS));
  await check('effects: an effect at rest leaves every look exactly as it is', async () => {
    const r = {};
    for (const look of LOOKS) r[look] = await page.evaluate(async look => {
      window.live.make(s => { s.look = look; s.mirror = false; }, { figure: true }).source.crowd = 'eight'; window.live.run(120);
      const { renderer } = window.live.current, before = window.fx.shot(), again = window.fx.shot(); window.fx.set({ params: { tonePivot: .3 } });
      // Held still while the shaders build.
      for (let i = 0; i < 400 && !(renderer.effects?.studio.treatState === 'ready'); i++) { renderer.frame(0); await new Promise(done => setTimeout(done, 10)); }
      const after = window.fx.shot(), lit = renderer.effects.studio.treating; return { noise: window.fx.apart(before, again), apart: window.fx.apart(before, after, 3), lit, gl: renderer.renderer.getContext().getError() };
    }, look);
    // Morphogen, Dust, Statue and Scan move even in no time at all, so they are only asked to run.
    for (const [look, v] of Object.entries(r)) { assert.ok(v.lit, `${look}: the effects did not run`); if (v.noise.most <= 3) assert.ok(v.apart.mean < v.noise.mean + .05 && v.apart.most <= 3, `${look} changed`); assert.equal(v.gl, 0, look); }
  });
  await check('effects: every one offered changes the camera, on a plain feed and over a look, and none stops the picture', async () => {
    for (const look of ['feed', 'shadows']) {
      const r = await page.evaluate(async look => {
        const { source, renderer } = window.live.make(s => { s.look = look; s.mirror = false; }, { figure: true }); source.signalDemo = true; window.live.run(60);
        window.fx.set({ params: { tonePivot: .3 } }); const built = await window.fx.built(), out = [], tiles = [];
        for (const id of window.fx.ids()) {
          const started = performance.now(); window.fx.set(window.fx.one(id)); window.live.run(1); const first = performance.now() - started; await window.fx.settle(6); window.live.run(16);
          // Some come and go: the fullest of a few moments counts.
          let most = 0; const moment = () => { const on = renderer.settings, a = window.fx.shot(); renderer.settings = { ...on, effects: { params: { tonePivot: .3 }, on: 'all' } }; const d = window.fx.apart(a, window.fx.shot()).mean; renderer.settings = on; most = Math.max(most, d); };
          if (id === 'drop' || id === 'punch' || id === 'jolt') for (let k = 0; k < 12; k++) { window.live.run(7); moment(); }
          const shown = window.fx.shot(), copy = new OffscreenCanvas(320, 180); copy.getContext('2d').drawImage(window.live.current.canvas, 0, 0, 320, 180); tiles.push(copy);
          renderer.settings = { ...renderer.settings, effects: { params: { tonePivot: .3 }, on: 'all' } }; const plain = window.fx.shot();
          out.push({ id, apart: +Math.max(most, window.fx.apart(shown, plain).mean).toFixed(2), first: Math.round(first), gl: renderer.renderer.getContext().getError(), failed: !!renderer.effectsFailed });
        }
        const sheet = new OffscreenCanvas(320 * 7, 200 * Math.ceil(tiles.length / 7)), g = sheet.getContext('2d'); g.font = '14px sans-serif'; g.fillStyle = '#fff';
        tiles.forEach((t, i) => { g.drawImage(t, i % 7 * 320, Math.floor(i / 7) * 200); g.fillText(out[i].id, i % 7 * 320 + 4, Math.floor(i / 7) * 200 + 195); });
        const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { built, out, png: btoa(s) };
      }, look);
      await save(`effects-${look}`, r.png);
      console.log(`      ${look}: ` + r.out.map(e => `${e.id} ${e.apart}`).join(', ') + `; slowest first frame ${Math.max(...r.out.map(e => e.first))} ms`);
      for (const e of r.out) if (e.gl || e.failed) console.log(`      ${e.id}: graphics error ${e.gl}, failed ${e.failed}`);
      assert.ok(r.built, 'the shaders were not built'); assert.ok(r.out.length > 38, `${r.out.length} effects`); assert.ok(!r.out.some(e => e.id === 'time'));
      // Three have no amount: they are added at rest.
      assert.deepEqual(r.out.filter(e => e.gl || e.failed || (e.apart < .15 && !['colour', 'tone', 'balance'].includes(e.id))), [], look);
    }
  });
  await check('effects: on people, behind them, near or far, the rest of the picture is left alone', async () => {
    const r = await page.evaluate(async () => {
      const { source, renderer } = window.live.make(s => { s.look = 'feed'; s.mirror = false; }, { figure: true }); source.signalDemo = true; window.live.run(90);
      window.fx.set({ params: { exposure: .25 } }); await window.fx.built(); const plain = (window.fx.set({ params: { tonePivot: .3 } }), window.fx.shot()), out = {};
      for (const on of ['people', 'background', 'near', 'far']) {
        window.fx.set({ params: { exposure: .25 }, on }); window.live.run(40); const treated = window.fx.shot(); window.fx.set({ params: { tonePivot: .3 }, on }); const base = window.fx.shot(), { people } = renderer.readPeople(); let body = 0, room = 0, nb = 0, nr = 0;
        for (let v = 0; v < people.height; v++) for (let u = 0; u < people.width; u++) { const q = people.data[(v * people.width + u) * 4], i = (Math.floor((1 - (v + .5) / people.height) * plain.height) * plain.width + Math.floor((u + .5) / people.width * plain.width)) * 4, d = Math.abs(treated.data[i] - base.data[i]) / Math.max(24, base.data[i]);
          if (q > .95) { body += d; nb++; } else if (q < .02) { room += d; nr++; } }
        out[on] = { body: body / nb, room: room / nr };
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r, (k, v) => typeof v === 'number' ? Number(v.toFixed(3)) : v));
    for (const on of ['people', 'near']) assert.ok(r[on].body > .2 && r[on].room < .1, on); for (const on of ['background', 'far']) assert.ok(r[on].room > .2 && r[on].body < .05, on);
  });
  await check('effects: glow and feedback still keep off people in Reverse, a strobing one is held by the Output guard, and trouble leaves the plain picture', async () => {
    const r = await page.evaluate(async () => {
      let c = window.live.make(s => { s.look = 'shadows'; s.mirror = false; s.reverse.on = true; }, { figure: true }); c.source.signalDemo = true;
      window.fx.set({ params: { glowMix: 1, echo: .9, echoZoom: 1.03 } }); await window.fx.built(); window.live.run(120);
      const { data, width, height } = window.live.pixels(), { people } = c.renderer.readPeople(); let body = 0, inside = 0;
      for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) { const i = (y * width + x) * 4, q = people.data[(Math.floor((1 - (y + .5) / height) * people.height) * people.width + Math.floor(x / width * people.width)) * 4]; if (q > .8) { body++; if (Math.max(data[i], data[i + 1], data[i + 2]) > 40) inside++; } }
      const mean = () => { const { data } = window.live.pixels(); let sum = 0, n = 0; for (let i = 0; i < data.length; i += 4 * 41) { sum += data[i + 1]; n++; } return sum / n; };
      const strobe = guard => { c.renderer.flashGuard = guard; let last = mean(), moved = 0; for (let i = 0; i < 60; i++) { c.renderer.settings.effects.params.exposure = i % 6 < 3 ? .25 : 2; c.renderer.settings = { ...c.renderer.settings, effects: { ...c.renderer.settings.effects } }; window.live.run(1); const now = mean(); moved += Math.abs(now - last); last = now; } return moved; };
      c = window.live.make(s => { s.look = 'feed'; s.feed.bright = 1; }, { figure: true }); window.fx.set({ params: { exposure: 1.5 } }); await window.fx.built(); const free = strobe(false), held = strobe(true);
      c.renderer.flashGuard = false; window.fx.set({ params: { exposure: .25 } }); window.live.run(2); const dark = mean(), studio = c.renderer.effects.studio, real = studio.renderFrame; studio.renderFrame = () => { throw new Error('effects: thrown by the check'); }; window.live.run(2); const thrown = mean();
      studio.renderFrame = real; window.fx.set({ params: { exposure: .25 } }); window.live.run(2); return { inside: inside / body, free, held, dark, thrown, again: mean(), drawn: c.renderer.framesDrawn };
    });
    console.log('      ' + JSON.stringify(r, (k, v) => typeof v === 'number' ? Number(v.toFixed(3)) : v));
    assert.ok(r.inside < .03, 'light on people'); assert.ok(r.held < r.free * .6, 'the guard let it strobe'); assert.ok(r.thrown > r.dark * 1.5 && Math.abs(r.again - r.dark) < 2);
  });
  await check('effects: they come back after the graphics card resets', async () => {
    const r = await page.evaluate(async () => {
      const mean = () => { const { data } = window.live.pixels(); let sum = 0, n = 0; for (let i = 0; i < data.length; i += 4 * 41) { sum += data[i + 1]; n++; } return sum / n; };
      const c = window.live.make(s => { s.look = 'feed'; }, { figure: true }), gl = c.renderer.renderer.getContext(), at = {}, note = name => { const e = gl.getError(); if (e) at[name] = e; }; window.live.run(5); const plain = mean(); window.fx.set({ params: { exposure: .25, echo: .5, crtAmount: .2 } }); await window.fx.built(); window.live.run(5); const before = mean(); note('before');
      const card = c.renderer.loseContextForCheck(); card.lose(); await new Promise(done => setTimeout(done, 200)); window.live.run(3); note('lost'); card.restore(); await new Promise(done => setTimeout(done, 200)); note('restored'); window.live.run(1); note('first'); await window.fx.built(); note('built'); window.live.run(30);
      return { plain, before, after: mean(), failed: !!c.renderer.effectsFailed, gl: gl.getError(), at };
    });
    console.log('      ' + JSON.stringify(r)); assert.ok(r.before < r.plain * .8 && Math.abs(r.after - r.before) < r.before * .15 + 2 && !r.failed && !r.gl);
  });
  await check('people: reaching, moving and stepping aside drive a slider and an effect, and nobody lets them rest', async () => {
    const r = await page.evaluate(async () => {
      const link = (id, input, target, amount) => ({ id, input, target, mode: 'modulate', amount, low: 0, high: 1, attackMs: 0, releaseMs: 0, on: true, name: '' });
      const { source, renderer } = window.live.make(s => { s.look = 'feed'; s.mirror = false; s.links = [link('a', 'body.near', 'live.feed.tint', 1)]; }, { figure: true });
      // Real time passes between frames, so the small picture of the people comes back.
      const run = async (n, each = () => {}) => { for (let i = 0; i < n; i++) { window.live.run(1); await new Promise(done => setTimeout(done, 4)); each({ ...renderer.bodies.signals }); } };
      await run(90); source.standing = true; await run(240); const still = { ...renderer.bodies.signals }, tint = renderer.drawn.feed.tint, set = renderer.settings.feed.tint;
      source.standing = false; source.signalDemo = true; const seen = []; await run(420, s => seen.push([s, source.figurePlace().x]));
      const most = key => Math.max(...seen.map(([s]) => s[key])), side = Math.max(...seen.slice(60).map(([s, x]) => Math.abs(s['body.side'] - x)));
      window.fx.set({ params: { tonePivot: .3 }, links: [link('b', 'body.near', 'exposure', -1)] }); await window.fx.built(); await run(20); const linked = window.fx.shot(); window.fx.set({ params: { tonePivot: .3 } }); const moved = window.fx.apart(linked, window.fx.shot()).mean;
      source.drawPeople = () => {}; await run(120); const nobody = { ...renderer.bodies.signals }, back = renderer.drawn.feed.tint;
      renderer.settings = { ...renderer.settings, links: [] }; window.live.run(2);
      return { still, tint, set, move: most('body.move'), up: most('body.up'), wide: most('body.wide'), side, moved, nobody, back, stopped: renderer.bodies === null, gl: renderer.renderer.getContext().getError() };
    });
    console.log('      ' + JSON.stringify(r)); assert.ok(r.still['body.up'] < .15 && r.still['body.wide'] < .15 && r.still['body.near'] > .2);
    assert.ok(r.tint > r.set + .2 && r.move > .3 && r.up > .3 && r.wide > .3 && r.side < .15 && r.moved > 2 && Math.abs(r.back - r.set) < .01 && r.nobody['body.near'] === 0 && r.stopped && !r.gl);
  });
  await check('effects: four heavy ones over a depth look draw a 1080 frame in time', async () => {
    const r = await page.evaluate(async () => {
      const c = window.live.make(s => { s.look = 'statue'; s.quality = 1080; }, { figure: true }); c.source.crowd = 'eight'; window.live.run(60);
      const gl = c.renderer.renderer.getContext(), px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), time = () => { const runs = []; for (let k = 0; k < 4; k++) { finish(); const t = performance.now(); window.live.run(15); finish(); runs.push((performance.now() - t) / 15); } return Math.min(...runs); };
      const plain = time(); window.fx.set({ params: { tonePivot: .3 } }); await window.fx.built(); const resting = time(), all = {};
      for (const params of [{ glowMix: .6 }, { echo: .8, echoZoom: 1.02 }, { crtAmount: 1 }, { neonAmount: 1 }, { sortAmount: 1 }, { glowMix: .6, echo: .8, crtAmount: 1, neonAmount: 1 }]) { window.fx.set({ params }); await window.fx.settle(8); all[Object.keys(params).join('+')] = +(time() - plain).toFixed(2); }
      return { plain, resting: resting - plain, all };
    });
    console.log('      ' + JSON.stringify(r, (k, v) => typeof v === 'number' ? Number(v.toFixed(2)) : v)); assert.ok(r.resting < 2); assert.ok(r.all['glowMix+echo+crtAmount+neonAmount'] < 10);
  });
  await check('library: Strings and Pool answer the sound with no links', async () => {
    for (const [look, change] of [['strings', { wind: 0 }], ['pool', { swell: 0, rain: .01 }]]) {
      const [quiet, loud] = await page.evaluate(([look, change]) => { const random = Math.random; Math.random = () => .5; try { return [false, true].map(loud => {
        const { source, renderer } = window.live.make(s => { s.look = look; Object.assign(s[look], change); }, { figure: true }); source.crowd = 'empty';
        const shot = () => { const { data } = window.live.pixels(), out = []; for (let i = 0; i < data.length; i += 4 * 37) out.push(data[i] + data[i + 1] + data[i + 2]); return out; };
        window.live.run(30); const before = shot();
        for (let i = 0; i < 50; i++) { renderer.signals = loud ? { 'audio.bass': .9, 'audio.mids': .9, 'audio.highs': .9, 'beat.pulse': Math.max(0, 1 - i % 25 / 6) } : {}; window.live.run(1); }
        return shot().reduce((sum, v, i) => sum + Math.abs(v - before[i]), 0) / before.length;
      }); } finally { Math.random = random; } }, [look, change]);
      assert.ok(loud > quiet * 1.3 + .3, `${look}: ${quiet.toFixed(2)} quiet, ${loud.toFixed(2)} loud`);
    }
  });
  await check('library: Pool and Strings stay calm at ten frames a second with their speed at full', async () => {
    for (const [look, change] of [['pool', { speed: 1, response: 3, calm: 1, rain: 0 }], ['strings', { tension: 1, ring: 1, push: 1 }]]) {
      const [well, slow] = await page.evaluate(([look, change]) => [1 / 60, .1].map(step => {
        const { source, renderer } = window.live.make(s => { s.look = look; Object.assign(s[look], change); }, { figure: true }); source.crowd = 'eight';
        // A long step counts as the longest the app allows, so both runs see about the same five seconds.
        for (let t = 0; t < 5; t += Math.min(step, .05)) { source.advance(step); renderer.frame(step); }
        const { data } = window.live.pixels(); let sum = 0, n = 0, edges = 0; for (let i = 0; i < data.length - 8; i += 4 * 13) { sum += data[i] + data[i + 1] + data[i + 2]; edges += Math.abs(data[i + 1] - data[i + 5]); n++; }
        return { light: sum / n / 3, rough: edges / n };
      }), [look, change]);
      console.log(`      ${look}: ` + JSON.stringify({ well, slow }, (k, v) => typeof v === 'number' ? Number(v.toFixed(1)) : v));
      assert.ok(slow.light > well.light * .5 && slow.light < well.light * 1.6 && slow.rough < well.rough * 1.7 + 1, `${look} blew up`);
    }
  });
  await check('library: people are still there the moment another look is chosen', async () => {
    const r = await page.evaluate(() => {
      const { source, renderer } = window.live.make(s => { s.look = 'shadows'; }, { figure: true }); source.crowd = 'eight'; window.live.run(300);
      const found = () => { const { people } = renderer.readPeople(); let n = 0; for (let i = 0; i < people.data.length; i += 4) if (people.data[i] > .5) n++; return n; };
      const before = found(), after = ['statue', 'pool', 'orbit'].map(look => { renderer.settings.look = look; window.live.run(3); return found(); });
      return { before, after, providers: window.live.current.made.providers };
    });
    console.log('      ' + JSON.stringify(r)); assert.ok(r.before > 100 && r.after.every(n => n > r.before * .6), 'they vanished'); assert.equal(r.providers, 1);
  });
  await check('library: choosing another look fades from the picture on screen, into Meridian too', async () => {
    const r = await page.evaluate(() => {
      const mean = () => { const { data } = window.live.pixels(); let sum = 0, n = 0; for (let i = 0; i < data.length; i += 4 * 41) { sum += Math.max(data[i], data[i + 1], data[i + 2]); n++; } return sum / n; };
      const go = (to, guard) => { const { source, renderer } = window.live.make(s => { s.look = 'shadows'; s.shadows.lit = 1; }, { figure: true }); renderer.flashGuard = guard; source.crowd = 'empty'; window.live.run(40); const before = mean();
        renderer.settings.look = to; window.live.run(1); const first = mean(); window.live.run(20); const half = mean(); window.live.run(60); return { before, first, half, after: mean() }; };
      const dust = go('dust', false), guarded = go('dust', true), meridian = go('meridian', true), c = window.live.current, again = (() => { const x = window.live.make(s => { s.look = 'shadows'; s.shadows.lit = 1; }, { figure: true }); x.source.crowd = 'empty'; window.live.run(40); x.renderer.settings.look = 'dust'; window.live.run(15); const was = mean(); x.renderer.settings.look = 'strings'; window.live.run(1); return { was, now: mean() }; })();
      return { dust, guarded, meridian, again };
    });
    console.log('      ' + JSON.stringify(r, (k, v) => typeof v === 'number' ? Number(v.toFixed(1)) : v));
    for (const [name, f] of Object.entries({ dust: r.dust, guarded: r.guarded, meridian: r.meridian })) {
      assert.ok(f.first > f.before * .85, `${name}: dropped from ${f.before.toFixed(0)} to ${f.first.toFixed(0)}`); assert.ok(f.after < f.before * .5, `${name}: the old look stayed`);
    }
    assert.ok(r.dust.half < r.dust.first * .9 && r.dust.half > r.dust.after, 'no fade between them');
    assert.ok(r.again.now > r.again.was * .85, 'a second choice half-way jumped');
  });
  // The wall swells on its own and is lit from whoever is there, so what movement does to it is judged against
  // the same moments with the wall's own memory of movement wiped before every frame (`wiped`).
  await check('Relief responds at both tracked positions, mirrors, settles and clears', async () => {
    for (const mirror of [true, false]) {
      const result = await page.evaluate(async mirror => {
        let picture, providers;
        const stages = async wiped => {
          const { renderer, made } = window.live.make(s => { s.look = 'relief'; s.mirror = mirror; });
          const run = count => { for (let i=0; i<count; i++) { if (wiped) renderer.clear(); window.live.run(1); } };
          renderer.frame(0); run(40);
          const shots = [window.live.pixels()]; if (!wiped) { picture = await window.live.png(); providers = made.providers; }
          for (let i=0; i<180; i++) { if (wiped) renderer.clear(); renderer.frame(1/60); } // source stopped sending frames
          shots.push(window.live.pixels());
          run(10); renderer.clear(); renderer.frame(0); shots.push(window.live.pixels());
          window.live.make(s => { s.look = 'relief'; s.box = { left: 0, right: 1, bottom: 0, top: .12 }; }).source.moving = !wiped;
          window.live.run(40); shots.push(window.live.pixels());
          return shots;
        };
        const idle = await stages(true), busy = await stages(false);
        const [moving, settled, cleared, boxed] = busy.map(({ data, width, height }, shot) => {
          const bands = [{ sum: 0, moment: 0 }, { sum: 0, moment: 0 }];
          for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) {
            const i = 4*(y*width+x), diff = Math.abs(data[i] - idle[shot].data[i]);
            const band = bands[Number(y >= height/2)];
            band.sum += diff; band.moment += diff*x/width;
          }
          return bands.map(b => ({ energy: b.sum, x: b.moment / Math.max(1,b.sum) }));
        });
        return { moving, settled, cleared, boxed, providers, picture };
      }, mirror);
      if (!mirror) await save('relief', result.picture);
      const [upper, lower] = result.moving;
      assert.ok(upper.energy > 10000 && lower.energy > 10000, 'both moving patches should bend the wall');
      assert.ok((upper.x - lower.x) * (mirror ? -1 : 1) > .16, 'folds should follow the mirrored camera');
      assert.ok(result.settled.every((b,i) => b.energy < result.moving[i].energy * .02), `stale input kept driving the wall ${JSON.stringify([result.moving, result.settled])}`);
      assert.ok(result.cleared.every(b => b.energy === 0), `clear left part of a wake ${JSON.stringify(result.cleared)}`);
      assert.ok(result.boxed.every(b => b.energy === 0), 'movement outside the interaction box bent the wall');
      assert.equal(result.providers, 1);
    }
  });
  await check('Relief presets each render a different surface and react to movement', async () => {
    const presets = await page.evaluate(() => { window.reliefIdle = []; return window.live.m.RELIEF_PRESETS; });
    for (const preset of presets) {
      const result = await page.evaluate(async preset => {
        function sample() {
          const { data } = window.live.pixels();
          const rgb = [];
          for (let i = 0; i < data.length; i += 1012) rgb.push(data[i], data[i+1], data[i+2]);
          return rgb;
        }
        let picture;
        const play = async wiped => {
          const { renderer } = window.live.make(s => { s.look = 'relief'; s.relief = preset.settings; });
          for (let i=0; i<42; i++) { if (wiped) renderer.clear(); window.live.run(1); }
          const early = sample(); if (!wiped) picture = await window.live.png();
          for (let i=0; i<180; i++) { if (wiped) renderer.clear(); renderer.frame(1/30); }
          return [early, sample()];
        };
        const distance = (a,b) => a.reduce((sum,v,i) => sum+Math.abs(v-b[i]),0)/a.length;
        const idle = await play(true), busy = await play(false);
        const separate = window.reliefIdle.every(previous => distance(idle[0],previous) > 7);
        window.reliefIdle.push(idle[0]);
        return { separate, delta: distance(busy[0],idle[0]), tail: distance(busy[1],idle[1]), picture };
      }, preset);
      await save('relief-' + preset.name.toLowerCase().replaceAll(' ','-'), result.picture);
      assert.ok(result.separate, preset.name + ' repeats another preset');
      assert.ok(result.delta > .7, preset.name + ' barely reacted: ' + result.delta);
      assert.ok(result.tail < .45, preset.name + ' failed to settle: ' + result.tail);
    }
    assert.ok(presets.length >= 5);
  });
  await check('Relief shows a standing person on each surface, and Meet in the middle switches off cleanly', async () => {
    for (const surface of ['blades','scales','weave']) {
      const result = await page.evaluate(async surface => {
        let image, providers;
        const play = async (people, meet) => {
          const { source, renderer, made } = window.live.make(s => {
            s.look = 'relief'; s.relief.surface = surface; s.relief.size = 'extraFine'; s.reliefPresence = meet;
          });
          source.audience = people; source.moving = false; source.advance(1/30); window.live.run(120);
          if (people) { image = await window.live.png(); providers = made.providers; }
          const shot = window.live.pixels(); renderer.settings.reliefPresence = false; renderer.frame(1/60);
          return [shot, window.live.pixels()];
        };
        const difference = (a, b) => { // green, on the two people and beside them
          const { data, width, height } = a; let body = 0, other = 0;
          for (let y=0; y<height; y+=4) for (let x=0; x<width; x+=4) {
            const i = 4*(y*width+x)+1, delta = Math.abs(data[i]-b.data[i]);
            if (x > .12*width && x < .37*width || x > .63*width && x < .88*width) body += delta; else other += delta;
          }
          return { body, other };
        };
        const never = await play(true, false), met = await play(true, true), empty = await play(false, false);
        return { standing: difference(never[0], empty[0]), off: difference(met[1], never[1]), image, providers };
      }, surface);
      await save('relief-presence-'+surface,result.image);
      assert.ok(result.standing.body > 10000, surface + ' imprint too faint');
      assert.deepEqual(result.off, { body: 0, other: 0 });
      assert.equal(result.providers, 1);
    }
  });
  await check('Relief encounter lights up only when two inward sweeps meet', async () => {
    const result = await page.evaluate(() => {
      const { THREE, Passes, audienceFragment } = window.live.m;
      const width = 160, height = 90;
      const gpu = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(width,height) });
      const passes = new Passes(gpu), pair = passes.pair(width,height);
      const mask = new THREE.DataTexture(new Uint8Array(width*height).fill(255),width,height,THREE.RedFormat);
      const flowData = new Float32Array(width*height*4);
      const flow = new THREE.DataTexture(flowData,width,height,THREE.RGBAFormat,THREE.FloatType);
      mask.needsUpdate = true;
      const uniforms = { uPrevious: {value:null}, uPeople: {value:mask}, uFlow: {value:flow},
        uStep: {value:1/60}, uFresh: {value:1}, uBox: {value:new THREE.Vector4(0,1,0,1)} };
      const sim = passes.material(audienceFragment,uniforms);
      const zero = passes.material('void main(){gl_FragColor=vec4(0.);}',{});
      function trial(two) {
        flowData.fill(0);
        for (let y=36;y<52;y++) for (let x=0;x<width;x++) {
          const left = x>=57 && x<64, right = two && x>=96 && x<103;
          if (!left && !right) continue;
          const i = 4*(y*width+x); flowData[i] = left ? .012 : -.012; flowData[i+2] = .9;
        }
        flow.needsUpdate = true;
        passes.draw(zero,pair.read);
        let peak = 0;
        for (let frame=0;frame<60;frame++) {
          uniforms.uPrevious.value = pair.read.texture; uniforms.uFresh.value = Number(frame<7);
          passes.draw(sim,pair.write); pair.swap();
          const pixel = new Uint16Array(4);
          gpu.readRenderTargetPixels(pair.read,80,44,1,1,pixel);
          peak = Math.max(peak,THREE.DataUtils.fromHalfFloat(pixel[3]));
        }
        return peak;
      }
      try { return { solo: trial(false), pair: trial(true) }; }
      finally { sim.dispose(); zero.dispose(); mask.dispose(); flow.dispose(); pair.dispose(); passes.dispose(); gpu.dispose(); }
    });
    assert.equal(result.solo,0);
    assert.ok(result.pair > .2, 'overlapping wakes did not light up');
  });
  await check('Ricochet reflects a crest at each edge and preserves opposing crests', async () => {
    const results = await page.evaluate(() => {
      const { THREE, Passes, ricochetFragment } = window.live.m;
      const width = 160, height = 90;
      const gpu = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(width,height) });
      const passes = new Passes(gpu), field = passes.pair(width,height);
      const cells = new Float32Array(width*height*4);
      const seed = new THREE.DataTexture(cells,width,height,THREE.RGBAFormat,THREE.FloatType);
      const uniforms = { uState: { value: seed }, uFlow: { value: seed }, uStep: { value:1/60 },
        uReach: { value: .8 }, uSettle: { value: 1.65 }, uFresh: { value: 0 } };
      const pass = passes.material(ricochetFragment,uniforms);
      const pixel = new Uint16Array(4);
      function advance(frames) {
        seed.needsUpdate = true;
        uniforms.uState.value = seed;
        for (let i=0; i<frames; i++) {
          passes.draw(pass,field.write); field.swap();
          uniforms.uState.value = field.read.texture;
        }
      }
      function stamp(x,y,channel) {
        for (let j=y-3; j<=y+3; j++) for (let i=x-4; i<=x+4; i++)
          cells[4*(j*width+i)+channel] = 1;
      }
      function at(x,y,channel) {
        gpu.readRenderTargetPixels(field.read,x,y,1,1,pixel);
        return THREE.DataUtils.fromHalfFloat(pixel[channel]);
      }
      try {
        // The pulse travels just under 40 cells in 15 frames on either axis.
        const edges = [[136,45,0,144,45,1],[24,45,1,16,45,0],
          [80,74,2,80,66,3],[80,16,3,80,24,2]].map(([x,y,d,rx,ry,reflected]) => {
          cells.fill(0); stamp(x,y,d); advance(15);
          return at(rx,ry,reflected);
        });
        cells.fill(0); stamp(40,45,0); stamp(120,45,1); advance(15);
        return { edges, opposing: [at(80,45,0),at(80,45,1)] };
      } finally {
        seed.dispose(); pass.dispose(); field.dispose(); passes.dispose(); gpu.dispose();
      }
    });
    assert.ok(results.edges.every(e => e > .3), 'reflected crests: ' + results.edges);
    assert.ok(results.opposing.every(e => e > .45), 'opposing crests: ' + results.opposing);
  });
  await check('Relief recolours existing motion across all three Nano surfaces', async () => {
    for (const [surface,motion] of [['blades','sweep'],['scales','ricochet'],['weave','ripple']]) {
      const result = await page.evaluate(([surface,motion]) => {
        const { renderer } = window.live.make(s => { s.look = 'relief'; s.relief.surface = surface; s.relief.motion = motion; s.relief.size = 'nano'; });
        renderer.flashGuard = false; // This compares exact artwork across instant redraws.
        window.live.run(32);
        function capture(palette) {
          renderer.settings.reliefPalette = palette;
          renderer.frame(0);
          const { data } = window.live.pixels();
          const sample = [];
          for (let i=0;i<data.length;i+=1012) sample.push(data[i],data[i+1],data[i+2]);
          return sample;
        }
        const material = capture('material'), neon = capture('neon'), pastel = capture('pastel'), restored = capture('material');
        const distance = (a,b) => a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
        return { neon:distance(material,neon), pastel:distance(neon,pastel), restored:distance(material,restored) };
      },[surface,motion]);
      assert.ok(result.neon>12 && result.pastel>12, surface + ' lost its palette difference');
      assert.ok(result.restored<.2, surface + ' reset movement when changing colour');
    }
  });
  await check('bare pipeline: the picture is not uniform', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.current.renderer.view = 'tracking'; window.live.run(30); const p = window.live.painted(0); return { p, frames: window.live.current.renderer.stats().frames }; });
    assert.ok(r.p.fraction > .01, `only ${r.p.fraction} of pixels lit`); assert.ok(r.frames >= 30, `${r.frames} frames`);
  });
  await check('blackout is pure black', async () => {
    const r = await page.evaluate(() => { window.live.make(); const { renderer } = window.live.current; renderer.view = 'tracking'; renderer.blackout = true; window.live.run(5); return window.live.painted(0, 0); });
    assert.equal(r.max, 0);
  });
  await check('artwork size follows quality', async () => {
    const r = await page.evaluate(() => { const { canvas } = window.live.make(s => { s.quality = 1080; }); window.live.run(1); return [canvas.width, canvas.height]; });
    assert.deepEqual(r, [1920, 1080]);
  });
  // --- Movement tracking ---
  // Mean of the flow field over rows [bottom, top) and columns [left, right), as uv fractions from the bottom-left.
  await page.evaluate(() => {
    window.live.flow = (bottom = 0, top = 1, left = 0, right = 1) => {
      const { data, width, height } = window.live.current.renderer.readFlow(); let r = 0, b = 0, max = 0, n = 0;
      for (let y = Math.floor(bottom * height); y < Math.floor(top * height); y++) for (let x = Math.floor(left * width); x < Math.floor(right * width); x++) {
        const i = (y * width + x) * 4; r += data[i]; b += data[i + 2]; if (data[i + 2] > max) max = data[i + 2]; n++;
      }
      return { r: r / n, strength: b / n, max };
    };
  });
  await check('tracking: movement is found where the discs move', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.run(30); return { upper: window.live.flow(.6, .8), lower: window.live.flow(.2, .4), edge: window.live.flow(.94, 1) }; });
    assert.ok(r.upper.max > .5 && r.lower.max > .5, `peak strength ${r.upper.max}, ${r.lower.max}`);
    assert.ok(r.upper.strength > .03 && r.lower.strength > .03, `mean strength ${r.upper.strength}, ${r.lower.strength}`);
    assert.ok(r.edge.max < .01, `strength ${r.edge.max} where nothing moves`);
  });
  await check('tracking: still input settles to nothing', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.run(30); window.live.current.source.moving = false; window.live.run(60); return window.live.flow(); });
    assert.ok(r.strength < .005 && r.max < .02, `strength ${r.strength}, peak ${r.max}`);
  });
  await check('tracking: outside the box is exactly zero', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.box.right = .5; }); window.live.run(30); return { out: window.live.flow(0, 1, .5, 1), inside: window.live.flow(0, 1, 0, .5) }; });
    assert.equal(r.out.max, 0); assert.ok(r.inside.max > .3, `inside peak ${r.inside.max}`);
  });
  await check('tracking: direction follows the movement and flips with mirror', async () => {
    const r = await page.evaluate(() => {
      const run = mirror => { window.live.make(s => { s.mirror = mirror; }); window.live.run(30); return { upper: window.live.flow(.6, .8).r, lower: window.live.flow(.2, .4).r, discs: window.live.current.source.discs() }; };
      return { plain: run(false), mirrored: run(true) };
    });
    assert.ok(r.plain.discs[0].vx > .2 && r.plain.discs[1].vx < -.2, 'test source is not moving as expected');
    assert.ok(r.plain.upper > 0 && r.plain.lower < 0, `plain ${r.plain.upper}, ${r.plain.lower}`);
    assert.ok(r.mirrored.upper < 0 && r.mirrored.lower > 0, `mirrored ${r.mirrored.upper}, ${r.mirrored.lower}`);
  });
  await check('tracking: a camera that goes away leaves no movement behind', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.run(30); const { source } = window.live.current; source.advance = () => {}; Object.defineProperty(source, 'element', { value: null }); window.live.run(2); return window.live.flow(); });
    assert.equal(r.max, 0);
  });
  await check('tracking: the first frame after a gap is not compared with the frame before it', async () => {
    const r = await page.evaluate(async () => { window.live.make(); window.live.run(30); const { source, renderer } = window.live.current;
      await new Promise(resolve => setTimeout(resolve, 700)); // no frames for longer than the tracker's patience
      source.advance(3); renderer.frame(1 / 60); const afterGap = window.live.flow();
      window.live.run(10); return { afterGap, resumed: window.live.flow() }; });
    assert.equal(r.afterGap.max, 0); assert.ok(r.resumed.max > .3, `tracking did not resume (${r.resumed.max})`);
  });
  await check('tracking view shows the camera', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.current.renderer.view = 'tracking'; window.live.run(30); return window.live.painted(0, 40); });
    assert.ok(r.fraction > .02, `only ${r.fraction} lit`);
    await save('tracking', await page.evaluate(() => window.live.png()));
  });
  // --- Paint ---
  // Rows are fractions from the top. The discs sweep along rows .3 and .7; the outer strips are never crossed.
  await check('paint: movement lays paint where it happens', async () => {
    // Paint starts where the movement is; given time it flows outward, so the edges are judged early.
    const r = await page.evaluate(() => { window.live.make(); window.live.run(45); const top = window.live.painted(0, 8, 0, .05), bottom = window.live.painted(0, 8, .95, 1); window.live.run(135);
      return { all: window.live.painted(0), upper: window.live.painted(0, 8, .15, .45), lower: window.live.painted(0, 8, .55, .85), top, bottom }; });
    await save('paint', await page.evaluate(() => window.live.png())); // saved first, so a failing run can still be looked at
    assert.ok(r.all.fraction > .03, `only ${r.all.fraction} painted`);
    assert.ok(r.upper.fraction > .05 && r.lower.fraction > .05, `bands ${r.upper.fraction}, ${r.lower.fraction}`);
    assert.ok(r.top.fraction < .03 && r.bottom.fraction < .03, `strips ${r.top.fraction}, ${r.bottom.fraction}`);
  });
  await check('paint: several colours are laid down', async () => {
    const hues = await page.evaluate(() => { window.live.make(s => { s.paint.colourChange = 1; }); window.live.run(360); const { data } = window.live.pixels(), seen = new Set();
      for (let i = 0; i < data.length; i += 4) { const r = data[i], g = data[i + 1], b = data[i + 2], max = Math.max(r, g, b), min = Math.min(r, g, b); if (max < 120 || max - min < 60) continue;
        const h = max === r ? ((g - b) / (max - min) + 6) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4; seen.add(Math.floor(h * 2)); }
      return seen.size; });
    assert.ok(hues >= 3, `${hues} hue families`);
  });
  await check('paint: still input fades back to the ground', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.paint.fadeSeconds = 2; }); window.live.run(120); const before = window.live.painted(0).fraction; window.live.current.source.moving = false; window.live.run(480); return { before, after: window.live.painted(0, 0) }; });
    assert.ok(r.before > .02, `nothing painted first (${r.before})`); assert.ok(r.after.max <= 5, `left ${r.after.max}/255`);
  });
  await check('paint: clear returns exactly the ground', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.current.renderer.flashGuard = false; /* exact artwork, not the guard */ window.live.run(120); const { renderer, source } = window.live.current; source.moving = false; window.live.run(40); renderer.clear(); renderer.frame(0); return window.live.painted(0, 0); });
    assert.equal(r.max, 0);
  });
  await check('paint: white ground', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.paint.ground = 1; }); window.live.run(15); const corner = window.live.painted(255, 0, 0, .04); window.live.run(105); return { corner, all: window.live.painted(255) }; });
    assert.equal(r.corner.max, 0); assert.ok(r.all.fraction > .02, `only ${r.all.fraction} painted`);
  });
  await check('paint: a long stall does not fling or wipe the picture', async () => {
    const r = await page.evaluate(() => { window.live.make(); window.live.run(120); const before = window.live.painted(0); window.live.current.renderer.frame(5); window.live.current.renderer.frame(NaN);
      return { before, after: window.live.painted(0) }; });
    assert.ok(Math.abs(r.after.fraction - r.before.fraction) < .02, `${r.before.fraction} -> ${r.after.fraction}`);
  });
  await check('paint: the camera image never reaches the artwork', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.paint.response = 0; }); window.live.run(120); return window.live.painted(0, 0); });
    assert.equal(r.max, 0);
  });
  // --- People in tracking ---
  await page.evaluate(() => {
    // people: person likelihood at a uv point (origin bottom-left, as the artwork shows it). still: the two timers there.
    window.live.peopleAt = (x, y) => { const p = window.live.current.renderer.readPeople(); const at = (img, ch, n) => img.data[(Math.min(img.height - 1, Math.floor(y * img.height)) * img.width + Math.min(img.width - 1, Math.floor(x * img.width))) * n + ch];
      return { people: at(p.people, 0, 4), still: at(p.still, 0, 4), deliberate: at(p.still, 1, 4) }; };
    window.live.peopleMax = (left = 0, right = 1, bottom = 0, top = 1) => { const { people } = window.live.current.renderer.readPeople(); let max = 0;
      for (let y = Math.floor(bottom * people.height); y < Math.floor(top * people.height); y++) for (let x = Math.floor(left * people.width); x < Math.floor(right * people.width); x++) max = Math.max(max, people.data[(y * people.width + x) * 4]);
      return max; };
    // Where the figure appears in the artwork: mirrored by default.
    window.live.figureAt = () => { const { source, renderer } = window.live.current, f = source.figurePlace(); return { x: renderer.settings.mirror ? 1 - f.x : f.x, y: f.y }; };
  });
  const POSTER = { x: 1 - .915, y: .72 }; // poster centre, mirrored
  // Nothing counts as moved during the first 2 s after a source starts (camera warm-up), so runs here go past that.
  await check('people: the figure is found and empty room is not', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(180); const f = window.live.figureAt();
      return { figure: window.live.peopleAt(f.x, f.y + .08).people, empty: window.live.peopleAt(f.x < .5 ? .9 : .1, .1).people }; });
    assert.ok(r.figure > .5, `figure ${r.figure}`); assert.ok(r.empty < .05, `empty room ${r.empty}`);
  });
  await check('people: the poster never counts; a figure standing with sway stays counted', async () => {
    const r = await page.evaluate(([px, py]) => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(180);
      const poster = window.live.peopleAt(px, py).people; window.live.current.source.standing = true; window.live.run(60 * 40); const f = window.live.figureAt();
      return { poster, posterLater: window.live.peopleAt(px, py).people, figure: window.live.peopleAt(f.x, f.y + .08).people }; }, [POSTER.x, POSTER.y]);
    assert.ok(r.poster < .05 && r.posterLater < .05, `poster ${r.poster}, ${r.posterLater}`); assert.ok(r.figure > .5, `standing figure ${r.figure}`);
  });
  await check('people: sway keeps the any-movement timer low while the deliberate timer counts up', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(180); window.live.current.source.standing = true; window.live.run(150); const f = window.live.figureAt();
      return window.live.peopleAt(f.x, f.y); });
    assert.ok(r.deliberate > 1, `deliberate ${r.deliberate}`); assert.ok(r.still < 1, `any ${r.still}`);
  });
  await check('people: nothing is found outside the area box', async () => {
    const max = await page.evaluate(() => { window.live.make(s => { s.look = 'smoke'; s.box.right = .5; }, { figure: true }); window.live.run(180); return window.live.peopleMax(.5, 1); });
    assert.equal(max, 0);
  });
  await check('people: a new source starts afresh (Review Focus 2)', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(90); const next = window.live.current.swap();
      window.live.current.renderer.frame(1 / 60); const f = window.live.figureAt();
      return { people: window.live.peopleMax(), still: window.live.peopleAt(f.x, f.y).still, nextFrames: next.frameId }; });
    assert.equal(r.people, 0); assert.ok(r.still > 1000, `timers carried over (${r.still})`);
  });
  await check('people: an empty-room capture asked for while a source is starting is not lost', async () => {
    const r = await page.evaluate(() => { const { renderer } = window.live.make(s => { s.look = 'smoke'; s.people.useEmptyRoom = true; }, { figure: true }); renderer.captureRoom(); window.live.run(1);
      window.live.current.swap(); window.live.run(1); const early = renderer.roomCaptured; window.live.run(180); return { early, later: renderer.roomCaptured }; });
    assert.equal(r.early, false, 'captured during the camera warm-up'); assert.equal(r.later, true, 'the capture was lost');
  });
  // --- Recolouring and Show people ---
  await check('recolour: people stay visible on every palette, and bright stays bright (Review Focus 4)', async () => {
    const r = await page.evaluate(() => {
      const { THREE, Passes, recolourGLSL, setRamp, HOT_SIGNAL, POUR } = window.live.m;
      const canvas = new OffscreenCanvas(256, 4), renderer = new THREE.WebGLRenderer({ canvas }), passes = new Passes(renderer);
      // Brightness 0.1 → 0.9 left to right, standing in for a lit person.
      const bytes = new Uint8Array(256 * 4 * 4); for (let x = 0; x < 256; x++) for (let y = 0; y < 4; y++) { const v = Math.round((.1 + .8 * x / 255) * 255), i = (y * 256 + x) * 4; bytes.set([v, v, v, 255], i); }
      const ramp = new THREE.DataTexture(bytes, 256, 4); ramp.needsUpdate = true;
      const target = passes.target(256, 4), uniforms = { uImage: { value: ramp }, uRamp: { value: [] }, uRampShift: { value: 0 } };
      const material = passes.material(`${recolourGLSL}\nuniform sampler2D uImage;\nvoid main(){ vec3 c = recolour(texture2D(uImage, vUv).rgb, vUv, 0.); c = clamp(c, 0., 1.); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`, uniforms);
      const out = {};
      for (const [name, palette] of [['Hot Signal', HOT_SIGNAL], ['Pour', POUR]]) {
        setRamp(uniforms, palette, 0); passes.draw(material, target);
        const half = new Uint16Array(256 * 4 * 4); renderer.readRenderTargetPixels(target, 0, 0, 256, 4, half);
        const px = Array.from(half, v => window.live.m.fromHalf(v) * 255), at = x => px.slice(x * 4, x * 4 + 3), lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
        let darkest = 255; for (let x = 0; x < 256; x++) darkest = Math.min(darkest, Math.max(...at(x)));
        out[name] = { darkest, low: lum(at(4)), high: lum(at(251)) };
      }
      renderer.dispose(); return out;
    });
    for (const [name, v] of Object.entries(r)) { assert.ok(v.darkest >= 12, `${name} goes down to ${v.darkest}/255`); assert.ok(v.high > v.low, `${name}: bright ${v.high} not above dark ${v.low}`); }
  });
  await check('Show people lights the figure blue and the poster not at all', async () => {
    const r = await page.evaluate(([px, py]) => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(180); const { renderer } = window.live.current; renderer.view = 'people'; renderer.frame(1 / 60);
      const { data, width, height } = window.live.pixels(), f = window.live.figureAt(), at = (x, y) => { const i = (Math.floor((1 - y) * height) * width + Math.floor(x * width)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
      return { figure: at(f.x, f.y + .08), poster: at(px, py) }; }, [POSTER.x, POSTER.y]);
    assert.ok(r.figure[2] > r.figure[0] + 40, `figure ${r.figure}`); assert.ok(r.poster[2] < r.poster[0] + 10, `poster ${r.poster}`);
    await save('show-people', await page.evaluate(() => window.live.png()));
  });
  // --- Smoke ---
  await page.evaluate(() => {
    // Smoke's layers: 'smoke' or 'all' (they are the same now people are made of smoke). Then the usual pixel helpers apply.
    window.live.layer = show => { window.live.current.renderer.look.show = show; window.live.current.renderer.frame(0); };
    // Painted pixels outside a box around the figure, and their centroid (y from the top).
    window.live.outsideFigure = () => { const { data, width, height } = window.live.pixels(), f = window.live.figureAt(), h = window.live.current.source.figurePlace().height;
      const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      let count = 0, sy = 0, sum = 0, light = 0, n = 0; const x0 = (f.x - h * .32 * 9 / 16) * width, x1 = (f.x + h * .32 * 9 / 16) * width, y0 = (1 - f.y - h * .5) * height, y1 = (1 - f.y + h * .5) * height;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { if (x > x0 && x < x1 && y > y0 && y < y1) continue; const i = (y * width + x) * 4, v = Math.max(data[i], data[i + 1], data[i + 2]); sum = Math.max(sum, v); n++; light += .2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]); if (v > 8) { count++; sy += y / height; } }
      return { fraction: count / (width * height), y: count ? sy / count : 1, max: sum, light: light / n }; };
    // Mean brightness in linear light (the output is sRGB-encoded, which makes 10% of the light look like 35%).
    window.live.meanLuma = () => { const { data } = window.live.pixels(), lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      let s = 0; for (let i = 0; i < data.length; i += 4) s += .2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]); return s / (data.length / 4); };
    window.live.difference = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
    window.live.smoke = change => window.live.make(s => { s.look = 'smoke'; change?.(s); }, { figure: true });
    // Mean brightness in linear light inside the figure's torso.
    window.live.aboveHead = () => { const { data, width, height } = window.live.pixels(), f = window.live.figureAt(), h = window.live.current.source.figurePlace().height, lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      let s = 0, n = 0; for (let y = 0; y < Math.floor((1 - f.y - h * .5) * height); y++) for (let x = Math.floor((f.x - .15) * width); x < Math.floor((f.x + .15) * width); x++) {
        const i = (y * width + x) * 4; s += .2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]); n++; } return s / Math.max(1, n); };
    window.live.figureBrightness = () => { const { data, width, height } = window.live.pixels(), f = window.live.figureAt(), lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      let s = 0, n = 0; for (let y = Math.floor((1 - f.y - .1) * height); y < Math.floor((1 - f.y + .05) * height); y++) for (let x = Math.floor((f.x - .025) * width); x < Math.floor((f.x + .025) * width); x++) {
        const i = (y * width + x) * 4; s += .2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]); n++; } return s / n; };
  });
  await check('smoke: comes off the moving figure and rises', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(240); window.live.layer('smoke'); const before = window.live.outsideFigure();
      window.live.layer('all'); window.live.current.source.standing = true; window.live.run(120); window.live.layer('smoke'); const after = window.live.outsideFigure(); window.live.layer('all'); return { before, after }; });
    assert.ok(r.before.fraction > .01, `only ${r.before.fraction} smoke`); assert.ok(r.after.y < r.before.y, `centroid ${r.before.y} -> ${r.after.y}`);
    await save('smoke', await page.evaluate(() => window.live.png()));
  });
  await check('smoke: keeps moving after the figure stops', async () => {
    const d = await page.evaluate(() => { window.live.smoke(); window.live.run(240); window.live.current.source.moving = false; window.live.current.source.figure = true; window.live.run(30);
      const a = window.live.pixels().data.slice(); window.live.run(30); return window.live.difference(a, window.live.pixels().data); });
    assert.ok(d > .5, `mean change ${d}/255`);
  });
  await check('smoke: higher Density gives a brighter figure', async () => {
    const r = await page.evaluate(() => { const at = density => { window.live.smoke(s => { s.smoke.density = density; }); window.live.run(240); window.live.current.source.standing = true; window.live.run(120); return window.live.figureBrightness(); };
      return { thin: at(.25), thick: at(1) }; });
    assert.ok(r.thick > r.thin * 1.5, `density 1: ${r.thick}, density 0.25: ${r.thin}`);
  });
  await check('smoke: the camera picture never reaches the artwork', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(30); const look = window.live.current.renderer.look;
      return Object.entries(look).filter(([, v]) => v?.isShaderMaterial).map(([k, v]) => [k, 'uCamera' in v.uniforms]); });
    assert.ok(r.length >= 3, `found ${r.length} materials`); assert.deepEqual(r.filter(([, has]) => has), []);
  });
  // Three seconds after the figure stops: what a still figure sheds rises off it, so it is measured above the head.
  await check('smoke: the three Start from points are clearly different', async () => {
    const r = await page.evaluate(() => { const starts = { wispy: { density: .25, smoulder: .9, rise: .8, swirl: .7, lifeSeconds: 4, response: 1.5 }, solid: { density: 1, smoulder: .1, rise: .15, swirl: .3, lifeSeconds: 10, response: .7 } };
      const out = {}; for (const [name, values] of Object.entries(starts)) { window.live.smoke(s => Object.assign(s.smoke, values)); window.live.run(240); window.live.current.source.standing = true; window.live.run(180);
        window.live.layer('smoke'); out[name] = { inside: window.live.figureBrightness(), outside: window.live.aboveHead() }; window.live.layer('all'); } return out; });
    assert.ok(r.solid.inside > r.wispy.inside * 1.5, `figure brightness: solid ${r.solid.inside}, wispy ${r.wispy.inside}`);
    assert.ok(r.wispy.outside > r.solid.outside * 1.5, `smoke off the figure: wispy ${r.wispy.outside}, solid ${r.solid.outside}`);
  });
  // 20 s: at the default Smoke life of 6 s, older smoke is then far below one 8-bit step.
  await check('smoke: with Smoulder at 0 a still figure sheds almost nothing', async () => {
    const r = await page.evaluate(() => { window.live.smoke(s => { s.smoke.smoulder = 0; }); window.live.run(240); window.live.current.source.standing = true; window.live.run(1200);
      window.live.layer('smoke'); const out = window.live.outsideFigure(); window.live.layer('all'); return out; });
    assert.ok(r.max < 5, `smoke up to ${r.max}/255 after 20 s still`);
  });
  await check('smoke: nothing that never moved smokes, the poster included', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.current.source.moving = false; window.live.run(600); return window.live.painted(0, 2); });
    assert.ok(r.fraction < .001, `${r.fraction} painted, up to ${r.max}`);
  });
  await check('smoke: clear gives exactly black', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(240); const { renderer, source } = window.live.current; source.moving = false; renderer.settings.smoke.smoulder = 0;
      renderer.clear(); renderer.look.show = 'smoke'; renderer.frame(0); const out = window.live.painted(0, 0); renderer.look.show = 'all'; return out; });
    assert.equal(r.max, 0);
  });
  await check('smoke: a frame full of people does not turn into a white sheet (Review Focus 3)', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(150); window.live.current.made.provider.coverAll = true; window.live.run(600);
      const { data } = window.live.pixels(); let hot = 0; for (let i = 0; i < data.length; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) > 250) hot++; return hot / (data.length / 4); });
    assert.ok(r < .05, `${(r * 100).toFixed(1)}% white`);
  });
  await check('smoke: without person finding, movement still makes smoke (Review Focus 5)', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(240); window.live.current.made.provider.dispose(); window.live.run(180);
      const a = window.live.pixels().data.slice(); window.live.run(30); return { painted: window.live.painted(0).fraction, change: window.live.difference(a, window.live.pixels().data), ready: window.live.current.renderer.peopleDiagnostics().ready }; });
    assert.equal(r.ready, false); assert.ok(r.painted > .01, `${r.painted} painted`); assert.ok(r.change > .3, `change ${r.change}`);
  });
  await check('smoke: a long stall does not throw smoke across the picture', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(240); const before = window.live.painted(0).fraction; window.live.current.renderer.frame(5); return { before, after: window.live.painted(0).fraction }; });
    assert.ok(Math.abs(r.after - r.before) < .05, `${r.before} -> ${r.after}`);
  });
  // --- Review fixes ---
  await check('smoke: bright movement across the whole frame does not go white, with or without people found (Review Focus 3)', async () => {
    const r = await page.evaluate(() => {
      const white = () => { const { data } = window.live.pixels(); let hot = 0; for (let i = 0; i < data.length; i += 4) if (Math.min(data[i], data[i + 1], data[i + 2]) > 250) hot++; return hot / (data.length / 4); };
      const run = fallback => { window.live.smoke(); const { source, made } = window.live.current; source.field = true; window.live.run(150);
        if (fallback) made.provider.dispose(); else made.provider.coverAll = true; window.live.run(600); return white(); };
      return { covered: run(false), fallback: run(true) };
    });
    assert.ok(r.covered < .05, `${(r.covered * 100).toFixed(1)}% white with people everywhere`); assert.ok(r.fallback < .05, `${(r.fallback * 100).toFixed(1)}% white without people found`);
  });
  await check('smoke: the person fades out when people stop being found, and fades back in (Review Focus 5)', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(240); const { made } = window.live.current, person = () => window.live.figureBrightness();
      window.live.current.source.standing = true; window.live.run(30); const before = person(); made.provider.paused = true; window.live.run(120 + 30); const fading = person(); window.live.run(240); const gone = person();
      made.provider.paused = false; window.live.run(30); const returning = person(); window.live.run(90); const back = person(); return { before, fading, gone, returning, back }; });
    // The figure is smoke: without people it stops being fed, drifts and thins away at the pace of Smoke life, and fills back in when they are found.
    assert.ok(r.gone < r.before * .5, `gone: ${r.gone} of ${r.before}`);
    // Not against `before`: the colour has drifted on by then, and yellow is three times as bright as pink.
    assert.ok(r.back > .1 && r.back > r.gone * 5, `back: ${r.back}, gone ${r.gone}`);
  });
  await check('people: a lighting change across the whole picture does not wake the poster', async () => {
    const r = await page.evaluate(([px, py]) => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); window.live.run(180); const { source } = window.live.current;
      source.brightness = .15; window.live.run(20); return { poster: window.live.peopleAt(px, py), figure: window.live.peopleAt(window.live.figureAt().x, window.live.figureAt().y + .08).people }; }, [POSTER.x, POSTER.y]);
    assert.ok(r.poster.people < .05, `poster ${r.poster.people} (any-movement timer ${r.poster.still})`); assert.ok(r.figure > .5, `figure ${r.figure}`);
  });
  await check('people: an error starting person finding does not stop Live', async () => {
    const r = await page.evaluate(() => { window.live.make(s => { s.look = 'smoke'; }, { figure: true }); const { renderer } = window.live.current;
      renderer.tracking.makeProvider = () => { throw new Error('no worker here'); };
      let frames = 0; for (let i = 0; i < 60; i++) { try { window.live.current.source.advance(1 / 60); renderer.frame(1 / 60); frames++; } catch { break; } }
      return { frames, status: renderer.peopleDiagnostics().status }; });
    assert.equal(r.frames, 60); assert.equal(r.status.state, 'failed'); assert.match(r.status.reason, /no worker here/);
  });
  // --- Second try-out: smoke, not a cut-out ---
  await page.evaluate(() => {
    const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    // Linear brightness of every canvas pixel, with how much of a person is there (0..1) from the people texture.
    window.live.withPeople = () => { const { data, width, height } = window.live.pixels(), { people } = window.live.current.renderer.readPeople(); const out = [];
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4, px = Math.floor(x / width * people.width), py = Math.floor((1 - (y + .5) / height) * people.height);
        out.push([.2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]), people.data[(py * people.width + px) * 4], x / width, y / height]); } return out; };
    // Fine detail inside the figure: mean difference between neighbouring pixels (1 and 2 pixels apart), in 8-bit steps, where it is lit.
    window.live.figureDetail = () => { const { data, width, height } = window.live.pixels(), { people } = window.live.current.renderer.readPeople(); let sum = 0, n = 0;
      const v = (x, y) => { const i = (y * width + x) * 4; return .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]; };
      for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) { const px = Math.floor(x / width * people.width), py = Math.floor((1 - (y + .5) / height) * people.height);
        if (people.data[(py * people.width + px) * 4] < .9 || v(x, y) < 20) continue; sum += Math.abs(v(x + 1, y) - v(x, y)) + Math.abs(v(x, y + 1) - v(x, y)) + .5 * (Math.abs(v(x + 2, y) - v(x, y)) + Math.abs(v(x, y + 2) - v(x, y))); n++; }
      return sum / Math.max(1, n); };
    // At the middle of Calm ↔ Wild: a thin figure is broken up by the eddies, which calmer settings smooth out.
    window.live.stillFigure = density => { window.live.smoke(s => { s.smoke.swirl = .5; if (density !== undefined) s.smoke.density = density; }); window.live.run(240); window.live.current.source.standing = true; window.live.run(240); return window.live.withPeople(); };
  });
  await check('smoke: a low-Density figure has dark gaps, more than a high-Density one', async () => {
    const r = await page.evaluate(() => { const gaps = density => { const inside = window.live.stillFigure(density).filter(p => p[1] > .9).map(p => p[0]); const top = [...inside].sort((a, b) => a - b)[Math.floor(inside.length * .9)];
      return inside.filter(v => v < top * .3).length / inside.length; }; return { thin: gaps(.25), thick: gaps(1) }; });
    assert.ok(r.thin > .2, `only ${(r.thin * 100).toFixed(0)}% of a Density 0.25 figure is gaps`); assert.ok(r.thin > r.thick, `thin ${r.thin}, thick ${r.thick}`);
  });
  await check('smoke: the outline is not brighter than the inside of the figure', async () => {
    const r = await page.evaluate(() => { const px = window.live.stillFigure(), mean = list => list.reduce((a, b) => a + b, 0) / list.length;
      return { edge: mean(px.filter(p => p[1] > .2 && p[1] < .6).map(p => p[0])), inside: mean(px.filter(p => p[1] > .9).map(p => p[0])) }; });
    assert.ok(r.edge <= r.inside * 1.1, `outline ${r.edge}, inside ${r.inside}`);
  });
  await check('smoke: smoke does not build up at the frame edges', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); const { source, made } = window.live.current; source.field = true; window.live.run(1); made.provider.dispose(); window.live.run(600); source.field = false; source.moving = false; window.live.run(180);
      const px = window.live.withPeople(), mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0, border = p => Math.min(p[2], 1 - p[2], p[3], 1 - p[3]) < .03;
      return { border: mean(px.filter(border).map(p => p[0])), middle: mean(px.filter(p => !border(p)).map(p => p[0])) }; });
    // A picture that has fully cleared passes too.
    assert.ok(r.border <= r.middle || r.border < 1e-4, `edges ${r.border}, middle ${r.middle}`);
  });
  await check('smoke: with a figure moving at the default settings, most of the picture stays dark', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.run(600); return window.live.painted(0, 8).fraction; });
    assert.ok(r < .5, `${(r * 100).toFixed(0)}% of the picture has smoke`);
  });
  // --- Third try-out: clear air, texture that travels ---
  await check('smoke: faint haze clears to black, even with long Smoke life', async () => {
    // Faint smoke everywhere (gentle movement across the whole frame, no people found), then everything stops: the leftover haze must clear.
    const r = await page.evaluate(() => { window.live.smoke(s => Object.assign(s.smoke, { lifeSeconds: 12, response: .15 })); const { source, made } = window.live.current; source.field = true; window.live.run(1); made.provider.dispose();
      window.live.run(300); source.field = false; source.moving = false; window.live.run(240);
      const { data } = window.live.pixels(); let haze = 0; for (let i = 0; i < data.length; i += 4) { const v = Math.max(data[i], data[i + 1], data[i + 2]); if (v > 3 && v < 100) haze++; } return haze / (data.length / 4); });
    // Without clear air this scene leaves about 60% of the picture as dim haze; clear air must cut that to well under half.
    assert.ok(r < .25, `${(r * 100).toFixed(0)}% of the picture is dim haze four seconds after everything stopped`);
  });
  await check('smoke: the texture inside a moving figure travels with it', async () => {
    const r = await page.evaluate(() => { window.live.smoke(s => { s.smoke.density = .6; s.smoke.smoulder = 0; }); window.live.run(240);
      const patch = (data, width, height, cx, cy) => { const out = []; for (let y = -12; y < 12; y++) for (let x = -12; x < 12; x++) { const i = ((Math.floor((1 - cy) * height) + y) * width + Math.floor(cx * width) + x) * 4; out.push(data[i] + data[i + 1] + data[i + 2]); } return out; };
      const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
      let screen = 0, travelling = 0;
      for (let k = 0; k < 6; k++) {
        const one = window.live.pixels(), f1 = window.live.figureAt(); const a = patch(one.data, one.width, one.height, f1.x, f1.y + .05);
        window.live.run(4); const two = window.live.pixels(), f2 = window.live.figureAt();
        screen += diff(a, patch(two.data, two.width, two.height, f1.x, f1.y + .05)); travelling += diff(a, patch(two.data, two.width, two.height, f2.x, f2.y + .05)); window.live.run(20);
      }
      return { screen, travelling }; });
    assert.ok(r.travelling < r.screen, `with the figure ${r.travelling}, fixed to the screen ${r.screen}`);
  });
  // --- Emit and Forever ---
  await check('smoke: at Emit 0 a moving figure adds far less smoke than at Emit 1', async () => {
    const r = await page.evaluate(() => { const at = emit => { window.live.smoke(s => { s.smoke.emit = emit; }); window.live.run(360); window.live.layer('smoke'); const out = window.live.outsideFigure().light; window.live.layer('all'); return out; };
      return { none: at(0), full: at(1) }; });
    assert.ok(r.none < r.full * .3, `Emit 0: ${r.none}, Emit 1: ${r.full}`);
  });
  await check('smoke: on Forever, smoke stays in the picture and movement pushes it around', async () => {
    const r = await page.evaluate(() => { window.live.smoke(s => { s.smoke.forever = true; s.smoke.emit = 1; }); window.live.run(360); const { renderer } = window.live.current;
      const off = () => { window.live.layer('smoke'); const v = window.live.outsideFigure().light; window.live.layer('all'); return v; };
      renderer.settings.smoke.emit = 0; window.live.run(1); const before = off(), a = window.live.pixels().data.slice();
      window.live.run(600); return { before, after: off(), change: window.live.difference(a, window.live.pixels().data) }; });
    assert.ok(r.after > r.before * .6, `smoke off the figure ${r.before} -> ${r.after} after 10 s with nothing added`); assert.ok(r.change > 2, `the smoke barely moved (${r.change}/255)`);
  });
  await check('smoke: Forever keeps smoke at the frame edges instead of letting it drift out', async () => {
    const r = await page.evaluate(() => { window.live.smoke(s => { s.smoke.forever = true; s.smoke.emit = 1; s.smoke.rise = 1; }); window.live.run(600);
      const { renderer, source } = window.live.current; renderer.settings.smoke.emit = 0; source.moving = false; window.live.run(300);
      const { data, width, height } = window.live.pixels(); let top = 0; for (let y = 0; y < Math.floor(height * .05); y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; top = Math.max(top, data[i], data[i + 1], data[i + 2]); } return top; });
    assert.ok(r > 20, `top edge up to ${r}/255: the risen smoke left the picture`);
  });
  // --- Fourth try-out: a real camera's faint readings ---
  await check('smoke: a faint trace of a person across the room draws nothing there (real-camera confetti)', async () => {
    const r = await page.evaluate(() => { window.live.smoke(); window.live.current.made; window.live.run(1); window.live.current.made.provider.faintRoom = .25; window.live.run(360);
      window.live.current.source.standing = true; window.live.run(600); const f = window.live.figureAt(); let lit = 0, n = 0; const { data, width, height } = window.live.pixels();
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { if (Math.abs(x / width - f.x) < .25) continue; n++; const i = (y * width + x) * 4; if (Math.max(data[i], data[i + 1], data[i + 2]) > 8) lit++; }
      return lit / n; });
    assert.ok(r < .05, `${(r * 100).toFixed(0)}% of the room away from the figure is lit`);
  });
  // --- Fifth try-out: the figure back in the smoke, Forever capped ---
  // The figure is poured into the smoke itself, as in the version Greg approved, not drawn over it: at any Emit.
  await check('smoke: even at Emit 0 the figure is part of the smoke itself', async () => {
    const r = await page.evaluate(() => { const at = emit => { window.live.smoke(s => { s.smoke.emit = emit; }); window.live.run(240); window.live.current.source.standing = true; window.live.run(180);
      window.live.layer('smoke'); const v = window.live.figureBrightness(); window.live.layer('all'); return v; }; return { none: at(0), usual: at(.6) }; });
    assert.ok(r.none > r.usual * .5, `figure in the smoke at Emit 0: ${r.none}, at 0.6: ${r.usual}`);
  });
  await check('smoke: Forever with Emit at full stops adding before the picture is full', async () => {
    const r = await page.evaluate(() => { window.live.smoke(s => { s.smoke.forever = true; s.smoke.emit = 1; }); const { source, made } = window.live.current; source.field = true; window.live.run(1); made.provider.dispose();
      window.live.run(1200); return window.live.painted(0, 40).fraction; });
    // Visible smoke: with nothing fading, the faintest trace spreads everywhere and does not swamp the picture.
    assert.ok(r < .8, `${(r * 100).toFixed(0)}% of the picture has visible smoke`);
  });
  // --- Sixth try-out: calm or wild, vivid ---
  await page.evaluate(() => {
    // Fine detail in the smoke away from the figure, and how saturated its colours are, where it is lit.
    window.live.offFigure = () => { const { data, width, height } = window.live.pixels(), f = window.live.figureAt(); let detail = 0, n = 0, sat = 0, m = 0;
      const v = (x, y) => { const i = (y * width + x) * 4; return .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]; };
      for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) { if (Math.abs(x / width - f.x) < .15) continue; const i = (y * width + x) * 4, hi = Math.max(data[i], data[i + 1], data[i + 2]); if (hi < 30) continue;
        detail += Math.abs(v(x + 1, y) - v(x, y)) + Math.abs(v(x, y + 1) - v(x, y)); n++; sat += (hi - Math.min(data[i], data[i + 1], data[i + 2])) / hi; m++; }
      return { detail: detail / Math.max(1, n), saturation: sat / Math.max(1, m), lit: n }; };
  });
  await check('smoke: Calm gives smooth flowing smoke, Wild breaks it into curls', async () => {
    const r = await page.evaluate(() => { const at = swirl => { window.live.smoke(s => { s.smoke.swirl = swirl; s.smoke.response = 2; }); window.live.run(360); return window.live.offFigure(); }; return { calm: at(0), wild: at(1) }; });
    assert.ok(r.calm.lit > 1000 && r.wild.lit > 1000, `too little smoke to judge (${r.calm.lit}, ${r.wild.lit})`);
    assert.ok(r.calm.detail < r.wild.detail * .6, `calm ${r.calm.detail.toFixed(2)}, wild ${r.wild.detail.toFixed(2)}`);
  });
  await check('smoke: Vividness keeps mixed colours saturated instead of grey', async () => {
    // Both readings come from the same smoke, pixel by pixel: Vividness only colours the picture, and two separate runs differ by
    // more than it does whenever a slow frame (a shader compiling, other apps on the GPU) trips the stalled-camera restart.
    // Only pixels that are lit, away from the figure, and greyish at Vividness 0 count: those are what Vividness is for.
    const r = await page.evaluate(() => { const { renderer } = window.live.smoke(s => { s.smoke.swirl = 1; s.smoke.colourChange = 1; s.smoke.palette = [...window.live.m.NEON_STRATA]; }); window.live.run(480);
      renderer.flashGuard = false;
      const at = vividness => { renderer.settings.smoke.vividness = vividness; renderer.frame(0); const { data, width } = window.live.pixels(), f = window.live.figureAt();
        return Array.from({ length: data.length / 4 }, (_, p) => { const i = p * 4, hi = Math.max(data[i], data[i + 1], data[i + 2]);
          return hi < 30 || Math.abs((p % width) / width - f.x) < .15 ? -1 : (hi - Math.min(data[i], data[i + 1], data[i + 2])) / hi; }); };
      const before = at(0), after = at(1); let flat = 0, vivid = 0, n = 0;
      before.forEach((s, p) => { if (s >= 0 && s < .5 && after[p] >= 0) { flat += s; vivid += after[p]; n++; } });
      return { flat: flat / Math.max(1, n), vivid: vivid / Math.max(1, n), n }; });
    assert.ok(r.n > 1000, `only ${r.n} greyish smoke pixels to judge`);
    assert.ok(r.vivid > r.flat * 1.6, `saturation of greyish smoke at Vividness 1: ${r.vivid.toFixed(2)}, at 0: ${r.flat.toFixed(2)}`);
  });
  // --- Meridian Live: people move the living structure ---
  await page.evaluate(() => {
    // Frames one at a time with a pause between, so the presence grid's reads (which never block a frame) can arrive.
    // The Output guard on, as an operator turns it on: Meridian's flash limiter follows it, and these checks are of the limiter.
    window.live.meridian = (scene, change) => { const c = window.live.make(s => { s.look = 'meridian'; change?.(s); }); c.source.crowd = scene; c.renderer.flashGuard = true; return c; };
    // The pause comes before each frame, so the last frame is still on the canvas when the caller reads it.
    window.live.walk = async (frames, advance = true) => { const { source, renderer } = window.live.current; for (let i = 0; i < frames; i++) { await new Promise(r => setTimeout(r, 0)); if (advance) source.advance(window.live.STEP); renderer.frame(window.live.STEP); } };
    window.live.report = () => window.live.current.renderer.meridianReport();
    // Mean brightness (0..255) of the picture inside a window around uv (x, y), origin bottom-left.
    window.live.around = (x, y, r = .08) => { const { data, width, height } = window.live.pixels(); let sum = 0, n = 0;
      for (let py = Math.floor((1 - y - r) * height); py < (1 - y + r) * height; py++) for (let px = Math.floor((x - r * 9 / 16) * width); px < (x + r * 9 / 16) * width; px++) {
        if (px < 0 || py < 0 || px >= width || py >= height) continue; const i = (py * width + px) * 4; sum += data[i] + data[i + 1] + data[i + 2]; n += 3; }
      return n ? sum / n : 0; };
  });
  await check('meridian: people appear as bodies, and the picture gathers where they are', async () => {
    const r = await page.evaluate(async () => {
      const run = async scene => { window.live.meridian(scene); await window.live.walk(360); return window.live.report(); };
      const empty = await run('empty'); const emptyPicture = window.live.pixels().data.slice(); const emptyPng = await window.live.png();
      const people = await run('three'); const picture = window.live.pixels().data; const peoplePng = await window.live.png();
      // The quickest of several reads: any one of them may wait behind other work on the graphics card.
      let readbackMs = people.readbackMs; for (let i = 0; i < 10; i++) { await window.live.walk(6); readbackMs = Math.min(readbackMs, window.live.report().readbackMs); }
      const bright = (data, x, y) => { const { width, height } = window.live.pixels(); let sum = 0, n = 0;
        for (let py = Math.floor((1 - y - .2) * height); py < (1 - y + .2) * height; py++) for (let px = Math.floor((x - .07) * width); px < (x + .07) * width; px++) {
          if (px < 0 || py < 0 || px >= width || py >= height) continue; const i = (py * width + px) * 4; sum += data[i] + data[i + 1] + data[i + 2]; n += 3; } return sum / Math.max(1, n); };
      const lift = people.positions.map(b => bright(picture, b.x, b.y) - bright(emptyPicture, b.x, b.y));
      return { emptyPng, peoplePng, empty: empty.bodies, bodies: people.bodies, mode: people.mode, status: people.status, lift, attractEmpty: empty.attract, attractPeople: people.attract, readbackMs, gridMs: people.gridMs };
    });
    await save('meridian-empty', r.emptyPng); await save('meridian-three', r.peoplePng);
    assert.equal(r.empty, 0, 'nobody in the empty room');
    assert.equal(r.bodies, 3, `${r.bodies} bodies for three people (${r.status})`);
    assert.equal(r.mode, 'people');
    assert.ok(r.attractEmpty > .9 && r.attractPeople < .1, `attract empty ${r.attractEmpty}, with people ${r.attractPeople}`);
    for (const lift of r.lift) assert.ok(lift > 2, `the picture around each person is brighter than the empty room's: ${r.lift.map(v => v.toFixed(1))}`);
    assert.ok(r.readbackMs < 30, `presence grid read in ${r.readbackMs} ms`);
  });
  await check('meridian: the camera picture never reaches the artwork', async () => {
    for (const file of ['src/live/Meridian.ts', 'src/live/meridian-presence.ts', 'src/meridian/live-core.ts']) {
      const text = await fs.readFile(path.join(root, file), 'utf8');
      assert.ok(!/feed\.camera|uCamera|\.camera\b/.test(text), `${file} reads the camera picture`);
    }
    // And on screen: a camera full of bright stripes, with nobody found, draws exactly what an empty dark room draws.
    const r = await page.evaluate(async () => {
      window.live.meridian('empty'); await window.live.walk(120); const dark = window.live.pixels().data.slice();
      const c = window.live.meridian('empty'); c.source.field = true; c.made; await window.live.walk(1); window.live.current.made.provider.coverAll = false; await window.live.walk(119);
      return window.live.difference(dark, window.live.pixels().data);
    });
    assert.ok(r < 1, `a bright moving camera changed the empty picture by ${r}/255`);
  });
  await check('meridian: losing the camera eases into attract within two seconds, and its return does not jump', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('one'); await window.live.walk(240);
      const before = window.live.report();
      await window.live.walk(120, false);
      const lost = window.live.report();
      await window.live.walk(300);
      return { before, lost, back: window.live.report() };
    });
    assert.equal(r.before.bodies, 1);
    assert.equal(r.lost.status, 'Camera lost · attract');
    assert.ok(r.lost.attract > .9, `attract ${r.lost.attract} two seconds after the camera went`);
    assert.equal(r.back.bodies, 1); assert.ok(r.back.attract < .3, `attract ${r.back.attract} after the camera returned`);
  });
  await check('meridian: a people-model failure falls back to movement-only bodies', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('one'); await window.live.walk(30);
      window.live.current.made.provider.dispose();
      await window.live.walk(300);
      return window.live.report();
    });
    assert.equal(r.mode, 'movement');
    assert.ok(r.status.startsWith('Movement only'), r.status);
    assert.ok(r.bodies >= 1, `${r.bodies} bodies from movement alone`);
  });
  await check('meridian: the Live output goes through the flash limiter, and calm Meridian is left exactly as drawn', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('demo'); await window.live.walk(600);
      const { renderer } = window.live.current; renderer.frame(window.live.STEP);
      return { probe: renderer.probeLimiter(), report: window.live.report() };
    });
    assert.ok(r.report.limiter.on, `limiter on (${r.report.limiter.error})`);
    assert.equal(r.probe.changedBytes, 0, `${r.probe.changedBytes} bytes changed by the limiter`);
  });
  await check('meridian: a full-field strobe on the Live output is held to three flashes a second', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('empty'); await window.live.walk(30);
      const { renderer } = window.live.current; renderer.flashTest = true;
      const means = [];
      // Mean light, linear, as the flash rule measures it.
      const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      for (let i = 0; i < 180; i++) { renderer.frame(window.live.STEP); const { data } = window.live.pixels(); let sum = 0; for (let k = 0; k < data.length; k += 16) sum += .2126 * lin(data[k]) + .7152 * lin(data[k + 1]) + .0722 * lin(data[k + 2]); means.push(sum / (data.length / 16)); }
      renderer.flashTest = false;
      return means;
    });
    console.log('strobe light', r.filter((_, i) => i % 6 === 0).map(v => v.toFixed(3)).join(' '));
    // A flash is a rise of a tenth of full light (linear) from the last low.
    let low = r[0], flashes = 0, rising = false;
    for (const v of r) { if (v < low) { low = v; rising = false; } if (!rising && v - low >= .1) { flashes++; rising = true; } if (rising && v < low + .05) { rising = false; low = v; } else if (rising) low = Math.min(low, v); }
    assert.ok(flashes <= 3 * 3 + 1, `${flashes} flashes in three seconds of a 30 Hz strobe`);
    assert.ok(Math.max(...r) > .03, 'the picture is not simply black');
  });
  await page.evaluate(() => {
    // Three seconds of a 30 Hz full-field strobe on the Live output: the mean linear light of every frame.
    const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    window.live.light = () => { const { data } = window.live.pixels(); let sum = 0; for (let k = 0; k < data.length; k += 16) sum += .2126 * lin(data[k]) + .7152 * lin(data[k + 1]) + .0722 * lin(data[k + 2]); return sum / (data.length / 16); };
    window.live.darkest = () => { const { data } = window.live.pixels(); let low = 255; for (let k = 0; k < data.length; k += 4) low = Math.min(low, Math.max(data[k], data[k + 1], data[k + 2])); return low; };
    window.live.strobe = async () => { const { renderer } = window.live.current; renderer.flashTest = true; const means = [];
      for (let i = 0; i < 180; i++) { await new Promise(r => setTimeout(r, 0)); renderer.frame(window.live.STEP); means.push(window.live.light()); }
      renderer.flashTest = false; return means; };
  });
  const flashCount = means => { let low = means[0], flashes = 0, rising = false;
    for (const v of means) { if (v < low) { low = v; rising = false; } if (!rising && v - low >= .1) { flashes++; rising = true; } if (rising && v < low + .05) { rising = false; low = v; } else if (rising) low = Math.min(low, v); }
    return flashes; };
  await check('meridian: after the graphics card resets, the limiter says so, comes back, and holds a strobe again', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('three'); await window.live.walk(240);
      const before = await window.live.strobe(); await window.live.walk(30);
      const { renderer, canvas } = window.live.current, context = renderer.loseContextForCheck();
      const restored = new Promise(r => canvas.addEventListener('webglcontextrestored', r, { once: true }));
      context.lose(); await window.live.walk(10);
      const whileLost = window.live.report().limiter;
      context.restore(); await restored; await window.live.walk(240);
      // Anything the lost context left in the error queue is read off first; errors from drawing afterwards are what count.
      const gl = renderer.renderer.getContext(); const stale = []; for (let e = gl.getError(), n = 0; e && n < 8; e = gl.getError(), n++) stale.push(e);
      await window.live.walk(30);
      const report = window.live.report(), back = report.limiter, darkest = window.live.darkest(), glError = gl.getError(), bodies = report.bodies;
      const after = await window.live.strobe();
      return { bodies, before, after, whileLost, back, darkest, glError, stale, painted: window.live.painted(0).fraction };
    });
    assert.equal(r.bodies, 3, `${r.bodies} bodies after the restore: the presence grid must come back too`);
    assert.ok(r.whileLost.on === false && /graphics card reset/.test(r.whileLost.error ?? ''), `while lost: ${JSON.stringify(r.whileLost)}`);
    assert.ok(r.back.on === true && r.back.error === null, `after restore: ${JSON.stringify(r.back)}`);
    console.log(`context reset: errors left from the loss ${JSON.stringify(r.stale)}, darkest ${r.darkest}, strobe after ${Math.max(...r.after).toFixed(3)}`);
    assert.equal(r.glError, 0, `GL error ${r.glError} while drawing after the restore (left from the loss: ${r.stale})`);
    assert.ok(r.darkest <= 12, `the black is ${r.darkest}/255 after the restore`);
    assert.ok(flashCount(r.before) <= 1 && flashCount(r.after) <= 1, `flashes before ${flashCount(r.before)}, after ${flashCount(r.after)}; after ${r.after.slice(0, 8).map(v => v.toFixed(3))}`);
    assert.ok(Math.max(...r.after) < .2, `the strobe reached ${Math.max(...r.after).toFixed(3)} after the restore`);
  });
  await check('meridian: a graphics reset in the middle of a strobe stays limited throughout, and the picture is back within 3 s', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('three'); await window.live.walk(240);
      const painted = window.live.painted(0).fraction;
      const { renderer, canvas } = window.live.current, context = renderer.loseContextForCheck(), means = [];
      const restored = new Promise(r => canvas.addEventListener('webglcontextrestored', r, { once: true }));
      renderer.flashTest = true;
      for (let i = 0; i < 300; i++) {
        if (i === 90) context.lose();
        if (i === 120) context.restore();
        await new Promise(r => setTimeout(r, 0)); renderer.frame(window.live.STEP); means.push(window.live.light());
      }
      await restored;
      const during = window.live.report().limiter;
      renderer.flashTest = false;
      let steps = 0;
      for (; steps < 600; steps++) { await new Promise(r => setTimeout(r, 0)); window.live.current.source.advance(window.live.STEP); renderer.frame(window.live.STEP); if (window.live.painted(0).fraction > painted * .5) break; }
      return { means, during, painted, steps, after: window.live.painted(0).fraction, report: window.live.report() };
    });
    // Flashes in every one-second window (60 steps), through the loss and the restore.
    let worst = 0;
    for (let i = 0; i + 60 <= r.means.length; i += 10) worst = Math.max(worst, flashCount(r.means.slice(i, i + 60)));
    console.log(`reset mid-strobe: worst ${worst} flashes in a second, brightest ${Math.max(...r.means).toFixed(3)}, picture back after ${r.steps} steps`);
    assert.ok(worst <= 3, `${worst} flashes in one second across the reset`);
    assert.ok(Math.max(...r.means.slice(125)) < .2, `the strobe reached ${Math.max(...r.means.slice(125)).toFixed(3)} after the restore`);
    assert.ok(r.during.on === true && r.during.error === null, `limiter after the restore: ${JSON.stringify(r.during)}`);
    assert.ok(r.steps <= 180, `the picture took ${r.steps} steps (over 3 s at 60 fps) to come back (painted ${r.after} against ${r.painted})`);
  });
  await check('meridian: switching looks back and forth is limited, and other looks are shown exactly as drawn', async () => {
    const r = await page.evaluate(async () => {
      const c = window.live.meridian('three'); await window.live.walk(120);
      const { renderer } = c;
      // Paint shows black, Meridian a full-field white: switching every frame would be a 30 Hz strobe.
      renderer.flashTest = 'white'; const meridianFrames = [];
      for (let i = 0; i < 60; i++) {
        const meridian = i % 2 === 1;
        renderer.settings = { ...renderer.settings, look: meridian ? 'meridian' : 'paint' }; renderer.blackout = !meridian;
        await new Promise(r => setTimeout(r, 0)); renderer.frame(window.live.STEP);
        if (meridian) meridianFrames.push(window.live.light());
      }
      renderer.flashTest = false; renderer.blackout = false;
      renderer.settings = { ...renderer.settings, look: 'paint' }; await window.live.walk(60); renderer.frame(window.live.STEP);
      return { meridianFrames, paint: renderer.probeLimiter() };
    });
    assert.ok(Math.max(...r.meridianFrames) < .2, `Meridian frames reached ${Math.max(...r.meridianFrames).toFixed(3)}: ${r.meridianFrames.slice(0, 6).map(v => v.toFixed(3))}`);
    assert.equal(r.paint?.changedBytes, 0, `Paint after Meridian: ${JSON.stringify(r.paint)}`);
  });
  await check('meridian: if the limiter cannot run, the picture stays and a warning shows', async () => {
    const r = await page.evaluate(async () => {
      window.live.meridian('three'); await window.live.walk(120);
      const before = window.live.painted(0).fraction;
      const { renderer } = window.live.current; renderer.breakLimiter(); await window.live.walk(10);
      return { before, painted: window.live.painted(0).fraction, report: window.live.report() };
    });
    assert.ok(r.painted > .001, `painted ${r.painted} (before ${r.before})`);
    assert.equal(r.report.limiter.on, false); assert.ok(r.report.limiter.error, 'a warning is given');
  });
  await check('meridian: with the Output guard off the limiter does not run, says nothing, and the picture is as drawn', async () => {
    const r = await page.evaluate(async () => {
      const { renderer } = window.live.meridian('empty'); renderer.flashGuard = false; await window.live.walk(30);
      const means = await window.live.strobe();
      return { means, report: window.live.report().limiter, probe: renderer.probeLimiter() };
    });
    assert.equal(r.report.on, false, `limiter ${JSON.stringify(r.report)}`); assert.equal(r.report.error, null);
    assert.ok(flashCount(r.means) >= 30, `${flashCount(r.means)} flashes in three seconds of a 30 Hz strobe with the guard off`);
    assert.ok(r.probe === null || r.probe.changedBytes === 0, `the picture was changed: ${JSON.stringify(r.probe)}`);
  });
  await check('meridian: the Output guard switched off mid-strobe lets the limit go over seconds, never in one frame', async () => {
    const r = await page.evaluate(async () => {
      const { renderer } = window.live.meridian('empty'); await window.live.walk(30);
      const held = await window.live.strobe();
      renderer.flashTest = true; renderer.flashGuard = false; const after = [], reports = [];
      for (let i = 0; i < 360; i++) { await new Promise(r => setTimeout(r, 0)); renderer.frame(window.live.STEP); after.push(window.live.light()); if (i % 60 === 0) reports.push(window.live.report().limiter); }
      renderer.flashTest = false;
      return { held, after, reports, last: window.live.report().limiter };
    });
    const first = Math.max(...r.after.slice(0, 15)), late = Math.max(...r.after.slice(300));
    console.log(`guard off mid-strobe: held ${Math.max(...r.held).toFixed(3)}, first quarter second ${first.toFixed(3)}, after five seconds ${late.toFixed(3)}`);
    assert.ok(flashCount(r.held) <= 1 && Math.max(...r.held) < .2, `not held before the switch: ${Math.max(...r.held).toFixed(3)}`);
    assert.ok(first < .3, `the limit let go at once: ${first.toFixed(3)} in the first quarter second`);
    assert.ok(late > .9 && flashCount(r.after.slice(300)) >= 10, `the limit never let go: ${late.toFixed(3)}, ${flashCount(r.after.slice(300))} flashes in the last second`);
    assert.ok(r.reports[1].on === true && r.reports[1].error === null, `easing: ${JSON.stringify(r.reports[1])}`);
    assert.ok(r.last.on === false && r.last.error === null, `after easing: ${JSON.stringify(r.last)}`);
  });
  await check('meridian: the Output guard switched on over a bright picture holds it from there, with no dip to black', async () => {
    const r = await page.evaluate(async () => {
      const { renderer } = window.live.meridian('empty'); renderer.flashGuard = false; await window.live.walk(30);
      renderer.flashTest = 'white'; await window.live.walk(30); const before = window.live.light();
      renderer.flashGuard = true; const after = [];
      for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 0)); renderer.frame(window.live.STEP); after.push(window.live.light()); }
      const report = window.live.report().limiter;
      renderer.flashTest = false;
      const strobe = await window.live.strobe();
      return { before, after, report, strobe };
    });
    console.log(`guard on over white: before ${r.before.toFixed(3)}, darkest after ${Math.min(...r.after).toFixed(3)}`);
    assert.ok(r.before > .9, `the picture was not white before the switch: ${r.before.toFixed(3)}`);
    assert.ok(Math.min(...r.after) > .9, `the picture dipped to ${Math.min(...r.after).toFixed(3)} when the guard came on`);
    assert.ok(r.report.on === true && r.report.error === null, `limiter after the switch: ${JSON.stringify(r.report)}`);
    assert.ok(flashCount(r.strobe) <= 3 * 3 + 1, `${flashCount(r.strobe)} flashes in three seconds of a 30 Hz strobe once the guard is on`);
  });
  await check('meridian: two minutes at 1080p with the crowd test source', async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    const seconds = Number(process.env.MERIDIAN_PERF_SECONDS) || 120;
    const r = await page.evaluate(async seconds => {
      const { source, renderer } = window.live.meridian('demo', s => { s.quality = 1080; });
      let last = performance.now(), running = true; const gaps = [];
      renderer.start();
      const tick = now => { if (!running) return; gaps.push(now - last); source.advance((now - last) / 1000); last = now; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      await new Promise(r => setTimeout(r, 2000)); gaps.length = 0; renderer.stats();
      const reports = [];
      for (let t = 0; t < seconds; t += 10) { await new Promise(r => setTimeout(r, 10000)); reports.push(window.live.report()); }
      running = false;
      const stats = renderer.stats(); renderer.stop(); renderer.frame(1 / 60);
      const cost = renderer.probeLimiterCost(); gaps.sort((a, b) => a - b);
      const report = window.live.report();
      return { seconds, fps: stats.fps, worstMs: stats.worstMs, medianMs: gaps[gaps.length >> 1], p99Ms: gaps[Math.floor(gaps.length * .99)], over25ms: gaps.filter(g => g > 25).length, frames: gaps.length,
        limiterCpuMs: report.limiter.cpuMs, limiterGpu: cost, readbackMs: report.readbackMs, gridMs: report.gridMs, drawMs: report.drawMs, bodiesSeen: Math.max(...reports.map(x => x.bodies)), statuses: reports.map(x => x.status) };
    }, seconds);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());
    await fs.writeFile(path.join(out, 'meridian-performance.json'), JSON.stringify(r, null, 2));
    console.log(`meridian performance: ${JSON.stringify(r)}`);
    assert.ok(r.bodiesSeen >= 3, `at most ${r.bodiesSeen} bodies seen`);
    assert.ok(r.fps >= 58, `${r.fps.toFixed(1)} fps over ${r.seconds} s at 1080p (worst ${r.worstMs.toFixed(1)} ms, ${r.over25ms} frames over 25 ms)`);
  });
  /* STAGES */
  await check('no page errors', async () => assert.deepEqual(errors, []));
} finally {
  await app.close();
}
console.log(results.join('\n'));
