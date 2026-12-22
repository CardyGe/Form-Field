// Every instrument, through the real app: opened from a file, autosaved, saved, reopened and exported as a movie that plays.
// Run: npm run test:kinds (builds first), or node scripts/verify-every-kind.mjs [kind ...]
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv.slice(2), out = path.join(root, 'work/every-kind', only.join('+') || 'all'), require = createRequire(import.meta.url);
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(path.join(out, 'exports'), { recursive: true });
await build({ stdin: { contents: `export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {KIND_LABELS} from './src/core/library';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'cjs', platform: 'node', outfile: path.join(out, 'model.cjs'), logLevel: 'silent' });
const model = require(path.join(out, 'model.cjs'));
const { ffmpegPath } = require(path.join(root, 'electron/export-manager.cjs')).resolveMediaTools({ allowSystemFallback: true });
const kinds = Object.keys(model.KIND_LABELS).filter(kind => !only.length || only.includes(kind));
assert.deepEqual(only.filter(kind => !kinds.includes(kind)), [], 'no such kind');

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${path.join(out, 'profile')}`, '--mute-audio'], env });
const page = await app.firstWindow(), errors = [], failures = [];
page.setDefaultTimeout(20000);
page.on('pageerror', error => errors.push(String(error)));
const pick = (open, save) => app.evaluate(({ dialog }, [open, save]) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [open] }); dialog.showSaveDialog = async () => ({ canceled: false, filePath: save });
}, [open, save]);
const until = async (test, what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { const value = await test(); if (value) return value; await page.waitForTimeout(100); } throw new Error(`timed out: ${what}`); };
const kindsIn = async file => JSON.parse(await fs.readFile(file, 'utf8')).layers.map(l => l.kind);
const open = async id => { await page.getByRole('button', { name: 'Open', exact: true }).click(); await until(() => page.evaluate(id => window.studio.loadAutosave().then(p => p?.id === id), id), 'the opened project was not autosaved'); };

async function exercise(kind) {
  const preset = model.PRESETS.find(p => p.kind === kind), blank = model.createLayer(kind), layer = preset ? model.applyPreset(blank, preset.id) : blank;
  if (kind === 'image') layer.image = { name: 'Dot', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', width: 1, height: 1, fit: 'cover' };
  const project = { ...model.createProject(), name: `Every ${kind}`, duration: 1, layers: [layer] };
  const source = path.join(out, `${kind}-source.formfield`), saved = path.join(out, `${kind}.formfield`);
  await fs.writeFile(source, JSON.stringify(project));
  await pick(source, saved);
  await open(project.id);
  await page.keyboard.press('Meta+Shift+S');
  await until(() => kindsIn(saved).then(k => k[0] === kind, () => false), 'Save as wrote no file');
  await pick(saved, saved);
  await open(project.id);
  await page.getByRole('button', { name: /^Export/ }).click();
  await page.getByLabel('Export resolution', { exact: true }).selectOption('1920x1080');
  await page.getByLabel('Export frame rate', { exact: true }).selectOption('24/1');
  await page.getByLabel('Delivery format', { exact: true }).selectOption('prores422');
  await page.getByLabel('Export destination', { exact: true }).fill(path.join(out, 'exports'));
  await page.getByRole('button', { name: 'Render loop', exact: true }).click();
  const job = await until(async () => {
    const mine = (await page.evaluate(() => window.studio.listJobs())).find(j => j.request.project.id === project.id);
    if (['failed', 'cancelled', 'interrupted'].includes(mine?.status)) throw new Error(`export ${mine.status}: ${mine.error}`);
    return mine?.status === 'complete' && mine;
  }, 'the export did not finish', 120000);
  await page.getByRole('button', { name: 'Close export', exact: true }).click();
  // Every frame decodes, at least one is lit, and all but a still image move.
  const movie = spawnSync(ffmpegPath, ['-v', 'error', '-nostdin', '-i', job.outputPath, '-vf', 'scale=64:36', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 1 << 26, timeout: 60000 });
  assert.equal(movie.status, 0, String(movie.stderr));
  const size = 64 * 36, frames = Array.from({ length: movie.stdout.length / size }, (_, i) => movie.stdout.subarray(i * size, (i + 1) * size));
  assert.equal(frames.length, 24, 'frames in the movie');
  const peak = Math.max(...frames.map(f => f.reduce((a, b) => Math.max(a, b), 0)));
  assert.ok(peak > 40, `the movie is dark: brightest ${peak}`);
  assert.ok(kind === 'image' || frames.some(f => !f.equals(frames[0])), 'the movie does not move');
  return `brightest ${peak}`;
}

try {
  await page.getByText('Export engine ready', { exact: true }).waitFor({ timeout: 45000 });
  for (const kind of kinds) {
    const began = Date.now();
    try { console.log(`ok    ${kind}: autosaved, saved, reopened and exported; ${await exercise(kind)} (${((Date.now() - began) / 1000).toFixed(1)} s)`); }
    catch (error) {
      failures.push(kind); console.log(`FAIL  ${kind}: ${String(error.message).split('\n')[0]}`);
      await page.screenshot({ path: path.join(out, `${kind}-failed.png`) });
      const close = page.getByRole('button', { name: 'Close export', exact: true }); if (await close.isVisible()) await close.click();
    }
  }
  assert.deepEqual(errors, [], 'page errors');
} finally { app.process().kill('SIGKILL'); } // the app asks before quitting with work open
console.log(failures.length ? `${failures.length} failed` : `all ${kinds.length} kinds passed`);
process.exit(failures.length ? 1 : 0);
