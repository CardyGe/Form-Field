// Pictures of the rack in the states that are hardest to fit, for looking at. Run after a build: node scripts/shots-rack.mjs
import { openRack } from './rack-kit.mjs';
const r = await openRack('shots'), { page, model } = r, open = async id => { const d = page.locator(`[data-device="${id}"]`); await d.locator('.rk-name').click(); if (!(await d.getAttribute('class')).includes('open')) await d.locator('.rk-name').click(); };
const four = () => page.evaluate(ls => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: ls })), ['agate', 'iris', 'moire', 'eventhorizon'].map(k => model.createLayer(k)));
try {
  await r.size(1280, 720); await four(); await page.waitForTimeout(400); await r.shot('four-1280');
  console.log(await page.evaluate(() => ({ scrub: document.querySelector('.timeline-scrub').clientWidth, layers: document.querySelector('.layer-list').clientWidth, over: document.querySelector('.transport').scrollWidth - document.querySelector('.transport').clientWidth })));
  await page.getByRole('button', { name: 'Expand layer list' }).click(); await page.waitForTimeout(200); await r.shot('four-open'); await page.getByRole('button', { name: 'Collapse layer list' }).click();
  await r.size(1512, 900);
  await r.look('iris', ['mirror', 'neon', 'glow', 'polar', 'warp', 'colour', 'tone', 'split', 'rays', 'arc', 'bokeh', 'pop', 'cloud', 'raster', 'blocks', 'liquid', 'sort', 'shatter']); await page.waitForTimeout(400); await r.shot('eighteen');
  await r.look('iris', ['lumaWarp']); await page.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, lumaWarpSource: 1 } })) }))); await page.waitForTimeout(200); await r.shot('warning');
  await page.locator('[data-device="src"] .rk-more').click(); await page.waitForTimeout(300); await r.shot('iris-wide');
  await r.look('iris', ['mirror']); await open('layer'); await page.waitForTimeout(150); await r.shot('layer-open'); await page.locator('[data-device="layer"] .rk-more').click(); await page.waitForTimeout(300); await r.shot('layer-wide');
  await r.look('meridian', ['glow']); await page.waitForTimeout(300); await r.shot('meridian'); await page.locator('[data-device="src"] .rk-more').click(); await page.waitForTimeout(500); await r.shot('meridian-wide'); await page.locator('.m-deep > summary').click(); await page.waitForTimeout(300); await r.shot('meridian-deep'); console.log('deep', await page.locator('.m-deep').getAttribute('open'), await page.locator('.m-group-toggle:visible').count());
  await r.look('livingink', []); await page.evaluate(() => { const points = [{ x: .2, y: .2 }, { x: .8, y: .2 }, { x: .5, y: .8 }]; window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, surface: { source: 'polygon', role: 'obstacle', points, influence: 1 } })) })); }); await page.waitForTimeout(150);
  await page.locator('[data-device="src"] .rk-more').click(); await page.waitForTimeout(300); const all = page.getByRole('button', { name: 'All', exact: true }); if (await all.count()) await all.first().click(); await page.waitForTimeout(300); await r.shot('surface-wide');
  console.log(r.errors);
} finally { await Promise.race([r.app.close(), page.waitForTimeout(5000).catch(() => {})]); process.exit(); }
