import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {_electron as electron} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),only=process.argv.find(a=>a.startsWith('--kinds='))?.slice(8).split(','),out=path.join(root,'work/instruments'+(only?'-'+only.join('-'):'')); // --kinds=a,b checks those alone, in its own folder, so runs can go side by side
await fs.mkdir(out,{recursive:true});await fs.mkdir(path.join(root,'src/ui/assets/instruments'),{recursive:true});
await build({stdin:{contents:`export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer,applyPreset,PRESETS,parameterDefinitions,visibleParameterDefinitions,varyLayer,validateProject} from './src/core/project';export {INSTRUMENTS,INSTRUMENT_KINDS} from './src/core/instruments';export {FINISH_EFFECTS} from './src/ui/finish-rack';export {EXRLoader} from 'three/addons/loaders/EXRLoader.js';export {FloatType} from 'three';`,resolveDir:root,loader:'ts'},bundle:true,format:'esm',platform:'browser',outfile:path.join(out,'renderer.js'),logLevel:'silent'});
await fs.writeFile(path.join(out,'index.html'),'<!doctype html><canvas width="480" height="270"></canvas>');
await fs.writeFile(path.join(out,'main.cjs'),`const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out,'gpu-profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadFile(${JSON.stringify(path.join(out,'index.html'))});});`);
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({args:[path.join(out,'main.cjs')],env}),page=await app.firstWindow(),errors=[];page.setDefaultTimeout(180000);
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const report={status:'running',captures:[],checks:[],errors};
try{
 await page.evaluate(async()=>{
  const m=await import('./renderer.js'),r=new m.StudioRenderer(document.querySelector('canvas')),loader=new m.EXRLoader().setDataType(m.FloatType);
  const project=id=>({...m.createProject(),transparent:true,layers:[m.applyPreset(m.createLayer(m.PRESETS.find(p=>p.id===id).kind),id)]});
  const exr=async(p,phase=.7,w=160,h=90)=>{const b=await r.exportEXR(p,phase,w,h);return loader.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)).data;};
  const check=(v,label)=>{if(!v)throw Error(label);};
  const delta=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;
  const stats=(a,label)=>{let energy=0,minAlpha=1,maxAlpha=0;for(let i=0;i<a.length;i+=4){check([a[i],a[i+1],a[i+2],a[i+3]].every(Number.isFinite),label+' nonfinite');const alpha=a[i+3];check(alpha>=0&&alpha<=1,label+' invalid alpha');if(alpha===0)check(a[i]+a[i+1]+a[i+2]===0,label+' RGB at alpha zero');energy+=a[i]+a[i+1]+a[i+2];minAlpha=Math.min(minAlpha,alpha);maxAlpha=Math.max(maxAlpha,alpha);}return {energy:energy/(a.length/4),minAlpha,maxAlpha};};
  window.qa={m,r,project,exr,check,delta,stats};
 });
 const instruments=(await page.evaluate(()=>window.qa.m.INSTRUMENTS)).filter(i=>!only||only.includes(i.kind));
 for(const info of instruments){
  for(const [index,look] of info.looks.entries()){
   // Lightning is caught as it strikes: between strikes its picture is nearly dark.
   const bytes=Buffer.from(await page.evaluate(async([id,at])=>Array.from(await window.qa.r.exportPNG(window.qa.project(id),at,480,270)),[look.id,info.kind==='lightning'?.1:.7]));
   await fs.writeFile(path.join(out,look.id+'.png'),bytes);report.captures.push(look.id+'.png');
   if(index===0)await fs.writeFile(path.join(root,'src/ui/assets/instruments',info.kind+'.png'),bytes);
   if(errors.length)throw Error(errors.join('\n'));
   const result=await page.evaluate(async id=>{
    const {m,r,project,exr,check,delta,stats}=window.qa,p=project(id),layer=p.layers[0],checks=[];
    const original=await exr(p),s=stats(original,id);check(s.energy>.0001,id+' empty');if(layer.params.backgroundOpacity===1&&layer.kind!=='glitchtunnel')check(s.minAlpha===1,id+' opaque field coverage');
    if(!(layer.kind==='livingink'&&layer.params.inkMode===2))check(delta(original,await exr(p,.7+Math.PI*2))<.00003,id+' loop');await exr(p,4.7);check(delta(original,await exr(p))===0,id+' seek');
    // Echo blocks and streaks glitch every frame by design, even over a still source.
    const still=structuredClone(p);still.layers[0].params.motion=0;if(layer.kind==='strata')still.layers[0].params.strataFlow=still.layers[0].params.strataColourFlow=0; // its lines flow on over a held form
    if(!(layer.kind==='glitchtunnel'||layer.params.echoBlock>0||layer.params.echoStreak>0))check(delta(await exr(still,.2),await exr(still,3.4))===0,id+' stopped motion');
    layer.params.backgroundOpacity=0;if(layer.kind==='strata')layer.params.strataGround=0;const cutout=stats(await exr(p),id+' overlay');if(layer.kind!=='glitchtunnel')check(cutout.minAlpha<1&&cutout.maxAlpha>0,id+' overlay alpha');checks.push({base:s,overlay:cutout});
    for(const strength of [.35,.65,1]){const q=structuredClone(p);q.layers[0]=m.varyLayer(layer,strength,{palette:false,structure:false,motion:false,material:false},strength*1e6);checks.push({variation:strength,...stats(await exr(q),id+' variation')});}
    for(const [w,h] of [[90,160],[120,120],[160,90]]){const q=structuredClone(p);q.layers[0].params.backgroundOpacity=1;if(layer.kind==='strata')q.layers[0].params.strataGround=1;q.layers[0].transform={x:.2,y:-.3,scale:.2,rotation:.8};q.layers[0].params.scale=8;const s=stats(await exr(q,.7,w,h),id+' scale');if(!(q.layers[0].kind==='glitchtunnel'||q.layers[0].params.echoWindow>0||q.layers[0].params.echoFrame>0))check(s.minAlpha===1,id+' transformed field boundary');checks.push({aspect:[w,h],...s});}
    return checks;
   },look.id);report.checks.push({look:look.id,checks:result});console.log('PASS '+look.id);
  }
  if(!process.argv.includes('--quick')){
   const result=await page.evaluate(async id=>{
    const {m,project,exr,check,delta,stats}=window.qa,p=project(id),results=[];
    // Later effects have their own checks (colour-time, warp, tiles, signal-path, sort, print, glow); Feedback, Flat colour, colour and tone are covered here.
    const elsewhere=m.FINISH_EFFECTS.filter(e=>!['colour','tone','feedback','flat'].includes(e.id)).flatMap(e=>e.keys);
    for(const d of m.visibleParameterDefinitions(p.layers[0]).filter(d=>!elsewhere.includes(d.key))){
     for(const edge of ['min','max']){const q=structuredClone(p);q.layers[0].params[d.key]=d[edge];results.push({key:d.key,edge,...stats(await exr(q,.7,96,54),id+' '+d.key+' '+edge)});}
     const a=structuredClone(p),b=structuredClone(p);
     for(const q of [a,b]){if(d.key==='warpScale')q.layers[0].params.warp=.65;if(d.key==='sheenAngle')q.layers[0].params.anisotropy=.8;if(d.key==='tonePivot')q.layers[0].params.toneContrast=1.5;if(['flowDirection','travel','eddyScale'].includes(d.key))q.layers[0].params.organic=.8;if(d.key==='surfaceHole'){q.layers[0].params.motion=1;q.layers[0].params.inkMode=2;}if(['simulationQuality','pigmentCarry','loopReturn','ageColour'].includes(d.key))q.layers[0].params.inkMode=2;
      // Controls that only act when their parent finish is on.
      if(d.key.startsWith('echo')&&d.key!=='echo')q.layers[0].params.echo=.8;
      // Its first look is pure black and white, which has no hue to turn.
      if(['echoHue','echoCrush','echoColourDrift'].includes(d.key)&&q.layers[0].kind==='opfold')q.layers[0].params.creaseTint=1;
      if(['echoRound','echoSquare','echoEdge'].includes(d.key))q.layers[0].params.echoWindow=.5;
      if(d.key==='echoStreakAxis')q.layers[0].params.echoStreak=.6;
      if(d.key==='streakAxis')q.layers[0].params.streaks=.6;
      // Black against the first swatch: the last swatch is the ground, which is black in many looks.
      if(d.key==='toonOutlineColor')q.layers[0].params.toonOutline=3;
      if(d.key.startsWith('toon')&&d.key!=='toonMix')q.layers[0].params.toonMix=1;
      if(d.key==='delayShape')q.layers[0].params.delaySpread=.6;
      // A fill's own controls only act while blocks use that fill.
      if(['barFine','barLoose','barStand'].includes(d.key))q.layers[0].params.barLine=1;
      if(d.key==='barFringe')q.layers[0].params.barGlow=1;
      if(d.key==='barCycle')q.layers[0].params.barSolid=1;
      // The first look is one full-width block, so controls that choose or move blocks are tried on a wall of several.
      if(['barUneven','barGlow','barStripe','barLine','barGap','barFine','barStand','barLoose','barFringe','barFlow','barSlide','barCycle'].includes(d.key))Object.assign(q.layers[0].params,{barShape:0,barWidth:.46,barRows:6});
      if(d.key==='barFlow')q.layers[0].params.barSlide=1;
      if(d.key==='barHits')q.layers[0].params.barPulse=.5;
      if(d.key==='snap')q.layers[0].params.sequence=2;
      if(['strataCentreX','strataCentreY'].includes(d.key))q.layers[0].params.strataShape=1;
      if(d.key==='strataSafety')q.layers[0].params.strataFlow=240;
      // At 96x54 Show's 3 px floor caps Dense below its minimum; Open's 2 px floor leaves 20 against 27, and a high Sparse reaches the ceiling early in the breath.
      if(d.key==='ringsHigh'){q.layers[0].params.ringSafety=2;q.layers[0].params.ringsLow=18;}
      if(d.key==='keyMix'&&q.layers[0].kind==='rings')q.layers[0].params.keyLow=.5;}
     a.layers[0].params[d.key]=d.min;b.layers[0].params[d.key]=['hue','rotation','lightAngle','flowDirection','prismAngle','strandWaveAngle','formLight','strataAngle'].includes(d.key)?0:d.key==='sheenAngle'?.7:d.key==='toonOutlineColor'?1:d.key==='facetTwist'?.31:['phaseOffset','toonOffset'].includes(d.key)?.37:d.key==='strataPush'?.5:d.max;
     // Evolving ink only reaches the central obstacle later in the clip.
     const at=d.key==='eyeBlinks'?.4555:d.key==='faceSing'?.35:d.key==='laceHollow'?1.5:['surfaceHole','ageColour'].includes(d.key)?5.5:['snap','barShape'].includes(d.key)?1.78:.7;const size=['fluted','dotlattice','chromablocks','moire','soundtunnel','solidlight','cathedral','fracture','iris','eventhorizon','infinity','ferro','medusa','lightning','swarm','corridor','voxels','afterimage','arabesque','blacklight','rosettes','opfold','creature','masks','clay','paperstage','brush','dancers'].includes(a.layers[0].kind)?[480,270]:[96,54];const difference=delta(await exr(a,at,...size),await exr(b,at,...size));
      // Rings Playback acts only on the live clock: an export has none and draws Endless as Loop, so here it is the same picture.
      // Sound response and Sound delay act only on live sound, which an export never has; Next and Changes on only while the picture plays.
      if(!(difference>.0000001||['ringPlayback','soundReact','soundDelay','critNext','critSwap'].includes(d.key)||/^(face|clay|stage|stroke|dance)(Next|Swap)$/.test(d.key)))results.push({inactive:d.key});results.push({control:d.key,difference});
    }return results;
   },info.looks[0].id);report.checks.push({controls:info.kind,checks:result});const inactive=result.flatMap(r=>r.inactive??[]);if(inactive.length)throw Error(info.kind+' inactive controls: '+inactive.join(', '));console.log('Controls '+info.kind);
  }
 }
 // Reused optical controls must be active, loop-safe, alpha-safe and reversible.
 const optics=await page.evaluate(async()=>{
  const {m,exr,check,delta,stats}=window.qa,results=[];
  for(const kind of ['surface','oil'])for(const preset of m.PRESETS.filter(p=>p.kind===kind)){
   const p={...m.createProject(),transparent:true,layers:[m.applyPreset(m.createLayer(kind),preset.id)]};
   const baseline=await exr(p);
   const shown=m.visibleParameterDefinitions(p.layers[0]).map(d=>d.key);
   for(const key of (kind==='oil'?['caustics','iridescence']:['iridescence']).filter(key=>shown.includes(key))){
    p.layers[0].params[key]=.8;const a=await exr(p),difference=delta(baseline,a);
    check(difference>.0000001,preset.id+' inactive '+key);stats(a,preset.id+' '+key);
    check(delta(a,await exr(p,.7+Math.PI*2))<.00003,preset.id+' optical loop');
    p.layers[0].params[key]=0;check(delta(baseline,await exr(p))===0,preset.id+' optical reset');
    results.push({preset:preset.id,control:key,difference});
   }
  }
  return results;
 });report.checks.push({opticalReuse:optics});console.log('Existing Surface and Oil optical controls passed');
 // Sound Tunnel takes mixed grey out of its light. A soft colour somebody picks must still come out as that colour.
 const soft=await page.evaluate(async()=>{
  const {m,exr,check}=window.qa,p={...m.createProject(),transparent:true,layers:[m.applyPreset(m.createLayer('soundtunnel'),'tunnel-afterglow')]};
  p.layers[0].palette=['#ffd6c9','#ffd6c9','#ffd6c9','#ffd6c9','#ffd6c9','#000000'];
  const pixels=await exr(p,.7,480,270),sum=[0,0,0];for(let i=0;i<pixels.length;i++)if(i%4<3)sum[i%4]+=pixels[i];
  const green=sum[1]/sum[0],blue=sum[2]/sum[0];
  check(Math.abs(green-.672)<.08&&Math.abs(blue-.584)<.08,`Sound Tunnel shifts a soft palette: ${green}, ${blue}`);return {green,blue};
 });report.checks.push({softPalette:soft});console.log('Sound Tunnel keeps a soft palette',JSON.stringify(soft));
 const resources=await page.evaluate(async()=>{
  const {m,r,project,exr,check,delta}=window.qa,p=project('ivory-coral');
  const a=await exr(p);const counts=[];
  for(let i=0;i<9;i++){const q=structuredClone(p);q.layers[0].params.seed+=i+1;await exr(q);counts.push(r.getStats().textures);}
  // Falling is fine: textures of earlier, unused looks are released while this runs.
  check(Math.max(...counts.slice(4))<=counts[4],'Chemical texture cache grows after its four-entry limit');
  check(delta(a,await exr(p))===0,'Evicted chemical pattern does not reproduce');
  await exr(project('salt-mandala'));const released=r.getStats().textures;
  check(released<counts.at(-1),'Unused chemical textures were not released');
  // Equal mode choices must remain a usable figure, even with zero modal blend.
  for(const [modeA,modeB,blend] of [[5,5,0],[6,5,1]]){
   const sand=project('salt-mandala');Object.assign(sand.layers[0].params,{modeA,modeB,modalBlend:blend,motion:0});
   const pixels=await exr(sand);let lo=Infinity,hi=-Infinity;for(let i=0;i<pixels.length;i+=4){lo=Math.min(lo,pixels[i]);hi=Math.max(hi,pixels[i]);}check(hi-lo>.01,'Coincident sand modes collapse to a uniform field');
  }
  return {textures:counts,afterRelease:released,evictionReproducible:true,equalModesVisible:true};
 });report.checks.push({resources});console.log('Preparation cache and coincident modal choices passed');
 if(process.argv.includes('--production'))for(const info of instruments){
  const result=await page.evaluate(async({id,extended})=>{
   const {r,project}=window.qa,p=project(id);if(extended)Object.assign(p.layers[0].params,{backgroundOpacity:0,toneContrast:1.15,toneGamma:1.08,vibrance:.18});
   const measure=async(w,h)=>{
    await r.prepare(p);const fence=()=>r.renderer.readRenderTargetPixelsAsync(r.linearOutput,0,0,1,1,new Uint16Array(4));
    r.render(p,.7,w,h);await fence();const samples=[];
    for(let i=0;i<5;i++){const t=performance.now();r.render(p,.7+i*.07,w,h);await fence();samples.push(performance.now()-t);}
    samples.sort((a,b)=>a-b);return {width:w,height:h,medianMilliseconds:samples[2],samples,includes:"CPU submission, completed GPU work and one-pixel async readback"};
   };
   const hd=await measure(1920,1080),uhd=await measure(3840,2160),bytes=await r.exportPNG(p,.7,3840,2160);
   const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'})),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
   const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let minAlpha=255,maxAlpha=0,low=255,high=0;for(let i=0;i<rgba.length;i+=4){minAlpha=Math.min(minAlpha,rgba[i+3]);maxAlpha=Math.max(maxAlpha,rgba[i+3]);low=Math.min(low,rgba[i]);high=Math.max(high,rgba[i]);}
   const coverage={width:canvas.width,height:canvas.height,minAlpha,maxAlpha,redRange:high-low};canvas.width=1;canvas.height=1;
   if(coverage.width!==3840||coverage.height!==2160||coverage.redRange===0||extended&&minAlpha>=maxAlpha)throw Error(id+' invalid 4K output '+JSON.stringify(coverage));
   let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
   return {look:id,hd,uhd,coverage,png:btoa(binary)};
  },{id:process.argv.includes('--explorations')?info.looks.at(-1).id:info.looks[0].id,extended:process.argv.includes('--explorations')});
  await fs.writeFile(path.join(out,info.kind+(process.argv.includes('--explorations')?'-exploration':'')+'-4k.png'),Buffer.from(result.png,'base64'));delete result.png;report.checks.push({production:info.kind,...result});console.log('Production '+info.kind+' '+JSON.stringify(result));
 }
 const mixes=await page.evaluate(async()=>{
  const {m,exr,check,delta,stats}=window.qa,results=[];
  for(const kinds of [['livingink','relief','resonance'],['oil','surface','sculpture','fractal']]){
   const p={...m.createProject(),transparent:true,layers:kinds.map((kind,i)=>{
    const l=m.createLayer(kind);if('backgroundOpacity' in l.params)l.params.backgroundOpacity=0;
    l.opacity=.65;l.blend=['normal','screen','add','normal'][i];
    if(i===3)l.mask={kind:'circle',softness:.12,invert:false,size:.7};
    l.modulations.exposure={kind:'sine',cycles:3,amount:.12,phase:.3,points:[]};return l;
   })};
   const a=await exr(p),s=stats(a,kinds.join('+'));
   check(delta(a,await exr(p,.7+Math.PI*2))<.00003,'Mixed routed loop');
   for(let i=0;i<kinds.length;i++){const q=structuredClone(p);q.layers[i].visible=false;check(delta(a,await exr(q))>.000001,'Mixed layer disappeared: '+kinds[i]);}
   results.push({kinds,...s});
  }return results;
 });report.checks.push({mixedLayers:mixes});console.log('Mixed instruments, masks, blending and animated routes passed');
 const contact=await page.evaluate(async infos=>{const c=document.createElement('canvas');c.width=Math.max(...infos.map(info=>info.looks.length))*400;c.height=infos.length*248;const ctx=c.getContext('2d');ctx.fillStyle='#131318';ctx.fillRect(0,0,c.width,c.height);for(let row=0;row<infos.length;row++)for(let j=0;j<infos[row].looks.length;j++){const look=infos[row].looks[j],im=new Image();im.src=look.id+'.png';await im.decode();ctx.drawImage(im,j*400,row*248,400,225);ctx.fillStyle='#e5e5e5';ctx.font='14px sans-serif';ctx.fillText(look.name,j*400+8,row*248+242);}return c.toDataURL().split(',')[1];},instruments);
 await fs.writeFile(path.join(out,'contact.png'),Buffer.from(contact,'base64'));
 assert.deepEqual(errors,[]);report.status='passed';await fs.writeFile(path.join(out,'gpu-report.json'),JSON.stringify(report,null,2));console.log('All projection instruments passed');
}finally{await page.evaluate(()=>window.qa?.r.dispose()).catch(()=>{});await app.close();}
