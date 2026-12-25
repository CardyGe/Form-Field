// Real depth in the packaged app: its own windows, permissions, page rules and helper, with a film of people as the camera.
// Run after packaging: node scripts/verify-depth-packaged.mjs <people.mjpeg>   (ffmpeg -i film -c:v mjpeg -q:v 3 -an people.mjpeg)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const film = path.resolve(process.argv[2] ?? ''), out = path.resolve('work/depth-packaged', new Date().toISOString().replace(/[:.]/g, '-'));
await fs.access(film); await fs.mkdir(out, { recursive: true });
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ executablePath: path.resolve('work/release/mac-arm64/Form & Field.app/Contents/MacOS/Form & Field'), env,
  args: [`--user-data-dir=${path.join(out, 'profile')}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${film}`] });
const errors = [], until = async (read, ok, what) => { let v; for (let i = 0; i < 120; i++) { v = await read(); if (ok(v)) return v; await new Promise(r => setTimeout(r, 250)); } throw new Error(`${what}: ${JSON.stringify(v)}`); };
// Only this app's own helper: another copy of the app may be running its own.
const helper = () => { try { return execFileSync('pgrep', ['-P', String(app.process().pid), 'depth-helper']).toString().trim().split('\n').map(Number); } catch { return []; } };
let left = [];
try {
  await app.evaluate(({ systemPreferences }) => { systemPreferences.getMediaAccessStatus = () => 'granted'; systemPreferences.askForMediaAccess = async () => true; });
  const page = await app.firstWindow(); page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.getByText('Export engine ready', { exact: true }).waitFor();
  await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
  await page.locator('p.live-status').getByText(/^Camera running/).waitFor();
  const depth = () => page.evaluate(() => window.__studioTest.liveDepth());
  for (const look of ['Statue', 'Sheets', 'Pins', 'Orbit', 'Scan']) {
    await page.getByRole('group', { name: 'Looks', exact: true }).getByRole('button', { name: look, exact: true }).click();
    await until(depth, d => d.presence === 1 && d.status?.state === 'running', `${look}: no depth`);
    await page.waitForTimeout(1500); await page.evaluate(() => window.__studioTest.liveFrames.mark()); const from = await depth(); await page.waitForTimeout(3000); const to = await depth();
    const frames = await page.evaluate(() => window.__studioTest.liveFrames.read()), perSecond = (to.found - from.found) / 3;
    await page.getByLabel('Live preview', { exact: true }).screenshot({ path: path.join(out, `${look.toLowerCase()}.png`) });
    console.log(`${look}: ${perSecond.toFixed(0)} depth pictures a second, ${to.status.ms.toFixed(1)} ms each, frames ${JSON.stringify(frames)}`);
    assert.ok(perSecond > 12, `${look}: depth is too slow`);
  }
  const first = helper(); assert.equal(first.length, 1, `one helper for the app, not ${first.length}`);
  process.kill(first[0], 'SIGKILL');
  const again = await until(async () => helper(), p => p.length === 1 && p[0] !== first[0], 'the helper did not come back');
  const at = (await depth()).found; await until(depth, d => d.presence === 1 && d.found > at + 10, 'depth did not come back'); left = again;
  console.log('ok    a helper that dies is started again');
  assert.deepEqual(errors, []); console.log('ok    no page errors');
} finally { await app.close(); }
await new Promise(r => setTimeout(r, 1000));
for (const pid of left) assert.throws(() => process.kill(pid, 0), 'the helper outlives the app');
console.log(`ok    the helper stops with the app\n${out}`);
