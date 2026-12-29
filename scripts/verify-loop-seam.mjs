// Does every look of the named instruments close its loop? The step across the seam must be no bigger than the largest equal step elsewhere
// (a quarter and half way round are among them because Agate re-deals its film grain there, as it does at the seam).
// Run: node scripts/verify-loop-seam.mjs <kind,...>
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const kinds=(process.argv[2]??'').split(',').filter(Boolean);if(!kinds.length)throw Error('Name instrument kinds');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'work/loop-seam');await fs.mkdir(out,{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS} from './src/core/project';export {INSTRUMENTS} from './src/core/instruments';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow();page.setDefaultTimeout(180000);
try{
 const rows=await page.evaluate(async kinds=>{
  const lib=await import('./renderer.js'),m={...lib,INSTRUMENTS:[...lib.INSTRUMENTS,{kind:'graphic',looks:lib.PRESETS.filter(p=>p.kind==='graphic')}]},r=new m.StudioRenderer(document.querySelector('canvas')),W=480,H=270,TAU=Math.PI*2,e=.004,rows=[];
  const frame=async(p,t)=>{r.render(p,t,W,H);const b=new Uint16Array(W*H*4);await r.renderer.readRenderTargetPixelsAsync(r.linearOutput,0,0,W,H,b);return b;};
  // Half floats: the raw bits rise with the value, so their difference is a fair measure of change.
  const step=async(p,a,b)=>{const x=await frame(p,a),y=await frame(p,b);let n=0;for(let i=0;i<x.length;i++)n+=Math.abs(x[i]-y[i]);return n/x.length;};
  for(const info of m.INSTRUMENTS.filter(i=>kinds.includes(i.kind))){
   const cases=info.looks.map(l=>[l.id,{}]);
   if(info.kind==='dotlattice')for(const dotRelief of [0,1,2,3,4])for(const dotTurn of [1,2,-1])cases.push(['dot-blackbody',{dotRelief,dotTurn}]);
   if(info.kind==='chromablocks')for(const barShape of [0,1,2,3,4,5,6,7])for(const [barSlide,barScroll,barSteps,barCycle,barMelt,barTravel,barHits,barFlow,barLoose] of [[3,4,16,4,0,3,16,1,1],[-3,-4,1,-4,1,-2,1,2,.5],[2,-3,7,3,.5,0,7,0,0]])cases.push(['chroma-score',{barShape,barSlide,barScroll,barSteps,barCycle,barMelt,barTravel,barHits,barFlow,barLoose,barPulse:1,barFade:.6,barSwell:1,barFloor:1}]);
   // Odd counts and backwards, for whatever these four count per loop.
   const counted={arabesque:['laceGrows','laceTurn','laceCycle','laceTravel'],blacklight:['doodleTravel','doodleRedraws','doodleSpin','doodleFlow','doodleWaves','doodleCycle'],rosettes:['roseTravel','roseDrift','roseFlow','roseTurn','roseSwells','roseCycle'],opfold:['creaseFly','creaseMoves','creaseRun','creaseCycle']}[info.kind];
   if(counted)for(const n of [1,3,-1,-3])cases.push([info.looks[0].id,Object.fromEntries(counted.map(k=>[k,/Grows|Redraws|Spin|Drift|Swells|Moves/.test(k)?Math.abs(n):n]))]);
   if(info.kind==='rosettes')for(const roseView of [1,2,3])cases.push(['rose-field',{roseView,roseTravel:3,roseForm:roseView+2}],['rose-field',{roseView,roseTravel:-2,roseForm:roseView,roseFlow:5}]);
   if(info.kind==='opfold')for(const creaseFill of [9,10,11,12,13])cases.push(['crease-ink',{creaseFill,creaseRun:5,creaseDeal:3.5}]);
   if(info.kind==='arabesque')for(const laceGrid of [1,2,3,4,5])cases.push(['lace-jade',{laceGrid,laceTravel:3,laceTurn:1,laceGrows:3,laceWall:laceGrid-1,laceMade:laceGrid%5}]);
   if(info.kind==='blacklight')for(const doodleView of [1,2,3,4,5])for(const doodleTravel of [1,-3])cases.push(['doodle-tapestry',{doodleView,doodleTravel,doodlePattern:doodleTravel>0?10:11,doodleMirror:0,doodleVines:1}]);
   // Smooth, so that the seam is not hidden in a held drawing; 1, 2 and 8 bars have a beat or bar line at the places compared.
   const loops={masks:'face',clay:'clay',paperstage:'stage',brush:'stroke',dancers:'dance'}[info.kind];
   if(loops)for(const l of info.looks)for(const bars of [1,2,8])cases.push([l.id,{[loops+'Hold']:0,[loops+'Bars']:bars}]);
   if(info.kind==='graphic')for(const id of ['nested-tiles','circle-fans','poster-quarters','ribbon-weave','paper-scales','circuit-worms','paper-dahlia','lava-columns'])for(const patLayout of [1,2,3,4,5])cases.push([id,{patLayout,patFly:patLayout%2?3:-1,patOpen:patLayout-3,cycles:patLayout%3+1,patAround:patLayout+1}]);
   for(const [id,params] of cases){
    const p={...m.createProject(),layers:[m.applyPreset(m.createLayer(info.kind),id)]};Object.assign(p.layers[0].params,params);await r.prepare(p);
    const seam=await step(p,TAU-e,e);let inside=0;for(const t of [...(loops?Array.from({length:4*params[loops+'Bars']-1||0},(_,b)=>(b+1)*TAU/4/params[loops+'Bars']):[]),TAU/4,TAU/2,.4,1.1,1.9,2.7,3.5,4.3,5.1,5.9])inside=Math.max(inside,await step(p,t-e,t+e));
    rows.push({look:id,...params,seam:+seam.toFixed(1),inside:+inside.toFixed(1),closes:seam<=inside*1.5});
   }
  }
  r.dispose();return rows;
 },kinds);
 for(const r of rows)console.log(JSON.stringify(r));
 const bad=rows.filter(r=>!r.closes);if(bad.length)throw Error(bad.length+' of '+rows.length+' do not close');console.log('All '+rows.length+' close');
}finally{await app.close();}
