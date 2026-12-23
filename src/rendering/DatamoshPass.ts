import * as THREE from 'three';
import { moshBegins, moshFragment, moshHealed, moshLumaFragment, moshMotionFragment } from './datamosh';
import { fullscreenVertex } from './shaders';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
/** One frame of a layer's history: the moshed picture and the motion that dragged it there. */
interface Twin { picture: THREE.WebGLRenderTarget; motion: THREE.WebGLRenderTarget; started: boolean; frame: number; run: number }
/** The height the motion search reads the picture at. */
const SEARCH_LINES = 270;

function program(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: fullscreenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
}
function made(filter: THREE.MinificationTextureFilter & THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: filter, magFilter: filter, generateMipmaps: false });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
}

/** Runs Datamosh (see datamosh.ts) beside a layer's Feedback history: each of its targets, a frame of the plain layer, has a moshed twin here. */
export class DatamoshPass {
  private readonly twins = new WeakMap<THREE.WebGLRenderTarget, Twin>();
  private readonly luma = made(THREE.LinearFilter);
  private readonly shrink = program(moshLumaFragment, { uNow: { value: null }, uBefore: { value: null }, uTexel: { value: new THREE.Vector2() } });
  private readonly search = program(moshMotionFragment, { uLuma: { value: this.luma.texture }, uHeld: { value: null }, uCells: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uBlock: { value: 1 }, uHold: { value: 0 } });
  private readonly drag = program(moshFragment, {
    uNow: { value: null }, uBefore: { value: null }, uMotion: { value: null }, uCells: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uBlock: { value: 1 },
    uAmount: { value: 1 }, uPush: { value: 1 }, uSmooth: { value: 0 }, uWrong: { value: 0 }, uDetail: { value: 0 }, uHealed: { value: 0 }, uFrame: { value: 0 }, uSeed: { value: 0 },
  });
  /** For compiling before the first frame. */
  readonly programs = [this.shrink, this.search, this.drag];

  private twin(rt: THREE.WebGLRenderTarget): Twin {
    let twin = this.twins.get(rt);
    if (!twin) this.twins.set(rt, twin = { picture: made(THREE.LinearFilter), motion: made(THREE.NearestFilter), started: false, frame: 0, run: 0 });
    return twin;
  }

  /**
   * One loop frame. `from` and `to` hold the plain layer a frame ago and now; their twins the output then and now. `whole` draws the
   * picture a whole-picture frame starts from. A history that has just begun starts from the live picture, wherever it falls.
   */
  step(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, p: Record<string, number>, at: { frame: number; total: number; run: number; since: number; span: number }, draw: Draw, copy: (source: THREE.Texture, to: THREE.WebGLRenderTarget) => void, whole: () => THREE.Texture): void {
    const before = this.twin(from), now = this.twin(to), { width, height } = to, aspect = width / height;
    const block = Math.min(120, Math.max(8, p.moshBlock ?? 24)) / 1080, columns = Math.ceil(aspect / block - 1e-6), rows = Math.ceil(1 / block - 1e-6);
    if (now.picture.width !== width || now.picture.height !== height) now.picture.setSize(width, height);
    if (now.motion.width !== columns || now.motion.height !== rows) now.motion.setSize(columns, rows);
    const begins = before.started ? moshBegins(before, at, at.total) : at.since === 0;
    now.started = true; now.frame = at.frame; now.run = at.run;
    if (begins || !before.started) { copy(begins ? whole() : to.texture, now.picture); return; }
    const s = this.search.uniforms, u = this.drag.uniforms;
    // Repeating a motion keeps the first push going, long after the picture has stopped or turned.
    const hold = Math.max(1, Math.round(p.moshHold ?? 1)), held = (at.since - 1) % hold !== 0 && before.motion.width === columns && before.motion.height === rows;
    if (!held) {
      const lumaWidth = Math.round(SEARCH_LINES * aspect);
      if (this.luma.width !== lumaWidth || this.luma.height !== SEARCH_LINES) this.luma.setSize(lumaWidth, SEARCH_LINES);
      const l = this.shrink.uniforms;
      l.uNow.value = to.texture; l.uBefore.value = from.texture; (l.uTexel.value as THREE.Vector2).set(1 / lumaWidth, 1 / SEARCH_LINES);
      draw(this.shrink, this.luma);
      l.uNow.value = l.uBefore.value = null;
    }
    s.uHeld.value = before.motion.texture; s.uHold.value = Number(held); (s.uCells.value as THREE.Vector2).set(columns, rows); s.uAspect.value = aspect; s.uBlock.value = block;
    draw(this.search, now.motion);
    u.uNow.value = to.texture; u.uBefore.value = before.picture.texture; u.uMotion.value = now.motion.texture;
    (u.uCells.value as THREE.Vector2).set(columns, rows); (u.uSize.value as THREE.Vector2).set(width, height); u.uAspect.value = aspect; u.uBlock.value = block;
    u.uAmount.value = p.moshAmount ?? 0; u.uPush.value = p.moshPush ?? 1; u.uSmooth.value = p.moshSmooth ?? 0; u.uWrong.value = p.moshWrong ?? 0; u.uDetail.value = p.moshDetail ?? 0;
    u.uHealed.value = moshHealed(at.since, at.span, p.moshHeal ?? 0); u.uFrame.value = at.frame; u.uSeed.value = Math.floor((p.seed ?? 0) % 1000);
    draw(this.drag, now.picture);
    s.uHeld.value = u.uNow.value = u.uBefore.value = u.uMotion.value = null;
  }

  /** The moshed twin of a history target. */
  texture(rt: THREE.WebGLRenderTarget): THREE.Texture { return this.twin(rt).picture.texture; }
  /** The history starts again here. */
  forget(rt: THREE.WebGLRenderTarget): void { const twin = this.twins.get(rt); if (twin) twin.started = false; }
  /** A history target was replaced by one of another size. */
  carry(old: THREE.WebGLRenderTarget, moved: THREE.WebGLRenderTarget, copy: (source: THREE.Texture, to: THREE.WebGLRenderTarget) => void): void {
    const twin = this.twins.get(old);
    if (!twin) return;
    const picture = made(THREE.LinearFilter);
    picture.setSize(moved.width, moved.height);
    copy(twin.picture.texture, picture);
    twin.picture.dispose();
    this.twins.delete(old); this.twins.set(moved, { ...twin, picture });
  }
  free(rt: THREE.WebGLRenderTarget): void { const twin = this.twins.get(rt); twin?.picture.dispose(); twin?.motion.dispose(); this.twins.delete(rt); }
  dispose(): void { this.luma.dispose(); for (const item of this.programs) item.dispose(); }
}
