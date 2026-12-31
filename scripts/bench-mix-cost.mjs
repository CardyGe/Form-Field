// What a frame of Mix costs, every frame waited for: a saved set as it is, each effect of its Master alone and without it, or
// every effect or instrument there is. On a quiet Mac: node scripts/bench-mix-cost.mjs set <mix-set.json> | effects | instruments [part/parts]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), [what, arg = '1/1', size = '1080'] = process.argv.slice(2), out = path.join(root, `work/bench-mix-cost-${what}-${what === 'set' || what === 'sizes' ? 0 : arg.split('/')[0].slice(0, 9)}`);
await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {MixRenderer} from './src/mix/MixRenderer';export {HANDS} from './src/mix/mix';export {createProject,createLayer,visibleParameterDefinitions} from './src/core/project';export {INSTRUMENT_KINDS} from './src/core/instruments';export {FINISH_EFFECTS,addFinishEffect,finishAmount} from './src/ui/finish-rack';export {effectsLayer,effectsProject,effectsDefinitions,keepEffects} from './src/live/effects';`, resolveDir: root },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), logLevel: 'error' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><body>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'gpu-profile'))});app.commandLine.appendSwitch('allow-file-access-from-files');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1300,height:900,webPreferences:{backgroundThrottling:false}});w.loadFile('index.html');});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env }), page = await app.firstWindow();
page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log('PAGE', m.text().slice(0, 300)); });
try {
  await page.evaluate(async height => {
    const k = globalThis.kit = { ...await import('./renderer.js') }, canvas = document.createElement('canvas'), mix = k.mix = new k.MixRenderer(canvas), gl = canvas.getContext('webgl2'), one = new Uint8Array(4), H = Number(height), W = Math.round(H * 16 / 9);
    // The sizes the decks are drawn at are not what is measured: always whole.
    mix.pace.shares = ({ seen }) => seen.map(s => s ? { scale: 1, every: 1 } : { scale: .5, every: 2 });
    let now = 1000; const pause = ms => new Promise(r => setTimeout(r, ms));
    k.frame = (hands = {}) => ({ hands: { ...k.HANDS, ...hands }, style: 'blend', follow: false, signals: {}, externalTempo: false });
    k.ready = async frame => { for (let i = 0; i < 4000; i++) { mix.draw(frame, now += 8.333, W, H); await pause(4); if (!mix.waiting(0) && !mix.waiting(1) && (k.any || mix.decks.every(d => !d.project || d.studio.ownBuilt) && mix.effects.ownBuilt)) return; } throw Error('never ready'); };
    /** Until the bank really holds the picture and nothing is being built any more. */
    k.held = async frame => { for (let i = 0; i < 6000; i++) { mix.draw(frame, now += 8.333, W, H); await pause(4); if (mix.picture !== mix.mixed.texture && !mix.effects.warming && !mix.decks.some(d => d.studio.warming)) return; } throw Error('the bank never held'); };
    k.cost = async (frame, frames = 60, first = 20) => { const all = []; for (let i = -first; i < frames; i++) { const from = performance.now(); mix.draw(frame, now += 8.333, W, H); mix.toCanvas(W, H); const code = performance.now() - from; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); if (i >= 0) all.push([performance.now() - from, code]); if (i % 20 === 0) await pause(0); }
      const by = n => all.map(a => a[n]).sort((a, b) => a - b), t = by(0), c = by(1); return { ms: +t[Math.floor(frames / 2)].toFixed(1), p95: +t[Math.floor(frames * .95)].toFixed(1), max: +t.at(-1).toFixed(1), mean: +(t.reduce((a, b) => a + b, 0) / frames).toFixed(1), code: +c[Math.floor(frames / 2)].toFixed(1) }; };
  }, size);
  const show = (name, c) => console.log(`${name.padEnd(30)} ${String(c.ms).padStart(6)} ms  mean ${String(c.mean).padStart(5)}  95% ${String(c.p95).padStart(6)}  most ${String(c.max).padStart(6)}  code ${c.code}`);
  if (what === 'sizes') {
    const set = JSON.parse(await fs.readFile(arg, 'utf8'));
    console.log(await page.evaluate(async set => { const k = kit, m = k.mix; m.setDeck(0, set.decks[0]); m.setDeck(1, set.decks[1]); k.any = true; await k.ready(k.frame({ fader: .5 })); for (let i = 0; i < 100; i++) { m.draw(k.frame({ fader: .5 }), performance.now(), 1920, 1080); await new Promise(r => setTimeout(r, 5)); }
      const out = []; for (const [a, b] of [[1, 1], [.75, .75], [.6, .6], [.75, .75], [1, .5], [.75, .75], [1, .5]]) { m.pace.shares = () => [{ scale: a, every: 1 }, { scale: b, every: 1 }]; const f = []; for (let i = 0; i < 6; i++) f.push((await k.cost(k.frame({ fader: .5 }), 1, 0)).ms); out.push(`${a} ${b}: ${f.join(' ')}`); } return out.join('\n'); }, set));
  } else if (what === 'set') {
    const set = JSON.parse(await fs.readFile(arg, 'utf8'));
    await page.evaluate(async set => { const k = kit; k.mix.setDeck(0, set.decks[0]); k.mix.setDeck(1, set.decks[1]); for (const id of Object.keys(set.effects.rack)) { const e = k.FINISH_EFFECTS.find(e => e.id === id), a = k.finishAmount(e); if (a && !set.effects.params[a.key]) set.effects.params[a.key] = a.usual; } k.mix.setMaster(k.effectsProject(set.effects, set.decks[0].layers[0].palette)); k.any = true; await k.ready(k.frame()); }, set);
    const ids = Object.keys(set.effects.rack), run = (hands, n) => page.evaluate(async ([hands, n]) => { const k = kit, f = k.frame(hands); if (hands.grip) await k.held(f); return k.cost(f, n); }, [hands, n]);
    show('deck 1 alone', await run({})); show('deck 2 alone', await run({ fader: 1 })); show('both', await run({ fader: .5 }));
    const all = Object.fromEntries(ids.map(id => [id, 1])); show('the bank, all in', await run({ grip: 1, pads: all }, 120));
    for (const id of ids) show(`${id} alone`, await run({ grip: 1, pads: { [id]: 1 } }));
    for (const id of ids) show(`all but ${id}`, await run({ grip: 1, pads: { ...all, [id]: 0 } }));
  } else {
    const [part, parts] = arg.split('/').map(Number), rows = [];
    const list = (await page.evaluate(what => what === 'effects' ? kit.FINISH_EFFECTS.map(e => e.id) : [...kit.INSTRUMENT_KINDS], what)).filter((_, i) => i % parts === part - 1);
    if (what === 'effects') { const base = await page.evaluate(async () => { const k = kit, d = k.createProject(); k.mix.setDeck(0, { ...d, layers: [k.createLayer('graphic')] }); await k.ready(k.frame()); return k.cost(k.frame(), 40); }); show('no effect', base); }
    for (const id of list) try { const c = await page.evaluate(async ([what, id]) => { const k = kit; let f = k.frame();
      if (what === 'instruments') { k.mix.setDeck(0, { ...k.createProject(), layers: [k.createLayer(id)] }); k.any = true; await k.ready(f); return k.cost(f, 40, 10); }
      let layer = k.effectsLayer(k.keepEffects(k.createLayer('graphic'), 'all') ?? { params: {}, on: 'all' }, k.createLayer('graphic').palette); const defs = k.effectsDefinitions(layer), e = k.FINISH_EFFECTS.find(e => e.id === id); layer = k.addFinishEffect(layer, e, defs); const a = k.finishAmount(e), d = a && defs.find(d => d.key === a.key); for (const [key, v] of Object.entries(e.power ?? {})) layer.params[key] = v; if (d) layer.params[a.key] = d.max;
      k.mix.setMaster(k.effectsProject(k.keepEffects(layer, 'all'), layer.palette)); f = k.frame({ grip: 1, pads: { [id]: 1 } }); await k.held(f); return k.cost(f, 40, 10); }, [what, id]); rows.push([id, c]); } catch (error) { console.log(id, String(error).slice(0, 160)); }
    for (const [id, c] of rows.sort((a, b) => b[1].mean - a[1].mean)) show(id, c);
  }
} finally { await app.close(); }
