// No slider may move the controls around it. Every slider others wait on, in every instrument and effect, small and wide: each
// control's place on screen before and after. Run: node scripts/verify-steady.mjs [part/parts]   (after a build; parts can run side by side)
import assert from 'node:assert/strict';
import { openRack } from './rack-kit.mjs';
const [part, parts] = (process.argv[2] ?? '1/1').split('/').map(Number), r = await openRack(`steady-${part}`), { page, model } = r, faults = []; let tried = 0;
const places = id => page.evaluate(id => Object.fromEntries([...document.querySelectorAll(`#device-rack [data-device="${id}"] :is(.parameter, .stacked-label, .palette-editor, .rk-head, .rl-row, .rl-amount, .rl-palette, .rl-col > h4), .rk-box .rk-dial, #device-rack [data-device]`)].map((e, i) => {
  const b = e.getBoundingClientRect(); return [e.matches('.rk-dial') ? `dial ${i}` : e.dataset.key ?? e.dataset.label ?? e.dataset.device ?? `${e.className.replace(' asleep', '')} ${e.textContent}`, [b.x, b.y, b.width, b.height].map(Math.round).join()]; })), id);
const put = (key, value) => page.evaluate(([key, value]) => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, [key]: value } })) })), [key, value]).then(() => page.waitForTimeout(45));
const shows = (layer, id) => [...model.asleep(layer, id)].join();
try {
  await r.size(1512, 900);
  const cases = [...Object.keys(model.KIND_LABELS).filter(k => k !== 'image' && k !== 'meridian').map(kind => [kind, 'src']), ...model.FINISH_EFFECTS.map(e => ['agate', e.id])].filter((_, i) => i % parts === part - 1);
  for (const [kind, id] of cases) {
    const layer = await r.look(kind, id === 'src' ? [] : [id]), effect = model.effectOf(id);
    // The sliders that wake something, and for those with a note about their limits every slider of their own.
    const at = (key, value) => ({ ...layer, params: { ...layer.params, [key]: value } });
    const own = model.deviceDefinitions(layer, id).filter(d => d.key !== (effect && model.finishAmount(effect)?.key) && !(d.step === 1 && d.max - d.min < 13) && d.key !== 'strataColours');
    const wakes = [...own.filter(d => ['moire', 'fluted', 'strata'].includes(kind) && /^(moire|flute|pane|strata)/.test(d.key) || new Set([d.min, d.max].map(v => shows(at(d.key, v), id))).size > 1), ...model.deviceDefinitions(layer, id).filter(d => d.key === 'laceGrows' || d.key === 'lampCopies' || d.key === 'eyeRows')];
    if (!wakes.length) continue;
    const device = page.locator(`#device-rack [data-device="${id}"]`); if ((await device.getAttribute('class')).includes('strip')) await device.locator('.rk-name').click();
    await page.waitForTimeout(250);
    for (const wide of [false, true]) {
      if (wide) { const more = device.locator('.rk-more'); if (!await more.count()) continue; await more.click(); await page.waitForTimeout(250); }
      for (const d of wakes) {
        await put(d.key, d.min); const before = await places(id); if (!before[d.key]) { await put(d.key, layer.params[d.key]); continue; }
        for (const value of [d.min + (d.max - d.min) * .4, d.max, d.min]) { await put(d.key, d.step === 1 ? Math.round(value) : value); tried++;
          const now = await places(id), moved = Object.keys({ ...before, ...now }).filter(k => before[k] !== now[k]); if (moved.length) { faults.push(`${kind} ${id}${wide ? ' wide' : ''} · ${d.key} at ${value}: ${moved.slice(0, 4).map(k => `${k} ${before[k]} → ${now[k]}`).join(' | ')}`); break; } }
        await put(d.key, layer.params[d.key]);
      }
    }
    if (kind === 'opfold') await r.shot('opfold');
  }
} finally { console.log(`${part}/${parts}: ${tried} moves, ${faults.length} that shifted something`); for (const f of faults.slice(0, 30)) console.log(f); console.log('errors', r.errors.slice(0, 4)); await Promise.race([r.app.close(), new Promise(done => setTimeout(done, 5000))]); }
assert.deepEqual([faults, r.errors], [[], []]); process.exit(0);
