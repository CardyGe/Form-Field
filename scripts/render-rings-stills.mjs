// Prism Rings stills: every rings look at loop phases 0, .25, .5 and .75, 960x540, into work/prism-rings/.
// The loop is the app's default project length (10 s); --loop <s> renders another.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const at=process.argv.indexOf('--loop'),loop=at>0?Number(process.argv[at+1]):undefined;
if(loop!==undefined&&!(loop>0))throw Error('--loop needs seconds above 0');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/prism-rings'),shell=path.join(out,'shell');
await fs.mkdir(shell,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset} from './src/core/project';export {INSTRUMENTS} from './src/core/instruments';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(shell,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(shell,'index.html'),'<!doctype html><canvas width="960" height="540"></canvas>');
await fs.writeFile(path.join(shell,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(shell,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(shell,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(shell,'main.cjs')],env}),page=await app.firstWindow(),errors=[];page.setDefaultTimeout(180000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
let written=0;
try{
 const ids=await page.evaluate(async()=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas'));
  // createProject()'s duration is what the app shows (Show peaks about 37 rings at 10 s, 73 at 20 s).
  window.still=(id,phase,loop)=>r.exportPNG({...m.createProject(),...(loop?{duration:loop}:{}),layers:[m.applyPreset(m.createLayer('rings'),id)]},phase,960,540).then(b=>Array.from(b));
  return m.INSTRUMENTS.find(i=>i.kind==='rings').looks.map(l=>l.id);
 });
 for(const id of ids)for(let k=0;k<4;k++){
  const bytes=Buffer.from(await page.evaluate(([id,phase,loop])=>window.still(id,phase,loop),[id,k*Math.PI/2,loop]));
  if(errors.length)throw Error(errors.join('\n'));
  await fs.writeFile(path.join(out,`${id}-t${k}.png`),bytes);written++;
 }
 console.log(`Wrote ${written} stills to ${out}`);
}catch(e){console.error(e);process.exitCode=1;}
finally{await app.close();}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
