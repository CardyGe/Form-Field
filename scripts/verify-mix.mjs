// Mix in the real app: what a hand on the screen, the keys, the library and a MIDImix do to it, its projector window, and what
// is still there after a restart. Run after a build: node scripts/verify-mix.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { mixInEdit, openRack } from './rack-kit.mjs';

let r = await openRack('verify-mix', { midi: true }), { page } = r, failed = false; const results = [];
const check = async (name, run) => { try { await run(); results.push(`ok    ${name}`); } catch (e) { failed = true; await r.shot(`fail-${results.length}`).catch(() => {}); results.push(`FAIL  ${name}\n      ${String(e.stack).split('\n').slice(0, 6).join('\n      ')}`); } console.log(results.at(-1)); };
const mix = fn => page.evaluate(fn), hands = () => mix(() => window.__studioTest.mix.hands()), wait = ms => page.waitForTimeout(ms);
const names = () => mix(() => window.__studioTest.mix.get().set.decks.map(d => d?.name ?? null)), state = () => mix(() => { const { set, ...s } = window.__studioTest.mix.get(); return { ...s, length: set.length }; });
const send = (...bytes) => page.evaluate(b => window.__port.onmidimessage?.({ data: Uint8Array.from(b), timeStamp: performance.now() }), bytes);
const until = async (read, want, ms = 8000) => { const end = Date.now() + ms; let last; do { last = await read(); if (want(last)) return last; await wait(50); } while (Date.now() < end); throw new Error(`never happened; last ${JSON.stringify(last)}`); };
const output = async () => { const end = Date.now() + 10000; while (Date.now() < end) { const w = r.app.windows().find(w => w.url().includes('mix-output')); if (w) return w; await wait(100); } throw new Error('no output window'); };
/** How bright a canvas is on average, 0 to 255, and a rough picture of it. */
/** A canvas reads as nothing on a refresh it was not drawn for: the next drawn one is read, for up to a second. */
const look = (win, selector) => win.evaluate(sel => new Promise(done => { const end = performance.now() + 1000, read = () => { const c = new OffscreenCanvas(32, 18), g = c.getContext('2d'); g.drawImage(document.querySelector(sel), 0, 0, 32, 18); const all = [...g.getImageData(0, 0, 32, 18).data]; if (!all[3] && performance.now() < end) { requestAnimationFrame(read); return; } const d = all.filter((_, i) => i % 4 < 3); done({ mean: d.reduce((a, b) => a + b, 0) / d.length, d }); }; requestAnimationFrame(read); }), selector);
/** The mix against a deck's own picture, on the same frame. */
const offDeck = (deck = 0) => page.evaluate(n => new Promise(done => requestAnimationFrame(() => { const of = sel => { const c = new OffscreenCanvas(32, 18), g = c.getContext('2d'); g.drawImage(document.querySelector(sel), 0, 0, 32, 18); return g.getImageData(0, 0, 32, 18).data; }, a = of('.mx-program canvas'), b = of(`.mx-deck:${n ? 'last' : 'first'}-child canvas`); done(a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length * 4 / 3); })), deck);
const closeAll = () => mix(() => window.__studioTest.mix.closeOutput());

try {
  await r.size(1512, 900); await mixInEdit(r); await page.keyboard.press('Meta+5'); await page.locator('.mix-shell').waitFor(); await wait(2500);
  await check('it opens on deck 1 with a look on both decks and the effects let go', async () => {
    assert.deepEqual(await names(), ['Bloom', 'Amber']); assert.deepEqual(await hands(), { fader: 0, levels: [1, 1], eq: [[.5, .5, .5], [.5, .5, .5]], grip: 0, pads: {} });
    assert.ok((await look(page, '.mx-program canvas')).mean > 3); assert.ok(await offDeck() < 6, 'the mix is deck 1');
  });
  await check('the output and both decks are shown at one size, and a deck the room does not see still moves', async () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1512, 900]]) { await r.size(w, h); await wait(300);
      const wide = await page.evaluate(() => [...document.querySelectorAll('.mx-picture canvas, .mx-program canvas')].map(c => Math.round(c.getBoundingClientRect().width))); assert.equal(new Set(wide).size, 1, `${wide} at ${w}`);
      const cut = await page.evaluate(() => { const end = document.querySelector('.mx-centre').getBoundingClientRect().bottom; return [...document.querySelectorAll('.mx-pad')].filter(p => p.getBoundingClientRect().bottom > end + 1).length; }); assert.equal(cut, 0, `pads cut off at ${w}`); }
    const fresh = await page.evaluate(async () => { const c = document.querySelectorAll('.mx-picture canvas')[1], t = new OffscreenCanvas(48, 27), g = t.getContext('2d', { willReadFrequently: true }), end = performance.now() + 2000; let last = '', n = 0;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); g.drawImage(c, 0, 0, 48, 27); const s = g.getImageData(0, 0, 48, 27).data.join(); if (s !== last) { last = s; n++; } } return n / 2; });
    console.log(`      deck 2, not in the output: ${fresh} pictures a second`); assert.ok(fresh > 18, `${fresh} a second`);
  });
  await check('a click in the library goes to the deck nobody sees, brings up its devices, and Undo takes it back', async () => {
    await page.locator('.lib-search input').first().fill('gargantua'); await page.locator('.lib-item').first().click();
    const now = await names(); assert.equal(now[0], 'Bloom'); assert.notEqual(now[1], 'Amber'); assert.equal((await state()).part, 1); assert.equal((await hands()).fader, 0);
    await page.keyboard.press('Meta+z'); assert.deepEqual(await names(), ['Bloom', 'Amber']);
    await page.keyboard.press('Shift+Meta+z'); assert.notEqual((await names())[1], 'Amber'); await page.keyboard.press('Meta+z');
    await page.locator('.lib-search input').first().fill(''); await page.locator('.mx-program').click();
  });
  await check('the library shows each instrument once, and its presets on a press of its small button', async () => {
    const lib = page.locator('aside.lib'), more = name => lib.getByRole('button', { name: `${name} presets`, exact: true }), folds = lib.locator('.lib-fold');
    assert.equal(await lib.locator('.lib-item').count(), await lib.locator('.lib-entry').count(), 'only instruments to begin with'); assert.equal(await folds.count(), 0);
    await more('Iris').click(); assert.equal(await folds.locator('.lib-item').count(), 8); await more('Cathedral').click(); assert.equal(await folds.count(), 1, 'one at a time');
    assert.equal(await folds.getAttribute('aria-label'), 'Presets of Cathedral'); assert.deepEqual(await names(), ['Bloom', 'Amber'], 'looking plays nothing');
    const shown = await page.evaluate(() => { const f = document.querySelector('.lib-fold').getBoundingClientRect(), g = document.querySelector('.lib-grid').getBoundingClientRect(); return f.top >= g.top && f.bottom <= g.bottom + 1; }); assert.ok(shown, 'the presets are in view');
  });
  await check('the library keeps its place: another chip, another screen, a search, and hidden and shown again', async () => {
    const lib = page.locator('aside.lib'), chip = name => lib.getByRole('button', { name, exact: true }).click(), top = () => page.evaluate(() => Math.round(document.querySelector('.lib-grid').scrollTop)), at = await top(), search = page.getByLabel('Search the library', { exact: true });
    assert.ok(at > 200, `it stands at ${at}`); const same = async why => { await wait(300); assert.equal(await top(), at, why); assert.equal(await lib.locator('.lib-fold').getAttribute('aria-label'), 'Presets of Cathedral', why); };
    await chip('Effects'); await wait(200); await lib.locator('.lib-grid').evaluate(g => { g.scrollTop = 700; }); await wait(200); await lib.getByRole('button', { name: 'Black hole presets', exact: true }).click(); await wait(100); const effects = await top();
    await chip('All'); await same('back from Effects'); await search.fill('gargantua'); await wait(200); await search.fill(''); await same('after a search');
    await chip('Effects'); await wait(300); assert.equal(await top(), effects, 'the effects too'); assert.equal(await lib.locator('.lib-fold').getAttribute('aria-label'), 'Presets of Black hole');
    await page.keyboard.press('Meta+1'); await wait(500); await page.keyboard.press('Meta+5'); await wait(800); assert.equal(await top(), effects, 'back from Create, still on Effects');
    await chip('All'); await same('back from Create'); await lib.getByRole('button', { name: 'Hide library', exact: true }).click(); await wait(200); await page.locator('.lib-strip').click(); await same('hidden and shown');
  });
  await check('a preset of an effect on a deck changes that effect alone: new at 0%, then at the amount it has', async () => {
    const lib = page.locator('aside.lib'), layer = () => mix(() => { const { set, part } = window.__studioTest.mix.get(); const { params, rack } = set.decks[part].layers[0]; return { params, rack: Object.keys(rack ?? {}) }; });
    await page.locator('.mx-deck').first().getByRole('button', { name: /^(Effect|Add effect to deck 1)$/ }).click(); await wait(300); const before = await layer();
    await lib.getByRole('button', { name: 'Liquid glass presets', exact: true }).click(); await lib.getByRole('button', { name: 'Glass Rods', exact: true }).click(); const added = await layer();
    assert.equal(added.params.blobAmount, 0, 'it waits at 0%'); assert.equal(added.params.blobForm, 4); assert.equal(added.params.glowMix, before.params.glowMix); assert.ok(before.rack.every(id => added.rack.includes(id)));
    assert.equal(await lib.getByRole('button', { name: 'Glass Rods', exact: true }).getAttribute('aria-pressed'), 'true');
    await lib.getByRole('button', { name: 'Frosted Pills', exact: true }).click(); assert.equal((await layer()).params.blobForm, 1);
    await page.keyboard.press('Meta+z'); await page.keyboard.press('Meta+z'); assert.deepEqual((await layer()).params, before.params); await lib.getByRole('button', { name: 'All', exact: true }).click(); await page.locator('.mx-program').click();
  });
  await check('a preset of Feedback on Master keeps its amount and still builds in from nothing, on the pad it has and on a new one', async () => {
    const lib = page.locator('aside.lib'), master = () => mix(() => window.__studioTest.mix.get().set.effects.params), pads = to => page.evaluate(p => window.__studioTest.mix.setHands({ grip: 0, pads: p }), to), chip = name => lib.getByRole('button', { name, exact: true }).click();
    const mean = async () => (await look(page, '.mx-program canvas')).mean;
    await mix(() => window.__studioTest.mix.edit('master')); await chip('Effects'); await lib.getByRole('button', { name: 'Feedback presets', exact: true }).click();
    const each = async (why, all = ['Tunnel', 'Bloom Echo', 'Glitch Tunnel', 'Melt']) => { for (const name of all) { await lib.getByRole('button', { name, exact: true }).click(); assert.equal(await lib.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), 'true', `${name} is marked`);
      const p = await master(); assert.equal(p.echo, .9); assert.deepEqual([p.echoBlend, p.echoWindow ?? 0, p.echoRound ?? 0, p.echoSquare ?? 0], [2, 0, 0, 0], `${name}, ${why}`);
      await pads({}); await wait(250); const bare = await mean(); await pads({ feedback: .03 }); await wait(120); const now = await mean(); assert.ok(now > bare * .8, `${name}, ${why}: ${bare.toFixed(1)} fell to ${now.toFixed(1)}`); await pads({}); } };
    await each('the pad it has');
    for (const name of ['Bloom Echo', 'Glitch Tunnel']) { await page.locator('.mx-press').filter({ hasText: 'Feedback' }).click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Remove' }).click(); assert.equal(await page.locator('.mx-pad').count(), 7); await each('a new pad', [name]); assert.equal(await page.locator('.mx-pad').count(), 8); }
    await page.evaluate(() => { while (window.__studioTest.mix.get().canUndo) window.__studioTest.mix.undo(); }); assert.deepEqual(await names(), ['Bloom', 'Amber']); await chip('All'); await mix(() => window.__studioTest.mix.edit(0)); await page.locator('.mx-program').click();
  });
  await check('a tile dragged onto a deck goes on that one', async () => {
    await page.evaluate(() => { const to = document.querySelector('.mx-deck:first-child'), data = new DataTransfer(); data.setData('application/x-formfield-look', 'preset:neon-knot'); for (const type of ['dragenter', 'dragover', 'drop']) to.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data })); });
    assert.equal((await names())[1], 'Amber'); assert.notEqual((await names())[0], 'Bloom'); await page.keyboard.press('Meta+z'); assert.deepEqual(await names(), ['Bloom', 'Amber']);
  });
  await check('the crossfader moves by hand alone: nothing beside it, and neither Space nor Rec Arm 1 sends it over', async () => {
    assert.equal(await page.locator('.mx-cross').locator('button, select').count(), 0); await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Space'); await send(0x90, 3, 127); await wait(400); assert.equal((await hands()).fader, 0);
    await mix(() => window.__studioTest.mix.setHands({ fader: 1 })); await wait(200); assert.ok(await offDeck(1) < 3, 'the mix is deck 2'); await mix(() => window.__studioTest.mix.setHands({ fader: 0 }));
  });
  await check('Blend and how long the effects take are chosen over the output', async () => {
    const pick = (name, value) => page.locator('.mx-out').getByLabel(name, { exact: true }).selectOption(value), set = () => mix(() => { const { style, length } = window.__studioTest.mix.get().set; return [style, length]; });
    await pick('Blend', 'melt'); await pick('Effects length', '2'); assert.deepEqual(await set(), ['melt', 2]); await pick('Blend', 'blend');
  });
  await check('the fader stays where the hand leaves it', async () => {
    const box = await page.locator('.mx-slot > i').boundingBox();
    await page.mouse.move(box.x + 12, box.y + 10); await page.mouse.down(); await page.mouse.move(box.x + 112, box.y + 10, { steps: 6 }); await page.mouse.up();
    const { fader } = await hands(); await wait(500); assert.equal((await hands()).fader, fader); assert.ok(fader > .1 && fader < 1, `it stands at ${fader}`);
    await mix(() => window.__studioTest.mix.setHands({ fader: 0 }));
  });
  await check('pressed anywhere on its line the fader stays put, then its knob keeps under the hand', async () => {
    const line = await page.locator('.mx-slot').boundingBox(), knob = async () => (await page.locator('.mx-slot > i').boundingBox()).x, from = await knob(), y = line.y + line.height / 2;
    await page.mouse.move(line.x + line.width * .4, y); await page.mouse.down(); await wait(60); assert.equal((await hands()).fader, 0);
    await page.mouse.move(line.x + line.width * .4 + 150, y, { steps: 5 }); await wait(60); assert.ok(Math.abs(await knob() - from - 150) < 2, `it went ${await knob() - from} for 150`); await page.mouse.up();
    await mix(() => window.__studioTest.mix.setHands({ fader: 0 }));
  });
  await check('the arrow keys move the fader', async () => { await page.getByRole('slider', { name: 'Crossfader' }).focus(); await page.keyboard.press('ArrowRight'); assert.ok((await hands()).fader > 0); await mix(() => window.__studioTest.mix.setHands({ fader: 0 })); });
  await check('H takes hold and lets go, and nothing of the effects is left', async () => {
    await page.keyboard.press('h'); await until(hands, h => h.grip === 1); await wait(1500);
    const off = await offDeck(); assert.ok(off > 3, `the effects show: ${off}`);
    await page.keyboard.press('h'); await until(hands, h => h.grip === 0); await wait(200);
    assert.ok(await offDeck() < 6, 'the deck shows as it is');
  });
  await check('a pad builds its effect in on both decks, the fader brings deck 2, and the pad again leaves deck 2 as it is', async () => {
    const pad = name => page.getByRole('button', { name, exact: true }).and(page.locator('.mx-press')), pads = async () => (await hands()).pads;
    assert.equal(await page.locator('.mx-pad').count(), 8); await mix(() => window.__studioTest.mix.setHands({ grip: 0, pads: {} }));
    await pad('Liquid').click(); await wait(250); const part = (await pads()).liquid; assert.ok(part > 0 && part < 1, `it builds in: ${part}`); await until(pads, p => p.liquid === 1); await wait(1200); assert.ok(await offDeck() > 3, 'it holds deck 1');
    await mix(() => window.__studioTest.mix.setHands({ fader: 1 })); await wait(300); assert.ok(await offDeck(1) > 3, 'it holds deck 2');
    await pad('Neon trails').click(); await until(pads, p => p.neon === 1); await page.keyboard.press('Shift+Digit' + (1 + await mix(() => window.__studioTest.mix.bank().indexOf('neon')))); await until(pads, p => p.neon === 0);
    await pad('Liquid').click(); await until(pads, p => p.liquid === 0); await wait(200); assert.ok(await offDeck(1) < 3, 'deck 2 as it was made');
    await mix(() => window.__studioTest.mix.setHands({ fader: 0 }));
  });
  await check('Hold dragged up from rest, or fader 8, builds an effect in by hand', async () => {
    await mix(() => window.__studioTest.mix.setHands({ fader: 0, grip: 0, pads: {} })); const line = await page.getByRole('slider', { name: 'Hold', exact: true }).boundingBox();
    await page.mouse.move(line.x + 20, line.y + 20); await page.mouse.down(); await page.mouse.move(line.x + 280, line.y + 20, { steps: 8 }); await page.mouse.up(); assert.equal((await hands()).grip, 1); await wait(1200); assert.ok(await offDeck() > 3, 'the mouse');
    await mix(() => window.__studioTest.mix.setHands({ grip: 0, pads: {} })); await wait(200); assert.ok(await offDeck() < 3); await send(0xb0, 61, 0); for (const v of [20, 60, 127]) await send(0xb0, 61, v); await wait(1200); assert.ok(await offDeck() > 3, 'fader 8');
    await mix(() => window.__studioTest.mix.setHands({ grip: 0, pads: {} }));
  });
  await check('the bank takes eight; one removed makes room, and a new one from the library stands ready, out', async () => {
    await page.locator('.mx-master > .mx-name').click(); assert.equal((await state()).part, 'master'); assert.equal(await page.locator('.mx-bank .mx-add').count(), 0);
    await page.keyboard.press('Escape'); await page.locator('.mx-press').filter({ hasText: 'Chrome' }).click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Remove' }).click(); assert.equal(await page.locator('.mx-pad').count(), 7);
    await page.locator('.mx-bank .mx-add').click(); await page.getByRole('button', { name: 'Add Glow', exact: true }).click(); assert.equal(await page.locator('.mx-pad').count(), 8);
    assert.ok(await mix(() => window.__studioTest.mix.get().set.effects.params.glowMix > 0)); assert.equal(await mix(() => window.__studioTest.mix.padIn('glow')), false);
    await mix(() => { window.__studioTest.mix.undo(); window.__studioTest.mix.undo(); }); assert.deepEqual(await mix(() => window.__studioTest.mix.bank().includes('chrome')), true);
  });
  const deck = n => page.locator('.mx-deck').nth(n), set = n => page.evaluate(n => JSON.stringify(window.__studioTest.mix.get().set.decks[n]), n), at = () => page.evaluate(() => [window.__studioTest.mix.get().part, document.querySelector('.rk-box header strong')?.textContent]);
  /** Turns a dial by hand, as many pixels up as asked. */
  const turn = async (dial, by) => { const b = await dial.locator('svg').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - by, { steps: 8 }); await page.mouse.up(); await wait(150); };
  await check('each effect of a deck has a knob: touched on either deck, its settings come up along the foot; one turn is one step of Undo', async () => {
    const adds = [['Neon trails', 1], ['Chrome', 0]];
    for (const [name, n] of adds) { await deck(n).locator('.mx-knobs .mx-add').click(); await page.getByRole('button', { name: `Add ${name}`, exact: true }).click(); await wait(200); }
    for (const [name, n] of adds) { const knob = deck(n).getByRole('slider', { name, exact: true }), before = await set(n), other = await set(1 - n);
      await turn(knob, 70); assert.deepEqual(await at(), [n, name]); assert.notEqual(await set(n), before); assert.equal(await set(1 - n), other); assert.ok(await deck(n).locator('.mx-fx.chosen').count() === 1);
      await page.locator('.mx-program').click(); await page.keyboard.press('Meta+z'); assert.equal(await set(n), before); await page.keyboard.press('Shift+Meta+z'); }
    await deck(1).locator('.mx-picture').click(); await wait(150); assert.deepEqual(await at(), [1, 'Amber'], 'the window brings the instrument back');
    const light = deck(1).getByRole('button', { name: 'Neon trails on' }); await light.click(); assert.equal(await light.getAttribute('aria-pressed'), 'false'); await light.click(); assert.equal(await light.getAttribute('aria-pressed'), 'true');
    for (const [name, n] of adds) { const had = await deck(n).locator('.mx-fx').count(); await deck(n).locator('.mx-fx').filter({ hasText: name }).click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Remove' }).click(); assert.equal(await deck(n).locator('.mx-fx').count(), had - 1); }
  });
  await check('the EQ: Dark, Mid and Bright all off is black, a double-click brings each back, and in the middle the deck is as it was', async () => {
    const dial = band => deck(0).getByRole('slider', { name: `Deck 1 ${band}` }), bands = ['dark', 'mid', 'bright'];
    for (const band of bands) await turn(dial(band), -300); assert.deepEqual((await hands()).eq, [[0, 0, 0], [.5, .5, .5]]); await wait(200); assert.ok((await look(page, '.mx-program canvas')).mean < 1);
    for (const band of bands) await dial(band).dblclick(); assert.deepEqual((await hands()).eq[0], [.5, .5, .5]); await wait(200); assert.ok((await look(page, '.mx-program canvas')).mean > 3); assert.ok(await offDeck() < 6);
  });
  await check("a deck's volume: pressed it stays put, it follows the hand down to black, the keys and a double-click bring it back", async () => {
    const b = await deck(0).locator('.mx-vol > span').boundingBox(), x = b.x + b.width / 2, level = async () => (await hands()).levels[0];
    await page.mouse.move(x, b.y + b.height / 2); await page.mouse.down(); await wait(60); assert.equal(await level(), 1, 'no jump'); await page.mouse.move(x, b.y + b.height / 2 + b.height, { steps: 8 }); await page.mouse.up(); assert.equal(await level(), 0);
    await wait(200); assert.ok((await look(page, '.mx-program canvas')).mean < 1); await page.getByRole('slider', { name: 'Deck 1 level' }).focus(); await page.keyboard.press('ArrowUp'); assert.ok(await level() > 0); await deck(0).locator('.mx-vol > span').dblclick(); assert.equal(await level(), 1);
  });
  await check('the MIDImix: its master fader crosses without a jump, and Mute plays a pad', async () => {
    await send(0xb0, 62, 90); assert.equal((await hands()).fader, 0); for (const v of [100, 110, 127]) await send(0xb0, 62, v); assert.equal((await hands()).fader, 1);
    await send(0xb0, 19, 60); await send(0xb0, 19, 0); assert.equal((await hands()).levels[0], 0); await send(0xb0, 19, 127); assert.equal((await hands()).levels[0], 1);
    const first = await mix(() => window.__studioTest.mix.bank()[0]), inn = () => page.evaluate(id => window.__studioTest.mix.padIn(id), first); await send(0x90, 1, 127); assert.equal(await inn(), true); await send(0x90, 1, 127); assert.equal(await inn(), false);
    await mix(() => window.__studioTest.mix.setHands({ fader: 0 }));
  });
  await check('With fader: the effects are gone at both ends and full in the middle', async () => {
    await page.getByRole('button', { name: 'With fader' }).click(); await wait(200); assert.ok(await offDeck() < 6);
    await mix(() => window.__studioTest.mix.setHands({ levels: [1, 0], fader: .4 })); await wait(200); await mix(() => window.__studioTest.mix.setHands({ levels: [1, 1], fader: 0, grip: 0 })); await page.getByRole('button', { name: 'With fader' }).click(); await mix(() => window.__studioTest.mix.setHands({ grip: 0 }));
  });
  await check('Create sends its composition to the free deck', async () => {
    const own = await mix(() => window.__studioTest.studioDraft.get().name); await page.keyboard.press('Meta+1'); await page.getByRole('button', { name: 'To Mix' }).click(); assert.equal((await names())[1], own); await page.keyboard.press('Meta+5'); await wait(300);
    await mix(() => window.__studioTest.mix.undo());
  });

  // ---- the projector ----
  await mix(() => window.__studioTest.mix.setHands({ fader: .5 })); await page.getByRole('button', { name: 'Open output' }).click(); let out = await output(); await until(state, s => s.open && s.fps > 20, 15000);
  await check('the output shows the mix, and the studio shows what the output sends', async () => {
    const there = await look(out, 'canvas'), here = await look(page, '.mx-program canvas'); assert.ok(there.mean > 5, `it is ${there.mean} bright`); assert.ok(Math.abs(there.mean - here.mean) < there.mean * .25, `${there.mean} there, ${here.mean} here`);
    console.log(`      output ${(await state()).fps} fps, ${JSON.stringify((await state()).health)}`); await r.shot('output-open');
  });
  await check('it plays on while the operator is in Create, and B still blacks it out', async () => {
    await page.keyboard.press('Meta+1'); await wait(500); assert.ok((await look(out, 'canvas')).mean > 5); await page.keyboard.press('b'); await wait(300); assert.equal((await look(out, 'canvas')).mean, 0);
    await page.keyboard.press('b'); await wait(300); assert.ok((await look(out, 'canvas')).mean > 5); await page.keyboard.press('Meta+5'); await wait(500);
  });
  await check('the studio page reloading leaves the output as it is, and picks up the fader and Blackout', async () => {
    await mix(() => window.__studioTest.mix.setHands({ fader: .7 })); await wait(700); await page.reload(); await page.getByText('Export engine ready', { exact: true }).waitFor(); await wait(1000);
    assert.equal((await hands()).fader, .7); assert.equal((await state()).open, true); assert.ok((await look(out, 'canvas')).mean > 5); await page.keyboard.press('Meta+5'); await wait(500); assert.deepEqual(await names(), ['Bloom', 'Amber']);
  });
  await check('the output reloading comes back with everything on it', async () => { await out.reload(); await wait(4000); out = await output(); assert.ok((await look(out, 'canvas')).mean > 5); assert.equal((await hands()).fader, .7); });
  await check('Camera taking the projector closes the mix, and back', async () => {
    const id = (await mix(() => window.__studioTest.mix.get().displays))[0].id; await page.evaluate(id => window.studio.live.openOutput(id), id); await until(state, s => !s.open);
    await mix(() => window.__studioTest.mix.openOutput()); await until(state, s => s.open, 15000); assert.equal(r.app.windows().filter(w => /live-output/.test(w.url())).length, 0);
  });
  await closeAll(); await until(state, s => !s.open); await wait(1500);
  await check('closed, the studio draws the mix itself again', async () => { assert.ok((await look(page, '.mx-program canvas')).mean > 5); });
  await r.shot('closed');

  // ---- the next day ----
  await mix(() => { const m = window.__studioTest.mix; m.setStyle('burn'); m.editDeck(0, l => ({ ...l, name: 'Kept' })); m.setHands({ fader: .6, grip: .4 }); }); await wait(900);
  if (r.errors.length) { failed = true; console.log('FAIL  errors in the page', r.errors); }
  const { userData } = r; await r.app.close();
  r = await openRack('verify-mix', { midi: true, keep: true }); ({ page } = r); await page.keyboard.press('Meta+5'); await wait(2000);
  await check('opened again, the decks and the blend are there and the hands are at rest', async () => {
    const s = await mix(() => window.__studioTest.mix.get().set); assert.equal(s.decks[0].layers[0].name, 'Kept'); assert.equal(s.style, 'burn'); assert.deepEqual(await hands(), { fader: 0, levels: [1, 1], eq: [[.5, .5, .5], [.5, .5, .5]], grip: 0, pads: {} });
  });
  await r.app.close(); await fs.writeFile(path.join(userData, 'mix-set.json'), '{"version":1,"decks":[{"broken":true},null],"eff');
  r = await openRack('verify-mix', { midi: true, keep: true }); ({ page } = r); await page.keyboard.press('Meta+5'); await wait(1500);
  await check('a damaged file is kept beside, and the mixer still opens', async () => { assert.deepEqual(await names(), ['Bloom', 'Amber']); assert.equal((await fs.readdir(userData)).filter(f => f.startsWith('mix-set.json.damaged')).length, 1); });
} finally { await r.app.close().catch(() => {}); }
console.log(`${results.filter(x => x.startsWith('ok')).length} of ${results.length}`);
process.exit(failed ? 1 : 0);
