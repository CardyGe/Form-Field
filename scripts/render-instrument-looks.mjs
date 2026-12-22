// Look sheets for one instrument: every look at four phases (16:9 and 9:16), and eight close frames of the first look for judging motion.
// Run: node scripts/render-instrument-looks.mjs <kind> [look-id]
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const kind=process.argv[2],one=process.argv[3];if(!kind)throw Error('Name an instrument kind');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/looks',kind);
await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset} from './src/core/project';export {INSTRUMENTS} from './src/core/instruments';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow(),errors=[];page.setDefaultTimeout(180000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
 const sheets=await page.evaluate(async({kind,one})=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas')),TAU=Math.PI*2;
  const looks=m.INSTRUMENTS.find(i=>i.kind===kind).looks.filter(l=>!one||l.id===one).map(l=>l.id);
  const cell=async(ctx,id,phase,w,h,x,y,dw,dh)=>{const p={...m.createProject(),layers:[m.applyPreset(m.createLayer(kind),id)]},b=await createImageBitmap(new Blob([await r.exportPNG(p,phase,w,h)]));ctx.drawImage(b,x,y,dw,dh);b.close();};
  const sheet=async(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;await draw(c.getContext('2d'));return c.toDataURL('image/png').split(',')[1];};
  const result={};
  result.wide=await sheet(4*480,looks.length*270,async c=>{for(const [j,id] of looks.entries())for(let k=0;k<4;k++)await cell(c,id,k*TAU/4+.3,960,540,k*480,j*270,480,270);});
  result.tall=await sheet(looks.length*2*200,356,async c=>{for(const [j,id] of looks.entries())for(let k=0;k<2;k++)await cell(c,id,k*TAU/2+.3,720,1280,(j*2+k)*200,0,200,356);});
  result.motion=await sheet(4*480,2*270,async c=>{for(let k=0;k<8;k++)await cell(c,looks[0],.3+k*TAU/60,960,540,(k%4)*480,Math.floor(k/4)*270,480,270);});
  result.full=await sheet(1920,1080,async c=>cell(c,looks[0],1.9,1920,1080,0,0,1920,1080));
  r.dispose();return result;
 },{kind,one});
 for(const [name,data] of Object.entries(sheets))await fs.writeFile(path.join(out,name+'.png'),Buffer.from(data,'base64'));
 if(errors.length)throw Error(errors.join('\n').slice(0,4000));
 console.log('Sheets in '+out);
}finally{await app.close();}
