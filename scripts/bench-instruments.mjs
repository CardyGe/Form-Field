// Frame cost of instrument looks at 1080p and 4K: median of 9 fenced frames each. Run: node scripts/bench-instruments.mjs <kind,...>
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const kinds=(process.argv[2]??'').split(',').filter(Boolean);if(!kinds.length)throw Error('Name instrument kinds');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/bench-instruments');await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {INSTRUMENTS} from './src/core/instruments';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow();page.setDefaultTimeout(180000);
try{
 console.log(JSON.stringify(await page.evaluate(async kinds=>{
  const lib=await import('./renderer.js'),m={...lib,INSTRUMENTS:[...lib.INSTRUMENTS,{kind:'graphic',looks:lib.PRESETS.filter(p=>p.kind==='graphic')}]},r=new m.StudioRenderer(document.querySelector('canvas')),rows={};
  for(const info of m.INSTRUMENTS.filter(i=>kinds.includes(i.kind)))for(const look of info.looks){
   const p={...m.createProject(),layers:[m.applyPreset(m.createLayer(info.kind),look.id)]};await r.prepare(p);rows[look.id]={};
   for(const [name,w,h] of [['1080p',1920,1080],['4K',3840,2160]]){
    const fence=()=>r.renderer.readRenderTargetPixelsAsync(r.linearOutput,0,0,1,1,new Uint16Array(4));r.render(p,.1,w,h);await fence();const t=[];
    for(let i=0;i<9;i++){const a=performance.now();r.render(p,.2+i*.7,w,h);await fence();t.push(performance.now()-a);}
    rows[look.id][name]=+t.sort((a,b)=>a-b)[4].toFixed(1);
   }
  }
  r.dispose();return rows;
 },kinds),null,1));
}finally{await app.close();}
