// Every instrument and every effect in Create's rack at three window sizes: nothing cut off, overlapping, too small to read or to hit.
// Run: node scripts/audit-rack.mjs instruments|originals|newer|effects [width height [part/parts]]   (after a build; parts can run side by side)
import { openRack } from './rack-kit.mjs';
const what = process.argv[2] ?? 'instruments', [w, h] = [Number(process.argv[3] ?? 1512), Number(process.argv[4] ?? 900)];
const r = await openRack(`audit-${what}-${w}-${(process.argv[5] ?? '1/1').replace('/', '-')}`), { page } = r, faults = new Map();
const audit = () => page.evaluate(() => {
  const out = [], rack = document.querySelector('.rk-rack'), box = rack.getBoundingClientRect(), row = rack.querySelector('.rk-row');
  const see = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('[inert]'); };
  const say = (e, why) => out.push(`${why} · ${e.closest('[data-device]')?.dataset.device ?? 'box'} · ${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)} <${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ')[0]}>`);
  if (box.bottom > innerHeight + 1) out.push('rack below the window'); if (row.scrollWidth > row.clientWidth + 1) out.push(`row scrolls ${row.scrollWidth - row.clientWidth}`);
  if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls');
  const picture = document.querySelector('.viewer')?.getBoundingClientRect(); if (picture && picture.height < 200) out.push(`picture only ${Math.round(picture.height)} high`);
  for (const e of rack.querySelectorAll('*')) {
    if (!see(e) || e instanceof SVGElement) continue;
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
    if (own && parseFloat(getComputedStyle(e).fontSize) < 11) say(e, `text ${getComputedStyle(e).fontSize}`);
    if (own && !e.matches('option') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4) && e.clientWidth && !(e.closest('[title]'))) say(e, 'cut off with no tooltip');
    if (own && e.matches('.parameter-label label, .stacked-label, .stacked-label > span') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) say(e, 'name cut');
    if (e.matches('button, select, input:not([type=hidden])') && !e.matches('.finish-switch, .swatch, .parameter-reset, .mod-button, .sound-button, .parameter-label input')) { const b = e.getBoundingClientRect(); if (b.height < 23.5 || b.width < 15) say(e, `small target ${Math.round(b.width)}x${Math.round(b.height)}`); }
  }
  for (const e of rack.querySelectorAll('.stacked-label')) if (see(e) && !e.querySelector('select, input')?.getBoundingClientRect().width) say(e, 'empty bar');
  for (const grid of rack.querySelectorAll('.rk-cells')) {
    const itemsOf = box => [...box.children].flatMap(e => { const d = getComputedStyle(e).display; return d === 'none' ? [] : d === 'contents' ? itemsOf(e) : [e]; });
    const cells = itemsOf(grid).filter(see).map(e => [e, e.getBoundingClientRect()]).filter(([e, b]) => b.height > 0);
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const [e, a] = cells[i], [f, b] = cells[j]; if (e.contains(f) || f.contains(e)) continue; const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (x > 2 && y > 2) say(e, `overlaps ${f.textContent.trim().slice(0, 20)}`); }
    const g = grid.getBoundingClientRect(); for (const [e, b] of cells) if (b.right > g.right + 3 && grid.closest('.wide') && grid.scrollWidth > grid.clientWidth + 2) { say(e, 'wide view scrolls'); break; }
  }
  return out;
});
const note = (where, list) => { for (const f of list) faults.set(f, [...faults.get(f) ?? [], where]); };
try {
  await r.size(w, h);
  const items = what === 'effects' ? r.model.FINISH_EFFECTS.map(e => e.id) : Object.keys(r.model.KIND_LABELS).filter(k => what === 'instruments' || (what === 'originals') !== r.model.INSTRUMENT_KINDS.includes(k));
  const [part, parts] = (process.argv[5] ?? '1/1').split('/').map(Number);
  for (const id of items.filter((_, i) => i % parts === part - 1)) {
    if (what === 'effects') { await r.look('iris', [id]); if (!await page.locator(`[data-device="${id}"]`).count()) { note(id, ['not in the rack']); continue; } } else await r.look(id, ['mirror', 'glow']);
    const target = page.locator(`[data-device="${what === 'effects' ? id : 'src'}"]`);
    if (what === 'effects' && (await target.getAttribute('class')).includes('strip')) await target.locator('.rk-name').click();
    note(`${id} small`, await audit()); await r.shot(`${id}-small`);
    const more = target.locator('.rk-more'); if (await more.count()) { await more.click(); await page.waitForTimeout(150); note(`${id} wide`, await audit());
      const all = target.getByRole('button', { name: 'All', exact: true }); if (await all.count()) { await all.click(); await page.waitForTimeout(150); note(`${id} wide all`, await audit()); } await r.shot(`${id}-wide`); await target.locator('.rk-more').click(); }
  }
} finally { console.log(`${what} ${w}x${h}: ${faults.size} kinds of fault`); for (const [f, at] of [...faults].sort((a, b) => b[1].length - a[1].length).slice(0, 45)) console.log(`${at.length}× ${f}  [${at.slice(0, 3).join(', ')}]`); console.log('errors', r.errors.slice(0, 4)); await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 4000))]); process.exit(r.errors.length ? 1 : 0); }
