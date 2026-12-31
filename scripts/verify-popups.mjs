/** Everything that opens over a screen closes on a press beside it and on Esc, and that press or key does nothing it should not. node scripts/verify-popups.mjs */
import assert from 'node:assert/strict';
import { unfold } from './library-ui.mjs';
import { openDevice, openRack } from './rack-kit.mjs';

const r = await openRack('popups'), { page, model } = r; let failed = false;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; await r.shot(`fail-${name.replace(/\W+/g, '-').slice(0, 30)}`).catch(() => {}); console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); } };
const go = async tab => { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(600); };
/** `inside`: a place in it where a press changes nothing. `off`: a place beside it. */
const closes = (name, { open, box, inside, off, after }) => check(name, async () => {
  const shut = async how => { await page.waitForTimeout(320); assert.ok(!await box.isVisible(), `still open after ${how}`); await after?.(how); };
  await open(); await box.waitFor(); await page.waitForTimeout(250);
  const b = await box.boundingBox(), at = inside ?? [b.width / 2, 6]; await page.mouse.click(b.x + at[0], b.y + at[1]); await page.waitForTimeout(150); assert.ok(await box.isVisible(), 'a press inside closed it');
  await page.mouse.click(...off); await shut('a press beside it');
  await open(); await box.waitFor(); await page.waitForTimeout(250); await page.keyboard.press('Escape'); await shut('Esc');
});
/** A right-click on the words of a setting: its slider lies over them. */
const rightClick = async words => { const b = await words.first().boundingBox(); await page.mouse.click(b.x + 6, b.y + b.height / 2, { button: 'right' }); };
const layers = () => page.evaluate(() => window.__studioTest.studioDraft.get().layers.map(l => ({ kind: l.kind, opacity: l.opacity })));
try {
  await r.size(1512, 900); await r.look('cathedral', ['mirror', 'neon']); await page.evaluate(l => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [...p.layers, l] })), model.createLayer('agate')); await page.waitForTimeout(200); await page.locator('.layer-row').last().locator('.layer-select').click();
  const picture = [430, 480], toggle = page.locator('.layer-panel-toggle');
  const open = () => page.waitForTimeout(80).then(() => page.locator('.layer-list-open, [aria-label="Collapse layer list"]').count()).then(n => n > 0);
  await check('layer list: a press on the picture and Esc close it', async () => { await toggle.click(); assert.ok(await open()); await page.mouse.click(...picture); assert.ok(!await open(), 'open after a press'); await toggle.click(); assert.ok(await open()); await page.keyboard.press('Escape'); assert.ok(!await open(), 'open after Esc'); await toggle.click(); await toggle.click(); assert.ok(!await open(), 'its own button no longer closes it'); });
  await check('layer list: its own controls and its right-click menu keep it open', async () => {
    await toggle.click(); const row = page.locator('.layer-row').first(), s = await row.getByRole('slider').boundingBox();
    await page.mouse.move(s.x + s.width - 6, s.y + s.height / 2); await page.mouse.down(); await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2, { steps: 5 }); await page.mouse.up(); assert.ok(await open(), 'its slider');
    await row.click({ button: 'right', position: { x: 60, y: 14 } }); await page.getByRole('menuitem', { name: /^Duplicate/ }).first().click(); assert.ok(await open(), 'its menu'); await row.click({ button: 'right', position: { x: 60, y: 14 } }); await page.keyboard.press('Escape'); assert.ok(await open(), 'Esc closed more than the menu'); await page.keyboard.press('Escape'); assert.ok(!await open()); });
  await check('layer list: the press that closes it still turns the slider under it', async () => {
    await toggle.click(); const before = JSON.stringify(await r.layer()), s = await page.locator('#device-rack [data-device="src"] input[type=range]').nth(1).boundingBox(), y = s.y + s.height / 2;
    await page.mouse.move(s.x + s.width / 2, y); await page.mouse.down(); await page.mouse.move(s.x + s.width / 2 + 40, y, { steps: 6 }); await page.mouse.up(); assert.ok(!await open()); assert.ok(JSON.stringify(await r.layer()) !== before, 'the slider did not move'); });
  await check('layer list: Play and the timeline beside it take the press where it lands', async () => {
    const play = page.locator('.transport button').first(), line = page.locator('.transport input[type=range]').first(), now = () => play.getAttribute('aria-label'), press = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up(); };
    await toggle.click(); await page.waitForTimeout(150); if (await now() === 'Pause') { await page.keyboard.press('Space'); await page.waitForTimeout(100); } let b = await play.boundingBox(); const before = await now(); await press(b.x + 14, b.y + 14); assert.ok(!await open()); assert.notEqual(await now(), before, 'Play missed');
    await page.keyboard.press('Space'); await toggle.click(); await page.waitForTimeout(150); b = await line.boundingBox(); await press(b.x + b.width * .3, b.y + b.height / 2); const at = await line.evaluate(e => (e.value - e.min) / (e.max - e.min)); assert.ok(!await open()); assert.ok(Math.abs(at - .3) < .04, `pressed at 30%, went to ${Math.round(at * 100)}%`); });
  await check('layer list: Esc in a slider drag only drops the drag', async () => {
    await toggle.click(); const now = JSON.stringify(await layers()), s = await page.locator('.layer-row').last().getByRole('slider').boundingBox(), y = s.y + s.height / 2; await page.mouse.move(s.x + s.width - 6, y); await page.mouse.down(); await page.mouse.move(s.x + 30, y, { steps: 5 }); await page.keyboard.press('Escape'); await page.mouse.up(); assert.ok(await open()); assert.equal(JSON.stringify(await layers()), now); await page.keyboard.press('Escape'); });
  await closes('colours', { open: () => page.getByRole('button', { name: 'App colours' }).click(), box: page.locator('#colour-menu'), inside: [84, 2], off: picture });
  await closes('sound and MIDI', { open: () => page.locator('.tb-sound-btn').click(), box: page.locator('.tb-pop'), inside: [6, 4], off: picture });
  await closes('looks tried', { open: () => page.locator('.vb-count').click(), box: page.locator('.vb-menu'), inside: [2, 2], off: picture });
  await closes('palettes', { open: () => page.locator('#device-rack .rl-palette').first().click(), box: page.locator('.rl-palettes').first(), inside: [4, 3], off: picture });
  await closes('search', { open: () => page.locator('.tb-search').click(), box: page.locator('.command-panel').first(), inside: [6, 6], off: [40, 860] });
  await closes('export', { open: () => page.getByRole('button', { name: 'Export', exact: true }).click(), box: page.locator('dialog.modal-backdrop[open] > *').first(), inside: [6, 6], off: [30, 450] });
  const src = page.locator('#device-rack [data-device="src"]');
  const menu = page.locator('.map-menu');
  await closes('a setting’s right-click menu', { open: () => src.locator('.rl-row[data-key]').nth(3).click({ button: 'right' }), box: menu, inside: [2, 2], off: picture });
  await check('motion or sound of a setting', async () => {
    const box = page.locator('.rk-editor'), start = async () => { await src.locator('.rl-row[data-key]').nth(3).click({ button: 'right' }); await menu.locator('button').filter({ hasText: /animate|motion/i }).first().click(); await box.waitFor(); await page.waitForTimeout(200); };
    await start(); await box.locator('header strong').click(); assert.ok(await box.isVisible(), 'a press inside'); { const b = await src.locator('.rl-row[data-key]').nth(3).boundingBox(); await page.mouse.click(b.x + 12, b.y + 8); } assert.ok(await box.isVisible(), 'its own row'); await page.mouse.click(900, 480); await page.waitForTimeout(100); assert.ok(!await box.isVisible(), 'a press beside it'); await start(); await page.keyboard.press('Escape'); assert.ok(!await box.isVisible(), 'Esc'); });
  await go('Map'); await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  let stage = await page.locator('.map-stage').boundingBox(); const on = (x, y) => [stage.x + stage.width * x, stage.y + stage.height * y];
  await page.mouse.move(...on(.35, .3)); await page.mouse.down(); await page.mouse.move(...on(.6, .6), { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
  // With a shape there the rack is taller, and the stage lower.
  stage = await page.locator('.map-stage').boundingBox();
  await unfold(page, 'preset:salt-mandala'); await page.locator('aside.lib .lib-item[data-look="preset:salt-mandala"]').click(); await page.waitForTimeout(700); await page.locator('.map-tools').getByRole('button', { name: /Select/ }).first().click();
  const chosen = () => page.locator('#device-rack [data-device="shape"]').count(), kept = async how => { if (how === 'Esc') assert.ok(await chosen(), 'Esc let go of the shape too'); else if (!await chosen()) { await page.mouse.click(...on(.45, .45)); await page.waitForTimeout(250); } };
  await kept(); assert.ok(await chosen(), 'no shape to keep');
  await closes('Map: colours, the shape stays selected', { open: () => page.getByRole('button', { name: 'App colours' }).click(), box: page.locator('#colour-menu'), inside: [84, 2], off: on(.1, .1), after: kept });
  await closes('Map: sound and MIDI', { open: () => page.locator('.tb-sound-btn').click(), box: page.locator('.tb-pop'), inside: [6, 4], off: on(.1, .1), after: kept });
  await closes('Map: the Show box', { open: () => page.getByRole('button', { name: 'Show-wide sound and triggers' }).click(), box: page.locator('.map-show-pop'), inside: [4, 4], off: on(.1, .1), after: kept });
  await closes('Map: every shape', { open: () => page.locator('.map-list-open').click(), box: page.locator('.map-shapes.open > .map-shape-list'), inside: [3, 3], off: on(.1, .1), after: kept });
  await check('Map: a look dragged from the library lands on a shape in the open list', async () => {
    const row = page.locator('.map-shape-list li').first(), was = await row.textContent(); await page.locator('.map-list-open').click(); await page.waitForTimeout(250); await page.locator('aside.lib .lib-entry > .lib-item').nth(3).dragTo(row); await page.waitForTimeout(500);
    assert.ok(await page.locator('.map-shapes.open').isVisible(), 'the list closed'); assert.notEqual(await row.textContent(), was); await page.keyboard.press('Escape'); await page.mouse.click(...on(.45, .45)); await page.waitForTimeout(200); });
  await closes('Map: a shape’s right-click menu', { open: () => page.mouse.click(...on(.45, .45), { button: 'right' }), box: menu, inside: [2, 2], off: on(.1, .1), after: kept });
  await check('Map: a slider’s link menu', async () => { const box = page.locator('.param-link-menu, .react-to-menu:popover-open').first(), device = await openDevice(page, 'picture'), row = device.getByText('Zoom', { exact: true }).first(), start = async () => { await rightClick(row); await menu.getByRole('menuitem', { name: /link to sound|react/i }).or(menu.getByRole('menuitemcheckbox', { name: /link to sound|react/i })).first().click(); await box.waitFor(); };
    await start(); await page.mouse.click(...on(.1, .1)); assert.ok(!await box.isVisible(), 'a press'); await kept(); await openDevice(page, 'picture'); await start(); await page.keyboard.press('Escape'); assert.ok(!await box.isVisible(), 'Esc'); await kept('Esc'); });
  await go('Perform'); await page.getByRole('button', { name: 'Add scene' }).click(); await page.waitForTimeout(250);
  await closes('Perform: Check Set', { open: () => page.getByRole('button', { name: 'Check Set' }).click(), box: page.locator('.pf-check'), inside: [6, 6], off: [900, 100] });
  await closes('Perform: a zone’s place', { open: () => page.getByRole('button', { name: 'Choose the place for zone 1' }).click(), box: menu, inside: [2, 2], off: [900, 100] });
  await closes('Perform: launch timing', { open: () => page.getByRole('button', { name: 'Launch timing' }).click(), box: menu, inside: [2, 2], off: [1100, 100] });
  await check('Perform: End the show? A press beside it keeps playing', async () => { await page.getByRole('button', { name: 'Choose the place for zone 1' }).click(); await page.getByRole('menuitem', { name: 'Shape 1', exact: true }).click(); await page.locator('[data-cell="0-0"]').click(); await page.locator('aside.lib .lib-entry > .lib-item').nth(3).click(); await page.waitForTimeout(500); await page.getByRole('button', { name: 'Start show' }).click(); await page.waitForTimeout(600);
    const box = page.locator('.pf-confirm'), end = page.locator('.pf-key.end').first(); await end.click(); await box.waitFor(); await page.mouse.click(40, 860); await page.waitForTimeout(100); assert.ok(!await box.isVisible(), 'a press'); await end.click(); await box.waitFor(); await page.keyboard.press('Escape'); assert.ok(!await box.isVisible(), 'Esc'); assert.ok(await end.isVisible(), 'the show ended'); });
  await go('Camera'); await page.waitForTimeout(1500);
  await closes('Camera: a setting’s right-click menu', { open: () => rightClick(page.locator('#device-rack [data-device="look"]').getByText('Bristle', { exact: true })), box: menu, inside: [2, 2], off: picture });
  assert.deepEqual(r.errors, []);
} catch (e) { failed = true; console.log(e.message); } finally { await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 3000))]); console.log(failed ? 'POP-UPS CHECK FAILED' : 'Pop-ups check passed'); process.exit(failed ? 1 : 0); }
