// Every spot along a bar drags it, with one undo, in Create and Map; with no button in the way; its right-click menu opens the link.
import { unfold } from './library-ui.mjs';
import { openRack } from './rack-kit.mjs';
const r = await openRack('drag2'), { page } = r; page.setDefaultTimeout(4000);
let dragged = 0, bad = 0; const sweep = async (where, read) => { const rows = page.locator('#device-rack :is(.parameter, .rl-row):has(input[type=range]):visible'); const n = await rows.count(); console.log(where, 'rows', n);
 for (const i of [0, Math.floor(n/2)]) { const row = rows.nth(i), s = row.locator('input[type=range]').first(), b = await s.boundingBox(), name = await s.getAttribute('aria-label'); const dead = new Map(); dragged++;
  for (const f of [.1,.3,.5,.6,.65,.7,.75,.8,.9]) { const x=b.x+b.width*f,y=b.y+b.height/2; await page.mouse.move(x,y); await page.waitForTimeout(60);
   const hit = await page.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y).closest('button,summary,input')??document.elementFromPoint(x,y);return e.tagName+'.'+e.className},[x,y]);
   const v = Number(await s.inputValue()), lo=+await s.getAttribute('min'), hi=+await s.getAttribute('max'), d = v>(lo+hi)/2?-1:1, before = await read();
   await page.mouse.down(); await page.mouse.move(x+40*d,y,{steps:8}); await page.mouse.up(); await page.waitForTimeout(250); const w = Number(await s.inputValue());
   const stepped = w!==v; if (stepped) { await page.evaluate(()=>document.activeElement?.blur()); await page.keyboard.press('Meta+z'); await page.waitForTimeout(250); }
   const back = await read()===before; if (!stepped||!back||/BUTTON|SUMMARY/.test(hit)) dead.set(f, `${hit} moved=${stepped} oneUndo=${back}`);  }
  bad += dead.size; if (dead.size) console.log(' ', name, [...dead].map(([f,t])=>f+': '+t)); 
  const links = row.locator('.param-link-button, .react-to > summary'); if (await links.count()) { await row.click({ button: 'right' }); await page.getByRole('menuitemcheckbox', { name: /^Link to sound/ }).click(); console.log('   click opens', await page.locator('.param-link-button[aria-expanded="true"], .react-to[open]').count()); await page.keyboard.press('Escape'); }
  const num = row.locator('input[type=number], .live-value').first(); if (await num.count()) { await num.click(); console.log('   click on number focuses it', await num.evaluate(e=>e===document.activeElement)); await page.keyboard.press('Escape'); await page.evaluate(()=>document.activeElement?.blur()); } } };
try { await r.size(1512,900); await r.look('strands',['glow']); await page.waitForTimeout(300);
 await sweep('Create', ()=>page.evaluate(()=>JSON.stringify(window.__studioTest.studioDraft.get().layers)));
 await page.locator('.tb-tabs').getByRole('button',{name:'Map'}).click(); await page.waitForTimeout(500); await page.locator('.map-tools').getByRole('button',{name:/Rectangle/}).click();
 const q=await page.locator('.map-stage').boundingBox(); await page.mouse.move(q.x+q.width*.2,q.y+q.height*.3); await page.mouse.down(); await page.mouse.move(q.x+q.width*.6,q.y+q.height*.7,{steps:5}); await page.mouse.up();
 await unfold(page, 'preset:salt-mandala'); await page.locator('aside.lib .lib-item[data-look="preset:salt-mandala"]').click(); await page.waitForTimeout(900);
 await sweep('Map', async()=>JSON.stringify(await page.locator('#device-rack input[type=range]').evaluateAll(a=>a.map(e=>e.value)))); console.log('errors', r.errors);
} catch (e) { console.log(String(e).slice(0,500)); bad++; } finally { if (r.errors.length || dragged < 4) bad++; console.log(bad ? 'BAR DRAG CHECK FAILED' : 'Bar drag check passed'); process.exitCode = bad ? 1 : 0; await Promise.race([r.app.close(), new Promise(d=>setTimeout(d,4000))]); process.exit(process.exitCode); }
