// Measures which controls change each kind's picture most and writes them as the kind's default dials into
// src/core/default-pins.ts. Run: npm run measure:pins [-- --only=surface,oil] (--only measures and prints, writes nothing).
// Scratch (control scores, low/high contact sheets of each kind's picks) goes to work/pins.
//
// Each probe renders the kind's new layer (createLayer, seed 1729) through the app's StudioRenderer at 256x144, with
// the control at its low end and its high end, at fixed times 2.0 s and 4.5 s and 0.25 s after each (exact feedback:
// stateful kinds re-simulate from the start, so every frame is a pure function of its settings and time).
//   change = mean |RGB| difference (0-1) between each high frame and the nearest of the low end's frames every 0.5 s
//            round its 10 s loop (a high end that is only another moment of the loop, like pause, changes when, not what);
//   motion = |m(high) - m(low)|, m = mean |RGB| difference between frames 0.25 s apart (so speeds count);
//   score  = max(change, motion).
// Ends: min and max, except where they are the same picture or a pan: cyclic ([-pi,pi], [-180,180], hue, phase offset)
// and framing (centre, focal, vanish, press, camera, tilt) controls are probed at default -/+ a quarter of the range.
// Candidates: the kind's own controls the live-dial filter allows (tests/default-pins.test.ts); the colour grade (GRADE)
// only fills a kind with under six of its own (it moves every pixel, so it would top every kind like the effects below).
// Controls whose last step jumps the picture (KNOB_JUMPS) are left out: a dial must be safe to turn to its end.
// The finishing effects every kind shares are left out (each would top every kind with the same eight); on surface
// their amount knobs are measured for the record only.
// Picks: strongest first, at most 8, score >= floor = max(40% of the kind's best, 3x the repeat noise, 1.5/255);
// at most one of BRIGHTNESS (fades to black count); of two controls whose low-to-high changes correlate > .95, or an X/Y pair, the weaker is dropped;
// under 6 picks, the next strongest fill to 6. Meridian and Morphogen keep their curated macros and are not measured.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'work/pins');
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',');
const W = 256, H = 144, TIMES = [2, 4.5], STEP = .25, GRID = Array.from({ length: 20 }, (_, i) => i / 2);
const KEEP = ['meridian', 'morphogen'];
const GRADE = ['toneContrast', 'tonePivot', 'toneGamma', 'shadowLift', 'highlightRoll', 'vibrance', 'gradeTemperature', 'gradeTint'];
const BRIGHTNESS = ['exposure', 'shutter', 'orbitFade', 'lightPower', 'toneGamma', 'shadowLift', 'tonePivot', 'highlightRoll', 'fillLight', 'intensity', 'backgroundOpacity'];
const FRAMING = /[XY]$|^camera/;
const FLOOR_SHARE = .4, NOISE_TIMES = 3, FLOOR_MIN = 1.5 / 255, SAME = .95, MOST = 8, LEAST = 6;

await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';
export {createLayer,createProject,macroDefinitions,visibleParameterDefinitions,snapParameter} from './src/core/project';
export {reactable} from './src/map/targets';export {KNOB_JUMPS} from './src/map/knob-layout';export {needsPrepare} from './src/map/playout';
export {MERIDIAN_SAFETY} from './src/meridian/parameters';export {FINISH_PARAMETERS} from './src/core/finishing';export {DEFAULT_PINS} from './src/core/default-pins';`,
resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', outfile: path.join(out, 'renderer.js'), logLevel: 'silent' });
await fs.writeFile(path.join(out, 'index.html'), `<!doctype html><canvas id="c" width="${W}" height="${H}"></canvas>`);
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env }), page = await app.firstWindow(), errors = [];
page.setDefaultTimeout(600000);
page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

const started = Date.now(), result = {};
let current;
try {
  current = await page.evaluate(async ({ W, H, GRADE, FRAMING }) => {
    const m = await import('./renderer.js'), r = new m.StudioRenderer(document.querySelector('#c')), gl = r.renderer.getContext();
    const framing = new RegExp(FRAMING.source);
    const fixture = () => { // The smooth gradient verify-effect-audit.mjs grades.
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 128);
      g.addColorStop(0, 'rgba(210,55,95,.2)'); g.addColorStop(1, 'rgba(20,190,200,1)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      return { name: 'Grade fixture', dataUrl: c.toDataURL(), width: 128, height: 128, fit: 'cover' };
    };
    const project = (kind, params = {}) => {
      const layer = m.createLayer(kind);
      if (kind === 'image') layer.image = fixture();
      Object.assign(layer.params, params);
      return { ...m.createProject(), layers: [layer] };
    };
    // Exact feedback and a stopped preview: every frame is re-simulated from time 0, nothing carries over between calls.
    const frame = async (p, t) => {
      await r.prepare(p);
      r.exactFeedback = true;
      r.render(p, Math.PI * 2 * t / p.duration, W, H, undefined, false);
      const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length * .75 * 255); };
    const thumbs = {}, deltas = {};
    const thumb = (px, tag) => { // GL rows run bottom-up
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      const img = new ImageData(W, H); for (let y = 0; y < H; y++) for (let i = 0; i < W * 4; i++) img.data[y * W * 4 + i] = i % 4 === 3 ? 255 : px[(H - 1 - y) * W * 4 + i];
      x.putImageData(img, 0, 0); thumbs[tag] = c;
    };
    window.pins = {
      // The kind's candidates: own controls (not shared by every kind) plus the grade, through the test's live-dial filter.
      candidates(kind, extra) {
        const defs = m.macroDefinitions(kind), layer = m.createLayer(kind), visible = m.visibleParameterDefinitions(layer).map(d => d.key);
        const shared = new Set(m.FINISH_PARAMETERS.map(d => d.key));
        const before = { ...m.createProject(), layers: [layer] };
        const live = d => {
          if (d.momentary || m.KNOB_JUMPS[kind]?.includes(d.key) || !m.reactable(d).ok || !visible.includes(d.key) || m.MERIDIAN_SAFETY.includes(d.key)) return false;
          const now = layer.params[d.key] ?? d.default, next = m.snapParameter(d, now + (now + d.step <= d.max ? d.step : -d.step));
          return !m.needsPrepare(before, { ...before, layers: [{ ...layer, params: { ...layer.params, [d.key]: next } }] });
        };
        return defs.filter(d => !shared.has(d.key) || GRADE.includes(d.key) || extra.includes(d.key)).filter(d => d.step < 1).map(d => {
          const at = layer.params[d.key] ?? d.default, range = d.max - d.min;
          const cyclic = d.key === 'hue' || d.key === 'phaseOffset' || Math.abs(d.min + Math.PI) < 1e-6 && Math.abs(d.max - Math.PI) < 1e-6 || d.min === -180 && d.max === 180;
          const around = cyclic || framing.test(d.key);
          const lo = around ? Math.max(d.min, at - range / 4) : d.min, hi = around ? Math.min(d.max, at + range / 4) : d.max;
          return { key: d.key, label: d.label, lo, hi, at, live: live(d), fx: extra.includes(d.key), ends: around ? 'default -/+ quarter' : 'min..max' };
        });
      },
      async noise(kind, times) { const p = project(kind); let n = 0; for (const t of times) n = Math.max(n, diff(await frame(p, t), await frame(structuredClone(p), t))); return n; },
      async probe(kind, c, times, step, grid) {
        const ends = [], motion = [];
        for (const v of [c.lo, c.hi]) {
          const p = project(kind, { [c.key]: v }), shots = [], moves = [];
          for (const t of times) { const a = await frame(p, t); shots.push(a); moves.push(diff(a, await frame(p, t + step))); }
          ends.push(shots); motion.push(moves.reduce((s, x) => s + x, 0) / moves.length);
        }
        thumb(ends[0][0], `${kind}.${c.key}:low`); thumb(ends[1][0], `${kind}.${c.key}:high`);
        // The low-to-high change at the first time, 32x18 per channel, to find two controls that do the same thing.
        const d = new Float32Array(32 * 18 * 3), [a, b] = [ends[0][0], ends[1][0]];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let ch = 0; ch < 3; ch++) { const i = (y * W + x) * 4 + ch; d[((y >> 3) * 32 + (x >> 3)) * 3 + ch] += b[i] - a[i]; }
        deltas[`${kind}.${c.key}`] = d;
        const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
        const plainChange = mean(times.map((_, i) => diff(ends[0][i], ends[1][i])));
        // A high end that is only another moment of the low end's loop (pause, phase offset) changes when, not what:
        // its change is the distance to the nearest moment of the low end's loop (the motion term still counts it).
        const low = project(kind, { [c.key]: c.lo }), nearest = ends[1].map(() => Infinity);
        for (const t of grid) { const f = await frame(low, t); ends[1].forEach((h, i) => { nearest[i] = Math.min(nearest[i], diff(h, f)); }); }
        return { change: mean(nearest), plainChange, motion: Math.abs(motion[1] - motion[0]), motionLow: motion[0], motionHigh: motion[1] };
      },
      correlation(kind, a, b) {
        const x = deltas[`${kind}.${a}`], y = deltas[`${kind}.${b}`]; let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = x.length;
        for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; sxy += x[i] * y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; }
        const v = (sxx - sx * sx / n) * (syy - sy * sy / n); return v > 0 ? (sxy - sx * sy / n) / Math.sqrt(v) : 0;
      },
      sheet(rows) { // rows: [{ label, note, tags: [low, high] }] -> PNG base64
        const L = 210, c = document.createElement('canvas'); c.width = L + W * 2 + 8; c.height = rows.length * H;
        const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.font = '13px sans-serif'; x.textBaseline = 'middle';
        rows.forEach((row, i) => { x.fillStyle = '#ddd'; x.fillText(row.label, 6, i * H + H / 2 - 9); x.fillStyle = '#8a8'; x.fillText(row.note, 6, i * H + H / 2 + 9); row.tags.forEach((t, j) => thumbs[t] && x.drawImage(thumbs[t], L + j * (W + 4), i * H)); });
        return c.toDataURL('image/png').split(',')[1];
      },
    };
    return m.DEFAULT_PINS;
  }, { W, H, GRADE, FRAMING: { source: FRAMING.source } });

  const kinds = Object.keys(current).filter(k => !KEEP.includes(k) && (!only || only.includes(k)));
  for (const kind of kinds) {
    const t0 = Date.now();
    // On surface, the shared finishing effects' amount knobs too, to show why they are left out.
    const extra = kind === 'surface' ? ['glowMix', 'echo', 'printMix', 'ledAmount', 'charAmount', 'tileAmount', 'vhsAmount', 'crtAmount', 'splitAmount', 'mirrorAmount', 'bendAmount', 'sortAmount', 'polarAmount', 'gradMix'] : [];
    const controls = await page.evaluate(([k, e]) => window.pins.candidates(k, e), [kind, extra]);
    const noise = await page.evaluate(([k, t]) => window.pins.noise(k, t), [kind, TIMES]);
    for (const c of controls) Object.assign(c, await page.evaluate(([k, c, t, s, g]) => window.pins.probe(k, c, t, s, g), [kind, c, TIMES, STEP, GRID]));
    for (const c of controls) c.score = Math.max(c.change, c.motion);
    controls.sort((a, b) => b.score - a.score);
    // The kind's own controls first; the grade (shared by every kind) only fills a kind that has under six of its own.
    const own = c => !GRADE.includes(c.key), eligible = [...controls.filter(c => c.live && !c.fx && own(c)), ...controls.filter(c => c.live && !own(c))];
    const bright = c => BRIGHTNESS.includes(c.key);
    const best = eligible[0]?.score ?? 0, floor = Math.max(FLOOR_SHARE * best, NOISE_TIMES * noise, FLOOR_MIN);
    const picks = [], dropped = [];
    for (const c of eligible) {
      if (picks.length === MOST) break;
      if (picks.length >= LEAST && (c.score < floor || !own(c))) break;
      if (bright(c) && picks.some(bright)) { dropped.push({ key: c.key, why: 'second brightness control' }); continue; }
      const twin = /[XY]$/.test(c.key) ? picks.filter(p => p.key === c.key.slice(0, -1) + (c.key.endsWith('X') ? 'Y' : 'X')).map(p => p.key) : [];
      for (const p of picks) if (await page.evaluate(([k, a, b]) => window.pins.correlation(k, a, b), [kind, p.key, c.key]) > SAME) twin.push(p.key);
      if (twin.length) { dropped.push({ key: c.key, why: `same change as ${twin.join(', ')}` }); continue; }
      c.belowFloor = c.score < floor;
      picks.push(c);
    }
    picks.sort((a, b) => b.score - a.score);
    const rejectedAbove = controls.slice(0, MOST).filter(c => !c.live).map(c => c.key);
    result[kind] = { floor, noise, best, seconds: (Date.now() - t0) / 1000, picks: picks.map(c => c.key), dropped, rejectedInTop8: rejectedAbove, controls };
    const sheet = await page.evaluate(rows => window.pins.sheet(rows), picks.map(c => ({ label: `${c.key}${c.belowFloor ? ' (fill)' : ''}`, note: `${(c.score * 255).toFixed(1)}/255  ${c.change >= c.motion ? 'change' : 'motion'}`, tags: [`${kind}.${c.key}:low`, `${kind}.${c.key}:high`] })));
    await fs.writeFile(path.join(out, `${kind}.png`), Buffer.from(sheet, 'base64'));
    console.log(`${kind.padEnd(13)} ${result[kind].seconds.toFixed(0).padStart(4)} s  floor ${(floor * 255).toFixed(2)}/255  noise ${(noise * 255).toFixed(2)}  ${picks.map(c => `${c.key} ${(c.score * 255).toFixed(1)}${c.belowFloor ? '*' : ''}`).join(', ')}`);
    if (rejectedAbove.length) console.log(`${''.padEnd(13)} not live but in the top 8: ${rejectedAbove.join(', ')}`);
  }
  await fs.writeFile(path.join(out, 'scores.json'), JSON.stringify(result, null, 2));
  if (errors.length) { console.error('page errors:', errors); process.exitCode = 1; }
  else if (!only) {
    const date = new Date().toISOString().slice(0, 10), pins = Object.fromEntries(Object.keys(current).map(k => [k, KEEP.includes(k) ? current[k] : result[k].picks]));
    const width = Math.max(...Object.keys(pins).map(k => k.length));
    await fs.writeFile(path.join(root, 'src/core/default-pins.ts'), `import type { LayerKind } from '../shared/types';

/**
 * The dials every look starts with until its maker pins or unpins something: per kind, the controls that change the
 * picture most, strongest first. Generated by \`npm run measure:pins\` on ${date} (scripts/measure-default-pins.mjs says
 * how each is measured; re-run it after adding or changing a kind's controls, and review the diff and work/pins/*.png).
 * Meridian and Morphogen keep their eight curated macros. tests/default-pins.test.ts checks every key is a
 * non-momentary, continuous (live-adjustable) control visible on a new layer of its kind.
 */
export const DEFAULT_PINS: Record<LayerKind, string[]> = {
${Object.entries(pins).map(([k, v]) => `  ${`${k}:`.padEnd(width + 1)} [${v.map(x => `'${x}'`).join(', ')}],`).join('\n')}
};
`);
    console.log('wrote src/core/default-pins.ts');
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(0)} s`);
} finally { await app.close(); }
