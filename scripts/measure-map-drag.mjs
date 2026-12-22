// How a drag in Map feels, in numbers: React commits while a shape is dragged, and how long the stage's picture and the
// wall take to follow a jump of the pointer. Compare two builds on one machine; the figures alone mean little.
// Run: npm run build && node scripts/measure-map-drag.mjs. Uses a throwaway user-data folder under work/map-drag/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const userData = path.join(root, 'work/map-drag/user-data');
await fs.rm(userData, { recursive: true, force: true }); await fs.mkdir(userData, { recursive: true });
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${userData}`], env });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
try {
  const page = await app.firstWindow();
  // React reports every commit to this hook, in a production build too.
  await page.addInitScript(() => { window.__commits = 0; window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onCommitFiberRoot: () => { window.__commits++; }, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {} }; });
  await page.reload();
  await page.setViewportSize({ width: 1500, height: 900 }).catch(() => {});
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  const stage = page.getByLabel('Stage', { exact: true });
  await stage.waitFor();
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Open output'); return b && !b.disabled; });
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await page.getByRole('button', { name: 'Open output' }).click();
  const output = await opened;
  await output.waitForURL(/#map-output/);
  await page.getByRole('button', { name: 'Close output' }).waitFor();
  const r = await stage.evaluate(c => { const b = c.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height }; });
  const at = (x, y) => [r.left + x * r.width, r.top + y * r.height];
  await page.keyboard.press('r');
  await page.mouse.move(...at(.1, .3)); await page.mouse.down(); await page.mouse.move(...at(.25, .6), { steps: 4 }); await page.mouse.up();
  await page.keyboard.press('v');
  await page.getByRole('tab', { name: 'Effect', exact: true }).click();
  await page.getByRole('button', { name: 'Its colour', exact: true }).click();
  await page.locator('label:has(input[aria-label="Snap"]) input').uncheck();
  await sleep(1000);
  // A smooth drag of the shape's body: 120 moves.
  await page.mouse.move(...at(.17, .4)); await page.mouse.down(); await page.mouse.move(...at(.2, .42), { steps: 4 });
  const before = await page.evaluate(() => window.__commits);
  for (let i = 0; i < 120; i++) { await page.mouse.move(...at(.2 + i * .003, .42)); await sleep(8); }
  const commits = await page.evaluate(() => window.__commits) - before;
  // Jumps: the pointer lands far away; when does the picture there show the shape?
  const probe = (target, x) => target.evaluate((_e, x) => new Promise(done => {
    const c = document.querySelector('canvas[aria-label="Stage"]') ?? document.querySelector('canvas'), copy = new OffscreenCanvas(1, 1), g = copy.getContext('2d', { willReadFrequently: true });
    const started = performance.timeOrigin + performance.now();
    (function look() {
      g.drawImage(c, Math.floor(x * c.width), Math.floor(.5 * c.height), 1, 1, 0, 0, 1, 1);
      const now = performance.timeOrigin + performance.now();
      if (g.getImageData(0, 0, 1, 1).data[0] > 180) done(now); else if (now - started > 3000) done(NaN); else requestAnimationFrame(look);
    })();
  }), x);
  // The time of the last press-and-move the page heard, on the same clock.
  await page.evaluate(() => { window.addEventListener('pointermove', e => { window.__moved = performance.timeOrigin + e.timeStamp; }, true); });
  const onStage = [], onWall = [];
  for (let i = 0; i < 16; i++) {
    const x = i % 2 ? .25 : .75;
    await page.mouse.move(...at(x - .003, .42)); if (i === 0) await sleep(600);
    const looks = [probe(stage, x + .02), probe(output.locator('canvas'), x + .02)];
    const moved = await page.evaluate(() => window.__moved);
    const [s, w] = await Promise.all(looks);
    if (i) { onStage.push(s - moved); onWall.push(w - moved); }
    // The hand keeps moving between jumps, as in a real drag, so a capped picture rate shows.
    for (let n = 0; n < 24 + i; n++) { await page.mouse.move(...at(x + (n % 2) * .002, .42)); await sleep(12); }
  }
  await page.mouse.up();
  console.log(JSON.stringify({ moves: 120, reactCommits: commits, stagePictureMs: { median: Math.round(median(onStage)), worst: Math.round(Math.max(...onStage)) }, wallMs: { median: Math.round(median(onWall)), worst: Math.round(Math.max(...onWall)) } }));
} finally { await app.close(); }
