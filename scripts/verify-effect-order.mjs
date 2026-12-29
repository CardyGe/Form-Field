// The movable effect order, drawn for real: a rearranged layer gives the picture its order promises, keeps its place, mask and
// blending, closes its loop, and every effect works from either end of the chain on every instrument.
// Run: node scripts/verify-effect-order.mjs [--part=moves|truth|truth-1|truth-2|ends|ends-graphic|ends-scope|ends-sculpture]
import './side-panel.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), part = process.argv.find(a => a.startsWith('--part='))?.slice(7) ?? 'all';
const out = path.join(root, 'work/verify-effect-order', part);
await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS,parameterDefinitions} from './src/core/project';export {CHAIN} from './src/core/effect-order';export {FINISH_EFFECTS,toggleFinishEffect,addFinishEffect,finishEffectsFor} from './src/ui/finish-rack';export {effectRuns} from './src/rendering/effect-chain';`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), logLevel: 'silent', loader: { '.jpg': 'empty', '.png': 'empty' } });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8">');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.commandLine.appendSwitch('allow-file-access-from-files');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow(), errors = [];
  page.setDefaultTimeout(0); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const rows = await page.evaluate(async part => {
    const m = await import('./renderer.js'), TAU = Math.PI * 2, W = 480, H = 270, R = new m.StudioRenderer(document.createElement('canvas')), rows = [];
    // Without the effects a preset may bring: a halo is not the same made before and after dimming.
    const preset = (kind, params = {}) => { const l = m.applyPreset(m.createLayer(kind), m.PRESETS.find(p => p.kind === kind).id); for (const e of m.FINISH_EFFECTS) for (const key of Object.keys(e.power)) l.params[key] = 0; Object.assign(l.params, params); return l; };
    const project = (...layers) => ({ ...m.createProject(), background: '#000000', highlights: 'exact', layers });
    const on = (layer, id) => { const e = m.FINISH_EFFECTS.find(x => x.id === id);
      if (id === 'colour') return { ...layer, params: { ...layer.params, hue: 1.6 } };
      if (id === 'tone') return { ...layer, params: { ...layer.params, toneGamma: 1.6 } };
      if (id === 'balance') return { ...layer, params: { ...layer.params, gradeTemperature: .8 } };
      // Dropouts come and go: here there are always some, shifted, as black ones can cover all of the part Mirror keeps.
      if (id === 'drop') layer = { ...layer, params: { ...layer.params, dropChance: .5, dropFill: 3 } };
      // Between its bursts it is the plain picture. And Mirror keeps the top, where water below never shows.
      if (id === 'jolt') layer = { ...layer, params: { ...layer.params, joltHold: 1 } };
      if (id === 'lake') layer = { ...layer, params: { ...layer.params, lakeForm: 1 } };
      // Rolled once: repeated, the usual chain bends the endless picture, and a file of the bent one repeats the bend.
      if (id === 'polar') return { ...layer, params: { ...layer.params, polarAmount: 1, polarMode: 0, polarRepeats: 1 } };
      // With its opening look, as the library adds it.
      const defs = m.parameterDefinitions(layer.kind); return m.toggleFinishEffect(m.addFinishEffect(layer, e, defs), e, defs); };
    const png = async (p, phase = 1.3) => { await R.prepare(p); return new Blob([await R.exportPNG(p, phase, W, H, 1)], { type: 'image/png' }); };
    const read = async blob => { const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = new OffscreenCanvas(W, H).getContext('2d'); c.drawImage(b, 0, 0); return c.getImageData(0, 0, W, H).data; };
    const px = async (p, phase) => read(await png(p, phase));
    const apart = (a, b) => { let sum = 0, most = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > most) most = d; } return { mean: sum / a.length, most }; };
    const light = a => { let n = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) n += a[i]; return n / (a.length * .75); };
    const kinds = [...new Set(m.PRESETS.map(p => p.kind))];

    // Dimming and mirroring give the same picture either way round. Rearranged, that is a trip through the compositor and back:
    // whatever the layer's place, mask, opacity, blending, halo or own colouring, it has to come out the same.
    // Not the Strata instrument: a warp in its usual place works before the instrument's own lines, and a moved one after them.
    if (part === 'all' || part === 'moves') for (const kind of kinds.filter(k => k !== 'strata')) for (const [name, change] of [
      ['plain', l => l], ['placed', l => ({ ...l, transform: { x: .12, y: -.08, scale: .7, rotation: .4 }, mask: { ...l.mask, kind: 'circle', size: .8, softness: .3 }, opacity: .7, blend: 'screen' })],
      ...(kind === 'fractal' ? [1, 2].map(n => ['colour mode ' + n, l => ({ ...l, params: { ...l.params, colorMode: n, colorMix: 1 } })]) : [])]) {
      const layer = change(preset(kind, { exposure: .6, mirrorAmount: 1, mirrorMode: 3 })), under = () => name === 'placed' ? [{ ...preset('surface'), id: 'under' }] : [];
      layer.id = 'top';
      const moved = { ...layer, order: ['colour', 'mirror'] };
      if (m.effectRuns(moved)?.length !== 2) { rows.push({ part: 'moves', kind, name, bad: 'not two runs' }); continue; }
      const a = await px(project(...under(), layer)), b = await px(project(...under(), moved)), d = apart(a, b);
      const twice = apart(a, await px(project(...under(), layer))).mean;
      rows.push({ part: 'moves', kind, name, ...d, twice, light: light(a), // Its contour lines are as wide as the detail they cross, which mirroring first softens.
        bad: d.mean > (name === 'colour mode 2' ? 3 : 1) ? 'the picture is not the same' : '' });
    }

    // The truth: draw one effect, keep that picture as a file, and put the other effect on the file.
    const pair = ['lumaWarp', 'liquid', 'warp', 'polar', 'mirror', 'split', 'gradient', 'balance', 'key', 'sort', 'maze', 'led', 'chars', 'tiles', 'shatter', 'crt', 'flat', 'print', 'colour', 'tone', 'glow'];
    const flat = async layer => { const file = await png({ ...project(layer), transparent: true }), dataUrl = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(file); });
      return { ...m.createLayer('image'), id: 'flat', image: { name: 'x', dataUrl, width: W, height: H, fit: 'cover' }, palette: layer.palette }; };
    // From a file too, and dimmed: a file holds nothing brighter than white, as the picture between two effects may.
    const base = await flat(preset('surface', { exposure: .45 }));
    // Drawn together while they keep their usual order: Characters and Tiles replace the cells before them, Print screen reads
    // Flat colour at its own dots, and Glow takes its light from before the compositor's own effects.
    const together = ['led chars', 'led tiles', 'chars tiles', 'flat print', 'flat glow', 'print glow', 'colour glow', 'tone glow'];
    const half = part === 'truth-1' ? 0 : part === 'truth-2' ? 1 : null;
    if (part === 'all' || part.startsWith('truth')) for (let i = 0; i < pair.length; i++) for (let j = i + 1; j < pair.length; j++) {
      if (half !== null && (i + j) % 2 !== half) continue;
      const [early, late] = [pair[i], pair[j]], plain = base, both = on(on(plain, early), late);
      const image = await flat(on(plain, late)), other = await flat(on(plain, early));
      const truth = await px(project(on(image, early))), usual = await px(project(both)), moved = await px(project({ ...both, order: [late, early] }));
      const before = await px(project(on(other, late)));
      const to = apart(moved, truth).mean, from = apart(usual, truth).mean, listed = apart(usual, before).mean, not = apart(moved, before).mean;
      // Where the order hardly shows there is nothing to tell apart; elsewhere the moved one has to be the closer by far.
      rows.push({ part: 'truth', name: `${early} before ${late}, as listed`, to: listed, from: not, bad: !together.includes(`${early} ${late}`) && listed > 1 && listed > not * .4 ? 'the usual picture is not in the order the rack lists' : '' });
      rows.push({ part: 'truth', name: `${late} before ${early}`, to, from, bad: to > 1 && to > from * .4 ? 'not the picture of the first with the second on it' : '' });
    }

    // An effect faded in between two others must not make the picture jump: it cuts the chain in two as it leaves 0.
    if (part === 'all' || part === 'moves') for (const [a, mid, b] of [['print', 'mirror', 'glow'], ['flat', 'mirror', 'glow'], ['led', 'mirror', 'tiles'], ['led', 'warp', 'chars'], ['chars', 'polar', 'tiles'], ['print', 'crt', 'glow'], ['mirror', 'split', 'warp'], ['tone', 'sort', 'flat']]) {
      const layer = [a, b].reduce(on, preset('surface', { exposure: .7 })), key = Object.keys(m.FINISH_EFFECTS.find(e => e.id === mid).power)[0], at = async n => px(project({ ...layer, params: { ...layer.params, [key]: n }, order: [a, mid, b] }));
      const jump = apart(await at(0), await at(.001)).mean;
      rows.push({ part: 'moves', name: `${mid} fades in between ${a} and ${b}`, jump, bad: jump > 4 ? 'the picture jumps' : '' });
    }

    // From either end of the chain, on every instrument: it draws, does something, and closes its loop.
    if (part === 'all' || part.startsWith('ends')) for (const id of m.CHAIN) for (const kind of ['graphic', 'scope', 'sculpture'].filter(k => !['graphic', 'scope', 'sculpture'].includes(part.slice(5)) || k === part.slice(5))) {
      const others = ['mirror', 'sort', 'crt'].filter(x => x !== id), base = others.reduce(on, preset(kind));
      if (!m.finishEffectsFor(base, m.parameterDefinitions(kind)).some(e => e.id === id)) continue;
      const layer = on(base, id), without = await px(project(base));
      for (const order of [[id, ...others], [...others, id]]) {
        const p = project({ ...layer, order }), first = await px(p, 0), mid = await px(p, 1.3); await px(p, 4);
        const again = apart(mid, await px(p, 1.3)).most, loop = apart(first, await px(p, TAU)).most, does = apart(mid, without).mean, seen = light(mid), was = light(without);
        rows.push({ part: 'ends', name: `${id} ${order[0] === id ? 'first' : 'last'}`, kind, does, seen, was, bad: again ? `not the same twice, ${again}` : loop > 1 ? `the loop is open, ${loop}` : does < .01 ? 'does nothing' : seen < was * .05 ? 'too dark' : '' });
      }
    }
    if (part === 'all' || part === 'ends') for (const kind of kinds) {
      const layer = ['mirror', 'print', 'crt', 'tiles'].reduce(on, preset(kind)), p = project({ ...layer, order: ['crt', 'print', 'tiles', 'mirror'] }), a = light(await px(project(preset(kind)))), b = light(await px(p));
      rows.push({ part: 'ends', name: 'four reversed', kind, seen: b, was: a, bad: a > .5 && b < a * .05 ? 'too dark' : '' });
    }
    return rows;
  }, part);
  assert.deepEqual(errors, []);
  const n = v => typeof v === 'number' ? v.toFixed(2) : v;
  for (const r of rows) if (r.bad || process.argv.includes('--list')) console.log(Object.entries(r).map(([k, v]) => `${k} ${n(v)}`).join('  '));
  assert.equal(rows.filter(r => r.bad).length, 0, 'Every rearranged layer draws what its order says.');
  console.log(`${rows.length} cases passed`);
} finally { await app.close(); }
