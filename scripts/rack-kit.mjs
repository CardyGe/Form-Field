/** Opens the built app with its own empty profile, for the rack's checks. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function openRack(name, { midi = false } = {}) {
  const out = path.join(root, 'work/rack', name), userData = path.join(out, 'user-data');
  await fs.rm(userData, { recursive: true, force: true }); await fs.mkdir(userData, { recursive: true });
  await build({ stdin: { contents: `export * from './src/core/project'; export * from './src/ui/finish-rack'; export * from './src/rack/dials'; export * from './src/rack/knobs'; export * from './src/core/instruments'; export { KIND_LABELS } from './src/core/library';`, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: path.join(out, 'model.cjs'), logLevel: 'silent' });
  const model = createRequire(import.meta.url)(path.join(out, 'model.cjs'));
  const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
  const app = await electron.launch({ args: [root, `--user-data-dir=${userData}`, '--mute-audio'], env });
  const page = await app.firstWindow(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (midi) {
    await page.addInitScript(() => { const port = { id: 'mix', name: 'MIDI Mix', manufacturer: 'AKAI', state: 'connected', connection: 'open', type: 'input', onmidimessage: null, open: async () => port, close: async () => port, addEventListener() {}, removeEventListener() {} };
      window.__port = port; navigator.requestMIDIAccess = async () => ({ inputs: new Map([['mix', port]]), outputs: new Map(), onstatechange: null, addEventListener() {}, removeEventListener() {} }); });
    await page.reload();
  }
  await page.getByText('Export engine ready', { exact: true }).waitFor();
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
  return { app, page, out, model, errors, size, look, layer, shot: file => page.screenshot({ path: path.join(out, `${file}.png`) }) };
}
