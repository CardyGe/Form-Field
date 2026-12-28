import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { figureBones, stamps, type Bone } from '../core/afterimage';
import { LightStage } from './light-stage';
import { lightOutGLSL } from './light-out';
import { echoInkGLSL } from './echo-ink';

const BONES = 64, WIDE = BONES * 2 + 2, MOST = 5 * 25, EYE = 4.6;
/** A pose nearer the viewer covers the ones behind it by its alpha; its light goes over 1. */
const OVER = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const;

/** Afterimage: one quad per pose, oldest first, each reading its own bones; then the dancers themselves, lit in black and white. */
export class AfterimageRenderer {
  private readonly stage = new LightStage('afterimage');
  private readonly data = new Float32Array(WIDE * MOST * 4);
  private readonly bones = new THREE.DataTexture(this.data, WIDE, MOST, THREE.RGBAFormat, THREE.FloatType);
  private readonly inks = Array.from({ length: 5 }, () => new THREE.Vector3());
  private readonly own = { uBones: { value: this.bones }, uEchoInk: { value: this.inks }, uFrame: { value: new THREE.Vector2(1, 1) } };
  private readonly geometry = new THREE.InstancedBufferGeometry();

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.stage.add(this.geometry, this.stage.material(/* glsl */`
      uniform sampler2D uBones;uniform vec2 uFrame;out vec2 vAt;flat out vec4 vPose;flat out int vRow,vCount;
      void main(){
        vRow=gl_InstanceID;vec4 box=texelFetch(uBones,ivec2(0,vRow),0);vPose=texelFetch(uBones,ivec2(1,vRow),0);vCount=int(vPose.w);
        vec2 p=mix(box.xy,box.zw,position.xy*.5+.5);vAt=p;
        gl_Position=stagePlace(vec3(p.x,p.y-uFrame.x,1.),uFrame.y);
      }`, echoInkGLSL + /* glsl */`
      uniform highp sampler2D uBones;uniform vec2 uFrame;in vec2 vAt;flat in vec4 vPose;flat in int vRow,vCount;
      float blend(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
      float flatBody(vec2 p){
        float d=9.;
        for(int i=0;i<vCount;i++){vec4 a=texelFetch(uBones,ivec2(2+i*2,vRow),0),b=texelFetch(uBones,ivec2(3+i*2,vRow),0);vec2 w=b.xy-a.xy,q=p-a.xy;float t=clamp(dot(q,w)/max(dot(w,w),1e-7),0.,1.),r=mix(abs(a.w),b.w,t);d=blend(d,length(q-w*t)-r,r*.4);}
        return d;
      }
      // y: 1 on clothes.
      vec2 solidBody(vec3 p){
        float d=9.,cloth=0.,near=9.;
        for(int i=0;i<vCount;i++){vec4 a=texelFetch(uBones,ivec2(2+i*2,vRow),0),b=texelFetch(uBones,ivec2(3+i*2,vRow),0);vec3 w=b.xyz-a.xyz,q=p-a.xyz;float t=clamp(dot(q,w)/max(dot(w,w),1e-7),0.,1.),r=mix(abs(a.w),b.w,t),e=length(q-w*t)-r;if(e<near){near=e;cloth=step(a.w,0.);}d=blend(d,e,r*.4);}
        return vec2(d,cloth);
      }
      void main(){
        float tall=1./uFrame.y,px=uScale*tall/uHeight,w=max(.0017*tall*uAfterLine,px*.9),age=vPose.x,seed=vPose.y;vec2 p=vAt;
        if(vPose.z<.5){
          vec2 q=p/tall;p+=crackle(q,age,seed,uAfterBreak)*tall;float d=flatBody(p),grown=d-age*uAfterGrow*.5;
          vec3 ink=ageInk(age);float wash=smoothstep(px,-px,d)*uAfterWash*washLife(age),line=exp(-grown*grown/(w*w)),life=lineLife(q,age,seed,uAfterBreak)*min(1.,uAfterLine*4.);
          // Deeper in, the wash thins, so a body looks like coloured glass.
          float glass=mix(.55,1.,exp(d*9./tall));
          vec3 light=ink*wash*.62*glass+hotLine(ink,line,age)*2.1*life+ink*exp(-abs(grown)/(w*5.))*.20*life;
          gl_FragColor=vec4(light*uAfterGlow,clamp(wash*.72,0.,1.));return;
        }
        float d=flatBody(p),cover=smoothstep(px,-px,d);vec3 rim=ageInk(0.),light=(hotLine(rim,exp(-d*d/(w*w)),0.)*1.2+rim*exp(-abs(d)/(w*6.))*.18)*min(1.,uAfterLine*4.)*uAfterGlow;
        if(cover>0.){
          vec3 at=vec3(p,1.3);float cloth=0.,hit=0.;
          for(int i=0;i<44;i++){vec2 s=solidBody(at);cloth=s.y;if(s.x<.0012){hit=1.;break;}at.z-=s.x*.92;if(at.z<-1.6)break;}
          vec3 n=vec3(0.,0.,1.);const vec2 E=vec2(1.,-1.)*.0022;
          if(hit>0.)n=normalize(E.xyy*solidBody(at+E.xyy).x+E.yyx*solidBody(at+E.yyx).x+E.yxy*solidBody(at+E.yxy).x+E.xxx*solidBody(at+E.xxx).x);
          // Film noir: the dancer is a dark shape, and only light from behind finds its edges.
          float face=max(n.z,0.),graze=pow(1.-face,2.2),top=max(dot(n,vec3(-.38,.88,-.28)),0.),left=max(dot(n,vec3(-.93,.05,-.36)),0.),right=max(dot(n,vec3(.93,.05,-.36)),0.);
          float dark=0.;for(int i=1;i<=4;i++){float r=float(i)*.05;dark+=max(r-solidBody(at+n*r).x,0.)/r;}dark=clamp(1.-dark*.3,0.,1.);
          float skin=1.-cloth,white=smoothstep(.45,.95,top)*(.18+.55*graze)*mix(.35,1.,skin)+pow(max(dot(n,normalize(vec3(-.45,.75,.62))),0.),mix(9.,40.,cloth))*mix(.16,.10,cloth);
          vec3 body=vec3(1.,.97,.94)*white*dark+(ageInk(.12)*left+ageInk(.6)*right)*(graze*1.5+.10)*mix(.7,1.,skin)*dark;
          light=mix(light,body*uAfterBody+light*.8*exp(d*30./tall),cover);
        }
        gl_FragColor=vec4(light,cover);
      }`, this.own, OVER));
  }

  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    const p = layer.params, still = !(p.motion > 0), time = still ? 0 : localPhase / (Math.PI * 2), crew = Math.max(1, Math.round(p.afterCrew)), count = Math.round(p.afterCount), per = Math.max(1, Math.round(p.afterStamps));
    const near = p.afterClose, tall = 2.36 + (1.18 - 2.36) * near, centre = 1.04 + (1.44 - 1.04) * near; this.own.uFrame.value.set(centre, 1 / tall);
    this.inks.forEach((v, i) => { const c = new THREE.Color(layer.palette[i]); v.set(c.r, c.g, c.b); });
    const margin = tall * (.03 + .02 * p.afterLine), form = Math.round(p.afterForm), moves = Math.round(p.afterMoves), apart = form === 0 ? .82 : form === 1 ? 1.35 : 1.25;
    let row = 0;
    const put = (at: number, age: number, seed: number, live: number) => {
      for (let who = 0; who < crew; who++) {
        const bones = figureBones(form, p.afterDance, at * moves - who / crew * p.afterCanon, p.afterSnap, Math.PI * 2 * Math.round(p.afterTurn) * at);
        this.write(row++, bones, (who - (crew - 1) / 2) * apart, centre, age, seed + who * .37, live, margin + (live ? 0 : age * p.afterGrow * .5));
      }
    };
    for (const s of stamps(time, per, count)) if (s.age < 1) put(s.at, s.age, s.seed, 0);
    put(time, 0, 0, 1);
    this.bones.needsUpdate = true; this.geometry.instanceCount = row;
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  /** One figure into its row, already in perspective: x and y as seen, z for its own light. */
  private write(row: number, bones: Bone[], x: number, centre: number, age: number, seed: number, live: number, margin: number): void {
    const d = this.data, o = row * WIDE * 4; let left = 9, low = 9, right = -9, top = -9;
    const point = (at: number, [px, py, pz]: Bone['a'], r: number, cloth: boolean) => {
      const k = EYE / (EYE - pz), X = x + px * k, Y = centre + (py - centre) * k, R = r * k;
      d[at] = X; d[at + 1] = Y; d[at + 2] = pz; d[at + 3] = cloth ? -R : R;
      left = Math.min(left, X - R); right = Math.max(right, X + R); low = Math.min(low, Y - R); top = Math.max(top, Y + R);
    };
    bones.forEach((b, i) => { point(o + (2 + i * 2) * 4, b.a, b.ra, b.cloth === true); point(o + (3 + i * 2) * 4, b.b, b.rb, false); });
    d.set([left - margin, low - margin, right + margin, top + margin, age, seed, live, bones.length], o);
  }
  dispose(): void { this.stage.dispose(); this.bones.dispose(); }
}

export const afterimageGLSL = lightOutGLSL + /* glsl */`
void main(){outputLight(texture2D(uPatternTexture,vUv).rgb);}`;
