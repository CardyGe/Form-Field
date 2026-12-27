// Focused geometry audit. Uses an isolated profile and always closes Electron.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { _electron as electron } from 'playwright';
const out = await fs.mkdtemp(path.join(process.cwd(), 'work/layout-'));
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [process.cwd(), `--user-data-dir=${out}/profile`, '--mute-audio', '--use-fake-device-for-media-stream'], env });
try {
 const page = await app.firstWindow();
 const errors = []; page.on('pageerror', e => errors.push(String(e)));
 await page.getByLabel('Project name', { exact: true }).waitFor();
 // Every control in the top bar, Blackout above all, stays inside the window; and nothing covers it.
 const topBarFits = async what => {
  const lost = await page.evaluate(() => [...document.querySelectorAll('.top-bar :is(button, input)')].flatMap(el => {
   const r = el.getBoundingClientRect(); if (!r.width) return [];
   const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
   return r.x >= 0 && r.right <= innerWidth && (hit === el || el.contains(hit)) ? [] : [`${el.getAttribute('aria-label') ?? el.textContent} ${Math.round(r.x)}-${Math.round(r.right)}`];
  }));
  assert.deepEqual(lost, [], `${what}: top-bar controls off screen or covered`);
 };
 for (const [width, height] of [[960, 640], [960, 982], [1060, 800], [1180, 982], [1512, 982]]) {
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
    const sliders = await page.locator('#device-rack .live-control input[type=range]').evaluateAll(all => all.filter(el => el.checkVisibility()).map(el => el.getBoundingClientRect().width)); // The rest wait behind the device's +N.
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
   await topBarFits(`${width} ${tab}`);
   await page.screenshot({ path: `${out}/${tab.toLowerCase()}-${width}-${height}.png` });
   console.log(`PASS ${width} × ${height} ${tab}`);
  }
 }
 // The widest top bar: a projector open, a show running (the clock says HOLDING) and a controller with a long name.
 await page.setViewportSize({ width: 1512, height: 945 });
 await page.locator('[data-cell="0-0"]').click();
 await page.locator('aside.lib .lib-item[data-look^="preset:"]').first().click();
 const wall = app.waitForEvent('window', { timeout: 15000 });
 await page.locator('.pf-shell').getByRole('button', { name: 'Open output', exact: true }).click();
 await wall;
 await page.getByRole('button', { name: 'Start show' }).click();
 await page.getByRole('button', { name: 'End show' }).waitFor();
 await page.waitForTimeout(500);
 await page.evaluate(() => { document.querySelector('.tb-midi-name').firstChild.nodeValue = 'MIDI Mix · Akai Professional'; });
 for (const width of [960, 1100, 1181, 1280, 1361, 1440, 1501, 1512, 1601, 1728]) {
  await page.setViewportSize({ width, height: 945 });
  for (const tab of ['Create', 'Map', 'Perform']) {
   await page.locator('.tb-tabs').getByRole('button', { name: tab, exact: true }).click();
   await page.waitForTimeout(60);
   await topBarFits(`${width} ${tab} during a show`);
  }
  if ([1181, 1512].includes(width)) await page.screenshot({ path: `${out}/show-${width}.png` });
  const doc = await page.evaluate(() => Math.round(document.querySelector('.tb-doc').getBoundingClientRect().width));
  assert(doc >= 40, `${width}: the show's name is squeezed to ${doc}px`);
  console.log(`PASS ${width} top bar during a show`);
 }
 assert.deepEqual(errors, []);
 console.log(`Screenshots: ${out}`);
} finally { await app.close(); }
