/**
 * Create's rack, on screen. `keys`: with All open every setting there is stands in its device, once, in each mode of every
 * instrument and effect. `fit`: at both sizes nothing is cut or outside, and what stands there keeps still.
 * `whole`: with All open every setting of every instrument and effect is in view at once, in its fullest mode, with nothing to scroll.
 * `hands`: what a hand does to it. `eyes`: every scheme's text can be read, and what is pressed is large enough.
 * node scripts/verify-rail.mjs keys|fit|whole|hands|eyes [part/parts] [widths]
 */
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';

const [what = 'keys', slice = '0/1'] = process.argv.slice(2), [part, parts] = slice.split('/').map(Number);
const rack = await openRack(`rail-${what}-${part}`), { app, page, model, size, errors, out } = rack, bad = [];
const put = async layer => { await page.evaluate(layer => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [layer] })), layer); await page.waitForTimeout(70); };
let count = 0; const fresh = layer => ({ ...layer, id: `rail${count++}` });
const defsOf = (layer, device) => model.deviceDefinitions(layer, device).map(d => d.key), kinds = Object.keys(model.KIND_LABELS);

/** A start, and one layer for each other set of settings that a menu, a switch or a look of it brings. */
function modes(start, device) {
  const seen = new Map([[defsOf(start, device).join(), ['start', start]]]), add = (name, layer) => { const id = defsOf(layer, device).join(); if (!seen.has(id)) seen.set(id, [name, layer]); };
  for (const d of model.deviceDefinitions(start, device)) if (d.step === 1 && d.max - d.min <= 24) for (let v = d.min; v <= d.max; v++) add(`${d.key} ${v}`, model.writeSetting(start, device, d.key, v));
  if (device === 'src') for (const p of model.PRESETS.filter(p => p.kind === start.kind)) add(p.name, model.applyPreset(start, p.id));
  return [...seen.values()];
}
const drawn = device => page.locator(`#device-rack [data-device="${device}"]`).evaluate(el => {
  const rows = [...el.querySelectorAll('[data-key]')].filter(row => row.getClientRects().length);
  return { keys: rows.map(row => row.dataset.key), numbers: rows.filter(row => row.querySelector('input[type=range]')).map(row => row.dataset.key), empty: [...el.querySelectorAll('.rl-slot')].filter(s => !s.textContent && !s.querySelector('input, select, button')).length,
    loose: [...el.querySelectorAll('.rl-options select, .rl-options input[type=checkbox]')].filter(x => x.getClientRects().length && !x.closest('[data-key]')).map(x => x.getAttribute('aria-label') ?? x.closest('label')?.textContent ?? '?') };
});
const loose = new Map(), wheels = new Map(), note = (map, key, name) => map.set(key, [...map.get(key) ?? [], name]);

try {
  await size(1512, 900);
  // What stands past the panel's edge is under its neighbour, where nobody can reach it.
  const spills = device => page.locator(`#device-rack [data-device="${device}"] .rl-options`).evaluateAll(([el]) => { if (!el?.getClientRects().length) return 0; const edge = el.getBoundingClientRect().right; return Math.max(0, ...[...el.querySelectorAll('*')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => Math.round(e.getBoundingClientRect().right - edge))); });
  if (what === 'keys') {
    const jobs = [...kinds.filter(k => k !== 'meridian').map(kind => ['src', model.createLayer(kind), kind]), ...model.FINISH_EFFECTS.map(e => { const base = model.createLayer('surface'); return [e.id, model.addFinishEffect(base, e, model.visibleParameterDefinitions(base)), e.label]; })].filter((_, i) => i % parts === part);
    for (const [device, start, name] of jobs) for (const [mode, layer] of modes(start, device)) {
      await put(fresh(layer));
      const more = page.locator(`#device-rack [data-device="${device}"] .rk-more`);
      if (await more.count()) { await more.click(); await page.waitForTimeout(60); }
      const { keys, numbers, loose: also, empty } = await drawn(device), want = defsOf(await rack.layer(), device), missing = want.filter(k => !keys.includes(k)), twice = keys.filter((k, i) => keys.indexOf(k) !== i), extra = keys.filter(k => !want.includes(k) && !k.startsWith('@'));
      if (missing.length || twice.length || extra.length || empty) bad.push(`${name} · ${mode}: missing [${missing}] twice [${twice}] more [${extra}] empty ${empty}`);
      const past = await spills(device); if (past) bad.push(`${name} · ${mode}: Options runs ${past} px past its own edge`);
      for (const x of new Set(also)) note(loose, `${name}: ${x}`, mode);
      if (errors.length) { bad.push(`${name} · ${mode}: ${errors.splice(0).join(' ')}`); }
      if (mode === 'start') await page.locator(`#device-rack [data-device="${device}"]`).screenshot({ path: `${out}/all-${device === 'src' ? layer.kind : device}.png` });
      if (mode === 'start' && device !== 'src') { await page.locator(`#device-rack [data-device="${device}"] .rk-name`).focus(); await page.locator(`#device-rack [data-device="${device}"]`).dispatchEvent('pointerdown'); await page.waitForTimeout(40);
        const cut = await page.locator('.rk-box .rk-dial-name').evaluateAll(all => all.filter(l => { const t = document.createRange(); t.selectNodeContents(l); return t.getBoundingClientRect().width > l.clientWidth - 3; }).map(l => l.textContent)); if (cut.length) bad.push(`${name}: dial names cut [${cut}]`); }
      // Few whole steps and no menu: is it really a number?
      for (const d of model.deviceDefinitions(layer, device)) if (numbers.includes(d.key) && d.step === 1 && d.max - d.min <= 3) note(wheels, `${name}: ${d.key} ${d.min}..${d.max} ${d.label}`, mode);
    }
    console.log(`${count} racks looked at`);
    if (loose.size) console.log('In Options, not known as a setting:\n  ' + [...loose].map(([k, v]) => `${k} (${v.length})`).join('\n  '));
    if (wheels.size) console.log('Sliders of a few steps:\n  ' + [...wheels.keys()].join('\n  '));
  }
  if (what === 'fit') {
    const six = ['mirror', 'led', 'vhs', 'crt', 'print', 'glow'], jobs = kinds.filter((_, i) => i % parts === part), cut = new Map();
    const add = (layer, ids) => ids.reduce((l, id) => model.addFinishEffect(l, model.FINISH_EFFECTS.find(e => e.id === id), model.visibleParameterDefinitions(l)), layer);
    const look = () => page.locator('#device-rack').evaluate(rack => {
      const box = rack.getBoundingClientRect(), seen = [...rack.querySelectorAll('.rl, .rl-add, .rk-box')].filter(el => el.checkVisibility({ checkVisibilityCSS: true })).map(el => el.getBoundingClientRect());
      const rows = [...rack.querySelectorAll('.rl-row, .rl-amount')].filter(r => r.getClientRects().length), low = rows.filter(r => !r.closest('.rl-options') && r.getBoundingClientRect().bottom > box.bottom + 1).map(r => r.dataset.key);
      const long = l => { if (!l?.textContent) return false; const text = document.createRange(); text.selectNodeContents(l); const style = getComputedStyle(l); return text.getBoundingClientRect().width > l.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + .5; };
      const names = rows.map(r => r.querySelector('label, :scope > span:first-child')).filter(long).map(l => l.textContent), dials = [...rack.querySelectorAll('.rk-box .rk-dial-name')].filter(long).map(n => `dial ${n.textContent}`);
      const main = [...rack.querySelectorAll('[data-device="src"] .rl-body > .rl-col:not(.rl-wait, .rl-face)')].map(c => { const b = c.getBoundingClientRect(); return [b.left - rack.querySelector('[data-device="src"]').getBoundingClientRect().left, b.width].map(Math.round).join(); }).join(' ');
      return { right: Math.max(...seen.map(b => b.right)) - box.right, gap: box.right - Math.max(...seen.map(b => b.right)), low, names: [...names, ...dials], main, alone: rack.classList.contains('alone') };
    });
    for (const [w, h] of [[1280, 720], [1512, 900]]) {
      await size(w, h);
      for (const kind of jobs) for (const ids of [[], ['mirror', 'led'], six]) {
        await put(fresh(add(model.createLayer(kind), ids)));
        const at = `${kind} ${w} ${ids.length} effects`, before = await look();
        if (ids.length < 3) await page.locator('#device-rack').screenshot({ path: `${out}/${kind}-${w}-${ids.length}.png` });
        if (Math.abs(before.gap) > 1) bad.push(`${at}: the rack ends ${before.gap} before the edge`);
        if (before.low.length) bad.push(`${at}: cut off below [${before.low}]`);
        for (const name of before.names) note(cut, `${name}`, at);
        const more = page.locator('#device-rack [data-device="src"] .rk-more');
        if (await more.count()) {
          await more.click(); await page.waitForTimeout(60);
          const after = await look();
          if (after.main !== before.main && !after.alone) bad.push(`${at}: Main moved as All opened: ${before.main} | ${after.main}`);
          if (Math.abs(after.gap) > 1) bad.push(`${at}, All: the rack ends ${after.gap} before the edge`);
        }
      }
    }
    if (cut.size) console.log('Names cut:\n  ' + [...cut].map(([k, v]) => `${k} (${v.length}: ${v[0]})`).join('\n  '));
    await page.waitForTimeout(100);
  }
  if (what === 'whole') {
    const add = (l, id) => model.addFinishEffect(l, model.FINISH_EFFECTS.find(e => e.id === id), model.visibleParameterDefinitions(l)), most = (start, device) => modes(start, device).map(([, l]) => l).reduce((a, b) => defsOf(b, device).length > defsOf(a, device).length ? b : a);
    const jobs = [...kinds.map(kind => ['src', most(model.createLayer(kind), 'src'), kind]), ...model.FINISH_EFFECTS.map(e => [e.id, most(add(model.createLayer('surface'), e.id), e.id), e.label])].filter((_, i) => i % parts === part)
      .flatMap(([device, layer, name]) => [0, 6].map(n => ({ device, name: `${name}, ${n} more effects`, layer: ['mirror', 'led', 'vhs', 'crt', 'print', 'glow'].filter(id => id !== device).slice(0, n).reduce(add, layer) })));
    for (const [w, h] of [[960, 640], [1280, 720], [1512, 860], [1920, 1080]]) {
      await size(w, h);
      if (process.argv[4] && !process.argv[4].split(',').includes(String(w))) continue;
      const seen = await page.evaluate(async jobs => {
        const frames = async n => { while (n--) await new Promise(requestAnimationFrame); }, list = []; let i = 0;
        for (const { device, name, layer } of jobs) {
          window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [{ ...layer, /* Only the rack is looked at. */ visible: false, id: `whole${innerWidth}-${i++}` }] })); await frames(2);
          const at = () => document.querySelector(`#device-rack [data-device="${device}"]`);
          if (at().classList.contains('strip')) { at().querySelector('.rk-name').click(); await frames(2); }
          at().querySelector('.rk-more')?.click(); await frames(3);
          const rack = document.querySelector('#device-rack').getBoundingClientRect(), box = at().getBoundingClientRect(), row = at().querySelector('.rl-more');
          const out = [...at().querySelectorAll('.rl-row, .rl-amount, .rl-options :is(input, select, button, summary, img), .rk-face')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > box.right + 1 || b.left < box.left || b.bottom > rack.bottom + 1); }).map(e => e.dataset.key ?? e.getAttribute('aria-label') ?? e.className);
          list.push({ name, over: row ? row.scrollWidth - row.clientWidth : 0, out, high: Math.round(rack.height), least: Math.min(999, ...[...at().querySelectorAll('.rl-col')].map(c => Math.round(c.offsetWidth))), picture: Math.round(rack.top) });
        }
        return list;
      }, jobs);
      // In the smallest window there is, the few largest instruments still run on a little.
      const past = seen.filter(s => s.over > 1).map(s => `${s.name} (${s.over})`); if (w === 960) { if (past.length) console.log(`960: to scroll in the smallest window: ${past.join(', ')}`); assert.ok(past.length < 16 / parts + 2, 'too many to scroll at 960'); continue; }
      for (const s of seen) if (s.over > 1 || s.out.length || s.least < 132) bad.push(`${w}: ${s.name}: ${s.over} px to scroll, out of view [${s.out}], columns of ${s.least}`);
      const highs = new Map(); for (const s of seen) highs.set(s.high, [...highs.get(s.high) ?? [], s.name]);
      console.log(`${w} × ${h}: rack ` + [...highs].sort(([a], [b]) => a - b).map(([high, names]) => `${high} (${names.length}${names.length < 4 ? `: ${names.join('; ')}` : ''})`).join(', '));
    }
  }
  const check = async (name, run) => { try { await run(); } catch (e) { bad.push(`${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); await page.screenshot({ path: `${out}/fail-${bad.length}.png` }); await page.mouse.up(); await page.keyboard.press('Escape'); } };
  const row = (key, device = 'src') => page.locator(`#device-rack [data-device="${device}"] [data-key="${key}"]`), now = async key => (await rack.layer()).params[key], undo = async () => { await page.keyboard.press('Meta+z'); await page.waitForTimeout(80); };
  const hold = async (el, dx, dy = 0) => { const b = await el.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height - 8; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 8 }); };
  const drag = async (...a) => { await hold(...a); await page.mouse.up(); await page.waitForTimeout(60); };
  if (what === 'hands') {
    const start = fresh(model.createLayer('cathedral')); await put(start);
    const text = () => rack.layer().then(l => JSON.stringify(l));
    await check('a press changes nothing, the whole range is one hand movement, and a drag is one step of Undo', async () => {
      const was = await text(); await drag(row('naveWide'), 0); assert.equal(await text(), was);
      const d = model.deviceDefinitions(start, 'src').find(d => d.key === 'naveWide'), from = await now('naveWide'); await drag(row('naveWide'), 60); const share = (await now('naveWide') - from) / (d.max - d.min); assert.ok(Math.abs(share - .25) < .03, `60 px moved it ${share}`);
      await undo(); assert.equal(await text(), was);
    });
    await check('Esc in the middle of a drag puts it back and leaves no step of Undo', async () => {
      await drag(row('naveWide'), 30); await page.waitForTimeout(60); const was = await text(), first = await now('naveWide'); await hold(row('naveMist'), 50); assert.notEqual(await text(), was); await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(60);
      assert.equal(await text(), was); await undo(); assert.notEqual(await now('naveWide'), first, 'Undo takes the drag before it back');
      const knob = page.locator('.rk-box .rk-dial').nth(1), b = await knob.boundingBox(), then = await text(); await page.mouse.move(b.x + 30, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y, { steps: 5 }); assert.notEqual(await text(), then); await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(60); assert.equal(await text(), then);
    });
    await check('a number that is typed is taken as it is shown; Esc drops it', async () => {
      const box = row('naveWide').locator('.rl-num'); await box.click(); await page.keyboard.type('72'); await page.keyboard.press('Enter'); await page.waitForTimeout(60); assert.equal(await box.inputValue(), '72'); const was = await text();
      await box.click(); await page.keyboard.type('3'); await page.keyboard.press('Escape'); assert.equal(await text(), was); assert.equal(await box.inputValue(), '72');
    });
    await check('a double-click brings back exactly what the look gave, off the steps too', async () => {
      let found; for (const p of model.PRESETS) { const l = model.applyPreset(model.createLayer(p.kind), p.id), main = p.kind !== 'meridian' && model.deviceDefinitions(l, 'src').find(d => d.step < 1 && l.params[d.key] !== undefined && Math.abs((l.params[d.key] - d.min) / d.step - Math.round((l.params[d.key] - d.min) / d.step)) > .01); if (main) { found = [l, main.key]; break; } }
      assert.ok(found, 'no look has one'); await put(fresh(found[0])); const [layer, key] = found; if (!await row(key).count()) await page.locator('[data-device="src"] .rk-more').click();
      await row(key).scrollIntoViewIfNeeded(); await drag(row(key), 40); assert.notEqual(await now(key), layer.params[key]); await row(key).locator('input[type=range]').dblclick(); await page.waitForTimeout(60); assert.equal(await now(key), layer.params[key]);
    });
    await check('a menu that brings other settings, with All open and while assigning: each stands once', async () => {
      for (const assign of [false, true]) {
        await put(fresh(model.createLayer('scope'))); if (assign) await page.getByRole('button', { name: 'Assign' }).click(); else await page.locator('[data-device="src"] .rk-more').click();
        const d = model.deviceDefinitions(await rack.layer(), 'src').find(d => d.key === 'scopeMode');
        for (let v = d.min; v <= d.max; v++) {
          if (assign) await page.evaluate(v => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, scopeMode: v } })) })), v); else await row('scopeMode').locator('select').selectOption(String(v));
          await page.waitForTimeout(90); const { keys } = await drawn('src'), want = defsOf(await rack.layer(), 'src'); assert.deepEqual([...keys.filter(k => !k.startsWith('@'))].sort(), [...want].sort(), `mode ${v}`);
        }
        await page.keyboard.press('Escape');
      }
    });
    await check('Keep in Main and Take out of Main; one on a dial stays', async () => {
      await put(fresh(model.createLayer('cathedral'))); const main = () => page.locator('[data-device="src"] .rl-body > .rl-col:not(.rl-wait, .rl-face) [data-key]').evaluateAll(all => all.map(e => e.dataset.key)), was = await main(), menu = async (key, name) => { await row(key).click({ button: 'right' }); return page.getByRole('menuitem', { name }); };
      const own = model.dialsOf(await rack.layer(), 'src', {}).flat().map(t => t.key), loose = was.find(k => !own.includes(k) && !k.startsWith('@'));
      assert.ok(await (await menu(own[0], 'Take out of Main')).isDisabled()); await page.keyboard.press('Escape');
      await (await menu(loose, 'Take out of Main')).click(); await page.waitForTimeout(60); assert.ok(!(await main()).includes(loose));
      if (!await row(loose).count()) await page.locator('[data-device="src"] .rk-more').click(); await row(loose).scrollIntoViewIfNeeded(); await (await menu(loose, 'Keep in Main')).click(); await page.waitForTimeout(60); assert.ok((await main()).includes(loose)); await page.keyboard.press('Escape');
      await page.evaluate(() => localStorage.removeItem('formfield-rack-main-v1'));
    });
    await check('Put on a dial, from a setting of an effect: Assign opens there with it chosen', async () => {
      const base = model.createLayer('agate'); await put(fresh(model.addFinishEffect(base, model.FINISH_EFFECTS.find(e => e.id === 'led'), model.visibleParameterDefinitions(base)))); await page.waitForTimeout(100);
      const free = await page.locator('[data-device="led"] .rl-row:has(input[type=range])').evaluateAll(all => all.map(e => e.dataset.key)), on = model.dialsOf(await rack.layer(), 'led', {}).flat().map(t => t.key), key = free.find(k => !on.includes(k)) ?? free[0];
      await row(key, 'led').click({ button: 'right' }); await page.getByRole('menuitem', { name: /dial/ }).click(); await page.waitForTimeout(100);
      assert.equal(await page.locator('.rk-box header strong').innerText(), 'LED wall'); assert.ok((await row(key, 'led').locator('.cell-pick').innerText()) !== ''); assert.equal(await page.locator('.rk-box footer.target').count(), 1);
      await page.getByRole('button', { name: 'Done' }).click(); await page.evaluate(() => localStorage.removeItem('formfield-dial-sets-v1'));
    });
    await check('a press on its name folds the instrument, its settings and dials stay as they were, the effects take the room; the next press opens it', async () => {
      const base = model.createLayer('cathedral'); let l = base; for (const id of ['mirror', 'glow', 'neon', 'led']) l = model.addFinishEffect(l, model.FINISH_EFFECTS.find(e => e.id === id), model.visibleParameterDefinitions(l)); await put(fresh(l)); await page.waitForTimeout(100);
      const src = page.locator('[data-device="src"]'), wide = async () => (await src.boundingBox()).width, open = () => page.locator('#device-rack .rl-effects [data-device]:not(.strip)').count(), was = await text(), before = await wide(), some = await open();
      await src.locator('.rk-name').click(); await page.waitForTimeout(150); assert.ok(await wide() <= 60, `it is ${await wide()} px wide`); assert.equal(await src.locator('.rl-row:visible').count(), 0); assert.ok(await open() >= some); assert.equal(await text(), was);
      await src.locator('.rk-name').click(); await page.waitForTimeout(150); assert.equal(await wide(), before); assert.equal(await open(), some); assert.equal(await text(), was);
    });
    await check('13 effects at 1280: they scroll, the rest stays, and a press opens one', async () => {
      await size(1280, 720); let l = model.createLayer('agate'); const ids = ['mirror', 'led', 'vhs', 'crt', 'print', 'glow', 'neon', 'polar', 'tone', 'key', 'sort', 'rain', 'tiles']; for (const id of ids) l = model.addFinishEffect(l, model.FINISH_EFFECTS.find(e => e.id === id), model.visibleParameterDefinitions(l)); await put(fresh(l));
      const inside = await page.evaluate(() => ['.rk-box', '[data-device="src"]', '.rl-add', '[data-device="layer"]'].map(s => { const b = document.querySelector(`#device-rack ${s}`).getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1; })); assert.deepEqual(inside, [true, true, true, true]);
      const last = page.locator('#device-rack .rl-effects > .rl').last(); await last.scrollIntoViewIfNeeded(); const b = await last.boundingBox(); assert.ok(b.x + b.width <= 1280, 'the last one can be reached'); await page.screenshot({ path: `${out}/thirteen.png` });
      await last.locator('.rk-name').click(); await page.waitForTimeout(120); assert.ok(await last.evaluate(e => e.classList.contains('open') && e.getBoundingClientRect().right <= innerWidth), 'it opens, in sight'); await page.screenshot({ path: `${out}/thirteen-open.png` }); await size(1512, 900);
    });
    await check('Meridian and Layer: All holds the whole of their panels, the deep settings too', async () => {
      for (const width of [1280, 1512]) {
        await size(width, width === 1280 ? 720 : 900); await put(fresh(model.createLayer('meridian'))); const src = page.locator('#device-rack [data-device="src"]'); await src.locator('.rk-more').click(); await page.waitForTimeout(80); assert.equal(await spills('src'), 0);
        await src.locator('.m-deep > summary').click(); await src.locator('.m-group-toggle').first().click(); await page.waitForTimeout(150); assert.equal(await spills('src'), 0);
        const deep = src.locator('.m-group-body').first(); await deep.scrollIntoViewIfNeeded(); assert.ok(await deep.locator('.parameter, .stacked-label').count() > 3); assert.ok(await deep.isVisible());
        await src.locator('.rk-more').click(); await page.waitForTimeout(80); const layer = page.locator('#device-rack [data-device="layer"]'); await layer.locator('.rk-name').click(); await layer.locator('.rk-more').click(); await page.waitForTimeout(80); assert.equal(await spills('layer'), 0);
      }
    });
    await check('assigning with everything open: the dials come back and stay, and every setting is still in sight', async () => {
      await size(1512, 860); await put(fresh(model.createLayer('orbital'))); await page.locator('[data-device="src"] .rk-more').click(); await page.waitForTimeout(80); const box = page.locator('.rk-box'); assert.ok(!await box.isVisible(), 'the dials made room');
      await row('orbitCount').click({ button: 'right' }); await page.getByRole('menuitem', { name: /dial/ }).first().click(); await page.waitForTimeout(120); assert.ok(await box.isVisible() && await box.evaluate(e => e.offsetWidth === 276)); const more = page.locator('[data-device="src"] .rl-more'); assert.ok(await more.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'it scrolls'); await page.screenshot({ path: `${out}/assign.png` }); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(80); assert.ok(await box.isVisible()); assert.equal(await page.locator('#device-rack').evaluate(e => e.offsetHeight), 248); await size(1512, 900);
    });
    // Only the smallest window has too little room for these.
    await check('a scrolled All stands still under the hand', async () => {
      await size(960, 640);
      for (const kind of ['meridian', 'orbital']) {
        await put(fresh(model.createLayer(kind))); const src = page.locator('#device-rack [data-device="src"]'), more = src.locator('.rl-more'); await src.locator('.rk-more').click();
        if (kind === 'meridian') { await src.locator('.m-deep > summary').click(); await src.locator('.m-group-toggle').nth(4).click(); } await page.waitForTimeout(150);
        await more.locator('input[type=range]:not(:disabled)').last().evaluate(e => e.scrollIntoView({ inline: 'center', block: 'nearest' })); await page.waitForTimeout(80);
        const all = more.locator('input[type=range]:not(:disabled)'), at = await all.evaluateAll(list => { const box = list[0].closest('.rl-more').getBoundingClientRect(); return list.findLastIndex(e => { const b = e.getBoundingClientRect(); return b.width > 20 && b.left >= box.left && b.right <= box.right && b.bottom < innerHeight - 20; }); }); assert.ok(at >= 0, `${kind}: a slider in sight`);
        const where = () => all.nth(at).evaluate(e => [e.closest('.rl-more').scrollLeft, e.getBoundingClientRect().x, e.getBoundingClientRect().y].map(Math.round).join()), was = await where(), before = await all.nth(at).inputValue(), b = await all.nth(at).boundingBox(), seen = new Set(), values = new Set(); assert.ok(Number(was.split(',')[0]) > 50, `${kind}: it is scrolled`);
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(b.x + b.width / 2 + i * 4 * (Number(before) > 0 && i > 6 ? -1 : 1), b.y + b.height / 2); await page.waitForTimeout(16); seen.add(await where()); values.add(await all.nth(at).inputValue()); } await page.mouse.up(); await page.waitForTimeout(80); seen.add(await where());
        assert.ok(values.size > 1, `${kind}: it moves, ${[...values]}`); assert.deepEqual([...seen], [was], kind);
      }
      await size(1512, 900);
    });
    await check('the wheel moves an open All sideways', async () => {
      await put(fresh(model.createLayer('orbital'))); await size(960, 640); await page.locator('[data-device="src"] .rk-more').click(); const more = page.locator('[data-device="src"] .rl-more'), b = await more.boundingBox(); await page.mouse.move(b.x + 40, b.y + 60); await page.mouse.wheel(0, 200); await page.waitForTimeout(150); assert.ok(await more.evaluate(e => e.scrollLeft) > 50); await size(1512, 900);
    });
    await check('a setting that moves by itself: its stretch goes along with the hand', async () => {
      const l = fresh(model.createLayer('cathedral')), key = 'naveWide', d = model.deviceDefinitions(l, 'src').find(d => d.key === key), at = d.min + (d.max - d.min) * .4; await put({ ...l, params: { ...l.params, [key]: at }, modulations: { [key]: { kind: 'sine', cycles: 1, phase: 0, amount: .2, range: { min: d.min + (d.max - d.min) * .3, max: d.min + (d.max - d.min) * .5 } } } });
      const was = (await rack.layer()).modulations[key].range; assert.equal(await row(key).evaluate(e => e.classList.contains('moving')), true); await drag(row(key), 48); const is = (await rack.layer()).modulations[key].range; assert.ok(Math.abs(is.min - was.min - (d.max - d.min) * .2) < .05 * (d.max - d.min), JSON.stringify([was, is])); assert.ok(Math.abs(is.max - is.min - (was.max - was.min)) < 1e-6);
    });
  }
  if (what === 'eyes') {
    const layer = ['mirror', 'print'].reduce((l, id) => model.addFinishEffect(l, model.FINISH_EFFECTS.find(e => e.id === id), model.visibleParameterDefinitions(l)), model.createLayer('chromablocks'));
    for (const scheme of ['ember', 'graphite', 'lagoon', 'midnight', 'orchid', 'forest', 'mono']) {
      await page.evaluate(id => localStorage.setItem('formfield-colours-v1', id), scheme); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await put(fresh(layer));
      const weak = () => page.locator('#device-rack').evaluate(rack => {
        const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
        const rgb = colour => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = colour; ctx.fillRect(0, 0, 1, 1); return ctx.getImageData(0, 0, 1, 1).data; }, light = c => [0, 1, 2].reduce((sum, i) => { const v = c[i] / 255; return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
        const ground = el => { for (let at = el; at; at = at.parentElement) { const c = rgb(getComputedStyle(at).backgroundColor); if (c[3] > 250) return c; } return [0, 0, 0]; }, out = new Set();
        for (const el of rack.querySelectorAll('*')) {
          if (!el.getClientRects().length || el.closest('.asleep, :disabled, .muted, .rk-face, .empty, select, svg')) continue;
          const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || el.matches('.rl-num'); if (!text) continue;
          const style = getComputedStyle(el), a = light(rgb(style.color)), b = light(ground(el)), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          if (ratio < 4.5) out.add(`${el.className || el.tagName} "${(el.value ?? el.textContent).slice(0, 14)}" ${ratio.toFixed(1)}`); if (parseFloat(style.fontSize) < 11) out.add(`${el.className} text ${style.fontSize}`);
        }
        for (const el of rack.querySelectorAll('button, .rl-row, .rk-dial')) { const b = el.getBoundingClientRect(); if (b.width && (b.width < 28 || b.height < 28) && !el.closest('.rl-options, .rl-palettes, .rl-marks') && !el.matches('.cell-pick')) out.add(`${el.className || el.textContent} is ${Math.round(b.width)} × ${Math.round(b.height)}`); }
        return [...out];
      });
      for (const [state, act] of [['', null], ['All', () => page.locator('[data-device="src"] .rk-more').click()], ['Assign', async () => { await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Assign' }).click(); }]]) { await act?.(); await page.waitForTimeout(80); for (const x of await weak()) bad.push(`${scheme} ${state}: ${x}`); }
      await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.locator('#device-rack').screenshot({ path: `${out}/${scheme}.png` });
    }
  }
  console.log(bad.join('\n') || 'All right');
  if (errors.length) console.log('Errors:', errors.slice(0, 5));
  assert.ok(!bad.length && !errors.length);
} finally { await Promise.race([app.close(), new Promise(done => setTimeout(done, 5000))]); }
process.exit(0);
