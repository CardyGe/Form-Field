import * as THREE from 'three';
import { fullscreenVertex } from './shaders';
import { strataAcross, strataDrawFragment, strataLayFragment, strataRays, strataSumFragment, type StrataSettings } from './strata';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
/** The most samples on a ray and rays in a frame: three passes over blocks of eight reach it, and 4K needs no more. */
const MOST = 4096;

function program(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: fullscreenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
}
function sums(): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
}

/** Runs Strata's passes (see strata.ts) on any picture. Keeps nothing between frames but its targets. */
export class StrataPass {
  /** How many times the sum targets changed size, for the checks. */
  reallocations = 0;
  private readonly rays = {
    uAspect: { value: 1 }, uBase: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uCentre: { value: new THREE.Vector2() },
    uStart: { value: new THREE.Vector2() }, uStep: { value: new THREE.Vector2(1, 1) }, uShape: { value: 0 }, uSamples: { value: 1 }, uRays: { value: 1 },
  };
  private readonly lay = program(strataLayFragment, { ...this.rays, uSource: { value: null }, uBlack: { value: 0 }, uCarry: { value: 0 } });
  private readonly sum = program(strataSumFragment, { uSum: { value: null }, uBlocks: { value: null }, uStage: { value: 0 }, uReach: { value: 1 } });
  private readonly ink = program(strataDrawFragment, {
    ...this.rays, uSource: { value: null }, uSum: { value: null }, uPivot: { value: 0 }, uDensity: { value: 1 }, uLineWidth: { value: 1 }, uFill: { value: 0 },
    uShade: { value: 0 }, uGround: { value: 1 }, uDots: { value: 0 }, uSpread: { value: 0 }, uLines: { value: 0 }, uTurns: { value: 0 }, uAmount: { value: 1 }, uPixel: { value: 1 },
    uWrap: { value: 0 }, uCount: { value: 1 }, uColours: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
  });
  /** For compiling before the first frame. */
  readonly programs = [this.lay, this.sum, this.ink];
  private readonly pair = [sums(), sums()];
  /** Totals of whole blocks of eight samples. */
  private readonly blocks = [sums(), sums()];
  private readonly output = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

  constructor() { this.output.texture.colorSpace = THREE.LinearSRGBColorSpace; }

  /** `source` is premultiplied and linear; so is the result. `most` is the GPU's largest target side. */
  render(source: THREE.Texture, s: StrataSettings, width: number, height: number, most: number, draw: Draw): THREE.Texture {
    // Large enough for any angle or centre at this frame size, so turning or dragging never reallocates.
    const side = Math.min(MOST, most, Math.ceil(Math.hypot(width, height) / 256) * 256); // in steps, so a shape being resized rarely reallocates
    if (this.pair[0].width !== side) { for (const rt of this.pair) rt.setSize(side, side); for (const rt of this.blocks) rt.setSize(Math.ceil(side / 8), side); this.reallocations++; }
    if (this.output.width !== width || this.output.height !== height) this.output.setSize(width, height);
    const aspect = width / height, r = this.rays;
    const g = s.shape === 1 ? strataRays(aspect, height, s.centreX, s.centreY, s.pivot, side) : strataAcross(aspect, height, s.angle, s.pivot, side);
    const blocks = Math.ceil(g.samples / 8);
    for (const rt of this.pair) rt.viewport.set(0, 0, g.samples, g.rays);
    for (const rt of this.blocks) rt.viewport.set(0, 0, blocks, g.rays);
    r.uAspect.value = aspect; r.uBase.value = g.base; r.uDir.value.fromArray(g.dir); r.uCentre.value.fromArray(g.centre);
    r.uStart.value.fromArray(g.start); r.uStep.value.fromArray(g.step); r.uShape.value = g.shape; r.uSamples.value = g.samples; r.uRays.value = g.rays;
    const lay = this.lay.uniforms, sum = this.sum.uniforms, u = this.ink.uniforms;
    lay.uSource.value = source; lay.uBlack.value = s.black; lay.uCarry.value = s.carry;
    const [total, within] = this.pair;
    let [from, to] = this.blocks;
    draw(this.lay, total);
    sum.uStage.value = 0; sum.uSum.value = total.texture; sum.uBlocks.value = from.texture; draw(this.sum, within);
    sum.uStage.value = 1; sum.uSum.value = within.texture;
    for (let reach = 1; reach < Math.max(2, blocks); reach *= 8) { sum.uBlocks.value = from.texture; sum.uReach.value = reach; draw(this.sum, to); [from, to] = [to, from]; }
    sum.uStage.value = 2; sum.uBlocks.value = from.texture; draw(this.sum, total);
    u.uSource.value = source; u.uSum.value = total.texture; u.uPivot.value = g.pivot; u.uWrap.value = Number(g.wrap);
    u.uPixel.value = height / 1080; u.uLineWidth.value = s.width * height / 1080;
    u.uDensity.value = s.density; u.uFill.value = s.fill; u.uShade.value = s.shade; u.uGround.value = s.ground; u.uDots.value = s.dots; u.uSpread.value = s.spread;
    u.uLines.value = s.lines; u.uTurns.value = s.turns; u.uAmount.value = s.amount;
    const colours = u.uColours.value as THREE.Vector3[];
    u.uCount.value = Math.min(colours.length, s.colours.length);
    s.colours.slice(0, colours.length).forEach((c, i) => colours[i].fromArray(c));
    draw(this.ink, this.output);
    // Hold on to no one else's texture between frames.
    lay.uSource.value = u.uSource.value = u.uSum.value = sum.uSum.value = sum.uBlocks.value = null;
    return this.output.texture;
  }

  /** Frees the targets and keeps the programs. */
  release(): void { for (const rt of [...this.pair, ...this.blocks, this.output]) rt.setSize(1, 1); }

  dispose(): void { for (const item of [...this.pair, ...this.blocks, this.output, ...this.programs]) item.dispose(); }
}
