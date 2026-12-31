// A graphics card that is behind: Create plays softer and is sharp when stopped, and Camera's small picture is never empty.
// The card is pretended: it says a frame is done only SLOW ms after it was sent. Run after a build: node scripts/verify-pace.mjs
import assert from 'node:assert/strict';
import { openRack, retina } from './rack-kit.mjs';
const r = await openRack('verify-pace', { motion: true }), { page } = r, wait = ms => page.waitForTimeout(ms); let failed = 0;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.message).split('\n')[0]}`); } };
await r.app.context().addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype, sent = new WeakMap(), make = gl.fenceSync, ask = gl.getSyncParameter; window.__slow = location.hash.includes('live-output') ? 60 : 0;
  gl.fenceSync = function (...a) { const s = make.apply(this, a); if (s) sent.set(s, performance.now()); return s; };
  gl.getSyncParameter = function (s, what) { return performance.now() - (sent.get(s) ?? 0) < window.__slow ? this.UNSIGNALED : ask.call(this, s, what); };
});
await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await r.size(1512, 900); await retina(page);
const wide = () => page.evaluate(() => document.querySelector('.preview-host canvas').width), slow = ms => page.evaluate(ms => { window.__slow = ms; }, ms);
const settled = async (test, why) => { for (let i = 0; i < 40; i++) { if (test(await wide())) return; await wait(100); } assert.fail(`${why}: ${await wide()}`); };
const play = () => page.evaluate(() => document.activeElement?.blur()).then(() => page.keyboard.press('Space'));
// Every picture as it is drawn. (A screenshot would switch the pretended Retina screen off, and a picture not just drawn reads empty.)
const watch = () => page.evaluate(() => { const c = document.querySelector('.preview-host canvas'), o = new OffscreenCanvas(32, 18), g = o.getContext('2d', { willReadFrequently: true }), all = window.__seen = [], end = performance.now() + 1500;
  const look = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 32, 18); g.drawImage(c, 0, 0, 32, 18); const d = [...g.getImageData(0, 0, 32, 18).data].filter((_, i) => i % 4 < 3); if (d.some(v => v > 8)) all.push({ wide: c.width, d }); if (performance.now() < end) requestAnimationFrame(look); }; requestAnimationFrame(look); });
const edit = glow => page.evaluate(n => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, opacity: n })) })), glow);
await r.look('cathedral', ['mosh', 'feedback']); await wait(1500); const full = await wide();
await check('Create plays softer when the card is behind', async () => { await slow(95); await settled(w => w < full, 'still whole'); });
await check('stopped, it is sharp, and the picture is the same one', async () => {
  await watch(); await wait(500); await play(); await wait(1200); assert.equal(await wide(), full);
  const { apart, light, usual } = await page.evaluate(full => { const all = window.__seen, at = all.findIndex(f => f.wide === full), gap = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length, last = all[at - 1].d; return { apart: gap(last, all.at(-1).d), light: last.reduce((n, v) => n + v, 0) / last.length, usual: gap(last, all[at - 2].d) }; }, full);
  console.log(`      light ${light.toFixed(1)}, changed ${apart.toFixed(1)} on stopping, ${usual.toFixed(1)} from one frame to the next`); assert.ok(apart < light * .15, 'the picture changed');
});
await check('playing again it is soft at once, an edit does not change that, and one a while later tries whole', async () => {
  await play(); await settled(w => w < full, 'whole while behind'); await slow(0); await wait(500); const soft = await wide(); assert.ok(soft < full);
  for (let i = 0; i < 8; i++) { await edit(.9 + i / 100); await wait(60); assert.equal(await wide(), soft, 'an edit changed the size'); }
  await wait(20000); await edit(1); await settled(w => w === full, 'never whole again');
});
await check('an effect gone, it is whole at once', async () => {
  await slow(95); await settled(w => w < full, 'still whole'); await slow(0); await wait(400);
  await page.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, moshAmount: 0 } })) }))); await settled(w => w === full, 'still soft');
});
await check('Camera: no empty picture among fifty from an output that is behind', async () => {
  await page.keyboard.press('Meta+2'); await wait(1000);
  const opened = r.app.waitForEvent('window'); await page.getByRole('button', { name: 'Open output', exact: true }).click(); const output = await opened; await output.waitForLoadState();
  await page.evaluate(() => { window.studio.live.send({ type: 'settings', settings: { look: 'feed', source: { kind: 'test' } } }); });
  await wait(2500);
  const lights = await page.evaluate(() => new Promise(done => { const all = [], off = window.studio.live.onPreview(async jpeg => { const b = await createImageBitmap(new Blob([jpeg?.jpeg ?? jpeg])), o = new OffscreenCanvas(48, 27), g = o.getContext('2d'); g.drawImage(b, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; all.push(n / d.length); if (all.length === 50) { off?.(); done(all); } }); setTimeout(() => done(all), 15000); }));
  await page.getByRole('button', { name: 'Close output', exact: true }).click(); await wait(500);
  assert.equal(lights.length, 50, `only ${lights.length} pictures`); assert.equal(lights.filter(l => l < 1).length, 0, `${lights.filter(l => l < 1).length} of 50 empty`);
});
if (r.errors.length) { failed++; console.log('FAIL  no page errors', r.errors.slice(0, 3)); } const own = r.app.process(); await Promise.race([r.app.close(), new Promise(done => setTimeout(done, 4000))]); own.kill('SIGKILL'); process.exit(failed ? 1 : 0);
