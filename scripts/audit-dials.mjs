// Turns every dial of every instrument and effect from one end to the other and measures how much the picture changes, to
// find ready-made dials that do nothing.  Run: node scripts/audit-dials.mjs effects|newer|originals   (after a build)
import { openRack } from './rack-kit.mjs';
const what = process.argv[2] ?? 'effects', r = await openRack(`dials-${what}`), { page, model } = r, weak = [], all = [];
const settle = () => page.evaluate(() => new Promise(done => { let n = 5; const f = () => n-- ? requestAnimationFrame(f) : done(); f(); }));
// Read from the window itself, small, and paused, so only the dial changes it.
const sample = async () => { const b = await page.getByLabel('Composition preview', { exact: true }).boundingBox(), rect = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)]));
  return Buffer.from(await r.app.evaluate(async ({ BrowserWindow }, rect) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage(rect)).resize({ width: 160, height: 90 }).toBitmap().toString('base64'), rect), 'base64'); };
const differ = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) if (i % 4 !== 3) sum += Math.abs(a[i] - b[i]); return sum / (a.length * .75); };
try {
  await r.size(1280, 800); await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const ids = what === 'effects' ? model.FINISH_EFFECTS.map(e => e.id) : Object.keys(model.KIND_LABELS).filter(k => k !== 'image' && (what === 'originals') !== model.INSTRUMENT_KINDS.includes(k));
  for (const id of ids) {
    const device = what === 'effects' ? id : 'src'; await r.look(what === 'effects' ? 'agate' : id, what === 'effects' ? [id] : []); await page.waitForTimeout(what === 'effects' ? 60 : 350);
    const base = await r.layer(), dials = model.dialsOf(base, device, {});
    const put = layer => page.evaluate(layer => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [layer] })), layer);
    for (const [i, dial] of dials.entries()) {
      const state = model.dialState(base, device, dial); if (!state) { weak.push(`${id} ${i + 1}: empty (${dial.map(t => t.key)})`); continue; }
      const shots = []; for (const at of [0, .37, .81]) { await put(model.turnDial(base, state, at)); await settle(); shots.push(await sample()); }
      const most = Math.max(differ(shots[0], shots[1]), differ(shots[1], shots[2]), differ(shots[0], shots[2])); all.push(most); if (most < 1) weak.push(`${id} ${i + 1} ${state.label}: ${most.toFixed(2)}`);
    }
  }
} finally { console.log(`${what}: ${all.length} dials, ${weak.length} weak, middle ${all.sort((a, b) => a - b)[all.length >> 1]?.toFixed(1)}`); if (all.every(n => n === 0)) console.log('Nothing at all changed: the picture was not read.'); console.log(weak.join('\n')); console.log('errors', r.errors.slice(0, 3)); await r.app.close(); }
