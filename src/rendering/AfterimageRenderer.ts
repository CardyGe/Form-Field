import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { figureBones, stamps, type Bone } from '../core/afterimage';
import { LightStage } from './light-stage';
import { lightOutGLSL } from './light-out';
import { echoInkGLSL } from './echo-ink';

const BONES = 64, WIDE = BONES * 2 + 2, MOST = 5 * 25, EYE = 4.6, FAR = 2.36, NEAR = 1.18;
/** A pose nearer the viewer covers the ones behind it by its alpha; its light goes over 1. */
const OVER = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const;

const BODY = /* glsl */`
      uniform highp sampler2D uBones;
      float blend(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
      /** How far p is from bone i of a row: its distance, and how wide it is there. */
      vec2 flatBone(vec2 p,int row,int i){vec4 a=texelFetch(uBones,ivec2(2+i*2,row),0),b=texelFetch(uBones,ivec2(3+i*2,row),0);vec2 w=b.xy-a.xy,q=p-a.xy;float t=clamp(dot(q,w)/max(dot(w,w),1e-7),0.,1.),r=mix(abs(a.w),b.w,t);return vec2(length(q-w*t)-r,r);}`;

type Box = [number, number, number, number];
/** The poses of one layer, each kept as its distance to the outline. A pose never changes once stamped, only its colour does, so each is worked out once. */
interface Kept { target: THREE.WebGLArrayRenderTarget; poses: Map<string, { slot: number; box: Box; seen: number }>; seen: number }

/** Afterimage: one quad per pose, oldest first, each reading its kept shape; then the dancers themselves, lit in black and white. */
export class AfterimageRenderer {
  private readonly stage = new LightStage('afterimage');
  private readonly data = new Float32Array(WIDE * MOST * 4);
  private readonly bones = new THREE.DataTexture(this.data, WIDE, MOST, THREE.RGBAFormat, THREE.FloatType);
  private readonly inks = Array.from({ length: 5 }, () => new THREE.Vector3());
  private readonly own = { uBones: { value: this.bones }, uEchoInk: { value: this.inks }, uFrame: { value: new THREE.Vector2(1, 1) }, uKept: { value: null as THREE.Texture | null } };
  private readonly kept = new Map<string, Kept>();
  private readonly shape: THREE.ShaderMaterial;
  private readonly shapeScene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private frame = 0;
  private readonly geometry = new THREE.InstancedBufferGeometry();

  constructor() {
    this.shape = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uBones: this.own.uBones, uRow: { value: 0 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `precision highp float;precision highp int;varying vec2 vUv;uniform int uRow;` + BODY + /* glsl */`
      void main(){
        vec4 box=texelFetch(uBones,ivec2(0,uRow),0);int count=int(texelFetch(uBones,ivec2(1,uRow),0).w);vec2 p=mix(box.xy,box.zw,vUv);float d=9.;
        for(int i=0;i<count;i++){vec2 e=flatBone(p,uRow,i);d=blend(d,e.x,e.y*.4);}
        gl_FragColor=vec4(d,0.,0.,1.);
      }` });
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shape); cover.frustumCulled = false; this.shapeScene.add(cover);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.stage.add(this.geometry, this.stage.material(/* glsl */`
      uniform sampler2D uBones;uniform vec2 uFrame;out vec2 vAt,vIn;flat out vec4 vPose;flat out int vRow,vCount;
      void main(){
        vRow=gl_InstanceID;vec4 box=texelFetch(uBones,ivec2(0,vRow),0);vPose=texelFetch(uBones,ivec2(1,vRow),0);vCount=int(vPose.w);
        vIn=position.xy*.5+.5;vec2 p=mix(box.xy,box.zw,vIn);vAt=p;
        gl_Position=stagePlace(vec3(p.x,p.y-uFrame.x,1.),uFrame.y);
      }`, echoInkGLSL + BODY + /* glsl */`
      uniform vec2 uFrame;uniform highp sampler2DArray uKept;in vec2 vAt,vIn;flat in vec4 vPose;flat in int vRow,vCount;
      // Only the bones that reach this pixel, seen straight on: all a ray through it can meet.
      int within[24];int reach=0;
      // y: 1 on clothes.
      vec2 solidBody(vec3 p,bool all){
        float d=9.,cloth=0.,near=9.;int n=all?vCount:reach;
        for(int k=0;k<n;k++){int i=all?k:within[k];vec4 a=texelFetch(uBones,ivec2(2+i*2,vRow),0),b=texelFetch(uBones,ivec2(3+i*2,vRow),0);vec3 w=b.xyz-a.xyz,q=p-a.xyz;float t=clamp(dot(q,w)/max(dot(w,w),1e-7),0.,1.),r=mix(abs(a.w),b.w,t),e=length(q-w*t)-r;if(e<near){near=e;cloth=step(a.w,0.);}d=blend(d,e,r*.4);}
        return vec2(d,cloth);
      }
      void main(){
        float tall=1./uFrame.y,px=uScale*tall/uHeight,w=max(.0017*tall*uAfterLine,px*.9),age=vPose.x,seed=vPose.y;vec2 p=vAt;
        if(vPose.z<.5){
          vec2 q=p/tall;float first=textureLod(uKept,vec3(vIn,vPose.w),0.).r-age*uAfterGrow*.5;
          // Past the glow of its line there is nothing to work out.
          if(first>w*30.+.01*tall){gl_FragColor=vec4(0.);return;}
          bool lit=abs(first)<w*30.+.01*tall;
          vec2 inside=!lit?vIn:vIn+crackle(q,age,seed,uAfterBreak)*tall*fwidth(vIn)/fwidth(vAt);float d=textureLod(uKept,vec3(inside,vPose.w),0.).r,grown=d-age*uAfterGrow*.5;
          vec3 ink=ageInk(age);float wash=smoothstep(px,-px,d)*uAfterWash*washLife(age),line=exp(-grown*grown/(w*w)),life=lit?lineLife(q,age,seed,uAfterBreak)*min(1.,uAfterLine*4.):0.;
          // Deeper in, the wash thins, so a body looks like coloured glass.
          float glass=mix(.55,1.,exp(d*9./tall));
          vec3 light=ink*wash*.62*glass+hotLine(ink,line,age)*2.1*life+ink*exp(-abs(grown)/(w*5.))*.20*life;
          gl_FragColor=vec4(light*uAfterGlow,clamp(wash*.72,0.,1.));return;
        }
        float d=9.;for(int i=0;i<vCount;i++){vec2 e=flatBone(p,vRow,i);d=blend(d,e.x,e.y*.4);if(e.x<e.y*.4+.004&&reach<24)within[reach++]=i;}
        float cover=smoothstep(px,-px,d);vec3 rim=ageInk(0.),light=(hotLine(rim,exp(-d*d/(w*w)),0.)*1.2+rim*exp(-abs(d)/(w*6.))*.18)*min(1.,uAfterLine*4.)*uAfterGlow;
        if(cover>0.){
          vec3 at=vec3(p,1.3);float cloth=0.,hit=0.;
          for(int i=0;i<44;i++){vec2 s=solidBody(at,false);cloth=s.y;if(s.x<.0012){hit=1.;break;}at.z-=s.x*.92;if(at.z<-1.6)break;}
          vec3 n=vec3(0.,0.,1.);const vec2 E=vec2(1.,-1.)*.0022;
          if(hit>0.)n=normalize(E.xyy*solidBody(at+E.xyy,false).x+E.yyx*solidBody(at+E.yyx,false).x+E.yxy*solidBody(at+E.yxy,false).x+E.xxx*solidBody(at+E.xxx,false).x);
          // Film noir: the dancer is a dark shape, and only light from behind finds its edges.
          float face=max(n.z,0.),graze=pow(1.-face,2.2),top=max(dot(n,vec3(-.38,.88,-.28)),0.),left=max(dot(n,vec3(-.93,.05,-.36)),0.),right=max(dot(n,vec3(.93,.05,-.36)),0.);
          float dark=0.;for(int i=1;i<=4;i++){float r=float(i)*.05;dark+=max(r-solidBody(at+n*r,true).x,0.)/r;}dark=clamp(1.-dark*.3,0.,1.);
          float skin=1.-cloth,white=smoothstep(.45,.95,top)*(.18+.55*graze)*mix(.35,1.,skin)+pow(max(dot(n,normalize(vec3(-.45,.75,.62))),0.),mix(9.,40.,cloth))*mix(.16,.10,cloth);
          vec3 body=vec3(1.,.97,.94)*white*dark+(ageInk(.12)*left+ageInk(.6)*right)*(graze*1.5+.10)*mix(.7,1.,skin)*dark;
          light=mix(light,body*uAfterBody+light*.8*exp(d*30./tall),cover);
        }
        gl_FragColor=vec4(light,cover);
      }`, this.own, OVER));
  }

  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    const p = layer.params, still = !(p.motion > 0), time = still ? 0 : localPhase / (Math.PI * 2), crew = Math.max(1, Math.round(p.afterCrew)), count = Math.round(p.afterCount), per = Math.max(1, Math.round(p.afterStamps));
    const near = p.afterClose, tall = FAR + (NEAR - FAR) * near, centre = 1.04 + (1.44 - 1.04) * near; this.own.uFrame.value.set(centre, 1 / tall);
    this.inks.forEach((v, i) => { const c = new THREE.Color(layer.palette[i]); v.set(c.r, c.g, c.b); });
    // Close up, Outline and Grow are often linked to sound: kept shapes have room for all of them, and Grow only asks for more in steps.
    const margin = tall * (.03 + .02 * p.afterLine), room = FAR * .05 + Math.ceil(p.afterGrow * 2) / 4, form = Math.round(p.afterForm), moves = Math.round(p.afterMoves), apart = form === 0 ? .82 : form === 1 ? 1.35 : 1.25;
    let row = 0; this.frame++;
    const figure = (at: number, who: number) => figureBones(form, p.afterDance, at * moves - who / crew * p.afterCanon, p.afterSnap, Math.PI * 2 * Math.round(p.afterTurn) * at);
    const across = (who: number) => (who - (crew - 1) / 2) * apart;
    const poses = stamps(time, per, count).filter(s => s.age < 1), kept = this.keep(layer.id, count * crew);
    const how = [form, p.afterDance, moves, p.afterCanon, p.afterSnap, p.afterTurn, per, crew, room].join();
    const wanted = poses.flatMap(s => { const step = ((Math.round(s.at * per) % per) + per) % per; return Array.from({ length: crew }, (_, who) => ({ ...s, step, who, key: `${how} ${step} ${who}` })); });
    for (const w of wanted) { const had = kept.poses.get(w.key); if (had) had.seen = this.frame; }
    const free = Array.from({ length: kept.target.depth }, (_, i) => i).filter(i => ![...kept.poses.values()].some(k => k.slot === i && k.seen === this.frame));
    for (const [key, k] of kept.poses) if (k.seen !== this.frame) kept.poses.delete(key);
    const fresh: { row: number; slot: number }[] = [];
    for (const w of wanted) {
      let pose = kept.poses.get(w.key); const bones = pose ? null : figure(w.step / per, w.who);
      if (bones) { pose = { slot: free.pop()!, box: this.write(row, bones, across(w.who), room), seen: this.frame }; kept.poses.set(w.key, pose); fresh.push({ row, slot: pose.slot }); }
      // While its shape is being drawn the last number is how many bones it has; after that, where the shape is kept.
      this.data.set([...pose!.box, w.age, w.seed + w.who * .37, 0, bones ? bones.length : pose!.slot], row++ * WIDE * 4);
    }
    for (let who = 0; who < crew; who++) { const bones = figure(time, who), box = this.write(row, bones, across(who), margin); this.data.set([...box, 0, who * .37, 1, bones.length], row++ * WIDE * 4); }
    this.bones.needsUpdate = true;
    if (fresh.length) {
      const auto = renderer.autoClear; renderer.autoClear = false;
      for (const f of fresh) { this.shape.uniforms.uRow.value = f.row; renderer.setRenderTarget(kept.target, f.slot); renderer.render(this.shapeScene, this.camera); this.data[f.row * WIDE * 4 + 7] = f.slot; }
      renderer.autoClear = auto; this.bones.needsUpdate = true;
    }
    this.own.uKept.value = kept.target.texture; this.geometry.instanceCount = row;
    this.stage.set(layer, localPhase, width, height);
    return this.stage.render(renderer);
  }
  /** The kept shapes went with the graphics context. */
  resetGpuHistory(): void { for (const k of this.kept.values()) k.target.dispose(); this.kept.clear(); }
  /** Room for this layer's poses. A few layers keep theirs; the one unused longest makes way. */
  private keep(id: string, depth: number): Kept {
    // A row of dancers is smaller in the frame, so each needs less.
    const [w, h] = depth > 40 ? [512, 768] : [768, 1024];
    let kept = this.kept.get(id);
    if (kept && kept.target.depth !== depth) { kept.target.dispose(); this.kept.delete(id); kept = undefined; }
    if (!kept) {
      if (this.kept.size >= 3) { const [old, k] = [...this.kept].sort((a, b) => a[1].seen - b[1].seen)[0]; k.target.dispose(); this.kept.delete(old); }
      const target = new THREE.WebGLArrayRenderTarget(w, h, depth, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.colorSpace = THREE.NoColorSpace; this.kept.set(id, kept = { target, poses: new Map(), seen: 0 });
    }
    kept.seen = this.frame; return kept;
  }
  /** One figure's bones into its row, already in perspective: x and y as seen, z for its own light. Returns the box around it. */
  private write(row: number, bones: Bone[], x: number, margin: number): Box {
    const d = this.data, o = row * WIDE * 4; let left = 9, low = 9, right = -9, top = -9;
    const point = (at: number, [px, py, pz]: Bone['a'], r: number, cloth: boolean) => {
      const k = EYE / (EYE - pz), X = x + px * k, Y = 1.2 + (py - 1.2) * k, R = r * k;
      d[at] = X; d[at + 1] = Y; d[at + 2] = pz; d[at + 3] = cloth ? -R : R;
      left = Math.min(left, X - R); right = Math.max(right, X + R); low = Math.min(low, Y - R); top = Math.max(top, Y + R);
    };
    bones.forEach((b, i) => { point(o + (2 + i * 2) * 4, b.a, b.ra, b.cloth === true); point(o + (3 + i * 2) * 4, b.b, b.rb, false); });
    return [left - margin, low - margin, right + margin, top + margin];
  }
  dispose(): void { this.stage.dispose(); this.bones.dispose(); this.shape.dispose(); (this.shapeScene.children[0] as THREE.Mesh).geometry.dispose(); this.resetGpuHistory(); }
}

export const afterimageGLSL = lightOutGLSL + /* glsl */`
void main(){outputLight(texture2D(uPatternTexture,vUv).rgb);}`;
