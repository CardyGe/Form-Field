// Look sheets for one kind: every look at four phases (16:9 and 9:16), and eight close frames of the first look for judging motion.
// Run: node scripts/render-instrument-looks.mjs <kind> [look-id] [--video]   (--video adds one 10 s loop per look; needs ffmpeg)
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const kind=process.argv[2],one=process.argv.slice(3).find(a=>!a.startsWith('--'));if(!kind)throw Error('Name an instrument kind');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/looks',kind);
await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow(),errors=[];page.setDefaultTimeout(180000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
 const sheets=await page.evaluate(async({kind,one})=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas')),TAU=Math.PI*2;
  const looks=m.PRESETS.filter(l=>l.kind===kind&&(!one||l.id===one)).map(l=>l.id);
  const cell=async(ctx,id,phase,w,h,x,y,dw,dh)=>{const p={...m.createProject(),layers:[m.applyPreset(m.createLayer(kind),id)]},b=await createImageBitmap(new Blob([await r.exportPNG(p,phase,w,h)]));ctx.drawImage(b,x,y,dw,dh);b.close();};
  const sheet=async(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;await draw(c.getContext('2d'));return c.toDataURL('image/png').split(',')[1];};
  const result={};
  // Six looks to a sheet, so each frame stays big enough to judge.
  for(let page=0;page*6<looks.length;page++){const some=looks.slice(page*6,page*6+6);result['wide'+(page||'')]=await sheet(4*480,some.length*270,async c=>{for(const [j,id] of some.entries())for(let k=0;k<4;k++)await cell(c,id,k*TAU/4+.3,960,540,k*480,j*270,480,270);});}
  result.tall=await sheet(looks.length*2*200,356,async c=>{for(const [j,id] of looks.entries())for(let k=0;k<2;k++)await cell(c,id,k*TAU/2+.3,720,1280,(j*2+k)*200,0,200,356);});
  result.motion=await sheet(4*480,2*270,async c=>{for(let k=0;k<8;k++)await cell(c,looks[0],.3+k*TAU/60,960,540,(k%4)*480,Math.floor(k/4)*270,480,270);});
  for(const id of looks)result[id]=await sheet(1920,1080,async c=>cell(c,id,1.9,1920,1080,0,0,1920,1080));
  r.dispose();return result;
 },{kind,one});
 for(const [name,data] of Object.entries(sheets))await fs.writeFile(path.join(out,name+'.png'),Buffer.from(data,'base64'));
 if(errors.length)throw Error(errors.join('\n').slice(0,4000));
 if(process.argv.includes('--video')){
  const looks=await page.evaluate(({kind,one})=>import('./renderer.js').then(m=>{window.video={m,r:new m.StudioRenderer(document.querySelector('canvas'))};return m.PRESETS.filter(l=>l.kind===kind&&(!one||l.id===one)).map(l=>l.id);}),{kind,one});
  for(const id of looks){
   const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-crf','18','-pix_fmt','yuv420p',path.join(out,id+'.mp4')],{stdio:['pipe','inherit','inherit']}),done=once(ff,'close');
   for(let i=0;i<300;i+=10)for(const f of await page.evaluate(async({kind,id,i})=>{const {m,r}=window.video,p={...m.createProject(),layers:[m.applyPreset(m.createLayer(kind),id)]},list=[];
    for(let k=i;k<i+10;k++){r.render(p,k/300*Math.PI*2,1280,720);const b=new Uint8Array(await (await new Promise(done=>document.querySelector('canvas').toBlob(done,'image/jpeg',.95))).arrayBuffer());let s='';for(let o=0;o<b.length;o+=32768)s+=String.fromCharCode(...b.subarray(o,o+32768));list.push(btoa(s));}return list;},{kind,id,i}))if(!ff.stdin.write(Buffer.from(f,'base64')))await once(ff.stdin,'drain');
   ff.stdin.end();const [code]=await done;if(code)throw Error('ffmpeg failed for '+id);
  }
 }
 console.log('Sheets in '+out);
}finally{await app.close();}
