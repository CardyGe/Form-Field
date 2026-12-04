// Real Electron check of the MIDI map overlay and its wiring. It cannot turn a knob: Electron has no MIDImix here, so the
// knob-to-setting path is covered by tests/knob-layout, perform-knobs and map-midimix; this checks what the person sees.
// Run: npm run test:midi-follow   (builds first). Uses a throwaway user-data folder under work/midi-follow/.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'work/midi-follow'), userData = path.join(out, 'user-data');
await fs.rm(userData, { recursive: true, force: true });
await fs.mkdir(userData, { recursive: true });
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${userData}`, '--mute-audio'], env });
const results = [];
let failed = false;
const check = async (name, run) => {
  try { await run(); results.push(`ok    ${name}`); }
  catch (error) { failed = true; results.push(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join(' | ')}`); }
};
try {
  const studio = await (async () => {
    for (let i = 0; i < 100; i++) { const page = app.windows().find(w => !w.url().includes('output')); if (page) return page; await new Promise(r => setTimeout(r, 100)); }
    throw new Error('no window');
  })();
  await studio.waitForSelector('body');
  await studio.setViewportSize({ width: 1512, height: 982 });
  await studio.waitForTimeout(800);
  const overlay = studio.locator('.mm-overlay');
  const toggle = () => studio.keyboard.press('Shift+Meta+M');

  await check('⇧⌘M opens the MIDI map with nothing selected, and says what to select', async () => {
    await toggle();
    await overlay.waitFor({ timeout: 3000 });
    assert.match(await overlay.innerText(), /Select a shape in Map or a clip in Perform/);
  });
  await check('Esc closes it', async () => {
    await studio.keyboard.press('Escape');
    await overlay.waitFor({ state: 'detached', timeout: 3000 });
  });
  await check('Perform with no clip selected: 24 empty knobs and "Select a clip"', async () => {
    await studio.keyboard.press('Meta+4');
    await studio.waitForTimeout(600);
    await toggle();
    await overlay.waitFor({ timeout: 3000 });
    assert.equal(await overlay.locator('.mm-cell').count(), 24);
    assert.equal(await overlay.locator('.mm-cell.empty').count(), 24);
    assert.match(await overlay.innerText(), /Select a clip/);
    await studio.screenshot({ path: path.join(out, 'overlay-perform.png') });
  });
  await check('the command is in search, so it is found without the key', async () => {
    await studio.keyboard.press('Escape');
    await studio.keyboard.press('Meta+K');
    await studio.keyboard.type('MIDI map');
    await studio.waitForTimeout(300);
    assert.ok(await studio.getByText('MIDI map', { exact: false }).first().isVisible());
    await studio.keyboard.press('Escape');
  });
} finally {
  await app.close();
}
console.log(results.join('\n'));
if (failed) process.exitCode = 1;
