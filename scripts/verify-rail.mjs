/**
 * Create's rack, on screen. `keys`: with All open every setting there is stands in its device, once, in each mode of every
 * instrument and effect. `fit`: at both sizes nothing is cut or outside, and what stands there keeps still.
 * node scripts/verify-rail.mjs keys|fit [part/parts]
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
  if (what === 'keys') {
    const jobs = [...kinds.filter(k => k !== 'meridian').map(kind => ['src', model.createLayer(kind), kind]), ...model.FINISH_EFFECTS.map(e => { const base = model.createLayer('surface'); return [e.id, model.addFinishEffect(base, e, model.visibleParameterDefinitions(base)), e.label]; })].filter((_, i) => i % parts === part);
    for (const [device, start, name] of jobs) for (const [mode, layer] of modes(start, device)) {
      await put(fresh(layer));
      const more = page.locator(`#device-rack [data-device="${device}"] .rk-more`);
      if (await more.count()) { await more.click(); await page.waitForTimeout(60); }
      const { keys, numbers, loose: also, empty } = await drawn(device), want = defsOf(await rack.layer(), device), missing = want.filter(k => !keys.includes(k)), twice = keys.filter((k, i) => keys.indexOf(k) !== i), extra = keys.filter(k => !want.includes(k) && !k.startsWith('@'));
      if (missing.length || twice.length || extra.length || empty) bad.push(`${name} · ${mode}: missing [${missing}] twice [${twice}] more [${extra}] empty ${empty}`);
      for (const x of new Set(also)) note(loose, `${name}: ${x}`, mode);
      if (errors.length) { bad.push(`${name} · ${mode}: ${errors.splice(0).join(' ')}`); }
      if (mode === 'start') await page.locator(`#device-rack [data-device="${device}"]`).screenshot({ path: `${out}/all-${device === 'src' ? layer.kind : device}.png` });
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
      const box = rack.getBoundingClientRect(), seen = [...rack.querySelectorAll('.rl, .rl-add, .rk-box')].map(el => el.getBoundingClientRect());
      const rows = [...rack.querySelectorAll('.rl-row, .rl-amount')].filter(r => r.getClientRects().length), low = rows.filter(r => !r.closest('.rl-options') && r.getBoundingClientRect().bottom > box.bottom + 1).map(r => r.dataset.key);
      const long = l => { if (!l?.textContent) return false; const text = document.createRange(); text.selectNodeContents(l); const style = getComputedStyle(l); return text.getBoundingClientRect().width > l.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + .5; };
      const names = rows.map(r => r.querySelector('label, :scope > span:first-child')).filter(long).map(l => l.textContent), dials = [...rack.querySelectorAll('.rk-box .rk-dial-name')].filter(long).map(n => `dial ${n.textContent}`);
      const main = [...rack.querySelectorAll('[data-device="src"] .rl-body > .rl-col:not(.rl-wait, .rl-face)')].map(c => { const b = c.getBoundingClientRect(); return [b.left, b.width].map(Math.round).join(); }).join(' ');
      return { right: Math.max(...seen.map(b => b.right)) - box.right, gap: box.right - Math.max(...seen.map(b => b.right)), low, names: [...names, ...dials], main, height: innerHeight - box.top };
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
          if (after.main !== before.main) bad.push(`${at}: Main moved as All opened: ${before.main} | ${after.main}`);
          if (after.height !== before.height) bad.push(`${at}: the rack grew`);
          if (Math.abs(after.gap) > 1) bad.push(`${at}, All: the rack ends ${after.gap} before the edge`);
        }
      }
    }
    if (cut.size) console.log('Names cut:\n  ' + [...cut].map(([k, v]) => `${k} (${v.length}: ${v[0]})`).join('\n  '));
    await page.waitForTimeout(100);
  }
  console.log(bad.join('\n') || 'All right');
  if (errors.length) console.log('Errors:', errors.slice(0, 5));
  assert.ok(!bad.length && !errors.length);
} finally { await app.close(); }
