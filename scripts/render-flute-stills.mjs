// Fluted Glass stills: every look at four phases at 16:9, 9:16 and 32:9, the first look at four screen shapes, ghosting probes at Open, and four byte checks.
// The loop is the app's default project length (10 s, createProject); phase is radians round it, so k*pi/2 is loop phase k/4.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/fluted');
await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {INSTRUMENTS} from './src/core/instruments';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow(),errors=[];page.setDefaultTimeout(180000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const failures=[];
try{
 const looks=await page.evaluate(async()=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas'));
  const project=(id,params={})=>{const l=m.applyPreset(m.createLayer('fluted'),id);Object.assign(l.params,params);return {...m.createProject(),transparent:true,layers:[l]};};
  window.qa={r,project,png:async(p,phase,w,h)=>Array.from(await r.exportPNG(p,phase,w,h))};
  return m.INSTRUMENTS.find(i=>i.kind==='fluted').looks.map(l=>l.id);
 });
 const save=async(name,id,phase,w,h,params={})=>fs.writeFile(path.join(out,name),Buffer.from(await page.evaluate(({id,phase,w,h,params})=>window.qa.png(window.qa.project(id,params),phase,w,h),{id,phase,w,h,params})));
 for(const id of looks)for(const k of [0,1,2,3]){await save(`${id}-t${k}.png`,id,k*Math.PI/2,960,540);await save(`${id}-9x16-t${k}.png`,id,k*Math.PI/2,540,960);await save(`${id}-32x9-t${k}.png`,id,k*Math.PI/2,1440,405);}
 for(const [id,params] of [['neon-ribs',{}],['marble-glass',{marbleFlow:1}]])if(looks.includes(id))for(const k of [1,3])await save(`ghost-${id}-open-t${k}.png`,id,k*Math.PI/2,960,540,{...params,glassSafety:2});
 for(const k of [0,1,2,3])await save(`${looks[0]}-gentle-t${k}.png`,looks[0],k*Math.PI/2,960,540,{glassSafety:0});
 for(const [w,h] of [[540,960],[720,720],[960,540],[1280,360]])await save(`shape-${w}x${h}.png`,looks[0],Math.PI,w,h);
 const same=async(a,b)=>page.evaluate(async([a,b])=>{const {png,project}=window.qa,x=await png(project(a[0],a[1]),a[2],160,90),y=await png(project(b[0],b[1]),b[2],160,90);return x.length===y.length&&x.every((v,i)=>v===y[i]);},[a,b]);
 const first=looks[0],checks=[
  ['flowDirection 0 vs pi differ at organic 0',!await same([first,{flowDirection:0,organic:0},.7],[first,{flowDirection:Math.PI,organic:0},.7])],
  ['glassSafety 0 vs 2 differ',!await same([first,{glassSafety:0},.7],[first,{glassSafety:2},.7])],
  ['motion 0 is still at .2 and 3.4',await same([first,{motion:0},.2],[first,{motion:0},3.4])],
  ['phase 0 equals phase 2pi',await same([first,{},0],[first,{},Math.PI*2])],
 ];
 for(const [label,ok] of checks){console.log((ok?'PASS ':'FAIL ')+label);if(!ok)failures.push(label);}
 if(errors.length)failures.push(...errors);
}finally{await page.evaluate(()=>window.qa?.r.dispose()).catch(()=>{});await app.close();}
if(failures.length){console.error(failures.join('\n'));process.exit(1);}
console.log('Stills written to '+path.relative(root,out));
