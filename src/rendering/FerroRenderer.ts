import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** How finely the liquid's skin is cut: per side of the ball's six faces, and per side of the flat grid the pool and tower use. */
const BALL = 170, SHEET = 420;

/**
 * The liquid's skin, shared by the shape and by the light on it. Slopes are worked out exactly along with the height, so
 * a pixel asks for the skin once and not three times.
 */
const skinGLSL = /* glsl */`
const float GOLD=1.61803398875,LENS=1.5;
// From p to the nearest of n evenly spread points on a ball (Keinert and others, Spherical Fibonacci Mapping, 2015).
vec3 ferroNearest(vec3 p,float n){
 float phi=atan(p.y,p.x),z=p.z,k=max(2.,floor(log(n*PI*sqrt(5.)*max(1.-z*z,1e-6))/log(GOLD*GOLD)));
 float fk=pow(GOLD,k)/sqrt(5.);vec2 f=vec2(floor(fk+.5),floor(fk*GOLD+.5));
 vec2 a=-2.*f/n,b=TAU*(fract((f+1.)*(GOLD-1.))-(GOLD-1.));
 mat2 back=mat2(a.y,-a.x,-b.y,b.x)/(b.x*a.y-b.y*a.x);vec2 cell=floor(back*vec2(phi,z-(1.-1./n)));float best=8.;vec3 to=vec3(0.);
 for(int s=0;s<4;s++){
  float c=dot(a,vec2(float(s&1),float(s>>1))+cell)+(1.-1./n);c=clamp(c,-1.,1.)*2.-c;
  float i=clamp(floor(n*.5-c*n*.5),0.,n-1.),t=TAU*fract(i*(GOLD-1.)),h=1.-(2.*i+1.)/n,r=sqrt(max(1.-h*h,0.));
  vec3 q=vec3(cos(t)*r,sin(t)*r,h)-p;float d=dot(q,q);if(d<best){best=d;to=q;}
 }return to;
}
// From the nearest middle of a honeycomb of cells one wide.
vec2 ferroHex(vec2 p){vec2 s=vec2(1.,1.7320508),a=p-s*floor(p/s+.5),b=p-s*.5-s*floor((p-s*.5)/s+.5);return dot(a,a)<dot(b,b)?a:b;}
// A cone with a tip just round enough to catch the light, running out flat before it meets the next. y: its slope.
vec2 ferroSpike(float d){float x=sqrt(d*d+.0014)/.53;if(x>=1.)return vec2(0.);float p=mix(1.25,3.6,uFerroSharp),f=pow(1.-x,p);return vec2(f,-p*f/(1.-x)*d/(x*.2809));}
float ferroBeat(float late){if(uFerroPulse<=0.)return 1.;float w=.5+.5*cos(TAU*(uFerroPulses*uTime-late));return mix(1.,.12+1.15*w*w*w,uFerroPulse*uMotion);}
vec3 ferroMagnet(int i){
 float k=float(i),a=TAU*(k/max(uFerroMagnets,1.)+uFerroOrbit*uTime),lean=.55+.35*sin(k*2.4+.6);
 return normalize(vec3(cos(a),sin(a+k*1.3)*lean,sin(a)));
}
// How strongly the magnets pull at a place, 0 to about 1 (w), and which way it grows (xyz).
vec4 ferroPull(vec3 q){
 float all=0.;vec3 grow=vec3(0.);int n=int(uFerroMagnets+.5);
 if(uFerroForm<.5){
  float w=.03+1.1*uFerroReach*uFerroReach;
  for(int i=0;i<n;i++){vec3 m=ferroMagnet(i);float g=exp(-(1.-dot(q,m))/w);all+=g;grow+=m*g/w;}
  grow-=q*dot(q,grow);
 }else if(uFerroForm<1.5){
  float r2=.05+2.4*uFerroReach*uFerroReach;
  for(int i=0;i<n;i++){vec3 m=ferroMagnet(i)*(n>1?1.05:.0);vec2 e=q.xz-vec2(m.x*1.25*min(1.,uAspect*.75),m.z*.8);float g=exp(-dot(e,e)/r2);all+=g;grow.xz-=2.*e/r2*g;}
 }else{
  // Up the tower the pull climbs in waves, one for each magnet.
  float a=TAU*(q.y*.5*float(n)-uFerroOrbit*uTime),w=.5+.5*cos(a);
  return vec4(0.,(1.-uFerroReach)*.65*2.*w*-.5*sin(a)*PI*float(n)*step(uFerroReach,1.),0.,mix(.35+.65*w*w,1.,min(uFerroReach,1.)))*ferroBeat(.35*q.y);
 }
 if(all>1.15){all=1.15;grow=vec3(0.);}
 return vec4(grow,all)*ferroBeat(uFerroForm<.5?.15*q.y:.12*length(q.xz));
}
// x: height, y: how far up a spike, z: how strongly spikes rise here. slope: how the height changes over the skin; on the tower, round it and up it.
vec3 ferroHeight(vec3 q,out vec3 slope){
 vec4 pull=ferroPull(q);float t=clamp((pull.w-.12)/.83,0.,1.),rise=t*t*(3.-2.*t),d;vec3 away;
 if(uFerroForm<.5){float n=floor(uFerroSpikes*uFerroSpikes*.32+12.),s=sqrt(14.5104/n);vec3 to=ferroNearest(q.xzy,n).xzy;d=length(to);away=-to/max(d,1e-5)/s;away-=q*dot(q,away);d/=s;}
 else if(uFerroForm<1.5){float k=uFerroSpikes*.2;vec2 o=ferroHex(q.xz*k);d=length(o);away=vec3(o.x,0.,o.y)/max(d,1e-5)*k;}
 else{float k=max(6.,floor(uFerroSpikes*.5+.5));vec2 o=ferroHex(vec2(q.x*k,(q.y*k*.42+q.x*3.-uFerroClimb*uTime)*1.7320508));d=length(o);away=vec3(o.x*k+o.y*5.1961524,o.y*k*.42*1.7320508,0.)/max(d,1e-5);}
 vec2 up=ferroSpike(d);
 float tall=mix(.75,1.1,uFerroSharp)*(uFerroForm<.5?5.2/uFerroSpikes+.16:uFerroForm<1.5?3.2/uFerroSpikes+.12:3.4/uFerroSpikes+.06),swell=uFerroForm<.5?.13:uFerroForm<1.5?.22:.04;
 slope=uFerroField*((up.x*tall+swell)*6.*t*(1.-t)/.83*pull.xyz+rise*tall*up.y*away);
 return vec3(uFerroField*rise*(up.x*tall+swell),up.x,rise);
}
float towerWide(float y){float t=y*.5+.5;return mix(.5,.012,pow(t,.7))+.16*exp(-t*7.);}
// The skin: where a place on it is, and which way it faces.
vec3 ferroSkin(vec3 q,out vec3 n,out vec3 at){
 vec3 s,h=ferroHeight(q,s);
 if(uFerroForm<.5){float r=.62+h.x;n=normalize(q*r-s);at=q*r;}
 else if(uFerroForm<1.5){n=normalize(vec3(-s.x,1.,-s.z));at=vec3(q.x,h.x-.35,q.z);}
 else{
  float t=TAU*q.x,w=towerWide(q.y),e=.003,dw=(towerWide(min(q.y+e,1.))-towerWide(max(q.y-e,-1.)))/(min(q.y+e,1.)-max(q.y-e,-1.)),k=.1+w*1.8,r=w+h.x*k;
  vec3 out_=vec3(cos(t),0.,sin(t)),side=vec3(-sin(t),0.,cos(t));
  n=normalize(out_-side*s.x*k/(TAU*r)-vec3(0.,1.,0.)*(dw*(1.+h.x*1.8)+s.y*k)/.92);at=out_*r+vec3(0.,q.y*.92,0.);
 }
 return h;
}
`;

/** Ferrofluid: black liquid metal drawn up into spikes by magnets, seen only by the coloured lights it mirrors. */
export class FerroRenderer {
  private readonly stage = new LightStage('ferro', { samples: 4, depth: true });
  private readonly ball = ballGeometry(BALL);
  private readonly sheet = sheetGeometry(SHEET);
  private readonly mesh: THREE.Mesh;
  constructor() {
    this.mesh = this.stage.add(this.ball, this.stage.material(skinGLSL + /* glsl */`
      centroid varying vec3 vRest,vAt;varying float vGone;
      void main(){
        vec3 q=position;
        if(uFerroForm>1.5)q=vec3(position.x*.5+.5,position.y,0.);else if(uFerroForm>.5)q=vec3(position.x*3.4,0.,position.z*3.);
        vec3 n,at;ferroSkin(q,n,at);vRest=q;
        float a=TAU*uFerroTurn*uTime;if(uFerroForm<1.5&&uFerroForm>.5)a=0.;
        at.xz=turn2(a)*at.xz;vAt=at;
        float up=uFerroTilt*1.45;vec3 p=at;p.yz=mat2(cos(up),sin(up),-sin(up),cos(up))*p.yz;
        vGone=uFerroNear-p.z;gl_Position=stagePlace(vec3(p.xy,vGone),LENS);
      }`, skinGLSL + /* glsl */`
      centroid varying vec3 vRest,vAt;varying float vGone;
      // A dark room with tall coloured lamps standing round it and one wide soft light overhead.
      vec3 room(vec3 r,float soft){
        float round_=atan(r.z,r.x)/TAU-uFerroLamps*uTime,n=5.,x=round_*n,i=floor(x+.5),off=(x-i)/n*TAU*sqrt(max(1.-r.y*r.y,.02));i=mod(i,n);
        float wide=.10+.05*hash1(i+3.),s=.02+soft,strip=(smoothstep(wide+s,wide-s,abs(off)))*smoothstep(-.5-s,-.2+s,r.y)*smoothstep(.95+s,.55-s,r.y);
        float heart=smoothstep(wide*.55+s,wide*.2-s,abs(off));
        vec3 c=mix(hue5(i*.2*uFerroHues+.02-uFerroCycle*uTime),vec3(1.),.35*heart)*strip*(2.6+4.5*heart);
        float top=smoothstep(.80-s,.93+s,r.y)*(.35+.65*smoothstep(-.6,.6,r.x+.4*r.z));
        c+=mix(hue5(.1*uFerroHues-uFerroCycle*uTime),vec3(1.),.12)*top*1.5;
        return c+hue5(.55*uFerroHues-uFerroCycle*uTime)*(.03+.12*exp(-pow((r.y+.12)*5.,2.)));
      }
      void main(){
        vec3 n,at;vec3 h=ferroSkin(uFerroForm<.5?normalize(vRest):vRest,n,at);
        float a=uFerroForm>.5&&uFerroForm<1.5?0.:TAU*uFerroTurn*uTime;n.xz=turn2(a)*n.xz;
        float up=uFerroTilt*1.45;vec3 eye=vec3(0.,sin(up),cos(up))*uFerroNear,v=normalize(eye-vAt);
        // The mesh is coarser than the skin, so right at an outline a pixel can face away: turn it side-on, and let the edge light die before the last pixel.
        float turned=dot(n,v);if(turned<0.)n=normalize(n-v*turned);
        float facing=clamp(turned,0.,1.),soft=clamp(.02+stagePixel(vGone,LENS)*(1.+h.z*uFerroSpikes*2.2),.02,.6);vec3 r=reflect(-v,n);soft=min(max(soft,length(fwidth(r))*.7),.8);
        float edge=pow(1.-facing,4.)*smoothstep(.0,.30,facing),deep=mix(1.,.16+.84*sqrt(h.y),h.z);
        vec3 c=room(r,soft)*(.42+.9*edge)*deep*(.12+.88*smoothstep(.02,.24,facing));
        if(uFerroOil>0.){float film=.5+.5*cos(TAU*(facing*1.6+h.y*.8));c+=hue5(facing*1.1+h.y*.35-uFerroCycle*uTime)*film*uFerroOil*(.12+.5*edge)*deep;}
        // Heat from the roots of the spikes.
        if(uFerroHeat>0.){float low=1.-h.y;c+=hue5(.2*pow(low,24.)-uFerroCycle*uTime)*uFerroHeat*h.z*(.25*pow(low,3.)+.5*pow(low,9.)+1.1*pow(low,40.));}
        float fade=1.;
        // Still liquid lies in the dark, or the pool would mirror one whole lamp.
        if(uFerroForm>1.5)fade=smoothstep(-1.,-.62,vRest.y);else if(uFerroForm>.5){vec2 q=vRest.xz*vec2(.5,.62);fade=exp(-dot(q,q)*.75);c*=smoothstep(.06,.7,h.z);}
        gl_FragColor=vec4(c*uFerroLight*fade,fade);
      }`, {}, { side: THREE.DoubleSide, blending: THREE.NoBlending }));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    this.mesh.geometry = layer.params.ferroForm < .5 ? this.ball : this.sheet;
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); this.ball.dispose(); this.sheet.dispose(); }
}

/** A cube's faces blown up into a ball, so its corners are no denser than its middle. */
function ballGeometry(n: number): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = [], bend = (v: number) => Math.tan((v * 2 - 1) * Math.PI / 4);
  for (let f = 0; f < 6; f++) {
    const start = at.length / 3, side = f % 2 ? -1 : 1;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = bend(i / n), b = bend(j / n), l = Math.hypot(a, b, 1), p = [side / l, a / l, b / l], turn = f >> 1;
      at.push(p[(3 - turn) % 3], p[(4 - turn) % 3], p[(5 - turn) % 3]);
    }
    quads(index, n, start);
  }
  return mesh(at, index);
}
/** x from -1 to 1 and z from -1 to 1 for the pool. The tower reads the same grid as once round and bottom to top. */
function sheetGeometry(n: number): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) at.push(i / n * 2 - 1, j / n * 2 - 1, j / n * 2 - 1);
  quads(index, n, 0);
  return mesh(at, index);
}
function quads(index: number[], n: number, start: number): void {
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = start + j * (n + 1) + i, b = a + n + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
}
function mesh(at: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return g;
}

export const ferroGLSL = lightOutGLSL + /* glsl */`
void main(){
 vec2 p=spin(uRotation)*((sourceUV(vUv)-.5)*vec2(uAspect,1.))*uScale;float time=uMotion>0.?uPhase/TAU:0.;vec4 s=texture2D(uPatternTexture,vUv);
 // A soft light on the wall behind, so the black liquid has an outline.
 vec2 q=p-vec2(0.,uFerroForm>.5&&uFerroForm<1.5?.32:0.);float r=length(q*vec2(.8,1.));
 vec3 wall=(hue5(.4*uFerroHues-uFerroCycle*time)*exp(-r*r*5.5)*.55+hue5(.62*uFerroHues-uFerroCycle*time)*exp(-r*r*2.4)*.08)*uFerroWall;
 outputLight(s.rgb+wall*(1.-clamp(s.a,0.,1.)));
}`;
