// Run on the built app with a temporary profile, simulated camera and no external output.
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

const r = await openRack('quiet-ui'), { page, size, shot } = r;
const button = name => page.getByRole('button', { name, exact: true });
const key = name => page.keyboard.press(name);
const library = page.locator('aside.lib');
const showLibrary = async () => {
  if (await library.getAttribute('data-shown') !== 'true') await library.getByRole('button', { name: 'Library', exact: true }).click();
};
const ink = library.locator('.lib-item').filter({ hasText: 'Living Ink' }).first();
const deck = page.locator('.mx-deck[data-deck="1"]');
const dimensions = async locator => locator.evaluateAll(nodes => nodes.map(e => {
  const { x, y, width, height } = e.getBoundingClientRect();
  return [width, height, e.contains(document.elementFromPoint(x + width / 2, y + height / 2))];
}));
async function playable(locator, count) {
  const boxes = await dimensions(locator);
  assert.equal(boxes.length, count);
  for (const [w, h, hit] of boxes) assert.ok(w >= 28 && h >= 28 && hit, JSON.stringify(boxes));
}
try {
  await size(1512,900);
  const dial = page.locator('.rk-box .rk-dial[role=slider]').first();
  await dial.focus();
  await page.locator('.rl-row.dial-target').first().waitFor();
  const scale = page.getByLabel('Scale value', { exact: true }).first();
  const oldScale = await scale.inputValue();
  await scale.fill('12'); await key('Escape');
  assert.equal(await scale.inputValue(), oldScale);
  await playable(scale,1);
  await shot('create');
  await key('Meta+2');
  await button('Clear picture').waitFor();
  await dial.focus();
  await page.locator('.live-control.dial-target').first().waitFor();
  await shot('camera');
  await key('Meta+3');
  await page.locator('.rk-none[data-empty=true]').waitFor();
  await shot('map');
  await size(1280, 720);
  await key('r'); await page.mouse.move(510,180); await page.mouse.down();
  await page.mouse.move(760,310,{steps:10}); await page.mouse.up();
  await page.locator('.lib-target').filter({ hasText: 'Shape 1' }).waitFor();
  await shot('map-drawn');
  await key('Meta+5');
  await deck.locator('.pl-lift').first().waitFor();
  await showLibrary();
  await page.evaluate(() => window.__studioTest.mix.setHands({ fader: .5 }));
  await ink.click();
  await page.waitForTimeout(500);
  await playable(deck.locator('.pl-lift'), 8);
  await shot('loaded');
  await playable(deck.locator('.mx-add'),1);
  await key('Meta+z');
  await page.getByText('Replace 1 · In mix', { exact: true }).waitFor();
  await page.evaluate(() => window.__studioTest.mix.setHands({ fader: 0 }));
  await page.getByText('Load → 2 · Off air', { exact: true }).waitFor();
  await page.evaluate(() => window.__studioTest.mix.setHands({ fader: .5 }));
  await ink.click();
  for (const [w,h] of [[1512,900],[1180,740],[960,640],[1280,720]]) {
    await size(w,h);
    for (const expanded of [false,true]) {
      if (expanded) await showLibrary();
      await shot('mix-'+w+'-'+expanded); await playable(page.locator('.pl-lift'), 15);
      await playable(page.locator('.pl-fx .pl-hit'), 15);
      await playable(page.locator('.pl-master'), 8);
      await playable(page.locator('.tb-blackout'), 1);
    }
  }
  const pad = deck.locator('.pl-lift').first(), box = await pad.boundingBox();
  const value = await pad.getAttribute('aria-valuenow');
  await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
  await page.mouse.down(); await page.mouse.move(box.x + box.width/2, box.y - 12, {steps:6}); await page.mouse.up();
  assert.notEqual(await pad.getAttribute('aria-valuenow'), value);
  await button('App colours').click(); await button('Daylight').click(); await key('Escape');
  await shot('daylight');
  await button('App colours').click(); await button('Ember').click(); await key('Escape');
  await key('Meta+4'); await button('Add scene').click(); await ink.click();
  await button('Zone 1 needs a place').waitFor();
  await shot('routing');
  await size(960,640);
  await playable(page.locator('.pf-scene'),1);
  await playable(page.locator('.pf-master-strip'),1);
  await shot('perform');
  await showLibrary();
  await shot('perform-open');
  await playable(page.locator('.pf-scene'),1);
  await playable(page.locator('.pf-master-strip'),1);
  await page.locator('.pf-main').evaluate(el => el.scrollLeft = 110);
  await page.waitForTimeout(150);
  const right = async selector => page.locator(selector).evaluate(e => e.getBoundingClientRect().right);
  assert.ok(Math.abs(await right('.pf-scene') - await right('.pf-master-strip')) < 2);
  await button('Zone 1 needs a place').click();
  await page.getByRole('menuitem', {name:'Shape 1', exact:true}).click();
  await button('Zone 1 needs a place').waitFor({state:'hidden'});
  await button('Start show').click(); await page.locator('.pf-scene').click();
  await shot('queue');
  assert.deepEqual(r.errors, []);
  console.log('PASS compact layout, eight effects, live destinations, routing and launch access');
} finally { await r.app.close(); }
