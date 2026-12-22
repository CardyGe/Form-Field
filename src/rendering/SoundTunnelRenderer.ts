import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { builtInSound, discsAway, TUNNEL_BANDS, TUNNEL_MAX_DISCS, tunnelFrame } from '../core/sound-tunnel';
import { lightTarget } from './bloom';
import { sourceViewMatrix } from './source-view';

/** What live sound was heard this long ago in a band, and how far it has taken over from the built-in rhythm. */
export interface TunnelSound { mix: number; at(secondsAgo: number, band: number): number }

/** Rings and dots per ring of a disc, by Dot density 1..5. */
export const TUNNEL_DOTS = [[26, 110], [34, 150], [44, 190], [54, 240], [66, 300]] as const;

/**
 * Discs of glowing dots standing in a row. Every dot is placed by the vertex shader from its own number, and adds its
 * light to a half-float target that the instrument's shader body then turns into colour.
 */
export class SoundTunnelRenderer {
  private readonly light = lightTarget();
  private readonly heard = new Float32Array(TUNNEL_BANDS * TUNNEL_MAX_DISCS);
  private readonly heardTexture = new THREE.DataTexture(this.heard, TUNNEL_BANDS, TUNNEL_MAX_DISCS, THREE.RedFormat, THREE.FloatType);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */`
      precision highp float; precision highp int;
      uniform sampler2D uHeard; uniform mat3 uInverse; uniform vec3 uPalette[6];
      uniform int uDiscs,uRings,uSpokes,uShift,uWrap; uniform vec2 uRoll;
      uniform float uAspect,uHeight,uSlide,uPhase,uYaw,uTilt,uDistance,uSpin,uSpacing,uHole,uRipple,uFolds,uGrain,uSize,uGain,uHaze,uZoom,uSeed,uFocus;
      varying vec3 vLight; varying float vSoft;
      const float TAU=6.28318530718;
      float hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)+uSeed*.000017);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float heard(float t){float x=clamp(t,0.,1.)*${TUNNEL_BANDS - 1}.;int i=int(x);float f=x-float(i);
        return mix(texelFetch(uHeard,ivec2(i,gl_VertexID/(uRings*uSpokes)),0).r,texelFetch(uHeard,ivec2(min(i+1,${TUNNEL_BANDS - 1}),gl_VertexID/(uRings*uSpokes)),0).r,f*f*(3.-2.*f));}
      vec3 ramp(float t){float q=clamp(t,0.,1.)*4.;int i=min(int(q),3);return mix(uPalette[i],uPalette[i+1],smoothstep(0.,1.,q-float(i)));}
      void main(){
        int perDisc=uRings*uSpokes,disc=gl_VertexID/perDisc,ring=(gl_VertexID%perDisc)/uSpokes,spoke=gl_VertexID%uSpokes;
        // The disc's own number: it keeps its grain while it travels, and the row repeats once a loop.
        int own=disc-uShift;if(uWrap>0)own=((own%uWrap)+uWrap)%uWrap;
        vec3 id=vec3(float(own)+7.,float(ring)+3.,float(spoke));
        float slot=float(disc)+uSlide,along=slot-.5*float(uDiscs-1);
        float t=clamp((float(ring)+uGrain*(hash(id)-.5)*1.6)/float(uRings-1),0.,1.);
        float a=TAU*(float(spoke)+.5*float(ring&1)+uGrain*(hash(id+71.)-.5))/float(uSpokes);
        // Whole numbers of folds round the disc and of turns per loop: no seam in either.
        float h=heard(t),m=uFolds;
        float w1=cos(m*a+along*.46+uPhase),w2=cos((m+2.)*a-along*.33-2.*uPhase+t*3.),w3=cos((2.*m+1.)*a+along*.71+uPhase+t*6.);
        float fold=.5*w1+.32*w2+.24*w3;
        float push=uRipple*(h*(.22+fold)+.035*w2);
        float radius=mix(uHole,1.,t)*(1.+uRipple*(.13*h*w1+.02*w3));
        // Bass swells the whole disc, so a kick runs down the row as a bulge.
        radius*=1.+uRipple*.16*heard(.08);
        vec3 p=vec3(cos(a+uSpin)*radius,sin(a+uSpin)*radius,along*uSpacing+push*.42);
        // Turn the tunnel in front of a still camera.
        p.xz=mat2(cos(uYaw),-sin(uYaw),sin(uYaw),cos(uYaw))*p.xz;
        p.yz=mat2(cos(uTilt),sin(uTilt),-sin(uTilt),cos(uTilt))*p.yz;
        float depth=uDistance-p.z;
        vec2 screen=mat2(uRoll.x,uRoll.y,-uRoll.y,uRoll.x)*p.xy*uZoom/max(depth,1e-3)*2.1/vec2(uAspect,1.);
        gl_Position=vec4((uInverse*vec3(screen*.5+.5,1.)).xy*2.-1.,0.,1.);
        float size=uSize*uHeight*min(1./max(depth,.35),2.2)*uZoom;
        float blur=uFocus*uHeight*.03*max(1./max(depth,.35)-.55,0.)*uZoom,sharp=size;size=length(vec2(size,blur));
        // Under a pixel and a half a dot keeps its size and gives up light instead, so it cannot sparkle.
        float drawn=clamp(size,1.6,48.);
        gl_PointSize=drawn;
        // The soft edge is about a pixel wide, so it eats more of a small dot. Dividing by the area left keeps a 4K export as bright as the preview.
        vSoft=1.-2.4*min(1./drawn,.4);vSoft*=1.-smoothstep(1.,3.,size/sharp);
        float w=1.-vSoft,area=vSoft*vSoft+vSoft*w+.3*w*w;
        float ends=smoothstep(0.,2.5,slot)*smoothstep(0.,2.5,float(uDiscs)-slot);
        float near=smoothstep(.12,.9,depth),far=exp(-uHaze*max(depth-1.5,0.));
        float light=uGain*.55/area*min(1.,size*size/(drawn*drawn))*sharp*sharp/(size*size)*ends*near*far*(.42+1.35*h)*(.75+.5*hash(id+19.));
        vLight=ramp(t-.12*h+uHaze*.9*(1.-exp(-.22*max(depth-2.,0.))))*light;
        if(light<1e-4)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */`
      precision highp float; varying vec3 vLight; varying float vSoft;
      void main(){float d=length(gl_PointCoord-.5)*2.,a=1.-smoothstep(vSoft,1.,d);if(a<=0.)discard;gl_FragColor=vec4(vLight*a,1.);}`,
    uniforms: {
      uHeard: { value: this.heardTexture }, uInverse: { value: new THREE.Matrix3() }, uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, uRoll: { value: new THREE.Vector2(1, 0) },
      ...Object.fromEntries(['uDiscs', 'uRings', 'uSpokes', 'uShift', 'uWrap', 'uAspect', 'uHeight', 'uSlide', 'uPhase', 'uYaw', 'uTilt', 'uDistance', 'uSpin', 'uSpacing', 'uHole', 'uRipple', 'uFolds', 'uGrain', 'uSize', 'uGain', 'uHaze', 'uZoom', 'uSeed', 'uFocus'].map(k => [k, { value: 0 }])),
    },
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
  });

  constructor() {
    this.heardTexture.minFilter = this.heardTexture.magFilter = THREE.NearestFilter;
    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  /** The light of every dot, before colour grading. */
  draw(renderer: THREE.WebGLRenderer, layer: Layer, localPhase: number, width: number, height: number, sound?: TunnelSound): THREE.Texture {
    const p = layer.params, u = this.material.uniforms, f = tunnelFrame(p, localPhase), aspect = width / height;
    const live = sound && p.motion > 0 ? sound.mix * p.soundReact : 0, beats = Math.round(p.soundBeats);
    for (let d = 0; d < f.discs; d++) {
      const away = discsAway(d + f.slide, f.discs, p.soundStart);
      for (let b = 0; b < TUNNEL_BANDS; b++) {
        const own = live < 1 ? builtInSound(f.phase, beats, away, b) : 0;
        this.heard[d * TUNNEL_BANDS + b] = live > 0 ? own + (sound!.at(away * p.soundDelay, b) - own) * live : own;
      }
    }
    this.heardTexture.needsUpdate = true;
    const [rings, spokes] = TUNNEL_DOTS[Math.max(0, Math.min(TUNNEL_DOTS.length - 1, Math.round(p.soundDots) - 1))];
    this.geometry.setDrawRange(0, f.discs * rings * spokes);
    (u.uInverse.value as THREE.Matrix3).copy(sourceViewMatrix(layer.transform, aspect)).invert();
    (u.uPalette.value as THREE.Color[]).forEach((c, i) => c.set(layer.palette[i]));
    (u.uRoll.value as THREE.Vector2).set(Math.cos(p.rotation), Math.sin(p.rotation));
    const set: Record<string, number> = {
      uDiscs: f.discs, uRings: rings, uSpokes: spokes, uShift: f.shift, uWrap: f.wrap, uAspect: aspect, uHeight: height, uSlide: f.slide, uPhase: f.phase,
      uYaw: f.yaw, uTilt: f.tilt, uDistance: f.distance, uSpin: f.spin, uSpacing: p.soundSpacing, uHole: p.soundHole, uRipple: p.soundRipple, uFolds: Math.round(p.soundFolds),
      uGrain: p.soundGrain, uSize: .0058 * p.soundDotSize, uHaze: p.soundHaze * .35, uZoom: 1 / p.scale, uSeed: p.seed % 1_000_003, uFocus: p.soundFocus,
      // The same light however many dots share it.
      uGain: 3.4 * p.soundLight * (TUNNEL_DOTS[2][0] * TUNNEL_DOTS[2][1]) / (rings * spokes),
    };
    // The layer's own size scales the dots with the picture.
    set.uHeight *= layer.transform.scale;
    for (const [k, v] of Object.entries(set)) u[k].value = v;
    if (this.light.width !== width || this.light.height !== height) this.light.setSize(width, height);
    renderer.setRenderTarget(this.light);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    return this.light.texture;
  }

  dispose(): void { this.geometry.dispose(); this.material.dispose(); this.heardTexture.dispose(); this.light.dispose(); }
}
