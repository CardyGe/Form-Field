import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { figureGLSL } from './figure';
import { lightOutGLSL } from './light-out';
import { LightStage } from './light-stage';

/** The most drawings that hang in the hallway, and how they are laid out on one picture of distances. */
export const HALL_DRAWINGS = 40;
const ACROSS = 8, DOWN = 5, CELL = [256, 144] as const;

/** Which moment a drawing holds, and how far off it hangs: whole drawings are left behind, so the loop closes. Sinking away, the first is
 * the moving one itself, always lit, and the others come off it: a new one popping in would flicker. Shared by both passes. */
const drawingGLSL = /* glsl */`
float hallRun(float t){return t*abs(uHallRate);}
float hallId(float k,float t){return uHallRate<0.?floor(hallRun(t))+k:floor(hallRun(t))+1.-k;}
float hallDeep(float k,float t){float f=fract(hallRun(t));return uHallRate<0.?k+1.-f:k<.5?0.:k-1.+f;}
`;

/** Corridor: the distance to every drawing's outline, one small cell each; the instrument's own shader hangs them in space. */
export class CorridorRenderer {
  private readonly stage = new LightStage('corridor');
  constructor() {
    const geometry = new THREE.BufferGeometry(); geometry.setDrawRange(0, 3);
    this.stage.add(geometry, this.stage.material('out vec2 vAt;void main(){vAt=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(vAt*2.-1.,0.,1.);}', /* glsl */`
      in vec2 vAt;${drawingGLSL}${figureGLSL}
      float formEdge(vec2 p,float t){
        int f=int(uHallForm+.5);float a=TAU*t*uHallMoves,m=uHallMove;
        if(f==0)return figureEdge(p,t*uHallMoves,m,0.);
        if(f==1){float d=1e3;for(int i=0;i<4;i++){float w=float(i),x=(w-1.5)*.40+.03*sin(a+w*2.)*m,s=1.-.16*mod(w,2.);d=min(d,figureEdge((p-vec2(x,-.5*(1.-s)))/s,t*uHallMoves,m,w+1.)*s);}return d;}
        if(f==2){float q=atan(p.y,p.x);return length(p)-.34*(1.+m*(.10*sin(3.*q+a)+.07*sin(5.*q-2.*a)+.04*sin(8.*q+a)));}
        if(f==3){float n=5.,q=atan(p.x,p.y)+.35*sin(a)*m,k=PI/n,z=abs(mod(q+k,2.*k)-k),r=length(p);vec2 v=r*vec2(cos(z),sin(z)),o=vec2(.45,0.),i=(.20+.09*sin(2.*a)*m)*vec2(cos(k),sin(k)),e=i-o,w=v-o;float h=clamp(dot(w,e)/dot(e,e),0.,1.);return length(w-e*h)*(e.x*w.y-e.y*w.x>0.?-1.:1.);}
        if(f==4){vec2 q=vec2(p.x+.05*sin(a+p.y*5.)*m,p.y+.02);float r=min(uHallWide*.3,.76),top=max(.46-r,-.2);float arch=length(vec2(q.x,max(q.y-top,0.)))-r;return max(arch,-q.y-.46);}
        // A heart, beating twice and resting.
        float b=1.+.16*m*(exp(-6.*fract(t*uHallMoves))+.6*exp(-6.*fract(t*uHallMoves+.78)));vec2 q=p/b/.62;q.x=abs(q.x);q.y+=.62;
        float d=q.y+q.x>1.?length(q-vec2(.25,.75))-.35355339:sqrt(min(dot(q-vec2(0.,1.),q-vec2(0.,1.)),dot(q-.5*max(q.x+q.y,0.),q-.5*max(q.x+q.y,0.))))*sign(q.x-q.y);return d*b*.62;
      }
      void main(){
        vec2 g=vAt*vec2(${ACROSS}.,${DOWN}.),c=floor(g);float k=c.x+c.y*${ACROSS}.;if(k>uHallCount-.5)discard;
        vec2 p=(fract(g)-.5)*vec2(16./9.,1.)*1.2;
        float t=uMotion>0.?k<.5&&uHallRate>=0.?uTime:hallId(k,uTime)/max(abs(uHallRate),1.):0.;
        gl_FragColor=vec4(formEdge(p,t),0.,0.,1.);
      }`));
  }
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number): THREE.Texture {
    this.stage.set(layer, localPhase, ACROSS * CELL[0], DOWN * CELL[1]);
    return this.stage.render(renderer);
  }
  dispose(): void { this.stage.dispose(); }
}

export const corridorGLSL = lightOutGLSL + drawingGLSL + /* glsl */`
float hallCell(vec2 q,float k){vec2 g=clamp(q/(vec2(16./9.,1.)*1.2)+.5,vec2(.5)/vec2(${CELL[0]}.,${CELL[1]}.),1.-vec2(.5)/vec2(${CELL[0]}.,${CELL[1]}.));return texture2D(uPatternTexture,(vec2(mod(k,${ACROSS}.),floor(k/${ACROSS}.))+g)/vec2(${ACROSS}.,${DOWN}.)).r;}
void main(){
 vec2 p=domain();float t=uMotion>0.?uPhase/TAU:0.,px=length(fwidth(p))*.72,a=TAU*t,rate=max(abs(uHallRate),1.),open=1.;vec3 sum=vec3(0.);
 vec2 eye=vec2(.30*sin(a),.10*sin(2.*a+1.))*uHallLook+vec2(uHallAim,0.),bend=vec2(sin(a+1.3),.5*cos(a))*uHallBend;
 for(float k=0.;k<${HALL_DRAWINGS}.;k++){
  if(k>uHallCount-.5||open<.02)break;
  float deep=hallDeep(k,t),z=1.+deep*uHallSpeed,back=1.-1./z,old=deep/max(uHallCount-step(0.,uHallRate),1.),id=mod(hallId(k,t),rate);if(old>=1.)continue;
  float fade=(1.-old)*(1.-.5*old)*(uHallRate<0.?smoothstep(0.,1.5,deep):k<.5?1.:smoothstep(0.,1.,deep));
  vec2 q=(p-eye*back-bend*back*back)*z;float r=uHallTwist*back*3.;q=mat2(cos(r),-sin(r),sin(r),cos(r))*q;
  vec2 hall=vec2(uHallWide,1.)*.5;if(abs(q.x)>hall.x+.12&&abs(q.x)>max(uHallSize,.05)*1.07||abs(q.y)>max(.62,uHallSize*.62))continue;
  float w=max((.0007+.007*uHallWidth*uHallWidth)/pow(z,.55),px*.75),lit=0.;
  // The lines wander, but only where there is a line: most of the frame is empty and costs nothing.
  float size=max(uHallSize,.05),d=hallCell(q/size,k)*uHallSize,loose=uHallRough*.05*smoothstep(.02,.7,old);vec2 e=abs(q)-hall+.012;
  if(loose>0.&&min(abs(d),uHallFrame>0.?abs(max(e.x,e.y))-uHallWave*.045:9.)<loose*1.5+(w+px)*z){
   q+=(vec2(wrapNoise(q*13.+id*7.,vec2(4096.)),wrapNoise(q*13.+id*7.+71.,vec2(4096.)))-.5+.5*(vec2(wrapNoise(q*41.+id*3.,vec2(4096.)),wrapNoise(q*41.+id*3.+37.,vec2(4096.)))-.5))*loose;
   d=hallCell(q/size,k)*uHallSize;e=abs(q)-hall+.012;
  }
  float pulse=1.;if(uHallPulse>0.){float s=.5+.5*cos(TAU*(old*2.-uHallPulses*t));pulse=mix(1.,.12+2.4*s*s*s,uHallPulse);}
  float side=e.x>e.y?q.y:q.x,rim=max(e.x,e.y)+uHallWave*.045*smoothstep(0.,.25,back)*(.6*sin(side*21.+TAU*uHallWaves*id/rate)+.4*sin(side*47.-2.*TAU*uHallWaves*id/rate));
  lit=uHallFrame*(1.-smoothstep(w-px,w+px,abs(rim)/z))*.6;
  float inside=smoothstep(px,-px,d/z);lit=max(lit,1.-smoothstep(w-px,w+px,abs(d)/z));
  float cells=300./exp2(max(0.,ceil(log2(600.*z*px)))),gone=uHallDust*1.25*smoothstep(.1,.95,old);vec2 cell=floor(q*cells)+id*vec2(3.,7.);
  float cloud=(max(exp(-abs(d)*46.)-.04,0.)*.11+inside*.03)*uHallDust*smoothstep(.0,.35,old);
  if(lit+cloud>.0005)lit=max(lit*smoothstep(gone-.08,gone+.02,hash21(cell)),step(1.-cloud,hash21(cell+91.3))*.8);
  if(lit>0.)sum+=mix(hue5(old*uHallHues-uHallCycle*t),vec3(1.),.45*exp(-deep*.9)*step(0.,uHallRate))*lit*fade*pulse*open*2.;
  open*=1.-uHallSolid*inside;
 }
 outputLight(sum*uHallLight);
}`;
