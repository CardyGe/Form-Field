import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { shatter, type Shard } from '../core/fracture';
import { sourceViewMatrix } from './source-view';
import { hueGLSL, lightOutGLSL } from './light-out';

const TAU = Math.PI * 2;
/** How far the eye stands from the wall, in frame heights. */
const EYE = 1.7;

/**
 * Fracture's pieces: real solids with a front, a back and sides, posed by the vertex shader. The picture keeps the light they
 * give in its colour and, in its alpha, how much of the light behind the wall gets past them. The instrument's body adds that light.
 */
export class FractureRenderer {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  private readonly walls = new Map<string, { key: string; geometry: THREE.BufferGeometry }>();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly mesh: THREE.Mesh;
  private readonly material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: /* glsl */`
      precision highp float;
      attribute vec4 aHome;attribute vec3 aKind;
      uniform mat3 uInverse;uniform vec2 uStrike,uRoll;
      uniform float uAspect,uZoom,uTime,uMove,uAmount,uTumble,uStagger,uBeats,uGap,uThick,uWall,uReach;
      varying vec3 vAt,vNormal,vLocal,vHome;varying vec2 vEdge;varying float vOpen,vRand;
      const float TAU=6.28318530718;
      mat3 turnAbout(vec3 k,float a){float c=cos(a),s=sin(a);return mat3(c)+(1.-c)*mat3(k*k.x,k*k.y,k*k.z)+s*mat3(0.,k.z,-k.y,-k.z,0.,k.x,k.y,-k.x,0.);}
      void main(){
        vec2 home=aHome.xy;float r1=aHome.z,r2=aHome.w,away=length(home-uStrike);vec2 out_=away>1e-4?(home-uStrike)/away:vec2(0.,1.);
        float late=(away/uReach*.75+r1*.25)*uStagger,beat=uTime*uBeats,open=0.;
        vec3 local=vec3(position.xy*(1.-uGap*.16),position.z*uThick*(.55+.45*r2)),shift=vec3(0.),axis=normalize(vec3(r1-.5,r2-.5,(fract(r1*7.3)-.5)*.7)+1e-3);float turn=0.;
        if(uMove<.5){
          float f=fract(beat-late),a=.5-.5*cos(TAU*f);a*=a*(3.-2.*a);open=a*uAmount;
          shift=vec3(out_*.05*open,(.05+.42*r1)*open);turn=uTumble*open*.75*(r2-.5)*2.;axis=normalize(vec3(-out_.y,out_.x,(r1-.5)*.5));
        }else if(uMove<1.5){
          // Blown out in a moment, hung in the air, then drawn home.
          float f=fract(beat-late*.35),a=(1.-pow(1.-min(f/.32,1.),3.))*(1.-smoothstep(.5,.96,f));open=a*uAmount*(1.+.25*f);
          shift=vec3(out_*(.10+.55*r1)*open,(.1+.8*r2)*open);turn=uTumble*open*(1.2+3.2*r1);
        }else if(uMove<2.5){
          // This wall falls away while the next one comes up behind it.
          float f=fract(beat);
          if(uWall<.5){float t=max(0.,f*(1.+.8*uStagger)-late*.8)/(1.);t=clamp(t,0.,1.);open=smoothstep(0.,.05,t)*uAmount;
            float drop=t*t;shift=vec3((r1-.5)*.35*t,-3.4*drop*(.6+.4*r2),.65*t*r1)*step(1e-4,uAmount)*max(uAmount,.4);turn=uTumble*t*(1.5+4.*r1);if(f>.97)shift.y-=9.;
            shift*=step(1e-5,uAmount);}
          else{float back=-1.3*(1.-smoothstep(.15,1.,f)),grow=1.-back/(${EYE}*uZoom)*.94;shift=vec3(home*(grow-1.),back);local.xy*=grow;}
        }else{
          float f=fract(beat-late*.4),a=.5-.5*cos(TAU*f);a*=a*(3.-2.*a);open=a*uAmount;float swing=a*uAmount*(1.1+.8*(1.-min(away/uReach,1.)))*1.3;
          mat2 s=mat2(cos(swing),sin(swing),-sin(swing),cos(swing));shift=vec3(s*(home-uStrike)*(1.+.25*open*(r1-.3))+uStrike-home,(.1+.8*r2)*open);turn=uTumble*open*(1.+3.*r1);
        }
        mat3 m=turnAbout(axis,turn);
        vec3 pivot=vec3(0.,0.,-.5*uThick*(.55+.45*r2)),at=m*(local-pivot)+pivot+vec3(home,0.)+shift;
        vAt=at;vNormal=m*normal;vLocal=vec3(home+position.xy,position.z);vHome=vec3(home,uWall);vEdge=aKind.xy;vOpen=open;vRand=r1;
        float w=(${EYE}*uZoom-at.z)/(${EYE}*uZoom);
        vec2 screen=mat2(uRoll.x,-uRoll.y,uRoll.y,uRoll.x)*at.xy/uZoom*2./vec2(uAspect,1.);
        // Kept undivided, so a piece that reaches the eye is cut cleanly as it goes past.
        vec2 view=(uInverse*vec3(screen*.5+.5*w,w)).xy*2.-w;
        gl_Position=vec4(view,(clamp(w/6.,0.,1.)*2.-1.)*w,w);
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uPalette[6];uniform vec2 uStrike;uniform float uSize,uFace,uShine,uRim,uLight,uHues,uCycle,uTime,uBeats,uZoom,uSeed,uReach,uMove;
      varying vec3 vAt,vNormal,vLocal,vHome;varying vec2 vEdge;varying float vOpen,vRand;
      float hash21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031+uSeed*.000017);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
      ${hueGLSL}
      void main(){
        vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.),eye=normalize(vec3(0.,0.,${EYE}*uZoom)-vAt);if(dot(n,eye)<0.)n=-n;
        // In Fall each wall has its own place in the palette.
        float wall=uMove>1.5&&uMove<2.5?fract(mod(floor(uTime*uBeats)+vHome.z,uBeats)*.381):0.,near=length(vHome.xy-uStrike)/uReach;
        float tone=near*uHues*.9+(vRand-.5)*.22*uHues+wall-uCycle*uTime;
        vec3 c;float front=step(vEdge.y,.5);
        float rough=mix(.5*grain(vLocal.xy*34.)+.32*grain(vLocal.xy*83.)+.18*grain(vLocal.xy*190.),.5,uShine*uShine);
        if(front>.5){
          // The face: matt stone at one end, a mirror of a coloured room at the other.
          vec3 bump=normalize(n+(1.-uShine)*.9*vec3(grain(vLocal.xy*46.)-.5,grain(vLocal.xy*46.+31.)-.5,0.));
          vec3 key=normalize(vec3(-.55,.75,.62));float lit=max(dot(bump,key),0.);
          vec3 r=reflect(-eye,n);float band=.5+.5*sin(5.*r.y+3.5*r.x+1.6*sin(2.4*r.x)+vRand*1.2),strip=exp(-pow((r.y-.32+.45*r.x)/.16,2.));
          vec3 stone=hue5(tone+.05)*(.05+.5*lit*lit)*(.35+1.3*rough),glass=hue5(tone+.12*r.x)*(.015+.6*band*band*band*band)+mix(hue5(tone+.12),vec3(1.),.05)*strip*1.3;
          c=mix(stone,glass,uShine)*uFace;
          // Each face is brightest at the lip nearest the strike and falls into shadow across the piece.
          vec2 in_=uStrike-vHome.xy;float lip=clamp(.5+dot(vLocal.xy-vHome.xy,in_/max(length(in_),1e-3))/uSize*.75,0.,1.);c*=.12+1.9*lip*lip;
          c+=hue5(tone+.3)*pow(1.-max(dot(n,eye),0.),3.)*.8*uFace;
          float rim=exp(-(1.-min(vEdge.x,1.))*26.);c+=mix(hue5(tone+.12),vec3(1.),.06)*rim*uRim*(.22+1.1*min(vOpen,1.2))*(.5+.5*uLight);
        }else{
          // Broken sides, lit from behind: hot at the back, dying away towards the front.
          float deep=clamp(-vLocal.z,0.,1.);c=mix(hue5(tone+.1),hue5(-uCycle*uTime+wall),deep*deep)*uLight*(.03+1.25*deep*deep*deep)*(.45+1.1*rough)*(.35+.65*min(1.,vOpen*2.+.3));
          c+=hue5(tone+.12)*uRim*.25*exp(-deep*7.);
        }
        // Once a piece is loose, the light behind the wall falls on whichever side faces it.
        vec3 to=vec3(uStrike,-.35)-vAt;float free=smoothstep(.05,.5,vOpen),near_=dot(to,to),falls=max(dot(n,to)/sqrt(near_),0.)/(.25+2.6*near_);
        if(front<.5)c*=mix(1.,.22,free);
        c+=mix(hue5(tone+.1),hue5(-uCycle*uTime+wall),.5)*uLight*free*falls*falls*(.35+1.1*rough)*(front>.5?.8:mix(1.5,.5,clamp(-vLocal.z,0.,1.)));
        gl_FragColor=vec4(c,0.);
      }`,
    uniforms: {
      uInverse: { value: new THREE.Matrix3() }, uStrike: { value: new THREE.Vector2() }, uRoll: { value: new THREE.Vector2(1, 0) }, uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
      ...Object.fromEntries(['uAspect', 'uZoom', 'uTime', 'uMove', 'uAmount', 'uTumble', 'uStagger', 'uBeats', 'uGap', 'uThick', 'uWall', 'uReach', 'uFace', 'uShine', 'uSize', 'uRim', 'uLight', 'uHues', 'uCycle', 'uSeed'].map(k => [k, { value: 0 }])),
    },
  });

  constructor() {
    this.target.texture.colorSpace = THREE.NoColorSpace;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }

  private wall(layer: Layer, halfW: number, halfH: number, strikeX: number, strikeY: number): THREE.BufferGeometry {
    const p = layer.params, round = (v: number) => Math.round(v * 200) / 200;
    const key = [p.shardCut, p.shardCount, round(halfW), round(halfH), round(strikeX), round(strikeY), p.seed].join(), kept = this.walls.get(layer.id);
    if (kept?.key === key) return kept.geometry;
    const geometry = shardGeometry(shatter(p.shardCut, p.shardCount, round(halfW), round(halfH), round(strikeX), round(strikeY), p.seed % 1_000_003));
    kept?.geometry.dispose(); this.walls.set(layer.id, { key, geometry });
    return geometry;
  }

  /** Forgets the walls of layers that are gone. */
  keep(ids: ReadonlySet<string>): void { for (const [id, w] of this.walls) if (!ids.has(id)) { w.geometry.dispose(); this.walls.delete(id); } }

  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number): THREE.Texture {
    const p = layer.params, u = this.material.uniforms, aspect = width / height, view = sourceViewMatrix(layer.transform, aspect);
    // Pieces for everything the layer can show, however it is moved, turned or shrunk.
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => new THREE.Vector3(x, y, 1).applyMatrix3(view)), c = Math.cos(p.rotation), s = Math.sin(p.rotation);
    let halfW = 0, halfH = 0;
    for (const v of corners) { const x = (v.x - .5) * aspect * p.scale, y = (v.y - .5) * p.scale; halfW = Math.max(halfW, Math.abs(c * x - s * y)); halfH = Math.max(halfH, Math.abs(s * x + c * y)); }
    halfW = Math.min(halfW * 1.12, 12); halfH = Math.min(halfH * 1.12, 12);
    const strikeX = p.shardX * aspect * .5, strikeY = p.shardY * .5;
    this.mesh.geometry = this.wall(layer, halfW, halfH, strikeX, strikeY);
    (u.uInverse.value as THREE.Matrix3).copy(view).invert();
    (u.uStrike.value as THREE.Vector2).set(strikeX, strikeY); (u.uRoll.value as THREE.Vector2).set(c, s);
    (u.uPalette.value as THREE.Color[]).forEach((color, i) => color.set(layer.palette[i]));
    const set: Record<string, number> = {
      uAspect: aspect, uZoom: p.scale, uTime: p.motion > 0 ? localPhase / TAU : 0, uMove: p.shardMove, uAmount: p.shardAmount * p.motion, uTumble: p.shardTumble, uStagger: p.shardStagger, uBeats: Math.round(p.shardBeats),
      uGap: p.shardGap, uThick: p.shardThick, uReach: Math.hypot(aspect * .5 + Math.abs(strikeX), .5 + Math.abs(strikeY)), uFace: p.shardFace, uShine: p.shardShine, uSize: 1 / Math.max(1, p.shardCount), uRim: p.shardRim, uLight: p.shardLight, uHues: p.shardHues, uCycle: Math.round(p.shardCycle), uSeed: p.seed % 1_000_003,
    };
    for (const [k, v] of Object.entries(set)) u[k].value = v;
    if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height);
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
    try {
      renderer.setRenderTarget(this.target); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.autoClear = false;
      for (const wall of p.shardMove === 2 && set.uAmount > 0 ? [0, 1] : [0]) { u.uWall.value = wall; this.material.uniformsNeedUpdate = true; renderer.render(this.scene, this.camera); }
    } finally { renderer.setClearColor(clear, alpha); renderer.autoClear = auto; }
    return this.target.texture;
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); for (const w of this.walls.values()) w.geometry.dispose(); this.walls.clear(); }
}

/** Fronts, backs and sides of every piece. aHome: the piece's middle and two random numbers; aKind: 0 to 1 from middle to edge, then 0 on a face and 1 on a side. */
function shardGeometry(shards: Shard[]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], home: number[] = [], kind: number[] = [];
  for (const { x, y, points, rand } of shards) {
    const second = rand * 17.31 % 1, put = (px: number, py: number, z: number, n: number[], edge: number, side: number) => { position.push(px, py, z); normal.push(...n); home.push(x, y, rand, second); kind.push(edge, side, 0); };
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], ax = a[0] - x, ay = a[1] - y, bx = b[0] - x, by = b[1] - y, l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-6) return;
      put(0, 0, 0, [0, 0, 1], 0, 0); put(ax, ay, 0, [0, 0, 1], 1, 0); put(bx, by, 0, [0, 0, 1], 1, 0);
      put(0, 0, -1, [0, 0, -1], 0, 1); put(bx, by, -1, [0, 0, -1], 1, 1); put(ax, ay, -1, [0, 0, -1], 1, 1);
      const n = [(by - ay) / l, (ax - bx) / l, 0];
      for (const [px, py, z] of [[ax, ay, 0], [ax, ay, -1], [bx, by, -1], [ax, ay, 0], [bx, by, -1], [bx, by, 0]]) put(px, py, z, n, 1, 1);
    });
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['aHome', home, 4], ['aKind', kind, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  return g;
}

/** The light behind the wall, where the pieces let it past, and the shafts it throws forward. */
export const fractureGLSL = lightOutGLSL + /* glsl */`
void main(){
 vec2 uv=sourceUV(vUv),strike=vec2(uShardX,uShardY)*.5,q=(uv-.5)*vec2(uAspect,1.)*uScale;float time=uMotion>0.?uPhase/TAU:0.;
 vec2 at=spin(uRotation)*q-vec2(strike.x*uAspect,strike.y);float r=length(at)/length(vec2(uAspect*.5,.5));
 vec4 wall=texture2D(uPatternTexture,vUv);
 // A wall that only cracks needs strong light everywhere; one that flies open shows a small hot core in the dark.
 float wide=uShardMove>.5&&uShardMove!=2.?1.:0.;vec3 behind=hue5(smoothstep(.05,1.,r)*.2-uShardCycle*time)*mix(.3+2.2*exp(-r*2.6),.004+8.*exp(-r*13.)+.30*exp(-r*5.5),wide)*uShardLight;
 vec3 light=wall.rgb+behind*wall.a;
 if(uShardRays>0.){
  vec2 to=sourceScreenUV((transpose(spin(uRotation))*vec2(strike.x*uAspect,strike.y))/uScale/vec2(uAspect,1.)+.5);
  float shake=hash21(gl_FragCoord.xy),sum=0.,all=0.;
  for(int i=0;i<28;i++){float t=(float(i)+shake)/28.,w=pow(1.-t,1.4);sum+=texture2D(uPatternTexture,mix(vUv,to,t*.85)).a*w;all+=w;}
  light+=hue5(.04-uShardCycle*time)*pow(sum/all,1.3)*uShardLight*uShardRays*mix(.33+2.*exp(-r*1.6),1.*exp(-r*3.5),wide);
 }
 if(uShardSparks>0.){
  // Sparks thrown out of the break on every beat. Each keeps to its own thin wedge, so one look per ring finds it.
  float around=atan(at.y,at.x)/TAU+.5,far=length(at),px=length(fwidth(at));
  for(int i=0;i<5;i++){
   float n=17.+9.*float(i),x=around*n,cell=mod(floor(x),n);vec2 h=hash22(vec2(cell,float(i)*7.+3.));float h2=hash21(vec2(cell+31.,float(i)*5.));
   float f=fract(time*floor(uShardBeats+.5)-h.x*.45*(.3+uShardStagger)-float(i)*.03),reach=(.35+1.1*h2)*(1.-pow(1.-f,2.6)),across=(fract(x)-.25-.5*h.y)/n*TAU*far,w=max(.0016+.0016*h2,px*.7),len=.012+.10*pow(1.-f,3.)*h2,along=(far-reach);
   along=along>0.?along/(w*1.5):along/len;
   light+=hue5(.1+.35*f+h.y*.12-uShardCycle*time)*exp(-across*across/(w*w)-along*along)*(.0022/w)*pow(1.-f,1.3)*smoothstep(0.,.04,f)*(.6+.4*sin(TAU*(h.x*5.+f*9.)))*12.*uShardSparks;
  }
 }
 outputLight(light);
}`;
