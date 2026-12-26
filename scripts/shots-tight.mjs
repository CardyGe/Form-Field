// The everyday states of Create, for judging how the window's space is used. Run after a build: node scripts/shots-tight.mjs <name> [width]
import { openRack } from './rack-kit.mjs';
const r = await openRack(`tight-${process.argv[2] ?? 'now'}`), { page } = r;
const space = () => page.evaluate(() => { const box = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
  const rack = box('.rk-row'), used = [...document.querySelectorAll('.rk-row > *')].reduce((w, e) => w + e.getBoundingClientRect().width, 0);
  const cut = [...document.querySelectorAll('.top-bar button, .tb-doc [role=status]')].filter(e => { const b = e.getBoundingClientRect(); if (!b.width) return false; const hit = document.elementFromPoint(b.right - 3, b.y + b.height / 2); return e.scrollWidth > e.clientWidth + 1 || !(hit && (e.contains(hit) || hit.contains(e))); }).map(e => e.textContent || e.title);
  return { cut, spare: box('.tb-gap')[2], top: box('.top-bar'), tools: box('.studio-toolbar'), library: box('.lib'), stage: box('.preview-stage'), picture: box('.preview-stage canvas'), layers: box('.left-panel'), transport: box('.transport'), rack: box('.rk-rack'), rackUsed: `${Math.round(used / rack[2] * 100)}%` }; });
try {
  for (const [w, h] of [[1512, 900], [1280, 720], [1920, 1080]].filter(([w]) => !process.argv[3] || Number(process.argv[3]) === w)) { await r.size(w, h);
    for (const [name, kind, fx] of [['one', 'agate', []], ['two', 'iris', ['mirror']], ['four', 'eventhorizon', ['mirror', 'neon', 'glow', 'polar']], ['plain', 'fractal', ['mosh', 'crt', 'sort', 'colour']]]) { await r.look(kind, fx); await page.waitForTimeout(350); await r.shot(`${name}-${w}`); console.log(w, name, JSON.stringify(await space())); }
    for (let i = 0; i < 5; i++) { await page.getByRole('button', { name: 'Tap', exact: true }).click(); await page.waitForTimeout(480); } await r.shot(`clock-${w}`); console.log(w, 'clock', JSON.stringify(await space()).slice(0, 60), await page.locator('.tb-clock').innerText()); }
  console.log(r.errors);
} finally { await Promise.race([r.app.close(), new Promise(d => setTimeout(d, 4000))]); process.exit(); }
