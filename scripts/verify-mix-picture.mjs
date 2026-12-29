// The mixer's picture on the GPU: each end of the fader is exactly that deck as Create draws it, effects held at zero leave no
// trace, a new look never stops the frames, and what a frame costs. Run: node scripts/verify-mix-picture.mjs [stills] [warm] [cost]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'work/verify-mix'), want = process.argv.slice(2);
await fs.mkdir(out, { recursive: true });
await build({ stdin: { contents: `export {StudioRenderer} from './src/rendering/StudioRenderer';export {MixRenderer} from './src/mix/MixRenderer';export {BLENDS} from './src/mix/mix';export {MixSession} from './src/mix/session';export {warmLooks} from './src/mix/warm';
export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {FINISH_EFFECTS,addFinishEffect} from './src/ui/finish-rack';export {effectsLayer,effectsProject,defaultEffects,effectsDefinitions} from './src/live/effects';`, resolveDir: root, loader: 'ts' },
bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), logLevel: 'error' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><body>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'gpu-profile'))});app.commandLine.appendSwitch('allow-file-access-from-files');
app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:1300,height:900,webPreferences:{backgroundThrottling:false}});w.loadFile('index.html');});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env }), page = await app.firstWindow();
page.setDefaultTimeout(600000);
page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log('PAGE', m.text().slice(0, 300)); });
try {
  await page.evaluate(async () => {
    const m = await import('./renderer.js'), k = globalThis.kit = { ...m };
    k.look = (id, name = id) => { const p = m.PRESETS.find(x => x.id === id); if (!p) throw Error('No look ' + id); const layer = { ...m.applyPreset(m.createLayer(p.kind), id), id: 'layer-' + name }; return { ...m.createProject(), id: 'deck-' + name, layers: [layer] }; };
    k.master = (...ids) => { let layer = m.effectsLayer(m.defaultEffects(), m.createLayer('graphic').palette); const defs = m.effectsDefinitions(layer);
      for (const id of ids) { const e = m.FINISH_EFFECTS.find(x => x.id === id); layer = m.addFinishEffect(layer, e, defs); for (const [key, v] of Object.entries(e.power)) layer.params[key] = e.start?.[key] ?? v; } return { ...m.effectsProject(m.defaultEffects(), layer.palette), layers: [layer] }; };
    k.frame = (fader, more = {}) => ({ hands: { fader, levels: [1, 1], eq: m.HANDS?.eq ?? [[.5, .5, .5], [.5, .5, .5]], grip: 0, pads: Object.fromEntries(m.FINISH_EFFECTS.map(e => [e.id, 1])), ...more }, style: more.style ?? 'blend', follow: false, signals: {}, externalTempo: false });
    k.pause = ms => new Promise(r => setTimeout(r, ms));
    /** Draws until every deck has its look. */
    k.settle = async (mix, frame, w, h, clock) => { for (let i = 0; i < 1500; i++) { mix.draw(frame, clock.t, w, h); await k.pause(4); if (!mix.waiting(0) && !mix.waiting(1)) return; } throw Error('A deck never got ready: ' + mix.failure(0) + mix.failure(1)); };
    k.pixels = canvas => { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    k.apart = (a, b) => { let most = 0, sum = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); most = Math.max(most, d); sum += d; } return { most, mean: +(sum / a.length).toFixed(4) }; };
  });
  let failed = 0;
  const say = (ok, name, detail) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', name, JSON.stringify(detail)); };
  const pairs = [['sculpture', 'neon-knot', 'graphic', 'lava-columns'], ['relief', 'porcelain-shutters', 'eventhorizon', 'hole-gargantua'], ['orbital', 'orbital-porcelain', 'cathedral', 'nave-vesper'], ['lightning', 'bolt-storm', 'oil', 'petrol-slick'], ['swarm', 'swarm-murmur', 'smokecloud', 'cloud-ember']];
  if (!want.length || want.includes('same')) for (const [, one, , two] of pairs) {
    const rows = await page.evaluate(async ([one, two]) => {
      const k = globalThis.kit, W = 640, H = 360, canvas = document.createElement('canvas'), mix = new k.MixRenderer(canvas), a = k.look(one), b = k.look(two), rows = {};
      // The same frames through a renderer of its own, as Create has.
      const alone = async (project, frames) => { const c = document.createElement('canvas'), r = new k.StudioRenderer(c); await r.prepare(project); const seconds = project.duration, clock = { motion: 1 / 6.283185307179586 * seconds, transition: 1 / 6.283185307179586 * seconds, loop: seconds };
        for (let i = 0; i < frames; i++) r.render(project, 1, W, H, { signals: {}, now: 1000 }, true, clock); const p = k.pixels(c); r.dispose(); r.renderer.dispose(); return p; };
      mix.setDeck(0, a); mix.setDeck(1, b); mix.phases = [1, 1];
      const clock = { t: 1000 }; await k.settle(mix, k.frame(0), W, H, clock);
      for (const [name, frame, project] of [['one', k.frame(0), a], ['two', k.frame(1), b]]) { for (let i = 0; i < 3; i++) mix.draw(frame, 1000, W, H); mix.toCanvas(W, H); const mine = k.pixels(canvas); rows[name] = k.apart(mine, await alone(project, 4)); }
      // Master effects at zero, with their opening settings in place.
      mix.draw(k.frame(.4), 1000, W, H); mix.toCanvas(W, H); const plain = k.pixels(canvas);
      mix.setMaster(k.master('liquid', 'mirror', 'glow', 'feedback')); for (let i = 0; i < 60; i++) { mix.draw(k.frame(.4), 1000, W, H); await k.pause(5); }
      mix.toCanvas(W, H); rows.zero = k.apart(k.pixels(canvas), plain);
      for (let i = 0; i < 400; i++) { mix.draw(k.frame(.4, { grip: 1 }), 1000, W, H); await k.pause(4); if (i > 40) { mix.toCanvas(W, H); if (k.apart(k.pixels(canvas), plain).mean > 1) break; } }
      rows.held = k.apart(k.pixels(canvas), plain);
      mix.draw(k.frame(.4), 1000, W, H); mix.toCanvas(W, H); rows.letGo = k.apart(k.pixels(canvas), plain);
      mix.dispose(); return rows;
    }, [one, two]);
    say(rows.one.most <= 2, `${one}: deck 1 alone is as Create draws it`, rows.one); say(rows.two.most <= 2, `${two}: deck 2 alone is as Create draws it`, rows.two);
    say(rows.zero.most <= 1, 'effects at zero leave no trace', rows.zero); say(rows.held.mean > 1, 'effects at full take hold', rows.held); say(rows.letGo.most <= 1, 'let go, they are gone on the next frame', rows.letGo);
  }
  if (!want.length || want.includes('bank')) {
    // A pad builds up: just off nothing its effect hardly shows, and all the way in it does.
    const bank = await page.evaluate(async () => {
      const k = globalThis.kit, W = 640, H = 360, canvas = document.createElement('canvas'), mix = new k.MixRenderer(canvas), session = new k.MixSession(), ids = session.bank(), rows = {}, clock = { t: 1000 };
      mix.setDeck(0, k.look('medusa-bloom', 'a')); mix.setDeck(1, k.look('eye-amber', 'b')); mix.phases = [1, 2]; await k.settle(mix, k.frame(.5), W, H, clock); mix.setMaster(session.master);
      // Still, except for the two that need a moving picture.
      for (const id of ids) { const moves = id === 'mosh' || id === 'feedback', at = async n => { for (let i = 0; i < 40; i++) { mix.draw(k.frame(.5, { grip: 1, pads: { [id]: n } }), moves ? clock.t += 16 : clock.t, W, H); await k.pause(2); } mix.toCanvas(W, H); return k.pixels(canvas); };
        const plain = moves ? null : await at(0); let full, off, tries = 0; // its shaders may still be being built
        do { full = await at(1); if (moves) { mix.draw(k.frame(.5), clock.t, W, H); mix.toCanvas(W, H); } off = k.apart(full, plain ?? k.pixels(canvas)).mean; } while (off < 5 && ++tries < 20); rows[id] = { full: off, tries }; if (!moves) rows[id].start = k.apart(await at(.02), plain).mean; }
      mix.dispose(); return rows;
    });
    for (const [id, row] of Object.entries(bank)) say(row.full > 5 && (row.start ?? 0) < 5, `${id} builds in from nothing`, row);
  }
  if (want.includes('stills')) for (const [one, two, ...fx] of [['medusa-bloom', 'eye-amber', 'liquid'], ['swarm-murmur', 'rose-field', 'mirror'], ['neon-knot', 'light-fan', 'feedback', 'glow'], ['lava-columns', 'hole-gargantua', 'lumaWarp']]) {
    const pictures = await page.evaluate(async ([one, two, fx]) => {
      const k = globalThis.kit, W = 640, H = 360, canvas = document.createElement('canvas'), mix = new k.MixRenderer(canvas), done = [], clock = { t: 1000 };
      mix.setDeck(0, k.look(one, 'a')); mix.setDeck(1, k.look(two, 'b')); mix.phases = [1, 2]; mix.setMaster(k.master(...fx)); await k.settle(mix, k.frame(.5), W, H, clock);
      const steps = [.15, .35, .5, .65, .85], sheet = document.createElement('canvas'), rows = [...Object.keys(k.BLENDS).filter(s => s !== 'cut').map(style => [style, 0]), ['blend', .5], ['blend', 1]];
      sheet.width = 320 * steps.length; sheet.height = 180 * rows.length; const g = sheet.getContext('2d'); g.font = '14px sans-serif';
      for (const [y, [style, grip]] of rows.entries()) for (const [x, fader] of steps.entries()) {
        for (let i = 0; i < (grip ? 40 : 6); i++) { mix.draw(k.frame(fader, { style, grip }), clock.t += 16, W, H); await k.pause(grip ? 6 : 0); }
        mix.draw(k.frame(fader, { style, grip }), clock.t, W, H); mix.toCanvas(W, H); g.drawImage(canvas, x * 320, y * 180, 320, 180); g.fillStyle = '#fff'; g.fillText(`${style} ${fader} fx ${grip}`, x * 320 + 6, y * 180 + 16);
      }
      mix.dispose(); return sheet.toDataURL('image/jpeg', .85);
    }, [one, two, fx]);
    await fs.writeFile(path.join(out, `${one}-${two}.jpg`), Buffer.from(pictures.split(',')[1], 'base64'));
  }
  if (!want.length || want.includes('swap')) {
    const swap = await page.evaluate(async () => {
      const k = globalThis.kit, W = 1280, H = 720, canvas = document.createElement('canvas'), mix = new k.MixRenderer(canvas), clock = { t: 1000 }; document.body.append(canvas);
      mix.setDeck(0, k.look('medusa-bloom', 'a')); await k.settle(mix, k.frame(0), W, H, clock);
      let worst = 0, black = 0, last = performance.now(), frames = 0; const slow = [];
      const frame = () => new Promise(r => requestAnimationFrame(() => { const now = performance.now(); worst = Math.max(worst, now - last); if (now - last > 50) slow.push(Math.round(now - last)); last = now; mix.draw(k.frame(0), now, W, H); mix.toCanvas(W, H); frames++; r(); }));
      for (let i = 0; i < 30; i++) await frame(); worst = 0; slow.length = 0;
      for (const id of ['hole-gargantua', 'neon-knot', 'fractal-neon-vault', 'cloud-ember']) { mix.setDeck(1, k.look(id, id)); const from = performance.now(); do await frame(); while (mix.waiting(1) && performance.now() - from < 20000); for (let i = 0; i < 20; i++) await frame(); }
      mix.dispose(); canvas.remove(); return { worst: Math.round(worst), slow, frames };
    });
    say(swap.worst < 120, 'loading the other deck never stops the picture', swap);
  }
  if (!want.length || want.includes('warm')) {
    // What the hidden copy does after an update. It also shows that no look hangs behind the one before it, and that the bank's effects stay built.
    const missed = await page.evaluate(() => globalThis.kit.warmLooks()); say(!missed.length, 'every look and effect can be drawn ahead', missed);
  }
  if (want.includes('cost')) for (const [one, two] of [['medusa-bloom', 'hole-gargantua'], ['neon-knot', 'nave-vesper'], ['fractal-neon-vault', 'swarm-murmur'], ['bolt-storm', 'ferro-heart']]) {
    const cost = await page.evaluate(async ([one, two]) => {
      const k = globalThis.kit, W = 1920, H = 1080, canvas = document.createElement('canvas'), mix = new k.MixRenderer(canvas), clock = { t: 1000 }, rows = {};
      mix.setDeck(0, k.look(one, 'a')); mix.setDeck(1, k.look(two, 'b')); mix.setMaster(k.master('liquid', 'feedback')); await k.settle(mix, k.frame(.5), W, H, clock);
      for (let i = 0; i < 300; i++) { mix.draw(k.frame(.5, { grip: 1 }), clock.t += 16, W, H); await k.pause(6); }
      const gl = canvas.getContext('webgl2'), pixel = new Uint8Array(4);
      for (const [name, frame] of [['one deck', k.frame(0)], ['both', k.frame(.5, { style: 'melt' })], ['both and effects', k.frame(.5, { style: 'melt', grip: 1 })]]) {
        const go = n => { for (let i = 0; i < n; i++) { mix.draw(frame, clock.t += 16, W, H); mix.toCanvas(W, H); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); };
        go(20); const from = performance.now(); go(60); rows[name] = +((performance.now() - from) / 60).toFixed(1);
      }
      mix.dispose(); return rows;
    }, [one, two]);
    console.log('ms a frame at 1080p', one, two, JSON.stringify(cost));
  }
  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; }
} finally { await app.close(); }
