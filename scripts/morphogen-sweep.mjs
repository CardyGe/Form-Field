// Shared by measure-morphogen-controls.mjs and verify-morphogen.mjs: builds the Morphogen bundle, opens a hidden
// Electron window on a cold profile, and measures how far a setting moves the final lit frame.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const sweepOut = path.join(root, 'work/morphogen');
const dir = path.join(sweepOut, 'sweep'), W = 960, H = 540, TH_W = 160, TH_H = 90;

/** The one definition of "how different": mean absolute difference of per-pixel luma (0-1) between two frames from `frame`. */
export function lumaDiff(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

async function bundleModule() {
  await fs.mkdir(dir, { recursive: true });
  await build({ stdin: { contents: `export {MorphEngine} from './src/morphogen/engine';
export {MORPH_CONTROLS, defaultMorphParams} from './src/morphogen/params';
export {MACROS, applyMacros, macrosFrom} from './src/morphogen/macros';
export {Passes} from './src/live/passes';
export * as THREE from 'three';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(dir, 'sweep.js'), logLevel: 'error' });
  return path.join(dir, 'sweep.js');
}

/**
 * Opens the harness. Returns { errors, controls(), frame(params, tag?), measure(a, b), sheet(rows), close() }.
 * `params` is a partial MorphParams over defaultMorphParams(); macro keys are ordinary keys, applied exactly as Live does
 * (applyMacros(own, macrosFrom(own))). Each frame is a fresh engine, seed 1, stepped 120 times at 1/60 s from its own warm start.
 * Deterministic because the steps run synchronously in one task (the engine's async activity probe cannot land mid-run),
 * time is the step index rather than a clock, and the profile is wiped so every run compiles shaders cold.
 */
export async function launchSweep() {
  await bundleModule();
  await fs.writeFile(path.join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><canvas id="a" width="${W}" height="${H}"></canvas>`);
  await fs.writeFile(path.join(dir, 'main.cjs'), `const {app,BrowserWindow}=require('electron');
app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(dir, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:${W},height:${H},useContentSize:true,webPreferences:{backgroundThrottling:false,contextIsolation:true,nodeIntegration:false}});w.loadFile(${JSON.stringify(path.join(dir, 'index.html'))});});`);
  await fs.rm(path.join(dir, 'user-data'), { recursive: true, force: true });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [path.join(dir, 'main.cjs')], env });
  const page = await app.firstWindow(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.evaluate(async ({ W, H }) => {
    const m = await import('./sweep.js');
    const renderer = new m.THREE.WebGLRenderer({ canvas: document.querySelector('#a'), antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = m.THREE.LinearSRGBColorSpace; renderer.toneMapping = m.THREE.NoToneMapping; renderer.autoClear = false;
    window.t = { m, renderer, passes: new m.Passes(renderer), thumbs: {} };
  }, { W, H });
  return {
    errors,
    /** Sliders the sweep measures (choice controls, step 1, are left out) and the eight macros. */
    controls: () => page.evaluate(() => {
      const { MORPH_CONTROLS, MACROS } = window.t.m;
      return { controls: MORPH_CONTROLS.filter(c => c.step < 1 && !MACROS.includes(c.key)), macros: MORPH_CONTROLS.filter(c => MACROS.includes(c.key)) };
    }),
    async frame(params = {}, tag = '') {
      return page.evaluate(({ params, tag, W, H, TH_W, TH_H }) => {
        const { m, renderer, passes, thumbs } = window.t, engine = new m.MorphEngine(passes, W, H);
        const own = { ...m.defaultMorphParams(), ...params }, played = m.applyMacros(own, m.macrosFrom(own)), input = { flow: null, people: null, impulse: 0, seedBurst: 0 };
        for (let i = 0; i < 120; i++) engine.step(1 / 60, i / 60, played, input);
        // The same sRGB encode verify-morphogen.mjs uses for its stills.
        const copy = passes.material('uniform sampler2D uImage;void main(){vec3 c=clamp(texture2D(uImage,vUv).rgb,0.,1.);gl_FragColor=vec4(mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);}', { uImage: { value: engine.output } });
        passes.draw(copy, null);
        const gl = renderer.getContext(), data = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, data);
        copy.dispose(); engine.dispose();
        const luma = new Float32Array(W * H);
        for (let i = 0; i < luma.length; i++) luma[i] = (.2126 * data[i * 4] + .7152 * data[i * 4 + 1] + .0722 * data[i * 4 + 2]) / 255;
        if (tag) { // GL rows run bottom-up, so flip while shrinking for the contact sheet
          const full = document.createElement('canvas'); full.width = W; full.height = H;
          full.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer), W, H), 0, 0);
          const thumb = document.createElement('canvas'); thumb.width = TH_W; thumb.height = TH_H;
          const x = thumb.getContext('2d'); x.translate(0, TH_H); x.scale(1, -1); x.drawImage(full, 0, 0, TH_W, TH_H);
          thumbs[tag] = thumb;
        }
        return luma;
      }, { params, tag, W, H, TH_W, TH_H });
    },
    async measure(a, b) { return lumaDiff(await this.frame(a), await this.frame(b)); },
    /** rows: [{ label, note, tags: [low, default, high] }] -> PNG bytes of a contact sheet. */
    async sheet(rows) {
      const b64 = await page.evaluate(({ rows, TH_W, TH_H }) => {
        const { thumbs } = window.t, LABEL = 190, c = document.createElement('canvas'); c.width = LABEL + TH_W * 3 + 8; c.height = rows.length * TH_H;
        const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.font = '12px sans-serif'; x.textBaseline = 'middle';
        rows.forEach((r, i) => {
          x.fillStyle = '#ddd'; x.fillText(r.label, 6, i * TH_H + TH_H / 2 - 8); x.fillStyle = '#8a8'; x.fillText(r.note, 6, i * TH_H + TH_H / 2 + 9);
          r.tags.forEach((t, j) => { if (thumbs[t]) x.drawImage(thumbs[t], LABEL + j * TH_W, i * TH_H); });
        });
        return c.toDataURL('image/png').split(',')[1];
      }, { rows, TH_W, TH_H });
      return Buffer.from(b64, 'base64');
    },
    close: () => app.close(),
  };
}

/** Every slider low (min) vs high (max), and each macro 0 vs .5 and 1 vs .5. Returns { [key]: { low, high, diff[, diffDown, diffUp] } }. */
export async function runSweep(sweep, log = () => {}) {
  const { controls, macros } = await sweep.controls(), result = {}, rows = [];
  const base = await sweep.frame({}, 'default');
  for (const c of controls) {
    const [lo, hi] = [await sweep.frame({ [c.key]: c.min }, `${c.key}:low`), await sweep.frame({ [c.key]: c.max }, `${c.key}:high`)];
    result[c.key] = { low: c.min, high: c.max, diff: lumaDiff(lo, hi) };
    log(c.key, result[c.key]);
  }
  for (const c of macros) {
    const [lo, hi] = [await sweep.frame({ [c.key]: 0 }, `${c.key}:low`), await sweep.frame({ [c.key]: 1 }, `${c.key}:high`)];
    const diffDown = lumaDiff(lo, base), diffUp = lumaDiff(hi, base);
    result[c.key] = { low: 0, high: 1, diffDown, diffUp, diff: Math.min(diffDown, diffUp) };
    log(c.key, result[c.key]);
  }
  for (const [key, r] of Object.entries(result).sort((a, b) => b[1].diff - a[1].diff)) rows.push({ label: key, note: `diff ${r.diff.toFixed(4)}`, tags: [`${key}:low`, 'default', `${key}:high`] });
  return { result, sheet: await sweep.sheet(rows) };
}
