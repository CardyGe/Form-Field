import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { build } from '../core/creature-bodies';
import { CreatureHold, creatureFrame, loopBeats } from '../core/creature';
import { sourceViewMatrix } from './source-view';

const NOISE = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;
float h1(float n){uint x=uint(int(floor(n))+1000000)*1664525u+1013904223u;x^=x>>16u;x*=2246822519u;x^=x>>13u;x*=3266489917u;x^=x>>16u;return float(x>>8u)/16777216.;}
float h2(vec2 p){return h1(floor(p.x)+floor(p.y)*571.);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
`;
/** Any set of parts, hollow. First: which way the skin faces, height, and the part (1 skin, 2 inside, 3 bone, 4 eye). Second: how far along its limb, how light, which tone. */
const BODY = NOISE + /* glsl */`
in vec2 vUv;
uniform mat3 uFrom;uniform vec4 uBox;uniform vec4 uConeA[112],uConeB[112],uConeC[112],uEllA[16],uEllB[16],uBoneA[44],uBoneB[44],uEye[12],uHole[32];uniform vec2 uEllC[16];uniform ivec4 uN;uniform float uWeb,uTear,uTearSeed;
layout(location=0) out vec4 o;layout(location=1) out vec4 o2;
const float SKIN=.02;
int cone_[32],ell_[16],bone_[12],eye_[4],nC=0,nE=0,nB=0,nY=0;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
vec2 cone(vec3 p,vec4 a,vec4 b){vec3 q=p-a.xyz,d=b.xyz-a.xyz;float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.);return vec2(length(q-d*h)-mix(a.w,b.w,h),h);}
vec3 inEll(vec3 p,int i){vec3 q=p-uEllA[i].xyz;vec2 t=uEllC[i];return vec3(q.x*t.x+q.y*t.y,q.y*t.x-q.x*t.y,q.z);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/max(b,1e-4);}
float solid(vec3 p){
 float d=9.;
 for(int i=0;i<nE;i++){int e=ell_[i];d=smin(d,ell(inEll(p,e),uEllB[e].xyz),uEllA[e].w);}
 for(int i=0;i<nC;i++){int e=cone_[i];d=smin(d,cone(p,uConeA[e],uConeB[e]).x,uConeC[e].x);}
 return d;
}
int gPart;
float map(vec3 p){
 float s=solid(p),d=abs(s+SKIN)-SKIN;gPart=s<-SKIN?2:1;
 if(d<.35){
  float a=9.,sum=0.;float es[32];
  for(int i=0;i<32;i++){es[i]=length(p-uHole[i].xyz)-uHole[i].w;a=min(a,es[i]);}
  for(int i=0;i<32;i++)sum+=exp(-(es[i]-a)*22.);
  float b=a-log(max(sum-1.,1e-7))/22.,w=uWeb;
  if(uTear>0.){float n=1.15*sin(p.x*8.3+2.*p.y+uTearSeed)*sin(p.y*7.1-1.7*p.z+uTearSeed*1.7)+.16*sin(p.x*23.+p.y*17.)*sin(p.y*21.-p.z*19.+uTearSeed);w+=min(uTear,1.)*(n*.17-.05);float late=max(uTear-1.,0.);w-=late*.4;a-=late*(1.3+n*.9);}
  float carve=-smin(-a,-(w-(b-a)*.5),.045);
  if(uTear<=1.)for(int i=0;i<nY;i++){vec4 e=uEye[eye_[i]];carve=max(carve,e.w*1.25-length(p-e.xyz));}
  d=max(d,-carve);
 }
 for(int i=0;i<nB;i++){float e=cone(p,uBoneA[bone_[i]],uBoneB[bone_[i]]).x;if(e<d){d=e;gPart=3;}}
 for(int i=0;i<nY;i++){vec4 y=uEye[eye_[i]];float e=length(p-y.xyz)-y.w;if(e<d){d=e;gPart=4;}}
 return d;
}
float flat_(vec2 p,vec4 a,vec4 b){vec2 q=p-a.xy,d=b.xy-a.xy;return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.))-max(a.w,b.w);}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy;o=vec4(0);o2=vec4(0);if(any(lessThan(p,uBox.xy-.03))||any(greaterThan(p,uBox.zw+.03)))return;
 // The eye looks straight in, so only parts over this pixel can be met.
 float top=-9.,low=9.;
 for(int i=0;i<uN.x&&nC<32;i++)if(flat_(p,uConeA[i],uConeB[i])<uConeC[i].x+.02){cone_[nC++]=i;float w=max(uConeA[i].w,uConeB[i].w)+.1;top=max(top,max(uConeA[i].z,uConeB[i].z)+w);low=min(low,min(uConeA[i].z,uConeB[i].z)-w);}
 for(int i=0;i<uN.y;i++){vec3 r=uEllB[i].xyz;if(ell(inEll(vec3(p,uEllA[i].z),i),r)<uEllA[i].w+.02){ell_[nE++]=i;top=max(top,uEllA[i].z+r.z+.15);low=min(low,uEllA[i].z-r.z-.15);}}
 for(int i=0;i<uN.z&&nB<12;i++)if(flat_(p,uBoneA[i],uBoneB[i])<.01){bone_[nB++]=i;top=max(top,max(uBoneA[i].z,uBoneB[i].z)+.1);low=min(low,min(uBoneA[i].z,uBoneB[i].z)-.1);}
 for(int i=0;i<uN.w&&nY<4;i++)if(length(p-uEye[i].xy)<uEye[i].w*1.3+.01){eye_[nY++]=i;top=max(top,uEye[i].z+uEye[i].w);low=min(low,uEye[i].z-uEye[i].w);}
 float z=top;
 for(int i=0;i<100;i++){
  if(z<low)return;
  float d=map(vec3(p,z));
  if(d<.0014){
   vec3 q=vec3(p,z);int part=gPart;vec2 e=vec2(.0028,-.0028);
   vec3 n=normalize(e.xyy*map(q+e.xyy)+e.yyx*map(q+e.yyx)+e.yxy*map(q+e.yxy)+e.xxx*map(q+e.xxx));
   o=vec4(n.xy,z+4.,float(part));
   if(part==1){
    float lit=0.,sum=0.,best=9.;
    for(int i=0;i<nE;i++){int j=ell_[i];vec3 v=inEll(q,j);float f=ell(v,uEllB[j].xyz),w=exp(-max(f,0.)*22.);lit+=w*uEllB[j].w;sum+=w;if(f<best){best=f;o2.x=v.y*.8+float(j)*.37;o2.z=0.;}}
    for(int i=0;i<nC;i++){int j=cone_[i];vec2 f=cone(q,uConeA[j],uConeB[j]);float w=exp(-max(f.x,0.)*22.);lit+=w*uConeC[j].z;sum+=w;if(f.x<best){best=f.x;o2.x=uConeC[j].y+f.y*distance(uConeA[j].xyz,uConeB[j].xyz);o2.z=uConeC[j].w;}}
    o2.y=lit/max(sum,1e-4);
   }
   return;
  }
  z-=max(d*.74,.0014);
 }
}`;
/** The drawing: line, flat paint and paper, in the colours as they look, turned to light at the end. */
const INK = NOISE + /* glsl */`
uniform sampler2D uBody,uSkinMap;uniform vec2 uLook;uniform float uMark,uMarks,uFreq;uniform mat3 uFrom,uTo;uniform vec4 uBox;uniform float uInk,uDraw,uTime,uGround,uPaper,uSeed,uSway,uRounds;uniform vec3 uCol[8];
in vec2 vUv;out vec4 o;
vec3 light(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec4 at(vec2 p){return texture(uBody,(uTo*vec3(p,1.)).xy);}
vec4 skin(vec2 p){return texture(uSkinMap,(uTo*vec3(p,1.)).xy);}
vec2 boil(vec2 p,float s,float k){return k*(vec2(vn(p*2.7+s),vn(p*2.7+s+40.))-.5)*.022+k*(vec2(vn(p*13.+s*3.),vn(p*13.+s*3.+90.))-.5)*.006;}
bool apart(vec4 a,vec4 b,vec2 d){
 if(abs(a.w-b.w)>.5)return true;if(a.w<.5)return false;
 float nz=sqrt(max(1.-dot(a.xy,a.xy),.09)),mz=sqrt(max(1.-dot(b.xy,b.xy),0.));
 return abs(b.z-a.z+dot(a.xy,d)/nz)>.075||dot(a.xy,b.xy)+sqrt(max(1.-dot(a.xy,a.xy),0.))*mz<.35;
}
float line(vec2 p,float w,int taps){
 vec4 a=at(p);float m=0.;
 for(int i=0;i<taps;i++){float f=(float(i)+.5)/float(taps),r=sqrt(f),t=float(i)*2.39996;vec2 d=w*r*vec2(cos(t),sin(t));if(apart(a,at(p+d),d))m=max(m,1.-r);}
 return smoothstep(.02,.22,m);
}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
vec3 paper(vec2 p){
 float turn_=uTime*6.2831853;vec2 w=p+.10*vec2(vn(p*1.3+3.+uSeed),vn(p*1.3+17.+uSeed));w-=uSway*vec2(cos(turn_),sin(turn_));
 // Three sheets of checks at different sizes and slants, cut into each other.
 float zone=vn(w*.9+uSeed)+.35*vn(w*2.3+9.),size=zone>.78?7.:zone>.52?12.:20.,a=zone>.78?.5:zone>.52?.12:-.25;
 vec2 c=vec2(w.x+a*w.y,w.y*1.25-a*.4*w.x)*size*.5;vec2 e=abs(fract(c)-.5)-.25;float fw=fwidth(w.y)*size;
 float chk=smoothstep(-fw,fw,e.x)*smoothstep(fw,-fw,e.y)+smoothstep(fw,-fw,e.x)*smoothstep(-fw,fw,e.y);
 float faint=smoothstep(.25,.6,vn(w*1.7+31.));
 vec3 k=mix(uCol[0],uCol[1],.10+.80*chk*(.35+.65*faint));
 float wash=smoothstep(.55,.60,vn(w*2.1+60.)+.12*vn(w*24.));k=mix(k,uCol[0],wash*.75);
 float scrub=vn(vec2(w.x*3.+w.y*2.,w.y*1.2)+80.),hatch=smoothstep(.62,.72,vn(vec2((w.x*.9+w.y*.35)*34.,w.y*1.1+7.)))*smoothstep(.5,.62,scrub);k=mix(k,uCol[1],hatch*.38);
 // Marker scribbles, redrawn now and then.
 for(int i=0;i<4;i++){
  float s=float(i)*7.+uSeed*3.,redraw=floor(uDraw/2.)+float(i)*13.;float sp=4.2,x=mod(h1(s)*sp+float(i)*1.05,sp)+uSway*1.5*sin(turn_+h1(s+1.)*6.28)-sp*.5;
  vec2 q=p-vec2(x,mix(-.7,.75,h1(s+2.)));q=mat2(.98,.17,-.17,.98)*q;vec2 r=vec2(mix(.10,.26,h1(s+3.)),mix(.16,.40,h1(s+4.)));q.x+=.035*(vn(vec2(q.y*7.,redraw))-.5)*2.;
  if(abs(q.x)>r.x*1.4||abs(q.y)>r.y*1.5)continue;
  // One pen going up and down: each stroke ends where it likes, inside a rounded patch.
  float lines=r.x*46.,zig=q.x/r.x*lines*.5+q.y*1.6,col=floor(zig),x_=col/(lines*.5),round_=sqrt(max(1.-x_*x_*.92,0.)),end=r.y*round_*(.72+.42*h2(vec2(col,redraw))),low_=r.y*round_*(.66+.5*h2(vec2(col+50.,redraw)));
  float in_=smoothstep(.008,-.008,q.y-end)*smoothstep(.008,-.008,-q.y-low_)*smoothstep(1.03,.97,abs(x_));
  float gap=smoothstep(.30,.44,abs(fract(zig)-.5))*step(.35,h2(vec2(col,redraw+4.)))*smoothstep(-.5,.7,abs(q.y/r.y)*1.2-.6+.7*h2(vec2(col,redraw+8.)));k=mix(k,uCol[2],in_*(1.-.7*gap));
 }
 // Two small doodles that grow and go.
 for(int i=0;i<2;i++){
  float beat=mod(floor(uTime*uRounds+float(i)*.5),uRounds),g=fract(uTime*uRounds+float(i)*.5),s=beat*11.+float(i)*5.+uSeed;vec2 q=(p-vec2(mix(-1.5,1.5,h1(s)),mix(-.8,-.2,h1(s+1.))))*mix(9.,13.,h1(s+2.));q+=(vec2(vn(q*2.+uDraw),vn(q*2.+uDraw+9.))-.5)*.16;
  float d=9.,grow=smoothstep(0.,.45,g);
  if(h1(s+3.)>.5){float r=length(q),t=atan(q.y,q.x)/6.2832,turn=r-.28*(t+.5),n=clamp(floor(turn/.28+.5),0.,2.);d=(n+t+.5)/3.<grow?abs(turn-n*.28):9.;}
  else{d=seg(q,vec2(0,-.9),vec2(0,-.9+grow*.8));for(int j=0;j<3;j++){vec2 c=vec2((float(j)-1.)*.42,.05+(j==1?.38:0.));float rr=.33*smoothstep(.2+.2*float(j),.5+.2*float(j),grow*1.2);if(rr>.05)d=min(d,abs(length(q-c)-rr));}}
  k=mix(k,h1(s+4.)>.5?uCol[7]:uCol[6],smoothstep(.07,.035,d)*step(g,.92)*.85);
 }
 return k*(1.-.05*(vn(p*170.)-.5)-.05*(vn(p*61.)-.5));
}
void main(){
 vec2 p=(uFrom*vec3(vUv,1.)).xy;float k=min(uInk*1.4,1.6);
 vec3 c=uGround>0.?mix(uCol[0],paper(p),uPaper):uCol[6];float cover=uGround,l=0.;
 // Nothing of the body reaches past its box, however its line wanders.
 bool near_=all(greaterThan(p,uBox.xy-.12))&&all(lessThan(p,uBox.zw+.12));
 vec2 f=p+boil(p,uDraw*5.+300.,k)*.55;vec4 b=near_?at(f):vec4(0);
 if(b.w>.5){
  float nz=sqrt(max(1.-dot(b.xy,b.xy),0.));vec3 n=vec3(b.xy,nz);float hair=(vn(vec2(atan(b.y+.12,b.x+.2)*26.,length(b.xy)*5.)+uDraw)-.5)*.055+(vn(p*46.+uDraw)-.5)*.03;
  vec4 s=skin(f);float rim=smoothstep(.30,.0,nz+hair)*smoothstep(.3,-.6,b.y-b.x*.4)*.8;
  if(b.w<1.5){
   float lit=dot(n,normalize(vec3(-.30,.36,.86)));
   c=mix(uCol[3],uCol[4],smoothstep(-.012,.012,lit+hair-.80-(1.-s.y)*.4));
   if(s.z>.5)c=mix(uCol[5],uCol[4],smoothstep(-.02,.02,lit+hair-.9));
   else if(uMarks>0.){
    // Markings ride on the part they are painted on: bands round it, spots, or freckles.
    float wide=uMarks*.5,m=0.;vec2 g=vec2(s.x*uFreq,atan(b.x,nz)*2.2);
    if(uMark<.40)m=smoothstep(.05,-.05,abs(fract(g.x+.25*(vn(p*5.+3.)-.5))-.5)-wide*.62+hair);
    else if(uMark<.85){vec2 z=g*(uMark<.65?.75:1.7),id=floor(z);z=fract(z)-.5-.45*(vec2(h2(id+7.),h2(id+19.))-.5);m=smoothstep(.05,-.05,length(z)-wide*(.35+.5*h2(id+31.))+hair);}
    c=mix(c,uMark<.2||uMark>.65?uCol[5]:uCol[4],m*smoothstep(.0,.25,nz));
   }
   c=mix(c,uCol[5],rim);
  }else if(b.w<2.5){c=uCol[5];float ha=smoothstep(.34,.46,abs(fract((p.x*.5+p.y)*42.+vn(p*9.)*.8)-.5));c=mix(c,uCol[6],ha*step(.70,vn(p*2.4+uSeed+11.))*.8);}
  else{c=mix(uCol[4],vec3(1.),.72);if(b.w>3.5){float e=dot(n,normalize(vec3(uLook,1.)));c=mix(c,uCol[5],smoothstep(.80,.82,e+hair*.3));c=mix(c,uCol[6],smoothstep(.90,.92,e+hair*.3));c=mix(c,vec3(1.),smoothstep(.985,.99,dot(n,normalize(vec3(-.3,.4,.9)))));}else c=mix(c,uCol[4],smoothstep(.75,.5,nz));}
  c*=1.-.05*(vn(p*120.)-.5);cover=1.;
 }
 if(uInk>0.&&near_){
  vec2 q=p+boil(p,uDraw*7.,k);vec4 near=at(q);float low=near.w>.5?smoothstep(.35,-.7,near.y-near.x*.55):.4;
  float w=.0098*uInk*(.40+.70*vn(p*2.6+uDraw*2.)+1.25*low);l=line(q,w,26);
  // A second, lighter pass of the pencil that misses.
  float stray=smoothstep(.50,.60,vn(p*2.2+uDraw*3.+70.));if(stray>0.)l=max(l,stray*.9*line(p+boil(p,uDraw*11.+500.,k*2.6),.0055*uInk,14));
 }
 // Mixed as paint on paper; where the ground is clear, as paint over nothing.
 vec3 rgb=cover>=1.?light(mix(c,uCol[6],l)):mix(light(c)*cover,light(uCol[6]),l);o=vec4(rgb,mix(cover,1.,l));
}`;

/** Rows a picture is drawn in. A wall in 4K gets the drawing a little softer rather than late; a still or an export is drawn in full. */
const INK_ROWS = 1440, BODY_ROWS = 1080;
interface Kept { target: THREE.WebGLRenderTarget; key: string; seen: number; hold: CreatureHold }

/** Creature: the body as numbers, then drawn in ink. A drawing is held for several frames, so the finished one is kept and only a new one costs anything. */
export class CreatureRenderer {
  private readonly parts = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  private readonly kept = new Map<string, Kept>();
  private readonly camera = new THREE.Camera();
  private readonly scene = new THREE.Scene();
  private readonly from = new THREE.Matrix3();
  private readonly to = new THREE.Matrix3();
  private readonly colours = Array.from({ length: 8 }, () => new THREE.Vector3());
  private readonly body = this.pass(BODY, ['uFrom', 'uBox', 'uConeA', 'uConeB', 'uConeC', 'uEllA', 'uEllB', 'uEllC', 'uBoneA', 'uBoneB', 'uEye', 'uHole', 'uN', 'uWeb', 'uTear', 'uTearSeed']);
  private readonly ink = this.pass(INK, ['uBody', 'uSkinMap', 'uFrom', 'uTo', 'uBox', 'uLook', 'uMark', 'uMarks', 'uFreq', 'uInk', 'uDraw', 'uTime', 'uGround', 'uPaper', 'uSeed', 'uSway', 'uRounds', 'uCol']);
  private readonly sheet: THREE.Mesh;
  private frame = 0;

  constructor() {
    for (const t of this.parts.textures) t.colorSpace = THREE.NoColorSpace;
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new THREE.Mesh(geometry, this.body); this.sheet.frustumCulled = false; this.scene.add(this.sheet);
  }
  private pass(fragmentShader: string, names: string[]): THREE.RawShaderMaterial {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader,
      uniforms: Object.fromEntries(names.map(n => [n, { value: null }])), depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  }
  private fill(m: THREE.RawShaderMaterial, values: Record<string, unknown>): void { for (const [k, v] of Object.entries(values)) m.uniforms[k].value = v; }

  /** loop: how long the loop really lasts. live: a picture that is playing. plain: drawn at many moments a frame, so without any memory. */
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number, loop: number, live: boolean, plain: boolean): THREE.Texture {
    const p = layer.params, playing = live && !plain, kept = this.keep(plain ? layer.id + '#plain' : layer.id), f = creatureFrame(p, localPhase, loop, plain ? undefined : kept.hold, playing);
    const soft = live ? Math.min(1, INK_ROWS / height) : 1, w = Math.max(1, Math.round(width * soft)), h = Math.max(1, Math.round(height * soft)), { transform } = layer;
    // While it plays, a slider or the sound is taken up by the next drawing. That is what holding a drawing means.
    const key = [w, h, f.drawing, layer.palette, transform.x, transform.y, transform.scale, transform.rotation, playing && p.motion > 0 ? '' : JSON.stringify([p, f.when, f.t])].join();
    if (kept.key === key) return kept.target.texture;
    kept.key = '';
    const P = build(f.id, f.body, f.t, f.shape, f.when), aspect = width / height, c = Math.cos(p.rotation) * p.scale, s = Math.sin(p.rotation) * p.scale;
    // From the frame to where things stand on the paper: two high, the middle at 0.
    this.from.set(2 * aspect * c, -2 * s, s - aspect * c, 2 * aspect * s, 2 * c, -aspect * s - c, 0, 0, 1).multiply(sourceViewMatrix(transform, aspect)); this.to.copy(this.from).invert();
    const [skin, light, inside, line, scribble, ground] = layer.palette.map(hex => { const v = new THREE.Color(hex).convertLinearToSRGB(); return new THREE.Vector3(v.r, v.g, v.b); });
    [ground, ground.clone().lerp(scribble, .3), scribble, skin, light, inside, line, line.clone().lerp(scribble, .3)].forEach((v, i) => this.colours[i].copy(v));
    const bh = Math.min(h, live ? BODY_ROWS : INK_ROWS), bw = Math.max(1, Math.round(bh * aspect)), L = loopBeats(p), box = new THREE.Vector4(...P.box);
    if (this.parts.width !== bw || this.parts.height !== bh) this.parts.setSize(bw, bh);
    if (kept.target.width !== w || kept.target.height !== h) kept.target.setSize(w, h);
    this.fill(this.body, { uFrom: this.from, uBox: box, uConeA: P.coneA, uConeB: P.coneB, uConeC: P.coneC, uEllA: P.ellA, uEllB: P.ellB, uEllC: P.ellC, uBoneA: P.boneA, uBoneB: P.boneB, uEye: P.eye, uHole: P.hole, uN: [P.nC, P.nE, P.nB, P.nY], uWeb: P.web, uTear: P.tear, uTearSeed: f.id % 50 });
    this.fill(this.ink, { uBody: this.parts.textures[0], uSkinMap: this.parts.textures[1], uFrom: this.from, uTo: this.to, uBox: box, uLook: P.look, uMark: P.mark, uMarks: p.critMarks, uFreq: P.freq, uInk: p.critInk, uDraw: f.when.n, uTime: f.phase, uGround: p.backgroundOpacity, uPaper: p.critPaper, uSeed: p.seed % 97, uSway: Math.min(.15, .009 * L) * Math.min(1, p.motion), uRounds: Math.max(1, Math.round(L * .16)), uCol: this.colours });
    const auto = renderer.autoClear, bound = renderer.getRenderTarget(); renderer.autoClear = false;
    try {
      this.sheet.material = this.body; renderer.setRenderTarget(this.parts); renderer.render(this.scene, this.camera);
      this.sheet.material = this.ink; renderer.setRenderTarget(kept.target); renderer.render(this.scene, this.camera);
      kept.key = key;
    } finally { renderer.autoClear = auto; renderer.setRenderTarget(bound); }
    return kept.target.texture;
  }
  /** Each layer keeps its last drawing. The one unused longest makes way. */
  private keep(id: string): Kept {
    let kept = this.kept.get(id);
    if (!kept) {
      if (this.kept.size >= 5) { const [old, k] = [...this.kept].sort((a, b) => a[1].seen - b[1].seen)[0]; k.target.dispose(); this.kept.delete(old); }
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.colorSpace = THREE.NoColorSpace; this.kept.set(id, kept = { target, key: '', seen: 0, hold: new CreatureHold() });
    }
    kept.seen = ++this.frame; return kept;
  }
  /** The kept drawings went with the graphics context. */
  resetGpuHistory(): void { for (const k of this.kept.values()) k.key = ''; }
  dispose(): void { this.parts.dispose(); for (const k of this.kept.values()) k.target.dispose(); this.kept.clear(); this.body.dispose(); this.ink.dispose(); this.sheet.geometry.dispose(); }
}

export const creatureGLSL = /* glsl */`
void main(){gl_FragColor=texture2D(uPatternTexture,vUv)*surfaceCoverage(sourceUV(vUv));}`;
