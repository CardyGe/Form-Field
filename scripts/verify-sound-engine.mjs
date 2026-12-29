// The real app hears: the audio thread runs in the built page, the tempo locks, the hits are counted, and this Mac's sound opens
// as an input without a click. macOS's own part (its permission and its sound) is replaced by the page's sound, so nobody is asked.
// Run: npm run test:sound   (builds first). Writes pictures to work/sound-engine/.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'work/sound-engine'), profile = path.join(out, `profile-${Date.now()}`);
await fs.mkdir(profile, { recursive: true });
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${profile}`], env }), errors = [];
const shot = async (page, name) => fs.writeFile(path.join(out, name), Buffer.from(await page.screenshot()));
const signals = page => page.evaluate(() => window.__studioTest.react.signals());
try {
  const ui = await app.firstWindow(); ui.setDefaultTimeout(20000);
  ui.on('pageerror', e => errors.push(String(e))); ui.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1500, 940));
  await ui.getByText('Export engine ready', { exact: true }).waitFor();
  const menu = ui.getByRole('button', { name: 'Sound and MIDI', exact: true }), word = ui.locator('.tb-word');
  await menu.click();
  await ui.getByLabel('Sound input', { exact: true }).selectOption('test-tone');
  const from = Date.now();
  await ui.waitForFunction(() => document.querySelector('.tb-word')?.textContent === 'LOCKED');
  const s = await signals(ui);
  assert.ok(Math.abs(s['tempo.bpm'] - 120) < 1, `${s['tempo.bpm']} BPM`);
  console.log(`ok    the test beat: locked at ${s['tempo.bpm'].toFixed(2)} BPM after ${((Date.now() - from) / 1000).toFixed(1)} s`);
  // The clock's beat against the kicks as they are heard, and a count that misses none.
  const heard = await ui.evaluate(() => new Promise(done => { const first = window.__studioTest.react.signals()['kick.count'], began = performance.now(); let last = first; const off = [];
    const look = () => { const now = window.__studioTest.react.signals(); if (now['kick.count'] !== last) { last = now['kick.count']; off.push(now['tempo.phase']); } if (performance.now() - began < 8000) requestAnimationFrame(look); else done({ kicks: last - first, off }); }; look(); }));
  assert.ok(heard.kicks >= 15 && heard.kicks <= 17, `${heard.kicks} kicks in 8 s`);
  const late = heard.off.map(p => (p > 0.5 ? p - 1 : p) * 500).sort((a, b) => a - b);
  assert.ok(late[0] > -20 && late.at(-1) < 60, `kicks shown ${late[0]} to ${late.at(-1)} ms after the clock's beat`);
  console.log(`ok    ${heard.kicks} kicks in 8 s, shown ${late[0].toFixed(0)} to ${late.at(-1).toFixed(0)} ms after the clock's beat`);
  await shot(ui, 'sound-menu.png');
  await ui.keyboard.press('Escape');
  for (const [name, bpm] of [['Half the tempo', 60], ['Double the tempo', 120]]) {
    await ui.getByRole('button', { name, exact: true }).click(); await ui.waitForTimeout(700);
    const shown = Number(await ui.locator('.tb-bpm span').textContent()); assert.ok(Math.abs(shown - bpm) < 1, `${name}: ${shown}`);
  }
  console.log('ok    ÷2 and ×2');

  // This Mac's sound, without a click: the page's own sound stands in for it.
  await app.evaluate(({ BrowserWindow, session }) => { const { mainFrame } = BrowserWindow.getAllWindows()[0].webContents;
    session.defaultSession.setDisplayMediaRequestHandler((request, give) => { globalThis.__asked = { sound: request.audioRequested, picture: request.videoRequested, own: request.frame === mainFrame }; give({ audio: mainFrame }); }); });
  await ui.evaluate(async () => {
    const ctx = window.__music = new AudioContext(), buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 60 / 126), ctx.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; d[i] = 0.7 * Math.sin(2 * Math.PI * (50 * t + 4 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 12); }
    const loop = ctx.createBufferSource(); loop.buffer = buffer; loop.loop = true; loop.connect(ctx.destination); loop.start(); await ctx.resume();
    window.__studioTest.react.audioDevice('computer');
  });
  await menu.click();
  await ui.waitForFunction(() => window.__studioTest.react.audio().state === 'on');
  assert.deepEqual(await app.evaluate(() => globalThis.__asked), { sound: true, picture: false, own: true });
  await ui.waitForFunction(() => document.querySelector('.tb-word')?.textContent === 'LOCKED' && Math.abs(window.__studioTest.react.signals()['tempo.bpm'] - 126) < 1);
  console.log('ok    this Mac’s sound: opened without a click, locked at 126 BPM');
  await shot(ui, 'computer-sound.png');
  // Chosen once, it opens by itself the next time.
  await ui.reload(); await ui.getByText('Export engine ready', { exact: true }).waitFor(); await menu.click();
  await ui.waitForFunction(() => window.__studioTest?.react?.audio().state === 'on');
  assert.equal(await ui.getByLabel('Sound input', { exact: true }).inputValue(), 'computer');
  console.log('ok    and opens again after a reload');
  assert.deepEqual(errors, []);
} finally { await app.close().catch(() => {}); await fs.rm(profile, { recursive: true, force: true }).catch(() => {}); }
