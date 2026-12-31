// How evenly Create and Camera play a heavy look: a line for each, of the frames with a new picture. Run after a build, on a quiet Mac: node scripts/bench-screens.mjs [create|live [part/parts]]
import fs from 'node:fs/promises';
import { openRack, watchFrames } from './rack-kit.mjs';
const which = process.argv[2] ?? 'create', r = await openRack(`bench-${which}`, { motion: true }), { page } = r, wait = ms => page.waitForTimeout(ms);
await watchFrames(r.app.context()); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await r.size(1512, 900);
async function part(title, run, page = r.page) { await page.evaluate(t => { Object.assign(__bench, { frames: [], long: [], last: undefined, mark: t, draws: true }); }, title); await run();
  const f = await page.evaluate(() => __bench.frames), gaps = f.map(x => x[1]).filter(g => g > 0), sum = gaps.reduce((a, b) => a + b, 0);
  console.log(`${title.padEnd(34)} ${String(Math.round(gaps.length * 1000 / Math.max(1, sum))).padStart(3)} fps  stops ${gaps.filter(g => g > 40).length}  worst ${Math.round(Math.max(0, ...gaps))} ms  code ${(f.reduce((n, x) => n + x[2], 0) / Math.max(1, f.length)).toFixed(1)}\n      ${gaps.slice(60, 130).map(g => Math.round(g)).join(' ')}`); }
if (which === 'create') {
  if (process.env.DENSE) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1512, height: 900, deviceScaleFactor: 2, mobile: false }); }
  console.log('drawn at', await page.evaluate(() => { const c = document.querySelector('.preview-host canvas'); return `${c.width} × ${c.height}, density ${devicePixelRatio}`; }));
  for (const [kind, fx] of [['graphic', []], ['louvre', ['led', 'smear', 'strata']], ['cathedral', ['sort', 'neon', 'feedback', 'chrome', 'mirror', 'glow', 'brush']], ['arabesque', ['fur', 'vapour', 'arc', 'tiles', 'bokeh', 'mosh']]]) { await r.look(kind, fx, 1); await wait(6000); await part(`${kind} with ${fx.length} effects`, () => wait(3000)); }
  console.log('drawn at', await page.evaluate(() => { const c = document.querySelector('.preview-host canvas'); return `${c.width} × ${c.height}`; }));
  await r.look('louvre', ['led', 'smear', 'strata'], 1); await wait(1500);
  const track = page.locator('.rl-track').first(), b = await track.boundingBox(); await part('a bar pulled', async () => { await page.mouse.move(b.x + b.width / 2, b.y + 2); await page.mouse.down(); for (let i = 0; i < 180; i++) { await page.mouse.move(b.x + b.width * (.5 + .45 * Math.sin(i / 12)), b.y + 2); await wait(8); } await page.mouse.up(); });
} else {
  // Every look at 1080 on the output, over the rehearsal pattern: no camera, person or depth model is measured here.
  await page.keyboard.press('Meta+2'); await wait(1500);
  const opened = r.app.waitForEvent('window'); await page.getByRole('button', { name: 'Open output', exact: true }).click();
  const output = await opened; await output.waitForLoadState(); await wait(1500);
  const looks = [...(await fs.readFile('src/live/settings.ts', 'utf8')).match(/LOOK_LABELS = \{([\s\S]*?)\}/)[1].matchAll(/(\w+):/g)].map(m => m[1]), [at, of] = (process.argv[3] ?? '1/1').split('/').map(Number);
  for (const look of looks.filter((_, i) => i % of === at - 1)) {
    await page.evaluate(look => window.studio.live.send({ type: 'settings', settings: { look, source: { kind: 'test' } } }), look); await wait(1800);
    await part(look, () => wait(1400), output);
  }
}
if (r.errors.length) console.log(r.errors.slice(0, 3)); await r.app.close();
