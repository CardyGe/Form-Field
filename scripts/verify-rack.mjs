// Create's rack in the real app: what a hand on the screen, the keyboard and a MIDImix do to it.
// Run: npm run test:rack (builds first). The MIDImix is a stand-in port that sends the real one's messages.
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

// Two halves, `node scripts/verify-rack.mjs midi` and `… hands`, so they can run side by side.
const half = process.argv[2] ?? 'all', r = await openRack(`verify-${half}`, { midi: true }), { page } = r, results = [];
let failed = false, part = 'midi';
page.setDefaultTimeout(2500);
const check = async (name, run) => { if (half !== 'all' && half !== part) return; try { await run(); results.push(`ok    ${name}`); } catch (e) { failed = true; await r.shot(`fail-${results.length}`); results.push(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 5).join(' | ')}`); } };
const device = id => page.locator(`[data-device="${id}"]`), order = () => page.locator('[data-device]').evaluateAll(all => all.map(e => e.dataset.device));
const dial = n => page.locator('.rk-box .rk-dial').nth(n - 1), at = async n => Number(await dial(n).getAttribute('aria-valuenow'));
const send = (...bytes) => page.evaluate(b => window.__port.onmidimessage?.({ data: Uint8Array.from(b), timeStamp: performance.now() }), bytes);
const CC = n => [16, 20, 24, 28, 46, 50, 54, 58, 17, 21, 25, 29, 47, 51, 55, 59, 18, 22, 26, 30, 48, 52, 56, 60][n - 1];
const knob = async (n, value) => { await send(0xb0, CC(n), value); await page.waitForTimeout(40); };
const settle = () => page.waitForTimeout(500), undo = () => page.keyboard.press('Meta+z');
const drag = async (locator, dx, dy, { drop = true, steps = 5 } = {}) => { const b = await locator.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps }); if (drop) await page.mouse.up(); };
try {
  await r.size(1512, 900);
  await r.look('eventhorizon', ['mirror', 'neon', 'glow']); await page.locator('.vb-title').click(); // Vary folded: three effects and the instrument side by side.
  await check('the rack shows the instrument, its effects in the order they work and the layer, with nothing cut off at the side', async () => {
    assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']);
    assert.ok(await page.locator('.rl-effects').evaluate(e => e.scrollWidth <= e.clientWidth + 1));
  });
  await check('pressing anywhere on a device hands it the dials', async () => {
    await device('neon').locator('.rl-amount').click();
    assert.equal(await page.locator('.rk-box header strong').innerText(), 'Neon trails'); assert.equal(await dial(1).getAttribute('aria-label'), 'Amount');
  });
  await check('a press on a dial changes nothing; a drag moves it, as one step of Undo', async () => {
    const before = JSON.stringify(await r.layer());
    await dial(1).click(); assert.equal(JSON.stringify(await r.layer()), before);
    await drag(dial(1), 0, -30); assert.ok(await at(1) > 60, `it stands at ${await at(1)}`);
    await undo(); assert.equal(JSON.stringify(await r.layer()), before);
  });
  await check('the first MIDImix turn does not jump the picture; the next ones move the dial, one step of Undo a turn', async () => {
    const before = (await r.layer()).params.neonAmount;
    await knob(1, 20); assert.equal((await r.layer()).params.neonAmount, before);
    for (const v of [22, 26, 30, 36]) await knob(1, v);
    const after = (await r.layer()).params.neonAmount; assert.ok(after > before, `${before} to ${after}`);
    await settle(); await undo(); assert.equal((await r.layer()).params.neonAmount, before);
  });
  await check('a knob reaches both ends of its setting, wherever it began', async () => {
    for (const v of [64, 90, 110, 127]) await knob(1, v); assert.equal((await r.layer()).params.neonAmount, 1);
    for (const v of [90, 50, 20, 0]) await knob(1, v); assert.equal((await r.layer()).params.neonAmount, 0); await settle(); await undo();
  });
  await check('the bottom row moves effect amounts whichever device is chosen', async () => {
    const before = (await r.layer()).params.glowMix;
    for (const v of [40, 50, 60]) await knob(19, v);
    assert.ok((await r.layer()).params.glowMix > before); await settle(); await undo();
  });
  await check('Bank steps through the devices, round the ends', async () => {
    const seen = [];
    for (let i = 0; i < 5; i++) { await send(0x90, 26, 127); await page.waitForTimeout(40); seen.push(await page.locator('.rl.picked').getAttribute('data-device')); }
    assert.deepEqual(seen, ['glow', 'layer', 'src', 'mirror', 'neon']);
    await send(0x90, 25, 127); await page.waitForTimeout(40); assert.equal(await page.locator('.rl.picked').getAttribute('data-device'), 'mirror');
  });
  await check('knobs rest while the export window is open', async () => {
    await page.getByRole('button', { name: 'Export', exact: true }).click(); await page.waitForTimeout(150);
    const before = JSON.stringify(await r.layer()); for (const v of [10, 40, 80]) await knob(1, v);
    assert.equal(JSON.stringify(await r.layer()), before); await page.getByRole('button', { name: 'Close export' }).click(); await page.waitForTimeout(150);
  });
  await check('knobs in Camera do not reach Create', async () => {
    const before = JSON.stringify(await r.layer()); await page.keyboard.press('Meta+2'); await page.waitForTimeout(500);
    for (const v of [10, 40, 80]) await knob(1, v);
    assert.equal(JSON.stringify(await r.layer()), before); await page.keyboard.press('Meta+1'); await page.waitForTimeout(400);
  });
  await check('the MIDI map names the three rows', async () => {
    await page.keyboard.press('Shift+Meta+m'); await page.locator('.mm-overlay').waitFor();
    assert.deepEqual(await page.locator('.mm-row').allInnerTexts(), ['Mirror', 'More', 'Effect amounts']); await r.shot('midi-map'); await page.keyboard.press('Escape');
  });
  await check('a knob a link listens to is the link’s alone; it is empty on the map', async () => {
    await r.look('eventhorizon', ['mirror', 'neon', 'glow']); await device('src').locator('.rk-name').focus();
    const key = (await r.layer()).params, link = { id: 'taken', input: `midi.cc.1.${CC(2)}`, target: 'opacity', mode: 'modulate', amount: .2, low: 0, high: 1, attackMs: 0, releaseMs: 0, on: true };
    await page.evaluate(link => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, links: [link] })) })), link); await page.waitForTimeout(100);
    for (const v of [20, 40, 80, 100]) await knob(2, v); assert.deepEqual((await r.layer()).params, key);
    await r.look('eventhorizon', ['mirror', 'neon', 'glow']);
  });
  await check('a turn while a drag is held does not cut the drag’s step of Undo in two', async () => {
    await device('neon').locator('.rl-amount').click(); const before = JSON.stringify(await r.layer());
    await drag(dial(1), 0, -20, { drop: false }); for (const v of [40, 50]) await knob(19, v); await page.waitForTimeout(600);
    const b = await dial(1).boundingBox(); await page.mouse.move(b.x + 30, b.y - 40, { steps: 3 }); await page.mouse.up(); await settle(); await undo(); assert.equal(JSON.stringify(await r.layer()), before);
  });
  await check('another layer hands its instrument to the dials at once', async () => {
    await device('layer').locator('.rk-name').click(); assert.equal(await page.locator('.rk-box header strong').innerText(), 'Layer');
    await r.look('agate', ['mirror']); assert.equal(await page.locator('.rk-box header strong').innerText(), 'Agate');
    const before = (await r.layer()).params; for (const v of [30, 50, 70]) await knob(1, v); assert.notDeepEqual((await r.layer()).params, before); await settle();
  });
  part = 'hands';
  await check('mute keeps the amount and the fader still moves it; unmute brings that level back', async () => {
    const m = device('mirror').getByRole('button', { name: 'Mute Mirror' });
    if ((await device('mirror').getAttribute('class')).includes('strip')) { const up = device('mirror').locator('.rk-upright input'); await drag(up, 0, -20); assert.ok((await r.layer()).params.mirrorAmount > .5, 'folded, its fader stands upright'); await undo(); await device('mirror').locator('.rk-name').click(); }
    await m.click(); let l = await r.layer(); assert.equal(l.params.mirrorAmount, 0); assert.equal(l.rack.mirror.amounts.mirrorAmount, .5);
    await drag(device('mirror').locator('.rl-amount .rk-dial'), 0, -40); l = await r.layer(); assert.equal(l.params.mirrorAmount, 0); const kept = l.rack.mirror.amounts.mirrorAmount; assert.ok(kept > .55);
    await m.click(); assert.equal((await r.layer()).params.mirrorAmount, kept);
  });
  await check('solo changes this screen and not the look', async () => {
    const before = JSON.stringify(await r.layer()); await device('neon').getByRole('button', { name: 'Solo Neon trails' }).click();
    await page.locator('.solo-note').waitFor(); assert.equal(JSON.stringify(await r.layer()), before); await page.locator('.solo-note').click(); assert.equal(await page.locator('.solo-note').count(), 0);
  });
  // How far a name is carried to land just before another device.
  const before = async (id, from) => { const a = await device(id).boundingBox(), b = await device(from).locator('.rk-name').boundingBox(); return a.x + 20 - (b.x + b.width / 2); };
  await check('carrying a device by its name changes the order on letting go, once; Esc puts it back', async () => {
    await drag(device('glow').locator('.rk-name'), await before('neon', 'glow'), 0, { drop: false }); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']); await r.shot('carrying');
    await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(60); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']);
    await device('neon').locator('.rl-amount').click(); assert.equal(await page.locator('.rl.picked').getAttribute('data-device'), 'neon', 'the press after Esc counts');
    await drag(device('glow').locator('.rk-name'), await before('neon', 'glow'), 0); await page.waitForTimeout(60); assert.deepEqual(await order(), ['src', 'mirror', 'glow', 'neon', 'layer']);
    assert.ok((await device('glow').getAttribute('class')).includes('open'), 'the drag did not fold it'); await undo(); await page.waitForTimeout(60); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']);
  });
  await check('⌥ and the arrows move the chosen effect, M mutes it, Delete takes it out, and each is one Undo', async () => {
    await device('glow').locator('.rk-name').focus(); await page.keyboard.press('Alt+ArrowLeft'); assert.deepEqual(await order(), ['src', 'mirror', 'glow', 'neon', 'layer']); await undo();
    await device('glow').locator('.rk-name').focus(); await page.keyboard.press('m'); assert.ok((await r.layer()).rack.glow.amounts); await undo();
    await device('glow').locator('.rk-name').focus(); await page.keyboard.press('Delete'); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'layer']); await undo(); await page.waitForTimeout(60); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']);
  });
  await check('a press on the name of the chosen device folds it, and again opens it', async () => {
    await device('mirror').locator('.rl-amount').click({ position: { x: 5, y: 5 } }); await device('mirror').locator('.rk-name').click(); assert.ok((await device('mirror').getAttribute('class')).includes('strip'));
    await device('mirror').locator('.rk-name').click(); assert.ok((await device('mirror').getAttribute('class')).includes('open'));
  });
  await check('swapping keeps the place and the share of the amount', async () => {
    const share = (await r.layer()).params.mirrorAmount;
    await device('mirror').getByRole('button', { name: 'Mirror: more' }).click(); await page.getByRole('menuitem', { name: 'Swap' }).click(); await page.getByText('In place of').waitFor(); await r.shot('swap');
    await page.getByRole('button', { name: 'Swap to Polar', exact: true }).click(); await page.waitForTimeout(80);
    const now = await order(), l = await r.layer(); assert.equal(now[1], 'polar', now.join()); assert.ok(Math.abs(l.params.polarAmount - share) < .02, `${l.params.polarAmount}`); await undo(); await page.waitForTimeout(80); assert.equal((await order())[1], 'mirror');
  });
  await check('a dot on a display moves its settings, as one Undo', async () => {
    const before = (await r.layer()).params.mirrorSegments; await device('mirror').locator('.rk-more').click(); await drag(device('mirror').locator('[data-dot=many] .hit'), 0, -20);
    assert.ok((await r.layer()).params.mirrorSegments > before); await undo(); assert.equal((await r.layer()).params.mirrorSegments, before); await page.keyboard.press('Escape');
  });
  await check('mapping: press a dial, press settings, and one dial moves both; the knob follows; Take off and Reset undo it', async () => {
    await device('neon').locator('.rl-amount').click(); await page.locator('.rk-box').getByRole('button', { name: 'Assign' }).click(); await dial(4).click();
    const cells = device('neon').locator('.cell-pick'), names = await cells.evaluateAll(all => all.map(e => e.getAttribute('aria-label')));
    assert.ok(names.length > 10, names.join()); const places = () => page.locator('#device-rack [data-key]').evaluateAll(all => all.map(e => { const b = e.getBoundingClientRect(); return `${e.dataset.key} ${Math.round(b.x)} ${Math.round(b.y)}`; }).join()), stood = await places();
    const free = device('neon').locator('.cell-pick:not(.on)').first(), key = await free.evaluate(e => e.closest('[data-key]').dataset.key); await free.click(); assert.equal(await places(), stood, 'putting a setting on a dial moves no setting'); await r.shot('mapping');
    const foot = page.locator('.rk-box footer.target'), pick = device('neon').locator(`[data-key="${key}"] .cell-pick`); assert.equal(await pick.innerText(), '4');
    await foot.getByRole('button', { name: 'Reverse' }).click(); assert.equal(await foot.locator('input').first().inputValue(), '100');
    await pick.click(); assert.equal(await pick.innerText(), '4', 'a press on one that is on the dial chooses it'); await foot.getByRole('button', { name: 'Take off' }).click(); assert.equal(await pick.innerText(), '');
    await page.locator('.rk-box').getByRole('button', { name: 'Reset dials' }).click(); await page.locator('.rk-box').getByRole('button', { name: 'Done' }).click();
    assert.equal(await page.locator('.cell-pick').count(), 0);
  });
  await check('snapshots: Store then A, move, A again brings it back', async () => {
    const before = await at(2); await page.locator('.rk-box').getByRole('button', { name: 'Store' }).click(); await page.getByRole('button', { name: 'Snapshot A' }).click();
    await drag(dial(2), 0, -40); assert.notEqual(await at(2), before); await page.getByRole('button', { name: 'Snapshot A' }).click(); assert.equal(await at(2), before);
  });
  await check('a setting made to move opens its motion over the rack, and shows where it is', async () => {
    const cell = device('neon').locator('.rl-row:has(input[type=range]):not(.asleep)').first(), key = await cell.getAttribute('data-key'); await cell.click({ button: 'right' }); await page.getByRole('menuitemcheckbox', { name: 'Animate', exact: true }).click();
    await page.locator('.rk-editor').waitFor(); await r.shot('motion'); assert.ok((await r.layer()).modulations[key]); assert.ok(await device('neon').locator(`[data-key="${key}"].moving`).evaluate(e => !!e.style.getPropertyValue('--at')));
    await page.locator('.rk-editor').getByRole('button', { name: 'Close' }).click(); await undo();
  });
  await check('a tile carried from the library lands where it is let go, at 0%, as one Undo; away from the rack, or with Esc, nothing changes', async () => {
    await page.locator('.rk-new').click(); await page.locator('.lib-search input').fill('polar'); const tile = page.getByRole('button', { name: 'Add Polar' }), before = JSON.stringify(await r.layer());
    const to = async (id, side) => { const a = await tile.boundingBox(), b = await device(id).boundingBox(); await page.mouse.move(a.x + 40, a.y + 20); await page.mouse.down(); await page.mouse.move(a.x + 42, a.y + 60, { steps: 3 }); await page.mouse.move(b.x + (side === 'left' ? 10 : b.width - 10), b.y + 60, { steps: 5 }); };
    await to('neon', 'left'); await page.locator('.rk-slot-mark').waitFor(); await r.shot('landing'); await page.keyboard.press('Escape'); await page.mouse.up(); assert.equal(await page.locator('.rk-slot-mark').count(), 0); assert.equal(JSON.stringify(await r.layer()), before);
    await to('neon', 'left'); await page.mouse.move(700, 300, { steps: 3 }); await page.mouse.up(); assert.equal(JSON.stringify(await r.layer()), before);
    // Straight across first, which starts a fade, then onto the rack.
    const a = await tile.boundingBox(), b = await device('neon').boundingBox(); await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(a.x + 80, a.y + 22, { steps: 4 }); assert.ok((await r.layer()).params.polarAmount > 0); await page.mouse.move(b.x + 10, b.y + 60, { steps: 6 }); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(80);
    assert.equal((await order()).join(), 'src,mirror,polar,neon,glow,layer'); assert.equal((await r.layer()).params.polarAmount ?? 0, 0); assert.equal(await page.locator('.rl.picked').getAttribute('data-device'), 'polar');
    await undo(); await page.waitForTimeout(80); assert.deepEqual(await order(), ['src', 'mirror', 'neon', 'glow', 'layer']);
  });
  await check('Esc closes one thing a press: the map of dials, the wide view, then solo', async () => {
    await device('neon').getByRole('button', { name: 'Solo Neon trails' }).click(); await device('neon').locator('.rk-more').click(); assert.ok((await device('neon').getAttribute('class')).includes('wide'));
    await page.locator('.rk-box').getByRole('button', { name: 'Assign' }).click(); assert.equal(await page.locator('.rk-box.mapping').count(), 1);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.rk-box.mapping').count(), 0); assert.ok((await device('neon').getAttribute('class')).includes('wide'));
    await page.keyboard.press('Escape'); assert.ok(!(await device('neon').getAttribute('class')).includes('wide')); assert.equal(await page.locator('.solo-note').count(), 1);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.solo-note').count(), 0);
  });
  await check('Delete takes an effect out only from its name, and leaves the keyboard on the one before', async () => {
    await device('neon').locator('.rl-amount .rk-dial').focus(); await page.keyboard.press('Delete'); assert.ok((await order()).includes('neon'));
    await device('neon').locator('.rk-name').focus(); await page.keyboard.press('Delete'); await page.waitForTimeout(60); assert.ok(!(await order()).includes('neon'));
    assert.equal(await page.evaluate(() => document.activeElement.closest('[data-device]')?.dataset.device), 'mirror'); await undo(); await page.waitForTimeout(60);
  });
  await check('the layer opens to every one of its settings: name, size, turn, mask', async () => {
    await device('layer').locator('.rk-name').click(); if (!(await device('layer').getAttribute('class')).includes('open')) await device('layer').locator('.rk-name').click();
    await device('layer').locator('.rk-more').click(); await page.waitForTimeout(100); await page.getByRole('textbox', { name: 'Layer name' }).waitFor(); await r.shot('layer-wide'); await page.keyboard.press('Escape');
  });
  await check('making a muted effect’s amount move turns it on first, at the level it had, as one Undo', async () => {
    await device('mirror').getByRole('button', { name: 'Mute Mirror' }).click(); const before = JSON.stringify(await r.layer()), kept = (await r.layer()).rack.mirror.amounts.mirrorAmount;
    if ((await device('mirror').getAttribute('class')).includes('strip')) await device('mirror').locator('.rk-name').click();
    const cell = device('mirror').locator('.rl-amount'); await cell.click({ button: 'right' }); await page.getByRole('menuitemcheckbox', { name: 'Animate', exact: true }).click(); const l = await r.layer();
    assert.ok(l.modulations.mirrorAmount); assert.equal(l.params.mirrorAmount, kept); assert.equal(l.rack.mirror.amounts, undefined); assert.match(await page.locator('.rk-editor strong').innerText(), /^Mirror · Amount$/);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.rk-editor').count(), 0); await undo(); assert.equal(JSON.stringify(await r.layer()), before); await device('mirror').getByRole('button', { name: 'Mute Mirror' }).click();
  });
  await check('Turn all off and on again keeps every level', async () => {
    const before = (await r.layer()).params, menu = async name => { await page.getByRole('button', { name: 'Effects menu' }).click(); await page.getByRole('menuitem', { name }).click(); await page.waitForTimeout(60); };
    await menu('Turn all off'); let l = await r.layer(); assert.equal(l.params.mirrorAmount, 0); assert.equal(l.params.neonAmount, 0); await menu('Turn all on'); l = (await r.layer()).params; assert.equal(Object.keys(before).filter(k => l[k] !== before[k]).map(k => `${k} ${before[k]} ${l[k]}`).join(), '');
  });
  await check('the library has three sizes', async () => {
    await page.locator('.lib-search input').fill(''); const count = [];
    for (const size of ['pictures', 'small', 'list']) { assert.equal(await page.locator('.lib').getAttribute('data-size'), size); count.push(await page.locator('.fx-tile').evaluateAll(all => all.filter(e => e.getBoundingClientRect().bottom < document.querySelector('.lib').getBoundingClientRect().bottom).length)); await r.shot(`library-${size}`); await page.locator('.lib-hide').first().click(); }
    assert.ok(count[1] > count[0], count.join());
  });
  await check('I puts the rack away and brings it back; F gives the picture the window', async () => {
    await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('i'); assert.equal(await page.locator('#device-rack').count(), 0); await page.keyboard.press('i'); assert.equal(await page.locator('#device-rack').count(), 1);
    await page.keyboard.press('f'); await page.waitForTimeout(100); assert.equal(await page.locator('#device-rack').count(), 0); await page.keyboard.press('f'); await page.waitForTimeout(100); assert.equal(await page.locator('#device-rack').count(), 1);
  });
  part = half;
  await check('no errors', async () => assert.deepEqual(r.errors, []));
} finally { console.log(results.join('\n')); await r.app.close(); }
process.exit(failed ? 1 : 0);
