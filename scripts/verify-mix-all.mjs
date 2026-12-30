// Every instrument on a deck and every effect in Mix's bank, drawn in the real app: a look comes up without a fault, an effect takes
// hold of the mix, and let go it leaves no trace. Run after a build: node scripts/verify-mix-all.mjs [looks|effects] [part/parts]
import { mixInEdit, openRack } from './rack-kit.mjs';
const [what = 'looks', slice = '1/1'] = process.argv.slice(2), [part, parts] = slice.split('/').map(Number), mine = list => list.filter((_, i) => i % parts === part - 1);
const r = await openRack(`verify-mix-all-${what}-${part}`), { page, model } = r, wait = ms => page.waitForTimeout(ms), bad = [], hands = h => page.evaluate(h => window.__studioTest.mix.setHands(h), h);
/** The mix's light, and how far it is from deck 1's own picture on the same frame, 0 to 255. */
const see = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => { const of = sel => { const c = new OffscreenCanvas(64, 36), g = c.getContext('2d'); g.drawImage(document.querySelector(sel), 0, 0, 64, 36); return g.getImageData(0, 0, 64, 36).data.filter((_, i) => i % 4 < 3); }, a = of('.mx-program canvas'), b = of('.mx-deck:first-child canvas');
  done({ light: a.reduce((n, v) => n + v, 0) / a.length, off: a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length }); })));
const until = async (want, ms) => { const end = Date.now() + ms; let last; do { last = await see(); if (want(last)) break; await wait(100); } while (Date.now() < end); return last; };
const say = (ok, name, seen) => { if (!ok) bad.push(name); console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}  ${Object.entries(seen).map(([k, v]) => `${k} ${typeof v === 'number' ? v.toFixed(1) : v}`).join('  ')}`); };
try {
  await r.size(1280, 720); await mixInEdit(r); await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await wait(1500);
  if (what === 'looks') for (const kind of mine(Object.keys(model.KIND_LABELS).filter(k => !['image', 'video'].includes(k)))) {
    // Its own effects off: only the instrument is asked about here.
    await page.evaluate(layer => { const m = window.__studioTest.mix; m.load({ ...window.__studioTest.studioDraft.get(), id: crypto.randomUUID(), name: layer.kind, layers: [layer] }, 0); }, model.createLayer(kind));
    const seen = await until(s => s.light > 1, 1200), settled = await until(s => s.off < 4 && s.light > 1, 12000), failed = await page.evaluate(() => window.__studioTest.mix.get().failed[0]);
    say(!failed && settled.light > 1 && settled.off < 4, model.KIND_LABELS[kind], { light: settled.light || seen.light, off: settled.off, failed: failed ?? 'no' });
  } else {
    const plain = model.createLayer('image').params, set = id => page.evaluate(([id, plain]) => { const m = window.__studioTest.mix; m.setHands({ grip: 0, pads: {} }); m.editMaster(l => ({ ...l, rack: {}, params: { ...plain }, effectOrder: undefined })); m.editMaster(l => ({ ...l, rack: { [id]: {} } })); return m.bank().includes(id); }, [id, plain]);
    // A picture that fills the frame, so an effect has something to take hold of everywhere.
    await page.evaluate(layer => window.__studioTest.mix.load({ ...window.__studioTest.studioDraft.get(), id: crypto.randomUUID(), name: 'Under', layers: [layer] }, 0), model.createLayer('fluted')); await wait(2500);
    for (const { id, label } of mine(model.FINISH_EFFECTS)) {
      // The master has no earlier moments of its picture to go back to, so the library does not offer it this one.
      if (!await set(id)) { say(label === 'Time displacement', label, { bank: 'does not take it' }); continue; }
      await hands({ grip: 1, pads: { [id]: 1 } }); const held = await until(s => s.off > 2, 10000); await hands({ grip: 0, pads: {} }); await wait(250); const gone = await until(s => s.off < 1, 1500);
      const amount = model.finishAmount(model.FINISH_EFFECTS.find(e => e.id === id));
      say(held.light > 1 && gone.off < 1 && (!amount || held.off > 2), label, { held: held.off, light: held.light, 'let go': gone.off, ...(amount ? {} : { note: 'no one amount' }) });
    }
  }
  if (r.errors.length) { bad.push('errors in the page'); console.log('FAIL  errors in the page', [...new Set(r.errors)].slice(0, 6)); }
} finally { await r.app.close().catch(() => {}); }
console.log(bad.length ? `${bad.length} failed: ${bad.join(', ')}` : 'All right'); process.exit(bad.length ? 1 : 0);
