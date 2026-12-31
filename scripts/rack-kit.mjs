/** Opens the built app with its own empty profile, for the rack's checks. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function openRack(name, { midi = false, motion = false, entry = root, /** The profile the last run left, as when the app is opened again. */ keep = false } = {}) {
  const out = path.join(root, 'work/rack', name), userData = path.join(out, 'user-data');
  if (!keep) await fs.rm(userData, { recursive: true, force: true }); await fs.mkdir(userData, { recursive: true });
  await build({ stdin: { contents: `export * from './src/core/project'; export * from './src/ui/finish-rack'; export * from './src/rack/dials'; export * from './src/rack/knobs'; export * from './src/core/instruments'; export { KIND_LABELS } from './src/core/library';`, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: path.join(out, 'model.cjs'), logLevel: 'silent' });
  const model = createRequire(import.meta.url)(path.join(out, 'model.cjs'));
  const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
  const app = await electron.launch({ args: [entry, `--user-data-dir=${userData}`, '--mute-audio', /* Never the Mac's own camera. */ '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], env });
  const page = await app.firstWindow(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(String(e))); /* Its people finder writes a note as if it were an error. */ page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('INFO:')) errors.push(m.text()); });
  if (midi) {
    await page.addInitScript(() => { const port = { id: 'mix', name: 'MIDI Mix', manufacturer: 'AKAI', state: 'connected', connection: 'open', type: 'input', onmidimessage: null, open: async () => port, close: async () => port, addEventListener() {}, removeEventListener() {} };
      window.__port = port; navigator.requestMIDIAccess = async () => ({ inputs: new Map([['mix', port]]), outputs: new Map(), onstatechange: null, addEventListener() {}, removeEventListener() {} }); });
    await page.reload();
  }
  await page.getByText('Export engine ready', { exact: true }).waitFor();
  // Devices take their places at once, so a check never measures one on its way. verify-glide.mjs looks at the way itself.
  if (!motion) await page.emulateMedia({ reducedMotion: 'reduce' });
  // The Mac's own mouse passing over the window would cut a pretended drag short. Pretended ones still arrive.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(w => w.setIgnoreMouseEvents(true)));
  const size = async (width, height) => { await page.setViewportSize({ width, height }); await page.waitForTimeout(150); };
  /** Puts a look on screen: an instrument, with effects at a share of their amount. */
  const look = async (kind, effects = [], share = .5) => {
    let layer = model.createLayer(kind); const defs = () => model.visibleParameterDefinitions(layer);
    for (const id of effects) { const e = model.FINISH_EFFECTS.find(x => x.id === id); if (!e) throw new Error(`No effect ${id}`); layer = model.addFinishEffect(layer, e, defs()); const a = model.finishAmount(e), d = a && defs().find(x => x.key === a.key); if (d) layer = model.writeSetting(layer, id, a.key, d.max * share); }
    await page.evaluate(layer => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: [layer] })), layer);
    await page.waitForTimeout(120);
    return layer;
  };
  const layer = () => page.evaluate(() => window.__studioTest.studioDraft.get().layers.at(-1));
  return { app, page, out, userData, model, errors, size, look, layer, shot: file => page.screenshot({ path: path.join(out, `${file}.png`) }) };
}
/** Keeps every drawn frame of every window opened from now on in `__bench.frames`, as [when, since the last, the page's own work, mark], and long stops in `__bench.long`. */
export async function watchFrames(context) {
  await context.addInitScript(() => {
  const b = window.__bench = { frames: [], long: [], mark: '' }, raf = window.requestAnimationFrame.bind(window), gl = WebGL2RenderingContext.prototype; let at = 0, cpu = 0, drew = 0, drawing = false;
  // Only frames with a new picture count: one the screen shows twice is a longer gap.
  for (const name of ['drawElements', 'drawArrays']) { const draw = gl[name]; gl[name] = function (...args) { if (drawing) drew++; return draw.apply(this, args); }; }
  window.requestAnimationFrame = run => raf(now => { if (now !== at) { if (drew || !b.draws) { b.frames.push([b.last ?? at, at - (b.last ?? at), cpu, b.mark]); b.last = at; cpu = 0; } at = now; drew = 0; } const from = performance.now(); drawing = true; try { run(now); } finally { drawing = false; cpu += performance.now() - from; } });
  const keep = () => window.requestAnimationFrame(keep); keep();
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) b.long.push([e.startTime, e.duration, b.mark, (e.scripts ?? []).map(s => `${s.invoker}:${s.sourceFunctionName}@${s.sourceCharPosition} ${Math.round(s.duration)}`).join(' + '), Math.round((e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0))]); }).observe({ type: 'long-animation-frame' }); } catch {}
});
}
/** The studio window as a Retina screen shows it: twice the pixels, on a Mac with no such screen too. */
export async function retina(page) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1512, height: 900, deviceScaleFactor: 2, mobile: false }); }
/** Mix as Edit has it, the decks without the effects Play makes ready, and nothing of that in Undo. Before Mix is opened. */
export async function mixInEdit({ page, model }) {
  await page.waitForFunction(() => window.__studioTest.mix.get().loaded);
  const decks = await page.evaluate(() => window.__studioTest.mix.get().set.decks);
  for (const deck of decks) deck.layers = deck.layers.map(l => model.finishRackEffects(l, model.visibleParameterDefinitions(l)).reduce((l, e) => { const a = model.finishAmount(e); return a && !l.params[a.key] ? model.removeFinishEffect(l, e, model.visibleParameterDefinitions(l)) : l; }, l));
  await page.evaluate(decks => window.__studioTest.mix.put({ decks, view: 'edit' }), decks);
}
/** Opens a device in the rack along the foot, on any screen. `all`: with its every setting. */
export async function openDevice(page, id, { all = false } = {}) {
  const device = page.locator(`#device-rack [data-device="${id}"]`);
  await device.waitFor();
  if (await device.evaluate(el => el.classList.contains('strip'))) await device.locator('.rk-name').click();
  const more = device.locator('.rk-more');
  if (all && await more.count() && await more.textContent() !== 'Less' && !await device.evaluate(el => el.classList.contains('wide'))) await more.click();
  return device;
}
/** Map's settings by what they are about: which devices have them, the one that must be open last. */
const MAP_DEVICES = { shape: ['shape'], group: ['shape'], look: ['picture'], edge: ['picture'], placement: ['picture'], reacts: ['sound'], effect: ['src', 'plays'], live: ['source', 'look'] };
export async function openSection(page, id) {
  for (const device of MAP_DEVICES[id]) if (id !== 'effect' || await page.locator(`#device-rack [data-device="${device}"]`).count()) await openDevice(page, device);
}
/** The dials in the box carry the names of the settings they play: here a name means the setting itself. */
export function settingsOnly(page) {
  const not = page.locator(':not(.rk-dial)'), label = page.getByLabel.bind(page), role = page.getByRole.bind(page);
  page.getByLabel = (...args) => label(...args).and(not);
  page.getByRole = (name, options) => name === 'slider' ? role(name, options).and(not) : role(name, options);
}
