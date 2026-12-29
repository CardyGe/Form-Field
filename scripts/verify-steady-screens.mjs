// Every slider on every screen, up and back down: nothing else on the rack may move, come or go.
// Run: node scripts/verify-steady-screens.mjs create [part/parts] | map | camera   (after a build; runs can go side by side)
import fs from 'node:fs/promises';
import path from 'node:path';
import { openRack, root } from './rack-kit.mjs';
const what = process.argv[2] ?? 'map', [part, parts] = (process.argv[3] ?? '1/1').split('/').map(Number);
// Camera needs a pretend camera, allowed before the app asks.
let entry;
if (what === 'camera') { const dir = path.join(root, 'work/rack'); await fs.mkdir(dir, { recursive: true }); entry = path.join(dir, 'camera-entry.cjs');
  await fs.writeFile(entry, `const {app,systemPreferences}=require('electron');app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');systemPreferences.getMediaAccessStatus=()=>'granted';systemPreferences.askForMediaAccess=async()=>true;require(${JSON.stringify(path.join(root, 'electron/main.cjs'))});`); }
const r = await openRack(`screens-${what}-${part}`, { entry }), { page } = r, faults = []; let tried = 0;
// Runs in the page: each slider in turn is set as a hand would, and every control's place is read before and after.
const sweep = where => page.evaluate(async () => {
  const wait = ms => new Promise(done => setTimeout(done, ms)), out = []; let tried = 0;
  const seen = e => e.getClientRects().length > 0;
  const places = () => { const count = {}, found = {}; for (const e of document.querySelectorAll('#device-rack [data-device], #device-rack :is(.parameter, .stacked-label, .map-field, .palette-editor, .rk-head, .rk-dial, .rl-row, .rl-amount, .rl-options)')) { if (!seen(e)) continue;
    const b = e.getBoundingClientRect(), name = `${e.closest('[data-device]')?.dataset.device ?? 'box'} ${e.dataset.key ?? e.querySelector('input,select')?.getAttribute('aria-label') ?? e.className.replace(/ ?asleep/, '')}`, n = count[name] = (count[name] ?? 0) + 1;
    found[`${name} ${n}`] = [b.x, b.y, b.width, b.height].map(Math.round).join(); } return found; };
  const set = (input, v) => { input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); };
  const sliders = () => [...document.querySelectorAll('#device-rack input[type=range]')].filter(e => seen(e) && !e.disabled), names = sliders().map(e => e.getAttribute('aria-label'));
  for (let i = 0; i < names.length; i++) {
    const input = sliders()[i]; if (!input || input.getAttribute('aria-label') !== names[i]) { out.push(`${names[i]}: the sliders changed places`); break; }
    const was = input.value; set(input, was); input.closest('[data-device]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(80); const before = places(); // The dials switch to the device under the hand: that is not a shift.
    for (const v of [input.max, input.min, was]) { const now = sliders()[i]; if (!now) break; set(now, v); tried++; await wait(60);
      const after = places(), moved = Object.keys({ ...before, ...after }).filter(k => before[k] !== after[k]);
      if (moved.length) { await wait(250); const still = places(), left = moved.filter(k => before[k] !== still[k]); if (left.length) { out.push(`${names[i]} at ${v}: ${left.length} moved, ${left.slice(0, 3).map(k => `${k} ${before[k]} → ${still[k]}`).join(' | ')}`); set(sliders()[i] ?? now, was); await wait(100); break; } } }
  }
  return { out, tried };
}).then(got => { tried += got.tried; faults.push(...got.out.map(f => `${where} · ${f}`)); if (!got.tried) faults.push(`${where} · no sliders found`); });
const widen = async (device, all) => { if ((await device.getAttribute('class')).includes('strip')) await device.locator('.rk-name').click(); const more = device.locator('.rk-more'); if (all && await more.count() && await more.textContent() !== 'Less') await more.click(); await page.waitForTimeout(250); };
const devices = async where => { for (const id of await page.locator('#device-rack [data-device]').evaluateAll(all => all.map(e => e.dataset.device))) for (const all of [false, true]) { const d = page.locator(`#device-rack [data-device="${id}"]`); if (!await d.count()) continue; await widen(d, all); if (await d.locator('input[type=range]').count()) await sweep(`${where} ${id}${all ? ' wide' : ''}`); } };
try {
  await r.size(1512, 900);
  if (what === 'create') for (const kind of Object.keys(r.model.KIND_LABELS).filter(k => k !== 'image').filter((_, i) => i % parts === part - 1)) { await r.look(kind); for (const all of [false, true]) { await widen(page.locator('#device-rack [data-device="src"]'), all); await sweep(`${kind}${all ? ' wide' : ''}`); } }
  if (what === 'map') {
    await page.getByRole('button', { name: 'Map', exact: true }).click(); const stage = page.getByLabel('Stage', { exact: true }); await stage.waitFor();
    await page.getByRole('button', { name: 'Rectangle', exact: true }).click(); const b = await stage.boundingBox(), at = (x, y) => [b.x + x * b.width, b.y + y * b.height];
    await page.mouse.move(...at(.25, .25)); await page.mouse.down(); await page.mouse.move(...at(.4, .4), { steps: 5 }); await page.mouse.move(...at(.6, .6), { steps: 5 }); await page.mouse.up(); await page.getByRole('button', { name: 'Select', exact: true }).click();
    await devices('map grid'); await r.shot('map');
    await widen(page.locator('#device-rack [data-device="plays"]'), false); await page.getByRole('button', { name: 'Looks', exact: true }).click(); const tile = page.locator('aside.lib .lib-item').nth(1); console.log('look', await tile.getAttribute('data-look')); await tile.click(); await page.waitForTimeout(500);
    await devices('map look'); await r.shot('map-look');
  }
  if (what === 'camera') {
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click(); await page.locator('p.live-status').getByText(/^Camera running/).first().waitFor({ timeout: 20000 });
    const tiles = page.locator('aside.lib .lib-item'), n = await tiles.count(); console.log('looks', n); for (let i = 0; i < n; i++) if (i % parts === part - 1) { const name = (await tiles.nth(i).textContent()).trim(); await tiles.nth(i).click(); await page.waitForTimeout(300); await devices(`camera ${name}`); }
    await r.shot('camera');
  }
} finally { console.log(`${what} ${part}/${parts}: ${tried} moves, ${faults.length} that shifted something`); for (const f of faults.slice(0, 40)) console.log(f); console.log('errors', r.errors.slice(0, 4)); await Promise.race([r.app.close(), new Promise(done => setTimeout(done, 5000))]); }
process.exit(faults.length || r.errors.length ? 1 : 0);
