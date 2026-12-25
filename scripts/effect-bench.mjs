// Every Finish effect in every mode, as it looks and costs when added: contact sheets to judge by eye, and GPU times.
// Run: node scripts/effect-bench.mjs [--only=warp,jpeg] [--sheets | --times] [--out=<folder>] [--set=jpegQuality:.1,...] [--fade]
// --fade adds each effect at 5% and at 30%, as a slider brings it in.
// Times are the added milliseconds over the plain layer. Close every other app that draws before trusting them.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = path.resolve(option('out') ?? path.join(root, 'work/effect-bench')), only = option('only')?.split(',');
const extra = Object.fromEntries((option('set') ?? '').split(',').filter(Boolean).map(s => s.split(':')).map(([k, v]) => [k, +v]));
const sheets = !process.argv.includes('--times'), times = !process.argv.includes('--sheets'), fade = process.argv.includes('--fade');
await fs.mkdir(out, { recursive: true });
await build({
  stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';
export {FINISH_EFFECTS} from './src/ui/finish-rack';export {FINISH_PARAMETERS} from './src/core/finishing';
export {GRADIENT_PALETTES,SPLIT_SHAPES} from './src/rendering/colour-lens';export * from './src/rendering/warp';export * from './src/rendering/signal';
export {LED_SHAPES,CHAR_SETS,TILE_STYLES} from './src/rendering/tiles';export {SORT_SHAPES,SORT_BY} from './src/rendering/sort';export {SLIT_MODES,SLIT_SHAPES} from './src/rendering/slitscan';export {EXTRA_CHOICES,EXTRAS} from './src/rendering/extras';export {POINTS_FORMS} from './src/rendering/depth';export {NEON_FLOWS,NEON_COLOURS} from './src/rendering/neon';`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), logLevel: 'silent', loader: { '.jpg': 'empty', '.png': 'empty' },
});
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8">');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow(), errors = [];
  page.setDefaultTimeout(0);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const ids = await page.evaluate(async ({ only, extra, fade }) => {
    const m = await import('./renderer.js'), names = list => list.map(v => v.name ?? v);
    // The effects without a switch, at a setting someone would use.
    const LOOKS = { colour: { saturation: 1.5, hue: .6 }, tone: { toneContrast: 1.5, toneGamma: .85 }, balance: { gradeTemperature: .5, gradeShadowTint: .5, gradeShadowColour: 4 } };
    const MODES = { gradient: [['gradPalette', names(m.GRADIENT_PALETTES)]], key: [['keyMode', ['Brightness', 'Hue']]], glow: [['glowStreak', ['No streak', 'Streak']]], split: [['splitShape', m.SPLIT_SHAPES]],
      warp: [['bendField', m.WARP_FIELDS]], liquid: [['liquidStyle', m.LIQUID_STYLES]], lumaWarp: [['lumaWarpMode', m.LUMA_MODES]], polar: [['polarMode', m.POLAR_MODES]], mirror: [['mirrorMode', m.MIRROR_MODES]],
      sort: [['sortShape', m.SORT_SHAPES], ['sortBy', m.SORT_BY]], print: [['printType', ['Dots', 'Lines', 'Dither', 'Blue noise']], ['printColour', ['Layer colour', 'One ink', 'RGB light', 'CMYK ink', 'Retro']]],
      led: [['ledShape', m.LED_SHAPES]], chars: [['charSet', names(m.CHAR_SETS)]], tiles: [['tileStyle', m.TILE_STYLES]], time: [['slitMode', m.SLIT_MODES], ['slitShape', m.SLIT_SHAPES]],
      drop: [['dropFill', m.DROP_FILLS]], crt: [['crtMask', m.CRT_MASKS]], databend: [['databendMode', m.DATABEND_MODES], ['databendAxis', m.DATABEND_AXES]],
      cloud: [['pointsForm', m.POINTS_FORMS]], neon: [['neonFlow', m.NEON_FLOWS], ['neonColour', m.NEON_COLOURS]],
      ...Object.fromEntries(m.EXTRAS.map(e => [e.id, e.keys.filter(key => m.EXTRA_CHOICES[key]).map(key => [key, m.EXTRA_CHOICES[key]])])) };
    const cases = [];
    for (const effect of m.FINISH_EFFECTS) {
      if (only && !only.includes(effect.id)) continue;
      const start = LOOKS[effect.id] ?? { ...effect.power, ...effect.start }, modes = MODES[effect.id] ?? [], looks = [];
      if (!modes.length) looks.push(['As added', {}]);
      modes.forEach(([key, list], group) => list.forEach((name, i) => { if (group && m.FINISH_PARAMETERS.find(p => p.key === key).default === i) return; looks.push([name, { [key]: i }]); }));
      const amount = Object.keys(effect.power)[0];
      if (fade && amount) looks.push(['At 5%', { [amount]: .05 }], ['At 30%', { [amount]: .3 }]);
      cases.push({ id: effect.id, looks: looks.map(([name, p]) => [name, { ...start, ...p, ...extra }]) });
    }
    // A pattern is one repeating tile, and a scope is thin light on black: where effects fail first.
    const kinds = ['surface', 'fractal', 'liquid', 'meridian', 'graphic', 'scope'];
    const layer = (kind, params) => { const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); l.id = kind; Object.assign(l.params, params); return l; };
    const project = (kind, params) => ({ ...m.createProject(), background: '#000000', transparent: false, layers: [layer(kind, params)] });
    window.bench = { m, cases, kinds, project };
    return cases.map(c => c.id);
  }, { only, extra, fade });
  if (sheets) for (const id of ids) {
    const data = await page.evaluate(async id => {
      const { m, cases, kinds, project } = window.bench, W = 480, H = 270, looks = [['Plain', {}], ...cases.find(c => c.id === id).looks], R = window.bench.sheet ??= new m.StudioRenderer(document.createElement('canvas'));
      const sheet = new OffscreenCanvas(W * kinds.length, H * looks.length), x = sheet.getContext('2d');
      for (const [row, [name, params]] of looks.entries()) for (const [column, kind] of kinds.entries()) {
        const p = project(kind, params);
        if (!m.FINISH_EFFECTS.find(e => e.id === id).supported(p.layers[0])) continue; // The app does not offer it there.
        await R.prepare(p);
        x.drawImage(await createImageBitmap(new Blob([await R.exportPNG(p, 2.2, 960, 540)])), column * W, row * H, W, H);
        if (!column) { x.font = '600 16px sans-serif'; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(0, row * H, 150, 24); x.fillStyle = '#fff'; x.fillText(name, 6, row * H + 17); }
      }
      const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/jpeg', quality: .92 })).arrayBuffer());
      let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(text);
    }, id);
    await fs.writeFile(path.join(out, `${id}.jpg`), Buffer.from(data, 'base64'));
  }
  if (times) {
    const rows = await page.evaluate(async () => {
      const { m, cases, project } = window.bench, R = new m.StudioRenderer(document.createElement('canvas')), gl = R.renderer.getContext(), pixel = new Uint8Array(4), rows = [];
      const draw = (p, w, h, i) => { const t = performance.now(); R.render(p, (i % 240) / 240 * Math.PI * 2, w, h); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
      const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1], plain = project('surface', {});
      await R.prepare(plain); for (let i = 0; i < 200; i++) draw(plain, 1920, 1080, i);
      for (const { id, looks } of cases) for (const [name, params] of looks) {
        const p = project('surface', params), row = { id, name };
        for (let i = 0; i < 4; i++) draw(plain, 1920, 1080, i);
        await R.prepare(p); row.first = draw(p, 1920, 1080, 4);
        for (const [size, w, h, frames] of [['hd', 1920, 1080, 14], ['uhd', 3840, 2160, 8]]) {
          const added = [], base = [];
          for (let round = 0; round < 4; round++) {
            const time = q => { for (let i = 0; i < 3; i++) draw(q, w, h, i); return middle(Array.from({ length: frames }, (_, i) => draw(q, w, h, i + 3))); };
            const a = time(plain), b = time(p); if (round) { added.push(b - a); base.push(a); }
          }
          row[size] = middle(added); row[size + 'Plain'] = middle(base);
        }
        rows.push(row);
      }
      R.dispose(); return rows;
    });
    await fs.writeFile(path.join(out, 'times.json'), JSON.stringify(rows, null, 1));
    console.log('effect'.padEnd(26) + '1080p   4K      first frame   (added ms; plain 1080p and 4K beside)');
    for (const r of rows) console.log(`${r.id} ${r.name}`.padEnd(26) + `${r.hd.toFixed(2).padEnd(8)}${r.uhd.toFixed(2).padEnd(8)}${r.first.toFixed(1).padEnd(14)}${r.hdPlain.toFixed(2)} ${r.uhdPlain.toFixed(2)}`);
  }
  if (errors.length) { console.error(errors.slice(0, 5).join('\n')); process.exitCode = 1; }
} finally { await app.close(); }
