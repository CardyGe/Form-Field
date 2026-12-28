import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** The most of each part one animal has. Fewer are drawn by folding the rest away. */
export const MOST_TENTACLES = 72, MOST_ARMS = 8;

/** Medusa: glowing jellyfish. The bell is a thin lit skin, seen front and back at once; everything that hangs from it repeats what the bell did a moment ago. */
export class MedusaRenderer {
  private readonly stage = new LightStage('medusa', { samples: 4 });
  private readonly geometry = animal();
  constructor() {
    this.stage.add(this.geometry, this.stage.material(/* glsl */`
      in vec4 aPart;
      out vec3 vNormal,vAt;out vec4 vSkin;flat out vec4 vOwn;out float vFade;
      const float LENS=1.8;
      // One stroke: a quick squeeze and a slow opening.
      float stroke(float x){float f=fract(x);return f<.28?smoothstep(0.,.28,f):1.-smoothstep(.28,1.,f);}
      float beat(float t,float own){return uMedusaPulses*t+own;}
      float squeeze(float t,float own,float s){return stroke(beat(t,own)-.13*s)*uMedusaPulse*uMotion;}
      // The bell's skin: a goes round it once, s runs from the crown to the rim.
      vec3 bell(float a,float s,float t,float own,float inner){
        float k=squeeze(t,own,s),bend=s*mix(1.45,1.95,uMedusaBell),r=sin(bend)*(1.-.40*k*s*s),y=cos(bend)*mix(.55,1.05,uMedusaBell)*(1.+.20*k);
        float lobes=floor(uMedusaFrill+.5),rim=smoothstep(.72,1.,s);
        r*=1.+rim*.055*cos(a*lobes)*(1.-.5*k);y-=rim*.06*abs(sin(a*lobes*.5))*(1.+k);
        r*=1.+.025*sin(a*2.+TAU*t+own*9.)*s+.018*sin(a*3.-TAU*2.*t+own*5.)*s;
        r*=mix(1.,.80-.10*k,inner);y=mix(y,y*.72-.05,inner);
        return vec3(cos(a)*r,y,sin(a)*r)*.30;
      }
      // Where the animal is, and how it leans: hanging parts ask for an earlier moment.
      vec3 path(float t,vec3 r){
        float a=TAU*t;return vec3(.055*sin(a+r.x*TAU)+.03*sin(2.*a+r.y*TAU),.05*sin(TAU*(beat(t,r.x)-.35))*uMedusaPulse/max(1.,uMedusaPulses*.25)+.03*sin(a+r.z*TAU),.05*cos(a+r.y*TAU))*uMedusaSway*uMotion;
      }
      mat2 lean(float t,vec3 r){return turn2((.20*sin(TAU*t+r.y*TAU)+.10*sin(TAU*2.*t+r.z*TAU))*uMedusaSway*uMotion+(r.x-.5)*.5*step(1.5,uMedusaCount));}
      void main(){
        float me=float(gl_InstanceID);vec3 r=hash3(me*7.+3.),r2=hash3(me*7.+4.);bool alone=uMedusaCount<1.5;
        float t=uTime,own=alone?0.:r.x,u=aPart.y,v=aPart.z,part=aPart.x,which=aPart.w,a=TAU*u;
        vec3 p,n=vec3(0.,0.,1.);vec4 skin=vec4(part,u,v,which);float shine=1.;
        // The camera's own right, before the view is tilted, keeps every ribbon facing you.
        float yaw=TAU*uMedusaTurn*t+(alone?.3:r2.x*TAU),up=uMedusaTilt*1.35;
        if(part<1.5){
          float s=v;p=bell(a,s,t,own,part);const float e=.01;
          vec3 da=bell(a+e,s,t,own,part)-p,ds=bell(a,s+(s>.5?-e:e),t,own,part)-p;n=cross(da,ds)*(s>.5?1.:-1.);if(length(n)<1e-9)n=vec3(0.,1.,0.);n=normalize(n);
          p.xy=lean(t,r)*p.xy;n.xy=lean(t,r)*n.xy;p+=path(t,r);p.xz=turn2(yaw)*p.xz;n.xz=turn2(yaw)*n.xz;
        }else{
          bool arm=part<2.5;float many=arm?uMedusaArms:uMedusaTentacles;
          if(which>=many-.01){gl_Position=vec4(2.,2.,2.,1.);return;}
          float seat=TAU*(which+(arm?.5:.35*hash1(which+90.)))/max(1.,arm?floor(many+.5):floor(many+.5)),h=hash1(which+me*100.+20.),h2=hash1(which+me*100.+320.);
          float reach_=uMedusaLength*(arm?.62:.75+.6*h),l=v*reach_,then=t-l*.11*max(uMotion,.0001);
          float k=squeeze(then,own,1.);
          vec3 root=arm?vec3(cos(seat)*.045,.075,sin(seat)*.045):bell(seat,.97,then,own,0.);
          // It hangs down, drawn in towards the wake, and repeats the animal's path a little later the further down it is.
          vec3 wave=vec3(sin(l*(9.+3.*h)-TAU*beat(t,own)+h*TAU),0.,cos(l*(8.+4.*h2)-TAU*beat(t,own)+h2*TAU))*(arm?.022:.030)*smoothstep(0.,.5,l)*(1.+l)*uMedusaSway;
          wave+=vec3(sin(l*3.7+TAU*t+h*TAU),0.,cos(l*3.1-TAU*t+h2*TAU))*.05*l*uMedusaSway;
          p=vec3(root.x*mix(1.,arm?1.8:.55,smoothstep(0.,1.2,l)),root.y-l*(1.-.10*k),root.z*mix(1.,arm?1.8:.55,smoothstep(0.,1.2,l)))+wave;
          p.xy=lean(then,r)*p.xy;p+=path(then,r);p.xz=turn2(yaw)*p.xz;
        }
        // Where each one swims.
        float size=uMedusaSize;vec3 home=vec3(0.,.17,0.);vFade=1.;
        if(!alone){
          float deep=pow(r2.y,1.3)*2.6,x=(fract(me*.7548777+.32+.12*r2.z)*2.-1.)*.62*uAspect*uScale*(1.+deep/3.);size*=mix(.40,.72,r.z);
          float tall=(1.7+uMedusaLength*size*1.5)*(1.+deep/2.6)*uScale,go=fract(me*.5698403+.45+.2*r2.z+uMedusaRise*t*floor(1.+1.99*step(.5,r.y)*step(1.5,abs(uMedusaRise))));
          home=vec3(x,(go-.5)*tall+.2,-deep);vFade=exp(-deep*.42);
        }
        p=p*size+home;p.yz=mat2(cos(up),sin(up),-sin(up),cos(up))*p.yz;n.yz=mat2(cos(up),sin(up),-sin(up),cos(up))*n.yz;
        float z=2.2-p.z;
        if(part>1.5&&part<2.5){
          // An arm is a strip of lace turned to face you; its frills are drawn in the light on it.
          p.x+=(u*2.-1.)*size*.085*(.35+.65*smoothstep(0.,.12,v))*(1.-.55*v);
        }
        if(part>2.5){
          // A thread is a ribbon turned to face you, never thinner than a pixel; under that it gives up light instead.
          float px=stagePixel(z,LENS),want=.0034*size*(1.-.75*v)*(.6+.8*fract(which*.618)),w=max(want,px*.8);shine=want/w;p.x+=(u*2.-1.)*w*1.6;
        }
        vNormal=n;vAt=vec3(p.xy,z);vSkin=skin;vOwn=vec4(own,r.y,squeeze(t,own,.6),shine);
        gl_Position=stagePlace(vec3(p.xy,z),LENS);
      }`, /* glsl */`
      in vec3 vNormal,vAt;in vec4 vSkin;flat in vec4 vOwn;in float vFade;
      float vein(float x,float w){float d=abs(fract(x)-.5)*2.;d=1.-d;float f=max(fwidth(x)*2.,1e-4);return exp(-d*d/(w*w+f*f))*w/sqrt(w*w+f*f);}
      void main(){
        float part=vSkin.x,u=vSkin.y,v=vSkin.z,own=vOwn.y*uMedusaHues-uMedusaCycle*uTime,lit=1.+1.1*vOwn.z;vec3 c;
        // Sparks of light that run out from the crown and down every thread.
        float down=part<1.5?v*.35:.35+v*uMedusaLength,run=.5+.5*cos(TAU*(down*1.3-uMedusaSparks*uTime+vOwn.x)),spark=uMedusaSpark*pow(run,9.);
        if(part<1.5){
          float facing=abs(dot(normalize(vNormal),normalize(vec3(-vAt.x,-vAt.y,vAt.z)))),edge=pow(1.-facing,2.4),lobes=floor(uMedusaFrill+.5);
          float canal=vein(u*lobes,.07)*smoothstep(.12,.45,v)+vein(u*lobes*2.+.5,.05)*.7*smoothstep(.5,.75,v)+vein(u*lobes*4.,.05)*.5*smoothstep(.72,.9,v);
          float rim=smoothstep(.90,.985,v),crown=exp(-v*v*26.);
          // Four horseshoes of light under the crown.
          float quarter=abs(fract(u*4.)-.5)*TAU/4.;vec2 leaf=vec2(cos(quarter)*v,sin(quarter)*v)-vec2(.27,0.);float shoe=exp(-pow((length(leaf*vec2(1.,1.15))-.115)/.026,2.))*smoothstep(-.02,.05,leaf.x+.085);
          float fibre=ringNoise(vec2(u*lobes*8.,v*5.),lobes*8.),speck=ringNoise(vec2(u*lobes*14.,v*70.),lobes*14.);
          float skin_=(.030+.60*edge)*(.62+.76*fibre)+.10*pow(speck,7.)*smoothstep(.1,.4,v);
          if(part<.5)c=hue5(.05+v*.33*uMedusaHues+own)*(skin_+canal*.30*uMedusaVeins+rim*.55)+hue5(.12+own)*crown*.14;
          else c=hue5(.42*uMedusaHues+v*.2+own)*((.03+.32*edge)*(.4+1.2*fibre)*(1.-.75*smoothstep(.7,1.,v))+canal*.14*uMedusaVeins)+hue5(.62*uMedusaHues+own)*shoe*1.1*uMedusaHeart;
          c*=lit;c+=hue5(.8*uMedusaHues+own)*spark*(.10+canal*.9+rim*1.4);
        }else if(part<2.5){
          // Three folds of lace lie over each other. Each runs out to its own ragged hem, which holds most of the light.
          float across=u*2.-1.,far=v*uMedusaLength*.62,lace=0.,hem=0.,seed_=vSkin.w*37.+floor(vOwn.y*91.);
          for(int i=0;i<3;i++){
            float k=float(i),middle=(ringNoise(vec2(far*(5.+3.*k)+k*17.+seed_,1.),4096.)-.5)*.7,
              left=.16+.55*ringNoise(vec2(far*(15.+9.*k)+k*31.+seed_,3.+sin(TAU*uTime)*.6),4096.),right=.16+.55*ringNoise(vec2(far*(17.+8.*k)+k*53.+seed_,7.+cos(TAU*uTime)*.6),4096.);
            float x=across-middle,inside=x<0.?-x/left:x/right,soft=max(fwidth(inside)*1.5,.06);
            float on=smoothstep(1.+soft,1.-soft,inside);lace+=on*(.10+.20*pow(ringNoise(vec2(x*16.+k*9.+20.,far*7.+seed_),4096.),2.));hem+=on*pow(min(inside,1.),6.);
          }
          float thin=pow(max(1.-v,0.),.6)*smoothstep(0.,.10,v);
          c=hue5(.30*uMedusaHues+v*.25+own)*(lace*.75+hem*.34)*thin*lit;
          c+=hue5(.8*uMedusaHues+own)*spark*(lace*.6+hem*.9)*thin;
        }else{
          float across=u*2.-1.,round_=exp(-across*across*2.2);c=hue5(.10+v*.45*uMedusaHues+own)*(.42*pow(1.-v,.7)+.05)*smoothstep(0.,.05,v)*round_*lit*vOwn.w;
          c+=hue5(.8*uMedusaHues+own)*spark*2.6*round_*vOwn.w*(1.-v*.6);
        }
        gl_FragColor=vec4(c*uMedusaGlow*vFade,1.);
      }`));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    this.geometry.instanceCount = Math.max(1, Math.round(layer.params.medusaCount));
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); }
}

/** One animal: two skins, its arms and its threads. aPart: which part, across or round, along, and which one of its kind. */
function animal(): THREE.InstancedBufferGeometry {
  const part: number[] = [], index: number[] = [];
  const sheet = (kind: number, across: number, along: number, which: number) => {
    const start = part.length / 4;
    for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) part.push(kind, i / across, j / along, which);
    for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) { const a = start + j * (across + 1) + i, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  sheet(0, 192, 56, 0); sheet(1, 144, 40, 0);
  for (let i = 0; i < MOST_ARMS; i++) sheet(2, 2, 96, i);
  for (let i = 0; i < MOST_TENTACLES; i++) sheet(3, 2, 72, i);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(part.length / 4 * 3), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return g;
}

export const medusaGLSL = lightOutGLSL + /* glsl */`
void main(){
 vec2 p=spin(uRotation)*((sourceUV(vUv)-.5)*vec2(uAspect,1.))*uScale;float time=uMotion>0.?uPhase/TAU:0.;vec3 light=texture2D(uPatternTexture,vUv).rgb;
 if(uMedusaWater>0.){
  // Sun from far above, broken by the surface into slow shafts, and specks drifting in it.
  vec2 from=vec2(-.35,1.25),d=p-from;float a=atan(d.x,-d.y),far=length(d);
  float shaft=wrapNoise(vec2(a*7.+40.+4.*time,1.),vec2(4.,64.))*wrapNoise(vec2(a*15.+80.-8.*time,7.),vec2(8.,64.))+.5*wrapNoise(vec2(a*31.+90.+8.*time,3.),vec2(8.,64.))*wrapNoise(vec2(a*11.+40.,9.),vec2(4096.));
  float high=clamp(p.y*.8+.55,0.,1.2);
  vec3 deep=hue5(-.12*uMedusaHues-uMedusaCycle*time);light+=deep*((.03+.62*pow(shaft,2.))*pow(high,2.2)*exp(-far*.35)+.012)*uMedusaWater*.5;
  float px=length(fwidth(p));
  for(int i=0;i<3;i++){
   float k=7.+6.*float(i);vec2 q=p*k+float(i)*13.7,cell=floor(q),h=hash22(cell+float(i)*31.);if(h.x<.45)continue;
   // Each speck goes round its own small closed path, so the loop has no seam.
   float turn=TAU*(time*(h.y<.5?1.:-1.)+h.x*5.);vec2 o=fract(q)-.5-.22*(hash22(cell+float(i)*77.)-.5)-.22*vec2(cos(turn),sin(turn));float r=.012+.05*h.y*h.y*h.y,w=max(r,px*k);light+=deep*exp(-dot(o,o)/(w*w))*r*r/(w*w)*(.05+.35*h.y*h.y)*uMedusaWater*(.3+high);
  }
 }
 outputLight(light);
}`;
