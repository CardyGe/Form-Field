import * as THREE from 'three';
import type { MorphParams } from './params';
import { MorphDirector } from './director';
import { formAt } from './forms';
import { advectFragment, resampleFragment, seedFragment, stepFragment } from './solver-shaders';
import { accumulateSteps, stableStep } from './stability';

/** What the engine needs from the host's pass helper. The app's `Passes` class satisfies it. */
export interface GpuPasses {
  readonly renderer: THREE.WebGLRenderer;
  material(fragment: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial;
  draw(material: THREE.ShaderMaterial, output: THREE.WebGLRenderTarget | null): void;
  pair(width: number, height: number, options: { float?: boolean; nearest?: boolean }): { read: THREE.WebGLRenderTarget; write: THREE.WebGLRenderTarget; swap(): void; setSize(width: number, height: number): void; dispose(): void };
}
export interface MorphInput {
  flow: THREE.Texture | null; people: THREE.Texture | null; impulse: number; seedBurst: number;
  /** The space around people (Live's BodyField), for an engine made with `bodies`: whoever is there becomes the form the pattern grows from. */
  body?: THREE.Texture | null;
}

/** Shaders that know about people are separate programs, so Studio and Map draw exactly what they always have. */
export const withBodies = (fragment: string, bodies: boolean): string => bodies ? '#define BODIES\n' + fragment : fragment;

/** Simulation time per second of real time at Speed 1. */
const SIM_RATE = 60;
const MAX_STEPS = 12;
const WARMUP_FRAMES = 100;
/** How far Streaming at 1 carries the pattern, in simulation pixels per second. */
const FLOW_TEXELS = 42;

export class MorphSolver {
  private readonly state: ReturnType<GpuPasses['pair']>;
  private readonly director: MorphDirector;
  private readonly seedMaterial: THREE.ShaderMaterial;
  private readonly stepMaterial: THREE.ShaderMaterial;
  private readonly advectMaterial: THREE.ShaderMaterial;
  private readonly resampleMaterial: THREE.ShaderMaterial;
  private maxSteps = MAX_STEPS;
  /** Stripe widths are set for 576 lines, so a change of simulation size keeps the picture the same. */
  private scale = 1;
  private carry = 0;
  private warmup = 0;
  private frame = 0;
  private seed: number | null = null;

  constructor(private readonly passes: GpuPasses, private width: number, private height: number, private readonly bodies = false) {
    this.state = passes.pair(width, height, { float: true, nearest: true });
    this.director = new MorphDirector(passes, bodies);
    this.seedMaterial = passes.material(seedFragment, { uSeed: { value: 0 } });
    this.stepMaterial = passes.material(withBodies(stepFragment, bodies), {
      uBody: { value: null },
      uState: { value: null }, uDirector: { value: null }, uK: { value: new THREE.Vector2() }, uDt: { value: .05 }, uDrive: { value: 0 }, uAsym: { value: 0 },
      uAlign: { value: 0 }, uTravel: { value: 0 }, uSurge: { value: 0 }, uCentre: { value: new THREE.Vector2() }, uTime: { value: 0 }, uNoise: { value: 0 }, uFrame: { value: 0 }, uAspect: { value: width / height },
    });
    this.scale = height / 576;
    this.resampleMaterial = passes.material(resampleFragment, { uState: { value: null }, uSize: { value: new THREE.Vector2() } });
    this.advectMaterial = passes.material(withBodies(advectFragment, bodies), {
      uBody: { value: null },
      uState: { value: null }, uDirector: { value: null }, uFlow: { value: null }, uHasFlow: { value: 0 }, uCentre: { value: new THREE.Vector2() }, uForm: { value: new THREE.Vector2() }, uAmount: { value: 0 }, uTime: { value: 0 }, uAspect: { value: width / height }, uFormRadius: { value: .4 },
    });
  }

  /** Moves the pattern along the flow, once a frame. Holds when Speed or Streaming is zero. */
  private advect(seconds: number, time: number, params: MorphParams, input: MorphInput): void {
    const flow = input.flow, amount = params.flowSpeed * params.speed * Math.min(seconds, 1 / 20) * FLOW_TEXELS * this.scale;
    if (amount <= 0 && !flow) return;
    if (params.speed <= 0) return;
    const u = this.advectMaterial.uniforms, form = formAt(params, time);
    u.uBody.value = input.body ?? null;
    u.uFlow.value = flow; u.uHasFlow.value = flow ? 1 : 0;
    u.uState.value = this.state.read.texture; u.uDirector.value = this.director.texture; u.uAmount.value = amount; u.uTime.value = time; u.uAspect.value = this.width / this.height; u.uFormRadius.value = form.radius;
    (u.uCentre.value as THREE.Vector2).set(params.centreX, params.centreY); (u.uForm.value as THREE.Vector2).set(form.x, form.y);
    this.passes.draw(this.advectMaterial, this.state.write);
    this.state.swap();
  }

  get texture(): THREE.Texture { return this.state.read.texture; }
  /** The current field's render target, for measurement. */
  get target(): THREE.WebGLRenderTarget { return this.state.read; }

  /** The picture's scale, for shading. */
  get widthScale(): number { return this.scale; }
  /** 0 for a fresh pattern, 1 once its stripes have formed. */
  get formed(): number { return 1 - this.warmup / WARMUP_FRAMES; }

  /** Sets the step limit and simulation size. A new size carries the current pattern across. */
  setQuality(maxSteps: number, height: number): void {
    this.maxSteps = Math.min(MAX_STEPS, maxSteps);
    if (height === this.height) return;
    const width = Math.round(height * 16 / 9), temporary = this.passes.pair(width, height, { float: true, nearest: true }), u = this.resampleMaterial.uniforms;
    u.uState.value = this.state.read.texture;
    this.passes.draw(this.resampleMaterial, temporary.read);
    this.state.setSize(width, height);
    u.uState.value = temporary.read.texture;
    this.passes.draw(this.resampleMaterial, this.state.read);
    temporary.dispose();
    this.width = width; this.height = height; this.scale = height / 576;
  }

  reseed(seed: number): void {
    this.seed = seed;
    this.seedMaterial.uniforms.uSeed.value = seed;
    this.passes.draw(this.seedMaterial, this.state.read);
    this.carry = 0;
    this.warmup = WARMUP_FRAMES;
  }

  step(seconds: number, time: number, params: MorphParams, input: MorphInput, driftBoost = 0): void {
    if (this.seed !== params.seed) this.reseed(params.seed);
    this.director.update(seconds, params, this.width / this.height, driftBoost, input.body);
    this.advect(seconds, time, params, input);
    const breath = 1 + params.breathing * .12 * Math.sin(time * .37), outer = params.wavelength * breath * this.scale, inner = outer * params.formWavelength;
    // A surge ring moves K by up to ±22%, and a body by up to 16%, so the step must be safe at both ends of that swing for both fields.
    const swing = params.surge * .22 + (this.bodies ? .16 : 0), ends = [outer, inner].flatMap(width => [width / Math.sqrt(1 + swing), width / Math.sqrt(1 - swing)]);
    const dt = Math.min(...ends.map(width => stableStep(width, params.alignment, params.asymmetry)));
    // Wide stripes grow more slowly, so they get more simulation time per second to settle as quickly as the default width.
    const widthRate = Math.min(4, (params.wavelength * breath / 12) ** 2);
    const owed = accumulateSteps(this.carry, seconds, params.speed * SIM_RATE * Math.max(1, widthRate), dt, this.maxSteps);
    this.carry = owed.carry;
    const u = this.stepMaterial.uniforms;
    u.uBody.value = input.body ?? null;
    (u.uK.value as THREE.Vector2).set((2 * Math.PI / outer) ** 2, (2 * Math.PI / inner) ** 2);
    u.uDt.value = dt; u.uDrive.value = Math.min(.9, params.drive + input.impulse * .25); u.uAsym.value = params.asymmetry; u.uAlign.value = params.alignment;
    u.uTravel.value = params.travel; u.uSurge.value = params.surge; (u.uCentre.value as THREE.Vector2).set(params.centreX, params.centreY); u.uTime.value = time; u.uAspect.value = this.width / this.height; u.uDirector.value = this.director.texture;
    u.uNoise.value = params.forkRate * .012 + input.seedBurst * .08;
    // A fresh pattern runs flat out with extra drive, so a launch shows stripes rather than noise.
    const warming = this.warmup > 0, steps = warming ? MAX_STEPS : owed.steps;
    if (warming) { this.warmup--; u.uDrive.value = Math.max(u.uDrive.value, .65); }
    for (let i = 0; i < steps; i++) {
      u.uState.value = this.state.read.texture;
      u.uFrame.value = this.frame = (this.frame + 1) % 65536;
      this.passes.draw(this.stepMaterial, this.state.write);
      this.state.swap();
    }
  }

  dispose(): void {
    this.state.dispose(); this.director.dispose();
    this.seedMaterial.dispose(); this.stepMaterial.dispose(); this.advectMaterial.dispose(); this.resampleMaterial.dispose();
  }
}
