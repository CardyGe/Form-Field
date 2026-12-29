import {FINISH_KEYS} from '../src/core/finishing';
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, INSTRUMENT_KINDS, INSTRUMENT_UPGRADE_KEYS, idleControls, paletteIdle } from '../src/core/instruments';
import { createLayer, createProject, parameterDefinitions, PRESETS, applyPreset, snapParameter, validateProject, varyLayer, visibleParameterDefinitions, RETIRED_KINDS } from '../src/core/project';
import { evaluateLayer } from '../src/core/timeline';

const route={kind:'sine' as const,cycles:3,amount:.3,phase:.2,points:[]};
test('every instrument kind has complete original and motion-study looks and round-trip through the document schema',()=>{
 assert.equal(new Set(INSTRUMENT_KINDS).size,INSTRUMENT_KINDS.length);
 assert.deepEqual(INSTRUMENTS.map(i=>i.kind),[...INSTRUMENT_KINDS]);
 for(const info of INSTRUMENTS){
  const layer=createLayer(info.kind);assert.equal(layer.name,info.name);
  const looks=PRESETS.filter(p=>p.kind===info.kind);assert.equal(looks.length,info.looks.length);
  for(const p of looks){
   const saved={...createProject(),layers:[applyPreset(layer,p.id)]};
   assert.deepEqual(validateProject(JSON.parse(JSON.stringify(saved))),saved);
   assert.equal(Object.keys(p.params).length,parameterDefinitions(info.kind).length);
   assert.equal(p.palette.length,6);
  }
 }
});
test('preparation controls cannot be animated, while new continuous controls retain loop-safe routes',()=>{
 for(const kind of INSTRUMENT_KINDS){
  const layer=createLayer(kind),defs=parameterDefinitions(kind);
  for(const d of defs){
   layer.modulations={[d.key]:route};
   const p={...createProject(),layers:[layer]};
   if(d.preparation||d.step===1)assert.throws(()=>validateProject(p),/not supported/);
   else{
    validateProject(p);const a=evaluateLayer(layer,.7),b=evaluateLayer(layer,.7+2*Math.PI);
    assert.ok(Math.abs(a.params[d.key]-b.params[d.key])<1e-10);
    assert.ok(a.params[d.key]>=d.min&&a.params[d.key]<=d.max);
   }
  }
 }
});
test('new instruments reject malformed controls rather than silently changing the saved effect',()=>{
 for(const kind of INSTRUMENT_KINDS){
  const p={...createProject(),layers:[createLayer(kind)]};
  p.layers[0].params.unrecognised=1;assert.throws(()=>validateProject(p),/not supported/);
  delete p.layers[0].params.unrecognised;
  p.layers[0].params.scale=NaN;assert.throws(()=>validateProject(p),/finite number/);
  p.layers[0].params.scale=2;delete p.layers[0].params.motion;assert.throws(()=>validateProject(p),/finite number/);
 }
});
test('optical improvements migrate old projects with neutral defaults and preserve authored values',()=>{
 for(const kind of ['surface','oil'] as const){
  const p={...createProject(),layers:[createLayer(kind)]};
  const fields=kind==='oil'?['caustics','iridescence']:['iridescence'];
  for(const field of fields)delete p.layers[0].params[field];
  const migrated=validateProject(p);
  for(const field of fields){assert.equal(migrated.layers[0].params[field],0);migrated.layers[0].params[field]=.7;}
  assert.deepEqual(validateProject(migrated),migrated);
  assert.equal(Object.keys(p.layers[0].params).includes('iridescence'),false);
 }
});
test('new randomizers preserve growth family, hinge axis, coverage and authored routes under every lock combination',()=>{
 for(const kind of INSTRUMENT_KINDS)for(let flags=0;flags<16;flags++){
  const layer=createLayer(kind);layer.modulations.exposure=route;layer.transform={x:.2,y:-.3,scale:.25,rotation:.8};
  const locks={palette:!!(flags&1),structure:!!(flags&2),motion:!!(flags&4),material:!!(flags&8)};
  const varied=varyLayer(layer,1,locks,1729);
  assert.deepEqual(varyLayer(layer,1,locks,1729),varied);
  assert.deepEqual(varied.modulations,layer.modulations);assert.deepEqual(varied.transform,layer.transform);
  for(const key of ['pattern','axis','backgroundOpacity','cycles','quality','exposure'])assert.equal(varied.params[key],layer.params[key]);
  for(const d of parameterDefinitions(kind)){
   const held=d.section==='Motion'?locks.motion:d.section==='Material'?locks.material:locks.structure;
   if(held)assert.equal(varied.params[d.key],layer.params[d.key],`${kind} ${d.key}`);
  }
  if(locks.palette)assert.deepEqual(varied.palette,layer.palette);
  validateProject({...createProject(),layers:[varied]});
 }
});

test('0.9 instruments migrate only absent new controls and keep original required fields strict',()=>{
 for(const kind of INSTRUMENT_KINDS){
  const p={...createProject(),layers:[createLayer(kind)]},original=structuredClone(p);
  for(const key of INSTRUMENT_UPGRADE_KEYS[kind])delete p.layers[0].params[key];
  for(const key of FINISH_KEYS)delete p.layers[0].params[key];
  const migrated=validateProject(p);
  for(const key of [...INSTRUMENT_UPGRADE_KEYS[kind],...FINISH_KEYS])assert.equal(migrated.layers[0].params[key],key==='soundFocus'?0:parameterDefinitions(kind).find(d=>d.key===key)!.default); // no lens blur before it existed
  for(const key of Object.keys(p.layers[0].params))assert.equal(migrated.layers[0].params[key],original.layers[0].params[key]);
  delete p.layers[0].params.scale;assert.throws(()=>validateProject(p),/params.scale/);
 }
});
test('new finisher and advanced controls reject explicit corruption, without mutating saved state',()=>{
 for(const kind of ['surface','sculpture','fractal','oil','liquid','scope','super8','graphic','image','smokecloud','meridian',...INSTRUMENT_KINDS] as const){
  const p={...createProject(),layers:[createLayer(kind)]};
  for(const d of parameterDefinitions(kind).filter(d=>d.advanced||FINISH_KEYS.includes(d.key))){
   for(const value of [NaN,Infinity,d.min-1,d.max+1]){const q=structuredClone(p);q.layers[0].params[d.key]=value;assert.throws(()=>validateProject(q),new RegExp('params.'+d.key));}
  }
  assert.deepEqual(validateProject(p),p);
 }
});
test('smart variation holds loop phase and inactive support parameters but can vary productive chemical recipes',()=>{
 for(const kind of INSTRUMENT_KINDS){
  const layer=createLayer(kind);layer.params.phaseOffset=.37;
  const next=varyLayer(layer,1,{palette:false,structure:false,motion:false,material:false},1729);
  assert.equal(next.params.phaseOffset,.37);assert.equal(next.params.warpScale,layer.params.warpScale);
  if('sheenAngle' in layer.params&&!layer.params.anisotropy)assert.equal(next.params.sheenAngle,layer.params.sheenAngle);
  assert.equal(next.params.tonePivot,layer.params.tonePivot);
 }
 const ink=createLayer('livingink'),next=varyLayer(ink,1,{palette:true,structure:false,motion:true,material:true},42);
 assert.ok(next.params.branching!==ink.params.branching||next.params.development!==ink.params.development);
 assert.deepEqual(next.modulations,ink.modulations);
});

test('layers from retired effect families are dropped when an older project opens',()=>{
 const retired=(kind:string)=>({...createLayer('surface'),id:kind,kind});
 const mixed={...createProject(),layers:[createLayer('surface'),retired('prism'),retired('veils'),retired('currents')]};
 const opened=validateProject(JSON.parse(JSON.stringify(mixed)));
 assert.deepEqual(opened.layers.map(l=>l.kind),['surface']);
 assert.throws(()=>validateProject({...createProject(),layers:[retired('caustic')]}),/retired/);
 assert.deepEqual([...RETIRED_KINDS].sort(),['caustic','currents','loom','magnetic','prism','reef','veils']);
});
const without=(kind:Parameters<typeof createLayer>[0],keys:string[],params:Record<string,number>={})=>{
 const layer=createLayer(kind);Object.assign(layer.params,params);for(const key of keys)delete layer.params[key];
 return validateProject({...createProject(),layers:[layer]}).layers[0].params;
};
for(const [kind,old] of Object.entries<Record<string,number>>({
 louvre:{slatBow:0},strands:{strandShade:0,strandEdge:0},lantern:{lampStagger:0,rodBack:0},agate:{agateView:0,agatePetals:6,agateTravel:1},dotlattice:{dotGlow:0},
 soundtunnel:{soundJourney:0,soundFocus:0},moire:{moireSafety:2,moireCycle:1,moireEdge:0,moireShine:0,moireGhost:1},
 chromablocks:{barFloor:0,barFade:0,barStand:.4,barLoose:0,barOpen:1,barFlow:0,barTravel:0,barPulse:0,barHits:8,barSwell:0},
 arabesque:{laceTiles:0,laceOverlap:0,laceForm:1,laceVary:0,laceWall:0,laceUneven:0,laceTravel:0,laceMade:0},blacklight:{doodlePattern:0,doodleDeal:0,doodleRedraws:0,doodleFill:0,doodleEcho:0,doodleView:0,doodleTravel:0},rosettes:{roseForm:0,roseView:0,roseTravel:0,roseSizes:0,roseRelief:0},opfold:{creaseForm:0,creaseFill:0,creaseSides:3,creaseFly:0,creaseBulge:0,creaseDeal:0,creaseLift:0},
}))test(`a ${kind} file saved before its last controls opens with its old picture`,()=>{
 const params=without(kind as typeof INSTRUMENT_KINDS[number],Object.keys(old));for(const [key,value] of Object.entries(old))assert.equal(params[key],value,key);
});
test('settings that changed meaning on the branch are translated once',()=>{
 assert.equal(without('chromablocks',['barFloor','barTravel'],{barShape:4,barWidth:2.5}).barShape,5,'Morph, not the later Tunnel');
 assert.equal(without('chromablocks',['barFloor'],{barShape:4,barWidth:2.5}).barWidth,2.49,'a wide block, not a whole row');
 const now=without('chromablocks',[],{barShape:4,barWidth:2.5});assert.equal(now.barShape,4);assert.equal(now.barWidth,2.5);
 assert.equal(without('moire',['moireCycle'],{moireSlide:-4,moireBands:.5}).moireCycle,-2);
 assert.equal(without('moire',['moireCycle'],{moireSlide:0}).moireCycle,0);
});
test('controls that do nothing in a mode are hidden, and come back with it',()=>{
 const look=(id:string,params:Record<string,number>={})=>{const kind=PRESETS.find(p=>p.id===id)!.kind,layer=applyPreset(createLayer(kind),id);Object.assign(layer.params,params);return layer;};
 const shows=(layer:ReturnType<typeof createLayer>,key:string)=>visibleParameterDefinitions(layer).some(d=>d.key===key);
 const dead=['barUneven','barGlow','barStripe','barLine','barGap','barFine','barStand','barLoose','barFringe','barFlow','barSlide','barHits','barCycle'];
 for(const id of ['chroma-hall','chroma-ramp','chroma-room']){
  assert.deepEqual([...idleControls(look(id))].sort(),[...dead].sort(),id);
  for(const key of dead)assert.ok(!shows(look(id),key));
 }
 assert.ok(shows(look('chroma-hall',{barFade:0}),'barGlow'),'with Light off the next fill can be raised');
 assert.ok(shows(look('chroma-hall',{seed:4242}),'barGlow'),'another seed deals the block another fill');
 assert.ok(!shows(look('chroma-score'),'barSwell')&&shows(look('chroma-score',{barFade:.1}),'barSwell'));
 const pulsed=look('chroma-score');assert.ok(!shows(pulsed,'barHits'));pulsed.modulations.barPulse=route;assert.ok(shows(pulsed,'barHits'),'an animated Pulse counts as on');
 for(const [id,on,off,key] of [['moire-rings',{moireForm:0},{moireForm:2},'moireSwell'],['moire-rings',{moireForm:0},{moireForm:1},'moireAngle'],['agate-film',{},{agateStyle:2},'agateGrain'],['dot-blackbody',{},{dotRelief:1},'dotTurn'],['louvre-totem',{totemFigure:2},{totemFigure:3},'totemTurns'],['light-fan',{},{rayForm:2},'rayOpen'],['light-rig',{},{rayChase:0},'rayChases'],['nave-vesper',{},{naveFloor:0},'naveRipple'],['shard-strike',{},{shardFace:0},'shardShine'],['eye-amber',{},{eyeDive:1},'eyeLid'],['eye-amber',{},{eyeRows:2},'eyeDive'],['hole-pulse',{},{holePulse:0},'holePulses']] as [string,Record<string,number>,Record<string,number>,string][]){
  assert.ok(shows(look(id,on),key),key);assert.ok(!shows(look(id,off),key),key);
 }
 // A slider must never vanish under the hand that moves it.
 for(const p of PRESETS.filter(p=>['louvre','lantern','agate','dotlattice','moire','chromablocks','solidlight','cathedral','fracture','iris','eventhorizon','infinity','ferro','medusa','lightning','swarm','corridor','voxels','afterimage','arabesque','blacklight','rosettes','opfold','creature','masks','clay','paperstage','brush','dancers'].includes(p.kind))){const bare=look(p.id);for(const d of parameterDefinitions(p.kind)){
  const at=(value:number)=>idleControls({...bare,params:{...bare.params,[d.key]:value}}).has(d.key);assert.equal(at(d.min),at(d.max),`${p.id}.${d.key}`);assert.equal(at(d.min),at(d.default),`${p.id}.${d.key}`);
 }}
});
test('the palette hides only while all six swatches do nothing',()=>{
 const look=(id:string)=>applyPreset(createLayer(PRESETS.find(p=>p.id===id)!.kind),id);
 for(const id of ['prism-breath','static-fan','stone-cuts'])assert.ok(paletteIdle(look(id)),id);
 for(const id of ['pulse-rings','facet-halo','rapid-cuts','pixel-cuts','chroma-hall'])assert.ok(!paletteIdle(look(id)),id);
 const graded=look('prism-breath');graded.params.gradMix=.5;assert.ok(!paletteIdle(graded),'Gradient map paints with the layer palette');
});
test('angles come back to exactly 0',()=>{
 for(const key of ['rotation','hue'])for(const step of [.01,.001])assert.equal(snapParameter(parameterDefinitions('louvre').find(d=>d.key===key)!,-.0004,step),0,key);
});
