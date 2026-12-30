/** A setting that goes in steps (a count, a choice, bars) melts into its next step while it plays, on every screen, and changes at once when paused. node scripts/verify-steps.mjs */
import assert from 'node:assert/strict';
import { mixInEdit, openRack } from './rack-kit.mjs';

const r = await openRack('steps'), { page } = r; let failed = false;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; await r.shot('fail').catch(() => {}); console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); } };
/** Watches a canvas for a second while `act` changes settings of the look at `ms`: how much of the whole change came in the largest single frame, and how long it took. */
const film = (win, selector, act = null) => win.evaluate(async ({ selector, act }) => {
  const c = new OffscreenCanvas(96, 54), g = c.getContext('2d', { willReadFrequently: true }), frames = [], start = performance.now(); let done = false;
  const grab = () => { g.drawImage(document.querySelector(selector), 0, 0, 96, 54); return g.getImageData(0, 0, 96, 54).data; }, apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
  for (let now = start; now - start < 1300;) { now = await new Promise(requestAnimationFrame); if (act && !done && now - start > 200) { done = true; const t = window.__studioTest, layer = l => ({ ...l, params: { ...l.params, ...act.params } });
    if (act.menu) { const menu = document.querySelector(act.menu); menu.selectedIndex = act.to; menu.dispatchEvent(new Event('change', { bubbles: true })); }
    else if (act.on === 'mix') t.mix.editDeck(0, layer); else t.studioDraft.edit(p => ({ ...p, layers: p.layers.map(layer) })); } frames.push({ at: now - start, px: grab() }); }
  const whole = apart(frames[0].px, frames.at(-1).px), steps = frames.slice(1).map((f, i) => apart(f.px, frames[i].px)), moving = frames.slice(1).filter((_, i) => steps[i] > whole * .002);
  return { whole, largest: Math.max(...steps) / whole, took: moving.length ? moving.at(-1).at - moving[0].at : 0, rate: frames.length / 1.3 };
}, { selector, act });
const melts = f => { console.log(`      largest frame ${(f.largest * 100).toFixed(0)}% of the change, over ${f.took.toFixed(0)} ms, ${f.rate.toFixed(0)} fps`); assert.ok(f.whole > 3, `the picture did not change (${f.whole})`); assert.ok(f.largest < .3, `${f.largest} of it in one frame`); assert.ok(f.took > 200 && f.took < 800, `it took ${f.took} ms`); };
const still = { motion: 0, danceCrew: 0, danceBars: 4 }, canvas = 'canvas[aria-label="Composition preview"]';
try {
  await r.size(1512, 900); await r.look('dancers'); await page.evaluate(still => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, ...still } })) })), still); await page.waitForTimeout(1200);
  await check('Create: a choice melts in', async () => melts(await film(page, canvas, { params: { danceCrew: 3 } })));
  await check('Create: an effect too, while it is in', async () => { await r.look('dancers', ['mirror'], 1); await page.evaluate(still => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, ...still, mirrorMode: 0 } })) })), still); await page.waitForTimeout(1500); melts(await film(page, canvas, { params: { mirrorMode: 2 } })); });
  await check('Create: paused, it changes at once', async () => {
    await page.getByRole('button', { name: 'Pause', exact: true }).click(); await page.waitForTimeout(400); const f = await film(page, canvas, { params: { danceCrew: 1 } });
    assert.ok(f.whole > 3); assert.ok(f.largest > .9, `${f.largest}`); await page.getByRole('button', { name: 'Play', exact: true }).first().click();
  });
  await check('Mix: a deck, as the room sees it', async () => {
    await mixInEdit(r); await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await page.evaluate(() => { const t = window.__studioTest; t.mix.load(t.studioDraft.get(), 0); t.mix.setHands({ fader: 0 }); }); await page.waitForTimeout(2500);
    melts(await film(page, '.mx-program canvas', { on: 'mix', params: { danceCrew: 4 } }));
  });
  await check('Map: a shape on the stage', async () => {
    await page.locator('.tb-tabs').getByRole('button', { name: 'Map' }).click(); await page.waitForTimeout(1500); await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
    const b = await page.getByLabel('Stage', { exact: true }).boundingBox(); await page.mouse.move(b.x + b.width * .1, b.y + b.height * .1); await page.mouse.down(); await page.mouse.move(b.x + b.width * .9, b.y + b.height * .9, { steps: 5 }); await page.mouse.up();
    await page.locator('.lib-search input').first().fill('dancers'); await page.waitForTimeout(400); await page.locator('.lib-item').first().click(); await page.waitForTimeout(2000);
    await page.locator('[data-device="src"] .rk-more').click(); const motion = page.locator('[data-device="src"]').getByLabel('Motion amount value', { exact: true }); await motion.fill('0'); await motion.press('Enter'); await page.waitForTimeout(1500);
    melts(await film(page, 'canvas[aria-label="Stage"]', { menu: '[data-device="src"] select[aria-label="Dancers"]', to: 4 }));
  });
  assert.deepEqual(r.errors, []);
} finally { await r.app.close(); }
process.exit(failed ? 1 : 0);
