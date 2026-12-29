import * as THREE from 'three';
import type { Layer } from '../shared/types';
import { LoopHold, loopFrame, type LoopKind } from '../core/loop-looks';
import { LOOP_SHADERS } from './loop-looks-glsl';
import { sourceViewMatrix } from './source-view';

/** Rows a live drawing has at most; a bigger picture is enlarged from it. Stills and exports are drawn in full. */
const LIVE_ROWS: Record<LoopKind, number> = { masks: 2160, clay: 900, paperstage: 1440, brush: 1080, dancers: 1440 };
interface Kept { target: THREE.WebGLRenderTarget; key: string; seen: number; hold: LoopHold }

/** Draws one of the five hand-made loops into a texture, and only when its drawing changes. */
export class LoopLookRenderer {
  private readonly kept = new Map<string, Kept>();
  private readonly passes = new Map<LoopKind, THREE.RawShaderMaterial>();
  private readonly camera = new THREE.Camera();
  private readonly scene = new THREE.Scene();
  private readonly from = new THREE.Matrix3();
  private readonly colours = Array.from({ length: 6 }, () => new THREE.Vector3());
  private readonly sheet: THREE.Mesh;
  private frame = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new THREE.Mesh(geometry); this.sheet.frustumCulled = false; this.scene.add(this.sheet);
  }
  private pass(kind: LoopKind): THREE.RawShaderMaterial {
    let m = this.passes.get(kind);
    if (!m) this.passes.set(kind, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: LOOP_SHADERS[kind],
      uniforms: { uFrom: { value: this.from }, uC: { value: this.colours } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }));
    return m;
  }

  /** loop: how long the loop really lasts. live: a picture that is playing. plain: drawn at many moments a frame, so without any memory. */
  draw(renderer: THREE.WebGLRenderer, layer: Layer, kind: LoopKind, localPhase: number, width: number, height: number, loop: number, live: boolean, plain: boolean): THREE.Texture {
    const p = layer.params, playing = live && !plain, kept = this.keep(plain ? layer.id + '#plain' : layer.id), f = loopFrame(kind, p, localPhase, loop, plain ? undefined : kept.hold, playing);
    // Clay's edges are only smooth against the backdrop, so a still or an export is drawn double and halved.
    const soft = live ? Math.min(1, LIVE_ROWS[kind] / height) : kind === 'clay' ? Math.max(1, Math.min(2, 8192 / Math.max(width, height))) : 1, w = Math.max(1, Math.round(width * soft)), h = Math.max(1, Math.round(height * soft)), { transform } = layer;
    // While it plays, a slider or the sound is taken up by the next drawing. That is what holding a drawing means.
    const key = [kind, w, h, f.drawing, layer.palette, transform.x, transform.y, transform.scale, transform.rotation, playing && p.motion > 0 ? '' : JSON.stringify(p)].join();
    if (kept.key === key) return kept.target.texture;
    kept.key = '';
    const aspect = width / height, zoom = p.scale / transform.scale, c = Math.cos(p.rotation) * p.scale, s = Math.sin(p.rotation) * p.scale;
    // From the frame to the paper: two high, the middle at 0.
    this.from.set(2 * aspect * c, -2 * s, s - aspect * c, 2 * aspect * s, 2 * c, -aspect * s - c, 0, 0, 1).multiply(sourceViewMatrix(transform, aspect));
    // The shaders count ground, second ground, three colours, dark; the layer's last swatch is its background, as in every instrument.
    [5, 4, 0, 1, 2, 3].forEach((from, i) => { const v = new THREE.Color(layer.palette[from]).convertLinearToSRGB(); this.colours[i].set(v.r, v.g, v.b); });
    if (kept.target.width !== w || kept.target.height !== h) kept.target.setSize(w, h);
    const m = this.pass(kind), values: Record<string, unknown> = { uAspect: aspect, uPx: 1.6 / h * zoom, uB: f.beat, uL: f.beats, uD: f.n % 97, uE: f.energy, uS: f.strange, uHit: f.hit, uGround: p.backgroundOpacity, uG: f.genes, uO: f.options, ...f.parts };
    if (kind === 'masks') values.uWide = zoom * Math.hypot(1, Math.min(aspect, 1 / aspect)) / 1.2;
    for (const [k, value] of Object.entries(values)) (m.uniforms[k] ??= { value: null }).value = value;
    const auto = renderer.autoClear, bound = renderer.getRenderTarget(); renderer.autoClear = false;
    try { this.sheet.material = m; renderer.setRenderTarget(kept.target); renderer.render(this.scene, this.camera); kept.key = key; }
    finally { renderer.autoClear = auto; renderer.setRenderTarget(bound); }
    return kept.target.texture;
  }
  /** Each layer keeps its last drawing. The one unused longest makes way. */
  private keep(id: string): Kept {
    let kept = this.kept.get(id);
    if (!kept) {
      if (this.kept.size >= 5) { const [old, k] = [...this.kept].sort((a, b) => a[1].seen - b[1].seen)[0]; k.target.dispose(); this.kept.delete(old); }
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.colorSpace = THREE.NoColorSpace; this.kept.set(id, kept = { target, key: '', seen: 0, hold: new LoopHold() });
    }
    kept.seen = ++this.frame; return kept;
  }
  /** The kept drawings went with the graphics context. */
  resetGpuHistory(): void { for (const k of this.kept.values()) k.key = ''; }
  dispose(): void { for (const k of this.kept.values()) k.target.dispose(); this.kept.clear(); for (const m of this.passes.values()) m.dispose(); this.sheet.geometry.dispose(); }
}
