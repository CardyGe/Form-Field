// The effects of src/rendering/extras (Chrome, Blocks, Shatter...), drawn for real: off changes nothing, a small amount changes
// little, loops close, any order of frames gives the same frame, see-through layers stay so, and 4K looks like 1080.
// Run: node scripts/verify-extras.mjs [--only=chrome,rain] [--part=looks|kinds]   (the two parts can run side by side)
import './side-panel.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(','), part = process.argv.find(a => a.startsWith('--part='))?.slice(7);
assert.ok(!part || ['looks', 'kinds'].includes(part), 'No part ' + part);
// A folder for each selection, so halves of the list can run side by side.
const out = path.join(root, 'work/verify-extras', (only?.join('-') ?? 'all') + (part ? '-' + part : ''));
await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {EXTRAS,EXTRA_CHOICES} from './src/rendering/extras';export {EXTRA_PARAMETERS} from './src/core/extra-finishing';`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), logLevel: 'silent', loader: { '.jpg': 'empty', '.png': 'empty' } });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8">');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow(), errors = [];
  page.setDefaultTimeout(0); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const rows = await page.evaluate(async ({ only, part }) => {
    const m = await import('./renderer.js'), TAU = Math.PI * 2, R = new m.StudioRenderer(document.createElement('canvas')), rows = [];
    const make = (kind, params, transparent = false) => { const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); Object.assign(l.params, params); return { ...m.createProject(), background: '#000000', transparent, layers: [l] }; };
    const px = async (project, phase, w = 480, h = 270) => { await R.prepare(project); const b = await createImageBitmap(new Blob([await R.exportPNG(project, phase, w, h, 1)]), { premultiplyAlpha: 'none' }); const c = new OffscreenCanvas(480, 270), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, 480, 270); return x.getImageData(0, 0, 480, 270).data; };
    const apart = (a, b) => { let sum = 0, most = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > most) most = d; } return { mean: sum / a.length, most }; };
    const plain = {};
    if (part !== 'kinds') for (const e of m.EXTRAS) {
      if (only && !only.includes(e.id)) continue;
      const [amount] = e.keys, choice = e.keys.find(k => m.EXTRA_CHOICES[k] && k !== amount), looks = choice ? m.EXTRA_CHOICES[choice].map((name, i) => [name, { [choice]: i }]) : [['', {}]];
      for (const [name, look] of looks) for (const kind of ['surface', 'graphic', 'scope']) {
        const on = make(kind, { ...look, [amount]: 1 }), base = plain[kind] ??= await px(make(kind, {}), 1.3), row = { id: e.id, name, kind };
        row.off = apart(base, await px(make(kind, look), 1.3)).most;
        row.hint = apart(base, await px(make(kind, { ...look, [amount]: .01 }), 1.3)).mean;
        const first = await px(on, 0), mid = await px(on, 1.3); await px(on, 4);
        row.full = apart(base, mid).mean;
        row.loop = apart(first, await px(on, TAU)).most; row.order = apart(mid, await px(on, 1.3)).most;
        // The size of things does not depend on the picture, so one is enough.
        row.big = kind !== 'surface' ? 0 : apart(await px(on, 1.3, 1920, 1080), await px(on, 1.3, 3840, 2160)).mean;
        rows.push(row);
      }
      // Domes that hang, build and speed up: each crosses the end of the loop at its own pace.
      if (e.id === 'dome') for (const [name, more] of [['hold', { domeHold: .6 }], ['build', { domeBuild: 1, domeRush: 1, domeHits: 8, domeBuilds: 2 }], ['all on', { domeHold: .5, domeBuild: 1, domeRush: 1, domeHits: 9, domeBuilds: 2, domeWander: 1, domeGlass: 3, domeLife: 3 }]]) {
        const on = make('surface', { ...more, [amount]: 1 }), base = await px(make('surface', {}), 1.3), first = await px(on, 0), mid = await px(on, 1.3); await px(on, 4);
        rows.push({ id: e.id, name, kind: 'surface', off: 0, hint: 0, full: apart(base, mid).mean, loop: apart(first, await px(on, TAU)).most, order: apart(mid, await px(on, 1.3)).most, big: apart(await px(on, 1.3, 1920, 1080), await px(on, 1.3, 3840, 2160)).mean });
      }
      // The settings that count whole things per loop, at none: what is left has to close as well.
      const none = Object.fromEntries(m.EXTRA_PARAMETERS.filter(d => e.keys.includes(d.key) && d.section === 'Motion' && d.step === 1 && d.min <= 0).map(d => [d.key, 0]));
      const still = make('scope', { ...Object.fromEntries(m.EXTRA_PARAMETERS.filter(d => e.keys.includes(d.key) && d.section !== 'Shape' && d.max === 1 && !(d.key in none)).map(d => [d.key, 1])), ...none, ...(e.id === 'punch' ? { punchShake: 1, punchRoll: 1 } : {}), [amount]: 1 });
      rows.push({ id: e.id, name: 'none per loop', kind: 'scope', loop: apart(await px(still, 0), await px(still, TAU)).most, near: apart(await px(still, TAU - .002), await px(still, .002)).mean, step: apart(await px(still, 1.298), await px(still, 1.302)).mean });
      // A see-through layer: where there was nothing, an effect that draws no light of its own adds nothing.
      const clear = make('scope', { [amount]: 1, backgroundOpacity: 0 }, true), a = await px(clear, 1.3), before = await px(make('scope', { backgroundOpacity: 0 }, true), 1.3);
      const covered = d => { let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return n / (d.length / 4) / 255; };
      rows.push({ id: e.id, name: 'see-through', kind: 'scope', before: covered(before), after: covered(a) });
    }
    // Every kind of instrument takes every one: the picture changes and is not black.
    if (part !== 'looks') for (const kind of [...new Set(m.PRESETS.map(p => p.kind))]) {
      const spread = a => { let n = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) n += a[i]; return n / (a.length * .75); };
      const set = params => { const p = make(kind, params); p.layers[0].id = 'sweep'; return p; };
      let base; try { base = await px(set({}), 1.3); } catch (e) { rows.push({ id: kind, name: 'plain', kind, sweep: String(e) }); continue; }
      for (const e of m.EXTRAS) {
        if (only && !only.includes(e.id)) continue;
        const now = await px(set({ [e.keys[0]]: 1, ...(e.id === 'punch' ? { punchHits: 0 } : e.id === 'dome' ? { domeHits: 0, domeSize: .5 } : e.id === 'jolt' ? { joltHold: 1 } : {}) }), 1.3), change = apart(base, now).mean, light = spread(now), plain = spread(base);
        rows.push({ id: e.id, name: 'on ' + kind, kind, sweep: plain < .5 ? 'the plain picture is black here' : change < .3 ? 'nothing changes' : light < plain * .12 ? `too dark, ${light.toFixed(1)} of ${plain.toFixed(1)}` : '', change });
      }
    }
    return rows;
  }, { only, part });
  assert.deepEqual(errors, []);
  for (const r of rows) if ('sweep' in r) { if (r.sweep) console.log(`${r.id} ${r.name}: ${r.sweep}`); } else console.log(`${r.id} ${r.name}`.padEnd(26), r.kind.padEnd(8), 'full' in r ? `off ${r.off}  at 1% ${r.hint.toFixed(2)}  full ${r.full.toFixed(1)}  loop ${r.loop}  order ${r.order}  4K ${r.big.toFixed(2)}` : 'near' in r ? `loop ${r.loop}  across the seam ${r.near.toFixed(2)}, elsewhere ${r.step.toFixed(2)}` : `covers ${r.before.toFixed(3)} -> ${r.after.toFixed(3)}`);
  // These change by jumps, and the first jump of a loop is at its start.
  const jumps = ['jolt', 'circuit', 'aerial'];
  const bad = rows.filter(r => 'full' in r && (r.off > 0 || r.loop > 1 || r.order > 0 || r.big > 6 || r.hint > 4) || 'near' in r && (r.loop > 1 || r.near > r.step * 2 + 1 && !jumps.includes(r.id)));
  const sweep = rows.filter(r => r.sweep !== undefined); console.log(`${sweep.filter(r => !r.sweep).length} of ${sweep.length} instrument and effect pairs change the picture`);
  assert.deepEqual(bad, [], 'Each is still when off, gentle at first, closes its loop and keeps its look at 4K.');
  console.log(`${rows.length} cases passed`);
} finally { await app.close(); }
