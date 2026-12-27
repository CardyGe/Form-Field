// The Live section in the real desktop app, with Chromium's fake camera.
// Run after a build: node scripts/verify-live-ui.mjs [--only=effects] (the first check always runs)
// The artwork window opens as an ordinary window here (STUDIO_LIVE_TEST_WINDOW) so the run does not take over the screen.
import './side-panel.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const root = process.cwd(), out = path.join(root, 'work/live-ui', new Date().toISOString().replace(/[:.]/g, '-'));
await fs.mkdir(out, { recursive: true });
const profile = path.join(out, 'profile');
const wrapper = async (name, access) => {
  const file = path.join(out, `${name}.cjs`);
  await fs.writeFile(file, `const {app,systemPreferences}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(profile)});
app.commandLine.appendSwitch('use-fake-device-for-media-stream');${access === 'granted' ? "app.commandLine.appendSwitch('use-fake-ui-for-media-stream');" : ''}
systemPreferences.getMediaAccessStatus=()=>${JSON.stringify(access)};systemPreferences.askForMediaAccess=async()=>${access === 'granted'};
require(${JSON.stringify(path.join(root, 'electron/main.cjs'))});`);
  return file;
};
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const checks = [];
let errors = [];
async function launch(access = 'granted') {
  const app = await electron.launch({ args: [await wrapper(access, access)], env });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.getByText('Export engine ready', { exact: true }).waitFor();
  return { app, page };
}
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
async function check(name, run) {
  if (only && checks.length && !name.toLowerCase().includes(only)) return;
  page.setDefaultTimeout(only ? 5000 : 15000);
  try { await run(); } catch (error) { await page.screenshot({ path: path.join(out, 'failed.png') }).catch(() => {}); console.error('FAIL ' + name + ', see ' + path.join(out, 'failed.png')); throw error; }
  checks.push(name); console.log('PASS ' + name); }
// Share of pixels in a screenshot of `locator` brighter than `floor` (0..255) in any channel.
async function lit(page, locator, floor = 24) {
  // Inset by a few pixels so the frame around the picture is not counted.
  const box = await locator.boundingBox();
  const png = (await locator.page().screenshot({ clip: { x: box.x + 4, y: box.y + 4, width: box.width - 8, height: box.height - 8 } })).toString('base64');
  return page.evaluate(async ([png, floor]) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
    const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data; let count = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > floor) count++;
    return count / (data.length / 4);
  }, [png, floor]);
}
async function until(read, accept, what, tries = 60, every = 250) { let value; for (let i = 0; i < tries; i++) { value = await read(); if (accept(value)) return value; await new Promise(r => setTimeout(r, every)); } throw new Error(`${what}: last value ${value}`); }
const live = page => page.getByRole('region', { name: 'Live', exact: true });
const preview = page => page.getByLabel('Live preview', { exact: true });

let { app, page } = await launch();
try {
  // The studio autosaves shortly after starting; wait for that so there is a project to compare with.
  const project = await until(() => page.evaluate(() => window.studio.loadAutosave()), v => !!v?.layers?.length, 'the studio never autosaved');
  await check('Live opens, finds the camera and paints from its movement', async () => {
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
    await live(page).waitFor();
    await page.locator('p.live-status').getByText(/^Camera running/).waitFor();
    await until(() => lit(page, preview(page)), v => v > .003, 'preview stayed dark');
    await page.screenshot({ path: path.join(out, 'live.png') });
  });
  await check('Show tracking shows the camera on the operator screen', async () => {
    await page.getByLabel('Show tracking', { exact: true }).check();
    await until(() => lit(page, preview(page)), v => v > .5, 'tracking view stayed dark');
    await page.screenshot({ path: path.join(out, 'tracking.png') });
    await page.getByLabel('Show tracking', { exact: true }).uncheck();
  });
  await check('Blackout hides the picture and Clear wipes it', async () => {
    await page.locator('header.top-bar button.tb-blackout').click();
    await until(() => lit(page, preview(page), 2), v => v === 0, 'blackout was not black');
    await page.locator('header.top-bar button.tb-blackout').click();
    await until(() => lit(page, preview(page)), v => v > .003, 'picture did not return');
    await page.getByLabel('Movement response', { exact: true }).fill('0');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await until(() => lit(page, preview(page), 2), v => v === 0, 'clear left paint');
    await page.getByLabel('Movement response', { exact: true }).fill('1');
  });
  await check('Open output shows the artwork in a second window and the preview follows it', async () => {
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened;
    await output.waitForLoadState();
    assert.equal(new URL(output.url()).hash, '#live-output');
    await page.getByRole('button', { name: 'Close output', exact: true }).waitFor();
    await until(() => lit(output, output.locator('canvas')), v => v > .003, 'artwork window stayed dark');
    assert.equal(await output.locator('button, input, select, video').count(), 0);
    await until(() => lit(page, page.getByAltText('Output preview', { exact: true })), v => v > .003, 'operator preview stayed dark');
    assert.equal(await page.getByLabel('Show tracking', { exact: true }).isDisabled(), true);
    await page.locator('p.live-status').getByText(/^Showing on the output · Camera running/).waitFor(); // the artwork window reports its camera
    await page.locator('header.top-bar button.tb-blackout').click();
    await until(() => lit(output, output.locator('canvas'), 2), v => v === 0, 'blackout did not reach the output');
    await page.locator('header.top-bar button.tb-blackout').click();
    // B on the artwork window is Blackout too; Escape there no longer closes it.
    const blackout = page.locator('header.top-bar button.tb-blackout');
    await output.keyboard.press('b');
    await until(() => blackout.getAttribute('aria-pressed'), v => v === 'true', 'B on the artwork window did not black out');
    await output.keyboard.press('b');
    await until(() => blackout.getAttribute('aria-pressed'), v => v === 'false', 'B on the artwork window did not bring the picture back');
    // A studio that stops sending (it crashed) does not leave the output on its last sound.
    const heard = () => output.evaluate(() => window.__studioTest.liveSignals());
    await page.evaluate(() => window.studio.live.send({ type: 'signals', signals: { 'audio.bass': 1 } }));
    await until(heard, v => v.length === 1, 'the output did not hear the studio', 100, 10);
    await until(heard, v => v.length === 0, 'the output kept its last sound');
    await output.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 800));
    assert.equal(output.isClosed(), false, 'Escape closed the artwork window');
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    await until(() => lit(page, preview(page)), v => v > .003, 'operator renderer did not restart');
    assert.equal(app.windows().length, 1);
  });
  await check('Settings persist and the studio project is untouched', async () => {
    await page.getByLabel('Fade time', { exact: true }).fill('12');
    await page.getByLabel('Reverse', { exact: true }).check();
    await page.getByLabel('Mirror', { exact: true }).uncheck();
    await page.getByLabel('Reverse', { exact: true }).uncheck();
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.paint?.fadeSeconds === 12 && v.mirror === false, 'settings were not saved');
    await page.locator('header.top-bar').getByRole('button', { name: 'Create', exact: true }).click();
    await live(page).waitFor({ state: 'hidden' });
    assert.deepEqual(await page.evaluate(() => window.studio.loadAutosave()), project);
    await app.close();
    ({ app, page } = await launch());
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
    await until(() => page.getByLabel('Fade time', { exact: true }).inputValue(), v => v === '12', 'saved fade time was not restored');
    assert.equal(await page.getByLabel('Mirror', { exact: true }).isChecked(), false);
  });
  await check('A damaged settings file starts Live with defaults', async () => {
    await app.close();
    await fs.writeFile(path.join(profile, 'live-settings.json'), '{oops');
    ({ app, page } = await launch());
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
    await page.locator('p.live-status').getByText(/^Camera running/).waitFor();
    assert.equal(await page.getByLabel('Fade time', { exact: true }).inputValue(), '30');
  });
  await check('A slider takes a typed value, Escape leaves it, and a double-click resets it', async () => {
    const slider = page.getByLabel('Fade time', { exact: true }), value = page.getByLabel('Fade time value', { exact: true });
    await value.fill('45'); await value.press('Enter');
    assert.equal(await slider.inputValue(), '45'); assert.equal(await value.inputValue(), '45 s');
    await value.fill('60'); await value.press('Escape');
    assert.equal(await slider.inputValue(), '45');
    await value.fill('999'); await value.press('Enter');
    assert.equal(await slider.inputValue(), '120');
    await page.screenshot({ path: path.join(out, 'sliders.png') });
    await slider.dblclick();
    assert.equal(await slider.inputValue(), '30');
  });
  await check('Kaleidoscope has its own controls, and they are saved', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('kaleidoscope');
    assert.equal(await page.getByLabel('Movement response', { exact: true }).count(), 0, 'Paint controls under Kaleidoscope');
    await page.getByLabel('Mirrors', { exact: true }).fill('9');
    await page.getByLabel('Symmetry', { exact: true }).selectOption({ label: 'Hexagon' });
    await page.getByLabel('Repeat size', { exact: true }).fill('0.8');
    await until(() => lit(page, preview(page)), v => v > .3, 'Kaleidoscope stayed dark');
    await page.screenshot({ path: path.join(out, 'kaleidoscope.png') });
    await page.getByLabel('Spiral', { exact: true }).check();
    await page.getByLabel('Zoom', { exact: true }).fill('2');
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.kaleidoscope?.sectors === 9 && v.kaleidoscope.group === 4 && v.kaleidoscope.cell === .8 && v.kaleidoscope.spiral && v.kaleidoscope.zoom === 2, 'Kaleidoscope was not saved');
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
  });
  await check('A camera connected while the screen is open is listed, and one that fails can be tried again', async () => {
    const options = () => page.getByLabel('Source', { exact: true }).locator('option').allTextContents();
    await page.evaluate(() => {
      const media = navigator.mediaDevices, list = media.enumerateDevices.bind(media);
      media.enumerateDevices = async () => [...await list(), { kind: 'videoinput', deviceId: 'stage', label: 'Stage camera' }];
      media.dispatchEvent(new Event('devicechange'));
    });
    await until(options, v => v.includes('Stage camera'), 'the new camera was not listed');
    await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('busy', 'NotReadableError'); }; });
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Stage camera' });
    await page.getByText('The camera could not start. Close other apps that use it, or reconnect it.', { exact: true }).waitFor();
    await page.evaluate(() => { delete navigator.mediaDevices.getUserMedia; delete navigator.mediaDevices.enumerateDevices; });
    await page.getByRole('button', { name: 'Try the camera again', exact: true }).click();
    await page.locator('p.live-status').getByText(/^Camera running/).waitFor();
    await page.getByLabel('Source', { exact: true }).selectOption({ index: 0 });
    await page.locator('p.live-status').getByText(/^Camera running/).waitFor();
  });
  await check('Relief controls persist and its artwork reaches the output', async () => {
    const look = page.getByLabel('Look', { exact: true });
    await look.selectOption('relief');
    await page.getByLabel('Colour scheme',{ exact:true }).selectOption('cyber');
    await page.getByLabel('Relief preset').selectOption('Gold brocade');
    await page.getByLabel('Motion', { exact: true }).selectOption('ripple');
    await page.getByLabel('Settle', { exact: true }).fill('1.5');
    const imprint = page.getByRole('checkbox', { name: /Meet in the middle/ });
    await imprint.check();
    await page.getByText(/^People finding running/).waitFor();
    assert.equal(await page.getByLabel('Relief preset').inputValue(), '');
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'relief' && v.reliefPalette === 'cyber' && v.reliefPresence === true && v.relief.surface === 'weave' && v.relief.finish === 'brass' && v.relief.motion === 'ripple' && v.relief.settle === 1.5, 'Relief settings were not saved');
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened;
    await until(() => lit(output, output.locator('canvas')), v => v > .5, 'wall did not reach the output');
    await page.locator('header.top-bar button.tb-blackout').click();
    await until(() => lit(output, output.locator('canvas'), 2), v => v === 0, 'Relief blackout failed');
    await page.locator('header.top-bar button.tb-blackout').click();
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    await look.selectOption('paint');
    await look.selectOption('relief');
    assert.equal(await page.getByLabel('Settle', { exact: true }).inputValue(), '1.5');
    assert.equal(await imprint.isChecked(),true);
    assert.equal(await page.getByLabel('Colour scheme',{ exact:true }).inputValue(),'cyber');
    await imprint.uncheck();
    await page.getByLabel('Relief preset').selectOption('Chrome volley');
    assert.equal(await page.getByLabel('Element size',{ exact:true }).inputValue(),'nano');
    assert.equal(await page.getByLabel('Motion',{ exact:true }).inputValue(),'ricochet');
  });
  await check('Smoke can be chosen, and its people status shows on the operator screen', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('smoke');
    await page.getByText(/^People finding running/).waitFor({ timeout: 30000 });
    await page.getByLabel('Smoulder', { exact: true }).fill('0.8');
    await page.getByLabel('Emit', { exact: true }).fill('0.2');
    await page.getByLabel('Forever', { exact: true }).check();
    assert.equal(await page.getByLabel('Smoke life', { exact: true }).isDisabled(), true);
    await page.getByLabel('Use empty room', { exact: true }).check();
    await page.getByText('Capture the empty room again', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Capture empty room', exact: true }).click();
    await page.getByText('Capture the empty room again', { exact: true }).waitFor({ state: 'hidden' });
    await page.getByLabel('Show people', { exact: true }).check();
    await until(() => lit(page, preview(page)), v => v > .3, 'Show people stayed dark');
    await page.getByLabel('Show people', { exact: true }).uncheck();
  });
  await check('With the output open, people status and the empty room come from the artwork window', async () => {
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened; await output.waitForLoadState();
    await page.getByRole('button', { name: 'Close output', exact: true }).waitFor();
    await page.getByText(/People finding running/).waitFor({ timeout: 30000 });
    // A new window has no captured room: the operator is told, and can capture it there.
    await page.getByText('Capture the empty room again', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Capture empty room', exact: true }).click();
    await page.getByText('Capture the empty room again', { exact: true }).waitFor({ state: 'hidden' });
    await until(() => lit(output, output.locator('canvas'), 2), v => v >= 0, 'output');
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
  });
  await check('Smoke settings persist, and Paint keeps its own', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
    assert.equal(await page.getByLabel('Palette', { exact: true }).inputValue(), 'Hot Signal');
    await page.getByLabel('Look', { exact: true }).selectOption('smoke');
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'smoke' && v?.smoke?.smoulder === .8 && v?.smoke?.emit === .2 && v?.smoke?.forever === true, 'smoke settings were not saved');
    await app.close();
    ({ app, page } = await launch());
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
    await until(() => page.getByLabel('Smoulder', { exact: true }).inputValue(), v => v === '0.8', 'Smoulder was not restored');
    await page.getByLabel('Use empty room', { exact: true }).uncheck();
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
  });
  await check('Meridian can be chosen, says who is there, runs the flash limiter, loads a Studio look and reaches the output', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('meridian');
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    // The Output guard is off at launch, and Meridian's flash limiter follows it.
    await page.getByText('Meridian flash guard off', { exact: true }).waitFor({ timeout: 30000 });
    assert.equal(await page.getByText('Flash limiter on', { exact: true }).count(), 0, 'the limiter runs with the Output guard off');
    await page.getByRole('button', { name: 'Output guard off', exact: true }).click();
    await page.getByText('Flash limiter on', { exact: true }).waitFor({ timeout: 30000 });
    await page.getByText('Meridian flash guard on', { exact: true }).waitFor();
    // The test pattern's crowd walks in after a few seconds.
    await page.getByRole('status').filter({ hasText: /^(\d+ (person|people)|Nobody there · attract)$/ }).first().waitFor({ timeout: 30000 });
    await page.getByRole('status').filter({ hasText: /^\d+ (person|people)$/ }).first().waitFor({ timeout: 30000 });
    await until(() => lit(page, preview(page)), v => v > .003, 'Meridian preview stayed dark');
    await page.screenshot({ path: path.join(out, 'meridian.png') });
    const fold = name => page.locator('details').filter({ has: page.locator('summary', { hasText: new RegExp(`^${name}$`) }) });
    assert.deepEqual(await Promise.all(['Interaction', 'Setup'].map(n => fold(n).evaluate(d => d.open))), [false, false], 'Interaction and Setup are closed on first show');
    assert.equal(await page.getByLabel('Orbit', { exact: true }).isVisible(), false, 'Orbit is hidden in the closed Interaction fold');
    assert.equal(await page.getByLabel('Most people', { exact: true }).isVisible(), false, 'a People slider is hidden in the closed Setup fold');
    await fs.mkdir(path.join(root, 'work/meridian'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'work/meridian/live-folds-closed.png') });
    await page.getByLabel('Load from Studio preset', { exact: true }).selectOption('meridian-evolve-orrery');
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'meridian' && v?.meridian?.preset === 'meridian-evolve-orrery' && v.meridian.macroDensity === .82, 'the Studio look was not loaded');
    await until(() => page.getByLabel('Density', { exact: true }).inputValue(), v => v === '0.82', 'Density did not follow the Studio look');
    const drop = page.getByRole('button', { name: 'Drop', exact: true });
    await drop.dispatchEvent('pointerdown'); await drop.dispatchEvent('pointerup');
    await fold('Interaction').locator(':scope > summary').click();
    await page.getByLabel('Orbit', { exact: true }).fill('0.5');
    await fold('Setup').locator(':scope > summary').click();
    assert.equal(await page.getByLabel('Most people', { exact: true }).isVisible(), true, 'a People slider is reachable once Setup is open');
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.meridian?.liveOrbit === .5 && v.meridian.moveDrop === 0, 'Meridian settings were not saved');
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened; await output.waitForLoadState();
    await until(() => lit(output, output.locator('canvas')), v => v > .003, 'Meridian did not reach the output');
    await page.getByText('Flash limiter on', { exact: true }).waitFor({ timeout: 30000 }); // reported by the artwork window
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    // Off again (it asks first): the limit eases away and the status line says so.
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Output guard on', exact: true }).click();
    await page.getByRole('button', { name: 'Output guard off', exact: true }).waitFor();
    await page.getByText('Meridian flash guard off', { exact: true }).waitFor();
    await page.getByText('Flash limiter on', { exact: true }).waitFor({ state: 'detached', timeout: 15000 });
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
    await page.getByLabel('Source', { exact: true }).selectOption({ index: 0 });
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'paint' && v.source.kind === 'camera', 'the camera and Paint were not restored');
  });
  await check('Strata can be chosen, starts from a look, saves its controls, takes a reaction and reaches the output', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('strata');
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    await page.getByLabel('Angle', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Centre X', { exact: true }).count(), 0, 'Across shows a centre');
    await page.getByRole('group', { name: 'Start from' }).getByRole('button', { name: 'Torch', exact: true }).click();
    await page.getByLabel('Centre X', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Angle', { exact: true }).count(), 0, 'Rays shows an angle');
    await page.getByLabel('Glow', { exact: true }).fill('0.9');
    await page.getByLabel('Palette', { exact: true }).selectOption('Solar');
    await page.locator('summary', { hasText: /^Camera$/ }).click();
    await page.getByLabel('Steady', { exact: true }).fill('0.2');
    await until(() => lit(page, preview(page)), v => v > .03, 'Strata stayed dark', 160);
    await page.screenshot({ path: path.join(out, 'strata.png') });
    if (!await page.getByRole('button', { name: 'Movement on the bass', exact: true }).isVisible()) await page.locator('details.live-react > summary').click();
    await page.getByRole('button', { name: 'Movement on the bass', exact: true }).click();
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'strata' && v.strata.shape === 1 && v.strata.glow === .9 && v.strata.steady === .2 && v.links.some(l => l.target === 'live.strata.push'), 'Strata was not saved');
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened; await output.waitForLoadState();
    await until(() => lit(output, output.locator('canvas')), v => v > .03, 'Strata did not reach the output', 160);
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
    await page.getByLabel('Source', { exact: true }).selectOption({ index: 0 });
  });
  await check('a library look is chosen by its picture, starts from a look, saves its choice, sliders and colours, and takes a reaction', async () => {
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    const tiles = page.getByRole('group', { name: 'Looks' }).getByRole('button');
    assert.equal(await tiles.count(), await page.getByLabel('Look', { exact: true }).locator('option').count());
    assert.ok(await tiles.locator('img').evaluateAll(list => list.every(i => i.complete && i.naturalWidth === 240)), 'a look has no picture');
    for (const [name, look] of [['Shadows', 'shadows'], ['Dust', 'dust'], ['Time Slice', 'slices'], ['Strings', 'strings'], ['Pool', 'pool'], ['Statue', 'statue'], ['Sheets', 'sheets'], ['Pins', 'pins'], ['Orbit', 'orbit'], ['Scan', 'scan'], ['Garden', 'garden']]) {
      await tiles.filter({ hasText: name }).click();
      assert.equal(await page.getByLabel('Look', { exact: true }).inputValue(), look);
      await until(() => lit(page, preview(page)), v => v > .02, `${name} stayed dark`, 160);
      await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, `library-${look}.png`) });
    }
    await page.getByRole('group', { name: 'Start from' }).getByRole('button', { name: 'Cherry blossom', exact: true }).click();
    assert.equal(await page.getByLabel('Palette', { exact: true }).inputValue(), 'Cherry blossom');
    await page.getByLabel('Petal', { exact: true }).selectOption({ label: 'Daisy' });
    await page.getByText('More', { exact: true }).click();
    await page.getByLabel('Wind', { exact: true }).fill('0.9');
    if (!await page.getByRole('button', { name: 'Movement on the bass', exact: true }).isVisible()) await page.locator('details.live-react > summary').click();
    await page.getByRole('button', { name: 'Movement on the bass', exact: true }).click();
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'garden' && v.garden.petal === 3 && v.garden.wind === .9 && v.garden.palette[0] === '#ffb7cf' && v.links.some(l => l.target === 'live.garden.scatter'), 'Garden was not saved');
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
  });
  await check('Effects go on a plain feed from the library, fade in, follow people, reach the output, stay over another look and are saved', async () => {
    const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), saved = () => page.evaluate(() => window.studio.live.loadSettings().then(v => v?.effects)), rack = page.getByRole('complementary', { name: 'Live feed', exact: true });
    await page.getByLabel('Look', { exact: true }).selectOption('feed');
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    await until(() => lit(page, preview(page)), v => v > .3, 'the feed stayed dark', 160);
    await rack.getByRole('button', { name: 'Effects', exact: true }).click();
    await page.screenshot({ path: path.join(out, 'effects-empty.png') });
    await page.getByRole('group', { name: 'Kinds' }).getByRole('button', { name: 'Effects', exact: true }).click();
    const before = await lit(page, preview(page), 60);
    await page.getByRole('button', { name: 'Add LED wall', exact: true }).click();
    await until(saved, v => !!v?.rack && JSON.stringify(v.rack).includes('led') && !(v.params.ledAmount > 0), 'the effect was not added at rest');
    await rack.getByRole('slider', { name: 'LED wall', exact: true }).fill('1');
    await rack.getByRole('slider', { name: 'LED pitch', exact: true }).fill('40');
    await until(saved, v => v?.params?.ledAmount === 1, 'the effect was not kept');
    const during = await until(() => lit(page, preview(page), 60), v => Math.abs(v - before) > .05, `the picture did not change from ${before}`, 80);
    await page.screenshot({ path: path.join(out, 'effects.png') });
    await rack.getByRole('button', { name: 'Link LED wall', exact: true }).click();
    await page.screenshot({ path: path.join(out, 'effects-link.png') });
    await page.getByRole('menuitem', { name: 'Closeness', exact: true }).click();
    await until(saved, v => v?.links?.[0]?.input === 'body.near' && v.links[0].target === 'ledAmount', 'the link was not kept');
    // From here only the people hold the effect up.
    await rack.getByRole('slider', { name: 'LED wall', exact: true }).fill('0');
    await until(saved, v => !(v?.params?.ledAmount > 0), 'the slider did not go back');
    await rack.getByRole('button', { name: 'Look', exact: true }).click();
    await page.getByLabel('React to… Tint', { exact: true }).click();
    await page.getByRole('menuitem', { name: 'Movement', exact: true }).click();
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened; await output.waitForLoadState();
    // The bare camera is lit all over; behind the LEDs there are gaps.
    await until(() => lit(output, output.locator('canvas'), 60), v => v > .02 && Math.abs(v - before) > .05, `the effect did not reach the output, from ${before}`, 160);
    await output.screenshot({ path: path.join(out, 'effects-output.png') });
    const tints = []; for (let i = 0; i < 30; i++) { tints.push(await output.evaluate(() => window.__studioTest.liveDrawn().feed.tint)); await page.waitForTimeout(100); }
    assert.ok(Math.max(...tints) > .05 && Math.max(...tints) - Math.min(...tints) > .02, `people do not move a slider in the output: ${tints.map(v => v.toFixed(2)).join(' ')}`);
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    await rack.getByRole('button', { name: /^Effects/ }).click();
    await rack.getByLabel('Effects on', { exact: true }).selectOption('people');
    await rack.getByRole('slider', { name: 'LED wall', exact: true }).fill('1');
    await page.getByRole('group', { name: 'Looks' }).getByRole('button').filter({ hasText: 'Statue' }).click();
    await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, 'effects-statue.png') });
    await until(saved, v => v?.on === 'people' && v.params.ledAmount === 1, 'the effects did not stay as the look changed');
    // S leaves one effect alone and brings the other back; Swap puts another in its place at the same share.
    const fx = page.locator('.cam-look');
    await page.getByRole('button', { name: 'Add Glow', exact: true }).click();
    await fx.getByRole('switch', { name: 'Glow on', exact: true }).click();
    const glow = (await until(saved, v => v?.params?.glowMix > 0, 'Glow did not come on')).params.glowMix;
    const solo = fx.getByRole('button', { name: 'Solo LED wall', exact: true });
    await solo.click(); await until(saved, v => !(v.params.glowMix > 0) && v.params.ledAmount === 1, 'Solo left the other effect on');
    assert.equal(await solo.getAttribute('aria-pressed'), 'true');
    await solo.click(); await until(saved, v => v.params.glowMix === glow, 'Solo did not bring the other effect back');
    await fx.getByRole('button', { name: 'Swap the Glow effect', exact: true }).click();
    await page.getByRole('button', { name: 'Swap to VHS', exact: true }).click();
    await until(saved, v => !(v.params.glowMix > 0) && !JSON.stringify(v.rack).includes('glow') && Object.keys(v.rack).length === 2, 'Swap did not change the effect');
    await fx.getByRole('button', { name: 'Remove the VHS effect', exact: true }).click();
    await fx.getByRole('button', { name: 'LED wall settings', exact: true }).click();
    await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(out, 'effects-narrow.png') });
    await page.setViewportSize(size);
    await page.getByRole('button', { name: 'Remove the LED wall effect', exact: true }).click();
    await until(saved, v => !v?.rack && !v?.links?.length, 'the effect was not taken off');
    await page.getByRole('group', { name: 'Look and effects' }).getByRole('button', { name: 'Look', exact: true }).click();
    await page.getByRole('group', { name: 'Looks' }).getByRole('button').filter({ hasText: 'Paint' }).click();
  });
  await check('Air Bender can be chosen, starts from a look, saves its controls, takes a reaction and reaches the output', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('bender');
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    await page.getByRole('group', { name: 'Start from' }).getByRole('button', { name: 'Water', exact: true }).click();
    await page.getByLabel('Body glow', { exact: true }).fill('1.1');
    await page.getByLabel('Colours', { exact: true }).selectOption('ice');
    await until(() => lit(page, preview(page)), v => v > .02, 'Air Bender stayed dark', 160);
    await page.screenshot({ path: path.join(out, 'bender.png') });
    if (!await page.getByRole('button', { name: 'Movement on the bass', exact: true }).isVisible()) await page.locator('details.live-react > summary').click();
    await page.getByRole('button', { name: 'Movement on the bass', exact: true }).click();
    await until(() => page.evaluate(() => window.studio.live.loadSettings()), v => v?.look === 'bender' && v.bender.throw === 3 && v.bender.glow === 1.1 && v.bender.colours === 'ice' && v.links.some(l => l.target === 'live.bender.throw'), 'Air Bender was not saved');
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    const output = await opened; await output.waitForLoadState();
    await until(() => lit(output, output.locator('canvas')), v => v > .02, 'Air Bender did not reach the output', 160);
    await page.getByRole('button', { name: 'Close output', exact: true }).click();
    await page.getByRole('button', { name: 'Open output', exact: true }).waitFor();
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
    await page.getByLabel('Source', { exact: true }).selectOption({ index: 0 });
  });
  await check('The MIDImix plays Morphogen: Solo + Bank Right, an amber and a red, each shown on the Live screen', async () => {
    await page.getByLabel('Look', { exact: true }).selectOption('morphogen');
    const line = page.getByRole('status').filter({ hasText: /^MIDImix:/ });
    await line.filter({ hasText: 'MIDImix: normal. Hold Solo and press Bank Right for Morphogen mode.' }).waitFor();
    // The real device's bytes (captured 29 November 2026): Solo 27, Bank Right 26, Mute 2 is note 4, Rec Arm 1 note 3.
    const send = bytes => page.evaluate(b => window.__studioTest.react.midi(b), bytes);
    const press = async (...notes) => { for (const n of notes) { await send([0x90, n, 127]); await page.waitForTimeout(100); } for (const n of notes.reverse()) await send([0x80, n, 127]); await page.waitForTimeout(200); };
    await press(27, 26);
    await line.filter({ hasText: /^MIDImix: Morphogen mode on$/ }).waitFor();
    await press(4);
    await line.filter({ hasText: /^MIDImix: Morphogen mode on · Solar Fingers$/ }).waitFor();
    await press(3);
    await line.filter({ hasText: /· Hold$/ }).waitFor();
    await press(3);
    await press(27, 26);
    await line.filter({ hasText: /^MIDImix: normal/ }).waitFor();
    await page.getByLabel('Look', { exact: true }).selectOption('paint');
  });
  await check('No page errors with the camera allowed', async () => assert.deepEqual(errors, []));
  await check('Refused camera access explains where to allow it and offers other sources', async () => {
    await app.close();
    ({ app, page } = await launch('denied'));
    await page.locator('header.top-bar').getByRole('button', { name: 'Camera', exact: true }).click();
    await page.getByText('Camera access is off. Allow Form & Field in System Settings › Privacy & Security › Camera, then reopen the app.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Use a video file', exact: true }).waitFor();
    await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
    await until(() => lit(page, preview(page)), v => v > .01, 'test pattern did not paint');
    await page.locator('header.top-bar').getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByLabel('Composition preview', { exact: true }).waitFor();
  });
} finally {
  await app.close().catch(() => {});
}
console.log(`${checks.length} Live checks passed. Screenshots: ${path.relative(root, out)}`);
