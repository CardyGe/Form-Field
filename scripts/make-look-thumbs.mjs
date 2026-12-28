// Renders the pictures on Camera's look buttons with the real looks and the drawn test people.
// Run: node scripts/make-look-thumbs.mjs [--only=look,look]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'work/look-thumbs'), assets = path.join(root, 'src/ui/assets/looks');
/** scene: the test source's crowd, or dance. at: seconds in. set: over the look's defaults. */
const RECIPES = {
  paint: { at: 4 }, smoke: { at: 4.4 }, relief: { at: 4 }, signal: { at: 4.4 }, morphogen: { at: 8, scene: 'three' }, meridian: { at: 7, scene: 'three' },
  kaleidoscope: { at: 4 }, strata: { at: 4.4 }, bender: { at: 4.4 },
  shadows: { at: 4.4 }, dust: { at: 4.2, set: { size: .5 } }, slices: { at: 4.7 }, garden: { at: 4.4, set: { size: .6 } }, strings: { at: 4.4, set: { count: 40, width: .5 } }, pool: { at: 4.4 },
  feed: { at: 4.4 }, statue: { at: 4.4 }, sheets: { at: 4.4 }, pins: { at: 4.4, set: { count: 48 } }, orbit: { at: 4.4 }, scan: { at: 4.4, set: { size: .6 } },
  corridor: { at: 4.4, set: { width: .6 } }, voxels: { at: 4.4, set: { count: 96, scatter: .08, spark: .15 } }, heat: { at: 4.4 }, net: { at: 4.4, set: { mesh: 34, width: .5 } },
};
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean);
for (const id of only ?? []) if (!(id in RECIPES)) throw new Error('No recipe for ' + id);
const chosen = Object.fromEntries(Object.entries(RECIPES).filter(([id]) => !only || only.includes(id)));
await fs.mkdir(out, { recursive: true }); await fs.mkdir(assets, { recursive: true });
await build({ stdin: { contents: "export {LiveRenderer} from './src/live/LiveRenderer';export {TestSource,TestMaskProvider,TestDepthProvider} from './src/live/test-source';export {defaultLiveSettings} from './src/live/settings';", resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'live.js'), logLevel: 'error' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8">');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:640,height:400,webPreferences:{backgroundThrottling:false,contextIsolation:true}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow();
  await page.waitForLoadState();
  const images = await page.evaluate(async recipes => {
    // The looks are stepped faster than real time, so the clock that decides whether people are still seen is stepped too.
    let clock = 1000; performance.now = () => clock;
    const m = await import('./live.js'), result = {};
    for (const [look, recipe] of Object.entries(recipes)) {
      const canvas = document.createElement('canvas'), source = new m.TestSource(); source.figure = true;
      if (recipe.scene) source.crowd = recipe.scene; else source.signalDemo = true;
      const renderer = new m.LiveRenderer(canvas, source, () => new m.TestMaskProvider(() => source), { preserveDrawingBuffer: true, makeDepth: () => new m.TestDepthProvider(() => source) }), settings = m.defaultLiveSettings();
      settings.look = look; settings.mirror = false; Object.assign(settings[look] ?? {}, recipe.set); renderer.settings = settings;
      for (let i = 0; i < recipe.at * 60; i++) { clock += 1000 / 60; source.advance(1 / 60); renderer.frame(1 / 60); if (i % 20 === 0) await new Promise(r => setTimeout(r)); }
      const small = new OffscreenCanvas(240, 120), g = small.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(canvas, 0, 60, 1920, 960, 0, 0, 240, 120);
      result[look] = [...new Uint8Array(await (await small.convertToBlob({ type: 'image/jpeg', quality: .82 })).arrayBuffer())];
      renderer.dispose(); renderer.renderer.forceContextLoss();
    }
    return result;
  }, chosen);
  for (const [look, bytes] of Object.entries(images)) await fs.writeFile(path.join(assets, look + '.jpg'), Buffer.from(bytes));
  console.log(`${Object.keys(images).length} pictures in ${path.relative(root, assets)}`);
} finally { await app.close(); }
