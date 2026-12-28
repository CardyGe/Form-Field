// Plays a video through Camera as a show would: the real person finder, the real depth helper and the real looks, at full speed.
// Run: node scripts/play-depth-looks.mjs <video> --looks=statue,scan [--at=2,4] [--set='{"lamps":1}'] [--start=2] [--effects='{"params":{"glowMix":0.6}}'] [--links='[["body.up","live.feed.tint",1]]'] [--reverse] [--empty-depth] [--name=x] [--load=1080]
// Writes work/depth/<name>/<look>-<seconds>.png and prints how fast it ran.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback, has = name => process.argv.includes(`--${name}`);
const video = path.resolve(process.argv[2]), looks = option('looks', 'statue').split(','), at = option('at', '2,4').split(',').map(Number), name = option('name', 'play');
const out = path.join(root, 'work/depth', name);
await fs.mkdir(out, { recursive: true });
// Vite's inline workers, for esbuild.
const inlineWorker = { name: 'inline-worker', setup(b) {
  b.onResolve({ filter: /\?worker&inline$/ }, a => ({ path: path.resolve(a.resolveDir, a.path.replace('?worker&inline', '.ts')), namespace: 'worker' }));
  b.onLoad({ filter: /.*/, namespace: 'worker' }, async a => {
    const made = await build({ entryPoints: [a.path], bundle: true, format: 'iife', write: false, target: 'es2022', logLevel: 'error' });
    return { contents: `const u=URL.createObjectURL(new Blob([${JSON.stringify(made.outputFiles[0].text)}],{type:'text/javascript'}));export default class extends Worker{constructor(){super(u);}}` };
  });
} };
await build({ stdin: { contents: `export {Stage} from './src/live/Stage';export {defaultLiveSettings} from './src/live/settings';export {startValues,libraryLook,isLibrary} from './src/live/library';`, resolveDir: root, loader: 'ts' }, plugins: [inlineWorker], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'live.js'), logLevel: 'error' });
await fs.rm(path.join(out, 'mediapipe'), { force: true });
await fs.symlink(path.join(root, 'public/mediapipe'), path.join(out, 'mediapipe'));
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><input type="file">');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow,ipcMain}=require('electron');const {setupDepth}=require(${JSON.stringify(path.join(root, 'electron/depth.cjs'))});
app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'user-data'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1280,height:720,webPreferences:{preload:${JSON.stringify(path.join(root, 'electron/preload.cjs'))},backgroundThrottling:false,contextIsolation:true,sandbox:true}});const d=${has('empty-depth') ? 'null' : 'setupDepth({ipcMain,isOurs:c=>c===w.webContents})'};app.on('will-quit',()=>d?.stop());w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow();
  page.on('pageerror', e => console.error('page error:', String(e).slice(0, 600)));
  page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text().slice(0, 900)); });
  await page.setInputFiles('input', video);
  await page.evaluate(async quality => {
    const m = await import('./live.js'), canvas = document.body.appendChild(document.createElement('canvas'));
    const stage = new m.Stage(canvas, { preserveDrawingBuffer: true }), settings = m.defaultLiveSettings();
    settings.quality = quality; settings.source = { ...settings.source, kind: 'file' }; settings.mirror = false;
    window.play = { m, canvas, stage, settings, file: document.querySelector('input').files[0] };
  }, Number(option('load', '1080')));
  for (const look of looks) {
    const shots = await page.evaluate(async ({ look, at, set, start, reverse, effects, links }) => {
      const { m, canvas, stage, settings, file } = window.play;
      settings.look = look; settings.reverse.on = reverse;
      if (m.isLibrary(look)) { const s = m.libraryLook(look).starts[start]; Object.assign(settings[look], m.startValues(look, s), { palette: [...s.palette ?? m.libraryLook(look).palette] }); }
      Object.assign(settings[look], set); settings.effects = { params: {}, on: 'all', ...effects };
      settings.links = links.map(([input, target, amount], i) => ({ id: `l${i}`, input, target, mode: 'modulate', amount, low: 0, high: 1, attackMs: 80, releaseMs: 350, on: true, name: '' })); stage.apply({ ...settings }, file);
      const wait = ms => new Promise(r => setTimeout(r, ms)), begun = performance.now(), out = [];
      for (let i = 0; i < 300 && !(stage.renderer.peopleDiagnostics().ready && stage.renderer.depthDiagnostics().presence >= 1); i++) await wait(20);
      const ready = performance.now() - begun, from = performance.now(), before = stage.renderer.depthDiagnostics().found, masks = stage.renderer.peopleDiagnostics().masks; window.__studioTest.liveFrames.mark();
      const body = [], watch = setInterval(() => { const b = stage.renderer.bodies?.signals; if (b) body.push(`${stage.source?.element?.currentTime?.toFixed(1) ?? ''}s ${stage.renderer.peopleDiagnostics().ready ? '' : 'nobody found yet '}` + Object.values(b).map(v => +v.toFixed(2)).join('/')); }, 500);
      for (const t of at) {
        await wait(Math.max(0, from + t * 1000 - performance.now()));
        const copy = new OffscreenCanvas(960, 540), g = copy.getContext('2d'); g.drawImage(canvas, 0, 0, 960, 540);
        const bytes = new Uint8Array(await (await copy.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); out.push(btoa(s));
      }
      clearInterval(watch);
      const seconds = (performance.now() - from) / 1000, d = stage.renderer.depthDiagnostics(), f = window.__studioTest.liveFrames.read();
      return { out, report: { ready: Math.round(ready), fps: Math.round(f.fps), p99: +f.p99Ms.toFixed(1), depthPerSecond: Math.round((d.found - before) / seconds), masksPerSecond: Math.round((stage.renderer.peopleDiagnostics().masks - masks) / seconds), depth: d, people: stage.renderer.peopleDiagnostics(), ...(body.length ? { body } : {}) } };
    }, { look, at, set: JSON.parse(option('set', '{}')), start: Number(option('start', '0')), reverse: has('reverse'), effects: JSON.parse(option('effects', '{}')), links: JSON.parse(option('links', '[]')) });
    for (const [i, png] of shots.out.entries()) await fs.writeFile(path.join(out, `${look}-${at[i]}.png`), Buffer.from(png, 'base64'));
    console.log(look, JSON.stringify(shots.report));
  }
} finally { await app.close(); }
