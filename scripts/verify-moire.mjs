// Moiré on the GPU: no seam in Spokes, fine rulings match a supersampled picture (no shimmer), and fringes pass no faster than Show allows.
// Run: node scripts/verify-moire.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/verify-moire');await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer} from './src/core/project';export {DataUtils} from 'three';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow();page.setDefaultTimeout(180000);
try{
 const rows=await page.evaluate(async()=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas')),TAU=Math.PI*2,rows=[];
  const project=(params,duration=10)=>{const p={...m.createProject(),duration,layers:[m.createLayer('moire')]};Object.assign(p.layers[0].params,params);return p;};
  const luma=async(p,phase,W,H)=>{r.render(p,phase,W,H);const b=new Uint16Array(W*H*4);await r.renderer.readRenderTargetPixelsAsync(r.linearOutput,0,0,W,H,b);const v=new Float32Array(W*H),h=m.DataUtils.fromHalfFloat;for(let i=0;i<v.length;i++)v[i]=.2126*h(b[i*4])+.7152*h(b[i*4+1])+.0722*h(b[i*4+2]);return v;};
  // Both gratings' angle seams lie on the left half of the middle row: the step across it against the steps beside it.
  for(const moireSlide of [0,1,3])for(const moireBands of [.35,1,2.4]){
   const W=480,H=270,v=await luma(project({moireForm:2,moireAngle:0,moireOffset:0,moireOrbit:0,moireDetune:.1,moireSlide,moireBands,moireSafety:2}),.9,W,H);
   const step=y=>{let n=0;for(let x=20;x<180;x++)n+=Math.abs(v[y*W+x]-v[(y-1)*W+x]);return n/160;};
   const seam=step(H/2),beside=Math.max(...[-4,-3,-2,2,3,4].map(k=>step(H/2+k)));rows.push({check:'spokes seam',moireSlide,moireBands,seam:+seam.toFixed(4),beside:+beside.toFixed(4),ok:seam<=beside*1.6+.002});
  }
  // Fine rulings must keep the local brightness of a 12x12 supersampled picture (5 px means: a box average itself still beats at this pitch)
  // and add no pixel-to-pixel roughness the true picture lacks.
  // The limits allow for edge softening, which lowers fringe contrast by up to a quarter while rulings are still a few pixels wide (on each of Dots' two axes).
  const blur=(v,W,H)=>{const o=new Float32Array(v.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let t=0,n=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(x+i>=0&&x+i<W&&y+j>=0&&y+j<H){t+=v[(y+j)*W+x+i];n++;}o[y*W+x]=t/n;}return o;};
  const mean=(a,b)=>a.reduce((t,v,i)=>t+Math.abs(v-b[i]),0)/a.length;
  for(const moireForm of [0,1,2,3])for(const scale of [1,3]){
   const W=320,H=180,S=12,p=project({moireForm,scale,moireLines:120,moireCrisp:1,moireGhost:.5}),a=await luma(p,.9,W,H),b=await luma(p,.9,W*S,H*S),t=new Float32Array(W*H);
   for(let y=0;y<H*S;y++)for(let x=0;x<W*S;x++)t[Math.floor(y/S)*W+Math.floor(x/S)]+=b[y*W*S+x]/S/S;
   const soft=blur(a,W,H),truth=blur(t,W,H),error=mean(soft,truth),rough=mean(a,soft),real=mean(t,truth),level=t.reduce((x,v)=>x+v,0)/t.length;
   rows.push({check:'fine rulings',moireForm,scale,level:+level.toFixed(3),error:+error.toFixed(4),rough:+rough.toFixed(4),real:+real.toFixed(4),ok:error<level*.2&&rough<=real*(moireForm===3?1.4**2:1.4)+level*.01});
  }
  // Full motion at Show: bright-to-dark swings a second at every pixel over one loop.
  for(const moireForm of [0,1,2,3]){
   const W=96,H=54,loop=6,N=loop*60,p=project({moireForm,moireSlide:3,moireOrbit:1,moireSweep:1,moireCrisp:0,moireTint:0,moireGhost:0,moireSafety:1},loop),frames=[];
   for(let i=0;i<N;i++)frames.push(await luma(p,i/N*TAU,W,H));
   const top=Math.max(...frames.map(f=>f.reduce((a,b)=>Math.max(a,b),0))),rates=[];
   for(let i=0;i<W*H;i++){if(moireForm===2&&Math.hypot((i%W-W/2)/H,Math.floor(i/W)/H-.5)<.6)continue;let up=null,n=0;for(const f of frames){const v=f[i]/top;if(v>.6&&up!==true){if(up===false)n++;up=true;}else if(v<.3)up=false;}rates.push(n/loop);}
   const fastest=Math.max(...rates);rows.push({check:'flash rate at Show',moireForm,fastest:+fastest.toFixed(2),ok:fastest<=2.5+1/loop&&fastest>0});
  }
  r.dispose();return rows;
 });
 for(const r of rows)console.log((r.ok?'ok   ':'FAIL ')+JSON.stringify(r));
 if(rows.some(r=>!r.ok))throw Error(rows.filter(r=>!r.ok).length+' of '+rows.length+' failed');console.log('All '+rows.length+' passed');
}finally{await app.close();}
