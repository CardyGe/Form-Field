// How evenly Create and Camera play a heavy look: a line for each, of the frames with a new picture. Run after a build, on a quiet Mac: node scripts/bench-screens.mjs [create|live]
import { openRack, watchFrames } from './rack-kit.mjs';
const which = process.argv[2] ?? 'create', r = await openRack(`bench-${which}`, { motion: true }), { page } = r, wait = ms => page.waitForTimeout(ms);
await watchFrames(r.app.context()); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await r.size(1512, 900);
async function part(title, run) { await page.evaluate(t => { Object.assign(__bench, { frames: [], long: [], last: undefined, mark: t, draws: true }); }, title); await run();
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
  await page.keyboard.press('Meta+2'); await wait(3000); const looks = await page.evaluate(() => Object.keys(window.__studioTest ?? {})); console.log(looks.join(' '));
  await part('Camera as it opens', () => wait(3000));
}
if (r.errors.length) console.log(r.errors.slice(0, 3)); await r.app.close();
