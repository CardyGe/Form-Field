/** On Camera, Map and Perform too a device with everything open has it all in view, with nothing to scroll. node scripts/verify-whole-screens.mjs camera|map [part/parts] */
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

const [screen = 'camera', slice = '0/1'] = process.argv.slice(2), [part, parts] = slice.split('/').map(Number), r = await openRack(`whole-${screen}-${part}`), { page } = r, bad = [], ids = new Set(); let count = 0;
const go = async tab => { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(tab === 'Camera' ? 1500 : 600); };
/** Opens every device there is in turn, and says what of it is out of view. */
const each = async name => { for (const [w, h] of [[1280, 720], [1512, 860]]) {
  await r.size(w, h);
  const seen = await page.evaluate(async () => { const frames = async n => { while (n--) await new Promise(requestAnimationFrame); }, list = [], ids = [...document.querySelectorAll('#device-rack .rl')].map(e => e.dataset.device);
    for (const id of ids) { const at = () => document.querySelector(`#device-rack [data-device="${id}"]`); if (!at()) continue; if (at().classList.contains('strip')) { at().querySelector('.rk-name').click(); await frames(3); } const more = at().querySelector('.rk-more'); if (!more) continue; if (more.getAttribute('aria-pressed') !== 'true') more.click(); await frames(4);
      const box = at().getBoundingClientRect(), rack = document.querySelector('#device-rack').getBoundingClientRect(), row = at().querySelector('.rl-more');
      const out = [...at().querySelectorAll('.rl-body :is(input, select, button, label, h4, img, canvas)')].filter(e => { const b = e.getBoundingClientRect(); return b.width && e.checkVisibility() && (b.right > box.right + 1 || b.left < box.left || b.bottom > rack.bottom + 1); }).map(e => e.getAttribute('aria-label') ?? e.textContent.slice(0, 20));
      list.push({ id, over: row ? row.scrollWidth - row.clientWidth : 0, out: out.slice(0, 6), high: Math.round(rack.height) }); at().querySelector('.rk-more')?.click(); await frames(3); }
    return list; });
  count += seen.length; for (const s of seen) ids.add(`${s.id} ${s.high}`); for (const s of seen) if (s.over > 1 || s.out.length) bad.push(`${name} ${w}: ${s.id} ${s.over} px to scroll at ${s.high} high, out of view [${s.out}]`);
} };
try {
  if (screen === 'camera') {
    await go('Camera'); await page.locator('aside.lib .lib-item').first().waitFor(); const looks = page.locator('aside.lib .lib-item'), all = await looks.count(); assert.ok(all > 5, `${all} looks`);
    for (let i = part; i < all; i += parts) { const name = (await looks.nth(i).textContent()).trim(); await looks.nth(i).click(); await page.waitForTimeout(250); await each(name); }
  } else {
    await go('Map'); await page.locator('.map-tools').getByRole('button', { name: /Rectangle/ }).click(); const b = await page.locator('.map-stage').boundingBox(); await page.mouse.move(b.x + b.width * .2, b.y + b.height * .3); await page.mouse.down(); await page.mouse.move(b.x + b.width * .6, b.y + b.height * .7, { steps: 5 }); await page.mouse.up(); await each('an empty shape');
    const looks = page.locator('aside.lib .lib-item[data-look]'); for (const i of [0, 5, 12]) { await looks.nth(i).click(); await page.waitForTimeout(700); await each(await looks.nth(i).getAttribute('data-look')); }
    await page.screenshot({ path: `${r.out}/map.png` });
  }
  console.log(`${count} devices opened: ${[...ids].join(', ')}`); console.log(bad.join('\n') || 'All right'); if (r.errors.length) console.log('Errors:', r.errors.slice(0, 3));
} catch (e) { bad.push(e.message); console.log(e.message); await page.screenshot({ path: `${r.out}/fail.png` }); }
await Promise.race([r.app.close(), new Promise(done => setTimeout(done, 3000))]); process.exit(bad.length || r.errors.length ? 1 : 0);
