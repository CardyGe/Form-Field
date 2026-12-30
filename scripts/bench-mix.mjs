// How smoothly Mix plays, with a set as it really is: every late frame in both windows, what it was doing then, and how long the
// page's own code took. Run after a build, on a quiet Mac: node scripts/bench-mix.mjs <mix-set.json> [open|closed] [part ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import { openRack } from './rack-kit.mjs';

const [file, where = 'open', ...only] = process.argv.slice(2), set = JSON.parse(await fs.readFile(file, 'utf8')), name = process.env.BENCH_NAME ?? `bench-mix-${where}`;
const r = await openRack(name, { motion: true }), { page } = r, wait = ms => page.waitForTimeout(ms), mix = (fn, arg) => page.evaluate(fn, arg);
await r.app.context().addInitScript(`(${(() => {
  window.__inflight = INFLIGHT; const b = window.__bench = { frames: [], long: [], mark: '' }, raf = window.requestAnimationFrame.bind(window), gl = WebGL2RenderingContext.prototype; let at = 0, cpu = 0, drew = 0, drawing = false;
  // Only frames with a new picture count: one the screen shows twice is a longer gap.
  for (const name of ['drawElements', 'drawArrays']) { const draw = gl[name]; gl[name] = function (...args) { if (drawing) drew++; return draw.apply(this, args); }; }
  window.requestAnimationFrame = run => raf(now => { if (now !== at) { if (drew || !b.draws) { b.frames.push([b.last ?? at, at - (b.last ?? at), cpu, b.mark]); b.last = at; cpu = 0; } at = now; drew = 0; } const from = performance.now(); drawing = true; try { run(now); } finally { drawing = false; cpu += performance.now() - from; } });
  const keep = () => window.requestAnimationFrame(keep); keep();
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) b.long.push([e.startTime, e.duration, b.mark, (e.scripts ?? []).map(s => `${s.invoker}:${s.sourceFunctionName}@${s.sourceCharPosition} ${Math.round(s.duration)}`).join(' + '), Math.round((e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0))]); }).observe({ type: 'long-animation-frame' }); } catch {}
}).toString().replace('INFLIGHT', process.env.INFLIGHT ?? '2')})()`);
await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor();
await r.size(1512, 900); await page.waitForFunction(() => window.__studioTest.mix.get().loaded);
await mix(set => window.__studioTest.mix.put({ decks: set.decks, effects: set.effects, style: set.style, quality: set.quality, view: set.view ?? 'play' }), set);
await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await wait(3000);
let win = null;
if (where === 'open') { await mix(() => window.__studioTest.mix.openOutput()); for (let i = 0; !win && i < 100; i++) { await wait(100); win = r.app.windows().find(w => w.url().includes('mix-output')); } await wait(process.env.BENCH_WARM ? Number(process.env.BENCH_WARM) : 9000); }
const all = win ? [['output', win], ['controls', page]] : [['controls', page]], hands = h => mix(h => window.__studioTest.mix.setHands(h), h), ids = Object.keys(set.effects.rack ?? {}), pads = n => Object.fromEntries(ids.map(id => [id, n]));
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0), at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)] ?? 0;
/** The longest unbroken stretches of the page's own work, by what was running in them. */
function stopsIn(profile, title) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const name = n => n.callFrame.functionName || `(${n.callFrame.lineNumber}:${n.callFrame.columnNumber})`, runs = []; let run = null, t = profile.startTime;
  profile.samples.forEach((id, i) => { t += profile.timeDeltas[i]; const idle = ['(idle)', '(program)', '(root)'].includes(name(nodes.get(id))); if (idle && name(nodes.get(id)) === '(idle)') { run = null; return; } if (!run) runs.push(run = { from: t, to: t, self: {}, total: {} }); const d = profile.timeDeltas[i] / 1000; run.to = t; run.self[name(nodes.get(id))] = (run.self[name(nodes.get(id))] ?? 0) + d; const seen = new Set(); for (let at = id; at; at = up.get(at)) { const n = name(nodes.get(at)); if (!seen.has(n)) { seen.add(n); run.total[n] = (run.total[n] ?? 0) + d; } } });
  const most = (o, n) => Object.entries(o).filter(([k]) => k !== '(root)').sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
  for (const r of runs.sort((a, b) => b.to - b.from - a.to + a.from).slice(0, 5)) console.log(`  ${title}: ${((r.to - r.from) / 1000).toFixed(0)} ms at ${((r.from - profile.startTime) / 1e6).toFixed(1)} s\n      self  ${most(r.self, 6)}\n      total ${most(r.total, 14)}`);
}
const rows = [];
async function part(title, run) {
  if (only.length && !only.some(w => title.includes(w))) return;
  for (const [, w] of all) await w.evaluate(t => { __bench.frames = []; __bench.long = []; __bench.last = undefined; __bench.mark = t; __bench.draws = !!window.__studioTest?.mixShares || !window.__studioTest?.mix?.get().open; }, title);
  const cdp = process.env.BENCH_PROFILE ? await page.context().newCDPSession(page) : null;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await run();
  if (cdp) stopsIn((await cdp.send('Profiler.stop')).profile, title);
  for (const [who, w] of all) {
    const { frames, long, shares } = await w.evaluate(() => ({ frames: __bench.frames, long: __bench.long, shares: window.__studioTest?.mixShares?.() })), gaps = frames.map(f => f[1]).filter(g => g > 0), base = who === 'output' && !gaps.length ? 0 : Math.max(8.3, at(gaps, .1));
    const row = { part: title, who, fps: Math.round(gaps.length * 1000 / Math.max(1, sum(gaps, x => x))), late: gaps.filter(g => g > base * 1.5).length, stops: gaps.filter(g => g > 40).length, worst: Math.round(Math.max(0, ...gaps)), code: +(sum(frames, f => f[2]) / Math.max(1, frames.length)).toFixed(1), codeWorst: Math.round(Math.max(0, ...frames.map(f => f[2]))), shares: shares?.map(s => `${Math.round(s.scale * 100)}/${s.every}`).join(' ') ?? '' };
    rows.push(row); console.log(`${title.padEnd(22)} ${who.padEnd(9)} ${String(row.fps).padStart(3)} fps  late ${String(row.late).padStart(3)} of ${String(gaps.length).padEnd(4)} stops ${String(row.stops).padStart(2)}  worst ${String(row.worst).padStart(4)} ms  code ${row.code} (${row.codeWorst}) ms  ${row.shares}`);
    if (process.env.BENCH_GAPS) console.log(`      ${gaps.slice(60, 160).map(g => Math.round(g)).join(' ')}`);
    if (process.env.BENCH_LONG) for (const l of long.sort((a, b) => b[1] - a[1]).slice(0, 4)) console.log(`      ${Math.round(l[1])} ms, layout ${l[4]}: ${l[3].slice(0, 300)}`);
  }
}
const MS = Number(process.env.BENCH_MS ?? 4000);
await hands({ fader: 0, grip: 0, pads: {} }); await wait(1000);
await part('rest', () => wait(MS));
await part('fader', async () => { for (let i = 0; i <= MS / 25; i++) { await hands({ fader: Math.max(0, Math.min(1, .5 - .7 * Math.cos(i / 20))) }); await wait(20); } });
await hands({ fader: 0 });
await part('bank in', async () => { await hands({ grip: 1 }); for (const id of ids) { await mix(id => window.__studioTest.mix.pad(id), id); await wait(700); } });
await part('bank held', () => wait(MS));
await part('bank and fader', async () => { for (let i = 0; i <= MS / 25; i++) { await hands({ fader: Math.max(0, Math.min(1, .5 - .7 * Math.cos(i / 20))) }); await wait(20); } });
await part('bank out', async () => { for (const id of ids) { await mix(id => window.__studioTest.mix.pad(id), id); await wait(500); } });
await hands({ fader: .5, grip: 0, pads: {} });
await part('both decks', () => wait(MS));
await part('a bar pulled', async () => { const bar = page.locator('.rl-track, .pl-line').first(), b = await bar.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let i = 0; i < MS / 16; i++) { await page.mouse.move(b.x + b.width * (.5 + .45 * Math.sin(i / 12)), b.y + b.height / 2); await wait(8); } await page.mouse.up(); });
await part('looks loaded', async () => { await hands({ fader: 0 }); for (const id of ['neon-knot', 'lava-columns', 'hole-gargantua', 'porcelain-shutters', 'nave-vesper']) { const p = r.model.PRESETS.find(p => p.id === id), layer = { ...r.model.applyPreset(r.model.createLayer(p.kind), id), id: `bench-${id}` }; await mix(layer => { const m = window.__studioTest.mix, d = m.get().set.decks[1]; m.load({ ...d, id: layer.id, name: layer.id, layers: [layer] }, 1); }, layer); await wait(300); await hands({ fader: 1 }); await wait(900); await hands({ fader: 0 }); await wait(300); } });
await part('play and edit', async () => { for (const v of ['edit', 'play', 'edit', 'play']) { await mix(v => window.__studioTest.mix.setView(v), v); await wait(1000); } });
if (r.errors.length) console.log(r.errors);
await fs.writeFile(path.join(r.out, 'rows.json'), JSON.stringify(rows)); await r.app.close();
