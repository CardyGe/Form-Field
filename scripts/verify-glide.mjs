/** Devices of the rack slide open and shut: edges stay together on the way, a press halfway turns it round, and nothing else slides. node scripts/verify-glide.mjs */
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

const r = await openRack('glide', { motion: true }), { page } = r; let failed = false;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed = true; await r.shot('fail').catch(() => {}); console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); } };
const dev = id => page.locator(`#device-rack [data-device="${id}"]`);
/** Does something, then reads every device's edges on each frame. `then`: something more after so many milliseconds. */
const film = (press, ms = 420, then) => page.evaluate(async ({ press, ms, then }) => {
  const rack = document.querySelector('#device-rack'), frames = [], act = s => s && document.querySelector(s).click(), start = performance.now(),
    seen = () => { const e = document.querySelector('[data-device="src"] .rl-col:first-child'); let o = 1; for (let p = e; p && p !== rack; p = p.parentElement) o *= +getComputedStyle(p).opacity; return e ? o : -1; }, rows = () => [...document.querySelectorAll('[data-device="src"] .rl-col:first-child .rl-row, [data-device="src"] .rl-col:first-child .rl-pair')].map(e => Math.round(e.getBoundingClientRect().top)).join(), first = rows(); let second = false; act(press);
  for (let last = start; ;) { const now = await new Promise(requestAnimationFrame); if (then && !second && now - start > then.at) { second = true; act(then.press); }
    frames.push({ at: now - start, gap: now - last, high: rack.offsetHeight, w: Object.fromEntries([...rack.querySelectorAll('[data-device]')].map(e => [e.dataset.device, e.getBoundingClientRect().width])), right: rack.lastElementChild.getBoundingClientRect().right, body: document.querySelector('[data-device="src"] .rl-body')?.children.length ?? 0,
      rows: rows(), seen: seen() }); last = now; if (now - start > ms) { frames[0].first = first; return frames; } } }, { press, ms, then });
const jump = (f, id) => Math.max(...f.slice(1).map((x, i) => Math.abs(x.w[id] - f[i].w[id]) / Math.max(1, x.gap / 16.7)));
const slid = (f, id) => { const from = f[0].w[id], to = f.at(-1).w[id], between = f.filter(x => Math.abs(x.w[id] - from) > 3 && Math.abs(x.w[id] - to) > 3).length, drawn = f.filter(x => x.at < 220).length; return { from, to, between, ok: between >= Math.max(3, drawn * .4) }; };
/** Its settings fade: on some frames they are neither there nor gone. */
const fades = f => f.filter(x => x.seen > .05 && x.seen < .95).length >= 2;
const steady = f => Math.max(...f.map(x => x.right)) - Math.min(...f.map(x => x.right));
const name = '[data-device="src"] .rk-name', more = id => `[data-device="${id}"] .rk-more`;
try {
  await r.size(1512, 900); await r.look('cathedral', ['mirror', 'neon', 'glow', 'vhs', 'chrome']); await page.waitForTimeout(900);
  await check('folding the instrument slides it shut with its settings on it, and the right edge stands still', async () => {
    const f = await film(name); const s = slid(f, 'src'); assert.ok(s.from > 400 && s.to === 28 && s.ok, JSON.stringify(s)); assert.ok(f[2].body > 0, 'its settings are gone at once'); assert.equal(f.at(-1).body, 0); assert.ok(fades(f), 'its settings go at once'); assert.ok(f[0].first.includes(',')); assert.deepEqual([...new Set(f.map(x => x.rows).filter(Boolean))], [f[0].first], 'its rows moved'); assert.ok(steady(f) < 1.5, `the edge moved ${steady(f)}`);
  });
  await check('opening it slides too', async () => { const f = await film(name); const s = slid(f, 'src'); assert.ok(s.from < 200 && s.to > 400 && s.ok, JSON.stringify(s)); assert.ok(steady(f) < 1.5, `the edge moved ${steady(f)}`); });
  await check('everything of the instrument, and back', async () => { for (let i = 0; i < 2; i++) { const f = await film(more('src')); assert.ok(slid(f, 'src').ok, JSON.stringify(slid(f, 'src'))); assert.ok(steady(f) < 1.5, `the edge moved ${steady(f)}`); } });
  await check('folding it with everything open fades as well', async () => { await page.locator(more('src')).click(); await page.waitForTimeout(600); const f = await film(name); assert.ok(slid(f, 'src').ok); assert.ok(fades(f), 'its settings go at once'); await page.waitForTimeout(300); await page.locator(name).click(); await page.waitForTimeout(600); if (await dev('src').evaluate(e => e.classList.contains('wide'))) { await page.locator(more('src')).click(); await page.waitForTimeout(600); } });
  await check('a press halfway turns it round from where it is', async () => { const f = await film(name, 600, { at: 90, press: name }); assert.ok(f.at(-1).w.src > 400); assert.ok(Math.min(...f.map(x => x.w.src)) > 28, 'it went all the way first'); assert.ok(jump(f, 'src') < 160, `${jump(f, 'src')} px in one frame`); });
  await check('another layer and another window size take their places at once', async () => {
    await r.look('agate', ['mirror']); await page.waitForTimeout(40); const now = (await dev('src').boundingBox()).width; await page.waitForTimeout(400); assert.equal((await dev('src').boundingBox()).width, now);
    await page.waitForTimeout(400); await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(50); const small = (await dev('src').boundingBox()).width; await page.waitForTimeout(400); assert.equal((await dev('src').boundingBox()).width, small);
  });
  await check('the rack grows smoothly for a large instrument, the dials and the other rails slide away, and all of it comes back', async () => {
    await r.look('orbital', ['mirror', 'glow', 'vhs', 'neon', 'led', 'crt']); await page.waitForTimeout(900); const rack = page.locator('#device-rack'), was = (await rack.boundingBox()).height;
    for (const grows of [true, false]) { const f = await film(more('src')), h = f.map(x => x.high), end = (await rack.boundingBox()).height;
      assert.ok(slid(f, 'src').ok, JSON.stringify(slid(f, 'src'))); assert.ok(steady(f) < 1.5, `the edge moved ${steady(f)}`); assert.ok(grows ? end > was : end === was, `${was} to ${end}`); assert.ok(h.filter(x => Math.abs(x - h[0]) > 3 && Math.abs(x - end) > 3).length >= 3, `it jumped: ${h}`); await page.waitForTimeout(500); }
  });
  // A heavy picture drops frames by itself, so sliding is held against the same picture with nothing moving.
  await check('the panels of Camera and Map slide as well, and nothing in them moves up, down or sideways on the way', async () => {
    const strip = (id, n) => page.locator('#device-rack').screenshot({ path: `${r.out}/${id}-${n}.png` });
    const slide = async id => { const press = `[data-device="${id}"] .rk-name`; if (await dev(id).evaluate(e => e.classList.contains('strip'))) { await page.locator(press).click(); await page.waitForTimeout(700); }
      for (const way of ['folds', 'opens']) { const f = await page.evaluate(async ({ id, press }) => { const el = document.querySelector(`[data-device="${id}"]`), at = () => { const x = el.getBoundingClientRect().left; return [...el.querySelectorAll('.rl-body :is(h3, h4, label, .live-control, .map-field, button)')].filter(e => e.offsetWidth).map(e => { const b = e.getBoundingClientRect(); return `${Math.round(b.left - x)},${Math.round(b.top)}`; }).join(' '); };
          const before = at(), all = [], start = performance.now(); document.querySelector(press).click(); for (let now = start; now - start < 420;) { now = await new Promise(requestAnimationFrame); let o = 1; for (let p = el.querySelector('.rl-panel'); p && p !== el; p = p.parentElement) o *= +getComputedStyle(p).opacity; all.push({ seen: el.querySelector('.rl-panel') ? o : -1, at: now - start, w: { x: el.getBoundingClientRect().width }, places: at() }); } return { all, before }; }, { id, press });
        const s = slid(f.all, 'x'), places = [...new Set(f.all.map(x => x.places).filter(Boolean))]; assert.ok(s.ok && Math.abs(s.from - s.to) > 60, `${id} ${way}: ${JSON.stringify(s)}`);
        if (way === 'folds') { assert.ok(f.before, `${id} is empty`); assert.ok(fades(f.all), `${id}: its settings go at once`); assert.deepEqual(places, [f.before], `${id}: its settings moved while it folded`); } else assert.equal(places.length, 1, `${id}: its settings moved while it opened`); await page.waitForTimeout(500); }
      // One picture halfway, to look at.
      await page.evaluate(p => document.querySelector(p).click(), press); await page.waitForTimeout(20); await page.evaluate(() => document.getAnimations().filter(a => a.transitionProperty).forEach(a => { a.pause(); a.currentTime = 70; })); await strip(id, 'half'); await page.evaluate(() => document.getAnimations().filter(a => a.transitionProperty).forEach(a => a.finish())); await page.waitForTimeout(500); await page.locator(press).click(); await page.waitForTimeout(500); };
    const go = async tab => { await page.locator('.tb-tabs').getByRole('button', { name: tab }).click(); await page.waitForTimeout(1200); };
    await r.size(1512, 900); await go('Camera'); await slide('source'); await slide('output');
    await go('Map'); await page.getByRole('button', { name: 'Rectangle', exact: true }).click(); const b = await page.getByLabel('Stage', { exact: true }).boundingBox(); await page.mouse.move(b.x + b.width * .25, b.y + b.height * .25); await page.mouse.down(); await page.mouse.move(b.x + b.width * .7, b.y + b.height * .7, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(900);
    await slide('plays'); await slide('shape'); await go('Create');
  });
  await check('it is as fluid as the same picture at rest', async () => {
    await r.size(1512, 900); await r.look('cathedral', ['mirror', 'neon', 'glow', 'vhs', 'chrome']); await page.waitForTimeout(1200); const rest = [], slide = [];
    for (let i = 0; i < 4; i++) { rest.push(...(await film(null, 260)).slice(1)); await page.waitForTimeout(150); slide.push(...(await film(name, 260)).slice(1)); await page.waitForTimeout(250); }
    const mean = f => f.reduce((n, x) => n + x.gap, 0) / f.length, worst = f => Math.max(...f.map(x => x.gap)); console.log(`      a frame: at rest ${mean(rest).toFixed(1)} (worst ${worst(rest).toFixed(0)}), sliding ${mean(slide).toFixed(1)} (worst ${worst(slide).toFixed(0)}) ms`);
    assert.ok(mean(slide) < mean(rest) + 5, 'sliding costs frames'); assert.ok(worst(slide) < Math.max(60, worst(rest) * 1.5), 'it stalls');
  });
  await check('none of it when the Mac asks for less motion', async () => { await r.size(1512, 900); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(600); const f = await film(name, 200); assert.equal(f[1].w.src, 28); assert.equal(f[1].body, 0); });
  assert.deepEqual(r.errors, []);
} finally { await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 3000))]); console.log(failed ? 'GLIDE CHECK FAILED' : 'Glide check passed'); process.exit(failed ? 1 : 0); }
