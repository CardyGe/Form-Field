// Real Electron checks: the operator window crashing with a projector open (Map's wall, or Camera's output).
// Run: npm run build && node scripts/verify-crash-recovery.mjs
// The output keeps its Blackout and Output guard, the reloaded page is told them, and B from Create (the screen a reload
// opens on) reaches the output. A wall that then reloads itself with no Map screen is told the whole show again.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'formfield-crash-'));
const profile = path.join(out, 'profile'), wrapper = path.join(out, 'wrap.cjs');
await fs.writeFile(wrapper, `const {app,systemPreferences}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(profile)});
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
systemPreferences.getMediaAccessStatus=()=>'granted';systemPreferences.askForMediaAccess=async()=>true;
require(${JSON.stringify(path.join(root, 'electron/main.cjs'))});`);
const env = { ...process.env, STUDIO_LIVE_TEST_WINDOW: '1' }; delete env.ELECTRON_RUN_AS_NODE; delete env.STUDIO_DEV_URL;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = async (name, run) => { try { await run(); results.push(`ok    ${name}`); } catch (e) { results.push(`FAIL  ${name}\n      ${String(e.message).split('\n')[0]}`); } console.log(results.at(-1)); };
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(150); } throw new Error(`timed out: ${what}`); };
const inStudio = (a, js) => a.evaluate(({ BrowserWindow }, js) => BrowserWindow.getAllWindows().find(x => !x.isDestroyed() && !x.webContents.getURL().includes('#')).webContents.executeJavaScript(js), js);
const studioReady = a => until(() => inStudio(a, "document.body.innerText.includes('Export engine ready')").catch(() => false), 'reloaded studio ready', 30000);
const clickText = (a, text) => inStudio(a, `(t => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === t); if (!b) return false; b.click(); return true; })(${JSON.stringify(text)})`);
const hasText = (a, text) => inStudio(a, `[...document.querySelectorAll('button')].some(x => x.textContent === ${JSON.stringify(text)})`);

async function launch() {
  const app = await electron.launch({ args: [wrapper], env });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await page.getByText('Export engine ready', { exact: true }).waitFor();
  await app.evaluate(({ BrowserWindow, app: electronApp }) => {
    globalThis.__log = [];
    const s = BrowserWindow.getAllWindows()[0];
    const send = s.webContents.send.bind(s.webContents);
    s.webContents.send = (ch, ...a) => { if (/:output$/.test(ch)) __log.push({ t: Date.now(), to: 'studio', ch, v: a[0], held: a[1] }); return send(ch, ...a); };
    electronApp.on('browser-window-created', (_e, w) => {
      const sendW = w.webContents.send.bind(w.webContents);
      w.webContents.send = (ch, ...a) => { __log.push({ t: Date.now(), to: 'output', ch, v: a[0]?.type, on: a[0]?.on }); return sendW(ch, ...a); };
    });
  });
  const mark = () => app.evaluate(() => Date.now());
  const after = async (t, pred) => (await app.evaluate(() => __log)).filter(e => e.t >= t && pred(e));
  const win = hash => app.evaluate(({ BrowserWindow }, h) => { const w = BrowserWindow.getAllWindows().find(x => !x.isDestroyed() && x.webContents.getURL().includes(h)); return w ? w.id : null; }, hash);
  const crash = hash => app.evaluate(({ BrowserWindow }, h) => { BrowserWindow.getAllWindows().find(x => !x.isDestroyed() && (h ? x.webContents.getURL().includes(h) : !x.webContents.getURL().includes('#'))).webContents.forcefullyCrashRenderer(); }, hash);
  return { app, page, mark, after, win, crash };
}

async function scenario(label, tab, hash, channel) {
  const { app, page, mark, after, win, crash } = await launch();
  try {
    await page.locator('header.top-bar').getByRole('button', { name: tab, exact: true }).click();
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Open output'); return b && !b.disabled; });
    await page.getByRole('button', { name: 'Open output', exact: true }).click();
    await until(() => win(hash), `${label} output opened`);
    await page.getByRole('button', { name: 'Close output', exact: true }).waitFor();
    const t0 = await mark();
    await page.getByRole('button', { name: 'Output guard off', exact: true }).click();
    await page.locator('header.top-bar button.tb-blackout').click();
    await until(async () => (await after(t0, e => e.to === 'output' && e.v === 'blackout' && e.on === true)).length && (await after(t0, e => e.to === 'output' && e.v === 'flashGuard' && e.on === true)).length, 'blackout and guard on reached the output');

    await check(`${label}: a studio crash leaves the output dark and guarded, and the reloaded page is told so`, async () => {
      const t = await mark();
      await crash(null);
      await studioReady(app);
      await until(async () => (await after(t, e => e.to === 'studio' && e.ch === channel && e.v === true && e.held)).length, 'studio told the held state', 20000);
      await sleep(2000);
      const told = (await after(t, e => e.to === 'studio' && e.ch === channel && e.held)).at(-1).held;
      if (!told.blackout || !told.flashGuard) throw new Error(`told ${JSON.stringify(told)}`);
      const lit = await after(t, e => e.to === 'output' && (e.v === 'blackout' || e.v === 'flashGuard') && e.on === false);
      if (lit.length) throw new Error(`the reload sent ${JSON.stringify(lit)}`);
      if (!(await win(hash))) throw new Error('output closed');
      const blackoutShown = await inStudio(app, "document.querySelector('header.top-bar button.tb-blackout')?.getAttribute('aria-pressed') ?? document.querySelector('header.top-bar button.tb-blackout')?.className");
      console.log('      top-bar Blackout after reload:', blackoutShown);
    });
    await check(`${label}: B from Create (the screen a reload opens on) lights the output, and again darkens it`, async () => {
      const mode = await inStudio(app, "document.querySelector('[data-workspace]')?.getAttribute('data-workspace')");
      if (mode !== 'studio') throw new Error(`reloaded on ${mode}`);
      let t = await mark();
      await inStudio(app, "document.querySelector('header.top-bar button.tb-blackout').click()");
      await until(async () => (await after(t, e => e.to === 'output' && e.v === 'blackout' && e.on === false)).length, 'blackout off reached the output');
      t = await mark();
      await inStudio(app, "document.querySelector('header.top-bar button.tb-blackout').click()");
      await until(async () => (await after(t, e => e.to === 'output' && e.v === 'blackout' && e.on === true)).length, 'blackout on reached the output');
    });
    if (tab === 'Map') await check('Map: after the crash, a look at Perform and back to Create leaves the wall open, dark and guarded', async () => {
      const t = await mark();
      for (const name of ['Perform', 'Create']) {
        const clicked = await inStudio(app, `(b => b ? (b.click(), true) : false)([...document.querySelectorAll('header.top-bar button')].find(b => b.textContent.trim().replace(/\\d$/, "") === ${JSON.stringify(name)} || b.getAttribute('aria-label') === ${JSON.stringify(name)}))`);
        if (clicked !== true) throw new Error(`no ${name} button`);
        await sleep(1500);
      }
      if (!(await win(hash))) throw new Error('the wall closed');
      const lit = await after(t, e => e.to === 'output' && (e.v === 'blackout' || e.v === 'flashGuard') && e.on === false);
      if (lit.length) throw new Error(`sent ${JSON.stringify(lit)}`);
    });
    if (tab === 'Map') await check('Map: the wall reloading with no Map screen (Create on screen) gets the whole show, still dark and guarded', async () => {
      const t = await mark();
      await crash(hash);
      await until(async () => (await after(t, e => e.to === 'output' && e.v === 'show')).length, 'the show was sent to the reloaded wall');
      const sent = await after(t, e => e.to === 'output' && (e.v === 'blackout' || e.v === 'flashGuard'));
      if (!sent.some(e => e.v === 'blackout' && e.on === true) || !sent.some(e => e.v === 'flashGuard' && e.on === true) || sent.some(e => e.on === false)) throw new Error(JSON.stringify(sent));
    });
    if (tab === 'Camera') await check('Camera output: reloading itself with Create on screen, it gets back its Blackout, guard and settings', async () => {
      const t = await mark();
      await crash(hash);
      await until(async () => (await after(t, e => e.to === 'output' && e.v === 'settings')).length, 'settings resent to the reloaded output');
      const sent = await after(t, e => e.to === 'output' && (e.v === 'blackout' || e.v === 'flashGuard'));
      if (!sent.some(e => e.v === 'blackout' && e.on === true) || !sent.some(e => e.v === 'flashGuard' && e.on === true) || sent.some(e => e.on === false)) throw new Error(JSON.stringify(sent));
    });
    await check(`${label}: its own screen, opened after the reload, shows the guard on and the output open`, async () => {
      const clicked = await inStudio(app, `(b => b ? (b.click(), true) : [...document.querySelectorAll('header.top-bar button')].map(b => b.getAttribute('aria-label') || b.textContent).join('|'))([...document.querySelectorAll('header.top-bar button')].find(b => b.textContent.trim().replace(/\\d$/, "") === ${JSON.stringify(tab)} || b.getAttribute('aria-label') === ${JSON.stringify(tab)}))`);
      if (clicked !== true) throw new Error(`no ${tab} button: ${clicked}`);
      await until(() => hasText(app, 'Output guard on'), 'guard shown on');
      await until(() => hasText(app, 'Close output'), 'output shown open');
    });
  } finally { await app.close().catch(() => {}); }
}

await scenario('Map wall', 'Map', '#map-output', 'studio:map:output');
await scenario('Camera output', 'Camera', '#live-output', 'studio:live:output');
console.log('\n' + results.join('\n'));
await fs.rm(out, { recursive: true, force: true });
if (results.some(r => r.startsWith('FAIL'))) process.exit(1);
