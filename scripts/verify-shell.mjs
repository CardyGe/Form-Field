// Real Electron smoke check of the app's shell: the four screens, the projector windows and today's keyboard.
// Run: npm run test:shell   (builds first). Uses a throwaway user-data folder under work/shell/<timestamp>/.
// It pins what the keys do now, so later changes to how keys are wired can be checked against it.
// B is Blackout on every screen except while typing, and on the projector window; Escape never closes a projector window.
// Space is Tap in Map and Perform even after a toolbar button was clicked: a clicked toolbar button never keeps the focus.
// Writes a screenshot of each screen to the same folder.
import { openDevice } from './rack-kit.mjs';
import './side-panel.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { unfold } from './library-ui.mjs';
import { _electron as electron } from 'playwright';

const root = process.cwd();
const out = path.join(root, 'work/shell', new Date().toISOString().replace(/[:.]/g, '-'));
const profile = path.join(out, 'profile');
await fs.mkdir(profile, { recursive: true });

// Output windows open as ordinary windows here, so a run never takes over the screens.
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' };
delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const app = await electron.launch({ args: [root, `--user-data-dir=${profile}`, '--mute-audio'], env });
// File dialogs are never answered, except where one check saves a file into this run's folder.
await app.evaluate(({ dialog }) => {
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  dialog.showSaveDialog = async () => ({ canceled: true, filePath: undefined });
});
const page = await app.firstWindow();
const errors = [], consoleErrors = [], checks = [];
page.setDefaultTimeout(15000);
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
await page.setViewportSize({ width: 1512, height: 982 }).catch(() => {});

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function check(name, run) {
  await run();
  assert.deepEqual(errors, [], `page errors during "${name}"`);
  checks.push(name);
  console.log('PASS ' + name);
}
const snapshot = name => page.screenshot({ path: path.join(out, name + '.png') });
/** The typed name was kept. Says what it is instead, if not. */
const namedBrief = async () => {
  const read = () => page.evaluate(() => ({ name: window.__studioTest.studioDraft.get().name, box: document.querySelector('[aria-label="Project name"]')?.value, focus: document.activeElement?.outerHTML.slice(0, 100) }));
  await waitFor(async () => (await read()).name === 'brief', 'the project to be named brief').catch(async e => { throw new Error(`${e.message}: ${JSON.stringify(await read())}`); });
};
const waitFor = async (test, what, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) { if (await test()) return; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(40); }
};
const pressed = locator => locator.getAttribute('aria-pressed');
// One top bar for every workspace. Its tabs name Studio "Create" and Live "Camera".
const topBar = () => page.locator('header.top-bar');
// One status line at the foot of every workspace.
const statusLine = () => page.locator('footer.status-line');
const TAB = { Studio: 'Create', Live: 'Camera' };
const TAB_OF = { Create: 'Studio', Camera: 'Live', Map: 'Map', Perform: 'Perform' };
const go = async name => { await topBar().getByRole('button', { name: TAB[name] ?? name, exact: true }).click(); };
const regionOf = { Create: null, Camera: 'Live', Map: 'Map', Perform: 'Perform' };
const shown = async tab => { if (regionOf[tab]) await page.getByRole('region', { name: regionOf[tab], exact: true }).waitFor(); else await page.getByLabel('Project name', { exact: true }).waitFor(); };
// Keys act on the page, not a text box: park the focus on a button.
const bodyFocus = () => page.getByRole('button', { name: 'Toggle layer list', exact: true }).focus();
const stageOf = () => page.getByLabel('Stage', { exact: true });
const outputWindow = async open => {
  const opened = app.waitForEvent('window', { timeout: 15000 });
  await open.click();
  const win = await opened;
  win.on('pageerror', e => errors.push(`output: ${e}`));
  return win;
};
const closeAndWait = async (win, close, reopen) => {
  const closed = win.waitForEvent('close', { timeout: 15000 });
  await close.click();
  await closed;
  await reopen.waitFor();
};

// The top bar's Blackout, and what it and the status line say about it.
const topBlackout = () => topBar().locator('button.tb-blackout');
const blackoutShown = async () => ({ pressed: await topBlackout().getAttribute('aria-pressed'), text: (await topBlackout().textContent()).trim(),
  warned: await statusLine().locator('.sl-warn').filter({ hasText: /^Blackout on$/ }).count() });
const topBpm = async () => parseFloat(await topBar().getByRole('button', { name: 'BPM', exact: true }).textContent());
const tapSpace = async (gap, times = 4) => { for (let i = 0; i < times; i++) { if (i) await sleep(gap); await page.keyboard.press('Space'); } };
// The one library panel, docked on the left of every workspace; collapsed it is a 28 px strip with one Library button.
const panel = () => page.locator('aside.lib');
// With the 4 px of ground beside it.
const panelWidth = async () => Math.round((await panel().boundingBox())?.width ?? -4) + 4;
const panelCollapsed = async () => (await panel().getAttribute('data-shown')) === 'false';
// Keys on the page, not on a field or a button, in any workspace.
const pageFocus = () => page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
const focusMain = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => !x.webContents.getURL().includes('#')); w?.focus(); w?.webContents.focus(); });

try {
  await page.getByText('Export engine ready', { exact: true }).waitFor();
  await page.getByLabel('Project name', { exact: true }).waitFor();

  // ---- the four screens ----
  await check('each of the four screens opens from the top bar\'s tabs', async () => {
    await snapshot('studio');
    await go('Live'); await page.getByRole('region', { name: 'Live', exact: true }).waitFor(); await snapshot('live');
    await go('Map'); await page.getByRole('region', { name: 'Map', exact: true }).waitFor(); await snapshot('map');
    await go('Perform'); await page.getByRole('region', { name: 'Perform', exact: true }).waitFor(); await snapshot('perform');
    await go('Studio'); await page.getByLabel('Project name', { exact: true }).waitFor();
    assert.equal(await page.locator('.live-shell').count(), 0);
  });

  // ---- the top bar ----
  await check('each workspace shows exactly one top bar, and none of the old headers remain', async () => {
    for (const tab of ['Create', 'Camera', 'Map', 'Perform']) {
      await topBar().getByRole('button', { name: tab, exact: true }).click();
      await shown(tab);
      assert.equal(await page.locator('header.top-bar').count(), 1, `${tab} shows one top bar`);
      assert.equal(await topBar().isVisible(), true, `${tab}: the top bar is on screen`);
      assert.equal(await page.locator('.app-header .brand').count(), 0, `${tab}: an old header is still drawn`);
      assert.equal(await topBar().getByRole('button', { name: tab, exact: true }).getAttribute('aria-pressed'), 'true');
      await topBar().screenshot({ path: path.join(out, `topbar-${tab.toLowerCase()}.png`) });
    }
    await go('Studio'); await shown('Create');
  });

  await check('each workspace shows one status line, 22 px high at the foot of the window, and the workspace ends above it', async () => {
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    for (const tab of ['Create', 'Camera', 'Map', 'Perform']) {
      await topBar().getByRole('button', { name: tab, exact: true }).click();
      await shown(tab);
      assert.equal(await statusLine().count(), 1, `${tab} shows one status line`);
      const line = await statusLine().boundingBox();
      assert.ok(line && Math.round(line.height) === 22, `${tab}: the status line is ${line?.height} px high`);
      assert.ok(Math.abs(line.y + line.height - viewport.height) <= 1 && line.x <= 0 && line.width >= viewport.width - 1, `${tab}: the status line is not across the foot of the window: ${JSON.stringify(line)}`);
      assert.equal(await statusLine().evaluate(el => getComputedStyle(el).fontSize), '11px');
      // What the workspace shows ends above the line: nothing is drawn under it.
      const content = regionOf[tab] ? page.getByRole('region', { name: regionOf[tab], exact: true }) : page.locator('main.workspace');
      const box = await content.boundingBox();
      assert.ok(box.y + box.height <= line.y + 1, `${tab} runs under the status line: ${JSON.stringify({ box, line })}`);
      // The element at the line's middle is the line itself, not a workspace drawn over it.
      assert.equal(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('footer.status-line'), { x: line.x + line.width - 4, y: line.y + line.height / 2 }), true, `${tab}: something covers the status line`);
      // With no help to show, the line still says something about the workspace.
      await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
      const idle = (await statusLine().locator('.sl-help').textContent()).trim();
      assert.ok(idle.length > 0, `${tab}: the status line is blank when idle`);
      if (tab === 'Map') {
        // Map's everyday status is in the line; its own row keeps only alerts and the Output guard, never an empty strip.
        assert.equal(idle, 'Ready', 'Map\'s status is not in the status line');
        const row = page.locator('footer.map-status');
        assert.equal(await row.getByText('Ready', { exact: true }).count(), 0, 'Map\'s row still says Ready');
        const parts = await row.evaluate(el => [...el.children].filter(c => c.getBoundingClientRect().width > 0 && (c.textContent ?? '').trim()).length);
        assert.ok(parts > 0, 'Map shows an empty row above the status line');
      }
      await statusLine().screenshot({ path: path.join(out, `status-${tab.toLowerCase()}.png`) });
    }
    await go('Studio'); await shown('Create');
    // Create has no Meridian yet: the line leaves the flash guard out.
    assert.equal(await statusLine().getByText(/flash guard/i).count(), 0, 'a flash guard is shown with no Meridian');
  });

  // ---- the library panel ----
  await check('each workspace shows exactly one library panel, and L collapses it to its strip and shows it again', async () => {
    for (const tab of ['Create', 'Camera', 'Map', 'Perform']) {
      await go(TAB_OF[tab]); await shown(tab);
      assert.equal(await page.locator('aside.lib:visible').count(), 1, `${tab} shows one library panel`);
      assert.equal(await panelCollapsed(), false, `${tab}: the library starts shown at this size`);
      assert.equal(await panelWidth(), 252, `${tab}: the library is not at its default width`);
      // It sits, with 4 px of ground around it, between the toolbar row and the rack along the foot, or the status line where there is none, at the window's left edge.
      const foot = page.locator('#device-rack:visible'), lib = await panel().boundingBox(), line = await (await foot.count() ? foot : statusLine()).boundingBox(), toolbar = await page.locator('.ws-toolbar:visible').first().boundingBox();
      assert.ok(lib.x <= 0 && Math.abs(lib.y - (toolbar.y + toolbar.height) - 4) <= 1 && Math.abs(line.y - (lib.y + lib.height)) <= 5, `${tab}: the library is not docked under the toolbar: ${JSON.stringify({ lib, toolbar, line })}`);
      await pageFocus(); await page.keyboard.press('l');
      await waitFor(panelCollapsed, `${tab}: L to collapse the library`, 3000);
      assert.equal(await panelWidth(), 32, `${tab}: the collapsed library is not a 28 px strip`);
      assert.equal(await panel().getByRole('button', { name: 'Library', exact: true }).isVisible(), true, `${tab}: the strip has no Library button`);
      await pageFocus(); await page.keyboard.press('l');
      await waitFor(async () => !(await panelCollapsed()), `${tab}: L to show the library again`, 3000);
      assert.equal(await panelWidth(), 252, `${tab}: the library did not come back at its width`);
    }
    await go('Studio'); await shown('Create');
    const name = page.getByLabel('Project name', { exact: true }), before = await name.inputValue();
    await name.focus(); await page.keyboard.press('End'); await page.keyboard.type('l');
    assert.equal(await panelCollapsed(), false, 'typing l in the project name collapsed the library');
    assert.equal(await name.inputValue(), before + 'l', 'l did not type into the project name');
    await page.keyboard.press('Backspace'); await page.keyboard.press('Enter');
    assert.equal(await name.inputValue(), before);
  });

  await check('library: This show on an empty show says how to add a look, and a search with no result says Nothing matches.', async () => {
    await panel().getByRole('button', { name: 'Show', exact: true }).click();
    assert.equal(await panel().getByRole('button', { name: 'Show', exact: true }).getAttribute('aria-pressed'), 'true');
    await panel().getByText('No looks yet. Press Add to show.', { exact: true }).waitFor({ timeout: 3000 });
    assert.equal(await panel().locator('.lib-item').count(), 0);
    await go('Map'); await shown('Map');
    await panel().getByRole('button', { name: 'Show', exact: true }).click();
    await panel().getByText('No looks yet. Drag a preset onto a shape or a cell.', { exact: true }).waitFor({ timeout: 3000 });
    await panel().getByRole('button', { name: 'All', exact: true }).click();
    assert.ok(await panel().locator('.lib-item').count() > 2, 'All lists the camera and the presets');
    const search = panel().getByPlaceholder('Search', { exact: true });
    await search.fill('zzzz');
    await panel().getByText('Nothing matches.', { exact: true }).waitFor({ timeout: 3000 });
    assert.equal(await panel().locator('.lib-item').count(), 0);
    await search.fill('');
    await snapshot('library');
  });

  await check('library: hovering a tile puts its name and group in the status line, and how to use it', async () => {
    // A preset stands under its instrument, which has to be opened first.
    const kind = (await panel().locator('.lib-entry .lib-name').first().textContent()).trim();
    await panel().locator('.lib-entry > .lib-more').first().click();
    const tile = panel().locator('.lib-fold .lib-item').first();
    const want = `${(await tile.locator('.lib-name').textContent()).trim()} · ${kind} · Click to fill the selected shapes, or drag onto any shape.`;
    await tile.hover();
    await waitFor(async () => (await statusLine().locator('.sl-help').textContent()) === want, `"${want}" in the status line`, 3000)
      .catch(async e => { throw new Error(`${e.message}: reads "${await statusLine().locator('.sl-help').textContent()}"`); });
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await go('Studio'); await shown('Create');
  });

  await check('hovering a top-bar control shows its help in the status line, and it clears when the pointer leaves', async () => {
    const help = statusLine().locator('.sl-help');
    await topBar().getByRole('button', { name: 'Blackout', exact: true }).hover();
    await waitFor(async () => (await help.textContent()) === 'Black out the projector · B', 'Blackout\'s help in the status line', 3000)
      .catch(async e => { throw new Error(`${e.message}: reads "${await help.textContent()}"`); });
    await topBar().getByRole('button', { name: 'Tap', exact: true }).hover();
    await waitFor(async () => (await help.textContent()) === 'Tap on the beat', 'Tap\'s help in the status line', 3000);
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await waitFor(async () => !/Tap on the beat/.test(await help.textContent()), 'the help to clear', 3000);
  });

  await check('⌘1–⌘4 switch workspaces, and the top bar follows', async () => {
    for (const [key, tab] of [['2', 'Camera'], ['3', 'Map'], ['4', 'Perform'], ['1', 'Create']]) {
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press(`ControlOrMeta+${key}`);
      await shown(tab);
      await waitFor(async () => (await topBar().getByRole('button', { name: tab, exact: true }).getAttribute('aria-pressed')) === 'true', `the ${tab} tab to be pressed`);
    }
    assert.equal(await page.locator('.live-shell').count(), 0);
  });

  // The top bar only reads the sound engine: leaving the screens that use sound lets the input go, as before the top bar.
  await check('leaving Map lets the sound input go: the top bar never keeps the engine listening, and Tap opens no input', async () => {
    const react = () => page.evaluate(() => ({ listening: window.__studioTest.react.listening(), audio: window.__studioTest.react.audio().state }));
    await go('Map'); await shown('Map');
    await waitFor(() => page.evaluate(() => !!window.__studioTest?.react), 'Map to start the sound engine');
    await page.evaluate(() => window.__studioTest.react.testBeat(true));
    await waitFor(async () => { const r = await react(); return r.listening && r.audio === 'on'; }, 'the test beat to play in Map');
    await go('Studio'); await shown('Create');
    await waitFor(async () => { const r = await react(); return !r.listening && r.audio === 'off'; }, 'the sound input to be let go after leaving Map', 4000);
    // The meter rests, and the clock's own controls never open the input.
    await topBar().getByRole('button', { name: 'Tap', exact: true }).click();
    await sleep(1500);
    assert.deepEqual(await react(), { listening: false, audio: 'off' }, 'the top bar opened the sound input');
    await page.evaluate(() => window.__studioTest.react.testBeat(false));
  });

  await check('top bar: Blackout with no projector open says so in the status line, not as a toast or an alert', async () => {
    assert.equal(await topBar().getByText('No projector', { exact: true }).count(), 1);
    await topBar().getByRole('button', { name: 'Blackout', exact: true }).click();
    await statusLine().getByRole('status').filter({ hasText: 'No projector open' }).waitFor({ timeout: 5000 });
    assert.equal(await page.locator('.toast').filter({ hasText: 'No projector open' }).count(), 0, 'Blackout with no projector raised a toast');
    assert.equal(await page.getByRole('alert').count(), 0, 'Blackout with no projector raised an alert');
    // It stays: there is no timer.
    await sleep(5000);
    assert.equal(await statusLine().getByText('No projector open', { exact: true }).count(), 1, 'the warning went by itself');
  });

  await check('top bar: four taps 400 ms apart read 150 BPM, and a typed tempo replaces it', async () => {
    const bpm = topBar().getByRole('button', { name: 'BPM', exact: true });
    const read = async () => parseFloat(await bpm.textContent());
    const tap = topBar().getByRole('button', { name: 'Tap', exact: true });
    // Clicked from inside the page on a 400 ms schedule: driven from here, each click's own latency (25 ms or more on a
    // busy machine) adds to the gap, and 425 ms apart honestly reads 141 BPM.
    await tap.waitFor();
    const tappedAt = await page.evaluate(async () => {
      const button = [...document.querySelectorAll('header.top-bar button')].find(b => b.textContent === 'Tap'), times = [];
      const start = performance.now();
      for (let i = 0; i < 4; i++) {
        await new Promise(r => setTimeout(r, Math.max(0, start + i * 400 - performance.now())));
        times.push(performance.now()); button.click();
      }
      return times;
    });
    await waitFor(async () => Math.abs((await read()) - 150) <= 8, 'the top bar to read about 150 BPM')
      .catch(async e => { throw new Error(`${e.message}: reads ${await bpm.textContent()}; taps ${tappedAt.map((t, i) => i ? Math.round(t - tappedAt[i - 1]) : 0).join(', ')} ms apart`); });
    const tapped = await read();
    assert.ok(Math.abs(tapped - 150) <= 8, `four taps 400 ms apart read ${tapped} BPM`);
    // The beat lights are drawn from the engine: one of the four is lit.
    await waitFor(async () => (await topBar().locator('.tb-beats i.on').count()) === 1, 'a beat light');
    // Typing a tempo changes the tempo only, as the sound strips' BPM field does: the saved tempo source stays as it was.
    const source = () => page.evaluate(() => JSON.parse(localStorage.getItem('reactivity') ?? '{}').tempo);
    const sourceBefore = await source();
    assert.equal(sourceBefore, 'tap', 'Tap saves Tap as the tempo source');
    await bpm.click();
    const typed = topBar().getByLabel('Type a tempo', { exact: true });
    await typed.fill('120'); await typed.press('Enter');
    await waitFor(async () => (await read()) === 120, 'the typed tempo to show');
    assert.equal(await source(), sourceBefore, 'typing a tempo changed the saved tempo source');
    assert.equal(await bpm.isVisible(), true);
  });

  // ---- Studio keys, and Meridian's moves ----
  // Create's instruments and layer presets are two chips of the library panel; Create has no drawer of its own.
  const layersButton = page.getByRole('button', { name: 'Toggle layer list', exact: true });
  await check('Studio: l hides the library panel and shows it again, with a toolbar button focused; the layers button toggles the layer list', async () => {
    assert.equal(await page.locator('aside[popover]').count(), 0, 'Create has a library popover of its own');
    await bodyFocus(); await page.keyboard.press('l');
    await waitFor(panelCollapsed, 'l to collapse the library panel', 3000);
    await bodyFocus(); await page.keyboard.press('l');
    await waitFor(async () => !(await panelCollapsed()), 'l to show the library panel again', 3000);
    const before = await layersButton.getAttribute('aria-expanded');
    await layersButton.click();
    await waitFor(async () => (await layersButton.getAttribute('aria-expanded')) !== before, 'the layer list to toggle');
    await layersButton.click();
    await waitFor(async () => (await layersButton.getAttribute('aria-expanded')) === before, 'the layer list to toggle back');
  });

  await check('Studio: typing brief into the project name changes the name and opens nothing', async () => {
    const name = page.getByLabel('Project name', { exact: true });
    const shell = await page.locator('.studio-shell').getAttribute('class');
    await name.fill(''); await name.focus(); await page.keyboard.type('brief');
    await page.keyboard.press('Enter');
    await namedBrief();
    assert.equal(await panelCollapsed(), false, 'the library panel stays as it was');
    assert.equal(await page.locator('.studio-shell').getAttribute('class'), shell, 'f and i neither focus the viewer nor hide the inspector');
  });

  /** Presses a slider far from its knob, drags a fifth of the line and comes back, leaving it as it was. The whole range is 240 px of drag; Output, played live, keeps to its line. */
  const pressSlider = async (slider, where, { upright = false, keeps = true } = {}) => {
    await slider.scrollIntoViewIfNeeded();
    const min = Number(await slider.getAttribute('min')), max = Number(await slider.getAttribute('max')), at = async () => (Number(await slider.inputValue()) - min) / (max - min);
    const box = await slider.boundingBox(), from = await at(), way = from > .5 ? -1 : 1;
    // Along the line as a fraction of it, and how far off it. The press is far from the knob, with room to drag.
    const to = (along, off, steps = 5) => page.mouse.move(...(upright ? [box.x + box.width / 2 + off, box.y + box.height * (1 - along)] : [box.x + box.width * along, box.y + box.height / 2 + off]), { steps });
    const start = way > 0 ? .7 : .3;
    await to(start, 0, 1); await page.mouse.down(); await sleep(60);
    assert.equal(await at(), from, `${where}: the press moved it`);
    await to(start + way * .2, 0);
    const moved = (await at() - from) * way;
    await to(start, 120); // well off the line: still held
    const back = await at();
    await page.mouse.up(); await sleep(60);
    const long = upright ? box.height : box.width, want = .2 * long / (upright || where === 'Output' ? long - 12 : 240);
    assert.ok(Math.abs(moved - want) < .05, `${where}: a fifth of the line moved it ${moved.toFixed(2)}, not ${want.toFixed(2)}`);
    assert.ok(Math.abs(back - from) < .03, `${where}: back at the start it is ${back.toFixed(2)}, not ${from.toFixed(2)}`);
    if (keeps) assert.ok(await slider.evaluate(el => el === document.activeElement), `${where}: the arrow keys do not have it`);
  };
  await check('a press anywhere on a slider changes nothing, and the drag moves it from where it is', async () => {
    await page.locator('.inspector-tabs').getByRole('button', { name: 'Effects', exact: true }).click();
    await pressSlider(page.getByRole('slider', { name: 'Opacity', exact: true }), 'Create');
    await go('Live');
    await pressSlider(page.locator('.live-control input[type="range"]:enabled:visible').first(), 'Camera');
    await pressSlider(page.getByRole('slider', { name: 'Projector master', exact: true }), 'Output', { keeps: false });
    await go('Studio');
  });

  await check('⌘S writes the named file, and the top bar reads Saved until the next edit', async () => {
    const file = path.join(out, 'saved.formfield');
    await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }); }, file);
    const state = topBar().locator('.tb-doc-line [role=status]');
    try {
      await bodyFocus(); await page.keyboard.press('ControlOrMeta+s');
      await waitFor(async () => (await state.textContent()) === 'Saved', 'the top bar to read Saved after the first save');
      assert.match(await state.getAttribute('title'), /^Saved to saved\.formfield at /);
      assert.equal(await page.locator('.toast').count(), 0, 'saving raised a toast');
      // An edit brings the autosave wording back; ⌘S on the now named file says Saved again, with no dialog.
      await page.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, name: 'brief saved' })));
      await waitFor(async () => (await state.textContent()) === 'Autosaved', 'the autosave wording after an edit');
      await app.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => { throw new Error('a named file asked for a name'); }; });
      await bodyFocus(); await page.keyboard.press('ControlOrMeta+s');
      await waitFor(async () => (await state.textContent()) === 'Saved', 'the top bar to read Saved after ⌘S on the named file');
      assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).name, 'brief saved', 'the named file was not written');
      assert.equal(await page.locator('.toast').count(), 0, 'saving raised a toast');
    } finally {
      await app.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => ({ canceled: true, filePath: undefined }); });
    }
  });

  // ---- the views over the command list ----
  await check('? opens the shortcut sheet, Esc closes it, and focus goes back to the button it was opened from', async () => {
    await bodyFocus(); await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: 'Shortcuts', exact: true });
    await sheet.waitFor();
    for (const group of ['File', 'Edit', 'View', 'Output']) await sheet.getByRole('region', { name: group, exact: true }).waitFor();
    await sheet.getByText('Blackout', { exact: true }).waitFor();
    await snapshot('shortcut-sheet');
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Toggle layer list', 'focus went back to the opener');
  });

  await check('⌘3 shows Map and ⌘1 comes back to Studio', async () => {
    await bodyFocus(); await page.keyboard.press('ControlOrMeta+3');
    await page.getByRole('region', { name: 'Map', exact: true }).waitFor();
    await page.keyboard.press('ControlOrMeta+1');
    await page.getByLabel('Project name', { exact: true }).waitFor();
    assert.equal(await page.locator('.live-shell').count(), 0);
  });

  await check('Studio: with a Meridian layer selected, n presses the Next move while held', async () => {
    await panel().getByRole('button', { name: 'Instruments', exact: true }).click();
    await panel().getByRole('button', { name: 'Add Meridian', exact: true }).click();
    assert.equal(await panelCollapsed(), false, 'adding an instrument collapsed the library');
    const next = page.getByRole('region', { name: 'Moves', exact: true }).getByRole('button', { name: /^Next/ });
    await next.waitFor();
    const hold = page.getByRole('region', { name: 'Moves', exact: true }).getByRole('button', { name: /^Hold/ });
    assert.equal(await pressed(next), 'false');
    await bodyFocus();
    await page.keyboard.down('n');
    await waitFor(async () => (await pressed(next)) === 'true', 'Next to read as pressed');
    assert.equal(await pressed(hold), 'false', 'only the matching move is pressed');
    await snapshot('studio-meridian-move');
    // A composition with Meridian: the status line shows its flash guard, off by default.
    await statusLine().getByText('Meridian flash guard off', { exact: true }).waitFor({ timeout: 3000 });
    await page.keyboard.up('n');
    await waitFor(async () => (await pressed(next)) === 'false', 'Next to be released');
  });

  // ---- Live ----
  await check('Live: Open output opens a projector window and Close output closes it', async () => {
    await go('Live');
    await page.getByRole('region', { name: 'Live', exact: true }).waitFor();
    const open = page.getByRole('button', { name: 'Open output', exact: true });
    await waitFor(async () => (await open.count()) === 1 && await open.isEnabled(), 'Live Open output to be enabled');
    const win = await outputWindow(open);
    const close = page.getByRole('button', { name: 'Close output', exact: true });
    await close.waitFor();
    assert.equal(app.windows().filter(w => !w.isClosed()).length, 2);
    await closeAndWait(win, close, open);
  });

  // ---- Map ----
  // ---- Blackout on B, and Escape on the projector window ----
  const blackoutButton = topBlackout; // the top bar's is the only Blackout button
  const focusWindow = url => app.evaluate(({ BrowserWindow }, url) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes(url)); w?.show(); w?.focus(); w?.webContents.focus(); }, url);
  let mapWall;
  await check('Map: Open output opens a projector window; Escape on it leaves it open', async () => {
    await go('Map');
    await page.getByRole('region', { name: 'Map', exact: true }).waitFor();
    const open = page.getByRole('button', { name: 'Open output', exact: true });
    await waitFor(async () => (await open.count()) === 1 && await open.isEnabled(), 'Map Open output to be enabled');
    // Blackout with the wall closed on Map is armed: the top bar and the status line say so, and the wall opens dark. Off again before it opens.
    await topBlackout().click();
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'true' && b.text === 'Blackout on' && b.warned === 1; }, 'Blackout armed with the wall closed', 3000);
    await topBlackout().click();
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'false' && b.warned === 0; }, 'Blackout disarmed', 3000);
    mapWall = await outputWindow(open);
    await mapWall.waitForURL(/#map-output/);
    await page.getByRole('button', { name: 'Close output', exact: true }).waitFor();
    assert.equal(app.windows().filter(w => !w.isClosed()).length, 2);
    await mapWall.waitForSelector('canvas');
    await focusWindow('map-output'); await sleep(300);
    await mapWall.keyboard.press('Escape');
    await sleep(800);
    assert.equal(mapWall.isClosed(), false, 'Escape closed the projector window');
    assert.equal(await page.getByRole('button', { name: 'Close output', exact: true }).count(), 1);
    // An open output clears "No projector open", and the line shows the projector.
    await waitFor(async () => (await statusLine().getByText('No projector open', { exact: true }).count()) === 0, 'the warning to clear once the Map output opened', 5000);
    await statusLine().locator('.sl-projector').filter({ hasText: /^Projector (\d+ fps|open)/ }).waitFor({ timeout: 5000 });
  });

  await check('Map: B on the projector window toggles its Blackout', async () => {
    assert.equal(await pressed(blackoutButton()), 'false');
    await mapWall.keyboard.press('b');
    await waitFor(async () => (await pressed(blackoutButton())) === 'true', 'Blackout to turn on from the projector window');
    await mapWall.keyboard.press('b');
    await waitFor(async () => (await pressed(blackoutButton())) === 'false', 'Blackout to turn off from the projector window');
  });

  await check('Map: after a click on Open output, Space taps the tempo and the projector stays open (the button never kept the focus)', async () => {
    await focusMain(); await sleep(200);
    const close = page.getByRole('button', { name: 'Close output', exact: true });
    assert.equal(await close.evaluate(el => el === document.activeElement), false, 'the clicked Open output button (now Close output) has the focus');
    const before = await topBpm();
    await tapSpace(500);
    await sleep(800);
    assert.equal(mapWall.isClosed(), false, 'Space closed the projector window');
    assert.equal(await close.count(), 1);
    await waitFor(async () => Math.abs((await topBpm()) - 120) <= 8, 'four Space taps 500 ms apart to read about 120 BPM')
      .catch(async e => { throw new Error(`${e.message}: reads ${await topBpm()} (was ${before})`); });
  });

  await check('Map: after a click on the top bar\'s Blackout, Space taps the tempo and never toggles Blackout; the top bar and status line show Blackout on', async () => {
    assert.equal(await pressed(blackoutButton()), 'false');
    await topBlackout().click();
    await waitFor(async () => (await pressed(blackoutButton())) === 'true', 'Blackout to be on from the top bar');
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'true' && b.text === 'Blackout on' && b.warned === 1; }, 'the top bar and the status line to show Blackout on', 3000)
      .catch(async e => { throw new Error(`${e.message}: ${JSON.stringify(await blackoutShown())}`); });
    assert.equal(await topBlackout().evaluate(el => el === document.activeElement), false, 'the clicked Blackout button has the focus');
    const before = await topBpm();
    await tapSpace(400);
    await sleep(600);
    assert.equal(await pressed(blackoutButton()), 'true', 'Space toggled Blackout');
    await waitFor(async () => Math.abs((await topBpm()) - 150) <= 8, 'four Space taps 400 ms apart to read about 150 BPM')
      .catch(async e => { throw new Error(`${e.message}: reads ${await topBpm()} (was ${before})`); });
    await topBlackout().click();
    await waitFor(async () => (await pressed(blackoutButton())) === 'false', 'Blackout to be off again');
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'false' && b.text === 'Blackout' && b.warned === 0; }, 'the Blackout on state to clear', 3000);
  });

  await check('Map: Close output closes the projector window', async () => {
    await closeAndWait(mapWall, page.getByRole('button', { name: 'Close output', exact: true }), page.getByRole('button', { name: 'Open output', exact: true }));
  });

  await check('Studio: b with no projector open says so, in focus mode too, where the status line stays on screen', async () => {
    await go('Studio');
    await page.getByLabel('Project name', { exact: true }).waitFor();
    assert.equal(await statusLine().getByText('No projector open', { exact: true }).count(), 0, 'the warning is already up');
    await bodyFocus(); await page.keyboard.press('f');
    await page.getByRole('button', { name: 'Exit focus mode', exact: true }).waitFor();
    assert.equal(await topBar().isVisible(), false, 'focus mode keeps the top bar');
    assert.equal(await statusLine().isVisible(), true, 'focus mode hides the status line');
    const line = await statusLine().boundingBox(), viewport = await page.evaluate(() => innerHeight);
    assert.ok(Math.abs(line.y + line.height - viewport) <= 1, `the status line is not at the foot of the window in focus mode: ${JSON.stringify(line)}`);
    const host = await page.locator('.preview-host').boundingBox();
    assert.ok(host.y + host.height <= line.y + 1, `the preview runs under the status line in focus mode: ${JSON.stringify({ host, line })}`);
    await page.keyboard.press('b');
    await statusLine().getByText('No projector open', { exact: true }).waitFor({ timeout: 5000 });
    await snapshot('studio-focus-no-projector');
    assert.equal(await statusLine().locator('.sl-projector').count(), 0, 'the line still shows a projector');
    await page.keyboard.press('f');
    await page.getByRole('button', { name: 'Focus preview', exact: true }).waitFor();
    await go('Map');
    await page.getByRole('region', { name: 'Map', exact: true }).waitFor();
    assert.equal(await pressed(blackoutButton()), 'false');
  });

  const tool = name => page.getByRole('toolbar', { name: 'Tools', exact: true }).getByRole('button', { name, exact: true });
  await check('Map: r selects the Rectangle tool', async () => {
    await stageOf().waitFor();
    assert.equal(await pressed(tool('Select')), 'true');
    await page.getByLabel('Stage area', { exact: true }).focus();
    await page.keyboard.press('r');
    await waitFor(async () => (await pressed(tool('Rectangle'))) === 'true', 'the Rectangle tool to be chosen');
    assert.equal(await pressed(tool('Select')), 'false');
    await page.keyboard.press('v');
    await waitFor(async () => (await pressed(tool('Select'))) === 'true', 'the Select tool to come back');
  });

  await check('Map: Space taps the tempo, and four taps 400 ms apart read about 150 BPM', async () => {
    const bpm = page.getByLabel('BPM', { exact: true }).first();
    await bpm.waitFor();
    const read = async () => (await bpm.evaluate(el => 'value' in el && el.value !== undefined && el.tagName === 'INPUT' ? `${el.value} BPM` : el.textContent)).trim();
    // The checks before left the tempo at 150: type another first, so the taps must change it.
    await topBar().getByRole('button', { name: 'BPM', exact: true }).click();
    await topBar().getByLabel('Type a tempo', { exact: true }).fill('100');
    await page.keyboard.press('Enter');
    await waitFor(async () => Math.abs((await topBpm()) - 100) < 0.5, 'the typed tempo of 100');
    const before = await read();
    assert.notEqual(before, '150 BPM', 'the readout already shows the tapped tempo');
    await page.getByLabel('Stage area', { exact: true }).focus();
    for (let i = 0; i < 4; i++) { if (i) await sleep(400); await page.keyboard.press('Space'); }
    await waitFor(async () => Math.abs(parseInt(await read(), 10) - 150) <= 8, 'the BPM readout to read about 150').catch(() => {});
    const tapped = parseInt(await read(), 10);
    assert.ok(Math.abs(tapped - 150) <= 8, `four taps 400 ms apart read ${tapped} BPM`);
  });

  await check('Map: 1 switches to scene 1 when two scenes exist', async () => {
    const scenes = page.getByRole('toolbar', { name: 'Scenes', exact: true });
    await scenes.getByRole('button', { name: '+ Scene', exact: true }).click();
    await scenes.getByRole('button', { name: '+ Scene', exact: true }).click();
    const one = scenes.getByRole('button', { name: /Scene 1$/ }), two = scenes.getByRole('button', { name: /Scene 2$/ });
    await waitFor(async () => (await pressed(two)) === 'true', 'scene 2 to be the one on stage');
    assert.equal(await pressed(one), 'false');
    await page.getByLabel('Stage area', { exact: true }).focus();
    await page.keyboard.press('1');
    await waitFor(async () => (await pressed(one)) === 'true', 'scene 1 to be the one on stage');
    assert.equal(await pressed(two), 'false');
    await page.keyboard.press('2');
    await waitFor(async () => (await pressed(two)) === 'true', 'scene 2 to come back');
  });

  // ---- Perform ----
  let wall;
  const view = () => page.evaluate(() => window.__studioTest.perform());
  await check('Perform: Space with the show stopped taps the tempo and starts nothing, also after a click on a toolbar button', async () => {
    await go('Perform');
    await page.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    const before = await view();
    assert.equal(before.running, false);
    await page.getByRole('region', { name: 'Perform', exact: true }).click({ position: { x: 4, y: 44 } }); // the bar's bare edge, below the toolbar
    const bpmBefore = await topBpm();
    await tapSpace(500);
    await sleep(300);
    const after = await view();
    assert.equal(after.running, false);
    await waitFor(async () => Math.abs((await topBpm()) - 120) <= 8, 'four Space taps 500 ms apart to read about 120 BPM in Perform')
      .catch(async e => { throw new Error(`${e.message}: reads ${await topBpm()} (was ${bpmBefore})`); });
    assert.equal(await page.getByRole('button', { name: 'Start show' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'End show' }).count(), 0);
  });

  // Amber needs a running show: one shape in Map, zone 1 on it, two scenes with a look in zone 1.
  await go('Map');
  await check('Perform: a one-zone show can be built and started', async () => {
    const stage = stageOf();
    await stage.waitFor();
    const r = await stage.evaluate(c => { const b = c.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height }; });
    const at = (fx, fy) => [r.left + fx * r.width, r.top + fy * r.height];
    await tool('Rectangle').click();
    await page.mouse.move(...at(.1, .15)); await page.mouse.down();
    await page.mouse.move(...at(.25, .4), { steps: 4 }); await page.mouse.move(...at(.4, .6), { steps: 4 }); await page.mouse.up();
    await tool('Select').click();
    await go('Perform');
    await page.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Choose the place for zone 1' }).click();
    await page.getByRole('menuitem', { name: 'Shape 1', exact: true }).click();
    const cell = (row, zone) => page.locator(`[data-cell="${row}-${zone}"]`);
    for (const row of [0, 1]) {
      await page.getByRole('button', { name: 'Add scene' }).click();
      await cell(row, 0).click();
      await panel().getByRole('button', { name: 'All', exact: true }).click();
      await unfold(panel(), 'preset:salt-mandala'); await panel().locator('.lib-item[data-look="preset:salt-mandala"]').click();
      await page.locator(`[data-cell="${row}-0"][data-filled="true"]`).waitFor({ timeout: 4000 });
    }
    // Looks are prepared on the projector's picture: the wall must be open before the show can arm a scene.
    const openWall = page.getByRole('button', { name: 'Open output', exact: true });
    await waitFor(async () => await openWall.isEnabled(), 'Open output to be enabled');
    wall = await outputWindow(openWall);
    await page.getByRole('button', { name: 'Close output', exact: true }).waitFor();
    const start = page.getByRole('button', { name: 'Start show' });
    await waitFor(async () => await start.isEnabled(), 'Start show to be enabled');
    await start.click();
    await page.getByRole('button', { name: 'End show' }).waitFor();
    assert.equal((await view()).running, true);
    await snapshot('perform-running');
    await topBar().getByText('On projector', { exact: true }).waitFor();
    await topBar().screenshot({ path: path.join(out, 'topbar-on-projector.png') });
  });

  await check('Perform: 1 held then released lights amber strip 1 while it waits and clears it once it lands', async () => {
    const amber = page.getByRole('button', { name: 'Amber 1', exact: true });
    const flashing = async () => /\bflash\b/.test(await amber.getAttribute('class'));
    // The room stays black until Send All and Bank next: bring the first scene in, as a performer would.
    await page.evaluate(() => window.__studioTest.react.testBeat(true));
    await page.getByRole('button', { name: 'Send All', exact: true }).click();
    await waitFor(async () => (await view()).controls.ready, 'Send All to be read');
    await waitFor(async () => (await view()).armed.length >= 1, 'the first scene to arm', 20000);
    await page.getByRole('button', { name: 'Bank next', exact: true }).click();
    await waitFor(async () => (await view()).launcher.sceneIndex === 0, 'the first scene to land', 20000);
    const first = (await view()).launcher.playing[0];
    assert.notEqual(first, null);
    assert.equal(await flashing(), false, 'amber strip 1 is steady once its clip plays');
    await page.getByRole('region', { name: 'Perform', exact: true }).click({ position: { x: 4, y: 44 } }); // the bar's bare edge, below the toolbar
    await page.keyboard.down('Digit1');
    await waitFor(flashing, 'amber strip 1 to light');
    await snapshot('perform-amber');
    await page.keyboard.up('Digit1');
    await waitFor(async () => (await view()).launcher.playing[0] !== first, 'the next clip to land in zone 1', 20000);
    await waitFor(async () => !(await flashing()), 'amber strip 1 to clear');
  });

  await check('Perform: during a show a press on a fader changes nothing, and the drag moves it from where it is', async () => {
    await pressSlider(page.getByRole('slider', { name: 'Fader 1', exact: true }), 'Fader 1', { upright: true });
    await pressSlider(page.getByRole('slider', { name: 'Master', exact: true }), 'Master', { upright: true });
  });

  await check('Perform: B blacks out with a clip menu open, and the menu stays open', async () => {
    await page.locator('[data-cell="0-0"]').click({ button: 'right' });
    const menu = page.getByRole('menu', { name: /options$/ });
    await menu.waitFor();
    assert.equal((await blackoutShown()).pressed, 'false');
    await page.keyboard.press('b');
    await waitFor(async () => (await blackoutShown()).pressed === 'true', 'Blackout to be on from B with the clip menu open', 3000);
    assert.equal(await menu.count(), 1, 'B closed the clip menu');
    await page.keyboard.press('b');
    await waitFor(async () => (await blackoutShown()).pressed === 'false', 'Blackout to be off from a second B', 3000);
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
  });

  // Leaving Map closes its wall unless a show is running: during the show it stays open on every screen.
  await check('Studio: during a show, typing brief in the project name leaves Blackout alone; b on the page or on a focused slider toggles the Map projector\'s Blackout', async () => {
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => !x.webContents.getURL().includes('#')); w?.focus(); w?.webContents.focus(); }); await sleep(200);
    const toMap = async () => { await go('Map'); await page.getByRole('region', { name: 'Map', exact: true }).waitFor(); };
    await toMap();
    assert.equal(await pressed(blackoutButton()), 'false');
    await go('Studio');
    const name = page.getByLabel('Project name', { exact: true });
    await name.waitFor();
    await name.fill(''); await name.focus(); await page.keyboard.type('brief');
    await page.keyboard.press('Enter');
    await namedBrief();
    await sleep(300);
    await toMap();
    assert.equal(await pressed(blackoutButton()), 'false', 'b typed in a text field toggled Blackout');
    await go('Studio');
    await bodyFocus(); await page.keyboard.press('b');
    await toMap();
    await waitFor(async () => (await pressed(blackoutButton())) === 'true', 'Blackout to be on after b on the page');
    await go('Studio');
    await bodyFocus(); await page.keyboard.press('b');
    await toMap();
    await waitFor(async () => (await pressed(blackoutButton())) === 'false', 'Blackout to be off after a second b');
    // A slider keeps B: touching a control must never silence Blackout.
    await go('Studio');
    const slider = page.locator('#inspector-panel input[type="range"]:not([disabled])').first();
    await slider.waitFor();
    const sliderValue = await slider.inputValue();
    await slider.focus(); await page.keyboard.press('b');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('type')), 'range', 'focus stayed on the slider');
    assert.equal(await slider.inputValue(), sliderValue, 'b left the slider alone');
    await toMap();
    await waitFor(async () => (await pressed(blackoutButton())) === 'true', 'Blackout to be on after b on a focused slider');
    await go('Studio');
    await slider.focus(); await page.keyboard.press('b');
    await toMap();
    await waitFor(async () => (await pressed(blackoutButton())) === 'false', 'Blackout to be off after a second b on the slider');
    await go('Perform');
    await page.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    assert.equal((await view()).running, true, 'the show is still running');
  });

  await check('Create: B with the Map projector open shows Blackout on in the top bar and the status line; a click on Blackout then Space plays, not Blackout', async () => {
    await go('Studio'); await shown('Create');
    await bodyFocus(); await page.keyboard.press('b');
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'true' && b.text === 'Blackout on' && b.warned === 1; }, 'Blackout on in the top bar and the status line', 3000)
      .catch(async e => { throw new Error(`${e.message}: ${JSON.stringify(await blackoutShown())}`); });
    await page.mouse.move(2, 400); await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    await page.screenshot({ path: path.join(out, 'blackout-on.png') });
    await page.keyboard.press('b');
    await waitFor(async () => { const b = await blackoutShown(); return b.pressed === 'false' && b.text === 'Blackout' && b.warned === 0; }, 'Blackout off and its warning gone', 3000);
    // A pointer click on the top bar's Blackout leaves the focus where it was: Space then plays or pauses.
    await page.evaluate(() => document.activeElement?.blur());
    const badge = page.locator('.viewer-options .live-badge');
    const playingBefore = (await badge.textContent()).trim();
    await topBlackout().click();
    await waitFor(async () => (await blackoutShown()).pressed === 'true', 'Blackout on from the top bar in Create', 3000);
    await page.keyboard.press('Space');
    await waitFor(async () => (await badge.textContent()).trim() !== playingBefore, 'Space to toggle play', 3000)
      .catch(async e => { throw new Error(`${e.message}: reads ${await badge.textContent()}, focus on ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))}`); });
    await sleep(300);
    assert.equal((await blackoutShown()).pressed, 'true', 'Space toggled Blackout in Create');
    await page.keyboard.press('Space');
    await waitFor(async () => (await badge.textContent()).trim() === playingBefore, 'Space to toggle play back', 3000);
    await topBlackout().click();
    await waitFor(async () => (await blackoutShown()).pressed === 'false', 'Blackout off again', 3000);
    await go('Perform');
    await page.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    assert.equal((await view()).running, true, 'the show is still running');
  });

  await check('Search: b and Space type in its field; ⌘K, black, Enter toggles the Map projector\'s Blackout and focus goes back', async () => {
    await go('Map'); await page.getByRole('region', { name: 'Map', exact: true }).waitFor();
    assert.equal(await pressed(blackoutButton()), 'false');
    const search = page.getByRole('combobox', { name: 'Search commands', exact: true });
    const run = async query => {
      await page.getByLabel('Stage area', { exact: true }).focus();
      await page.keyboard.press('ControlOrMeta+k');
      await search.waitFor();
      await page.keyboard.type(query);
      await page.getByRole('option', { selected: true }).filter({ hasText: 'Blackout' }).waitFor();
      await snapshot('command-search');
      await page.keyboard.press('Enter');
      await search.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Stage area', 'focus went back to the opener');
    };
    await page.getByLabel('Stage area', { exact: true }).focus();
    await page.keyboard.press('ControlOrMeta+k');
    await search.waitFor();
    await page.keyboard.type('b '); await sleep(300);
    assert.equal(await search.inputValue(), 'b ', 'b and Space typed into the search field');
    assert.equal(await pressed(blackoutButton()), 'false', 'b in the search field toggled Blackout');
    await page.keyboard.press('Escape'); await search.waitFor({ state: 'hidden' });
    await run('black');
    await waitFor(async () => (await pressed(blackoutButton())) === 'true', 'Blackout to be on from the search');
    await run('black');
    await waitFor(async () => (await pressed(blackoutButton())) === 'false', 'Blackout to be off from the search');    await go('Perform'); await page.getByRole('region', { name: 'Perform', exact: true }).waitFor();
  });

  await check('Perform: Close projector closes the wall window', async () => {
    await closeAndWait(wall, page.getByRole('button', { name: 'Close output', exact: true }), page.getByRole('button', { name: 'Open output', exact: true }));
  });

  await check('the shape-edit bar appears under the top bar when a Map shape is edited in Studio', async () => {
    await page.getByRole('button', { name: 'End show' }).click();
    await page.getByRole('button', { name: 'End show now' }).click();
    await waitFor(async () => !(await view()).running, 'the show to end');
    await go('Map'); await shown('Map');
    await page.getByRole('region', { name: 'Map', exact: true }).getByRole('button', { name: 'Shape 1', exact: true }).click();
    await openDevice(page, 'plays');
    // Looks on the Details card makes the shape the library's target: the header names it, and a click on a tile fills it.
    await page.getByRole('button', { name: 'Looks', exact: true }).click();
    assert.equal((await panel().locator('.lib-target').textContent()).trim(), 'Shape 1', 'the library header does not name the shape');
    await panel().getByRole('button', { name: 'All', exact: true }).click();
    await unfold(panel(), 'preset:salt-mandala'); await panel().locator('.lib-item[data-look="preset:salt-mandala"]').click();
    await waitFor(async () => (await page.getByRole('button', { name: 'Edit in Studio', exact: true }).count()) > 0, 'the shape to play the look');
    await page.getByRole('button', { name: 'Edit in Studio', exact: true }).click();
    const bar = page.locator('.shape-edit-bar');
    await bar.waitFor();
    assert.match(await bar.textContent(), /Editing Shape 1 from Map/);
    const top = await topBar().boundingBox(), box = await bar.boundingBox(), row = await page.locator('.studio-toolbar').boundingBox();
    assert.ok(box.y >= top.y + top.height - 1 && box.y + box.height <= row.y + row.height + 1, `the bar is not in the row under the top bar: ${JSON.stringify({ top, box, row })}`);
    assert.equal(await topBar().getByRole('button', { name: 'Create', exact: true }).getAttribute('aria-pressed'), 'true');
    await snapshot('studio-editing-shape');
    await bar.getByRole('button', { name: 'Back to Map' }).click();
    await shown('Map');
  });
} finally {
  if (consoleErrors.length) console.log(`note: ${consoleErrors.length} console error(s), first: ${consoleErrors[0].slice(0, 200)}`);
  await app.close().catch(() => {});
}

// The show is the app's, not Map's: after a restart its looks can be read on Create without Map ever being opened.
// The same profile is started again, with a show saved as Map's autosave: one shape playing one look.
{
  const v9 = JSON.parse(await fs.readFile(path.join(root, 'tests/fixtures/formats/show-v9.formshow'), 'utf8')), look = v9.sources[0];
  const show = { ...v9, shapes: [{ ...v9.shapes[0], sourceId: look.id, groupId: null }], sources: [look], groups: [], videos: [], scenes: [], sceneId: null, links: [], triggers: [], performance: { ...v9.performance, scenes: [], clips: [] } };
  await fs.writeFile(path.join(profile, 'map-autosave.formshow'), JSON.stringify(show));
  const again = await electron.launch({ args: [root, `--user-data-dir=${profile}`, '--mute-audio'], env });
  try {
    const win = await again.firstWindow();
    win.setDefaultTimeout(15000);
    const restartErrors = [];
    win.on('pageerror', e => restartErrors.push(String(e)));
    await win.getByLabel('Project name', { exact: true }).waitFor();
    await win.waitForFunction(() => window.__studioTest?.showLooks?.() === 1, null, { timeout: 15000 }).catch(() => {});
    assert.equal(await win.evaluate(() => window.__studioTest.showLooks()), 1, 'the saved show\'s look cannot be read from Create');
    assert.equal(await win.getByRole('region', { name: 'Map', exact: true }).count(), 0, 'Map was opened');
    const lib = win.locator('aside.lib');
    await lib.getByRole('button', { name: 'Show', exact: true }).click();
    await win.waitForFunction(() => document.querySelectorAll('aside.lib .lib-item').length === 1, null, { timeout: 5000 }).catch(() => {});
    assert.equal(await lib.locator('.lib-item').count(), 1, 'This show does not list the show\'s one look');
    assert.equal(await lib.locator('.lib-item').getAttribute('data-look'), `look:${look.id}`);
    assert.equal((await lib.locator('.lib-item .lib-note').textContent()).trim(), '1 use');
    assert.equal(await win.locator('header.top-bar').getByRole('button', { name: 'Create', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.deepEqual(restartErrors, [], 'page errors after the restart');
    checks.push('after a restart, the saved show\'s looks can be read on Create without opening Map, and This show lists its one look with 1 use');
    console.log('PASS after a restart, the saved show\'s looks can be read on Create without opening Map, and This show lists its one look with 1 use');
  } finally { await again.close().catch(() => {}); }
}
// At the 960 × 640 minimum window, with nothing saved, the library starts as its strip and Create's centre keeps at least 480 px.
{
  const fresh = path.join(out, 'profile-small');
  await fs.mkdir(fresh, { recursive: true });
  const small = await electron.launch({ args: [root, `--user-data-dir=${fresh}`, '--mute-audio'], env });
  try {
    const win = await small.firstWindow();
    win.setDefaultTimeout(15000);
    await win.getByLabel('Project name', { exact: true }).waitFor();
    await small.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(960, 640));
    await win.reload();
    await win.getByLabel('Project name', { exact: true }).waitFor();
    const size = await win.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.deepEqual(size, { width: 960, height: 640 }, 'the window is not at its minimum');
    assert.equal(await win.locator('aside.lib').getAttribute('data-shown'), 'false', 'the library is not collapsed at the minimum window');
    assert.equal(Math.round((await win.locator('aside.lib').boundingBox()).width), 28);
    const centre = await win.locator('.center-panel').boundingBox();
    assert.ok(centre.width >= 480, `Create's centre is ${centre.width} px at 960 × 640`);
    await win.screenshot({ path: path.join(out, 'library-960.png') });
    checks.push('at the 960 × 640 minimum window the library starts collapsed and Create\'s centre keeps at least 480 px');
    console.log('PASS at the 960 × 640 minimum window the library starts collapsed and Create\'s centre keeps at least 480 px');
  } finally { await small.close().catch(() => {}); }
}
// Dragging looks from the library: onto Perform cells and Map shapes, by reference (one look in the show, many uses).
// Real drags: Playwright's mouse drives Chromium's own drag and drop, so dragstart carries the look's data as it would by hand.
{
  const fresh = path.join(out, 'profile-drag'), shots = path.join(root, 'work/shell/library');
  await fs.mkdir(fresh, { recursive: true }); await fs.mkdir(shots, { recursive: true });
  const dragApp = await electron.launch({ args: [root, `--user-data-dir=${fresh}`, '--mute-audio'], env });
  const run = async (name, fn) => { await fn(); checks.push(name); console.log('PASS ' + name); };
  try {
    const win = await dragApp.firstWindow();
    win.setDefaultTimeout(15000);
    const dragErrors = [];
    win.on('pageerror', e => dragErrors.push(String(e)));
    await win.setViewportSize({ width: 1512, height: 982 }).catch(() => {});
    await win.getByLabel('Project name', { exact: true }).waitFor();
    const lib = win.locator('aside.lib'), bar = win.locator('header.top-bar'), line = win.locator('footer.status-line');
    const show = () => win.evaluate(() => window.__studioTest.show());
    const until = async (test, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await test()) return; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(40); } };
    const tile = value => lib.locator(`.lib-item[data-look="${value}"]`);
    const cell = (row, zone) => win.locator(`[data-cell="${row}-${zone}"]`);
    const lit = () => win.evaluate(() => document.querySelectorAll('.drop-ok, .drop-over').length);
    const dragging = () => win.evaluate(() => 'dragLook' in document.body.dataset);
    /** Presses on the element and moves the pointer to a point, the drag still held. */
    const hold = async (from, x, y) => {
      const a = await from.boundingBox();
      await win.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await win.mouse.down();
      await win.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 3 });
      await win.mouse.move(x, y, { steps: 8 });
    };
    const centreOf = async el => { const b = await el.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    let lookId;

    await bar.getByRole('button', { name: 'Perform', exact: true }).click();
    await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    await win.getByRole('button', { name: 'Add scene' }).click();
    await cell(0, 1).waitFor();

    await run('library drag: a preset dropped on a Perform cell places a clip with a new look of its own', async () => {
      await lib.getByRole('button', { name: 'All', exact: true }).click();
      await unfold(win, 'preset:salt-mandala'); await tile('preset:salt-mandala').scrollIntoViewIfNeeded();
      await tile('preset:salt-mandala').dragTo(cell(0, 0));
      await until(async () => (await show()).performance.clips.length === 1, 'the cell to take the preset');
      const s = await show();
      assert.equal(s.sources.length, 1);
      lookId = s.sources[0].id;
      assert.equal(s.performance.clips[0].sourceId, lookId);
      assert.equal(await lit(), 0, 'a target stayed lit after the drop');
      assert.equal(await dragging(), false);
    });

    await run('library drag: the show\'s own look dropped on a second cell plays by reference: one source, two clips, 2 uses', async () => {
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
      await tile(`look:${lookId}`).dragTo(cell(0, 1));
      await until(async () => (await show()).performance.clips.length === 2, 'the second cell to take the look');
      const s = await show();
      assert.equal(s.sources.length, 1, 'the look was copied');
      assert.deepEqual(s.performance.clips.map(c => c.sourceId), [lookId, lookId]);
      await until(async () => (await tile(`look:${lookId}`).locator('.lib-note').textContent()).trim() === '2 uses', 'the tile to read 2 uses');
    });

    await run('library drag: mid-drag over the grid every cell is outlined and the one under the pointer more firmly; Escape clears it all', async () => {
      await hold(tile(`look:${lookId}`), ...(await centreOf(cell(0, 2))));
      await until(dragging, 'body[data-drag-look] while dragging', 3000);
      await until(async () => (await cell(0, 2).getAttribute('class')).includes('drop-over'), 'the cell under the pointer to be drop-over', 3000);
      assert.ok((await win.locator('.pf-cell.drop-ok').count()) >= 2, 'the cells are not lit');
      assert.equal(await bar.evaluate(el => getComputedStyle(el).opacity), '1', 'the top bar dimmed');
      assert.equal(await line.evaluate(el => getComputedStyle(el).opacity), '1', 'the status line dimmed');
      assert.equal(await lib.evaluate(el => getComputedStyle(el).opacity), '1', 'the library dimmed');
      assert.equal(await win.locator('.pf-status').evaluate(el => getComputedStyle(el).opacity), '0.6', 'the rest of the centre did not step back');
      await win.screenshot({ path: path.join(shots, 'drag-perform.png') });
      await win.keyboard.press('Escape');
      await until(async () => !(await dragging()), 'Escape to clear body[data-drag-look]', 3000);
      assert.equal(await lit(), 0, 'a target stayed lit after Escape');
      // Let go away from every target.
      await win.mouse.move(...(await centreOf(win.locator('.pf-status'))), { steps: 4 }); await win.mouse.up();
      assert.equal((await show()).performance.clips.length, 2, 'the cancelled drag placed a clip');
    });

    await bar.getByRole('button', { name: 'Map', exact: true }).click();
    await win.getByRole('region', { name: 'Map', exact: true }).waitFor();
    const stage = win.getByLabel('Stage', { exact: true });
    await sleep(500); let r = await stage.boundingBox(); const at = (fx, fy) => [r.x + fx * r.width, r.y + fy * r.height];
    await win.getByRole('toolbar', { name: 'Tools', exact: true }).getByRole('button', { name: 'Rectangle', exact: true }).click();
    await win.mouse.move(...at(.1, .15)); await win.mouse.down();
    await win.mouse.move(...at(.25, .4), { steps: 4 }); await win.mouse.move(...at(.4, .6), { steps: 4 }); await win.mouse.up();
    await win.getByRole('toolbar', { name: 'Tools', exact: true }).getByRole('button', { name: 'Select', exact: true }).click();
    await until(async () => (await show()).shapes.length === 1, 'the rectangle');
    r = await stage.boundingBox(); // with a shape there the rack is taller, and the stage lower

    await run('library drag: Map help says a drop changes the shape it lands on, or every selected shape', async () => {
      await tile(`look:${lookId}`).hover();
      await until(async () => (await line.locator('.sl-help').textContent()).endsWith('Click to fill the selected shapes, or drag onto any shape.'), 'the drop help in the status line', 3000)
        .catch(async e => { throw new Error(`${e.message}: reads "${await line.locator('.sl-help').textContent()}"`); });
    });

    await run('library drag: the same look dropped on a rectangle plays there by reference: shape.sourceId is its id, 3 uses', async () => {
      await hold(tile(`look:${lookId}`), ...at(.25, .4));
      await until(async () => (await win.locator('main.map-stage').getAttribute('class')).includes('drop-over'), 'the stage to be drop-over above the shape', 3000);
      assert.equal(await win.locator('.map-row.drop-ok').count(), 1, 'the shape\'s row is not lit');
      assert.equal(await win.locator('#device-rack').evaluate(el => getComputedStyle(el).opacity), '0.6', 'the devices did not step back');
      await win.screenshot({ path: path.join(shots, 'drag-map.png') });
      await win.mouse.up();
      await until(async () => (await show()).shapes[0].sourceId === lookId, 'the rectangle to play the look');
      assert.equal((await show()).sources.length, 1, 'the look was copied');
      await until(async () => (await tile(`look:${lookId}`).locator('.lib-note').textContent()).trim() === '3 uses', 'the tile to read 3 uses');
      assert.equal(await lit(), 0, 'a target stayed lit after the drop');
    });

    await run('library drag: a drop on empty stage changes nothing, says Drop on a shape., and leaves nothing lit', async () => {
      const before = await show();
      await lib.getByRole('button', { name: 'Camera', exact: true }).click();
      await tile('live').dragTo(stage, { targetPosition: { x: r.width * .8, y: r.height * .8 } });
      await line.locator('.sl-warn').filter({ hasText: /^Drop on a shape\.$/ }).waitFor({ timeout: 3000 });
      assert.deepEqual(await show(), before, 'the show changed');
      assert.equal(await lit(), 0, 'a target stayed lit');
      assert.equal(await dragging(), false);
    });

    await run('library drag: the camera dropped on the shape\'s row plays there, and the status line note clears', async () => {
      await tile('live').dragTo(win.locator('.map-row').first());
      await until(async () => (await show()).shapes[0].sourceId === 'live', 'the row\'s shape to play the camera');
      assert.equal(await line.locator('.sl-warn').filter({ hasText: /^Drop on a shape\.$/ }).count(), 0, 'the refusal stayed');
      assert.equal(await lit(), 0);
    });
    assert.deepEqual(dragErrors, [], 'page errors while dragging looks');
  } finally { await dragApp.close().catch(() => {}); }
}
// Create edits the show's looks: Add to show, the viewer and a double-click open a look of the show in Create, edited in
// place; Create's own composition, file and undo come back afterwards. During a running show the look opens as a draft.
{
  const fresh = path.join(out, 'profile-create-looks'), shots = path.join(root, 'work/shell/library');
  await fs.mkdir(fresh, { recursive: true }); await fs.mkdir(shots, { recursive: true });
  const createApp = await electron.launch({ args: [root, `--user-data-dir=${fresh}`, '--mute-audio'], env });
  const run = async (name, fn) => { await fn(); checks.push(name); console.log('PASS ' + name); };
  try {
    const win = await createApp.firstWindow();
    win.setDefaultTimeout(15000);
    const createErrors = [];
    win.on('pageerror', e => createErrors.push(String(e)));
    await win.setViewportSize({ width: 1512, height: 982 }).catch(() => {});
    await win.getByLabel('Project name', { exact: true }).waitFor();
    const lib = win.locator('aside.lib'), bar = win.locator('header.top-bar'), line = win.locator('footer.status-line');
    const show = () => win.evaluate(() => window.__studioTest.show());
    const studio = () => win.evaluate(() => window.__studioTest.studioDraft.get());
    const setOpacity = n => win.evaluate(n => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map((l, i) => i === 0 ? { ...l, opacity: n } : l) })), n);
    const until = async (test, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await test()) return; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(40); } };
    const tile = value => lib.locator(`.lib-item[data-look="${value}"]`);
    const lookBar = win.locator('.look-edit-bar');
    const addToShow = win.getByRole('button', { name: 'Add to show', exact: true });
    const keys = async combo => { await win.getByRole('button', { name: 'Toggle layer list', exact: true }).focus().catch(() => {}); await win.keyboard.press(combo); };
    await until(() => win.evaluate(() => !!window.__studioTest?.studioDraft), 'the Studio test hook');
    await win.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, name: 'Glass study' })));
    await setOpacity(0.8);
    let lookId;

    await run('Create: Add to show adds one look named after the composition, and Create then edits it: the bar reads its name and Not used', async () => {
      assert.equal(await addToShow.getAttribute('title'), 'Put this composition in the show as a look');
      await addToShow.click();
      await until(async () => (await show()).sources.length === 1, 'the look in the show');
      const s = await show();
      lookId = s.sources[0].id;
      assert.equal(s.sources[0].project.name, 'Glass study');
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
      assert.equal((await tile(`look:${lookId}`).locator('.lib-name').textContent()).trim(), 'Glass study');
      await lookBar.waitFor();
      assert.equal((await lookBar.locator('.look-edit-name').textContent()).trim(), 'Glass study · Not used');
      assert.equal(await addToShow.count(), 0, 'Add to show stays while a look is edited');
    });

    await run('Create: a change to the open look goes straight into the show (its revision goes up)', async () => {
      const before = (await show()).sources[0].revision;
      await setOpacity(0.4);
      await until(async () => (await show()).sources[0].revision > before, 'the revision to go up');
      assert.equal((await show()).sources[0].project.layers[0].opacity, 0.4);
    });

    await run('Create: ⌘3 then ⌘1 brings Create\'s own composition back, unchanged', async () => {
      await keys('ControlOrMeta+3');
      await win.getByRole('region', { name: 'Map', exact: true }).waitFor();
      await keys('ControlOrMeta+1');
      await win.getByLabel('Project name', { exact: true }).waitFor();
      assert.equal(await lookBar.count(), 0);
      assert.equal((await studio()).layers[0].opacity, 0.8, 'Create\'s own composition took the look\'s change');
      await addToShow.waitFor();
    });

    // A rectangle in Map playing the look, with the wall open, edited from Map first.
    await keys('ControlOrMeta+3');
    await win.getByRole('region', { name: 'Map', exact: true }).waitFor();
    const stage = win.getByLabel('Stage', { exact: true });
    await sleep(500); let r = await stage.boundingBox(); const at = (fx, fy) => [r.x + fx * r.width, r.y + fy * r.height];
    await win.getByRole('toolbar', { name: 'Tools', exact: true }).getByRole('button', { name: 'Rectangle', exact: true }).click();
    await win.mouse.move(...at(.1, .15)); await win.mouse.down();
    await win.mouse.move(...at(.25, .4), { steps: 4 }); await win.mouse.move(...at(.4, .6), { steps: 4 }); await win.mouse.up();
    await win.getByRole('toolbar', { name: 'Tools', exact: true }).getByRole('button', { name: 'Select', exact: true }).click();
    await until(async () => (await show()).shapes.length === 1, 'the rectangle');
    r = await stage.boundingBox(); // with a shape there the rack is taller, and the stage lower
    await tile(`look:${lookId}`).dragTo(stage, { targetPosition: { x: r.width * .25, y: r.height * .4 } });
    await until(async () => (await show()).shapes[0].sourceId === lookId, 'the rectangle to play the look');

    await run('Create: with the wall open, a look opened from the library takes the place of a shape\'s edit, keeps the wall open, and says On projector', async () => {
      const open = win.getByRole('button', { name: 'Open output', exact: true });
      await until(async () => (await open.count()) === 1 && await open.isEnabled(), 'Map Open output to be enabled');
      const opened = createApp.waitForEvent('window', { timeout: 15000 });
      await open.click();
      const wall = await opened;
      wall.on('pageerror', e => createErrors.push(`output: ${e}`));
      await win.getByRole('button', { name: 'Close output', exact: true }).waitFor();
      await win.locator('.map-row').first().click();
      await openDevice(win, 'plays');
      await win.getByRole('button', { name: 'Edit in Studio', exact: true }).click();
      await win.getByRole('button', { name: 'Back to Map', exact: true }).waitFor();
      await tile(`look:${lookId}`).click();
      await lookBar.waitFor();
      assert.equal((await lookBar.locator('.look-edit-name').textContent()).trim(), 'Glass study · 1 use');
      await lookBar.getByText('On projector', { exact: true }).waitFor();
      assert.equal(await bar.getByText('On projector', { exact: true }).count(), 1, 'the wall closed');
      const before = (await show()).sources[0].revision;
      await setOpacity(0.6);
      await until(async () => (await show()).sources[0].revision > before, 'the shape\'s look to take the change');
      assert.equal((await show()).shapes[0].sourceId, lookId, 'the shape plays the same look, with no further step');
      await win.screenshot({ path: path.join(shots, 'create-editing-look.png') });
      await lookBar.getByRole('button', { name: 'Done', exact: true }).click();
      await addToShow.waitFor();
      assert.equal((await studio()).layers[0].opacity, 0.8);
      assert.equal(await bar.getByText('On projector', { exact: true }).count(), 1, 'Done closed the wall');
      const closed = wall.waitForEvent('close', { timeout: 15000 });
      await keys('ControlOrMeta+3');
      await win.getByRole('button', { name: 'Close output', exact: true }).click();
      await closed;
    });

    await run('Create: during a Perform show a clicked look opens as a draft; the show\'s look changes only at Apply', async () => {
      await keys('ControlOrMeta+4');
      await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
      await win.getByRole('button', { name: 'Choose the place for zone 1' }).click();
      await win.getByRole('menuitem', { name: 'Shape 1', exact: true }).click();
      await win.getByRole('button', { name: 'Add scene' }).click();
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
      await tile(`look:${lookId}`).dragTo(win.locator('[data-cell="0-0"]'));
      await until(async () => (await show()).performance.clips.length === 1, 'the cell to take the look');
      const openWall = win.getByRole('button', { name: 'Open output', exact: true });
      await until(async () => await openWall.isEnabled(), 'Open output to be enabled');
      const opened = createApp.waitForEvent('window', { timeout: 15000 });
      await openWall.click();
      const wall = await opened;
      wall.on('pageerror', e => createErrors.push(`output: ${e}`));
      const start = win.getByRole('button', { name: 'Start show' });
      await until(async () => await start.isEnabled(), 'Start show to be enabled', 15000);
      await start.click();
      await win.getByRole('button', { name: 'End show' }).waitFor();
      await keys('ControlOrMeta+1');
      await win.getByLabel('Project name', { exact: true }).waitFor();
      await tile(`look:${lookId}`).click();
      const draftBar = win.locator('.shape-edit-bar');
      await draftBar.getByRole('button', { name: 'Apply to show', exact: true }).waitFor();
      await draftBar.getByRole('button', { name: 'Discard', exact: true }).waitFor();
      assert.match(await draftBar.textContent(), /Draft of Glass study/);
      const before = (await show()).sources.find(x => x.id === lookId).revision;
      await setOpacity(0.3);
      await sleep(300);
      assert.equal((await show()).sources.find(x => x.id === lookId).revision, before, 'the draft reached the show before Apply');
      await draftBar.getByRole('button', { name: 'Apply to show', exact: true }).click();
      await until(async () => (await show()).sources.find(x => x.id === lookId).revision > before, 'Apply to reach the show');
      assert.equal((await show()).sources.find(x => x.id === lookId).project.layers[0].opacity, 0.3);
      await addToShow.waitFor();
      assert.equal((await studio()).layers[0].opacity, 0.8);
      await keys('ControlOrMeta+4');
      await win.getByRole('button', { name: 'End show' }).click();
      await win.getByRole('button', { name: 'End show now' }).click();
      await win.getByRole('button', { name: 'Start show' }).waitFor();
      const closed = wall.waitForEvent('close', { timeout: 15000 });
      await win.getByRole('button', { name: 'Close output', exact: true }).click();
      await closed;
    });
    assert.deepEqual(createErrors, [], 'page errors while Create edits the show\'s looks');
  } finally { await createApp.close().catch(() => {}); }
}
// The library's tile menu on the show's own looks: Rename in place, Duplicate, Delete (refused while anything plays the
// look; Undo brings a deleted one back), Show where used; and Perform's Make unique on a clip whose look is shared.
{
  const fresh = path.join(out, 'profile-tile-menu'), shots = path.join(root, 'work/shell/library');
  await fs.mkdir(fresh, { recursive: true }); await fs.mkdir(shots, { recursive: true });
  const menuApp = await electron.launch({ args: [root, `--user-data-dir=${fresh}`, '--mute-audio'], env });
  const run = async (name, fn) => { await fn(); checks.push(name); console.log('PASS ' + name); };
  try {
    const win = await menuApp.firstWindow();
    win.setDefaultTimeout(15000);
    const menuErrors = [];
    win.on('pageerror', e => menuErrors.push(String(e)));
    await win.setViewportSize({ width: 1512, height: 982 }).catch(() => {});
    await win.getByLabel('Project name', { exact: true }).waitFor();
    const lib = win.locator('aside.lib'), bar = win.locator('header.top-bar'), line = win.locator('footer.status-line');
    const show = () => win.evaluate(() => window.__studioTest.show());
    const until = async (test, what, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await test()) return; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(40); } };
    const tile = value => lib.locator(`.lib-item[data-look="${value}"]`);
    const noteOf = async value => (await tile(value).locator('.lib-note').textContent()).trim();
    const cell = (row, zone) => win.locator(`[data-cell="${row}-${zone}"]`);
    const said = text => line.locator('.sl-warn').filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).waitFor({ timeout: 3000 })
      .catch(async e => { throw new Error(`${e.message}: the status line reads "${await line.textContent()}"`); });
    const tileMenu = () => win.locator('.map-menu[role="menu"]');
    const choose = async (value, item) => { await tile(value).click({ button: 'right' }); await tileMenu().getByRole('menuitem', { name: item, exact: true }).click(); };
    const keys = async combo => { await bar.getByRole('button', { name: 'Perform', exact: true }).focus().catch(() => {}); await win.keyboard.press(combo); };
    const lookBar = win.locator('.look-edit-bar');
    const field = lib.locator('input.lib-rename');

    await bar.getByRole('button', { name: 'Perform', exact: true }).click();
    await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    await win.getByRole('button', { name: 'Add scene' }).click();
    await cell(0, 1).waitFor();
    await lib.getByRole('button', { name: 'All', exact: true }).click();
    await unfold(win, 'preset:salt-mandala'); await tile('preset:salt-mandala').scrollIntoViewIfNeeded();
    await tile('preset:salt-mandala').dragTo(cell(0, 0));
    await until(async () => (await show()).performance.clips.length === 1, 'the cell to take the preset');
    const lookId = (await show()).sources[0].id, name = (await show()).sources[0].project.name;
    await lib.getByRole('button', { name: 'Show', exact: true }).click();
    await tile(`look:${lookId}`).dragTo(cell(0, 1));
    await until(async () => await noteOf(`look:${lookId}`) === '2 uses', 'the tile to read 2 uses');
    let copyId;

    await run('tile menu: right-click on a show look offers Rename, Duplicate, Delete, Show where used, in that order', async () => {
      await tile(`look:${lookId}`).click({ button: 'right' });
      await tileMenu().waitFor();
      assert.deepEqual((await tileMenu().getByRole('menuitem').allTextContents()).map(t => t.trim()), ['Rename', 'Duplicate', 'Delete', 'Show where used']);
      const look = await tileMenu().evaluate(el => { const m = getComputedStyle(el), b = el.querySelector('button'), d = el.querySelector('button.danger');
        return { shadow: m.boxShadow, height: b.getBoundingClientRect().height, size: getComputedStyle(b).fontSize, danger: getComputedStyle(d).color,
          live: getComputedStyle(document.documentElement).getPropertyValue('--ff-live').trim() }; });
      assert.equal(look.shadow, 'none', 'the tile menu has a shadow');
      assert.equal(look.height, 28);
      assert.equal(look.size, '12px');
      assert.equal(look.danger, await win.evaluate(c => { const s = document.createElement('span'); s.style.color = c; document.body.append(s); const v = getComputedStyle(s).color; s.remove(); return v; }, look.live), 'Delete is not in --ff-live');
      await win.screenshot({ path: path.join(shots, 'tile-menu.png') });
      await win.keyboard.press('Escape');
      await until(async () => (await tileMenu().count()) === 0, 'Escape to close the menu', 3000);
      await lib.getByRole('button', { name: 'Instruments', exact: true }).click();
      await unfold(win, 'preset:salt-mandala'); await tile('preset:salt-mandala').click({ button: 'right' });
      await sleep(200);
      assert.equal(await tileMenu().count(), 0, 'a preset tile opened the menu');
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
    });

    await run('tile menu: Delete on a used look leaves it and says which uses to clear', async () => {
      await choose(`look:${lookId}`, 'Delete');
      await said(`Used by ${name} (2). Clear those first.`);
      assert.equal((await show()).sources.length, 1, 'the look went');
    });

    await run('tile menu: Show where used in Perform lists the uses and selects the first cell holding the look; Perform stays', async () => {
      await cell(0, 3).click();
      await until(async () => (await cell(0, 3).getAttribute('class')).includes('selected'), 'the empty cell to be selected', 3000);
      await choose(`look:${lookId}`, 'Show where used');
      await said(`Used by ${name} (2)`);
      await until(async () => (await cell(0, 0).getAttribute('class')).includes('selected'), 'the first cell to be selected', 3000);
      await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
    });

    await run('Make unique: a shared clip offers it after Duplicate and edit; the clip gets its own look and 2 uses become two tiles of 1 use', async () => {
      await cell(0, 1).click({ button: 'right' });
      const menu = win.locator('.pf-menu');
      await menu.waitFor();
      const items = (await menu.locator(':scope > button').allTextContents()).map(t => t.trim());
      assert.equal(items.indexOf('Make unique'), items.indexOf('Duplicate and edit') + 1, `the menu reads ${items.join(', ')}`);
      await menu.getByRole('menuitem', { name: 'Make unique', exact: true }).click();
      await until(async () => (await show()).sources.length === 2, 'the clip to have its own look');
      const s = await show();
      const mine = s.performance.clips.find(c => c.id === s.performance.scenes[0].cells[1]);
      assert.notEqual(mine.sourceId, lookId);
      assert.equal(s.performance.clips.find(c => c.id === s.performance.scenes[0].cells[0]).sourceId, lookId);
      await until(async () => await noteOf(`look:${lookId}`) === '1 use' && await noteOf(`look:${mine.sourceId}`) === '1 use', 'two tiles of 1 use');
      await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
      assert.equal(await lookBar.count(), 0, 'Create opened');
      await cell(0, 0).click({ button: 'right' });
      await menu.waitFor();
      assert.equal(await menu.getByRole('menuitem', { name: 'Make unique', exact: true }).count(), 0, 'a clip with a look of its own offers Make unique');
      await win.keyboard.press('Escape');
    });

    await run('tile menu: Duplicate adds "<name> copy" under This show, Not used', async () => {
      const before = (await show()).sources.map(x => x.id);
      await choose(`look:${lookId}`, 'Duplicate');
      await until(async () => (await show()).sources.length === 3, 'the copy');
      const copy = (await show()).sources.find(x => !before.includes(x.id));
      copyId = copy.id;
      assert.equal(copy.project.name, `${name} copy`);
      await until(async () => (await tile(`look:${copyId}`).count()) === 1 && await noteOf(`look:${copyId}`) === 'Not used', 'the copy\'s tile to read Not used');
    });

    await run('tile menu: Delete on an unused look removes it at once, says so, and ⌘Z in Perform brings it back', async () => {
      await choose(`look:${copyId}`, 'Delete');
      await until(async () => (await show()).sources.length === 2, 'the copy to go');
      await said(`Deleted ${name} copy. Undo brings it back.`);
      assert.equal(await tile(`look:${copyId}`).count(), 0);
      await keys('ControlOrMeta+z');
      await until(async () => (await show()).sources.some(x => x.id === copyId), 'Undo to bring the copy back');
      await tile(`look:${copyId}`).waitFor();
      await until(async () => (await line.locator('.sl-warn').filter({ hasText: /Undo brings it back/ }).count()) === 0, 'the status line to stop offering Undo', 3000);
    });

    await run('Rename: Shift+F10 on a focused tile opens its menu; Rename makes the name a field, chosen whole; an empty name is refused and the field stays; Enter keeps a new one', async () => {
      await tile(`look:${copyId}`).focus();
      await win.keyboard.press('Shift+F10');
      await tileMenu().waitFor();
      await win.keyboard.press('Enter');
      await field.waitFor();
      assert.equal(await field.evaluate(el => document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length), true, 'the name is not chosen whole');
      assert.equal(await field.inputValue(), `${name} copy`);
      assert.equal(await field.evaluate(el => getComputedStyle(el).fontSize), '12px');
      await field.fill('Night gl');
      await win.screenshot({ path: path.join(shots, 'tile-rename.png') });
      await field.fill('');
      await win.keyboard.press('Enter');
      await said('A name needs 1 to 80 characters.');
      assert.equal(await field.count(), 1, 'the field closed');
      await field.fill('Night glass');
      await win.keyboard.press('Enter');
      await until(async () => (await show()).sources.find(x => x.id === copyId).project.name === 'Night glass', 'the new name in the show');
      assert.equal(await field.count(), 0);
      assert.equal((await tile(`look:${copyId}`).locator('.lib-name').textContent()).trim(), 'Night glass');
      await until(() => win.evaluate(id => document.activeElement?.getAttribute('data-look') === `look:${id}`, copyId), 'the focus back on the tile', 3000);
    });

    await run('Rename: Escape leaves the name as it was', async () => {
      await choose(`look:${copyId}`, 'Rename');
      await field.fill('Something else');
      await win.keyboard.press('Escape');
      await until(async () => (await field.count()) === 0, 'Escape to close the field', 3000);
      assert.equal((await show()).sources.find(x => x.id === copyId).project.name, 'Night glass');
    });

    await run('Rename: an open Create look is protected; after Done it can be renamed', async () => {
      await keys('ControlOrMeta+1');
      await win.getByLabel('Project name', { exact: true }).waitFor();
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
      await tile(`look:${copyId}`).click();
      await lookBar.waitFor();
      assert.equal((await lookBar.locator('.look-edit-name').textContent()).trim(), 'Night glass · Not used');
      await choose(`look:${copyId}`, 'Rename');
      await field.fill('Night glass two');
      await win.keyboard.press('Enter');
      await said('Close the look in Create first.');
      assert.equal((await show()).sources.find(x => x.id === copyId).project.name, 'Night glass');
      assert.equal((await lookBar.locator('.look-edit-name').textContent()).trim(), 'Night glass · Not used');
      await win.keyboard.press('Escape');
      await choose(`look:${copyId}`, 'Show where used');
      await said('Not used.');
      await win.getByLabel('Project name', { exact: true }).waitFor();
      await lookBar.getByRole('button', { name: 'Done', exact: true }).click();
      await choose(`look:${copyId}`, 'Rename');
      await field.fill('Night glass two');
      await win.keyboard.press('Enter');
      await until(async () => (await show()).sources.find(x => x.id === copyId).project.name === 'Night glass two', 'the closed look to be renamed');
    });

    await run('Delete: a look open in Create stays, its edit stays open, and the status line says to close it; after Done it can go', async () => {
      await keys('ControlOrMeta+1');
      await win.getByLabel('Project name', { exact: true }).waitFor();
      await lib.getByRole('button', { name: 'Show', exact: true }).click();
      await tile(`look:${copyId}`).click();
      await lookBar.waitFor();
      await choose(`look:${copyId}`, 'Delete');
      await said('Close the look in Create first.');
      assert.ok((await show()).sources.some(x => x.id === copyId), 'the open look was deleted');
      assert.equal(await lookBar.count(), 1, 'the edit closed');
      await lookBar.getByRole('button', { name: 'Done', exact: true }).click();
      await choose(`look:${copyId}`, 'Delete');
      await until(async () => !(await show()).sources.some(x => x.id === copyId), 'the closed look to go');
      await said('Deleted Night glass two. Undo brings it back.');
    });

    await run('Show where used in Map selects the shapes that play the look', async () => {
      await keys('ControlOrMeta+3');
      await win.getByRole('region', { name: 'Map', exact: true }).waitFor();
      const stage = win.getByLabel('Stage', { exact: true });
      await sleep(500); let r = await stage.boundingBox(); const at = (fx, fy) => [r.x + fx * r.width, r.y + fy * r.height];
      const tools = win.getByRole('toolbar', { name: 'Tools', exact: true });
      for (const [x0, x1] of [[.1, .3], [.6, .8]]) {
        await tools.getByRole('button', { name: 'Rectangle', exact: true }).click();
        await win.mouse.move(...at(x0, .15)); await win.mouse.down();
        await win.mouse.move(...at((x0 + x1) / 2, .4), { steps: 4 }); await win.mouse.move(...at(x1, .6), { steps: 4 }); await win.mouse.up(); await sleep(150); r = await stage.boundingBox();
      }
      await tools.getByRole('button', { name: 'Select', exact: true }).click();
      await until(async () => (await show()).shapes.length === 2, 'the rectangles');
      await tile(`look:${lookId}`).dragTo(stage, { targetPosition: { x: r.width * .2, y: r.height * .4 } });
      await until(async () => (await show()).shapes[0].sourceId === lookId, 'the first rectangle to play the look');
      await win.locator('.map-row').nth(1).click();
      await until(async () => (await win.locator('.map-row.selected').count()) === 1, 'the second rectangle alone selected', 3000);
      await choose(`look:${lookId}`, 'Show where used');
      const shape = (await show()).shapes[0];
      await said(`Used by ${shape.name} and ${name}`);
      await until(async () => (await win.locator('.map-row.selected').count()) === 1 && (await win.locator('.map-row.selected .map-row-name').textContent()).trim() === shape.name, 'the shape playing the look to be selected', 3000);
    });

    await run('Make unique: during a show it stays in the menu, off, saying why', async () => {
      await keys('ControlOrMeta+4');
      await win.getByRole('region', { name: 'Perform', exact: true }).waitFor();
      await win.getByRole('button', { name: 'Choose the place for zone 1' }).click();
      await win.getByRole('menuitem', { name: (await show()).shapes[1].name, exact: true }).click();
      const openWall = win.getByRole('button', { name: 'Open output', exact: true });
      await until(async () => await openWall.isEnabled(), 'Open output to be enabled');
      const opened = menuApp.waitForEvent('window', { timeout: 15000 });
      await openWall.click();
      const wall = await opened;
      wall.on('pageerror', e => menuErrors.push(`output: ${e}`));
      const start = win.getByRole('button', { name: 'Start show' });
      await until(async () => await start.isEnabled(), 'Start show to be enabled', 15000);
      await start.click();
      await win.getByRole('button', { name: 'End show' }).waitFor();
      await cell(0, 0).click({ button: 'right' });
      const unique = win.locator('.pf-menu').getByRole('menuitem', { name: 'Make unique', exact: true });
      await unique.waitFor();
      assert.equal(await unique.isDisabled(), true);
      assert.equal(await unique.getAttribute('title'), 'End the show to make this unique.');
      await win.keyboard.press('Escape');
      await win.getByRole('button', { name: 'End show' }).click();
      await win.getByRole('button', { name: 'End show now' }).click();
      await win.getByRole('button', { name: 'Start show' }).waitFor();
      const closed = wall.waitForEvent('close', { timeout: 15000 });
      await win.getByRole('button', { name: 'Close output', exact: true }).click();
      await closed;
    });
    assert.deepEqual(menuErrors, [], 'page errors while using the tile menu');
  } finally { await menuApp.close().catch(() => {}); }
}
console.log(`\n${checks.length} checks passed. Screenshots: ${path.relative(root, out)}`);
