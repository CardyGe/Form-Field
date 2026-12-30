// Real Electron check of Perform's live dials: a one-zone show, a clip playing on a real wall, and a dial turned on the
// screen. The look's saved settings change, the wall adjusts the playing clip in place (never prepares it again), and
// the zone keeps playing the same clip. Also: with no show, the dials follow the selected cell.
// Run: npm run build && node scripts/verify-perform-dials.mjs
// Uses a throwaway user-data folder under work/perform-dials/. Writes work/perform/perform-dials.png for review by eye.
import './side-panel.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { unfold } from './library-ui.mjs';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const userData = path.join(root, 'work/perform-dials/user-data'), shots = path.join(root, 'work/perform');
await fs.rm(userData, { recursive: true, force: true });
await fs.mkdir(userData, { recursive: true });
await fs.mkdir(shots, { recursive: true });

const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${userData}`, '--mute-audio'], env });
const results = [], errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const check = async (name, run) => {
  try { await run(); results.push(`ok    ${name}`); }
  catch (error) { results.push(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join(' | ')}`); process.exitCode = 1; }
};
const until = async (test, ms, what) => {
  const end = Date.now() + ms;
  for (;;) { if (await test()) return; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(60); }
};

try {
  const studio = await app.firstWindow();
  studio.on('pageerror', e => errors.push(`studio: ${e}`));
  await studio.setViewportSize({ width: 1512, height: 982 }).catch(() => {});
  await studio.getByLabel('Project name', { exact: true }).waitFor();
  await sleep(1200);
  const go = name => studio.locator('header.top-bar').getByRole('button', { name, exact: true }).click();
  const view = () => studio.evaluate(() => window.__studioTest.perform());
  const dials = studio.locator('.pf-live-dials');
  const dial = () => dials.getByRole('slider').first();
  /** The look zone 1's cell plays: its first layer's settings and its revision, from the studio's own show. */
  const source = () => studio.evaluate(() => {
    const show = window.__studioTest.show(), set = show.performance, clip = set.clips.find(c => c.id === set.scenes[0].cells[0]);
    const s = show.sources.find(x => x.id === clip.sourceId);
    return { id: s.id, revision: s.revision, params: s.project.layers[0].params };
  });
  const drag = async (by = -40) => {
    const box = await dial().boundingBox();
    await studio.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await studio.mouse.down();
    for (let i = 1; i <= 8; i++) await studio.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + by * i / 8);
    await studio.mouse.up();
  };
  const dialKey = async () => (await dial().getAttribute('aria-label')).replace(/^Macro: /, '');

  // One shape in Map, zone 1 on it, one scene with one look.
  await go('Map');
  const stage = studio.getByLabel('Stage', { exact: true });
  await stage.waitFor();
  const r = await stage.boundingBox();
  await studio.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await studio.mouse.move(r.x + r.width * .2, r.y + r.height * .2); await studio.mouse.down();
  await studio.mouse.move(r.x + r.width * .5, r.y + r.height * .5, { steps: 4 }); await studio.mouse.move(r.x + r.width * .8, r.y + r.height * .8, { steps: 4 }); await studio.mouse.up();
  await studio.getByRole('button', { name: 'Select', exact: true }).click();
  await sleep(700);
  await go('Perform');
  await studio.getByRole('region', { name: 'Perform' }).waitFor();
  await studio.getByRole('button', { name: 'Choose the place for zone 1' }).click();
  await studio.getByRole('menuitem', { name: 'Shape 1', exact: true }).click();
  await studio.getByRole('button', { name: 'Add scene' }).click();
  const library = studio.locator('aside.lib');
  await library.getByRole('button', { name: 'All', exact: true }).click();
  await studio.locator('[data-cell="0-0"]').click();
  await unfold(library, 'preset:salt-mandala'); await library.locator('.lib-item[data-look="preset:salt-mandala"]').click();
  await studio.locator('[data-cell="0-0"][data-filled="true"]').waitFor({ timeout: 4000 });

  await check('with no show, the dials play the selected cell\'s look: every look starts with pinned dials', async () => {
    await studio.locator('[data-cell="0-0"]').click();
    await until(async () => await dials.getByRole('slider').count() >= 6, 3000, 'six or more dials');
    const before = await source(), key = await dialKey();
    // Hot Mandala's first dial (Motion amount) sits at its top: a drag up there has nothing to save.
    if (await dial().getAttribute('aria-valuenow') === await dial().getAttribute('aria-valuemax')) {
      await drag(-40);
      await sleep(300);
      assert.equal((await source()).revision, before.revision, `${key} is at its top already: a drag up saved an edit`);
    }
    await drag(40);
    await until(async () => (await source()).revision > before.revision, 2000, 'the look to change');
    const after = await source();
    const changed = Object.keys(after.params).filter(k => after.params[k] !== before.params[k]);
    assert.ok(changed.length, `${key}: the settings did not change (revision ${before.revision} to ${after.revision})`);
    // The whole drag is one undo step.
    await studio.getByRole('button', { name: 'Undo', exact: true }).click();
    await until(async () => JSON.stringify((await source()).params) === JSON.stringify(before.params), 2000, 'one Undo to put the drag back');
  });

  // A second scene with a look in zone 2 alone, to launch by its cell.
  await studio.getByRole('button', { name: 'Add scene' }).click();
  await studio.locator('[data-cell="1-1"]').click();
  await unfold(library, 'preset:porcelain-shutters'); await library.locator('.lib-item[data-look="preset:porcelain-shutters"]').click();
  await studio.locator('[data-cell="1-1"][data-filled="true"]').waitFor({ timeout: 4000 });

  // The wall, then the show.
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await studio.getByRole('button', { name: 'Open output' }).click();
  const wall = await opened;
  await wall.waitForURL(/#map-output/);
  await wall.waitForSelector('canvas');
  wall.on('pageerror', e => errors.push(`wall: ${e}`));
  await studio.getByRole('button', { name: 'Start show' }).click();
  await studio.getByRole('button', { name: 'End show' }).waitFor({ timeout: 5000 });
  // No MIDImix here: the screen is the controller, so nothing has to be raised or read first.
  assert.equal((await view()).controls.ready, true, 'a show with no controller waits for a Send All');
  await until(async () => (await view()).armed.length >= 1, 15000, 'the scene to arm');
  await studio.getByRole('button', { name: 'Bank next' }).click();
  await until(async () => (await view()).launcher.playing[0] !== null, 12000, 'the clip to land');
  await until(async () => (await view()).waiting.length === 0, 20000, 'the look to be ready');
  await sleep(1500);

  await check('during a show a dial changes the playing clip in place: saved, adjusted on the wall, never restarted', async () => {
    assert.equal(await dials.getAttribute('data-zone'), '0', 'the dials do not follow the playing zone');
    const playing = (await view()).launcher.playing[0], before = await source();
    const wallBefore = await wall.evaluate(id => ({ prepares: window.__mapStats?.prepares?.[id] ?? 0, adjusted: window.__mapStats?.adjusted ?? 0 }), before.id);
    await drag(40);
    await until(async () => (await source()).revision > before.revision, 2000, 'the look to change');
    assert.notDeepEqual((await source()).params, before.params, 'the settings did not change');
    await sleep(1600); // the wall reports its stats once a second
    const wallAfter = await wall.evaluate(id => ({ prepares: window.__mapStats?.prepares?.[id] ?? 0, adjusted: window.__mapStats?.adjusted ?? 0 }), before.id);
    assert.ok(wallAfter.adjusted > wallBefore.adjusted, `the wall did not adjust the clip: ${JSON.stringify([wallBefore, wallAfter])}`);
    assert.equal(wallAfter.prepares, wallBefore.prepares, `the wall prepared the clip again: ${JSON.stringify([wallBefore, wallAfter])}`);
    assert.equal((await view()).launcher.playing[0], playing, 'the zone stopped playing its clip');
    const edits = (await source()).revision - before.revision;
    assert.ok(edits >= 1 && edits <= 9, `a drag of eight moves made ${edits} edits`);
    await studio.screenshot({ path: path.join(shots, 'perform-dials.png') });
  });

  await check('a strip head picks the zone the dials play', async () => {
    await studio.getByRole('button', { name: 'Dial zone 2', exact: true }).click();
    await dials.getByText('Nothing to dial in this zone').waitFor({ timeout: 2000 });
    await studio.getByRole('button', { name: 'Dial zone 1', exact: true }).click();
    await until(async () => await dials.getByRole('slider').count() >= 6, 2000, 'zone 1\'s dials');
    assert.equal(await studio.getByRole('button', { name: 'Dial zone 1', exact: true }).getAttribute('aria-pressed'), 'true');
  });

  await check('launching a cell brings its zone\'s dials up, on the new look once it lands', async () => {
    const zoneOne = JSON.stringify((await source()).params);
    await studio.locator('[data-cell="1-1"]').click();
    await until(async () => await studio.getByRole('button', { name: 'Dial zone 2', exact: true }).getAttribute('aria-pressed') === 'true', 2000, 'the dials to move to zone 2');
    await until(async () => (await view()).launcher.playing[1] !== null, 12000, 'the cell to land');
    await until(async () => await dials.getAttribute('data-zone') === '1' && await dials.getByRole('slider').count() > 0, 2000, 'zone 2\'s dials');
    assert.equal(JSON.stringify((await source()).params), zoneOne, 'launching changed a setting');
  });
} catch (error) {
  results.push(`FAIL  setup\n      ${String(error.message).split('\n').slice(0, 6).join(' | ')}`);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => {});
}
for (const e of errors) results.push(`FAIL  ${e}`);
if (errors.length) process.exitCode = 1;
console.log(results.join('\n'));
