import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** The most of each part one animal has. Fewer are drawn by folding the rest away. */
export const MOST_TENTACLES = 72, MOST_ARMS = 8;

/** Skin over what is behind it: light adds, and thick parts hide. */
const OVER = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide } as const;

/**
 * Medusa: jellyfish as living glass. Every part is a thin skin: seen edge on there is more of it to look through, so it thickens and glows at its folds.
 * Parts are drawn back to front: the far wall of the bell, the arms, the threads, then the near wall. Everything that hangs repeats what the bell did a moment ago.
 */
export class MedusaRenderer {
  private readonly stage = new LightStage('medusa', { samples: 4 });
  private readonly geometry = animal();
  constructor() {
    this.stage.add(this.geometry, this.stage.material(/* glsl */`
      in vec4 aPart;
      centroid out vec3 vNormal,vAt,vLamp;centroid out vec4 vSkin;flat out vec4 vOwn;flat out float vFade;
      const float LENS=1.8;
      // One stroke: a quick squeeze and a slow opening.
      float stroke(float x){float f=fract(x);return f<.28?smoothstep(0.,.28,f):1.-smoothstep(.28,1.,f);}
      float beat(float t,float own){return uMedusaPulses*t+own;}
      float squeeze(float t,float own,float s){return stroke(beat(t,own)-.13*s)*uMedusaPulse*uMotion;}
      // The bell's skin: a goes round it once, s runs from the crown to the rim.
      vec3 bell(float a,float s,float t,float own){
        float k=squeeze(t,own,s),bend=s*mix(1.35,1.92,uMedusaBell),r=sin(bend)*(1.-.40*k*s*s),y=cos(bend)*mix(.50,1.08,uMedusaBell)*(1.+.20*k);
        float lobes=floor(uMedusaFrill+.5),low=smoothstep(.35,.95,s),rim=smoothstep(.80,1.,s);
        // Pleats gather towards the rim, deeper as the bell squeezes; the hem hangs in scallops and turns out a little.
        r*=1.+low*(.022+.035*k)*cos(a*lobes)+low*.010*cos(a*lobes*2.+1.3);
        r+=rim*rim*(.07-.10*k)*(.6+.4*sin(a*5.+TAU*t+own*7.));y-=rim*(.075*sqrt(abs(sin(a*lobes*.5)))+.025*sin(a*3.+TAU*t+own*4.));
        r*=1.+.030*sin(a*2.+TAU*t+own*9.)*s+.020*sin(a*3.-TAU*2.*t+own*5.)*s;
        return vec3(cos(a)*r,y,sin(a)*r)*.30;
      }
      // Where the animal is, and how it leans: hanging parts ask for an earlier moment.
      vec3 path(float t,vec3 r){
        float a=TAU*t;return vec3(.055*sin(a+r.x*TAU)+.03*sin(2.*a+r.y*TAU),.05*sin(TAU*(beat(t,r.x)-.35))*uMedusaPulse/max(1.,uMedusaPulses*.25)+.03*sin(a+r.z*TAU),.05*cos(a+r.y*TAU))*uMedusaSway*uMotion;
      }
      mat2 lean(float t,vec3 r){return turn2((.16*sin(TAU*t+r.y*TAU)+.08*sin(TAU*2.*t+r.z*TAU))*uMedusaSway*uMotion+(r.x-.5)*.9*step(1.5,uMedusaCount));}
      // Something that hangs from a place on the body, l down from it.
      vec3 hang(vec3 root,float l,float t,float own,vec3 r,float h,float h2,float loose,float draw_){
        float then=t-l*.11*max(uMotion,.0001),k=squeeze(then,own,1.),b=beat(t,own);
        vec3 wave=vec3(sin(l*(5.+2.*h)-TAU*b+h*TAU),0.,cos(l*(4.6+2.*h2)-TAU*b+h2*TAU))*.024*loose*smoothstep(0.,.6,l)*(1.+l)*uMedusaSway;
        wave+=vec3(sin(l*2.3+TAU*t+h*2.),0.,cos(l*1.9-TAU*t+h2*3.))*.085*loose*l*uMedusaSway;
        // The current carries every tail the same way, the lighter ones further.
        float away=(r.z-.2)*2.6;wave+=vec3(cos(away),0.,sin(away))*l*l*(.10+.10*h)*(.4+.6*loose)*uMedusaSway;
        float in_=mix(1.,draw_,smoothstep(0.,1.1,l));vec3 p=vec3(root.x*in_,root.y-l*(1.-.10*k),root.z*in_)+wave;
        p.xy=lean(then,r)*p.xy;return p+path(then,r);
      }
      // An arm is a long ribbon that twists as it falls. Its hem is far longer than its middle, so it has to ruffle.
      vec3 frill(float x,float v,float which,float many,float t,float own,vec3 r){
        float h=hash1(which+20.),h2=hash1(which+320.),long_=uMedusaLength*(.62+.30*h),l=v*long_,seat=TAU*(which+.5*h2)/many;
        float w=.078*(.45+.55*smoothstep(0.,.10,v))*pow(1.-v*.97,.85)*(.55+.9*ringNoise(vec2(v*9.+which*13.,2.),4096.)),turn_=seat+l*(1.6+1.6*h)+.5*sin(TAU*t+h*TAU+l*3.);
        float side=x<0.?0.:2.1,n=floor(34.+16.*uMedusaLength),e=abs(x),f1=TAU*(v*n*(.55+.06*h)-t*2.)+side+h*9.,f2=TAU*(v*n*(1.27+.1*h2)-t*3.)+side*2.+h2*9.;
        float big=.15+2.0*pow(ringNoise(vec2(v*n*.19+h*30.,side),4096.),1.4),wave1=long_/(n*.6),wave2=long_/(n*1.3),pinch=pow(1.-v*.97,1.1);f1+=.9*sin(TAU*(v*n*.17-t)+h*5.);
        float fold=(e*e*wave1*.42*sin(f1)+e*e*e*wave2*.40*sin(f2+.7*sin(f1)))*big*pinch;
        // Folds lean over their own feet, so seen from the side a hem is loops and not teeth.
        float over_=(e*e*wave1*.17*sin(2.*f1)+e*e*e*wave2*.16*sin(2.*f2+1.4*sin(f1)))*big*pinch;
        vec3 c=hang(vec3(cos(seat)*.026,.085,sin(seat)*.026),l,t,own,r,h,h2,1.25,5.),out_=vec3(cos(turn_),0.,sin(turn_)),across=vec3(-sin(turn_),0.,cos(turn_));
        return c+out_*x*w*(1.-.10*e*e*sin(f2))+across*fold+vec3(0.,over_,0.);
      }
      void main(){
        float me=float(gl_InstanceID);vec3 r=hash3(me*7.+3.),r2=hash3(me*7.+4.);bool alone=uMedusaCount<1.5;
        float t=uTime,own=alone?0.:r.x,u=aPart.y,v=aPart.z,part=aPart.x,which=aPart.w,a=TAU*u,shine=1.;
        vec3 p,n=vec3(0.,0.,1.),ahead=vec3(0.);bool skin=part<.5||part>2.5;
        float yaw=TAU*uMedusaTurn*t+(alone?.3:r2.x*TAU),up=uMedusaTilt*1.35;
        if(skin){
          float s=v;p=bell(a,s,t,own);const float e=.006;
          vec3 da=bell(a+e,s,t,own)-p,ds=bell(a,s+(s>.5?-e:e),t,own)-p;n=cross(da,ds);if(length(n)<1e-10||s<.004)n=vec3(0.,1.,0.);n=normalize(n);if(dot(n,p-vec3(0.,-.03,0.))<0.)n=-n;
          p.xy=lean(t,r)*p.xy;n.xy=lean(t,r)*n.xy;p+=path(t,r);
        }else if(part<1.5){
          float many=floor(uMedusaArms+.5);if(which>=many-.01){gl_Position=vec4(2.,2.,2.,1.);return;}
          float x=u*2.-1.,sx=x>0.?-.05:.05,sv=v>.5?-.0008:.0008;p=frill(x,v,which,many,t,own,r);
          n=cross(frill(x+sx,v,which,many,t,own,r)-p,frill(x,v+sv,which,many,t,own,r)-p)*sign(sx*sv);n=length(n)<1e-12?vec3(0.,0.,1.):normalize(n);
        }else{
          float many=floor(uMedusaTentacles+.5);if(which>=many-.01){gl_Position=vec4(2.,2.,2.,1.);return;}
          float h=hash1(which+me*100.+20.),h2=hash1(which+me*100.+320.),seat=TAU*(which+.35*h2)/max(1.,many),l=v*uMedusaLength*(.75+.75*h*h),then=t-l*.11*max(uMotion,.0001);
          p=hang(bell(seat,.985,then,own),l,t,own,r,h,h2,1.,.6);float e=v>.5?-.01:.01,l2=(v+e)*uMedusaLength*(.75+.75*h*h);
          ahead=(hang(bell(seat,.985,t-l2*.11*max(uMotion,.0001),own),l2,t,own,r,h,h2,1.,.6)-p)*sign(e);
        }
        p.xz=turn2(yaw)*p.xz;n.xz=turn2(yaw)*n.xz;ahead.xz=turn2(yaw)*ahead.xz;
        // The lamp inside the body, just under the crown.
        vec3 lamp=vec3(0.,.10,0.);lamp.xy=lean(t,r)*lamp.xy;lamp+=path(t,r);lamp.xz=turn2(yaw)*lamp.xz;
        // Where each one swims. The furthest is drawn first.
        float size=uMedusaSize;vec3 home=vec3(0.,.17,0.);vFade=1.;
        if(!alone){
          float deep=pow((uMedusaCount-1.-me+.6*r2.y)/uMedusaCount,1.2)*3.2,x=(fract(me*.7548777+.32+.12*r2.z)*2.-1.)*.62*uAspect*uScale*(1.+deep/3.);size*=mix(.55,.85,r.z);
          float tall=(1.7+uMedusaLength*size*1.5)*(1.+deep/2.6)*uScale,go=fract(me*.5698403+.45+.2*r2.z+uMedusaRise*t*floor(1.+1.99*step(.5,r.y)*step(1.5,abs(uMedusaRise))));
          home=vec3(x,(go-.5)*tall+.2,-deep);vFade=exp(-deep*.50);
        }
        mat2 view=mat2(cos(up),sin(up),-sin(up),cos(up));p=p*size+home;lamp=lamp*size+home;p.yz=view*p.yz;n.yz=view*n.yz;lamp.yz=view*lamp.yz;ahead.yz=view*ahead.yz;
        float z=2.2-p.z;
        if(part>1.5&&part<2.5){
          // A thread is a ribbon turned to face you, never thinner than a pixel; under that it gives up light instead.
          vec2 way=ahead.xy*z+p.xy*ahead.z;float l=length(way);way=l>1e-7?way/l:vec2(0.,1.);
          float px=stagePixel(z,LENS),want=.0015*size*pow(1.-.96*v,.7)*(.35+1.1*fract(which*.618)*fract(which*.618)),w=max(want,px*.75);shine=want/w;p.xy+=vec2(-way.y,way.x)*(u*2.-1.)*w*1.6;
        }
        vNormal=n;vAt=vec3(p.xy,z);vLamp=(p-lamp)/size;vSkin=vec4(part,u,v,which);vOwn=vec4(own,alone?0.:(r.y-.5)*.6,squeeze(t,own,.6),shine);
        gl_Position=stagePlace(vec3(p.xy,z),LENS);
      }`, /* glsl */`
      centroid in vec3 vNormal,vAt,vLamp;centroid in vec4 vSkin;flat in vec4 vOwn;flat in float vFade;
      float line(float x,float w){float d=1.-abs(fract(x)-.5)*2.,f=max(fwidth(x)*2.,1e-4);return exp(-d*d/(w*w+f*f))*w/sqrt(w*w+f*f);}
      vec3 pale(vec3 c,float k){return mix(c,vec3(light3(c)),k);}
      void main(){
        float part=vSkin.x,u=vSkin.y,v=vSkin.z,own=vOwn.y*uMedusaHues-uMedusaCycle*uTime,lit=1.+.8*vOwn.z,H=uMedusaHues;vec3 c;float cover;
        vec3 eye=normalize(vec3(-vAt.xy,vAt.z)),n=normalize(vNormal);float face=dot(n,eye),thin=abs(face);if(face<0.)n=-n;
        // The sun stands high behind, to the left. A lamp in the body lights every skin from inside.
        const vec3 SUN=vec3(-.42,.80,-.43),KEY=vec3(-.45,.72,.53);
        float inside=uMedusaHeart/(1.+dot(vLamp,vLamp)*70.);vec3 warm=hue5(.6*H+own);
        // Light that runs out from the crown and down every thread.
        float bellish=part<.5||part>2.5?1.:0.,down=bellish>.5?v*.35:.35+v*uMedusaLength,spark=uMedusaSpark*pow(.5+.5*cos(TAU*(down*1.3-uMedusaSparks*uTime+vOwn.x)),9.);
        if(bellish>.5){
          // The far wall is drawn first and the near wall last.
          float wall=smoothstep(0.,.05,part<.5?-face:face);if(wall<=0.)discard;
          float lobes=floor(uMedusaFrill+.5),q=u*lobes,low=smoothstep(.30,.9,v);
          float fibre=ringNoise(vec2(q*12.,v*3.),lobes*12.)*.6+ringNoise(vec2(q*29.,v*7.),lobes*29.)*.4,cloud=ringNoise(vec2(q*1.,v*4.+own*9.),lobes);
          // Coloured rays widen from the crown to the rim, as on a sea nettle, with a bright canal down each.
          float wander=(cloud-.5)*.35*v,own_=hash1(floor(q)+floor(vOwn.y*97.)),ray=smoothstep(.75,.15,abs(fract(q+wander)-.5)*2./(.30+.70*v))*smoothstep(.10,.32,v)*(.5+own_*.8),canal=(line(q+wander,.035)*smoothstep(.12,.5,v)+.5*line(q*2.+.5+wander,.04)*smoothstep(.5,.75,v)+.4*line(q*4.+wander*2.,.05)*smoothstep(.74,.92,v))*(.35+1.1*ringNoise(vec2(q*2.,v*9.+4.),lobes*2.));
          float hem=smoothstep(.955,.995,v),band=smoothstep(.86,.93,v)*(1.-hem);
          float freckle=smoothstep(.74,.92,ringNoise(vec2(q*9.,v*46.),lobes*9.))*smoothstep(.10,.3,v)*(1.-hem);
          float tau=(.020+.06*exp(-v*v*14.)+.10*ray*uMedusaVeins+.07*cloud*cloud+.05*band+.26*hem+.10*freckle)*(.15+1.9*fibre*fibre*1.4)/(thin+.09);if(part>2.5)tau*=.72;
          cover=1.-exp(-tau*1.5);
          float back=.10+.90*pow(clamp(dot(n,SUN)*-.5+.5,0.,1.),2.),front=pow(max(dot(n,KEY),0.),1.6);
          vec3 body=hue5(.04+v*.16*H+own),deepc=hue5(.30*H+own);
          // More skin to look through takes more of the pale light and leaves the deeper colour.
          vec3 tone=mix(body,deepc,clamp(ray*.8*uMedusaVeins,0.,1.));tone=pow(tone/max(light3(tone),1e-3),vec3(.7+min(tau*2.6,1.6)))*light3(tone);
          c=tone*cover*(.50*back*smoothstep(-.9,.6,dot(n,vec3(-.6,.5,.0)))+1.35*front)+pale(body,.45)*(hem*.55+band*.10)*(.4+.6*back);
          c+=pale(hue5(.55*H+own),.25)*canal*.34*uMedusaVeins*(.15+.55*back+.8*front);
          c+=warm*inside*cover*3.2;
          if(part>2.5){
            // Wet highlights: one long and soft, one small and hard, both broken by the pleats.
            vec3 half_=normalize(KEY+eye),rough=normalize(n+vec3(fibre-.5,0.,cloud-.5)*.04);float s=max(dot(rough,half_),0.);
            c+=pale(body,.7)*((pow(s,300.)*4.5+pow(s,40.)*.30)*(1.-.7*hem)*smoothstep(.12,.75,v));c+=pale(body,.35)*pow(1.-thin,5.)*.8*smoothstep(-.5,.9,dot(n,vec3(-.7,.7,0.)));
          }else c*=.75;
          c*=lit;c+=warm*spark*(cover*.35+canal*1.0+hem*1.2);c*=wall;cover*=.80*wall;
        }else if(part<1.5){
          float x=u*2.-1.,e=abs(x),far=v*uMedusaLength,seed_=vSkin.w*37.;
          float web=ringNoise(vec2(far*52.+seed_+x*x*6.,x*7.+40.),4096.)*.5+ringNoise(vec2(far*150.+seed_+x*x*14.,x*16.+90.),4096.)*.5,hem=smoothstep(.70,.97,e),mid=exp(-x*x*22.);
          float tau=(.02+.26*web*web*web*1.6+.34*hem*(.3+1.2*web)+.12*mid*(1.-v))/(thin+.18);cover=(1.-exp(-tau*1.5))*smoothstep(0.,.03,v)*(1.-.45*v);
          float back=pow(clamp(dot(n,SUN)*-.5+.5,0.,1.),2.),front=pow(max(dot(n,KEY),0.),1.5);vec3 body=hue5(.42*H+v*.18*H+own);
          c=body*cover*(.06+.22*back+.42*front)*(.25+1.3*web)+pale(body,.45)*hem*(.05+.85*front+.22*back)*(.4+1.1*web)*cover+warm*inside*cover*1.1;
          c*=lit;c+=warm*spark*cover*(.35+1.1*hem);cover*=.85;
        }else{
          float x=u*2.-1.,round_=exp(-x*x*2.4),end=smoothstep(1.,.75,v);cover=round_*vOwn.w*end*smoothstep(0.,.06,v);
          c=hue5(.22*H+v*.30*H+own)*(.40*pow(1.-v,.5)+.10)*cover*lit+pale(hue5(.22*H+own),.6)*exp(-pow((x-.2)*3.,2.))*.18*cover*(1.-v)+warm*(spark*2.4*(1.-v*.5)+inside)*cover;
          cover*=.6;
        }
        gl_FragColor=vec4(c*uMedusaGlow*vFade*1.5,min(cover,1.));
      }`, {}, OVER));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    this.geometry.instanceCount = Math.max(1, Math.round(layer.params.medusaCount));
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); }
}

/** One animal, in the order it is drawn. aPart: which part (0 far wall, 1 arm, 2 thread, 3 near wall), across or round, along, and which one of its kind. */
function animal(): THREE.InstancedBufferGeometry {
  const part: number[] = [], index: number[] = [];
  const sheet = (kind: number, across: number, along: number, which: number) => {
    const start = part.length / 4;
    for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) part.push(kind, i / across, j / along, which);
    for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) { const a = start + j * (across + 1) + i, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  sheet(0, 288, 44, 0);
  for (let i = 0; i < MOST_ARMS; i++) sheet(1, 10, 640, i);
  for (let i = 0; i < MOST_TENTACLES; i++) sheet(2, 2, 72, i);
  sheet(3, 288, 44, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(part.length / 4 * 3), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return g;
}

export const medusaGLSL = lightOutGLSL + /* glsl */`
void main(){
 vec2 p=spin(uRotation)*((sourceUV(vUv)-.5)*vec2(uAspect,1.))*uScale;float time=uMotion>0.?uPhase/TAU:0.;vec4 seen=texture2D(uPatternTexture,vUv);vec3 light=seen.rgb;
 if(uMedusaWater>0.){
  // The water is behind them, so their bodies hide it.
  float clear_=1.-min(seen.a,1.);
  // Sun from far above, broken by the surface into slow shafts, and specks drifting in it.
  vec2 from=vec2(-.35,1.25),d=p-from;float a=atan(d.x,-d.y),far=length(d);
  float shaft=wrapNoise(vec2(a*7.+40.+4.*time,1.),vec2(4.,64.))*wrapNoise(vec2(a*15.+80.-8.*time,7.),vec2(8.,64.))+.5*wrapNoise(vec2(a*31.+90.+8.*time,3.),vec2(8.,64.))*wrapNoise(vec2(a*11.+40.,9.),vec2(4096.));
  float high=clamp(p.y*.8+.55,0.,1.2);
  vec3 deep=hue5(-.2*min(uMedusaHues,1.)-uMedusaCycle*time);light+=deep*((.03+.62*pow(shaft,2.))*pow(high,2.2)*exp(-far*.35)+.012)*uMedusaWater*.5*clear_;
  float px=length(fwidth(p));
  for(int i=0;i<3;i++){
   float k=7.+6.*float(i);vec2 q=p*k+float(i)*13.7,cell=floor(q),h=hash22(cell+float(i)*31.);if(h.x<.45)continue;
   // Each speck goes round its own small closed path, so the loop has no seam.
   float turn=TAU*(time*(h.y<.5?1.:-1.)+h.x*5.);vec2 o=fract(q)-.5-.22*(hash22(cell+float(i)*77.)-.5)-.22*vec2(cos(turn),sin(turn));float r=.012+.05*h.y*h.y*h.y,w=max(r,px*k);light+=deep*exp(-dot(o,o)/(w*w))*r*r/(w*w)*(.05+.35*h.y*h.y)*uMedusaWater*(.3+high)*clear_;
  }
 }
 outputLight(light);
}`;
