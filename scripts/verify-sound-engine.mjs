// The real app hears: the audio thread runs in the built page, the tempo locks, the hits are counted, and this Mac's sound opens
// as an input without a click. macOS's own part (its permission and its sound) is replaced by the page's sound, so nobody is asked.
// Run: npm run test:sound   (builds first). Writes pictures to work/sound-engine/.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { unfold } from './library-ui.mjs';
import { _electron as electron } from 'playwright';
import { mixInEdit, openDevice, openRack, openSection } from './rack-kit.mjs';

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
  await ui.waitForTimeout(1500); // Once locked it slides onto the beat, never jumps.
  const heard = await ui.evaluate(() => new Promise(done => { const first = window.__studioTest.react.signals()['kick.count'], began = performance.now(); let last = first; const off = [];
    const look = () => { const now = window.__studioTest.react.signals(); if (now['kick.count'] !== last) { last = now['kick.count']; off.push(now['tempo.phase']); } if (performance.now() - began < 8000) requestAnimationFrame(look); else done({ kicks: last - first, off }); }; look(); }));
  assert.ok(heard.kicks >= 15 && heard.kicks <= 17, `${heard.kicks} kicks in 8 s`);
  const each = heard.off.map(p => (p > 0.5 ? p - 1 : p) * 500), late = [...each].sort((a, b) => a - b);
  assert.ok(late[0] > -20 && late.at(-1) < 60, `kicks shown ${late[0]} to ${late.at(-1)} ms after the clock's beat: ${each.map(Math.round).join(' ')}`);
  console.log(`ok    ${heard.kicks} kicks in 8 s, shown ${late[0].toFixed(0)} to ${late.at(-1).toFixed(0)} ms after the clock's beat`);
  await shot(ui, 'sound-menu.png');
  for (const [name, bpm] of [['Half the tempo', 60], ['Double the tempo', 120]]) {
    await ui.getByRole('button', { name, exact: true }).click(); await ui.waitForTimeout(700);
    const shown = Number(await ui.locator('.tb-bpm span').textContent()); assert.ok(Math.abs(shown - bpm) < 1, `${name}: ${shown}`);
  }
  console.log('ok    ÷2 and ×2');
  await ui.keyboard.press('Escape');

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

// What a device keeps time with, chosen on the device: how much the picture on screen changes, against the beat and the kicks heard.
const rack = await openRack('clock');
try {
  const { page, look, layer, size } = rack; await size(1500, 940);
  await page.evaluate(() => window.__studioTest.react.testBeat(true));
  // The wall stands still, so what moves is Punch.
  await look('dotlattice', ['punch'], .8);
  await page.evaluate(() => window.__studioTest.studioDraft.edit(p => ({ ...p, layers: p.layers.map(l => ({ ...l, params: { ...l.params, motion: 0 } })) })));
  const clock = name => page.locator(`#device-rack [data-device="${name}"] .rl-clock`);
  const choose = async (device, label) => { await clock(device).click(); await page.getByRole('menuitemcheckbox', { name: label, exact: true }).or(page.getByRole('menuitem', { name: label, exact: true })).click(); };
  const link = async device => (await layer()).links?.find(l => l.target === `clock.${device}`)?.input;
  /** The moments of the largest change in the picture: where in the beat they fall, and how long after a kick. */
  const hits = (on = page) => on.evaluate(() => new Promise(done => {
    const from = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], small = new OffscreenCanvas(64, 36), g = small.getContext('2d', { willReadFrequently: true }), rows = [], began = performance.now(); let before, count, kicked = 0;
    const see = now => { g.drawImage(from, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data, s = window.__studioTest?.react?.signals() ?? {}; let sum = 0; if (before) for (let i = 0; i < d.length; i += 4) sum += Math.abs(d[i] - before[i]) + Math.abs(d[i + 1] - before[i + 1]);
      before = d; if (s['kick.count'] !== count) { count = s['kick.count']; kicked = now; } rows.push({ now, sum, phase: s['tempo.phase'], kick: now - kicked });
      if (now - began < 6000) requestAnimationFrame(see); else { const top = Math.max(...rows.map(r => r.sum)), out = []; for (const r of rows) if (r.sum > top * .5 && (!out.length || r.now - out.at(-1).now > 150)) out.push(r); done({ top, out }); } };
    requestAnimationFrame(see); }));
  const tell = ({ top, out }) => `${out.length} hits (${top}), at ${out.map(r => (r.phase > .5 ? r.phase - 1 : r.phase).toFixed(2)).join(' ')} of a beat, ${out.map(r => Math.round(r.kick)).join(' ')} ms after a kick`;
  // Hits, with nothing to hear them by: the device says so.
  await page.evaluate(() => window.__studioTest.react.testBeat(false));
  await choose('punch', 'Snare'); await page.waitForTimeout(500); await rack.shot('waiting');
  assert.match(await clock('punch').getAttribute('title'), /Waiting for sound/);
  await page.evaluate(() => window.__studioTest.react.testBeat(true)); await page.waitForTimeout(500);
  assert.doesNotMatch(await clock('punch').getAttribute('title'), /Waiting for sound/);
  console.log('ok    a device waiting for sound says so');
  // Choosing a clock is enough to make the app listen.
  await choose('punch', 'Every bar');
  await page.waitForFunction(() => document.querySelector('.tb-word')?.textContent === 'LOCKED');
  for (const [label, input, from, to] of [['Every beat', 'tempo.every.4', 11, 13], ['Every 2 beats', 'tempo.every.8', 5, 7], ['Kick', 'kick.count', 11, 13]]) {
    await choose('punch', label); assert.equal(await link('punch'), input); await page.waitForTimeout(600);
    const seen = await hits(); console.log(`${label}:`, tell(seen));
    assert.ok(seen.out.length >= from && seen.out.length <= to, `${label}: ${seen.out.length} hits in 6 s`);
    for (const r of seen.out) assert.ok(Math.abs(r.phase > .5 ? r.phase - 1 : r.phase) < .15, `${label}: a hit at ${r.phase} of a beat`);
  }
  await clock('punch').click(); await rack.shot('menu'); await page.getByRole('menuitem', { name: 'Same for every device', exact: true }).click();
  assert.equal(await link('src'), 'kick.count');
  await choose('src', 'Loop'); assert.equal(await link('src'), undefined); assert.equal(await link('punch'), 'kick.count');
  console.log('ok    each device keeps its own time');
  // Camera: the same clock on its own effects, as the wall draws them.
  await page.keyboard.press('Meta+2');
  await page.getByLabel('Look', { exact: true }).selectOption('feed');
  await page.getByLabel('Source', { exact: true }).selectOption({ label: 'Test pattern' });
  await page.getByRole('group', { name: 'Kinds' }).getByRole('button', { name: 'Effects', exact: true }).click();
  await page.getByRole('button', { name: 'Add Punch', exact: true }).click();
  const knob = page.locator('#device-rack [data-device="punch"] .rl-amount .rk-dial svg'); await page.waitForTimeout(600); const b = await knob.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y - 260, { steps: 6 }); await page.mouse.up();
  await choose('punch', 'Kick');
  const opened = rack.app.waitForEvent('window'); await page.getByRole('button', { name: 'Open output', exact: true }).click();
  const wall = await opened; await wall.waitForLoadState(); await page.waitForTimeout(6000);
  const [seen, heard] = await Promise.all([hits(wall), page.evaluate(() => new Promise(done => { const at = [], began = performance.now(); let last; const see = now => { const n = window.__studioTest.react.signals()['kick.count']; if (last !== undefined && n !== last) at.push(performance.timeOrigin + now); last = n; if (now - began < 6400) requestAnimationFrame(see); else done(at); }; requestAnimationFrame(see); }))]);
  const began = await wall.evaluate(() => performance.timeOrigin), after = seen.out.map(r => Math.round(heard.map(k => began + r.now - k).sort((a, b) => Math.abs(a) - Math.abs(b))[0]));
  assert.ok(after.length >= 10 && after.slice(1, -1).every(v => v > -20 && v < 70), `Camera on the wall: ${after} ms after the kick`);
  await rack.shot('camera'); console.log(`ok    Camera on the wall: hits ${after.join(' ')} ms after the kick`);
  await page.getByRole('button', { name: 'Close output', exact: true }).click(); await page.waitForTimeout(800);

  // Mix, Map and Perform, on their walls: the instrument itself on the kick. Its light swells with each hit, and how late is measured.
  const swells = win => win.evaluate(() => new Promise(done => {
    const from = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], small = new OffscreenCanvas(64, 36), g = small.getContext('2d', { willReadFrequently: true }), rows = [], began = performance.now();
    const see = now => { g.drawImage(from, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; rows.push([now, sum]);
      if (now - began < 6000) return void requestAnimationFrame(see);
      const low = Math.min(...rows.map(r => r[1])), high = Math.max(...rows.map(r => r[1])), tops = []; let top = null;
      for (const r of rows) { if (r[1] > low + (high - low) * .6) { if (!top || r[1] > top[1]) top = r; } else if (top && r[1] < low + (high - low) * .4) { tops.push(top[0]); top = null; } }
      done({ swing: high / Math.max(1, low), at: tops.map(t => performance.timeOrigin + t) }); };
    requestAnimationFrame(see); }));
  const kicks = () => page.evaluate(() => new Promise(done => { const at = [], began = performance.now(); let last; const see = now => { const n = window.__studioTest.react.signals()['kick.count']; if (last !== undefined && n !== last) at.push(performance.timeOrigin + now); last = n; if (now - began < 6400) requestAnimationFrame(see); else done(at); }; requestAnimationFrame(see); }));
  const lateness = (at, heard) => at.map(t => heard.map(k => t - k).sort((a, b) => Math.abs(a) - Math.abs(b))[0]);
  const inTime = async (name, win) => { const [{ swing, at }, heard] = await Promise.all([swells(win), kicks()]), late = lateness(at, heard).map(Math.round), middle = [...late].sort((a, b) => a - b)[late.length >> 1];
    assert.ok(swing > 1.1 && at.length >= 8, `${name}: ${at.length} swells, ${swing}`); assert.ok(Math.abs(middle) < 70, `${name}: ${late} ms after the kick`); console.log(`ok    ${name}: an instrument on the kick is at its brightest ${late.join(' ')} ms after it`); };
  const wave = rack.model.createLayer('dotlattice'); wave.links = [{ id: 'c', input: 'kick.count', target: 'clock.src', mode: 'modulate', amount: 1, low: 0, high: 1, attackMs: 0, releaseMs: 0, on: true, name: '' }];
  await mixInEdit(rack); await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor();
  await page.evaluate(layer => { const m = window.__studioTest.mix; m.setHands({ fader: 0 }); m.load({ ...window.__studioTest.studioDraft.get(), id: crypto.randomUUID(), name: 'Wave', layers: [layer] }, 0); }, wave);
  await rack.shot('mix'); await page.waitForTimeout(1000); await page.evaluate(() => window.__studioTest.mix.openOutput()); await page.waitForTimeout(6000);
  const mixed = rack.app.windows().find(w => w.url().includes('mix-output')); assert.ok(mixed, 'no Mix output'); await inTime('Mix on the wall', mixed); await page.evaluate(() => window.__studioTest.mix.closeOutput()); await page.waitForTimeout(800);

  await page.keyboard.press('Meta+3'); const stage = page.getByLabel('Stage', { exact: true }); await stage.waitFor();
  const out2 = rack.app.waitForEvent('window'); await page.getByRole('button', { name: 'Open output', exact: true }).click(); const map = await out2; await map.waitForURL(/#map-output/);
  const r = await stage.boundingBox(); await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(r.x + r.width * .05, r.y + r.height * .05); await page.mouse.down(); await page.mouse.move(r.x + r.width * .9, r.y + r.height * .9, { steps: 5 }); await page.mouse.up();
  await openSection(page, 'effect'); await page.getByRole('button', { name: 'Looks', exact: true }).click();
  await page.locator('aside.lib').getByRole('button', { name: 'All', exact: true }).click(); await unfold(page, 'preset:dot-blackbody'); await page.locator('aside.lib .lib-item[data-look="preset:dot-blackbody"]').click(); await page.waitForTimeout(800);
  await choose('src', 'Kick'); await page.waitForTimeout(6000); await rack.shot('map'); await inTime('Map on the wall', map);
  await page.keyboard.press('Meta+4'); await page.getByRole('region', { name: 'Perform' }).waitFor();
  await page.getByRole('button', { name: 'Choose the place for zone 1' }).click(); await page.getByRole('menuitem', { name: 'Shape 1', exact: true }).click();
  await page.getByRole('button', { name: 'Add scene' }).click(); await page.locator('aside.lib').getByRole('button', { name: 'All', exact: true }).click();
  await page.locator('[data-cell="0-0"]').click(); await unfold(page, 'preset:dot-blackbody'); await page.locator('aside.lib .lib-item[data-look="preset:dot-blackbody"]').click(); await page.locator('[data-cell="0-0"][data-filled="true"]').waitFor();
  await page.locator('[data-cell="0-0"]').click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Edit', exact: true }).click(); await openDevice(page, 'src'); await choose('src', 'Kick'); await rack.shot('perform');
  await page.getByRole('button', { name: 'Start show' }).click(); await page.getByRole('button', { name: 'End show' }).waitFor();
  // Its own reaction to sound off, so only the clock can make it swell.
  await page.getByRole('slider', { name: 'Strip 1 Audio', exact: true }).focus(); for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowDown'); await page.evaluate(() => document.activeElement?.blur());
  for (const name of ['Master', 'Fader 1']) await page.getByRole('slider', { name, exact: true }).fill('1');
  await page.getByRole('button', { name: 'Send All' }).click(); await page.waitForFunction(() => window.__studioTest.perform().controls.ready); await page.waitForFunction(() => window.__studioTest.perform().armed.length > 0, null, { timeout: 15000 }); await page.getByRole('button', { name: 'Bank next' }).click(); await page.waitForTimeout(7000); await rack.shot('perform-show'); await inTime('Perform on the wall', map);
  assert.deepEqual(rack.errors, []);
} finally { await rack.shot('last').catch(() => {}); await rack.app.close().catch(() => {}); }
