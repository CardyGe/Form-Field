// Play, in Mix, in the real app: what a hand does to a deck's effects, pads, lines, types and hold buttons, the master's bank, the
// projector window, and what is still there after a restart. Run after a build, a part at a time: node scripts/verify-play.mjs hand|more|master|sound|places|whole|output|kinds|pace, fit <width>, or opened <width> <0|1 for one half>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openRack } from './rack-kit.mjs';

const lists = JSON.parse(fs.readFileSync(new URL('../src/mix/board-lists.json', import.meta.url), 'utf8')), part = process.argv[2] ?? 'hand', name = `verify-play-${part}${process.argv[3] ?? ''}${process.argv[4] ?? ''}`, results = [];
let r = await openRack(name, { midi: part === 'whole' }), { page } = r, failed = false;
const check = async (name, run) => { try { await run(); results.push(`ok    ${name}`); } catch (e) { failed = true; await r.shot(`fail-${results.length}`).catch(() => {}); results.push(`FAIL  ${name}\n      ${String(e.stack).split('\n').slice(0, 7).join('\n      ')}`); } };
const wait = ms => page.waitForTimeout(ms), mix = (fn, arg) => page.evaluate(fn, arg);
const deck = (side = 0) => mix(side => { const m = window.__studioTest.mix, l = m.layerOf(side), b = m.board(side), h = m.hands(); return { params: l.params, seen: m.shown(side).params, rack: Object.keys(l.rack ?? {}), to: b.to, type: b.type, down: b.down, links: (l.links ?? []).map(x => `${x.target} ${x.input}`), speed: b.speed, pads: h.pads, grip: h.grip, undo: m.get().canUndo, view: m.get().set.view }; }, side);
const box = async sel => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, `${sel} is not there`); return b; };
const at = async (sel, x = .5, y = .5) => { const b = await box(sel); return [b.x + b.width * x, b.y + b.height * y]; };
/** Takes hold of something and moves it by this many pixels. */
const pull = async (sel, dx, dy, { x = .5, y = .5, up = true } = {}) => { const [a, b] = await at(sel, x, y); await page.mouse.move(a, b); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(a + dx * i / 6, b + dy * i / 6); if (up) await page.mouse.up(); await wait(60); };
const undo = async () => { await page.keyboard.press('Meta+z'); await wait(60); };
/** A rough copy of a picture, and how far two are apart. */
const look = (sel, win = page) => win.evaluate(sel => new Promise(done => { const c = new OffscreenCanvas(48, 27), g = c.getContext('2d'), read = () => { g.drawImage(document.querySelector(sel), 0, 0, 48, 27); const d = [...g.getImageData(0, 0, 48, 27).data];
  /* A canvas reads as nothing on a refresh it was not drawn for. */ if (d[3]) done(d); else requestAnimationFrame(read); }; requestAnimationFrame(read); }), sel);
const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
const MIX = '.mx-program canvas', bank = id => `.mx-bank [data-effect="${id}"]`, ONE = '.mx-deck[data-deck="1"] .mx-picture canvas', place = (id, side = 1) => `.mx-deck[data-deck="${side}"] [data-effect="${id}"]`, near = (a, b, by = .03) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const until = async (read, want, ms = 9000) => { const end = Date.now() + ms; let last; do { last = await read(); if (want(last)) return last; await wait(60); } while (Date.now() < end); throw new Error(`never happened; last ${JSON.stringify(last)?.slice(0, 300)}`); };
const open = async () => { await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await wait(2500); };
const still = () => mix(() => { const m = window.__studioTest.mix; m.setSpeed(0, -.5); });

try {
  await r.size(1512, 900); await open();
  if (part === 'hand') {
    await check('it opens in Play: effects ready at nothing under each deck, two devices along the foot, and nothing to undo', async () => {
      const [one, two] = [await deck(0), await deck(1)]; assert.equal(one.view, 'play'); assert.equal(two.rack.length, 7); assert.equal(one.undo, false);
      assert.equal(await page.locator('.mx-deck [data-effect]').count(), 14); assert.equal(await page.locator('.pl-foot > .rl').count(), 2); assert.equal(await page.locator('.mx-bank [data-effect]').count(), 8);
    });
    await check('an effect pulled up comes in, across changes it, and the whole pull is one step of Undo', async () => {
      const was = await deck(); await pull(`${place('mirror')} .pl-lift`, 40, -40, { y: .9 }); const now = await deck();
      assert.ok(now.params.kaleidoMix > .2 || Object.keys(now.params).some(k => now.params[k] !== was.params[k]), 'it is in'); assert.ok(Math.abs(now.to['mirror.0'] ?? now.to['mirror.1'] ?? 0) > .1, JSON.stringify(now.to));
      assert.equal(await page.locator('.pl-foot > .rl').nth(1).getAttribute('data-device'), 'mirror', 'it is along the foot'); await undo(); const back = await deck(); assert.deepEqual(back.params, was.params); assert.deepEqual(back.to, {});
      await page.keyboard.press('Shift+Meta+z'); await wait(60); assert.deepEqual((await deck()).to, now.to); assert.deepEqual((await deck()).params, now.params);
    });
    await check('a press alone changes nothing; a double-click takes it out and brings it back at the same amount; Esc puts a pull back', async () => {
      const lift = `${place('mirror')} .pl-lift`, share = () => page.locator(lift).getAttribute('aria-valuenow').then(Number), was = await share(); await page.locator(lift).click(); assert.equal(await share(), was); await wait(500);
      await page.locator(lift).dblclick(); await wait(80); assert.equal(await share(), 0); await wait(500); await page.locator(lift).dblclick(); await wait(80); assert.equal(await share(), was); await wait(500);
      await pull(lift, 0, -25, { up: false }); assert.notEqual(await share(), was); await page.keyboard.press('Escape'); await wait(60); await page.mouse.up(); assert.equal(await share(), was);
    });
    await check('a hold button works while it is held, on an effect that is out too, and leaves nothing behind', async () => {
      await still(); await wait(700); const was = await deck(), before = await look(ONE); const [x, y] = await at(`${place('chrome')} .pl-hit`); await page.mouse.move(x, y); await page.mouse.down(); await wait(500);
      assert.deepEqual((await deck()).down, ['chrome.0']); const held = await look(ONE); assert.ok(apart(before, held) > 4, `the picture moved by ${apart(before, held)}`); await page.mouse.up(); await wait(1200);
      const after = await deck(); assert.deepEqual(after.down, []); assert.deepEqual(after.params, was.params); assert.ok(apart(before, await look(ONE)) < 2, `${apart(before, await look(ONE))} left`);
    });
    await check('a hold lets go when the window loses the hand, when another look comes, and when Mix is left', async () => {
      const [x, y] = await at(`${place('chrome')} .pl-hit`), down = async () => { await page.mouse.move(x, y); await page.mouse.down(); await wait(60); assert.equal((await deck()).down.length, 1); }, gone = async why => { await wait(120); assert.deepEqual((await deck()).down, [], why); await page.mouse.up(); };
      await down(); await mix(() => window.dispatchEvent(new Event('blur'))); await gone('blur'); await down(); await page.keyboard.press('Meta+1'); await gone('left'); await open();
      await down(); await mix(() => { const m = window.__studioTest.mix; m.load(m.get().set.decks[1], 0); }); await gone('another look'); await undo();
    });
    await check('a pad goes where it is pressed, follows the finger, and goes home on a double-click', async () => {
      const pad = '.pl-foot .pl-pad'; await pull(pad, 60, -30, { x: .7, y: .3 }); const now = await deck(); assert.ok(Object.keys(now.to).filter(k => k.startsWith('src.')).length >= 1, JSON.stringify(now.to)); assert.notDeepEqual(now.seen, now.params);
      await wait(400); await page.locator(pad).first().dblclick(); await wait(100); assert.deepEqual(Object.keys((await deck()).to).filter(k => k.startsWith('src.')), []);
    });
    await check('a line pulls from where it is, a type changes the look, and Back to look takes both home', async () => {
      const was = await deck(); await pull('.pl-foot .pl-line', 60, 0); assert.equal(Object.keys((await deck()).to).length, Object.keys(was.to).length + 1);
      const types = page.locator('.pl-foot .pl-types button[aria-pressed="false"]'); if (await types.count()) { await types.first().click(); await wait(80); assert.equal(Object.keys((await deck()).type).length, 1); }
      await page.getByRole('button', { name: 'Back to look' }).click(); await wait(80); const now = await deck(); assert.deepEqual([now.to, now.type, now.speed], [{}, {}, 0]); assert.deepEqual(now.params, was.params); assert.ok(await page.getByRole('button', { name: 'Back to look' }).isDisabled());
    });
    await check('Speed: still a quarter up, backwards at the bottom', async () => {
      await still(); await wait(500); const a = await look(ONE); await wait(500); assert.ok(apart(a, await look(ONE)) < .5, `it moves: ${apart(a, await look(ONE))}`);
      const phase = () => mix(() => window.__studioTest.mix.phases[0]); await mix(() => window.__studioTest.mix.setSpeed(0, -1)); await wait(500); const p = await phase(); await wait(300); const q = await phase(); assert.ok(q < p || q - p > 5, `${p} then ${q}`);
      await page.locator('.mx-deck[data-deck="1"] .mx-eq .rk-dial').last().dblclick(); await wait(80); assert.equal((await deck()).speed, 0);
    });
  }
  if (part === 'more') {
    await check('Keep makes it the look, and going to Edit does too: the picture stays as it is', async () => {
      await still(); await pull('.pl-foot .pl-pad', 40, 20, { x: .75, y: .3 }); await wait(900); const seen = (await deck()).seen, before = await look(ONE); await page.getByRole('button', { name: 'Keep' }).click(); await wait(400); let now = await deck(); assert.deepEqual(now.params, seen); assert.deepEqual(now.to, {}); assert.ok(apart(before, await look(ONE)) < .6, `kept: ${apart(before, await look(ONE))}`);
      await pull('.pl-foot .pl-pad', -80, 0, { x: .7, y: .5 }); await wait(500); const again = (await deck()).seen; await page.getByRole('button', { name: 'Edit', exact: true }).click(); await wait(500); now = await deck(); assert.deepEqual(now.params, again); assert.equal(now.view, 'edit'); assert.equal(await page.locator('.pl-foot').count(), 0); assert.ok(await page.locator('#device-rack [data-device]').count() > 4);
      await page.getByRole('button', { name: 'Play', exact: true }).click(); await wait(500); assert.equal(await page.locator('.pl-foot > .rl').count(), 2);
    });
    await check('right-click: turn on, back to look, replace from the library, remove', async () => {
      const menu = async (id, name) => { await page.locator(`${place(id)} header`).click({ button: 'right' }); await page.getByRole('menuitem', { name, exact: true }).click(); await wait(120); };
      await menu('chrome', 'Turn on'); assert.ok(Number(await page.locator(`${place('chrome')} .pl-lift`).getAttribute('aria-valuenow')) > 20); await menu('shatter', 'Remove'); assert.ok(!(await deck()).rack.includes('shatter')); assert.equal(await page.locator(place('shatter')).count(), 0);
      await menu('laser', 'Replace'); await page.locator('.lib-search input').first().fill('polar'); await wait(200); await page.locator('aside.lib .fx-add').first().click(); await wait(200); const now = await deck(); assert.ok(now.rack.includes('polar') && !now.rack.includes('laser'), now.rack.join()); await page.locator('.lib-search input').first().fill('');
    });
    await check('an effect carried from the library lands on the deck it is dropped on', async () => {
      await page.locator('aside.lib').getByRole('button', { name: 'Effects', exact: true }).click(); await wait(200); const was = (await deck(1)).rack, tile = page.locator('aside.lib .fx-add:not([disabled])').nth(1), b = await tile.boundingBox(), [x, y] = await at('.mx-deck[data-deck="2"] .mx-knobs');
      await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 24, b.y + 60, { steps: 4 }); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up(); await wait(200); const now = await deck(1); assert.equal(now.rack.length, was.length + 1); assert.equal((await mix(() => window.__studioTest.mix.get().part)), 1);
    });
    await check('it all works from the keyboard', async () => {
      await page.keyboard.press('1'); await wait(100); const lift = page.locator(`${place('mirror')} .pl-lift`); await lift.focus(); const was = Number(await lift.getAttribute('aria-valuenow')); await page.keyboard.press('ArrowUp'); await wait(60); assert.ok(Number(await lift.getAttribute('aria-valuenow')) > was);
      await page.locator('.pl-foot .pl-line').first().focus(); await page.keyboard.press('ArrowRight'); await wait(60); assert.ok(Object.keys((await deck()).to).length); await page.locator('.pl-foot .pl-pad').first().focus(); await page.keyboard.press('ArrowUp'); await wait(60);
      await page.locator('.pl-foot .pl-hit').first().focus(); await page.keyboard.down('Enter'); await wait(80); assert.equal((await deck()).down.length, 1); await page.keyboard.up('Enter'); await wait(60); assert.equal((await deck()).down.length, 0);
    });
  }
  if (part === 'master') {
    await check('a master effect is a place as on a deck: up is how much, across its first control, its button works while it is held', async () => {
      await still(); await page.locator('.mx-master > .mx-name').click(); await wait(200); assert.equal(await page.locator('.pl-foot > .rl').count(), 2);
      await pull(`${bank('mirror')} .pl-lift`, 30, -45, { y: .9 }); let now = await deck('master'); assert.ok(now.pads.mirror > .3 && now.grip === 1, JSON.stringify([now.pads, now.grip])); assert.ok(Object.keys(now.to).some(id => id.startsWith('mirror.')), JSON.stringify(now.to)); assert.ok(await page.locator('.pl-foot [data-device="mirror"]').count());
      await page.locator(`${bank('mirror')} .pl-lift`).dblclick(); await wait(80); now = await deck('master'); assert.ok(!now.pads.mirror); assert.equal(now.grip, 0); assert.deepEqual(now.to, {}); await wait(1200);
      const before = await look(MIX), [x, y] = await at(`${bank('chrome')} .pl-hit`); await page.mouse.move(x, y); await page.mouse.down(); await wait(500); assert.deepEqual((await deck('master')).down, ['chrome.0']); assert.ok(apart(before, await look(MIX)) > 4, 'the hold does nothing'); await page.mouse.up(); await wait(1200); assert.ok(apart(before, await look(MIX)) < 2, 'the hold leaves something'); assert.deepEqual((await deck('master')).down, []);
    });
    await check('along the foot: the one that comes takes the place of the other, and the one in hand stays where it is', async () => {
      const row = () => page.locator('.pl-foot > .rl').evaluateAll(all => all.map(e => e.dataset.device)); await page.locator(`${bank('liquid')} header`).click(); await wait(80); const one = await row(); await page.locator(`${bank('neon')} header`).click(); await wait(80); const two = await row();
      assert.ok(one.includes('liquid') && two.includes('liquid') && two.includes('neon')); assert.equal(two.indexOf('liquid'), one.indexOf('liquid')); await page.locator(`${bank('liquid')} header`).click(); await wait(80); assert.deepEqual(await row(), two);
    });
    await check('its pad, types, Keep, Back to look and Undo work as on a deck, and the decks stay as they are', async () => {
      const decks = [await deck(0), await deck(1)]; await page.locator(`${bank('mirror')} header`).click(); await mix(() => window.__studioTest.mix.raise('mirror', 1)); await wait(300); const pad = '.pl-foot [data-device="mirror"] .pl-pad', was = await deck('master');
      await pull(pad, 20, -20, { x: .8, y: .25 }); let now = await deck('master'); assert.ok(Object.keys(now.to).length); assert.deepEqual(now.params, was.params); await page.locator('.pl-foot [data-device="mirror"] .pl-types button[aria-pressed="false"]').first().click(); await wait(700); const seen = (await deck('master')).seen, before = await look(MIX);
      await page.getByRole('button', { name: 'Keep' }).click(); await wait(500); now = await deck('master'); assert.deepEqual(now.params, seen); assert.deepEqual([now.to, now.type], [{}, {}]); assert.ok(apart(before, await look(MIX)) < 1, `Keep moved it by ${apart(before, await look(MIX))}`);
      await undo(); assert.ok(Object.keys((await deck('master')).to).length); await page.getByRole('button', { name: 'Back to look' }).click(); await wait(80); now = await deck('master'); assert.deepEqual([now.to, now.type], [{}, {}]); assert.deepEqual(now.params, was.params);
      for (const side of [0, 1]) { const d = await deck(side); assert.deepEqual([d.params, d.to, d.type], [decks[side].params, decks[side].to, decks[side].type]); }
    });
    await check('every setting of each, nothing cut; right-click brings in, replaces and removes; one from the library drops on the bank', async () => {
      for (const id of await mix(() => window.__studioTest.mix.bank())) { await page.locator(`${bank(id)} header`).click(); await page.locator(`.pl-foot [data-device="${id}"] .rk-more`).click(); await wait(150);
        const bad = await mix(() => { const more = document.querySelector('#device-rack .rl-more'), box = more.getBoundingClientRect(); return [more.scrollWidth - more.clientWidth > 2, [...more.querySelectorAll('.rl-row')].some(e => e.getBoundingClientRect().bottom > box.bottom + 2), !more.querySelector('.rl-row'), !document.querySelector('.pl-beside .pl-hit')].some(Boolean); }); assert.equal(bad, false, id); await page.keyboard.press('Escape'); await wait(80); }
      const menu = async (id, name) => { await page.locator(`${bank(id)} header`).click({ button: 'right' }); await page.locator('.map-menu button').filter({ hasText: name }).first().click(); await wait(120); };
      await menu('chrome', 'Bring in'); await until(async () => (await deck('master')).pads.chrome, n => n === 1); await menu('chrome', 'Remove'); assert.equal(await page.locator('.mx-bank [data-effect]').count(), 7);
      await page.locator('aside.lib').getByRole('button', { name: 'Effects', exact: true }).click(); await wait(200); const b = await page.locator('aside.lib .fx-add:not([disabled])').nth(1).boundingBox(), [x, y] = await at('.mx-bank'); await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 24, b.y + 60, { steps: 4 }); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up(); await wait(200); assert.equal(await page.locator('.mx-bank [data-effect]').count(), 8);
      for (const id of await mix(() => window.__studioTest.mix.bank())) await mix(id => { const m = window.__studioTest.mix; m.editMaster(l => { const rack = { ...l.rack }; delete rack[id]; return { ...l, rack, params: { ...l.params } }; }); }, id); await wait(200); await r.shot('few');
    });
  }
  if (part === 'sound') {
    const button = page.getByRole('button', { name: 'Sound', exact: true }), pick = async name => { await page.locator('.map-menu button').filter({ hasText: name }).first().click(); await wait(150); }, source = async name => { await page.locator('.pl-panel .sound-sources button').filter({ hasText: new RegExp(`^${name}$`) }).click(); await wait(100); };
    /** How far a picture goes in two seconds with the decks standing still. */
    const swings = async sel => { const all = []; for (let i = 0; i < 14; i++) { all.push(await look(sel)); await wait(110); } return Math.max(...all.map(a => apart(all[0], a))); };
    await check('Sound, then a line: it follows the beat, the mark on it moves, the picture with it, and the set value stays', async () => {
      await still(); await wait(700); const quiet = await swings(ONE); await button.click(); const line = page.locator('.pl-foot [data-device="src"] .pl-line').first(), was = await deck(), label = await line.getAttribute('aria-label'); await line.click(); await wait(150);
      assert.ok(await page.locator('.pl-panel').isVisible()); await source('1 beat'); let now = await deck(); assert.equal(now.links.length, 1); assert.match(now.links[0], /^hand\.src\.\d+ tempo\.every\.4$/); assert.deepEqual([now.to, now.params], [was.to, was.params]); assert.match(await line.textContent(), /Every beat/); await r.shot('line');
      const marks = new Set(); for (let i = 0; i < 12; i++) { marks.add(await line.evaluate(e => e.style.getPropertyValue('--beat-x'))); await wait(70); } assert.ok(marks.size > 4, [...marks].join()); const loud = await swings(ONE); assert.ok(loud > quiet + 1, `${label}: ${loud} against ${quiet} without it`);
      await source('Off'); assert.equal(await page.locator('.pl-panel').count(), 0); assert.deepEqual((await deck()).links, []); await undo(); assert.equal((await deck()).links.length, 1); await undo(); await page.keyboard.press('Escape'); await wait(100); assert.equal(await button.getAttribute('aria-pressed'), 'false');
    });
    await check('right-click a pad or an effect: each of its controls by name; How much opens the effect with the beat', async () => {
      await mix(() => { const m = window.__studioTest.mix; m.home(0); m.setSpeed(0, -.5); }); await page.locator('.pl-foot [data-device="src"] .pl-pad').first().click({ button: 'right' }); await wait(80); assert.ok(await page.locator('.map-menu button').filter({ hasText: 'follows' }).count() >= 1); assert.deepEqual((await deck()).to, {}); await page.keyboard.press('Escape');
      await pull(`${place('mirror')} .pl-lift`, 0, -70, { y: .95 }); await page.locator(`${place('mirror')} header`).click({ button: 'right' }); await pick('How much follows'); await source('1 beat'); await wait(500); const loud = await swings(ONE); assert.ok(loud > 4, `the mirror does not open and close: ${loud}`); assert.ok(await page.locator(`${place('mirror')} .pl-ear`).count());
      const box = await mix(() => { const p = document.querySelector('.pl-panel').getBoundingClientRect(), m = document.querySelector('.mx-mixer').getBoundingClientRect(); return p.right <= m.left || p.left >= m.right; }); assert.ok(box, 'the panel covers the mixer'); await r.shot('how-much'); await page.keyboard.press('Escape'); await wait(80); assert.equal(await page.locator('.pl-panel').count(), 0);
    });
    await check('the tick in the menu takes the sound off, its words open it', async () => {
      const menu = async () => { await page.locator(`${place('mirror')} header`).click({ button: 'right' }); return page.locator('.map-menu button').filter({ hasText: 'How much follows' }); }, was = (await deck()).links.length;
      await (await menu()).locator('.map-menu-check').click(); await wait(100); assert.equal((await deck()).links.length, was - 1); assert.equal(await page.locator('.pl-panel').count(), 0); assert.equal(await (await menu()).getAttribute('aria-checked'), 'false'); await page.keyboard.press('Escape');
      await undo(); assert.equal((await deck()).links.length, was); await (await menu()).click(); await wait(100); assert.equal((await deck()).links.length, was); assert.ok(await page.locator('.pl-panel').isVisible()); await page.keyboard.press('Escape'); await wait(80);
    });
    await check('the master follows it too, by its pads and by How much, and only as far as the hand lets it in', async () => {
      await mix(() => { const m = window.__studioTest.mix; m.undo(); m.undo(); m.raise('mirror', 1); m.edit('master'); }); await wait(500); await page.locator(`${bank('mirror')} header`).click({ button: 'right' }); await pick('How much follows'); await source('1 beat'); await wait(300); assert.equal((await deck('master')).links.length, 1); const loud = await swings(MIX); assert.ok(loud > 4, `${loud}`); await r.shot('master');
      await page.keyboard.press('Escape'); await mix(() => window.__studioTest.mix.raise('mirror', 0)); await wait(500); const shut = await swings(MIX); assert.ok(shut < loud / 3, `${shut} with the effect out`);
    });
    await check('Sound, then a hold button: the beat presses it, on the master with the effect out and on a deck, it lights with it, and a finger still works', async () => {
      const beats = async sel => { const all = new Set(); for (let i = 0; i < 12; i++) { all.add(await page.locator(sel).first().evaluate(e => e.style.getPropertyValue('--press'))); await wait(70); } return all.size; };
      const quiet = await swings(MIX), hit = `${bank('chrome')} .pl-hit`; await button.click(); await page.locator(hit).click(); await wait(200); assert.ok(await page.locator('.pl-panel').isVisible()); assert.deepEqual((await deck('master')).down, []); await source('1 beat'); await wait(900);
      assert.ok((await deck('master')).links.includes('hand.chrome.hit0 tempo.every.4')); assert.ok(await page.locator(`${hit}.heard .pl-ear`).count()); assert.ok(await beats(hit) > 4, 'it does not light'); const loud = await swings(MIX); assert.ok(loud > quiet + 4, `${loud} against ${quiet}`); await r.shot('hold-master'); await source('Off'); await wait(600); assert.ok(await swings(MIX) < loud / 3, 'it goes on');
      const mine = '.pl-foot [data-device="src"] .pl-hit'; await page.keyboard.press('Escape'); await mix(() => window.__studioTest.mix.edit(0)); await wait(300); await page.locator(mine).first().click({ button: 'right' }); await pick('follows'); await source('1 beat'); await wait(500); assert.ok((await deck()).links.includes('hand.src.hit0 tempo.every.4')); assert.ok(await beats(mine) > 4); await r.shot('hold-deck'); await page.keyboard.press('Escape'); await wait(150);
      const [x, y] = await at(mine); await page.mouse.move(x, y); await page.mouse.down(); await wait(80); assert.deepEqual((await deck()).down, ['src.0']); await page.mouse.up(); await wait(80); assert.deepEqual((await deck()).down, []);
    });
    await check('it is saved with the look, and gone from the picture when nothing gives that sound', async () => { await mix(() => window.__studioTest.mix.save()); const was = [await deck(0), await deck('master')]; await r.app.close(); r = await openRack(name, { keep: true }); page = r.page; await r.size(1512, 900); await open(); const now = [await deck(0), await deck('master')]; assert.deepEqual(now.map(d => d.links), was.map(d => d.links)); });
  }
  if (part === 'whole') {
    const send = (...bytes) => mix(b => window.__port.onmidimessage?.({ data: Uint8Array.from(b), timeStamp: performance.now() }), bytes);
    await check('the arrow opens every setting beside the pads and the hold buttons, and closes again', async () => {
      await page.locator('.pl-foot [data-device="src"] .rk-more').click(); await wait(400); assert.equal(await page.locator('#device-rack .pl-beside .pl-pad').count(), 1); assert.ok(await page.locator('#device-rack .pl-beside .pl-hit').count() >= 1); assert.ok(await page.locator('#device-rack [data-device="src"] .rl-row').count() > 15); await r.shot('whole-src');
      await page.keyboard.press('Escape'); await wait(300); assert.equal(await page.locator('.pl-foot > .rl').count(), 2); await page.locator('.pl-foot .rk-name').nth(1).click(); await wait(400); assert.equal(await page.locator('#device-rack > .rl-effects .rl').count(), 1); await r.shot('whole-effect'); await page.locator('#device-rack .rk-more').first().click(); await wait(300); assert.equal(await page.locator('.pl-foot > .rl').count(), 2);
    });
    await check('opened, a setting shows what is seen, and a hand on it takes over without a jump', async () => {
      await page.locator('.pl-foot [data-device="src"] .rk-more').click(); await wait(300); await still(); await pull('.pl-beside .pl-pad', 30, -20, { x: .8, y: .25 }); await wait(700); const was = await deck(), moved = Object.keys(was.seen).filter(k => was.seen[k] !== was.params[k]); assert.ok(moved.length, 'the pad moved something');
      const key = await mix(keys => keys.find(k => document.querySelector(`#device-rack [data-key="${k}"] input[type="range"]`)), moved); assert.ok(key, moved.join()); const slider = page.locator(`#device-rack [data-key="${key}"] input[type="range"]`).first(); near(Number(await slider.inputValue()), was.seen[key], 1e-2 + Math.abs(was.seen[key]) * .01);
      const before = await look(ONE); await slider.focus(); await page.keyboard.press('ArrowLeft'); await wait(500); const now = await deck(); for (const k of moved) if (k !== key) near(now.seen[k], was.seen[k], 1e-6); assert.notEqual(now.seen[key], was.seen[key]); assert.ok(apart(before, await look(ONE)) < 9, `${apart(before, await look(ONE))}`);
      await page.keyboard.press('Escape'); await wait(200);
    });
    await check('a knob of the MIDImix on a setting the board holds moves the picture', async () => {
      const slots = await mix(() => window.__studioTest.mix && [...document.querySelectorAll('.pl-foot')].length); assert.ok(slots); await page.keyboard.press('Meta+z'); await pull('.pl-foot .pl-pad', 40, 0, { x: .8, y: .3 }); const was = await deck(), cc = [16, 20, 24, 28, 46, 50, 54, 58];
      let hit = null; for (const c of cc) { for (const v of [10, 40, 64, 90, 120]) await send(0xb0, c, v); await wait(200); const now = await deck(), key = Object.keys(now.seen).find(k => now.seen[k] !== was.seen[k]); if (key) { hit = [c, key]; assert.equal(now.seen[key], now.params[key], 'the knob is not masked'); break; } } assert.ok(hit, 'no knob moved anything'); console.log(`      cc ${hit[0]} moved ${hit[1]}`);
    });
  }
  if (part === 'output') {
    await mix(() => { const m = window.__studioTest.mix; m.setQuality(1080); m.setSpeed(0, -.5); return m.openOutput(); }); const end = Date.now() + 10000; let win; while (!win && Date.now() < end) { win = r.app.windows().find(w => w.url().includes('mix-output')); await wait(100); } assert.ok(win, 'no output window'); await wait(4000);
    const out = () => look('canvas', win), changes = async (name, act, back) => { const a = await out(); await act(); await wait(900); const b = await out(); assert.ok(apart(a, b) > 2, `${name} does not reach the output: ${apart(a, b)}`); if (back) { await back(); await wait(1500); const c = await out(); assert.ok(apart(a, c) < 2.5, `${name} leaves ${apart(a, c)}`); } };
    await check('a pad and a hold of a deck, and of the master, all reach the output, and all go back', async () => {
      const [x, y] = await at(`${place('chrome')} .pl-hit`); await changes('hold', async () => { await page.mouse.move(x, y); await page.mouse.down(); }, () => page.mouse.up());
      await changes('pad', () => pull('.pl-foot .pl-pad', 20, -20, { x: .85, y: .2 }), () => page.locator('.pl-foot .pl-pad').first().dblclick());
      const [u, v] = await at(`${bank('chrome')} .pl-hit`); await changes('master hold', async () => { await page.mouse.move(u, v); await page.mouse.down(); }, () => page.mouse.up());
      await page.locator(`${bank('mirror')} header`).click(); await mix(() => window.__studioTest.mix.raise('mirror', 1)); await wait(1200); const pad = '.pl-foot [data-device="mirror"] .pl-pad'; await changes('master pad', () => pull(pad, 20, -20, { x: .85, y: .2 }), () => page.locator(pad).first().dblclick());
      await pull(pad, 20, -20, { x: .85, y: .2 }); await wait(1200); const before = await out(); await page.getByRole('button', { name: 'Keep' }).click(); await wait(400); assert.deepEqual((await deck('master')).to, {}); const kept = apart(before, await out()); assert.ok(kept < 1, `Keep on the master changed the output by ${kept}`);
      await mix(() => window.__studioTest.mix.raise('mirror', 0)); await page.locator('.mx-deck[data-deck="1"] .mx-name').click(); await wait(600);
    });
    await check('Keep changes nothing in the output, from one frame to the next', async () => {
      await pull('.pl-foot .pl-pad', 20, -20, { x: .85, y: .2 }); await wait(1200); const worst = win.evaluate(() => new Promise(done => { const c = new OffscreenCanvas(48, 27), g = c.getContext('2d', { willReadFrequently: true }), el = document.querySelector('canvas'); let last = null, worst = 0, n = 0; const step = () => { g.drawImage(el, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data; if (!d[3]) { requestAnimationFrame(step); return; } if (last) { let s = 0; for (let i = 0; i < d.length; i++) s += Math.abs(d[i] - last[i]); worst = Math.max(worst, s / d.length); } last = d; if (++n < 90) requestAnimationFrame(step); else done(worst); }; requestAnimationFrame(step); }));
      await wait(200); await page.getByRole('button', { name: 'Keep' }).click(); const most = await worst; assert.ok(most < 1, `a frame jumped by ${most}`);
    });
    await check('Speed reaches it: still, then moving', async () => {
      const a = await out(); await wait(600); assert.ok(apart(a, await out()) < .6, 'still'); await mix(() => window.__studioTest.mix.setSpeed(0, .6)); await wait(900); assert.ok(apart(a, await out()) > 1, 'moving');
    });
    await check('closing the output leaves the controls where they are', async () => { const was = await deck(); await mix(() => window.__studioTest.mix.closeOutput()); await wait(1500); const now = await deck(); assert.deepEqual([now.to, now.speed], [was.to, was.speed]); });
    await check('after a restart: Play again, the looks as they were, nothing held', async () => {
      await mix(() => window.__studioTest.mix.save()); const was = await deck(); await r.app.close(); r = await openRack(name, { keep: true }); page = r.page; await r.size(1512, 900); await open(); const now = await deck(); assert.deepEqual([now.to, now.type, now.down, now.speed, now.view], [{}, {}, [], 0, 'play']); assert.deepEqual(now.rack, was.rack); assert.deepEqual(now.params, was.params);
    });
  }
  if (part === 'fit') {
    /** Names that are cut, and controls outside their own box or the window. */
    const faults = () => mix(() => { const out = [], seen = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
      for (const el of document.querySelectorAll('.pl-fx > header > span, .pl-hit, .pl-types button, .pl-line > label, .pl-line > output, .pl-pad > em, .pl-foot .rk-name span, .cam-bar button, .pl-type output')) if (seen(el) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) out.push(`cut: ${el.textContent}`);
      for (const line of document.querySelectorAll('.pl-line')) { const [a, b] = [...line.children].map(c => c.getBoundingClientRect()); if (a.right > b.left + 1) out.push(`meets its number: ${line.textContent}`); }
      for (const el of document.querySelectorAll('.pl-foot *, .mx-deck *, .mx-centre *, .cam-bar > *')) { const b = el.getBoundingClientRect(), card = el.closest('.pl-dev, .mx-deck, .mx-centre, .ws-toolbar')?.getBoundingClientRect(); if (b.width && card && !el.closest('svg, .rl-track, .pl-shot, .pl-glass, .mx-slot, .mx-vol') && (b.right > card.right + 1.5 || b.bottom > card.bottom + 1.5)) out.push(`outside: ${el.className || el.tagName} ${el.textContent.slice(0, 20)}`); }
      return [...new Set(out)]; });
    const all = Object.keys(lists).filter(k => !k.startsWith('src:'));
    for (const [w, h] of [[1920, 1080], [1512, 900], [1440, 820], [1280, 720]].filter(([w]) => !process.argv[3] || w === Number(process.argv[3]))) await check(`${w} × ${h}: every effect in its place and in the foot, nothing cut`, async () => {
      await r.size(w, h); await wait(300); const bad = new Set(); /* The deck keeps up to three of its own. */ for (let i = 0; i < all.length; i += 5) {
        await mix(ids => { const m = window.__studioTest.mix; m.setView('play'); m.editDeck(0, l => ({ ...l, rack: Object.fromEntries(ids.map(id => [id, {}])), order: undefined })); }, all.slice(i, i + 5)); await wait(120);
        for (const f of await faults()) bad.add(f); for (const id of all.slice(i, i + 5)) { await page.locator(`${place(id)} header`).click().catch(() => bad.add(`no place: ${id}`)); await wait(40); for (const f of await faults()) bad.add(`${id}: ${f}`); } }
      await r.shot(`fit-${w}`); assert.equal([...bad].slice(0, 40).join(' | '), '');
    });
  }
  if (part === 'places') await check('seven to fourteen effects on a deck: every picture is there, none over another, and + Effect in reach', async () => {
    const all = Object.keys(lists).filter(k => !k.startsWith('src:')); const bad = [];
    for (const [w, h] of [[1512, 900], [1280, 720]]) { await r.size(w, h); for (const n of [7, 8, 9, 10, 12, 14]) {
      await mix(ids => { const m = window.__studioTest.mix; m.setView('play'); m.editDeck(0, l => ({ ...l, rack: Object.fromEntries(ids.map(id => [id, {}])), order: undefined })); }, all.slice(0, n)); await wait(150);
      const { lifts, over, add } = await mix(() => { const d = document.querySelector('.mx-deck[data-deck="1"]'), box = [...d.querySelectorAll('.pl-fx')].map(e => e.getBoundingClientRect()); return { lifts: [...d.querySelectorAll('.pl-lift')].map(e => Math.round(e.getBoundingClientRect().height)), over: box.some((a, i) => box.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)), add: [...d.querySelectorAll('button')].filter(b => /^(Effect|Add effect to deck 1)$/.test(b.getAttribute('aria-label') ?? b.textContent.trim())).length }; });
      if (lifts.length < n || Math.min(...lifts) < 24 || over || add !== 1) bad.push(`${w} with ${n}: heights ${lifts}, over ${over}, add ${add}`); if (w === 1512) await r.shot(`places-${n}`); } }
    assert.equal(bad.join(' | '), '');
  });
  if (part === 'opened') {
    // Every instrument and effect with its every setting: all in sight, nothing cut off below or beside, and how high that makes the rack.
    const width = Number(process.argv[3] ?? 1512), height = width === 1280 ? 720 : 900, half = process.argv[4], heights = {};
    const list = Object.keys(lists).filter((_, i) => !half || i % 2 === Number(half));
    await check(`every setting of everything at ${width}: nothing to scroll, nothing cut off, and no higher than it has to be`, async () => {
      const bad = [], plain = await mix(() => window.__studioTest.mix.get().set.decks[0]); await r.size(width, height);
      for (const id of list) {
        const src = id.startsWith('src:'), layer = src ? r.model.createLayer(id.slice(4)) : { ...plain.layers[0], params: { ...r.model.createLayer(plain.layers[0].kind).params }, rack: { [id]: {} }, order: undefined };
        await mix(({ layer, plain }) => window.__studioTest.mix.load({ ...plain, layers: [layer] }, 0), { layer, plain }); await wait(60);
        const device = src ? 'src' : id; if (!src) await page.locator(`${place(id)} header`).click(); await page.locator(`.pl-foot [data-device="${device}"] .rk-more`).click(); await wait(140);
        const seen = await mix(device => { const more = document.querySelector('#device-rack .rl-more'), box = more.getBoundingClientRect(), low = [...more.querySelectorAll('.rl-row, .rl-palette, .rl-options :is(input, select, button)')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.bottom > box.bottom + 2 || b.right > box.right + 2); }).map(e => e.dataset.key ?? e.getAttribute('aria-label') ?? e.className);
          return { high: document.querySelector('#foot').offsetHeight, over: more.scrollWidth - more.clientWidth, low, rows: more.querySelectorAll('.rl-row').length, vary: !!document.querySelector('#device-rack > .vb')?.clientWidth, name: document.querySelector(`#device-rack [data-device="${device}"] .rk-name span`).clientHeight }; }, device);
        heights[seen.high] = [...heights[seen.high] ?? [], id]; if (seen.over > 2 || seen.low.length || !seen.rows || seen.name < 14 || !seen.vary) bad.push(`${id}: ${JSON.stringify(seen)}`);
        await page.locator('#device-rack .rk-more').first().click(); await wait(40);
      }
      // What is not there until it is asked for: Vary's box and the knobs' own, each whole when it comes.
      const whole = sel => mix(sel => { const rack = document.querySelector('#device-rack').getBoundingClientRect(), all = [...document.querySelectorAll(`#device-rack ${sel}`)].map(e => e.getBoundingClientRect()); return all.length > 0 && all.every(b => b.height > 0 && b.bottom <= rack.bottom + 1); }, sel);
      await page.locator('.pl-foot [data-device="src"] .rk-more').click(); await wait(200); assert.equal(await page.locator('#device-rack .rk-box').count(), 0);
      await page.locator('#device-rack .vb .rk-name').click(); await wait(300); if (!await whole('.vb.open button')) bad.push('Vary is cut off'); await r.shot('vary'); await page.locator('#device-rack .vb-title').click(); await wait(300); assert.equal(await page.locator('#device-rack .vb.strip').count(), 1);
      await page.locator('#device-rack .rl-more .rl-row:has(input[type=range])').first().click({ button: 'right' }); await page.getByRole('menuitem', { name: /dial/ }).first().click(); await wait(400); if (!await whole('.rk-box button')) bad.push('the knobs are cut off'); await r.shot('knobs'); await page.keyboard.press('Escape'); await wait(300); assert.equal(await page.locator('#device-rack .rk-box').count(), 0);
      await page.locator('#device-rack [data-device] header').first().click({ button: 'right' }); await wait(150); await r.shot('menu'); assert.ok(await page.getByRole('menuitem').count() >= 2); await page.keyboard.press('Escape');
      for (const [h, ids] of Object.entries(heights)) console.log(`      ${h}: ${ids.length}${Number(h) > 190 ? ` ${ids.join(' ')}` : ''}`);
      assert.equal(bad.join('\n'), '');
    });
  }
  if (part === 'kinds') {
    const kinds = Object.keys(lists).filter(k => k.startsWith('src:')).map(k => k.slice(4));
    await check('every instrument along the foot, nothing cut, at 1280 and 1512', async () => { const bad = []; for (const kind of kinds) { const layer = r.model.createLayer(kind); await mix(layer => { const m = window.__studioTest.mix, d = m.get().set.decks[1]; m.load({ ...d, layers: [layer] }, 0); }, layer); for (const w of [1280, 1512]) { await r.size(w, w === 1280 ? 720 : 900); await wait(60);
      for (const f of await mix(() => [...document.querySelectorAll('.pl-foot [data-device="src"] :is(.pl-hit, .pl-types button, .pl-line > label, .pl-line > output, .pl-pad > em, .pl-type output)')].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent).concat([...document.querySelectorAll('.pl-foot .pl-side')].filter(el => el.scrollHeight > el.clientHeight + 1).map(el => `too tall by ${el.scrollHeight - el.clientHeight}`)))) bad.push(`${kind} ${w}: ${f}`); if (kind === 'louvre') await r.shot(`louvre-${w}`); } } assert.equal(bad.join(' | '), ''); });
  }
  if (part === 'pace') {
    const count = (win, ms) => win.evaluate(ms => new Promise(done => { const from = performance.now(), gaps = []; let last = from; const step = now => { gaps.push(now - last); last = now; if (now - from < ms) requestAnimationFrame(step); else done({ fps: Math.round(gaps.length * 1000 / (now - from)), worst: Math.round(Math.max(...gaps.slice(1))), late: gaps.filter(g => g > 30).length }); }; requestAnimationFrame(step); }), ms);
    const shares = async () => { const s = await r.app.windows().find(w => w.url().includes('mix-output')).evaluate(() => window.__studioTest.mixShares()); console.log(`      drawn at ${s.map(x => `${Math.round(x.scale * 100)} %${x.every > 1 ? `, every ${x.every}` : ''}`).join(' and ')}`); }, show = (name, n) => console.log(`      ${name}: ${n.fps} fps, worst gap ${n.worst} ms, ${n.late} over 30 ms`);
    await wait(2500); show('at rest', await count(page, 4000));
    const play = async ms => { const [x, y] = await at('.pl-foot .pl-pad', .5, .5), b = await box('.pl-foot .pl-pad'), end = Date.now() + ms; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 0; Date.now() < end; i++) await page.mouse.move(x + Math.cos(i / 9) * b.width * .4, y + Math.sin(i / 7) * b.height * .4); await page.mouse.up(); };
    { const n = count(page, 5000); await play(5000); show('a pad played', await n); }
    for (const side of [1, 2]) for (const el of await page.locator(`.mx-deck[data-deck="${side}"] .pl-lift`).all()) { const b = await el.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height * .9); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height * .4, { steps: 3 }); await page.mouse.up(); }
    await mix(() => window.__studioTest.mix.setHands({ fader: .5 })); await wait(4000); await r.shot('seven-up'); { const n = count(page, 5000); await play(5000); show('seven effects up on both decks, both seen, a pad played', await n); }
    await mix(() => window.__studioTest.mix.openOutput()); await wait(6000); const win = r.app.windows().find(w => w.url().includes('mix-output'));
    // Two master effects in, one of them and a deck's opening with the beat, the master's pad played.
    await mix(() => { const m = window.__studioTest.mix, beat = id => ({ id, input: 'tempo.every.4', target: '', mode: 'modulate', amount: 1, low: 0, high: 1, attackMs: 0, releaseMs: 150, on: true, name: '' }); m.edit('master'); m.raise('mirror', .8); m.raise('chrome', .5); m.hear('master', 'mirror.in', beat('a')); m.hear(0, 'src.0', beat('b')); }); await wait(2500);
    { const n = count(win, 5000); await play(4500); show('the output, two master effects and two controls on the beat', await n); await mix(() => { const m = window.__studioTest.mix; m.raise('mirror', 0); m.raise('chrome', 0); m.hear('master', 'mirror.in', null); m.hear(0, 'src.0', null); m.edit(0); }); await wait(2500); }
    { const n = count(win, 6000), own = count(page, 6000); await play(5500); show('the output at 1080, the same', await n); await shares(); show('the controls then', await own); }
    await mix(() => window.__studioTest.mix.setHands({ fader: 0 })); await wait(3000); { const n = count(win, 5000); await play(4500); show('the output, one deck seen', await n); await shares(); }
  }
  assert.deepEqual(r.errors, []);
} catch (e) { failed = true; await r.shot('fail').catch(() => {}); results.push(`FAIL  ${String(e.stack).slice(0, 900)}`); }
console.log(results.join('\n')); await r.app.close(); process.exit(failed ? 1 : 0);
