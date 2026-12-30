// Real Electron check of the MIDI map overlay and its wiring. It cannot turn a knob: Electron has no MIDImix here, so the
// knob-to-setting path is covered by tests/knob-layout, perform-knobs and map-midimix; this checks what the person sees.
// Run: npm run test:midi-follow   (builds first). Uses a throwaway user-data folder under work/midi-follow/.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { unfold } from './library-ui.mjs';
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
  // A MIDImix that is not there: this page's own fake port, in place before the app first asks for one.
  await studio.addInitScript(() => {
    const port = window.__port = { name: 'MIDI Mix', state: 'connected', onmidimessage: null };
    navigator.requestMIDIAccess = async () => ({ inputs: new Map([['p', port]]), outputs: new Map(), onstatechange: null, sysexEnabled: false });
  });
  await studio.reload();
  await studio.waitForSelector('body');
  await studio.setViewportSize({ width: 1512, height: 982 });
  await studio.waitForTimeout(800);
  const overlay = studio.locator('.mm-overlay');
  const toggle = () => studio.keyboard.press('Shift+Meta+M');

  await check('⇧⌘M opens the MIDI map: in Create the chosen device, in Map with no shape chosen what to select', async () => {
    await toggle();
    await overlay.waitFor({ timeout: 3000 });
    assert.match(await overlay.innerText(), /steps through the devices/);
    await studio.keyboard.press('Meta+3');
    await studio.waitForTimeout(600);
    assert.match(await overlay.innerText(), /Select a shape/);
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
  await check('right-click a knob in the MIDI map pins a setting to it, and clears a pin that is not on a dial', async () => {
    await studio.keyboard.press('Meta+4');
    await studio.getByRole('button', { name: 'Add scene' }).first().click();
    await studio.locator('[data-cell="0-0"]').click();
    await unfold(studio, 'preset:salt-mandala'); await studio.locator('aside.lib .lib-item[data-look="preset:salt-mandala"]').click();
    await studio.locator('[data-cell="0-0"][data-filled="true"]').waitFor({ timeout: 5000 });
    // Filling moved on to the next cell: back to this one, for its dials.
    await studio.locator('[data-cell="0-0"]').click();
    await toggle();
    await overlay.waitFor({ timeout: 3000 });
    const dials = (await studio.getByRole('group', { name: 'Live dials' }).innerText()).toLowerCase();
    const labels = await overlay.locator('.mm-cell').evaluateAll(list => list.map(c => c.querySelector('.mm-label').textContent));
    const from = labels.findIndex((label, i) => i >= 8 && label && !dials.includes(label.toLowerCase()));
    assert.ok(from >= 0, `every knob is a dial: ${labels.join(', ')}`);
    const to = 23, cell = i => overlay.locator('.mm-cell').nth(i);
    const cc = [16, 20, 24, 28, 46, 50, 54, 58][to % 8] + Math.floor(to / 8);
    await cell(from).click({ button: 'right' });
    const map = studio.getByRole('menuitem', { name: 'Map MIDI' });
    await map.waitFor({ timeout: 3000 });
    await studio.screenshot({ path: path.join(out, 'overlay-pin-menu.png') });
    await map.click();
    await studio.evaluate(cc => window.__port.onmidimessage({ data: Uint8Array.from([0xb0, cc, 60]), timeStamp: performance.now() }), cc);
    await studio.waitForTimeout(300);
    assert.match(await cell(to).getAttribute('class'), /pinned|waiting/);
    assert.equal(await cell(to).locator('.mm-label').textContent(), labels[from]);
    await cell(to).click({ button: 'right' });
    await studio.getByRole('menuitem', { name: /^Clear MIDI · knob 8, row 3/ }).click();
    await studio.waitForTimeout(300);
    assert.notEqual(await cell(to).locator('.mm-label').textContent(), labels[from]);
  });
} finally {
  await app.close();
}
console.log(results.join('\n'));
if (failed) process.exitCode = 1;
