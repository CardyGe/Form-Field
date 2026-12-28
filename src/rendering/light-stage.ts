import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { INSTRUMENT_PARAMETERS, type InstrumentKind } from '../core/instruments';
import { sourceViewMatrix } from './source-view';
import { hueGLSL } from './light-out';

const TAU = Math.PI * 2, name = (key: string) => 'u' + key[0].toUpperCase() + key.slice(1);

/** What the instruments built from real shapes share: their settings as uniforms, one way from space to the frame, and one target of light. */
export const stageGLSL = (kind: InstrumentKind) => /* glsl */`
precision highp float;precision highp int;
${INSTRUMENT_PARAMETERS[kind].map(d => `uniform float ${name(d.key)};`).join('')}
uniform vec3 uPalette[6];uniform mat3 uInverse;uniform vec2 uRoll;uniform float uAspect,uHeight,uTime,uSeed;
const float PI=3.14159265359,TAU=6.28318530718;
${hueGLSL}
// Whole numbers in, three random numbers out; stays random into the hundreds of thousands.
vec3 hash3(float n){
 uvec3 v=uvec3(uint(max(n,0.)),uint(uSeed),uint(max(n,0.))^0x9E37u)*1664525u+1013904223u;
 v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return vec3(v>>8u)/16777216.;
}
float hash1(float n){return hash3(n).x;}
// Smooth noise that repeats after wrap cells across.
float ringNoise(vec2 p,float wrap){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 x=mod(vec2(i.x,i.x+1.),wrap);
 return mix(mix(hash1(x.x+i.y*571.+9000.),hash1(x.y+i.y*571.+9000.),f.x),mix(hash1(x.x+i.y*571.+9571.),hash1(x.y+i.y*571.+9571.),f.x),f.y);}
mat2 turn2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
// p: right, up, and how far in front of the eye. A thing one high fills the frame from lens away.
vec4 stagePlace(vec3 p,float lens){
 vec2 screen=mat2(uRoll.x,-uRoll.y,uRoll.y,uRoll.x)*p.xy*lens/uScale*2./vec2(uAspect,1.);
 // Kept undivided, so a shape that reaches the eye is cut cleanly as it goes past.
 vec2 view=(uInverse*vec3(screen*.5+.5*p.z,p.z)).xy*2.-p.z;
 return vec4(view,(clamp(p.z/60.,0.,1.)*2.-1.)*p.z,p.z);
}
// A pixel's width at that distance, in the units of p.
float stagePixel(float away,float lens){return max(away,1e-3)*uScale/(lens*uHeight);}
`;

export const ADD_LIGHT = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, toneMapped: false } as const;

/** One instrument's shapes, drawn into a half-float target its shader body then turns into the picture. */
export class LightStage {
  readonly target: THREE.WebGLRenderTarget;
  readonly scene = new THREE.Scene();
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly camera = new THREE.Camera();
  constructor(private readonly kind: InstrumentKind, options: { samples?: number; depth?: boolean } = {}) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: options.samples ?? 0, depthBuffer: options.depth ?? false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.target.texture.colorSpace = THREE.NoColorSpace;
    this.uniforms = { uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, uInverse: { value: new THREE.Matrix3() }, uRoll: { value: new THREE.Vector2(1, 0) } };
    for (const key of ['uAspect', 'uHeight', 'uTime', 'uSeed', ...INSTRUMENT_PARAMETERS[kind].map(d => name(d.key))]) this.uniforms[key] = { value: 0 };
  }
  material(vertex: string, fragment: string, extra: Record<string, THREE.IUniform> = {}, options: THREE.ShaderMaterialParameters = ADD_LIGHT): THREE.ShaderMaterial {
    const head = stageGLSL(this.kind);
    return new THREE.ShaderMaterial({ vertexShader: head + vertex, fragmentShader: head + fragment, uniforms: { ...this.uniforms, ...extra }, toneMapped: false, ...options });
  }
  add(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; this.scene.add(mesh); return mesh;
  }
  set(layer: Layer, localPhase: number, width: number, height: number): void {
    const p = layer.params, u = this.uniforms;
    for (const d of INSTRUMENT_PARAMETERS[this.kind]) u[name(d.key)].value = p[d.key];
    (u.uPalette.value as THREE.Color[]).forEach((c, i) => c.set(layer.palette[i]));
    (u.uInverse.value as THREE.Matrix3).copy(sourceViewMatrix(layer.transform, width / height)).invert();
    (u.uRoll.value as THREE.Vector2).set(Math.cos(p.rotation), Math.sin(p.rotation));
    // The layer's own size scales thin lines with the picture.
    u.uAspect.value = width / height; u.uHeight.value = height * layer.transform.scale; u.uTime.value = p.motion > 0 ? localPhase / TAU : 0; u.uSeed.value = p.seed % 1_000_003;
    if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height);
  }
  /** Draws the scene on black. `between` runs with the target open, for shapes that are drawn more than once. */
  render(renderer: THREE.WebGLRenderer, between?: (draw: () => void) => void): THREE.Texture {
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
    try {
      renderer.setRenderTarget(this.target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false;
      const draw = () => renderer.render(this.scene, this.camera);
      if (between) between(draw); else draw();
    } finally { renderer.setClearColor(clear, alpha); renderer.autoClear = auto; }
    return this.target.texture;
  }
  dispose(): void {
    this.target.dispose();
    for (const mesh of this.scene.children as THREE.Mesh[]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
  }
}
