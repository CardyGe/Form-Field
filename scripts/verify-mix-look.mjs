// Screenshots of Mix in the real app, for a person to look at: node scripts/verify-mix-look.mjs
import { mixInEdit, openRack } from './rack-kit.mjs';
const r = await openRack('mix-look', { midi: true }), { page } = r, S = fn => page.evaluate(fn);
try {
  await r.size(1512, 900); await mixInEdit(r); await page.keyboard.press('Meta+5'); await page.waitForTimeout(3500); await r.shot('1-open');
  await S(() => window.__studioTest.mix.setHands({ fader: .5 })); await page.keyboard.press('3'); await page.waitForTimeout(700); await r.shot('2-half-master');
  await S(() => window.__studioTest.mix.setHands({ grip: .8, pads: { liquid: 1, neon: .5 } })); await page.keyboard.press('2'); await page.waitForTimeout(700); await r.shot('3-held-deck2');
  await S(() => { const m = window.__studioTest.mix; m.setStyle('burn'); }); await page.waitForTimeout(500); await r.shot('4-burn');
  for (const [w, h] of [[1920, 1080], [1280, 720], [960, 640]]) { await r.size(w, h); await page.waitForTimeout(500); await r.shot(`5-${w}`); }
  await r.size(1512, 900); await page.locator('body').press('l'); await page.waitForTimeout(700); await r.shot('6-no-library');
  console.log(await page.locator('.live-fps').innerText(), r.errors);
} finally { await r.app.close(); }
