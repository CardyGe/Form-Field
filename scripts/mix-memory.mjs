// Whether a long night in Mix gets heavier: looks loaded, pads held, Play and Edit by turns, and what is kept after each round.
// Run after a build: node scripts/mix-memory.mjs <mix-set.json> [rounds]
import fs from 'node:fs/promises';
import { openRack } from './rack-kit.mjs';
const set = JSON.parse(await fs.readFile(process.argv[2], 'utf8')), rounds = Number(process.argv[3] ?? 8);
const r = await openRack('mix-memory', { motion: true }), { page } = r, wait = ms => page.waitForTimeout(ms);
await r.app.context().addInitScript(() => {
  const n = window.__kept = {}, gl = WebGL2RenderingContext.prototype;
  for (const what of ['Texture', 'Framebuffer', 'Program', 'Buffer']) { const make = gl[`create${what}`], drop = gl[`delete${what}`]; n[what] = 0; gl[`create${what}`] = function (...a) { n[what]++; return make.apply(this, a); }; gl[`delete${what}`] = function (x) { if (x) n[what]--; return drop.call(this, x); }; }
  const make = gl.fenceSync, drop = gl.deleteSync; n.Sync = 0; gl.fenceSync = function (...a) { n.Sync++; return make.apply(this, a); }; gl.deleteSync = function (x) { if (x) n.Sync--; return drop.call(this, x); };
});
await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await r.size(1512, 900);
await page.waitForFunction(() => window.__studioTest.mix.get().loaded);
await page.evaluate(set => window.__studioTest.mix.put({ decks: set.decks, effects: set.effects, view: 'play' }), set);
await page.keyboard.press('Meta+5'); await wait(2500);
const cdp = await page.context().newCDPSession(page);
for (let i = 0; i < rounds; i++) {
  for (let k = 0; k < 4; k++) {
    // The same looks each round, over and over between the decks: a second round needs nothing the first did not.
    await page.evaluate(({ decks, k }) => window.__studioTest.mix.put({ decks: k % 2 ? [decks[1], decks[0]] : decks, fader: k / 3 }), { decks: set.decks, k });
    await wait(500); await page.evaluate(k => window.__studioTest.mix.put({ view: k % 2 ? 'edit' : 'play' }), k); await wait(700);
  }
  await cdp.send('HeapProfiler.collectGarbage'); const { usedSize } = await cdp.send('Runtime.getHeapUsage'), dom = await cdp.send('Memory.getDOMCounters'), kept = await page.evaluate(() => window.__kept);
  console.log(`round ${i + 1}  ${(usedSize / 1e6).toFixed(1)} MB  ${dom.nodes} nodes  ${dom.jsEventListeners} listeners  ${Object.entries(kept).map(([k, v]) => `${v} ${k}`).join('  ')}`);
}
if (r.errors.length) console.log(r.errors.slice(0, 3)); await r.app.close();
