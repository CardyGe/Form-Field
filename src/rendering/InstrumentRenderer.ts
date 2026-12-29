import * as THREE from 'three';
import type { Layer, Project } from '../shared/types';
import { INSTRUMENT_PARAMETERS, isInstrument, type InstrumentKind } from '../core/instruments';
import { sourceViewMatrix } from './source-view';
import { instrumentFragment } from './instrument-shaders';
import { fullscreenVertex } from './shaders';
import { phraseTime } from './flow-field';
import { InkSimulation } from './InkSimulation';
import { ReliefRenderer } from './ReliefRenderer';
import { FractureRenderer } from './FractureRenderer';
import { FerroRenderer } from './FerroRenderer';
import { MedusaRenderer } from './MedusaRenderer';
import { LightningRenderer } from './LightningRenderer';
import { SwarmRenderer } from './SwarmRenderer';
import { CorridorRenderer } from './CorridorRenderer';
import { VoxelsRenderer } from './VoxelsRenderer';
import { AfterimageRenderer } from './AfterimageRenderer';
import { CreatureRenderer } from './CreatureRenderer';
import { LoopLookRenderer } from './LoopLookRenderer';
import { isLoopKind } from '../core/loop-looks';
import { SoundTunnelRenderer, type TunnelSound } from './SoundTunnelRenderer';
import { prepareSurface, surfaceKey, type PreparedSurface } from './surface-fields';
import { ringFrame, ringSlew } from '../core/rings';
import { fluteFrame } from '../core/flutes';
import { INFINITY_AXES, infinitySolid } from '../core/infinity';
import { MoireHold, moireFrame } from '../core/moire';
import type { OrbitalClock } from '../core/orbital';

type Draw=(material:THREE.ShaderMaterial,target:THREE.WebGLRenderTarget)=>void;
const SIZE=384,ITERATIONS=1100,TAU=Math.PI*2,fract=(v:number)=>v-Math.floor(v);
/** Per-kind values computed on the CPU each frame (in doubles), set after the parameter uniforms. A 2-number array becomes a vec2. */
/** clock: the live non-looping clock (none in export); live: the picture is playing; plain: drawn at many phases a frame (feedback, slit) with the clock's real loop; state: the live limiter's last count, flow phase and spin per layer; loop: the loop's real length in Map and Perform, none in Create and export; holds: Moiré's live hold per layer. */
export type CpuContext={clock?:OrbitalClock;live?:boolean;plain?:{loop?:number};state:Map<string,{n:number;t:number;m?:number;flow?:number;spin?:number}>;loop?:number;holds?:Map<string,MoireHold>};
export const CPU_UNIFORMS:Partial<Record<InstrumentKind,(layer:Layer,phase:number,width:number,height:number,clip:number,ctx:CpuContext)=>Record<string,number|number[]>>>={
 rings:(layer,phase,width,height,clip,{clock,live,plain,state})=>{
  // The clock's real loop feeds the cap; Endless runs unwrapped on the clock's motion. Export (no clock), feedback and slit (plain)
  // draw Endless as its Loop twin: an export closes, and the wrapped slice phases never jump.
  const endless=layer.params.ringPlayback===1&&!plain&&!!clock;
  // Live only: a link cannot move the count faster than the frame's slope. The same instant drawn again holds; anything broken resets.
  const prev=state.get(layer.id),t=clock?.transition??NaN,dt=prev?t-prev.t:NaN,keep=!!clock&&!!live&&Number.isFinite(t);
  // The other motions are sized for a count that slews at the same slope as the shown count, never below it, so a fall stays under the cap and a jump in Dense does not step them.
  const held=keep&&!!prev&&Number.isFinite(prev.n)&&Number.isFinite(prev.m)&&dt>=0&&dt<=.25;
  const f=ringFrame(layer.params,endless?TAU*clock!.motion/clip:phase,clock?.loop??plain?.loop??clip,width/height,height,1/layer.transform.scale,endless,held?prev!.m:undefined);
  let {count,flowPhase,spin}=f;
  if(!keep||!Number.isFinite(f.count))state.delete(layer.id);
  else{
   count=dt===0?prev!.n:ringSlew(prev?.n,f.count,dt,f);
   // Flow and spin run on their rates, so a new whole number of turns (a new loop length, a link) changes the speed, never the position. Motion 0 holds the export picture.
   if(held&&f.motion>0&&Number.isFinite(prev!.flow)&&Number.isFinite(prev!.spin)){flowPhase=fract(prev!.flow!+f.flowRate*dt);spin=TAU*fract((prev!.spin!+f.spinRate*dt)/TAU);}
   state.set(layer.id,{n:count,t,m:held?(dt===0?prev!.m!:Math.max(count,ringSlew(prev!.m,f.size,dt,f))):f.size,flow:flowPhase,spin});
  }
  return {uRingCount:count,uRingFlowPhase:flowPhase,uRingDrift:f.drift,uRingSpin:spin,uRingLo:f.lo,uRingCentre:f.centre,uRingWeight:f.weight,uRingContrast:f.contrast,uRingTunnel:f.tunnel,uRingFloor:f.floor,uRingTearSteps:f.tearSteps,
   // domain()'s warp orbit is the only other uPhase/uMotion reader: give it the governed phase and amount, and no Organic or Phrase (hidden here, but a saved file can carry them).
   uPhase:f.drift,uMotion:f.motion,uOrganic:0};
 },
 // These draw their own motion, so the shared Organic drift (hidden there, but a saved file can carry it) stays out.
 louvre:()=>({uOrganic:0}),
 strands:()=>({uOrganic:0}),
 lantern:()=>({uOrganic:0}),
 agate:()=>({uOrganic:0}),
 dotlattice:()=>({uOrganic:0}),
 chromablocks:()=>({uOrganic:0}),
 solidlight:()=>({uOrganic:0}),
 cathedral:()=>({uOrganic:0}),
 fracture:()=>({uOrganic:0}),
 iris:()=>({uOrganic:0}),
 eventhorizon:()=>({uOrganic:0}),
 infinity:()=>({uOrganic:0}),
 ferro:()=>({uOrganic:0}),
 medusa:()=>({uOrganic:0}),
 lightning:()=>({uOrganic:0}),
 swarm:()=>({uOrganic:0}),
 corridor:()=>({uOrganic:0}),
 voxels:()=>({uOrganic:0}),
 afterimage:()=>({uOrganic:0}),
 arabesque:()=>({uOrganic:0}),
 blacklight:()=>({uOrganic:0}),
 rosettes:()=>({uOrganic:0}),
 opfold:()=>({uOrganic:0}),
 creature:()=>({uOrganic:0}),masks:()=>({uOrganic:0}),clay:()=>({uOrganic:0}),paperstage:()=>({uOrganic:0}),brush:()=>({uOrganic:0}),dancers:()=>({uOrganic:0}),
 moire:(layer,phase,width,height,clip,{loop,holds,plain})=>{
  let hold=loop===undefined?undefined:holds?.get(layer.id);if(!hold&&loop!==undefined)holds?.set(layer.id,hold=new MoireHold());
  const aspect=width/height,view=1/layer.transform.scale,f=hold?hold.frame(layer.params,phase,loop!,aspect,view,!!plain):moireFrame(layer.params,phase,loop??clip,aspect,view);
  return {uMoireTurn:f.angle,uMoireShift:f.shift,uMoireRun:f.slide,uMoireColour:f.colour,uMoireRuns:f.bands,uMoireSpokes:f.spokes,uMoireSpokesB:f.spokesB,
   // Nothing else may move the rulings past the governor: the shared Domain warp holds still, and no Organic (hidden here, but a saved file can carry it).
   uMotion:0,uOrganic:0};
 },
 fluted:(layer,phase,width,height,clip,{loop})=>{
  const f=fluteFrame(layer.params,phase,loop??clip,width/height,height,1/layer.transform.scale);
  return {uGlassWindow:f.window,uGlassPitch:f.pitch,uGlassSeam:[f.seamA,f.seamB],uGlassFlowA:f.flowA,uGlassFlowB:f.flowB,uGlassFlowMix:f.flowMix,uGlassFlowDist:f.flowDist,uGlassOrbit:f.orbit,uGlassSwayAmp:f.swayAmp,uGlassAngle:f.angle,uGlassDrift:f.drift,uGlassContrast:f.contrast,uGlassSoft:f.soft,uGlassFloor:f.floorPx,
   // Overrides the parameter uniforms: the governed warp, and no Organic (hidden here; the kind's own flow replaces it).
   uWarp:f.warp,uOrganic:0};
 },
 strata:()=>({uOrganic:0}),
};
const rdCommon=/* glsl */`
precision highp float;varying vec2 vUv;
uniform sampler2D uState;uniform float uSeed,uFeed,uKill,uSeedCoverage;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+uSeed*.000013);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
`;
const initFragment=rdCommon+/* glsl */`
void main(){vec2 p=vUv*18.,i=floor(p),f=fract(p);vec2 center=.25+.5*vec2(hash(i),hash(i+31.));
 float seed=(1.-smoothstep(.21,.25,length(f-center)))*step(1.-uSeedCoverage,hash(i+9.));
 gl_FragColor=vec4(1.-seed*.75,seed,0.,1.);}`;
const stepFragment=rdCommon+/* glsl */`
void main(){vec2 d=vec2(1./384.,0.);vec2 c=texture2D(uState,vUv).rg;
 vec2 lap=-c;
 lap+=(texture2D(uState,vUv+d).rg+texture2D(uState,vUv-d).rg+texture2D(uState,vUv+d.yx).rg+texture2D(uState,vUv-d.yx).rg)*.2;
 lap+=(texture2D(uState,vUv+d+d.yx).rg+texture2D(uState,vUv+d-d.yx).rg+texture2D(uState,vUv-d+d.yx).rg+texture2D(uState,vUv-d-d.yx).rg)*.05;
 float reaction=c.r*c.g*c.g;
 vec2 next=c+vec2(lap.r-reaction+uFeed*(1.-c.r),lap.g*.5+reaction-(uFeed+uKill)*c.g);
 gl_FragColor=vec4(clamp(next,0.,1.),0.,1.);}`;
function shader(fragment:string,uniforms:Record<string,THREE.IUniform>):THREE.ShaderMaterial{
 return new THREE.ShaderMaterial({vertexShader:fullscreenVertex,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false,blending:THREE.NoBlending,toneMapped:false});
}
function fieldTarget():THREE.WebGLRenderTarget{
 const t=new THREE.WebGLRenderTarget(SIZE,SIZE,{type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
 t.texture.wrapS=t.texture.wrapT=THREE.RepeatWrapping;t.texture.colorSpace=THREE.NoColorSpace;return t;
}
/** Source passes only. StudioRenderer owns the renderer, clock, composition and export. */
export class InstrumentRenderer {
 private relief:ReliefRenderer|null=null;
 private tunnel:SoundTunnelRenderer|null=null;
 private fracture:FractureRenderer|null=null;
 private ferro:FerroRenderer|null=null;
 private medusa:MedusaRenderer|null=null;
 private lightning:LightningRenderer|null=null;
 private swarm:SwarmRenderer|null=null;
 private corridor:CorridorRenderer|null=null;
 private voxels:VoxelsRenderer|null=null;
 private afterimage:AfterimageRenderer|null=null;
 private creature:CreatureRenderer|null=null;
 private loops:LoopLookRenderer|null=null;
 /** Live sound for Sound Tunnel, set for each preview frame; exports have none. */
 tunnelSound:TunnelSound|undefined;
 private readonly simulations=new Map<string,InkSimulation>();
 private readonly surfaces=new Map<string,PreparedSurface>();
 private readonly materials=new Map<InstrumentKind,THREE.ShaderMaterial>();
 private readonly patterns=new Map<string,THREE.WebGLRenderTarget>();
 private readonly ringState:CpuContext['state']=new Map();
 private readonly moireHolds=new Map<string,MoireHold>();
 private readonly init=shader(initFragment,{uSeed:{value:0},uSeedCoverage:{value:.62}});
 private readonly step=shader(stepFragment,{uSeed:{value:0},uState:{value:null},uFeed:{value:.055},uKill:{value:.062}});
 private readonly fallback=new THREE.DataTexture(new Uint8Array([255,0,0,255]),1,1);
 constructor(){this.fallback.needsUpdate=true;}
 private pattern(layer:Layer,draw:Draw):THREE.Texture{
  const {seed,pattern,branching,seedCoverage,development}=layer.params,key=`rd2:${seed}:${pattern}:${branching}:${seedCoverage}:${development}`;
  const found=this.patterns.get(key);if(found){this.patterns.delete(key);this.patterns.set(key,found);return found.texture;}
  let a=fieldTarget(),b=fieldTarget();
  try{
   this.init.uniforms.uSeed.value=seed%1_000_003;this.init.uniforms.uSeedCoverage.value=seedCoverage;draw(this.init,a);
   const pairs=[[.055,.062],[.037,.06],[.03,.057],[.022,.051]];
   const pair=pairs[Math.round(pattern)]??pairs[0];
   this.step.uniforms.uFeed.value=pair[0]+(branching-.5)*.004;
   this.step.uniforms.uKill.value=pair[1]+(branching-.5)*.0015;
   for(let i=0;i<Math.round(ITERATIONS*development);i++){this.step.uniforms.uState.value=a.texture;draw(this.step,b);[a,b]=[b,a];}
   // The final write generates a mip chain for all minification levels.
   this.step.uniforms.uState.value=a.texture;
   b.texture.minFilter=THREE.LinearMipmapLinearFilter;b.texture.magFilter=THREE.LinearFilter;b.texture.generateMipmaps=true;
   draw(this.step,b);[a,b]=[b,a];
   this.patterns.set(key,a);
   while(this.patterns.size>4){const first=this.patterns.keys().next().value!;this.patterns.get(first)!.dispose();this.patterns.delete(first);}
   return a.texture;
  }catch(error){a.dispose();throw error;}finally{b.dispose();this.step.uniforms.uState.value=null;}
 }
 prepare(project:Project,draw:Draw,maskImage?:(layer:Layer)=>CanvasImageSource|undefined):void{
  for(const kept of [this.ringState,this.moireHolds])for(const id of kept.keys())if(!project.layers.some(l=>l.id===id))kept.delete(id);
  this.fracture?.keep(new Set(project.layers.map(l=>l.id)));
  const active=new Set(project.layers.filter(l=>l.visible&&l.surface).map(l=>l.id));
  for(const [id,s] of this.surfaces)if(!active.has(id)){s.texture.dispose();this.surfaces.delete(id);}
  for(const layer of project.layers)if(layer.visible&&layer.surface){const old=this.surfaces.get(layer.id);if(old?.key===surfaceKey(layer))continue;const next=prepareSurface(layer,maskImage?.(layer));old?.texture.dispose();this.surfaces.delete(layer.id);if(next)this.surfaces.set(layer.id,next);}
  for(const layer of project.layers)if(layer.visible&&layer.kind==='livingink'&&layer.params.inkMode!==2)this.pattern(layer,draw);
  if(!project.layers.some(l=>l.visible&&l.kind==='livingink'&&l.params.inkMode!==2)){for(const t of this.patterns.values())t.dispose();this.patterns.clear();}
  const ids=new Set(project.layers.filter(l=>l.visible&&l.kind==='livingink'&&l.params.inkMode===2).map(l=>l.id));
  for(const [id,sim] of this.simulations)if(!ids.has(id.split('#')[0])){sim.dispose();this.simulations.delete(id);}
 }
 draw(layer:Layer,phase:number,width:number,height:number,target:THREE.WebGLRenderTarget,draw:Draw,renderer:THREE.WebGLRenderer,seconds=0,clip=0,clock?:OrbitalClock,live=false,plain?:CpuContext['plain'],loop?:number):void{
  if(!isInstrument(layer.kind))throw new Error('Unsupported projection instrument');
  let m=this.materials.get(layer.kind);
  if(!m){
   const uniforms:Record<string,THREE.IUniform>={uView:{value:new THREE.Matrix3()},uViewInverse:{value:new THREE.Matrix3()},uViewScale:{value:1},uPalette:{value:layer.palette.map(c=>new THREE.Color(c))},uAspect:{value:1},uPhase:{value:0},uSeed:{value:0},uResolution:{value:new THREE.Vector2()},uPatternTexture:{value:this.fallback},uSurface:{value:this.fallback},uSurfaceRole:{value:0},uSurfaceInfluence:{value:0},uSurfaceEmission:{value:0}};
   for(const d of INSTRUMENT_PARAMETERS[layer.kind])uniforms['u'+d.key[0].toUpperCase()+d.key.slice(1)]={value:d.default};
   m=shader(instrumentFragment(layer.kind),uniforms);this.materials.set(layer.kind,m);
  }
  const u=m.uniforms;
  const surface=this.surfaces.get(layer.id);u.uSurface.value=surface?.texture??this.fallback;u.uSurfaceRole.value=surface?.role??0;u.uSurfaceInfluence.value=surface?.influence??0;
  u.uSurfaceEmission.value=Number(surface?.role===2&&layer.kind==='livingink'&&layer.params.inkMode===2);
  (u.uView.value as THREE.Matrix3).copy(sourceViewMatrix(layer.transform,width/height));
  (u.uViewInverse.value as THREE.Matrix3).copy(u.uView.value).invert();u.uViewScale.value=1/layer.transform.scale;
  const local=phase*Math.round(layer.params.cycles)+layer.params.phaseOffset*Math.PI*2;
  u.uAspect.value=width/height;u.uPhase.value=layer.params.phrase?phraseTime(local/(Math.PI*2),layer.params.motion,layer.params.phrase)*Math.PI*2:local;u.uSeed.value=layer.params.seed%1_000_003;
  (u.uResolution.value as THREE.Vector2).set(width,height);
  for(const d of INSTRUMENT_PARAMETERS[layer.kind])u['u'+d.key[0].toUpperCase()+d.key.slice(1)].value=layer.params[d.key];
  (u.uPalette.value as THREE.Color[]).forEach((c,i)=>c.set(layer.palette[i]));
  for(const [k,v] of Object.entries(CPU_UNIFORMS[layer.kind]?.(layer,phase,width,height,clip,{clock,live,plain,state:this.ringState,loop,holds:this.moireHolds})??{})){
   if(Array.isArray(v))((u[k]??={value:new THREE.Vector2()}).value as THREE.Vector2).set(v[0],v[1]);else (u[k]??={value:0}).value=v;
  }
  if(layer.kind==='livingink'&&layer.params.inkMode===2){
   const simulation=(id:string)=>{let sim=this.simulations.get(id);const size=InkSimulation.resolution(layer);if(sim&&sim.size!==size){sim.dispose();this.simulations.delete(id);sim=undefined;}if(!sim){sim=new InkSimulation(size);this.simulations.set(id,sim);}return sim;};
   const sim=simulation(layer.id),time=seconds*layer.params.motion,length=clip*layer.params.motion,ret=layer.params.loopReturn??0;
   if(ret>0&&length>0&&time<ret*length){
    // Loop return: the growth runs on past the end of the loop in a second
    // simulation and its chemical state morphs back into the opening state.
    // At the loop point both sides show the state at the clip length, so the
    // last frame flows into the first; the patterns are cut from a blended
    // concentration, so ink recedes rather than cross-dissolving.
    const tail=simulation(layer.id+'#return');
    const t=time/(ret*length),weight=t*t*(3-2*t);
    const grown=tail.sample(layer,length+time,draw,surface,width/height);
    const early=sim.sample(layer,time,draw,surface,width/height);
    u.uPatternTexture.value=sim.blend(grown,early,weight,draw);
   }else u.uPatternTexture.value=sim.sample(layer,time,draw,surface,width/height);
  }else u.uPatternTexture.value=layer.kind==='livingink'?this.pattern(layer,draw):layer.kind==='soundtunnel'?(this.tunnel??=new SoundTunnelRenderer()).draw(renderer,layer,local,width,height,plain?undefined:this.tunnelSound):layer.kind==='fracture'?(this.fracture??=new FractureRenderer()).draw(renderer,layer,local,width,height):
   layer.kind==='ferro'?(this.ferro??=new FerroRenderer()).draw(renderer,layer,local,width,height):layer.kind==='medusa'?(this.medusa??=new MedusaRenderer()).draw(renderer,layer,local,width,height):
   layer.kind==='lightning'?(this.lightning??=new LightningRenderer()).draw(renderer,layer,local,width,height,draw):layer.kind==='swarm'?(this.swarm??=new SwarmRenderer()).draw(renderer,layer,local,width,height):
   layer.kind==='creature'?(this.creature??=new CreatureRenderer()).draw(renderer,layer,local,width,height,(loop??clip)/Math.max(1,Math.round(layer.params.cycles)),live,!!plain):
   isLoopKind(layer.kind)?(this.loops??=new LoopLookRenderer()).draw(renderer,layer,layer.kind,local,width,height,(loop??clip)/Math.max(1,Math.round(layer.params.cycles)),live,!!plain):
   layer.kind==='afterimage'?(this.afterimage??=new AfterimageRenderer()).draw(renderer,layer,local,width,height):layer.kind==='corridor'?(this.corridor??=new CorridorRenderer()).draw(renderer,layer,local):layer.kind==='voxels'?(this.voxels??=new VoxelsRenderer()).draw(renderer,layer,local,width,height):this.fallback;
  if(layer.kind==='infinity'){const planes=infinitySolid(layer.params.infForm,layer.params.infCut),held=(u.uInfPlanes??={value:Array.from({length:INFINITY_AXES},()=>new THREE.Vector4())}).value as THREE.Vector4[];planes.forEach((p,i)=>held[i].fromArray(p));(u.uInfAxes??={value:0}).value=planes.length;}
  if(layer.kind==='lightning'){(u.uBoltWideA??={value:null}).value=this.lightning!.wide[2];(u.uBoltWideB??={value:null}).value=this.lightning!.wide[4];(u.uBoltCloudy??={value:null}).value=this.lightning!.cloud;((u.uBoltTexel??={value:new THREE.Vector2()}).value as THREE.Vector2).copy(this.lightning!.texel);}
  draw(m,target);
  if(layer.kind==='relief'&&layer.params.reliefMode>=1){this.relief??=new ReliefRenderer();this.relief.draw(renderer,layer,phase,width,height,target,surface);}
 }
 getStats(){return {materials:this.materials.size,patterns:this.patterns.size};}
 /** After a lost GPU context: grown patterns and simulation state are gone and must be made again. */
 resetGpuHistory(){this.afterimage?.resetGpuHistory();this.creature?.resetGpuHistory();this.loops?.resetGpuHistory();this.ringState.clear();this.moireHolds.clear();for(const sim of this.simulations.values())sim.dispose();this.simulations.clear();for(const t of this.patterns.values())t.dispose();this.patterns.clear();}
 dispose(){this.relief?.dispose();this.tunnel?.dispose();this.fracture?.dispose();this.ferro?.dispose();this.medusa?.dispose();this.lightning?.dispose();this.swarm?.dispose();this.corridor?.dispose();this.voxels?.dispose();this.afterimage?.dispose();this.creature?.dispose();this.loops?.dispose();for(const s of this.surfaces.values())s.texture.dispose();this.surfaces.clear();for(const sim of this.simulations.values())sim.dispose();this.simulations.clear();for(const m of this.materials.values())m.dispose();for(const t of this.patterns.values())t.dispose();this.materials.clear();this.patterns.clear();this.init.dispose();this.step.dispose();this.fallback.dispose();}
}
