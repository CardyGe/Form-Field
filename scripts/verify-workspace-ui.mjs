import { openFinish } from './finish-ui.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const root=process.cwd(),out=path.join(root,'work/workspace-ui',new Date().toISOString().replace(/[:.]/g,'-'));
await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {createLayer,createProject,parameterDefinitions} from './src/core/project';`,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:path.join(out,'model.cjs'),logLevel:'silent'});
const model=createRequire(import.meta.url)(path.join(out,'model.cjs'));
const fixture=path.join(out,'fixture.formfield'),projectFile=path.join(out,'saved.formfield');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,dialog}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'profile'))});dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(fixture)}]});dialog.showSaveDialog=async()=>({canceled:false,filePath:${JSON.stringify(projectFile)}});require(${JSON.stringify(path.join(root,'electron/main.cjs'))});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;delete env.STUDIO_DEV_URL;
const bundle=process.argv[2]?path.resolve(process.argv[2]):null;
const app=await electron.launch(bundle?{executablePath:path.join(bundle,'Contents/MacOS/Form & Field'),args:[`--user-data-dir=${path.join(out,'profile')}`],env}:{args:[path.join(out,'main.cjs')],env});
if(bundle)await app.evaluate(({dialog},{fixture,projectFile})=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[fixture]});dialog.showSaveDialog=async()=>({canceled:false,filePath:projectFile});},{fixture,projectFile});
const page=await app.firstWindow(),errors=[],checks=[];
page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const canvas=page.getByLabel('Composition preview',{exact:true}),library=page.locator('aside.lib'),search=library.getByLabel('Search the library',{exact:true});
const state=()=>page.evaluate(()=>window.studio.loadAutosave());
async function saved(predicate){for(let i=0;i<300;i++){const p=await state();if(p&&predicate(p))return p;await page.waitForTimeout(100);}throw Error('Autosave did not reach expected state');}
async function check(name,fn){await fn();assert.equal(await page.getByRole('alert').count(),0);checks.push(name);console.log('PASS '+name);}
// Create's instruments and layer presets are two chips of the one library panel, shown from its strip when collapsed.
async function libraryShow(chip='Instruments'){if(await library.getAttribute('data-shown')!=='true')await library.getByRole('button',{name:'Library',exact:true}).click();await library.getByRole('button',{name:chip,exact:true}).click();}
const chipRows=()=>library.locator('.lib-chips button').evaluateAll(all=>{const tops=[...new Set(all.map(b=>Math.round(b.getBoundingClientRect().top)))].sort((a,b)=>a-b);return {tops,labels:all.map(b=>b.textContent),gap:getComputedStyle(all[0].parentElement).rowGap,scroll:all[0].parentElement.scrollWidth>all[0].parentElement.clientWidth};});
async function bodyFocus(){await page.getByRole('button',{name:'Toggle layer list',exact:true}).focus();}
async function waitAttribute(locator,name,value){
 for(let i=0;i<100;i++){if(await locator.getAttribute(name)===value)return;await page.waitForTimeout(25);}
 assert.equal(await locator.getAttribute(name),value);
}
async function snapshot(name){await page.screenshot({path:path.join(out,name+'.png')});}
try {
 await page.getByText('Export engine ready',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await saved(p=>!!p.layers.length);
 const original=await state();
 const metrics=[];
 await check('default workspace gives the canvas more area without page overflow',async()=>{
  const before=await fs.readFile(path.join(root,'work/workspace-ui/before.json'),'utf8').then(JSON.parse).catch(()=>null);
  for(const [i,size] of [[1180,760],[1440,900],[1920,1080]].entries()){
   await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(...size),size);
   await page.waitForTimeout(300);
   const measure=()=>canvas.evaluate(c=>{const b=c.getBoundingClientRect();return {width:innerWidth,height:innerHeight,area:b.width*b.height,overflow:document.documentElement.scrollWidth>innerWidth};});
   // The library panel (232 px, shown by default) takes its room from the centre: with it open the canvas keeps over a fifth
   // of the window (0.24 at 1180 × 760, 0.33 at 1440 × 900); Create's own layout is measured with it as its 28 px strip.
   const open=await measure();
   assert.equal(open.overflow,false);assert.ok(open.area/(open.width*open.height)>.2,`with the library open the canvas is ${(open.area/(open.width*open.height)).toFixed(3)} of the window`);
   await snapshot('studio-library-'+size[0]);
   await page.getByRole('button',{name:'Hide library',exact:true}).click();await page.waitForTimeout(150);
   const m=await measure();
   assert.equal(m.overflow,false);assert.ok(m.area/(m.width*m.height)>.35);
   const baseline=before?.[i];
   const comparable=baseline?.viewport.width===m.width&&baseline?.viewport.height===m.height;
   if(comparable)assert.ok(m.area>baseline.canvas.area*1.5);
   metrics.push({...m,gain:comparable?m.area/baseline.canvas.area:null,libraryOpen:open.area/(open.width*open.height)});
   await snapshot('studio-'+size[0]);
   await page.locator('aside.lib').getByRole('button',{name:'Library',exact:true}).click();await page.locator('aside.lib[data-shown="true"]').waitFor();
  }
 });
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1440,900));
 await check('Create\'s instruments are the library panel\'s first chip: its search finds them, Escape clears it, and its three chips fit one row',async()=>{
  assert.equal(await page.locator('.workspace-tools').getByRole('button',{name:/library/i}).count(),0,'the viewer tools have no library button of their own');
  assert.equal(await page.locator('aside[popover]').count(),0,'Create has no library popover of its own');
  const rows=await chipRows();
  assert.deepEqual(rows.labels,['Instruments','Presets','Show']);
  assert.equal(rows.tops.length,1);assert.equal(rows.scroll,false,'every chip of Create is in view');
  await libraryShow('Instruments');
  await search.fill('resonant');
  assert.equal(await library.locator('.instrument-card').count(),1);
  const card=await library.locator('.instrument-card').first().boundingBox(),grid=await library.locator('.lib-grid').boundingBox();
  assert.ok(card.width>grid.width-40,'an instrument card takes the panel\'s row');
  await snapshot('search');
  // The search's text stays when the chip changes.
  await library.getByRole('button',{name:'Show',exact:true}).click();
  assert.equal(await search.inputValue(),'resonant');
  await library.getByRole('button',{name:'Instruments',exact:true}).click();
  await search.press('Escape');assert.equal(await search.inputValue(),'');
  assert.equal(await library.getAttribute('data-shown'),'true');
  assert.ok(await library.locator('.instrument-card').count()>10);
  // The other workspaces keep one row of five chips, and Create's chip is its own.
  await bodyFocus();await page.keyboard.press('ControlOrMeta+3');await page.getByRole('region',{name:'Map',exact:true}).waitFor();
  const map=await chipRows();
  assert.deepEqual(map.labels,['All','Show','Presets','Media','Camera']);assert.equal(map.tops.length,1);
  assert.equal(await library.locator('.lib-chips button[aria-pressed="true"]').count(),1);
  await page.keyboard.press('ControlOrMeta+1');await page.getByLabel('Project name',{exact:true}).waitFor();
  assert.equal(await library.getByRole('button',{name:'Instruments',exact:true}).getAttribute('aria-pressed'),'true');
  // The layer rail's + shows the panel on Instruments, from its strip or another chip.
  await library.getByRole('button',{name:'Presets',exact:true}).click();
  await page.getByRole('button',{name:'Hide library',exact:true}).click();await library.locator('.lib-strip').waitFor();
  await page.getByRole('button',{name:'Add instrument',exact:true}).click();
  await page.locator('aside.lib[data-shown="true"]').waitFor();
  assert.equal(await library.getByRole('button',{name:'Instruments',exact:true}).getAttribute('aria-pressed'),'true');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Search the library');
  assert.deepEqual(await state(),original);
 });
 await check('instrument insertion, rail selection and expanded layer actions remain available',async()=>{
  await libraryShow();await search.fill('sculpture');
  await page.getByRole('button',{name:'Add sculpture',exact:true}).click();
  await saved(p=>p.layers.length===2);
  assert.equal(await library.getAttribute('data-shown'),'true','adding an instrument leaves the library shown');
  assert.equal(await search.inputValue(),'sculpture');await search.fill('');
  const surface=page.getByRole('button',{name:'Select '+original.layers[0].name,exact:true});
  await surface.click();
  await page.waitForFunction(name=>document.querySelector('[aria-label="Layer name"]')?.value===name,original.layers[0].name);
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Toggle layer list',exact:true}).getAttribute('aria-expanded'),'true');
  assert.equal(await page.getByLabel('Hide layer',{exact:true}).count(),2);
  await snapshot('layers');
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
 });
 await check('a colour drag and a typed duration are one undo step each; an eye solos, a duplicate lands above its original',async()=>{
  const before=await state(),undo=page.getByTitle('Undo · ⌘Z',{exact:true}),back=()=>saved(p=>JSON.stringify(p)===JSON.stringify(before));
  const swatch=page.locator('#inspector-panel input[type="color"]').first();
  for(const [type,value] of [['input','#112233'],['input','#223344'],['input','#334455'],['change','#334455']])await swatch.evaluate((e,[type,value])=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event(type,{bubbles:true}));},[type,value]);
  await saved(p=>p.layers[0].palette[0]==='#334455');await undo.click();await back();
  const duration=page.getByLabel('Loop duration',{exact:true});
  await duration.fill('');assert.equal(await duration.inputValue(),'');await duration.pressSequentially('25');await duration.press('Enter');
  await saved(p=>p.duration===25);await undo.click();await back();
  await duration.fill('44');await duration.press('Escape');assert.equal(await duration.inputValue(),String(before.duration));
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
  const eyes=page.locator('.layer-visibility');
  await eyes.last().click({modifiers:['Alt']});await saved(p=>p.layers[0].visible&&!p.layers[1].visible);
  await eyes.last().click({modifiers:['Alt']});await back();
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
  await page.getByTitle('Duplicate layer',{exact:true}).click();
  await saved(p=>p.layers.length===3&&p.layers[0].id===before.layers[0].id&&p.layers[1].name===before.layers[0].name+' copy');
  await undo.click();await back();
  await page.getByRole('button',{name:'Select '+before.layers[0].name,exact:true}).click();
 });
 await check('compact parameter edits, resets and disclosure preserve exact undo',async()=>{
  const before=await state();
  const flow=page.getByLabel('Flow value',{exact:true});
  const row=await flow.evaluate(e=>e.closest('.parameter').getBoundingClientRect().height);
  assert.ok(row<=36);
  await flow.fill('0.71');await flow.press('Enter');
  await saved(p=>p.layers[0].params.warp===.71);
  await page.getByTitle('Undo · ⌘Z',{exact:true}).click();await saved(p=>JSON.stringify(p)===JSON.stringify(before));
  const advanced=page.locator('details.advanced-controls').filter({has:page.locator('summary',{hasText:'Advanced shape'})});
  await advanced.locator('summary').click();
  assert.equal(await page.getByLabel('Center horizontal value',{exact:true}).isVisible(),true);
  await page.getByLabel('Center horizontal value',{exact:true}).fill('0.15');await page.getByLabel('Center horizontal value',{exact:true}).press('Tab');
  await saved(p=>p.layers[0].params.centerX===.15);
  await page.getByRole('button',{name:'Reset Center horizontal',exact:true}).click();
  await saved(p=>p.layers[0].params.centerX===0);
  await advanced.locator('summary').click();
  await page.locator('.inspector-section').filter({has:page.locator(':scope > summary',{hasText:'Material'})}).locator(':scope > summary').click();
  assert.equal(await page.getByLabel('Relief value',{exact:true}).isVisible(),true);
 });
 await check('variation settings are contextual and keep their settings when dismissed',async()=>{
  const settings=page.locator('#variation-settings');assert.equal(await settings.isVisible(),false);
  await page.getByRole('button',{name:'Variation settings',exact:true}).click();
  await settings.waitFor();
  await page.getByLabel('Variation amount',{exact:true}).selectOption('0.65');
  await page.getByTitle('Lock structure',{exact:true}).click();
  await snapshot('variation');
  await page.getByRole('button',{name:'Close variation settings',exact:true}).click();
  await settings.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Variation settings',exact:true}).click();
  assert.equal(await page.getByLabel('Variation amount',{exact:true}).inputValue(),'0.65');
  await page.getByTitle('Unlock structure',{exact:true}).click();
  await page.getByRole('button',{name:'Close variation settings',exact:true}).click();
  const before=await state();await page.getByRole('button',{name:'Randomize effect',exact:true}).click();
  await saved(p=>JSON.stringify(p.layers[0].params)!==JSON.stringify(before.layers[0].params));
 });
 await check('focus mode restores panels, Escape and shortcuts do not interfere with text editing',async()=>{
  const before=await state();
  await libraryShow();await search.fill('focus');
  await page.getByRole('button',{name:'Toggle inspector',exact:true}).click();
  await page.getByRole('complementary',{name:'Layer inspector',exact:true}).waitFor({state:'hidden'});
  await bodyFocus();await page.keyboard.press('f');
  await page.getByRole('button',{name:'Exit focus mode',exact:true}).waitFor();
  assert.equal(await page.locator('header.top-bar').isVisible(),false);
  assert.equal(await page.getByRole('complementary',{name:'Composition layers',exact:true}).isVisible(),false);
  await page.waitForFunction(()=>{const c=document.querySelector('canvas[aria-label="Composition preview"]').getBoundingClientRect(),h=document.querySelector('.preview-host'),fit=Math.min(h.clientWidth,h.clientHeight*16/9);return Math.abs(c.width-fit)<3&&c.width>innerWidth*.5;});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await snapshot('focus');
  // Focus mode hides the library with the rest of the layout; Esc leaves focus mode, and the library comes back as it was.
  assert.equal(await library.isVisible(),false,'focus mode hides the library');
  await page.keyboard.press('Escape');await page.getByRole('button',{name:'Focus preview',exact:true}).waitFor();
  await library.waitFor();
  assert.equal(await search.inputValue(),'focus','the library\'s search survives focus mode');
  assert.equal(await library.getByRole('button',{name:'Instruments',exact:true}).getAttribute('aria-pressed'),'true');
  await search.fill('');
  assert.equal(await page.getByRole('complementary',{name:'Layer inspector',exact:true}).isVisible(),false);
  await bodyFocus();await page.keyboard.press('i');
  await page.getByRole('complementary',{name:'Layer inspector',exact:true}).waitFor();
  const name=page.getByLabel('Project name',{exact:true});await name.focus();
  const text=await name.inputValue();await name.fill('f bil');
  assert.equal(await page.getByRole('button',{name:'Focus preview',exact:true}).isVisible(),true);
  assert.equal(await library.getAttribute('data-shown'),'true','typing l in a field leaves the library as it was');await name.fill(text);await name.press('Tab');
  assert.deepEqual(await state(),before);
 });
 await check('animation keys and Finish edits remain fully functional in compact rows',async()=>{
  await page.getByTitle('Animate Flow',{exact:true}).click();
  await page.getByRole('group',{name:'Motion source',exact:true}).getByRole('button',{name:'Keys',exact:true}).click();
  const key=page.getByRole('slider',{name:'Keyframe 1',exact:true});
  await key.focus();await key.press('ArrowUp');
  await saved(p=>p.layers[0].modulations.warp?.points[0].value===.05);
  await page.getByRole('group',{name:'Motion source',exact:true}).getByRole('button',{name:'Off',exact:true}).click();
  await saved(p=>!p.layers[0].modulations.warp);
  assert.equal(await page.locator('.motion-strip').count(),0,'Off closes the motion.');
  const wave=page.getByTitle('Animate Flow',{exact:true}),strip=page.getByRole('group',{name:'Flow motion',exact:true});
  assert.equal(await wave.evaluate(e=>e===document.activeElement),true,'Off hands the keyboard back to the wave.');
  await wave.click();await saved(p=>p.layers[0].modulations.warp?.kind==='sine');
  assert.equal(await strip.count(),1,'One click starts the motion and opens it under its row.');
  assert.equal(await page.getByRole('button',{name:'Shape',exact:true}).getAttribute('aria-pressed'),'true','The wave stays on its tab.');
  await wave.click();assert.equal(await strip.count(),0,'A second click closes the motion.');
  await saved(p=>p.layers[0].modulations.warp?.kind==='sine');await wave.click();assert.equal(await strip.count(),1);
  await page.getByRole('button',{name:'Undo · ⌘Z',exact:true}).click();await saved(p=>!p.layers[0].modulations.warp);
  assert.equal(await page.locator('.motion-strip').count(),0,'One undo takes the motion and its strip away.');
  await page.getByRole('button',{name:'Finish',exact:true}).click();await openFinish(page,'Transform');
  await page.getByTitle('Animate Size',{exact:true}).click();await saved(p=>p.layers[0].modulations['transform.scale']?.kind==='sine'&&!p.layers[0].modulations.scale);
  assert.equal(await page.locator('.motion-strip').count(),1);await snapshot('motion-under-size');
  await page.getByRole('group',{name:'Size motion',exact:true}).getByRole('button',{name:'Off',exact:true}).click();await saved(p=>!p.layers[0].modulations['transform.scale']);
  await page.getByRole('button',{name:'Finish',exact:true}).click();await openFinish(page,'Tonal finishing');
  const gamma=page.getByLabel('Midtone gamma value',{exact:true});
  const before=await state();await gamma.fill('1.17');await gamma.press('Enter');
  await saved(p=>p.layers[0].params.toneGamma===1.17);
  await page.getByTitle('Undo · ⌘Z',{exact:true}).click();await saved(p=>JSON.stringify(p)===JSON.stringify(before));
  await page.getByRole('button',{name:'Shape',exact:true}).click();
 });
 await check('colour sections show on a Surface layer and not on a Graphic layer',async()=>{
  const titles=['Colour split','Gradient map','Colour balance','Key'];
  for(const [kind,expected] of [['surface',true],['graphic',false]]){
   const p={...model.createProject(),layers:[model.createLayer(kind)]};
   await fs.writeFile(fixture,JSON.stringify(p));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===p.id);
   await page.getByRole('button',{name:'Finish',exact:true}).click();
   await openFinish(page);
   const panel=page.locator('.inspector-content');
   assert.equal(await page.locator('.finish-row').count(),4,kind+': a new layer lists only its layer settings');
   assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'The Finish list fits one screen.');
   await page.getByRole('button',{name:'Add effect',exact:true}).click();
   for(const title of titles)assert.equal(await page.getByRole('button',{name:'Add '+title,exact:true}).count(),expected?1:0,kind+': '+title);
   if(expected){
    for(const group of ['Colour','Light','Depth','Warp','Surface','Time','Signal']){
     await page.getByRole('group',{name:'Effect groups',exact:true}).getByRole('button',{name:group,exact:true}).click();
     assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'The '+group+' group of Add effect fits one screen.');
     if(group==='Warp')assert.equal(await page.locator('.finish-picker-group button').count(),7,'The Warp filter shows seven cards.');
    }
    const groupRow=page.getByRole('group',{name:'Effect groups',exact:true});
    assert.equal(await groupRow.getByRole('button').count(),8,'The picker has All and seven groups.');
    assert.equal(await groupRow.getByRole('button').evaluateAll(all=>new Set(all.map(b=>Math.round(b.getBoundingClientRect().top))).size),1,'All seven groups sit on one row.');
    await groupRow.getByRole('button',{name:'Signal',exact:true}).click();
    for(const title of ['Datamosh','VHS','Dropout','CRT','JPEG damage','Databend'])assert.equal(await page.getByRole('button',{name:'Add '+title,exact:true}).count(),1,'Signal lists '+title);
    assert.equal(await page.locator('.finish-picker-group button').count(),6,'The Signal filter shows six cards.');
    assert.ok(await page.locator('.finish-picker-group img').evaluateAll(all=>all.length===6&&all.every(i=>i.complete&&i.naturalWidth>0)),'The Signal cards have thumbnails.');
    await groupRow.getByRole('button',{name:'All',exact:true}).click();
    assert.ok(await page.locator('.finish-picker img').evaluateAll(all=>all.length===32&&all.every(i=>i.complete&&i.naturalWidth>0)),'Every effect has a thumbnail.');
    await snapshot('add-effect');
    const search=page.getByLabel('Search effects',{exact:true});await search.fill('halftone');
    assert.equal(await page.locator('.finish-picker-group button').count(),1);await search.fill('');await page.keyboard.press('Escape');
    assert.equal(await page.locator('.finish-picker').count(),0);
    await page.getByRole('button',{name:'Add effect',exact:true}).click();
    assert.equal(await page.getByRole('group',{name:'Effect groups',exact:true}).getByRole('button',{name:'All',exact:true}).getAttribute('aria-pressed'),'true','The group filter starts at All again.');
    await openFinish(page);
    for(const [title,key] of [['Warp','bendAmount'],['Liquid','liquidAmount'],['Luma Warp','lumaWarpAmount'],['Polar','polarAmount'],['Mirror','mirrorAmount'],['Pixel sort','sortAmount'],['Strata','strataAmount'],['Datamosh','moshAmount'],['Depth','popAmount'],['Raster lines','rasterAmount'],['Light rays','rayAmount'],['Neon trails','neonAmount'],['Point cloud','pointsAmount']]){
     await openFinish(page,title);await saved(x=>x.layers[0].params[key]>0);
     assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),title+' fits one screen.');
     if(title==='Luma Warp'){
      assert.equal(await page.getByText('There is no layer below this one, so nothing moves.',{exact:true}).count(),0);
      await page.getByLabel('Driven by',{exact:true}).selectOption('1');await saved(x=>x.layers[0].params.lumaWarpSource===1);
      assert.equal(await page.getByText('There is no layer below this one, so nothing moves.',{exact:true}).count(),1,'The bottom layer says why nothing moves.');
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Luma Warp with its message fits one screen.');
     }
     if(title==='Pixel sort'){
      assert.deepEqual(await page.getByLabel('Shape',{exact:true}).locator('option').allTextContents(),['Across','Rays','Rings']);
      assert.deepEqual(await page.getByLabel('Sort by',{exact:true}).locator('option').allTextContents(),['Brightness','Hue','Saturation']);
      assert.equal(await page.getByLabel('Angle value',{exact:true}).count(),1,'Across shows Angle.');
      assert.equal(await page.getByLabel('Centre X value',{exact:true}).count(),0,'Across has no centre.');
      assert.equal(await page.getByLabel('Swing depth value',{exact:true}).count(),0,'No swing hides its depth.');
      for(const label of ['Invert range','Reverse'])assert.equal(await page.getByRole('switch',{name:label,exact:true}).getAttribute('aria-checked'),'false',label+' starts off.');
      assert.equal(await page.getByTitle('Animate Angle',{exact:true}).count(),1,'Angle can animate.');
      await page.getByTitle('Animate Angle',{exact:true}).click();await saved(x=>x.layers[0].modulations.sortAngle?.kind==='sine');
      await page.getByRole('group',{name:'Angle motion',exact:true}).getByRole('button',{name:'Off',exact:true}).click();await saved(x=>!x.layers[0].modulations.sortAngle);
      for(const label of ['Shape','Sort by','Max run','Range swing per loop','Spin per loop'])assert.equal(await page.getByTitle('Animate '+label,{exact:true}).count(),0,label+' cannot animate.');
      await page.getByRole('switch',{name:'Reverse',exact:true}).click();await saved(x=>x.layers[0].params.sortReverse===1);
      await page.getByRole('switch',{name:'Reverse',exact:true}).click();await saved(x=>x.layers[0].params.sortReverse===0);
      const swing=page.getByLabel('Range swing per loop value',{exact:true});await swing.fill('2');await swing.press('Enter');await saved(x=>x.layers[0].params.sortSwing===2);
      for(const [shape,label] of [['0','Across'],['1','Rays'],['2','Rings']]){
       await page.getByLabel('Shape',{exact:true}).selectOption(shape);await saved(x=>x.layers[0].params.sortShape===Number(shape));
       assert.equal(await page.getByLabel('Swing depth value',{exact:true}).count(),1,label+' with Range swing shows its depth.');
       assert.equal(await panel.evaluate(e=>Math.max(0,e.scrollHeight-e.clientHeight)),0,'Pixel sort '+label+' with Range swing fits one screen.');
      }
      assert.ok(!/bitonic|segment|\bkey\b|luma|composite/i.test(await panel.innerText()),'Pixel sort uses plain words.');
     }
     if(title==='Strata'){
      const part=name=>page.getByRole('group',{name:'Strata settings',exact:true}).getByRole('button',{name,exact:true}).click();
      assert.equal(await page.getByLabel('Angle value',{exact:true}).count(),1,'Across shows Angle.');
      await page.getByLabel('Shape',{exact:true}).selectOption('1');await saved(x=>x.layers[0].params.strataShape===1);
      assert.equal(await page.getByLabel('Centre X value',{exact:true}).count(),1,'Rays shows its centre.');
      assert.equal(await page.getByLabel('Angle value',{exact:true}).count(),0,'Rays has no angle.');
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Strata Rays fits one screen.');await snapshot('strata-lines');
      await part('Colour');assert.equal(await page.getByLabel('Colours',{exact:true}).locator('option').count(),20);
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Strata Colour fits one screen.');await snapshot('strata-colour');
      await part('Motion');assert.equal(await page.getByTitle('Animate Push',{exact:true}).count(),1,'Push can animate.');
      assert.equal(await page.getByTitle('Animate Flow',{exact:true}).count(),0,'Flow cannot animate.');
      const flow=page.getByLabel('Flow value',{exact:true});await flow.fill('240');await flow.press('Enter');await saved(x=>x.layers[0].params.strataFlow===240);
      assert.equal(await page.getByText(/^Safety holds Flow at/).count(),1,'The panel says when Safety holds Flow.');
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Strata Motion fits one screen.');await snapshot('strata-motion');
     }
     await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params[key]===0);
    }
    await page.getByRole('button',{name:'Add effect',exact:true}).click();
    await page.getByRole('group',{name:'Effect groups',exact:true}).getByRole('button',{name:'Surface',exact:true}).click();
    for(const title of ['LED wall','Characters','Tiles'])assert.equal(await page.getByRole('button',{name:'Add '+title,exact:true}).count(),1,'Surface lists '+title);
    assert.ok(await page.locator('.finish-picker-group img').evaluateAll(all=>all.length>=4&&all.every(i=>i.complete&&i.naturalWidth>0)),'The Surface cards have thumbnails.');
    assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'The Surface group with the new cards fits one screen.');
    await page.keyboard.press('Escape');
    for(const [title,key,hidden] of [['LED wall','ledAmount','LED pitch value'],['Characters','charAmount','Character size value'],['Tiles','tileAmount','Tile size value']]){
     await openFinish(page,title);await saved(x=>x.layers[0].params[key]>0);
     assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),title+' fits one screen.');
     assert.equal(await page.getByLabel(hidden,{exact:true}).count(),1,title+' shows its own controls.');
     await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params[key]===0);
    }
    const banned=/YUV|DCT|coefficient|quantis|luma|XOR|serpentine/i;
    for(const [title,key,shown,absent] of [['VHS','vhsAmount',['Tracking wobble value','Rolling bar per loop value'],[]],['Dropout','dropAmount',['Dropout chance value','Dropout bands value'],['Dropout fill value']],['CRT','crtAmount',['Screen curve value','Scan lines value','Mask size value'],['Screen mask value','Outside the screen value']],['JPEG damage','jpegAmount',['Quality value','Block size value','Block changes per loop value'],[]],['Databend','databendAmount',['Distance value','Repeats value'],['Databend mode value','Direction value']]]){
     await openFinish(page,title);await saved(x=>x.layers[0].params[key]>0);
     assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),title+' fits one screen.');
     for(const label of shown)assert.equal(await page.getByLabel(label,{exact:true}).count(),1,title+' shows '+label);
     for(const label of absent)assert.equal(await page.getByLabel(label,{exact:true}).count(),0,title+' has no slider called '+label);
     assert.ok(!banned.test(await panel.innerText()),title+' uses plain words.');
     if(title==='Dropout'){await page.getByLabel('Dropout fill',{exact:true}).selectOption('2');await saved(x=>x.layers[0].params.dropFill===2);}
     if(title==='CRT'){
      assert.deepEqual(await page.getByLabel('Screen mask',{exact:true}).locator('option').allTextContents(),['None','Stripes','Slots','Dots']);
      assert.deepEqual(await page.getByLabel('Outside the screen',{exact:true}).locator('option').allTextContents(),['Transparent','Black']);
      for(const mask of ['1','2','3']){
       await page.getByLabel('Screen mask',{exact:true}).selectOption(mask);await saved(x=>x.layers[0].params.crtMask===Number(mask));
       assert.equal(await page.getByLabel('Mask size value',{exact:true}).count(),1,'A mask shows Mask size.');
       assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'CRT with mask '+mask+' fits one screen.');
      }
      await page.getByLabel('Screen mask',{exact:true}).selectOption('0');await saved(x=>x.layers[0].params.crtMask===0);
      assert.equal(await page.getByLabel('Mask size value',{exact:true}).count(),0,'No mask hides Mask size.');
     }
     if(title==='JPEG damage'){
      const slips=page.getByLabel('Stream errors value',{exact:true});await slips.fill('0');await slips.press('Enter');await saved(x=>x.layers[0].params.jpegSlips===0);
      const g=page.getByLabel('Broken blocks value',{exact:true});await g.fill('0');await g.press('Enter');await saved(x=>x.layers[0].params.jpegGlitch===0);
      assert.equal(await page.getByLabel('Block changes per loop value',{exact:true}).count(),0,'No broken blocks hides their change rate.');
      await g.fill('.5');await g.press('Enter');await saved(x=>x.layers[0].params.jpegGlitch===.5);
      assert.equal(await page.getByLabel('Block changes per loop value',{exact:true}).count(),1,'Broken blocks shows its change rate.');
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'JPEG damage with broken blocks fits one screen.');
     }
     if(title==='Databend'){
      assert.deepEqual(await page.getByLabel('Databend mode',{exact:true}).locator('option').allTextContents(),['Echo','Comb','Fold','Stutter','Corrupt','Slip']);
      assert.deepEqual(await page.getByLabel('Direction',{exact:true}).locator('option').allTextContents(),['Across','Down','Wrap']);
      await page.getByLabel('Databend mode',{exact:true}).selectOption('0');await saved(x=>x.layers[0].params.databendMode===0);
      for(const label of ['Repeats value','Feedback value','Distance value','Channel split value'])assert.equal(await page.getByLabel(label,{exact:true}).count(),1,'Echo shows '+label);
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Databend Echo with Repeats and Feedback fits one screen.');
      await page.getByLabel('Databend mode',{exact:true}).selectOption('3');await saved(x=>x.layers[0].params.databendMode===3);
      for(const label of ['Cycles per loop value','Depth value','Distance value'])assert.equal(await page.getByLabel(label,{exact:true}).count(),1,'Stutter shows '+label);
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Databend Stutter fits one screen.');
      await page.getByLabel('Databend mode',{exact:true}).selectOption('1');await saved(x=>x.layers[0].params.databendMode===1);
      assert.equal(await page.getByLabel('Cycles per loop value',{exact:true}).count(),1,'Comb shows Cycles.');
      assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Databend Comb fits one screen.');
      await page.getByLabel('Databend mode',{exact:true}).selectOption('2');await saved(x=>x.layers[0].params.databendMode===2);
      assert.equal(await page.getByLabel('Direction',{exact:true}).count(),0,'Fold has no direction.');
     }
     await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params[key]===0);
    }
    await openFinish(page,'Print screen');await saved(x=>x.layers[0].params.printMix>0);
    assert.ok((await page.getByLabel('Screen type',{exact:true}).locator('option').allTextContents()).includes('Blue noise'),'Print offers Blue noise.');
    await page.getByRole('group',{name:'Print screen settings',exact:true}).getByRole('button',{name:'Colour',exact:true}).click();
    assert.ok((await page.getByLabel('Screen colour',{exact:true}).locator('option').allTextContents()).includes('Retro palette'),'Print offers Retro palette.');
    await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params.printMix===0);
    await openFinish(page,'Colour split');await saved(x=>x.layers[0].params.splitAmount===36);
    assert.equal(await page.getByLabel('Split shape',{exact:true}).count(),1);
    assert.equal(await page.getByLabel('Channel order',{exact:true}).count(),1);
    await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params.splitAmount===0);
    assert.equal(await page.getByRole('button',{name:'Colour split settings',exact:true}).count(),0);
    await openFinish(page,'Gradient map');assert.equal(await page.getByLabel('Gradient colours',{exact:true}).count(),1);
    await openFinish(page,'Key');assert.equal(await page.getByLabel('Key by',{exact:true}).count(),1);
    await openFinish(page,'Glow');await saved(x=>x.layers[0].params.glowMix===.4);
    const glow=page.getByRole('switch',{name:'Glow on',exact:true}),amount=page.getByLabel('Glow amount value',{exact:true});await amount.fill('1.37');await amount.press('Enter');await saved(x=>x.layers[0].params.glowMix===1.37);
    await glow.click();await saved(x=>x.layers[0].params.glowMix===0);
    await page.getByRole('button',{name:'Shape',exact:true}).click();await page.getByRole('button',{name:'Finish',exact:true}).click();
    await glow.click();await saved(x=>x.layers[0].params.glowMix===1.37);
    await openFinish(page);assert.equal(await page.getByRole('button',{name:'Glow settings',exact:true}).count(),1);
    await openFinish(page,'Feedback');await saved(x=>x.layers[0].params.echo===1);
    assert.ok(await panel.evaluate(e=>e.scrollHeight<=e.clientHeight),'Feedback fits one screen.');
    // Reset, then the switch: the opening look again, not the bare amount.
    await page.getByRole('button',{name:'Reset',exact:true}).click();await saved(x=>x.layers[0].params.echo===0&&x.layers[0].params.echoWindow===0);
    await page.getByRole('switch',{name:'Feedback on',exact:true}).click();await saved(x=>x.layers[0].params.echo===1&&x.layers[0].params.echoWindow===.7);
    await page.getByRole('button',{name:'Remove',exact:true}).click();await saved(x=>x.layers[0].params.echo===0);
    await openFinish(page,'Feedback');await saved(x=>x.layers[0].params.echo===1&&x.layers[0].params.echoWindow===.7);
    await page.getByRole('button',{name:'Damage',exact:true}).click();assert.equal(await page.getByLabel('Echo melt value',{exact:true}).count(),1);
    await openFinish(page);
   }
   await page.getByRole('button',{name:'Shape',exact:true}).click();
  }
  await fs.writeFile(fixture,JSON.stringify(original));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===original.id);
 });
 await check('Luma explains a zero-opacity layer below, and the group filter survives a layer switch honestly',async()=>{
  const named=(kind,name,extra={})=>({...model.createLayer(kind),name,...extra});
  const p={...model.createProject(),layers:[named('surface','Under',{opacity:0}),named('surface','Over'),named('graphic','Flat')]};
  await fs.writeFile(fixture,JSON.stringify(p));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===p.id);
  await page.getByRole('button',{name:'Select Over',exact:true}).click();
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await openFinish(page,'Luma Warp');await saved(x=>x.layers[1].params.lumaWarpAmount>0);
  await page.getByLabel('Driven by',{exact:true}).selectOption('1');await saved(x=>x.layers[1].params.lumaWarpSource===1);
  assert.equal(await page.getByText('There is no layer below this one, so nothing moves.',{exact:true}).count(),1,'A zero-opacity layer below counts as nothing below.');
  await openFinish(page);await page.getByRole('button',{name:'Add effect',exact:true}).click();
  const groups=page.getByRole('group',{name:'Effect groups',exact:true});
  await groups.getByRole('button',{name:'Warp',exact:true}).click();
  assert.equal(await page.locator('.finish-picker-group button').count(),7,'The Warp filter shows seven cards.');
  await page.getByRole('button',{name:'Select Flat',exact:true}).click();
  await groups.getByRole('button',{name:'All',exact:true}).waitFor();
  assert.equal(await page.getByText('No effects match that search.',{exact:true}).count(),0,'A filter the new layer lacks shows no false empty state.');
  assert.ok(await page.locator('.finish-picker-group button').count()>0,'The picker still lists this layer\'s effects.');
  assert.equal(await groups.getByRole('button',{name:'All',exact:true}).getAttribute('aria-pressed'),'true','The picker falls back to All.');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Shape',exact:true}).click();
  await fs.writeFile(fixture,JSON.stringify(original));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===original.id);
 });
 await check('an instrument or preset swaps the selected layer; + stacks; Undo brings a changed layer back',async()=>{
  await page.getByRole('button',{name:'New',exact:true}).click();await saved(p=>p.layers.length===1&&p.id!==original.id);
  await libraryShow('Instruments');await search.fill('');
  for(const [name,kind] of [['Sculpture','sculpture'],['Oil Slides','oil'],['Kinetic Relief','relief']]){await page.getByRole('button',{name:'Try '+name,exact:true}).click();await saved(p=>p.layers.length===1&&p.layers[0].kind===kind);}
  await libraryShow('Presets');const filter=page.getByLabel('Preset library filter',{exact:true});
  for(const kind of ['surface','sculpture']){await filter.selectOption(kind);await library.locator('.preset-card').first().click();await saved(p=>p.layers.length===1&&p.layers[0].kind===kind);}
  await filter.selectOption('selected');
  await libraryShow('Instruments');await page.getByRole('button',{name:'Add oil slides',exact:true}).click();await saved(p=>p.layers.length===2);
  // A changed layer is swapped too: only it, and Undo brings it back, selected, so the next click swaps it again.
  await page.getByRole('button',{name:'Randomize effect',exact:true}).click();await page.waitForTimeout(300);
  await page.getByRole('button',{name:'Try Sculpture',exact:true}).click();await saved(p=>p.layers.length===2&&p.layers[1].kind==='sculpture');
  await page.locator('.header-actions button[title="Undo · ⌘Z"]').click();await saved(p=>p.layers.length===2&&p.layers[1].kind==='oil');
  await page.getByRole('button',{name:'Try Kinetic Relief',exact:true}).click();await saved(p=>p.layers.length===2&&p.layers[0].kind==='sculpture'&&p.layers[1].kind==='relief');
  await snapshot('trying');
  // The layer rail's + asks for another layer, so the next one clicked goes on top, once.
  await page.getByRole('button',{name:'New',exact:true}).click();await saved(p=>p.layers.length===1);
  await page.getByRole('button',{name:'Add instrument',exact:true}).click();await page.getByRole('button',{name:'Try Sculpture',exact:true}).click();await saved(p=>p.layers.length===2&&p.layers[1].kind==='sculpture');
  await page.getByRole('button',{name:'Try Oil Slides',exact:true}).click();await saved(p=>p.layers.length===2&&p.layers[1].kind==='oil');
  await fs.writeFile(fixture,JSON.stringify(original));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===original.id);
 });
 await check('preset browsing preserves the family filter and applies normal saved looks',async()=>{
  await libraryShow('Presets');await search.fill('');
  const filter=page.getByLabel('Preset library filter',{exact:true});
  assert.equal(Math.round((await filter.boundingBox()).height),28,'the preset filter is a 28 px select');
  await filter.selectOption('finish');
  assert.equal(await library.locator('.finish-card').count(),32);
  await snapshot('finish-library');
  await search.fill('tunnel');
  assert.ok(await library.locator('.preset-card').count()>0);
  await search.fill('');
  await filter.selectOption('surface');
  // Preset cards sit two across, as the look tiles do.
  const [a,b]=await library.locator('.preset-card').evaluateAll(all=>all.slice(0,2).map(c=>{const r=c.getBoundingClientRect();return {top:r.top,left:r.left};}));
  assert.equal(Math.round(a.top),Math.round(b.top),'two preset cards share a row');assert.ok(b.left>a.left);
  const card=library.locator('.preset-card').first(),name=await card.locator('strong').innerText();
  await card.click();await saved(p=>p.layers[0].name===name);
  assert.equal(await library.getAttribute('data-shown'),'true','applying a preset leaves the library shown');
 });
 await check('workspace preferences, the library\'s width and chip among them, survive reload without changing the project',async()=>{
  const before=await state();
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
  await page.getByRole('button',{name:'Toggle inspector',exact:true}).click();
  // The library's width is dragged at its right edge, and its chip is chosen; both are remembered.
  const lib=page.locator('aside.lib'),edge=await lib.locator('.lib-edge').boundingBox(),widthBefore=Math.round((await lib.boundingBox()).width);
  await page.mouse.move(edge.x+edge.width/2,edge.y+200);await page.mouse.down();await page.mouse.move(edge.x+edge.width/2+40,edge.y+200,{steps:5});await page.mouse.up();
  assert.equal(Math.round((await lib.boundingBox()).width),widthBefore+40);
  await lib.getByRole('button',{name:'Presets',exact:true}).click();
  await page.reload();await page.getByText('Export engine ready',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Toggle layer list',exact:true}).getAttribute('aria-expanded'),'true');
  assert.equal(await page.getByRole('button',{name:'Toggle inspector',exact:true}).getAttribute('aria-expanded'),'false');
  assert.equal(Math.round((await lib.boundingBox()).width),widthBefore+40,'the library width was not remembered');
  assert.equal(await lib.getByRole('button',{name:'Presets',exact:true}).getAttribute('aria-pressed'),'true','the library chip was not remembered');
  await lib.getByRole('button',{name:'Instruments',exact:true}).click();
  await lib.locator('.lib-edge').focus();for(let i=0;i<5;i++)await page.keyboard.press('ArrowLeft');
  assert.equal(Math.round((await lib.boundingBox()).width),widthBefore);
  assert.deepEqual(await state(),before);
  await page.getByRole('button',{name:'Toggle layer list',exact:true}).click();
  await page.getByRole('button',{name:'Toggle inspector',exact:true}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
 });
 await check('minimum window size retains usable controls and compact layout',async()=>{
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(960,640));await page.waitForTimeout(300);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false);
  // This profile saved the library as shown, and a saved choice wins at any size; the canvas is measured with it as its strip,
  // as the library starts at this size when nothing is saved.
  await page.getByRole('button',{name:'Hide library',exact:true}).click();await page.waitForTimeout(150);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.ok((await canvas.boundingBox()).width>550);
  await snapshot('small-window');
  await page.locator('aside.lib').getByRole('button',{name:'Library',exact:true}).click();
 });
 await check('all source inspectors retain valid editable control rows',async()=>{
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1440,900));
  for(const kind of ['surface','sculpture','fractal','graphic','oil','liquid','scope','super8','livingink','relief','resonance','texturecuts','glitchtunnel','rings','fluted','soundtunnel','louvre','strands','lantern','agate','dotlattice','chromablocks','strata','moire','solidlight','cathedral','fracture','iris','eventhorizon']){
   const layer=model.createLayer(kind),p={...model.createProject(),layers:[layer]};
   await fs.writeFile(fixture,JSON.stringify(p));await page.getByRole('button',{name:'Open',exact:true}).click();await saved(x=>x.id===p.id);
   await page.getByRole('button',{name:'Shape',exact:true}).click();
   const sections=page.locator('.inspector-content details');
   for(let i=0;i<await sections.count();i++){const section=sections.nth(i);if(!await section.getAttribute('open')&&await section.getAttribute('open')!=='')await section.locator(':scope > summary').click();}
   if(kind==='oil')await page.getByRole('button',{name:'Show fine tuning',exact:true}).click();
   const fields=page.locator('.inspector-content .parameter input[type=number]');
   assert.ok(await fields.count()>2,kind);
   const bad=await fields.evaluateAll(fields=>fields.filter(e=>!Number.isFinite(Number(e.value))||e.getBoundingClientRect().width<40).map(e=>e.getAttribute('aria-label')));
   assert.deepEqual(bad,[],kind);
   const field=fields.first(),label=(await field.getAttribute('aria-label')).replace(/ value$/,'');
   const named=model.parameterDefinitions(kind).filter(d=>d.label===label),definition=named[0]; // two effects may share a label, such as Angle
   assert.ok(definition,kind+': '+label);
   const current=Number(await field.inputValue());
   const value=Number((current+(current+definition.step<=definition.max?definition.step:-definition.step)).toFixed(6));
   await field.fill(String(value));await field.press('Enter');
   await saved(x=>named.some(d=>layer.params[d.key]!==value&&x.layers[0].params[d.key]===value));
   await page.getByTitle('Undo · ⌘Z',{exact:true}).click();await saved(x=>JSON.stringify(x)===JSON.stringify(p));
  }
 });
 await check('saving takes a number still being typed, and asks for a file once, also after an undo',async()=>{
  const file=path.join(out,'saved.formfield'),read=async()=>JSON.parse(await fs.readFile(file,'utf8'));
  await app.evaluate(({dialog},file)=>{globalThis.saveDialogs=0;dialog.showSaveDialog=async()=>{globalThis.saveDialogs++;return {canceled:false,filePath:file};};},file);
  await page.getByRole('button',{name:'New',exact:true}).click();await saved(p=>p.duration===10);
  const duration=page.getByLabel('Loop duration',{exact:true});
  await duration.fill('11');await duration.press('Enter');await duration.fill('12');await page.keyboard.press('ControlOrMeta+s');
  await page.locator('.project-file').waitFor();assert.equal((await read()).duration,12);
  await page.getByTitle('Undo · ⌘Z',{exact:true}).click();await saved(p=>p.duration===11);await page.keyboard.press('ControlOrMeta+s');
  for(let i=0;i<100&&(await read()).duration!==11;i++)await page.waitForTimeout(50);
  assert.equal((await read()).duration,11);assert.equal(await app.evaluate(()=>globalThis.saveDialogs),1);
 });
 await check('export dialog traps focus and restores the compact header action',async()=>{
  const before=await state();
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Export',exact:true});await dialog.waitFor();
  for(let i=0;i<12;i++){await page.keyboard.press('Tab');assert.equal(await dialog.evaluate(d=>d.contains(document.activeElement)),true);}
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  assert.equal(await page.getByRole('button',{name:'Export',exact:true}).evaluate(e=>e===document.activeElement),true);
  assert.deepEqual(await state(),before);
 });
 assert.deepEqual(errors,[]);
 const result={status:'passed',packaged:!!bundle,checks,metrics,errors};await fs.writeFile(path.join(out,'report.json'),JSON.stringify(result,null,2));console.log('Report: '+out);
}catch(error){await snapshot('failure');throw error;}finally{await app.close();}
