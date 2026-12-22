// Focused geometry audit. Uses an isolated profile and always closes Electron.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { _electron as electron } from 'playwright';
const out = await fs.mkdtemp(path.join(process.cwd(), 'work/layout-'));
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [process.cwd(), `--user-data-dir=${out}/profile`, '--mute-audio'], env });
try {
 const page = await app.firstWindow();
 const errors = []; page.on('pageerror', e => errors.push(String(e)));
 await page.getByLabel('Project name', { exact: true }).waitFor();
 for (const [width, height] of [[960, 640], [960, 982], [1180, 982], [1512, 982]]) {
  await page.setViewportSize({ width, height });
  for (const tab of ['Create', 'Map', 'Camera', 'Perform']) {
   await page.locator('.tb-tabs').getByRole('button', { name: tab, exact: true }).click();
   if (tab === 'Perform' && await page.locator('.pf-rows > .pf-row').count() === 0) await page.getByRole('button', { name: 'Add scene', exact: true }).click();
   await page.waitForTimeout(150);
   const geometry = await page.evaluate(() => {
    const rect = el => { const r = el.getBoundingClientRect(); return { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom }; };
    const tabs = [...document.querySelectorAll('.tb-tabs button')].map(rect);
    const lead = rect(document.querySelector('.tb-lead'));
    const pen = document.querySelector('.map-tool[aria-label="Pen"]');
    const frame = document.querySelector('.cam-frame');
    const overlaps = [];
    for (const strip of document.querySelectorAll('.pf-strip')) {
     const dials = [...strip.querySelectorAll('.pf-knob-dial')].map(rect);
     for (let i=1;i<dials.length;i++) if (dials[i-1].right > dials[i].x + .5) overlaps.push('dials');
     const buttons = strip.querySelector('.pf-buttons, .pf-master-keys'), fader = strip.querySelector('.pf-fader-box');
     if (buttons && fader && rect(buttons).right > rect(fader).x + .5) overlaps.push('fader');
    }
    return { tabs, lead, pen: pen ? rect(pen) : null, frame: frame ? rect(frame) : null, overlaps };
   });
   assert(geometry.tabs.every(r => r.x >= 0 && r.right <= geometry.lead.right + .5), `${width} ${tab}: clipped tabs ${JSON.stringify(geometry)}`);
   if (tab === 'Map') { assert(geometry.pen, 'Pen exists'); assert(geometry.pen.right <= width, 'Pen fits'); }
   if (tab === 'Camera') {
    assert(geometry.frame.width >= 220, 'Camera stage keeps useful width');
    const sliders = await page.locator('.cam-look .live-control input[type=range]').evaluateAll(all => all.map(el => el.getBoundingClientRect().width));
    assert(sliders.length > 0 && sliders.every(w => w >= 80), `${width}: Camera sliders are long enough to use (${sliders.map(Math.round)})`);
   }
   if (tab === 'Perform') {
    assert.deepEqual(geometry.overlaps, [], 'controller controls do not overlap');
    const scene = await page.locator('.pf-scene').first().boundingBox();
    assert(scene.height >= 32, 'Scene number has vertical room');
    if (width >= 1180) assert(scene.x + scene.width <= width + 1, 'Scenes show without scrolling');
    const main = page.locator('.pf-main');
    await main.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    const master = await page.locator('.pf-master-strip').boundingBox();
    assert(master.x >= 0 && master.x + master.width <= width + 1, 'Master reachable by scrolling');
   }
   await page.screenshot({ path: `${out}/${tab.toLowerCase()}-${width}-${height}.png` });
   console.log(`PASS ${width} × ${height} ${tab}`);
  }
 }
 assert.deepEqual(errors, []);
 console.log(`Screenshots: ${out}`);
} finally { await app.close(); }
