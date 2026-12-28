import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { BOLT_STRIDE, cloudLamp, growBolt, strikeLight, strikesOf } from '../core/lightning';
import { BloomPyramid } from './bloom';
import { lightOutGLSL } from './light-out';
import { ADD_LIGHT, LightStage } from './light-stage';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
/** Different bolts kept at once. A strike takes one of these and turns it its own way, so nothing is grown in the middle of a show. */
const KEPT = 40;
/** Strikes that light the cloud at once. */
const LAMPS = 6;

/** Lightning: branching channels grown once, then placed, lit and shaken by the vertex shader. Their own light, blurred wide, is what the clouds and the sea are lit by. */
export class LightningRenderer {
  private readonly stage = new LightStage('lightning');
  private readonly bloom = new BloomPyramid();
  private readonly bolts = new Map<string, THREE.InstancedBufferGeometry>();
  private readonly mesh: THREE.Mesh;
  private readonly own = { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uBow: { value: new THREE.Vector3() }, uGrown: { value: 1 }, uLit: { value: 1 }, uOwn: { value: 0 }, uAround: { value: 0 } };
  /** The bolts' light, spread wide. */
  wide: THREE.Texture[] = [];
  /** Where the brightest strikes leave the cloud: across, up, light, and own colour. */
  readonly lamps = Array.from({ length: LAMPS }, () => new THREE.Vector4());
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
        vec3 go=uTo-uFrom;float reach_=length(go);go/=reach_;vec3 side=normalize(cross(abs(go.z)<.95?vec3(0.,0.,1.):vec3(1.,0.,0.),go)),deep=cross(go,side);
        return uFrom+(go*p.y+side*p.x+deep*p.z)*reach_+uBow*4.*p.y*(1.-p.y);
      }
      void main(){
        vec3 a=world(aFrom),b=world(aTo);
        if(uBoltForm>.5&&uBoltForm<1.5){mat2 r=turn2(TAU*uBoltTurn*uTime);a.xz=r*a.xz;b.xz=r*b.xz;}
        float za=max(LENS-a.z,.2),zb=max(LENS-b.z,.2);vec2 pa=a.xy*LENS/za,pb=b.xy*LENS/zb,along=pb-pa;float l=length(along);along=l>1e-6?along/l:vec2(1.,0.);
        float power=abs(aAlong.z),px=uScale/uHeight,size=(.0011+.009*uBoltWidth*uBoltWidth)*LENS/min(za,zb)*mix(.45,1.,power),halo=(.006+.03*uBoltGlow)*mix(.3,1.,power)*LENS/min(za,zb),far=aAlong.z>0.?max(size,px)*2.4:halo*2.8;
        vec2 corner=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)*2.-1.),at=mix(pa-along*far,pb+along*far,corner.x)+vec2(-along.y,along.x)*corner.y*far;
        vAt=at;vEnds=vec4(pa,pb);vSize=vec4(size,halo,px,aAlong.z);vRun=aAlong.xy;
        gl_Position=stagePlace(vec3(at,1.),1.);
        if(aAlong.x>uGrown*1.6)gl_Position=vec4(2.,2.,2.,1.);
      }`, /* glsl */`
      in vec2 vAt;flat in vec4 vEnds;flat in vec4 vSize;flat in vec2 vRun;uniform float uLit,uOwn,uGrown;
      void main(){
        vec2 a=vEnds.xy,b=vEnds.zw,go=b-a;float f=clamp(dot(vAt-a,go)/max(dot(go,go),1e-9),0.,1.),d=length(vAt-a-go*f),run=mix(vRun.x,vRun.y,f);
        if(uGrown<1.&&run>uGrown*1.6)discard;
        float wide=max(vSize.x,vSize.z*.75),core=exp(-d*d/(wide*wide))*vSize.x/wide*step(0.,vSize.w),halo=exp(-d/vSize.y*1.7)*uBoltGlow*step(vSize.w,0.),power=abs(vSize.w);
        vec3 tone=hue5(uOwn*uBoltHues+run*.22*uBoltHues-uBoltCycle*uTime);
        float lit=uLit*mix(power*power,1.,power);
        // The channel burns white; the air round it takes the colour. Its growing tip is the hottest.
        lit*=1.+2.*exp(-max(uGrown*1.6-run,0.)*30.)*step(uGrown,.999);
        gl_FragColor=vec4((mix(tone,vec3(1.),.5*power)*core*7.+tone*halo*.75)*lit*uBoltLight,1.);
      }`, this.own, { ...ADD_LIGHT, blendEquation: THREE.MaxEquation }));
  }
  private bolt(pick: number, jag: number, branch: number, seed: number): THREE.InstancedBufferGeometry {
    jag = Math.round(jag * 25) / 25; branch = Math.round(branch * 20) / 20;
    const key = [pick, jag, branch, seed].join(), kept = this.bolts.get(key);
    if (kept) { this.bolts.delete(key); this.bolts.set(key, kept); return kept; }
    const { segments, count } = growBolt(seed * 97 + pick * 7919 + 1, jag, branch), buffer = new THREE.InstancedInterleavedBuffer(segments, BOLT_STRIDE), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    ['aFrom', 'aTo', 'aAlong'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 3, i * 3)));
    g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = count;
    this.bolts.set(key, g);
    while (this.bolts.size > KEPT) { const first = this.bolts.keys().next().value!; this.bolts.get(first)!.dispose(); this.bolts.delete(first); }
    return g;
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number, draw: Draw): THREE.Texture {
    const p = layer.params, own = this.own; this.stage.set(layer, localPhase, width, height);
    const strikes = strikesOf(p, p.motion > 0 ? localPhase / (Math.PI * 2) : undefined, width / height * p.scale);
    const lit = strikes.map(s => ({ s, ...strikeLight(s.age, p.boltLinger) })).sort((a, b) => b.light - a.light);
    this.lamps.forEach((lamp, i) => { const l = lit[i]; if (l) lamp.set(...cloudLamp(l.s), l.light * p.boltLight, l.s.own); else lamp.set(0, 0, 0, 0); });
    const texture = this.stage.render(renderer, one => {
      for (const { s, grown, light } of lit) {
        if (light < .004) continue;
        this.mesh.geometry = this.bolt(s.pick, p.boltJag, p.boltBranch, p.seed % 1_000_003);
        own.uFrom.value.set(...s.from); own.uTo.value.set(...s.to); own.uBow.value.set(...s.bow);
        own.uGrown.value = grown; own.uLit.value = light; own.uOwn.value = s.own; own.uAround.value = s.around;
        (this.mesh.material as THREE.ShaderMaterial).uniformsNeedUpdate = true; one();
      }
    });
    this.wide = this.bloom.render(texture, width, height, draw);
    return texture;
  }
  dispose(): void { this.mesh.geometry = new THREE.BufferGeometry(); this.stage.dispose(); this.bloom.dispose(); for (const g of this.bolts.values()) g.dispose(); this.bolts.clear(); }
}

/** The sky the bolts stand in: cloud and sea seen only by their light. */
export const lightningGLSL = lightOutGLSL + /* glsl */`
uniform sampler2D uBoltWideA,uBoltWideB;uniform vec4 uBoltLamps[${LAMPS}];
// Light from the bolts at a place in the picture, near and far.
vec3 boltNear(vec2 uv){return texture2D(uBoltWideA,uv).rgb*2.4;}
// The widest blur still falls off in a quarter of the frame; four more looks further out carry it across the sky.
vec3 boltFar(vec2 uv){vec3 c=texture2D(uBoltWideB,uv).rgb*2.;for(int i=0;i<4;i++){float a=PI*(.25+.5*float(i));c+=texture2D(uBoltWideB,clamp(uv+.17*vec2(cos(a)/uAspect,sin(a)),0.,1.)).rgb;}return c*2.6;}
// Air keeps the colour of the light and drops its white, so the dark round a bolt stays deep.
vec3 boltAir(vec3 c){return c-.8*min(c.r,min(c.g,c.b));}
float boltCloudy(vec2 q,float t){
 // Heaped cloud: each finer layer is pushed about by the one before, so it billows instead of blurring.
 float a=wrapNoise(q*vec2(1.1,1.7)+vec2(8.*t,0.),vec2(8.,4096.)),b=wrapNoise(q*vec2(2.7,3.9)+vec2(8.*t,20.)+1.5*a,vec2(8.,4096.)),c=wrapNoise(q*vec2(6.1,8.3)+vec2(16.*t,50.)+2.*b,vec2(16.,4096.)),d=wrapNoise(q*vec2(14.,18.)+vec2(16.*t,90.)+2.*c,vec2(16.,4096.)),e=wrapNoise(q*vec2(31.,39.)+vec2(32.*t,130.)+1.6*d,vec2(32.,4096.));
 return a*.36+(1.-abs(2.*b-1.))*.24+(1.-abs(2.*c-1.))*.20+d*.13+e*.07;
}
vec2 boltScreen(vec2 p){return sourceScreenUV((transpose(spin(uRotation))*(p/uScale))/vec2(uAspect,1.)+.5);}
void main(){
 vec2 p=spin(uRotation)*((sourceUV(vUv)-.5)*vec2(uAspect,1.))*uScale;float time=uMotion>0.?uPhase/TAU:0.,sea=uBoltForm<.5?uBoltSea:0.,line=-.27;
 vec3 light=vec3(0.);vec2 q=p;float below=sea>0.?smoothstep(line+.0015,line-.0015,p.y):0.,far=0.;vec2 at=vUv;
 if(below>0.){
  // The sea: the sky upside down, broken by waves that grow towards you.
  far=.045/max(line-p.y,.002);vec2 w=vec2(p.x*far*7.,far*9.);
  float swell=wrapNoise(w*vec2(.9,1.)+vec2(0.,-32.*time),vec2(4096.,32.))-.5,chop=wrapNoise(w*vec2(2.6,3.1)+vec2(0.,-64.*time),vec2(4096.,64.))-.5,fine=wrapNoise(w*vec2(7.,8.)+vec2(0.,-128.*time),vec2(4096.,128.))-.5;
  float near=clamp((line-p.y)*3.4,0.,1.);vec2 tilt=vec2(swell*.6+chop*.5+fine*.35,(swell+chop+fine*.8)*1.5)*(.012+.11*near);
  q=vec2(p.x,2.*line-p.y)+tilt;at=boltScreen(q);
 }
 vec4 s=texture2D(uPatternTexture,at);vec3 near=boltNear(at),wide=boltAir(boltFar(at));
 if(uBoltCloud>0.){
  // Thick cloud takes the light in its folds: bright where it faces a strike, dark behind. The strikes start inside it, so it glows far past the bolts.
  vec2 at_=q*1.05+uSeed*.0007;float c=boltCloudy(at_,time),deck=uBoltForm<.5?smoothstep(-.34,.40,q.y+.16*(c-.5)):1.,body=smoothstep(.30,.74,c)*deck;vec3 lit=(wide*.75+boltAir(near)*.5)*(.05+.95*body*body);
  // How the cloud thickens to the right and upwards, once for every lamp.
  vec2 rise=vec2(boltCloudy(at_+vec2(.045,0.),time),boltCloudy(at_+vec2(0.,.045),time))-c;
  for(int i=0;i<${LAMPS};i++){
   vec4 l=uBoltLamps[i];if(l.z<.01)continue;
   vec2 to=l.xy-q;float r=length(to),fold=clamp(.42-dot(rise,to)/max(r,1e-3)*5.5,0.,1.7);
   lit+=hue5(l.w*uBoltHues+.1*r-uBoltCycle*time)*l.z*(1.5/(1.+r*r*34.)+.42/(1.+r*r*5.))*body*fold;
  }
  light+=lit*uBoltCloud*1.25;
  s.rgb*=mix(1.,1.-.8*smoothstep(.45,.72,c),min(uBoltCloud,1.)*(uBoltForm<.5?smoothstep(.12,.42,q.y):0.));
 }
 light+=s.rgb+(boltAir(near)*.4+wide*.07)*uBoltGlow;
 if(sea>0.){light=mix(light,light*sea*mix(.85,.4,clamp((line-p.y)*2.6,0.,1.)),below);light+=wide*exp(-abs(p.y-line)*46.)*.8*sea;}
 if(uBoltForm>.5&&uBoltForm<1.5){
  // The glass ball: a thin rim that catches the filaments, and the bright electrode.
  float r=length(p),R=.44*uBoltReach,rim=exp(-pow((r-R)/.012,2.))*.5+exp(-max(R-r,0.)*16.)*step(r,R)*.16;
  light+=rim*(hue5(.55*uBoltHues-uBoltCycle*time)*.3+near*1.2+wide*1.5);
  light+=hue5(.1*uBoltHues-uBoltCycle*time)*(exp(-r*r/.0018)*3.+exp(-r*18.)*.8);
 }
 outputLight(light);
}`;
