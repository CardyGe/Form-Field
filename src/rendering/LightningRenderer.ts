import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { BOLT_STRIDE, PICKS, cloudLamp, growBolt, growTree, strikeLight, strikesOf, type BoltTree } from '../core/lightning';
import { createRandom } from '../meridian/random';
import { BloomPyramid, lightTarget } from './bloom';
import { fullscreenVertex } from './shaders';
import { lightOutGLSL } from './light-out';
import { ADD_LIGHT, LightStage } from './light-stage';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
/** Different bolts kept at once. A strike takes one of these and turns it its own way, so nothing is grown in the middle of a show. */
const KEPT = 40;
/** Strikes that light the cloud at once. */
const LAMPS = 6;
/** Lines the cloud is marched at. It has no edge finer than this. */
const CLOUD_LINES = 324;

/** Lightning: branching channels grown once, then placed, lit and shaken by the vertex shader. Their own light, blurred wide, is what the clouds and the sea are lit by. */
export class LightningRenderer {
  private readonly stage = new LightStage('lightning');
  private readonly bloom = new BloomPyramid();
  private readonly bolts = new Map<string, THREE.InstancedBufferGeometry>();
  private readonly mesh: THREE.Mesh;
  private readonly own = { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uBow: { value: new THREE.Vector3() }, uGrown: { value: 1 }, uLit: { value: 1 }, uOwn: { value: 0 }, uAround: { value: 0 } };
  /** The bolts' light, spread wide. */
  wide: THREE.Texture[] = [];
  /** The solved fields, kept when the kinks and branches change: working one out is the slow part. */
  private readonly trees = new Map<string, BoltTree>();
  /** Where the brightest strikes stand in the cloud, and how bright; then each one's own colour. */
  private readonly lamps = { uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampOwn: { value: new Array<number>(LAMPS).fill(0) }, uBillow: { value: null as THREE.Data3DTexture | null } };
  private readonly cloudTarget = lightTarget();
  private readonly cloudMaterial: THREE.ShaderMaterial;
  /** The lit cloud: light, and how much it hides. */
  readonly cloud = this.cloudTarget.texture;
  get texel(): THREE.Vector2 { return this.size.set(1 / this.cloudTarget.width, 1 / this.cloudTarget.height); }
  private readonly size = new THREE.Vector2();
  constructor() {
    this.mesh = this.stage.add(new THREE.InstancedBufferGeometry(), this.stage.material(/* glsl */`
      in vec3 aFrom,aTo;in vec3 aAlong;
      uniform vec3 uFrom,uTo,uBow;uniform float uGrown,uOwn,uAround;
      out vec2 vAt;flat out vec4 vEnds;flat out vec4 vSize;flat out vec2 vRun;
      const float LENS=2.2;
      vec3 shake(vec3 p){
        // A place moves by where it is, so a branch stays on its channel. The two ends hold still.
        float hold=smoothstep(0.,.12,p.y)*mix(1.,smoothstep(1.,.8,p.y),step(uBoltForm,2.5)),t=TAU*uTime;vec3 s=vec3(0.);
        s+=sin(vec3(p.y*9.+3.*t+uOwn*40.,p.y*7.-2.*t+uOwn*17.,p.y*8.+4.*t+uOwn*29.))*.5;
        s+=sin(vec3(p.y*23.-7.*t+uOwn*11.,p.y*19.+6.*t+uOwn*31.,p.y*21.-5.*t+uOwn*7.))*.24;
        s+=sin(vec3(p.y*61.+17.*t+p.x*20.,p.y*53.-19.*t,p.y*57.+23.*t+p.z*20.))*.07;
        return p+vec3(s.x,s.y*.2,s.z)*hold*.16*uBoltCrawl*uMotion;
      }
      vec3 world(vec3 p){
        p=shake(p);p.xz=turn2(uAround)*p.xz;
        // In the glass ball and along the rail the ends are fixed and the current runs straighter.
        if(uBoltForm>.5&&uBoltForm<2.5)p.xz*=uBoltForm<1.5?.62*mix(.35,1.,smoothstep(0.,.8,p.y)):.36;
        vec3 go=uTo-uFrom;float reach_=length(go);go/=reach_;vec3 side=normalize(cross(abs(go.z)<.95?vec3(0.,0.,1.):vec3(1.,0.,0.),go)),deep=cross(go,side);
        return uFrom+(go*p.y+side*p.x+deep*p.z)*reach_+uBow*4.*p.y*(1.-p.y);
      }
      void main(){
        vec3 a=world(aFrom),b=world(aTo);
        if(uBoltForm>.5&&uBoltForm<1.5){mat2 r=turn2(TAU*uBoltTurn*uTime);a.xz=r*a.xz;b.xz=r*b.xz;}
        float za=max(LENS-a.z,.2),zb=max(LENS-b.z,.2);vec2 pa=a.xy*LENS/za,pb=b.xy*LENS/zb,along=pb-pa;float l=length(along);along=l>1e-6?along/l:vec2(1.,0.);
        float power=abs(aAlong.z),px=uScale/uHeight,size=(.0011+.009*uBoltWidth*uBoltWidth)*LENS/min(za,zb)*mix(.16,1.,power),halo=(.006+.03*uBoltGlow)*mix(.3,1.,power)*LENS/min(za,zb),far=aAlong.z>0.?max(size,px)*3.6:halo*2.8;
        vec2 corner=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)*2.-1.),at=mix(pa-along*far,pb+along*far,corner.x)+vec2(-along.y,along.x)*corner.y*far;
        vAt=at;vEnds=vec4(pa,pb);vSize=vec4(size,halo,px,aAlong.z);vRun=aAlong.xy;
        gl_Position=stagePlace(vec3(at,1.),1.);
        if(aAlong.x>uGrown*1.6)gl_Position=vec4(2.,2.,2.,1.);
      }`, /* glsl */`
      in vec2 vAt;flat in vec4 vEnds;flat in vec4 vSize;flat in vec2 vRun;uniform float uLit,uOwn,uGrown;
      void main(){
        vec2 a=vEnds.xy,b=vEnds.zw,go=b-a;float f=clamp(dot(vAt-a,go)/max(dot(go,go),1e-9),0.,1.),d=length(vAt-a-go*f),run=mix(vRun.x,vRun.y,f);
        if(uGrown<1.&&run>uGrown*1.6)discard;
        float wide=max(vSize.x,vSize.z*.75),core=(exp(-d*d/(wide*wide)*1.6)+.10*exp(-d*d/(wide*wide)*.28))*vSize.x/wide*step(0.,vSize.w),halo=exp(-d/vSize.y*1.7)*uBoltGlow*step(vSize.w,0.),power=abs(vSize.w);
        vec3 tone=hue5(uOwn*uBoltHues+run*.22*uBoltHues-uBoltCycle*uTime);
        float lit=uLit*mix(power*power,1.,power);
        // The channel burns white; the air round it takes the colour. Its growing tip is the hottest.
        lit*=1.+2.*exp(-max(uGrown*1.6-run,0.)*30.)*step(uGrown,.999);
        gl_FragColor=vec4((mix(tone,vec3(1.),.5*power)*core*7.+tone*halo*.75)*lit*uBoltLight,1.);
      }`, this.own, { ...ADD_LIGHT, blendEquation: THREE.MaxEquation }));
    this.cloudMaterial = this.stage.material(fullscreenVertex, cloudFragment, this.lamps, { depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  }
  private field(pick: number, seed: number, fan: boolean): string { return `${pick},${seed},${fan}`; }
  private tree(pick: number, seed: number, fan: boolean): BoltTree {
    const key = this.field(pick, seed, fan); let tree = this.trees.get(key);
    if (!tree) { this.trees.set(key, tree = growTree(seed * 97 + pick * 7919 + 1, fan)); if (this.trees.size > KEPT * 2) this.trees.delete(this.trees.keys().next().value!); }
    return tree;
  }
  private bolt(pick: number, jag: number, branch: number, seed: number, fan: boolean): THREE.InstancedBufferGeometry {
    jag = Math.round(jag * 25) / 25; branch = Math.round(branch * 20) / 20;
    const key = [pick, jag, branch, seed, fan].join(), kept = this.bolts.get(key);
    if (kept) { this.bolts.delete(key); this.bolts.set(key, kept); return kept; }
    const { segments, count } = growBolt(seed * 97 + pick * 7919 + 1, jag, branch, this.tree(pick, seed, fan), fan), buffer = new THREE.InstancedInterleavedBuffer(segments, BOLT_STRIDE), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    ['aFrom', 'aTo', 'aAlong'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 3, i * 3)));
    g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = count;
    this.bolts.set(key, g);
    while (this.bolts.size > KEPT) { const first = this.bolts.keys().next().value!; this.bolts.get(first)!.dispose(); this.bolts.delete(first); }
    return g;
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number, draw: Draw): THREE.Texture {
    const p = layer.params, own = this.own, before = this.trees.size; this.stage.set(layer, localPhase, width, height);
    const strikes = strikesOf(p, p.motion > 0 ? localPhase / (Math.PI * 2) : undefined, width / height * p.scale);
    const lit = strikes.map(s => ({ s, ...strikeLight(s.age, p.boltLinger) })).sort((a, b) => b.light - a.light);
    const form = Math.round(p.boltForm);
    this.lamps.uLamp.value.forEach((lamp, i) => { const l = lit[i]; if (l) { lamp.set(...cloudLamp(l.s, form), l.light * p.boltLight); this.lamps.uLampOwn.value[i] = l.s.own; } else lamp.set(0, 0, 0, 0); });
    if (p.boltCloud > 0) {
      const lines = Math.min(CLOUD_LINES, height), across = Math.max(2, Math.round(lines * width / height)); if (this.cloudTarget.width !== across || this.cloudTarget.height !== lines) this.cloudTarget.setSize(across, lines);
      this.lamps.uBillow.value ??= billows(); draw(this.cloudMaterial, this.cloudTarget);
    }
    const texture = this.stage.render(renderer, one => {
      for (const { s, grown, light } of lit) {
        if (light < .004) continue;
        this.mesh.geometry = this.bolt(s.pick, p.boltJag, p.boltBranch, p.seed % 1_000_003, form === 3);
        own.uFrom.value.set(...s.from); own.uTo.value.set(...s.to); own.uBow.value.set(...s.bow);
        own.uGrown.value = grown; own.uLit.value = light; own.uOwn.value = s.own; own.uAround.value = s.around;
        (this.mesh.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; one();
      }
    });
    // Bolts still to come are grown one a frame, ahead of their strike. What a frame shows never waits on this or changes with it.
    if (this.trees.size === before && before < KEPT * 2) for (let pick = 0; pick < PICKS; pick++) if (!this.trees.has(this.field(pick, p.seed % 1_000_003, form === 3))) { this.tree(pick, p.seed % 1_000_003, form === 3); break; }
    this.wide = this.bloom.render(texture, width, height, draw);
    return texture;
  }
  dispose(): void { this.cloudTarget.dispose(); this.cloudMaterial.dispose(); this.lamps.uBillow.value?.dispose(); this.mesh.geometry = new THREE.BufferGeometry(); this.stage.dispose(); this.bloom.dispose(); for (const g of this.bolts.values()) g.dispose(); this.bolts.clear(); }
}

/** Heaped shapes that repeat on every side: rounded cells of three sizes, brightest at their middles. */
function billows(): THREE.Data3DTexture {
  const n = 48, data = new Uint8Array(n * n * n), random = createRandom(4711), layers = [3, 6, 12].map(cells => ({ cells, at: Float32Array.from({ length: cells ** 3 * 3 }, random) }));
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0;
    layers.forEach(({ cells, at }, layer) => {
      const px = x / n * cells, py = y / n * cells, pz = z / n * cells, i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz); let near = 4;
      for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = 3 * ((i + a + cells) % cells + cells * ((j + b + cells) % cells + cells * ((k + c + cells) % cells))), dx = i + a + at[q] - px, dy = j + b + at[q + 1] - py, dz = k + c + at[q + 2] - pz; near = Math.min(near, dx * dx + dy * dy + dz * dz);
      }
      sum += Math.max(0, 1 - Math.sqrt(near)) * [.55, .29, .16][layer];
    });
    data[x + n * (y + n * z)] = Math.min(255, sum * 340);
  }
  const t = new THREE.Data3DTexture(data, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** Looks through the cloud from the front. Each strike is a lamp inside it: near folds glow, and what stands between hides it. */
const cloudFragment = /* glsl */`
precision highp sampler3D;varying vec2 vUv;uniform sampler3D uBillow;uniform vec4 uLamp[${LAMPS}];uniform float uLampOwn[${LAMPS}];
const float NEAR=2.2;
float thick(vec3 p,bool fine){
 // Whole tiles of drift, so the loop closes.
 float t=uTime;vec3 own=vec3(uSeed*.00137,0.,uSeed*.00071);
 float a=texture(uBillow,p*vec3(.42,.62,.42)+own+vec3(t,0.,0.)).r,b=texture(uBillow,p*vec3(1.25,1.6,1.25)+own+vec3(2.*t,.3,0.)).r,n=a*.60+b*.40;
 if(fine)n+=(texture(uBillow,p*vec3(4.1,4.8,4.1)+own+vec3(5.*t,.6,0.)).r-.6)*.24;
 // A storm has a floor that sags in places; anywhere else it is loose mist.
 float body=uBoltForm<.5?mix(.98,.555,smoothstep(-.02,.30,p.y+.34*(a-.6))):.62;
 return smoothstep(0.,.16,n-body);
}
void main(){
 vec2 q=((inverse(uInverse)*vec3(vUv,1.)).xy-.5)*vec2(uAspect,1.),p=mat2(uRoll.x,uRoll.y,-uRoll.y,uRoll.x)*q*uScale;
 // Every place starts a little sooner or later, so the steps never show as bands.
 float shift=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),through=1.,front=1.;vec3 light=vec3(0.);
 const int STEPS=26;const float NEAR_Z=.22,DEEP=2.6,STEP=DEEP/float(STEPS);
 for(int i=0;i<STEPS;i++){
  float z=NEAR_Z-(float(i)+shift)*STEP;vec3 at=vec3(p*(NEAR-z)/NEAR,z);float d=thick(at,true);
  if(z>-.12)front=through;
  if(d<.004)continue;
  float stop=exp(-d*STEP*13.);vec3 here=hue5(.25*uBoltHues-uBoltCycle*uTime)*.010*smoothstep(-.1,.6,at.y);
  for(int k=0;k<${LAMPS};k++){
   vec4 l=uLamp[k];if(l.w<.01)continue;vec3 to=l.xyz-at;float r=length(to);
   // What stands between this fold and the lamp, looked up twice on the way.
   float between=(thick(at+to*min(.10/r,.4),false)*min(r,.25)+thick(at+to*.5,false)*max(r-.25,0.)*.5)*13.;
   here+=hue5(uLampOwn[k]*uBoltHues+.08*r-uBoltCycle*uTime)*l.w*(exp(-between)*(.07/(.012+r*r)+.45/(1.+r*r*4.))+.16*exp(-between*.20)/(1.+r*r*6.));
  }
  light+=through*(1.-stop)*here;through*=stop;if(through<.02)break;
 }
 gl_FragColor=vec4(light*(uBoltForm<.5?4.5:1.3),1.-front);
}`;

/** The sky the bolts stand in: cloud and sea seen only by their light. */
export const lightningGLSL = lightOutGLSL + /* glsl */`
uniform sampler2D uBoltWideA,uBoltWideB,uBoltCloudy;uniform vec2 uBoltTexel;
// Light from the bolts at a place in the picture, near and far.
vec3 boltNear(vec2 uv){return texture2D(uBoltWideA,uv).rgb*2.4;}
// The widest blur still falls off in a quarter of the frame; four more looks further out carry it across the sky.
vec3 boltFar(vec2 uv){vec3 c=texture2D(uBoltWideB,uv).rgb*2.;for(int i=0;i<4;i++){float a=PI*(.25+.5*float(i));c+=texture2D(uBoltWideB,clamp(uv+.17*vec2(cos(a)/uAspect,sin(a)),0.,1.)).rgb;}return c*2.6;}
// Air keeps the colour of the light and drops its white, so the dark round a bolt stays deep.
vec3 boltAir(vec3 c){return c-.8*min(c.r,min(c.g,c.b));}
// Soft enough to lose the grain of the march, not the folds.
vec4 boltCloud(vec2 uv){vec4 c=vec4(0.);for(int i=0;i<8;i++){float a=float(i)*PI/4.+.3;c+=texture2D(uBoltCloudy,uv+uBoltTexel*vec2(cos(a),sin(a))*(i%2==0?.9:2.1))*(i%2==0?.16:.09);}return c;}
vec2 boltScreen(vec2 p){return sourceScreenUV((transpose(spin(uRotation))*(p/uScale))/vec2(uAspect,1.)+.5);}
void main(){
 vec2 p=spin(uRotation)*((sourceUV(vUv)-.5)*vec2(uAspect,1.))*uScale;float time=uMotion>0.?uPhase/TAU:0.,sea=uBoltForm<.5?uBoltSea:0.,line=-.27;
 vec3 light=vec3(0.);float below=sea>0.?smoothstep(line+.0015,line-.0015,p.y):0.;
 if(below<1.){
  vec4 cloud=uBoltCloud>0.?boltCloud(vUv)*vec4(vec3(uBoltCloud),min(uBoltCloud,1.)):vec4(0.);
  light=(texture2D(uPatternTexture,vUv).rgb+boltAir(boltNear(vUv))*.4*uBoltGlow)*(1.-cloud.a)+cloud.rgb+boltAir(boltFar(vUv))*.07*uBoltGlow;
 }
 if(below>0.){
  // The sea never copies the sky. Each wave that leans the right way throws back a glint, and together they draw the bolt out towards you.
  float down=max(line-p.y,.0015),far=.045/down;vec2 w=vec2(p.x*far*2.6,far*9.);
  float swell=wrapNoise(w*vec2(.9,1.)+vec2(0.,-32.*time),vec2(4096.,32.))-.5,chop=wrapNoise(w*vec2(2.6,3.1)+vec2(0.,-64.*time),vec2(4096.,64.))-.5,fine=wrapNoise(w*vec2(7.,8.)+vec2(0.,-128.*time),vec2(4096.,128.))-.5;
  // Too fine to see far out, where the sea turns to one even sheen.
  float seen=1.-smoothstep(.25,1.1,fwidth(p.y)*.405/(down*down)),lean=(swell*.8+chop*.9+fine*.8)*seen,glint=smoothstep(.10,.62,lean+.12)*2.2+.18;
  vec2 q=vec2(p.x+(chop+fine)*.05*seen+swell*.05,line+down*.55+.02);vec2 at=boltScreen(q);
  vec3 shine=boltNear(at)*.55+boltFar(at)*.16+boltNear(boltScreen(vec2(p.x+(chop+fine)*.02*seen,line+.03+down*.2)))*.5*smoothstep(.10,.5,lean+.1);if(uBoltCloud>0.)shine+=boltCloud(boltScreen(vec2(p.x,.12+down*.6))).rgb*uBoltCloud*.55;
  vec3 water=shine*mix(.5,glint,seen)*sea*mix(1.,.45,clamp(down*2.4,0.,1.));
  light=mix(light,water,below);
 }
 if(sea>0.)light+=boltFar(vec2(boltScreen(vec2(p.x,line)).x,boltScreen(vec2(p.x,line)).y))*exp(-abs(p.y-line)*60.)*.22*sea;
 if(uBoltForm>.5&&uBoltForm<1.5){
  // The glass ball: a thin rim that catches the filaments, and the bright electrode.
  vec3 near=boltNear(vUv),wide=boltAir(boltFar(vUv));float r=length(p),R=.44*uBoltReach,rim=exp(-pow((r-R)/.012,2.))*.5+exp(-max(R-r,0.)*16.)*step(r,R)*.16;
  light+=rim*(hue5(.55*uBoltHues-uBoltCycle*time)*.3+near*1.2+wide*1.5);
  light+=hue5(.1*uBoltHues-uBoltCycle*time)*(exp(-r*r/.0018)*3.+exp(-r*18.)*.8);
 }
 outputLight(light);
}`;
