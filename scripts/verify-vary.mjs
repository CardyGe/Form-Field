// Vary in the real app: one press is one step of Undo, the picture glides there, here and on the projector, limits and locks
// hold, the looks tried come back, and Auto is one step. Run after a build: node scripts/verify-vary.mjs [create|others]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mixInEdit, openDevice, openRack } from './rack-kit.mjs';

const part = process.argv[2];
if (!part) { const { spawn } = await import('node:child_process'); const codes = await Promise.all(['create', 'others'].map(p => new Promise(done => spawn(process.execPath, [process.argv[1], p], { stdio: 'inherit' }).on('exit', done)))); process.exit(codes.some(Boolean) ? 1 : 0); }
const r = await openRack(`verify-vary-${part}`), { page } = r, wait = ms => page.waitForTimeout(ms); let failed = false, n = 0;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; await r.shot(`fail-${n++}`).catch(() => {}); console.log(`FAIL  ${name}\n      ${String(e.stack).split('\n').slice(0, 6).join('\n      ')}`); } };
const until = async (read, want, ms = 8000) => { const end = Date.now() + ms; let last; do { last = await read(); if (want(last)) return last; await wait(40); } while (Date.now() < end); throw new Error(`never happened; last ${JSON.stringify(last)?.slice(0, 300)}`); };
const go = page.locator('.vb-go'), box = page.locator('.vb'), count = () => page.locator('.vb-count').textContent(), undo = () => page.keyboard.press('Meta+z');
const slide = async (name, to) => { const s = box.getByRole('slider', { name, exact: true }); await s.focus(); await s.evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, String(to)); };
const bare = l => createHash('md5').update(JSON.stringify([l.params, l.palette])).digest('hex');
/** A device is chosen by a press anywhere on it. */
const pick = async id => { await page.locator(`[data-device="${id}"] h4`).first().click(); await wait(150); };
/** The picture's average colour, frame by frame, while `during` happens. */
const colours = async (win, selector, ms, during) => {
  const seen = win.evaluate(([sel, ms]) => new Promise(done => { const el = document.querySelector(sel), c = new OffscreenCanvas(16, 9), g = c.getContext('2d', { willReadFrequently: true }), list = [], end = performance.now() + ms; const step = () => { g.drawImage(el, 0, 0, 16, 9); const d = g.getImageData(0, 0, 16, 9).data, sum = [0, 0, 0]; /* Not drawn this frame. */ if (!d[3]) return performance.now() < end ? requestAnimationFrame(step) : done(list); for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i] / 144; list.push(sum); performance.now() < end ? requestAnimationFrame(step) : done(list); }; requestAnimationFrame(step); }), [selector, ms]);
  await wait(300); await during(); return seen;
};
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), jump = list => { const all = apart(list[0], list.at(-1)), most = Math.max(...list.slice(1).map((c, i) => apart(c, list[i]))); const at = list.slice(1).findIndex((c, i) => apart(c, list[i]) === most); return { all, most, path: `frame ${at} of ${list.length}: ${list.slice(Math.max(0, at - 6), at + 9).map(c => c.map(Math.round).join('.')).join(' ')}` }; };
/** Only its colours change, far. A glide has no step near as large as the whole way; at once, it has. */
const glides = async (win, selector, press, where) => {
  let way; for (let i = 0; i < 6; i++) { way = jump(await colours(win, selector, 1900, press)); if (way.all > 12) break; }
  console.log(`      ${where}: ${way.all.toFixed(1)} in all, ${way.most.toFixed(1)} the largest step`); assert.ok(way.all > 12, `${where} did not change`); assert.ok(way.most < way.all * .5, `${where} jumped ${way.most} of ${way.all}: ${way.path}`);
};
const onlyColour = async () => { if (await page.locator('.vb-wide').getAttribute('aria-pressed') !== 'true') await page.locator('.vb-wide').click(); for (const name of await box.locator('.vb-more').getByRole('slider').evaluateAll(all => all.map(x => x.ariaLabel))) if (name !== 'Colour') await slide(name, 0); /* Under 60: over it a menu of its colours may change too, at halfway and at once. */ await slide('Amount', 58); await slide('Glide', 1.2); };

try {
  await r.size(1512, 900);
  if (part === 'create') {
    await r.look('surface', ['mirror']); await wait(500);
    await check('one press is a new look, and one Undo takes it back', async () => {
      const before = await r.layer(); await go.click(); assert.notEqual(bare(await r.layer()), bare(before)); assert.equal(await count(), '2 of 2');
      await undo(); assert.equal(bare(await r.layer()), bare(before)); await wait(100); assert.equal(await count(), '1 of 2');
      await page.keyboard.press('Shift+Meta+z'); await wait(100); assert.equal(await count(), '2 of 2');
    });
    await check('the looks tried come back from the arrows and the menu, with pictures, and the menu stays open', async () => {
      const last = bare(await r.layer()); await go.click(); await go.click(); await page.getByRole('button', { name: 'Look before' }).click(); await page.getByRole('button', { name: 'Look before' }).click(); assert.equal(bare(await r.layer()), last);
      await page.locator('.vb-count').click(); const menu = page.locator('.vb-menu'); await until(() => menu.locator('img').count(), x => x === 4, 15000);
      await menu.getByRole('menuitemradio', { name: 'Look 1', exact: true }).click(); assert.equal(await count(), '1 of 4'); assert.ok(await menu.isVisible());
      await page.keyboard.press('ArrowUp'); assert.equal(await count(), '2 of 4'); await go.click(); assert.equal(await count(), '5 of 5'); assert.ok(await menu.isVisible(), 'Vary keeps it open'); await r.shot('menu');
      await page.keyboard.press('Escape'); assert.equal(await menu.count(), 0);
    });
    await check('a hand after Vary belongs to that look', async () => {
      await wait(700); const s = page.locator('[data-device="src"] .rl-row > input[type=range]').first(); await s.focus(); await page.keyboard.press('ArrowRight'); await wait(100); const mine = bare(await r.layer()); await go.click(); assert.equal(await count(), '6 of 6'); await page.getByRole('button', { name: 'Look before' }).click(); assert.equal(bare(await r.layer()), mine);
    });
    await check('an effect varies alone, and never its amount', async () => {
      await page.locator('[data-device="mirror"] .rk-name').focus(); await page.keyboard.press('Tab'); await wait(100); assert.match(await page.locator('.vb-title').textContent(), /Mirror/); await slide('Amount', 100);
      const before = await r.layer(); for (let i = 0; i < 3; i++) await go.click(); const after = await r.layer(), changed = Object.keys(after.params).filter(k => after.params[k] !== before.params[k]);
      assert.ok(changed.length && changed.every(k => /^(mirror|bend)/i.test(k)) && !changed.some(k => /amount|mix/i.test(k)), changed.join()); assert.deepEqual(after.palette, before.palette);
    });
    await check('limits and locks hold, stay on show, and Esc ends Limits', async () => {
      await pick('src'); await slide('Amount', 50); await page.locator('.vb-limits').click();
      const rows = page.locator('[data-device="src"] .rl-row:has(> .rl-limit:enabled):has(input[type=range])'), key = await rows.nth(0).getAttribute('data-key'), other = await rows.nth(1).getAttribute('data-key'), at = await rows.nth(0).boundingBox();
      const input = rows.nth(0).locator('input[type=range]'), min = +await input.getAttribute('min'), max = +await input.getAttribute('max'), value = await input.inputValue();
      await page.mouse.move(at.x + 2, at.y + 20); await page.mouse.down(); await page.mouse.move(at.x + at.width * .6, at.y + 20, { steps: 5 }); await page.mouse.up(); assert.equal(await input.inputValue(), value, 'the setting itself stays');
      await rows.nth(1).locator('.rl-limit').click(); await page.getByRole('button', { name: 'Lock Colour', exact: true }).click(); await r.shot('limits'); await page.keyboard.press('Escape'); assert.equal(await page.locator('.rl-limit').count(), 0);
      assert.equal(await page.locator(`[data-key="${key}"] .rl-limits`).count(), 1); assert.equal(await page.locator(`[data-key="${other}"] .rl-lock`).count(), 1);
      const before = await r.layer(); for (let i = 0; i < 8; i++) { await go.click(); const now = await r.layer(); /* A form without this setting leaves it as it is. */ if (await page.locator(`[data-key="${key}"]`).count()) assert.ok(now.params[key] >= min + (max - min) * .5, `${key} ${now.params[key]}`); assert.equal(now.params[other], before.params[other]); assert.deepEqual(now.palette, before.palette); }
      await page.locator('.vb-limits').click(); await page.getByRole('button', { name: 'Lock Colour', exact: true }).click(); await rows.nth(1).locator('.rl-limit').click(); await rows.nth(0).locator('.rl-limit').dblclick(); const all = ['Shape', 'Motion', 'Light & detail', 'Colour'], was = bare(await r.layer()); for (const name of all) await page.getByRole('button', { name: `Lock ${name}`, exact: true }).click(); await go.click(); assert.match(await go.textContent(), /All locked/); assert.equal(bare(await r.layer()), was); for (const name of all) await page.getByRole('button', { name: `Lock ${name}`, exact: true }).click(); await page.locator('.vb-limits').click(); assert.equal(await page.locator('.rl-lock, .rl-limits').count(), 0, 'all free again');
    });
    await check('the picture glides, and with Glide at 0 it does not', async () => {
      await onlyColour(); await glides(page, '.preview-stage canvas', () => go.click(), 'Create');
      await slide('Glide', 0); let way; for (let i = 0; i < 6; i++) { way = jump(await colours(page, '.preview-stage canvas', 900, () => go.click())); if (way.all > 12) break; } assert.ok(way.most > way.all * .6, `at once: ${way.most} of ${way.all}`);
    });
    await check('Undo in the middle of a glide is back at once and stays', async () => {
      await slide('Glide', 4); const before = await r.layer(); await go.click(); await wait(900); await undo(); assert.equal(bare(await r.layer()), bare(before)); await wait(150); const now = jump(await colours(page, '.preview-stage canvas', 700, async () => {})); assert.ok(now.most < 8, `it still moves: ${now.path}`);
    });
    await check('Auto brings looks by itself, and one Undo takes the whole run back', async () => {
      await slide('Glide', .3); const before = await r.layer(), had = +(await count()).split(' ')[2]; await page.getByRole('button', { name: 'Every 1 bar', exact: true }).click();
      await until(async () => +(await count()).split(' ')[2], x => x >= had + 3, 14000); await undo(); await wait(200); assert.equal(bare(await r.layer()), bare(before)); assert.equal(await page.getByRole('button', { name: 'Auto off' }).getAttribute('aria-pressed'), 'true'); await wait(2500); assert.equal(bare(await r.layer()), bare(before), 'it stays off');
    });
    const every = page.getByRole('button', { name: 'Every 1 bar', exact: true }), off = page.getByRole('button', { name: 'Auto off' }), on = async button => await button.getAttribute('aria-pressed') === 'true';
    await check('Auto goes on when another device is selected, and is still on when it is selected again', async () => {
      await pick('src'); await slide('Glide', .3); await every.click(); await page.locator('[data-device="mirror"] .rk-name').focus(); await page.keyboard.press('Tab'); await wait(300); assert.match(await page.locator('.vb-title').textContent(), /Mirror/);
      assert.ok(await on(off), 'the other device has its own'); const was = bare(await r.layer()); await until(async () => bare(await r.layer()), x => x !== was); await pick('src'); assert.ok(await on(every)); await off.click();
    });
    await check('Auto goes on when another layer is selected; Undo takes back what the hand did, not what Auto did since', async () => {
      const layers = () => page.evaluate(() => window.__studioTest.studioDraft.get().layers), top = async () => (await layers()).at(-1), low = async () => bare((await layers())[0]);
      await page.evaluate(layer => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [layer, { ...structuredClone(layer), id: 'top', name: 'Top' }] })), await r.layer()); await wait(200);
      const chosen = async name => { await page.getByRole('button', { name: `Select ${name}`, exact: true }).first().click(); await wait(200); }, names = (await layers()).map(l => l.name); await chosen(names[0]); await pick('src'); const start = await low(); await every.click(); await until(low, x => x !== start);
      await chosen('Top'); await pick('src'); assert.ok(await on(off)); const before = bare(await top()); await go.click(); assert.notEqual(bare(await top()), before);
      let was = await low(); for (let i = 0; i < 2; i++) { await until(low, x => x !== was); was = await low(); } await undo(); await wait(100); assert.equal(bare(await top()), before, 'one Undo takes back the hand\'s change');
      was = await low(); await until(low, x => x !== was); await undo(); await wait(100); assert.equal(await low(), start, 'the next takes back the run'); await wait(2600); assert.equal(await low(), start, 'and it stays off');
      await every.click(); await page.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.slice(0, 1) }))); await wait(2600); await off.click();
    });
    await check('it folds and still varies; the canvas and the layer list go by it too', async () => {
      await page.locator('.vb-title').click(); await wait(300); let was = bare(await r.layer()); const now = async why => { const is = bare(await r.layer()); assert.notEqual(is, was, why); was = is; };
      await page.locator('.vb-short').click(); await now('folded'); await page.locator('canvas[aria-label="Composition preview"]').focus(); await page.keyboard.press('Enter'); await now('canvas'); await page.locator('.vb .rk-name').click();
    });
    await check('it fits at every width', async () => { for (const w of [960, 1100, 1280, 1512, 1920]) { await r.size(w, 860); await wait(300); const over = await page.locator('#device-rack').evaluate(el => { const box = el.getBoundingClientRect(), last = el.querySelector('.vb').getBoundingClientRect(); return last.right - box.right; }); assert.ok(over <= 1, `${over} past the edge at ${w}`); } });
  } else {
    const windowOf = name => until(async () => r.app.windows().find(w => w.url().includes(name)), Boolean, 15000);
    const open = async (name, close = false) => { await page.getByRole('button', { name: close ? 'Close output' : 'Open output', exact: true }).click(); if (close) { await page.getByRole('button', { name: 'Open output', exact: true }).waitFor(); return; } const win = await windowOf(name); await win.waitForSelector('canvas'); await wait(2500); return win; };
    await check('Mix: the deck varies, glides in the mix and on the projector, and Undo takes it back', async () => {
      await mixInEdit(r); await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await wait(2500); await onlyColour(); const deck = () => page.evaluate(() => { const l = window.__studioTest.mix.get().set.decks[0].layers.at(-1); return JSON.stringify([l.params, l.palette]); }), before = await deck();
      await go.click(); assert.notEqual(await deck(), before); await undo(); assert.equal(await deck(), before); await glides(page, '.mx-program canvas', () => go.click(), 'Mix');
      const win = await open('mix-output'); await glides(win, 'canvas', () => go.click(), 'Mix on the projector'); await open('', true);
    });
    await check('Mix: the bank varies one effect, with numbers for pictures', async () => {
      await page.evaluate(() => { window.__studioTest.mix.edit('master'); }); await wait(300); await page.locator('#device-rack .rl-effects .rk-name').first().focus(); await page.keyboard.press('Tab'); await wait(200); const before = await page.evaluate(() => JSON.stringify(window.__studioTest.mix.get().set.effects)); await slide('Amount', 100); await go.click(); assert.notEqual(await page.evaluate(() => JSON.stringify(window.__studioTest.mix.get().set.effects)), before);
      await page.locator('.vb-count').click(); assert.equal(await page.locator('.vb-menu.plain').count(), 1); await page.keyboard.press('Escape'); await r.shot('mix');
    });
    await check('Mix: Auto on one deck goes on while the other deck and the master are in hand, and ends with the screen', async () => {
      const side = async part => { await page.evaluate(part => window.__studioTest.mix.edit(part), part); await wait(300); }, deck = n => page.evaluate(n => { const l = window.__studioTest.mix.get().set.decks[n].layers[0]; return JSON.stringify([l.params, l.palette]); }, n), every = page.getByRole('button', { name: 'Every 1 bar', exact: true });
      await side(0); await pick('src'); await every.click(); const other = await deck(1);
      for (const part of [1, 'master']) { await side(part); assert.notEqual(await every.getAttribute('aria-pressed'), 'true'); const was = await deck(0); await until(() => deck(0), x => x !== was); } assert.equal(await deck(1), other, 'only its own deck');
      await side(0); await pick('src'); assert.equal(await every.getAttribute('aria-pressed'), 'true'); await page.keyboard.press('Meta+1'); await wait(400); const was = await deck(0); await wait(2600); assert.equal(await deck(0), was); await page.keyboard.press('Meta+5'); await wait(600);
    });
    await check('Camera: a look varies by its dials, slowly, comes back, and has no limits', async () => {
      await page.keyboard.press('Meta+2'); await page.locator('.cam-shell').waitFor(); await wait(1500); await openDevice(page, 'look'); await page.locator('[data-device="look"] .rk-more, [data-device="look"] .rk-name').first().focus(); await wait(200); await slide('Glide', 1); await slide('Amount', 80);
      const dials = () => page.locator('.rk-box .rk-dial output').allTextContents(), before = await dials(); assert.ok(await page.locator('.vb-limits').isDisabled()); await go.click(); await wait(450); const mid = await dials(); await wait(1100); const end = await dials(); console.log(`      ${before} | ${mid} | ${end}`); assert.notDeepEqual(end, before); assert.notDeepEqual(mid, end);
      await page.getByRole('button', { name: 'Look before' }).click(); await wait(900); assert.deepEqual(await dials(), before); await r.shot('camera');
      await openDevice(page, 'output'); await page.locator('[data-device="output"] .rk-name').focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await wait(150); assert.match(await go.textContent(), /Nothing to vary/);
      // Auto on the look goes on with a device in hand that has nothing to vary.
      await openDevice(page, 'look'); await page.locator('[data-device="look"] .rk-more, [data-device="look"] .rk-name').first().focus(); await wait(200); await page.getByRole('button', { name: 'Every 1 bar', exact: true }).click(); await openDevice(page, 'output'); await page.locator('[data-device="output"] .rk-name').focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await wait(150); assert.match(await go.textContent(), /Nothing to vary/);
      const saved = () => page.locator('.rk-box .rk-dial output').allTextContents(), was = String(await saved()); await until(async () => String(await saved()), x => x !== was); await openDevice(page, 'look'); await page.locator('[data-device="look"] .rk-more, [data-device="look"] .rk-name').first().focus(); await wait(200); await page.getByRole('button', { name: 'Auto off' }).click();
    });
    await check('Map: a shape\'s instrument varies and glides on the projector', async () => {
      await page.keyboard.press('Meta+3'); await wait(1500); await page.keyboard.press('r'); const stage = await page.locator('.map-stage').first().boundingBox(); await page.mouse.move(stage.x + stage.width * .25, stage.y + stage.height * .25); await page.mouse.down(); await page.mouse.move(stage.x + stage.width * .75, stage.y + stage.height * .75, { steps: 6 }); await page.mouse.up(); await wait(400);
      await page.locator('.lib-search input').first().fill('surface'); await page.locator('.lib-item').first().click(); await wait(1500); await openDevice(page, 'src'); await pick('src'); await onlyColour();
      const now = () => page.evaluate(() => JSON.stringify(window.__studioTest.show().sources.map(s => s.project.layers.map(l => [l.params, l.palette])))), before = await now(); await go.click(); assert.notEqual(await now(), before); await undo(); assert.equal(await now(), before); await r.shot('map');
      // Another shape, and none at all.
      const every = page.getByRole('button', { name: 'Every 1 bar', exact: true }); await every.click(); const by = await page.evaluate(() => [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect().toJSON()).sort((a, b) => b.width * b.height - a.width * a.height)[0]); await page.keyboard.press('r'); await page.mouse.move(by.x + by.width * .25, by.y + by.height * .15); await page.mouse.down(); await page.mouse.move(by.x + by.width * .33, by.y + by.height * .25, { steps: 6 }); await page.mouse.up();
      await until(() => page.evaluate(() => window.__studioTest.show().shapes.length), n => n === 2); let was = await now(); await until(now, x => x !== was);
      await page.keyboard.press('v'); await page.keyboard.press('Escape'); await page.locator('.rk-none').waitFor(); was = await now(); await until(now, x => x !== was);
      await page.mouse.click(by.x + by.width * .5, by.y + by.height * .5); await go.waitFor(); await pick('src'); assert.equal(await every.getAttribute('aria-pressed'), 'true'); await page.getByRole('button', { name: 'Auto off' }).click(); was = await now(); await wait(2600); assert.equal(await now(), was);
      const win = await open('map-output'); await glides(win, 'canvas', () => go.click(), 'Map on the projector'); await open('', true);
    });
  }
  await check('nothing went wrong on the way', async () => assert.deepEqual(r.errors, []));
} finally { await r.app.close(); }
process.exit(failed ? 1 : 0);
