/** Create's layers: deleting them, their opacity and blending in the list, and no words to select anywhere. node scripts/verify-layers.mjs */
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

const r = await openRack('layers'), { page, model } = r; let failed = false;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; await r.shot('fail').catch(() => {}); console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); } };
const project = () => page.evaluate(() => window.__studioTest.studioDraft.get()), kinds = async () => (await project()).layers.map(l => l.kind).join();
const undo = async () => { await page.keyboard.press('Meta+z'); await page.waitForTimeout(80); };
const row = name => page.locator('.layer-row').filter({ has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
const three = async () => { await r.look('cathedral', ['mirror']); await page.evaluate(ls => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [...p.layers, ...ls] })), [model.createLayer('agate'), model.createLayer('iris')]); await page.waitForTimeout(150); };
const [first, second, third] = ['cathedral', 'agate', 'iris'].map(k => model.createLayer(k).name);
/** How many words a press on them, twice, picks out. */
const picks = async () => { let n = 0; const boxes = await page.evaluate(() => [...document.querySelectorAll('span, strong, p, h1, h2, h3, h4, small, label, output, legend')].filter(e => e.childElementCount === 0 && e.textContent.trim() && !e.closest('button, [inert], select') && e.checkVisibility({ opacityProperty: true })).map(e => e.getBoundingClientRect()).filter(b => b.width > 8 && b.top > 0 && b.bottom < innerHeight && b.right < innerWidth).slice(0, 60).map(b => [b.left + b.width / 2, b.top + b.height / 2]));
  assert.ok(boxes.length > 3, `only ${boxes.length} words`); await page.evaluate(() => getSelection().removeAllRanges()); await page.mouse.move(...boxes[0]); await page.mouse.down(); for (const b of boxes) { await page.mouse.move(...b); n = Math.max(n, await page.evaluate(() => String(getSelection()).length)); } await page.mouse.up(); return n; };
try {
  await r.size(1512, 900); await three();
  await check('the × on a chip deletes that layer, not the one shown, and undo brings it back', async () => {
    await row(first).locator('.layer-select').click(); await row(third).getByRole('button', { name: `Delete ${third}` }).click();
    assert.equal(await kinds(), 'cathedral,agate'); assert.ok(await row(first).evaluate(e => e.classList.contains('selected'))); await undo(); assert.equal(await kinds(), 'cathedral,agate,iris');
  });
  await check('the right-click menu and the Delete key do too', async () => {
    await row(second).click({ button: 'right' }); await page.getByRole('menuitem', { name: /^Delete/ }).click(); assert.equal(await kinds(), 'cathedral,iris'); await undo();
    await row(second).locator('.layer-select').click(); await page.keyboard.press('Backspace'); assert.equal(await kinds(), 'cathedral,iris'); assert.ok(await row(first).evaluate(e => e.classList.contains('selected') && e.contains(document.activeElement))); await undo();
  });
  await check('what the app says stands clear of the controls', async () => {
    await page.locator('.layer-row.selected .layer-delete').click(); const said = await page.locator('.toast').boundingBox(), rack = await page.locator('#device-rack').boundingBox(); await undo(); assert.ok(said.y + said.height < rack.y - 34, JSON.stringify([said, rack]));
  });
  await check('opacity is a slider: a drag changes it in one step, a press does not', async () => {
    await page.locator('.layer-panel-toggle').click(); const s = row(second).getByRole('slider'), b = await s.boundingBox(), y = b.y + b.height / 2, now = async () => (await project()).layers[1].opacity;
    await page.mouse.move(b.x + 10, y); await page.mouse.down(); await page.waitForTimeout(40); assert.equal(await now(), 1); await page.mouse.move(b.x - 50, y, { steps: 6 }); await page.mouse.move(b.x - 110, y, { steps: 6 }); await page.mouse.up();
    assert.equal(await now(), .5); assert.equal(await row(second).locator('output').textContent(), '50%'); await undo(); assert.equal(await now(), 1, 'more than one step to undo');
  });
  await check('blending is a menu', async () => { await row(second).getByRole('combobox').selectOption('screen'); assert.equal((await project()).layers[1].blend, 'screen'); assert.equal(await row(second).locator('.layer-blend span').textContent(), 'Screen'); });
  await check('nothing in the open list is cut or under 28 px', async () => { for (const [w, h] of [[1512, 900], [1280, 720]]) { await r.size(w, h); const bad = await page.evaluate(() => [...document.querySelectorAll('.layer-row strong, .layer-blend span, .layer-row output')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).concat([...document.querySelectorAll('.layer-row button')].filter(e => e.offsetWidth < 28 || e.offsetHeight < 28).map(e => e.title))); assert.deepEqual(bad, [], `${w}`); } await r.size(1512, 900); });
  await check('with four layers in the open list, what the app says covers none of it', async () => {
    await page.evaluate(l => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [...p.layers, l] })), model.createLayer('surface'));
    for (const [w, h] of [[1512, 900], [1280, 720]]) { await r.size(w, h); await page.waitForTimeout(150); const copy = page.locator('.layer-row').first(); await copy.click({ button: 'right', position: { x: 60, y: 14 } }); await page.getByRole('menuitem', { name: /^Delete/ }).click(); await page.locator('.toast').waitFor(); await undo();
      const covered = await page.evaluate(() => { const box = document.querySelector('.toast')?.getBoundingClientRect(), hidden = [...document.querySelectorAll('.layer-row button, .layer-row input, .layer-row select')].filter(e => { const b = e.getBoundingClientRect(), on = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return on !== e && !e.contains(on); }).map(e => e.title || e.ariaLabel); return { said: !!box, rows: document.querySelectorAll('.layer-row').length, hidden }; });
      assert.deepEqual(covered, { said: true, rows: 4, hidden: [] }, `${w}`); }
    await undo(); await r.size(1512, 900); assert.equal((await project()).layers.length, 3);
  });
  await check('four chips fit beside the timeline at 1280, in line and readable', async () => {
    await page.locator('.layer-panel-toggle').click(); await page.evaluate(l => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [...p.layers, l] })), model.createLayer('surface')); await r.size(1280, 720); await page.waitForTimeout(200); await r.shot('chips');
    const c = await page.evaluate(() => { const list = document.querySelector('.layer-list'), bar = document.querySelector('.left-panel').getBoundingClientRect(); return { over: list.scrollWidth - list.clientWidth, off: [...list.children].map(e => { const b = e.getBoundingClientRect(); return Math.abs(b.top + b.height / 2 - bar.top - bar.height / 2); }), names: [...list.querySelectorAll('strong')].map(e => e.clientWidth) }; });
    assert.ok(c.over <= 1 && Math.max(...c.off) <= 1.5 && Math.min(...c.names) >= 32, JSON.stringify(c));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.transport button, .transport input')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth - 2; }).map(e => e.title || e.ariaLabel)), [], 'the timeline runs off the window');
    await undo(); await r.size(1512, 900); await page.locator('.layer-panel-toggle').click();
  });
  await check('all of them can go, and an instrument from the library starts again', async () => {
    for (const name of [third, second, first]) await row(name).getByRole('button', { name: `Delete ${name}` }).click();
    assert.equal(await kinds(), ''); await page.waitForTimeout(400); await r.shot('empty'); assert.ok(await page.getByText('No layers. Pick an instrument in the library.').isVisible()); assert.ok(await page.getByRole('button', { name: 'Export', exact: true }).isDisabled());
    await page.locator('aside.lib').getByRole('button', { name: 'Try Surface', exact: true }).click(); await page.waitForTimeout(300); assert.equal((await project()).layers.length, 1);
    await undo(); assert.equal(await kinds(), ''); await undo(); assert.equal(await kinds(), 'cathedral');
  });
  await check('with no layers every screen, key and list still works, and it opens again empty', async () => {
    await row(first).getByRole('button', { name: `Delete ${first}` }).click(); assert.equal(await kinds(), '');
    const go = async tab => { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(500); };
    for (const tab of ['Camera', 'Map', 'Perform', 'Create']) await go(tab);
    for (const key of ['f', 'f', 'i', 'i', 'l', 'l', 'v', 'Space', 'Space', 'Delete', 'Backspace', 'Meta+d', 'Meta+e']) { await page.keyboard.press(key); await page.waitForTimeout(80); }
    await page.locator('aside.lib').getByRole('button', { name: 'Effects', exact: true }).click(); await page.waitForTimeout(300); assert.ok(await page.getByText('Add a layer first.').isVisible()); assert.equal(await kinds(), '');
    await page.waitForTimeout(1500); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await page.waitForTimeout(500); assert.equal(await kinds(), '', 'it did not open empty'); assert.ok(await page.getByText('No layers. Pick an instrument in the library.').isVisible());
    await page.locator('aside.lib').getByRole('button', { name: 'Presets', exact: true }).click(); await page.waitForTimeout(400); await page.locator('aside.lib').getByRole('button', { name: 'Kinetic Relief presets', exact: true }).click(); await page.locator('aside.lib').getByText('Neon Shutters', { exact: true }).click(); await page.waitForTimeout(400); assert.equal((await project()).layers.length, 1);
  });
  await check('no words can be selected on any screen, only what is typed', async () => {
    for (const tab of ['Create', 'Camera', 'Map', 'Perform']) { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(700); assert.equal(await picks(), 0, tab); await page.keyboard.press('Meta+a'); assert.equal(await page.evaluate(() => String(getSelection()).length), 0, `${tab}, ⌘A`); }
    await page.locator('.tb-tabs').getByRole('button', { name: 'Create' }).click(); const box = page.locator('aside.lib input[type="search"]'); await box.fill('glass'); await box.press('Meta+a'); assert.equal(await box.evaluate(e => e.selectionEnd - e.selectionStart), 5);
  });
  assert.deepEqual(r.errors, []);
} catch (e) { failed = true; console.log(e.message); } finally { await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 3000))]); console.log(failed ? 'LAYERS CHECK FAILED' : 'Layers check passed'); process.exit(failed ? 1 : 0); }
