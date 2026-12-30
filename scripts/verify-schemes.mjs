/** Every word on the four screens can be read (4.5 to 1) in every colour scheme, chosen from the app's own menu. npx tsx scripts/verify-schemes.mjs */
import assert from 'node:assert/strict';
import { SCHEMES, themeOf } from '../src/ui/scheme.ts';
import { unfold } from './library-ui.mjs';
import { openRack } from './rack-kit.mjs';

const r = await openRack('schemes'), { page, model } = r; let failed = false; await r.size(1512, 900);
/** The words too faint on what is behind them. Not those that are off, or lie on a picture. */
const faint = () => page.evaluate(() => { const num = c => (c.match(/[\d.]+/g) ?? []).map(Number), cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }, lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const bad = new Set(); for (const e of document.body.querySelectorAll('*')) { const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (e.closest(':disabled, .asleep, [aria-disabled=true], .fx-add, .lib-item, .instrument-row, option, [data-asleep]')) continue; let dim = 1, on = null; const stack = []; for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); dim *= +s.opacity; if (s.backgroundImage !== 'none') { on = 'image'; break; } const c = rgb(s.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] > .99) break; } } if (on || !stack.length || dim < .9) continue;
    let back = stack.pop(); while (stack.length) { const c = stack.pop(); back = [0, 1, 2].map(i => c[i] * c[3] + back[i] * (1 - c[3])); } const a = lum(rgb(getComputedStyle(e).color)), b = lum(back), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (k < 4.5) bad.add(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 18)}" ${k.toFixed(1)}`); }
  return [...bad]; });
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 14).join(' | ')}`); } };
const menu = open => page.evaluate(open => document.getElementById('colour-menu')[open ? 'showPopover' : 'hidePopover'](), open);
const screen = name => check(`${name} in ${SCHEMES.length} schemes`, async () => { const bad = {}; for (const s of SCHEMES) { await menu(true); await page.locator('.tb-schemes button').filter({ hasText: new RegExp(`^${s.name}$`) }).click(); const inMenu = await page.evaluate(() => document.documentElement.dataset.ground); assert.equal(inMenu, s.ground ?? 'dark'); await menu(false); await page.mouse.move(2, 898); await page.waitForTimeout(260); const got = await faint(); if (got.length) bad[s.id] = got.slice(0, 5); } assert.deepEqual(bad, {}); });
const pick = async s => { await menu(true); await page.locator('.tb-schemes button').filter({ hasText: new RegExp(`^${s.name}$`) }).click(); await menu(false); await page.waitForTimeout(200); };
const TINTED = SCHEMES.filter(s => s.ground);
/** What is open stays open: the scheme is put on without its menu, as the menu would. */
const wear = s => page.evaluate(([vars, ground]) => { for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v); document.documentElement.dataset.ground = ground; }, [themeOf(s), s.ground ?? 'dark']);
const over = (name, open, shut = () => page.keyboard.press('Escape')) => check(`${name}, open`, async () => { await open(); await page.waitForTimeout(300); const bad = {}; for (const s of TINTED) { await wear(s); await page.waitForTimeout(200); const got = await faint(); if (got.length) bad[s.id] = got.slice(0, 5); } await r.shot(name.replace(/\W+/g, '-')); await shut(); await page.waitForTimeout(200); assert.deepEqual(bad, {}); });
const go = async tab => { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(tab === 'Camera' ? 2500 : 800); };
try {
  await r.look('cathedral', ['mirror', 'glow']); await page.evaluate(ls => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [...p.layers, ...ls] })), [model.createLayer('agate'), model.createLayer('surface')]); await screen('Create');
  await check('every effect in the bright and light schemes', async () => { const ids = model.FINISH_EFFECTS.map(e => e.id), bad = {}; for (let i = 0; i < ids.length; i += 3) { await r.look('iris', ids.slice(i, i + 3)); for (const s of TINTED) { await wear(s); await page.waitForTimeout(190); const got = await faint(); if (got.length) bad[`${s.id} ${ids.slice(i, i + 3)}`] = got.slice(0, 3); } } assert.deepEqual(bad, {}); });
  await r.look('cathedral', ['mirror']);
  await over('Layer list', () => page.locator('.layer-panel-toggle').click());
  await over('Search', () => page.locator('.tb-search').click());
  await over('Export', () => page.getByRole('button', { name: 'Export', exact: true }).click());
  await over('Sound', () => page.locator('.tb-sound-btn').click());
  await over('Looks tried', () => page.locator('.vb-count').click());
  await over('Limits', () => page.locator('.vb-limits').click());
  await over('Palettes', () => page.locator('#device-rack .rl-palette').first().click());
  await over('Colours', () => menu(true));
  const row = page.locator('#device-rack [data-device="src"] .rl-row[data-key]').nth(3);
  await over('Right-click menu', () => row.click({ button: 'right', force: true }));
  await over('Motion', async () => { await row.click({ button: 'right', force: true }); await page.locator('.map-menu button').filter({ hasText: 'Animate' }).first().click(); });
  await over('MIDI map', () => page.keyboard.press('Shift+Meta+m'));
  await over('Shortcuts', () => page.keyboard.press('Shift+?'));
  await go('Camera'); await screen('Camera');
  await go('Mix'); await page.evaluate(() => window.__studioTest.mix.setHands({ fader: .5 })); await screen('Mix');
  await go('Map'); await page.locator('.map-tools').getByRole('button', { name: /Rectangle/ }).click(); const b = await page.locator('.map-stage').boundingBox(); await page.mouse.move(b.x + b.width * .2, b.y + b.height * .3); await page.mouse.down(); await page.mouse.move(b.x + b.width * .6, b.y + b.height * .7, { steps: 5 }); await page.mouse.up(); await unfold(page, 'preset:salt-mandala'); await page.locator('aside.lib .lib-item[data-look="preset:salt-mandala"]').click(); await page.waitForTimeout(1000); await screen('Map');
  await over('Shapes', () => page.locator('.map-list-open').click());
  await over('Show box', () => page.getByRole('button', { name: 'Show-wide sound and triggers' }).click());
  await go('Perform'); await screen('Perform');
  await over('Check Set', () => page.getByRole('button', { name: 'Check Set' }).click());
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /^(Add scene|\+ ?Scene)$/ }).first().click(); await page.getByRole('button', { name: 'Choose the place for zone 1' }).click(); await page.getByRole('menuitem', { name: 'Shape 1', exact: true }).click();
  for (const i of [0, 1]) { await page.locator(`[data-cell="${i}-0"]`).click(); await page.locator('aside.lib .lib-entry > .lib-item').nth(3 + i).click(); await page.waitForTimeout(400); }
  await page.getByRole('button', { name: 'Start show' }).click(); await page.waitForTimeout(500); await page.locator('.pf-scene').first().click(); await page.waitForTimeout(2600); await page.locator('.pf-scene').nth(1).click();
  await over('A show running', async () => {}, async () => {});
  await over('Blackout', () => page.locator('.tb-blackout').click(), () => page.locator('.tb-blackout').click());
  await over('End the show', () => page.locator('.pf-key.end').first().click());
  await check('the choice is kept', async () => { await pick(SCHEMES.at(-1)); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); assert.equal(await page.evaluate(() => document.documentElement.dataset.ground), SCHEMES.at(-1).ground); });
  assert.deepEqual(r.errors, []);
} catch (e) { failed = true; console.log(e.message); } finally { await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 3000))]); console.log(failed ? 'SCHEMES CHECK FAILED' : 'Schemes check passed'); process.exit(failed ? 1 : 0); }
