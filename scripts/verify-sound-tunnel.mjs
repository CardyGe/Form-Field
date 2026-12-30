// The real app: Sound Tunnel plays its built-in rhythm, follows the test beat in Create and on the Map wall, and goes back when the sound stops.
// The proof reads what each window uploads for the discs. The test beat is a kick and a hi-hat, so the middle notes fall silent; the built-in rhythm fills them.
// Run: npm run test:tunnel   (builds first). Writes pictures to work/sound-tunnel/.
import { openDevice } from './rack-kit.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';
import { createChip, unfold } from './library-ui.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'work/sound-tunnel'), profile = path.join(out, `profile-${Date.now()}`);
await fs.mkdir(profile, { recursive: true });
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${profile}`], env }), errors = [];
const BANDS = 16, DISCS = 48;
const watch = page => page.evaluate(size => {
  const heard = window.__heard = { rows: [], count: 0 };
  for (const name of ['texImage2D', 'texSubImage2D']) {
    const original = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      const data = args.find(a => a instanceof Float32Array && a.length === size);
      if (data) { heard.count++; heard.rows.push(Array.from(data)); if (heard.rows.length > 120) heard.rows.shift(); }
      return original.apply(this, args);
    };
  }
}, BANDS * DISCS);
/** The loudest low and middle note on any disc over the last moments. */
const heard = async page => {
  await page.evaluate(() => { window.__heard.rows.length = 0; });
  await page.waitForFunction(() => window.__heard.rows.length >= 60, null, { timeout: 20000 });
  return page.evaluate(bands => {
    let low = 0, middle = 0;
    for (const rows of window.__heard.rows) for (let i = 0; i < rows.length; i++) { const b = i % bands; if (b < 3) low = Math.max(low, rows[i]); else if (b > 5 && b < 10) middle = Math.max(middle, rows[i]); }
    return { low: +low.toFixed(2), middle: +middle.toFixed(2) };
  }, BANDS);
};
const builtIn = h => assert.ok(h.low > .5 && h.middle > .6, `built-in rhythm: ${JSON.stringify(h)}`);
const live = h => assert.ok(h.low > .5 && h.middle < .45, `test beat: ${JSON.stringify(h)}`);
const shot = async (page, name) => fs.writeFile(path.join(out, name), Buffer.from(await page.screenshot()));
try {
  const ui = await app.firstWindow(); ui.setDefaultTimeout(30000); ui.on('pageerror', e => errors.push(String(e)));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 940));
  await ui.getByText('Export engine ready', { exact: true }).waitFor();
  await watch(ui);
  await createChip(ui, 'Instruments');
  await ui.getByRole('button', { name: 'Add Sound Tunnel', exact: true }).click();
  const before = await heard(ui); builtIn(before); console.log('ok    Create: built-in rhythm', before);
  await ui.getByRole('button', { name: 'Sound and MIDI', exact: true }).click(); await ui.keyboard.press('Escape');
  await ui.waitForFunction(() => !!window.__studioTest?.react);
  await ui.evaluate(() => window.__studioTest.react.testBeat(true));
  await ui.waitForTimeout(5000);
  const during = await heard(ui); live(during); console.log('ok    Create: follows the test beat', during);
  await shot(ui, 'create.png');
  await ui.evaluate(() => window.__studioTest.react.testBeat(false));
  await ui.waitForTimeout(7000);
  const after = await heard(ui); builtIn(after); console.log('ok    Create: goes back when the sound stops', after);

  await ui.locator('header.top-bar').getByRole('button', { name: 'Map', exact: true }).click();
  const stage = ui.getByLabel('Stage', { exact: true }); await stage.waitFor();
  await ui.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Open output'); return b && !b.disabled; });
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await ui.getByRole('button', { name: 'Open output' }).click();
  const wall = await opened; wall.on('pageerror', e => errors.push(String(e)));
  await wall.waitForURL(/#map-output/); await wall.waitForSelector('canvas'); await watch(wall);
  await ui.getByRole('button', { name: 'Rectangle', exact: true }).click();
  const r = await stage.evaluate(c => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }), at = (x, y) => [r[0] + x * r[2], r[1] + y * r[3]];
  await ui.mouse.move(...at(.08, .08)); await ui.mouse.down(); await ui.mouse.move(...at(.5, .5), { steps: 6 }); await ui.mouse.move(...at(.92, .92), { steps: 6 }); await ui.mouse.up();
  await ui.getByRole('button', { name: 'Select', exact: true }).click();
  await openDevice(ui, 'plays');
  await ui.getByRole('button', { name: 'Looks', exact: true }).click();
  const lib = ui.locator('aside.lib');
  await lib.getByRole('button', { name: 'All', exact: true }).click();
  await unfold(lib, 'preset:tunnel-aurora'); await lib.locator('.lib-item[data-look="preset:tunnel-aurora"]').click();
  const wallBefore = await heard(wall); builtIn(wallBefore); console.log('ok    Map wall: built-in rhythm', wallBefore);
  await ui.evaluate(() => window.__studioTest.react.testBeat(true));
  await ui.waitForTimeout(5000);
  const wallDuring = await heard(wall); live(wallDuring); console.log('ok    Map wall: follows the test beat', wallDuring);
  await shot(wall, 'wall.png'); await shot(ui, 'map.png');
  await ui.evaluate(() => window.__studioTest.react.testBeat(false));
  assert.deepEqual(errors, []);
  console.log('PASS');
} catch (error) {
  for (const [i, w] of app.windows().entries()) await shot(w, `failed-${i}.png`).catch(() => {});
  throw error;
} finally { await app.close(); await fs.rm(profile, { recursive: true, force: true }); }
