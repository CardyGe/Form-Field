/**
 * The space around people: for every point, how far it is from the nearest body and which way is out. Made from the
 * people mask by jump flooding (Rong & Tan 2006), only when a new mask arrives, so looks can grow out of a person or
 * light the room from them for the price of one texture read.
 *
 * `texture` (320 × 180): r is the distance to the outline in picture heights, negative inside; gb point away from it;
 * a is how much anybody is there at all, 0..1. With nobody, r is FAR.
 */
import * as THREE from 'three';
import type { Pair, Passes } from './passes';

export const BODY_SIZE = [320, 180] as const;
/** The distance read when nobody is there. */
export const FAR = 4;
const STEPS = [128, 64, 32, 16, 8, 4, 2, 1];
/** The cut-out closes at once and opens this fast, in picture heights a second, so a mask that flickers or lags never lets light onto the body. */
const REOPEN = .45;

const seedFragment = /* glsl */`
uniform sampler2D uPeople; uniform vec2 uTexel;
float at(vec2 p) { return texture2D(uPeople, p).r - .5; }
void main() {
  float c = at(vUv), l = at(vUv - vec2(uTexel.x, 0.)), r = at(vUv + vec2(uTexel.x, 0.)), b = at(vUv - vec2(0., uTexel.y)), t = at(vUv + vec2(0., uTexel.y));
  gl_FragColor = vec4(-1.);
  // Next to the outline: the seed is where the mask really crosses a half, between texels, so slow movement does not step.
  if (min(min(l, r), min(b, t)) * c > 0. && c * max(max(l, r), max(b, t)) > 0.) return;
  vec2 slope = vec2(r - l, t - b) * .5; float steep = dot(slope, slope);
  vec2 shift = steep > 1e-6 ? clamp(-c * slope / steep, vec2(-1.), vec2(1.)) : vec2(0.);
  gl_FragColor = vec4(vUv + shift * uTexel, 0., 1.);
}`;
const floodFragment = /* glsl */`
uniform sampler2D uSeeds; uniform vec2 uTexel; uniform float uJump;
void main() {
  vec4 best = vec4(-1.); float nearest = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 s = texture2D(uSeeds, vUv + vec2(float(x), float(y)) * uJump * uTexel);
    if (s.a < .5) continue;
    vec2 d = (s.xy - vUv) * vec2(16. / 9., 1.); float far = dot(d, d);
    if (far < nearest) { nearest = far; best = s; }
  }
  gl_FragColor = best;
}`;
const resolveFragment = /* glsl */`
uniform sampler2D uSeeds, uPeople, uBefore; uniform float uFollow;
void main() {
  vec4 s = texture2D(uSeeds, vUv);
  if (s.a < .5) { gl_FragColor = vec4(${FAR.toFixed(1)}, 0., 0., texture2D(uBefore, vUv).a * .6); return; }
  float d = length((vUv - s.xy) * vec2(16. / 9., 1.)) * (texture2D(uPeople, vUv).r > .5 ? -1. : 1.);
  vec4 before = texture2D(uBefore, vUv);
  gl_FragColor = vec4(before.a > .05 && before.r < ${(FAR - 1).toFixed(1)} ? mix(before.r, d, uFollow) : d, 0., 0., min(1., before.a + .34));
}`;
/** Rounds the creases halfway between limbs, more the further out, and points outward along the result. */
const softenFragment = /* glsl */`
uniform sampler2D uField; uniform vec2 uTexel;
float at(vec2 p) { return texture2D(uField, clamp(p, vec2(.002), vec2(.998))).r; }
void main() {
  vec4 c = texture2D(uField, vUv);
  float reach = clamp(abs(c.r) * .3, .004, .07), sum = c.r, all = 1.; vec2 lean = vec2(0.);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * .5235988, far = i % 2 == 0 ? 1. : .55; vec2 o = vec2(cos(a), sin(a));
    float d = at(vUv + o * far * reach * vec2(9. / 16., 1.));
    sum += d; all += 1.; lean += o * d;
  }
  gl_FragColor = vec4(sum / all, dot(lean, lean) > 1e-10 ? normalize(lean) : vec2(0.), c.a);
}`;
const shadowFragment = /* glsl */`
uniform sampler2D uField, uBefore, uFlow; uniform float uOpen, uLead;
void main() {
  vec4 field = texture2D(uField, vUv); float r = field.r;
  // Somebody walking is already further on than the camera has shown: the cut reaches ahead of them by its delay.
  if (uLead > 0. && r < .3) {
    vec2 ahead = texture2D(uFlow, vUv - field.gb * vec2(9. / 16., 1.) * (max(r, 0.) + .01)).rg * uLead;
    ahead *= min(1., .12 / max(length(ahead), 1e-4));
    for (int i = 1; i <= 3; i++) r = min(r, texture2D(uField, vUv - ahead * float(i) / 3.).r);
  }
  gl_FragColor = vec4(min(r, texture2D(uBefore, vUv).r + uOpen), 0., 0., 1.);
}`;
/** With nobody there for a moment, one slow point of light wanders the wall in their place, so it is never left empty. */
const wanderFragment = /* glsl */`
uniform sampler2D uField, uBefore; uniform float uTime, uStep;
void main() {
  vec4 c = texture2D(uField, vUv);
  if (c.a > .05) { gl_FragColor = c; return; }
  vec2 at = vec2(.5 + .27 * sin(uTime * .21) + .08 * sin(uTime * .53 + 1.), .46 + .2 * sin(uTime * .34 + 2.) + .07 * cos(uTime * .71));
  vec2 d = (vUv - at) * vec2(16. / 9., 1.); float far = length(d);
  gl_FragColor = vec4(far, d / max(far, .02), min(1., texture2D(uBefore, vUv).a + uStep / 1.5));
}`;

export class BodyField {
  private readonly seeds: Pair;
  private readonly rough: Pair;
  private readonly field: THREE.WebGLRenderTarget;
  private readonly held: Pair;
  private readonly wandered: Pair;
  private readonly seed: THREE.ShaderMaterial;
  private readonly flood: THREE.ShaderMaterial;
  private readonly resolve: THREE.ShaderMaterial;
  private readonly soften: THREE.ShaderMaterial;
  private readonly hold: THREE.ShaderMaterial;
  private readonly wander: THREE.ShaderMaterial;
  private readonly fill: THREE.ShaderMaterial;

  constructor(private readonly passes: Passes) {
    const texel = () => ({ value: new THREE.Vector2(1 / BODY_SIZE[0], 1 / BODY_SIZE[1]) });
    this.seeds = passes.pair(...BODY_SIZE, { float: true, nearest: true });
    this.rough = passes.pair(...BODY_SIZE);
    this.field = passes.target(...BODY_SIZE);
    this.held = passes.pair(...BODY_SIZE);
    this.wandered = passes.pair(...BODY_SIZE);
    this.seed = passes.material(seedFragment, { uPeople: { value: null }, uTexel: texel() });
    this.flood = passes.material(floodFragment, { uSeeds: { value: null }, uTexel: texel(), uJump: { value: 1 } });
    this.resolve = passes.material(resolveFragment, { uSeeds: { value: null }, uPeople: { value: null }, uBefore: { value: null }, uFollow: { value: .65 } });
    this.soften = passes.material(softenFragment, { uField: { value: null }, uTexel: texel() });
    this.hold = passes.material(shadowFragment, { uField: { value: null }, uBefore: { value: null }, uFlow: { value: null }, uOpen: { value: 0 }, uLead: { value: 0 } });
    this.wander = passes.material(wanderFragment, { uField: { value: this.field.texture }, uBefore: { value: null }, uTime: { value: 0 }, uStep: { value: 0 } });
    this.fill = passes.material(`void main() { gl_FragColor = vec4(${FAR.toFixed(1)}, 0., 0., 0.); }`, {});
    this.reset();
  }

  get texture(): THREE.Texture { return this.field.texture; }
  /** r: the distance the cut-out goes by. Never further out than the field, and slow to open again. */
  get shadow(): THREE.Texture { return this.held.read.texture; }
  /** The field, or the wandering light while nobody is there. */
  get inhabited(): THREE.Texture { return this.wandered.read.texture; }
  get target(): THREE.WebGLRenderTarget { return this.field; }

  /** From a new people mask. */
  update(people: THREE.Texture): void {
    const { passes } = this;
    this.seed.uniforms.uPeople.value = people; passes.draw(this.seed, this.seeds.write); this.seeds.swap();
    for (const jump of STEPS) {
      this.flood.uniforms.uSeeds.value = this.seeds.read.texture; this.flood.uniforms.uJump.value = jump;
      passes.draw(this.flood, this.seeds.write); this.seeds.swap();
    }
    const r = this.resolve.uniforms;
    r.uSeeds.value = this.seeds.read.texture; r.uPeople.value = people; r.uBefore.value = this.rough.read.texture;
    passes.draw(this.resolve, this.rough.write); this.rough.swap();
    this.soften.uniforms.uField.value = this.rough.read.texture; passes.draw(this.soften, this.field);
  }

  /** Every frame in Reverse: the cut-out follows the field, `lead` camera frames ahead of people on the move. */
  stepShadow(seconds: number, flow: THREE.Texture, lead: number): void {
    const u = this.hold.uniforms;
    u.uFlow.value = flow; u.uLead.value = lead;
    u.uField.value = this.field.texture; u.uBefore.value = this.held.read.texture; u.uOpen.value = seconds * REOPEN;
    this.passes.draw(this.hold, this.held.write); this.held.swap();
  }

  /** Every frame in Reverse, for the looks that are dark without anyone. */
  stepWander(time: number, seconds: number): void {
    const u = this.wander.uniforms;
    u.uBefore.value = this.wandered.read.texture; u.uTime.value = time; u.uStep.value = seconds;
    this.passes.draw(this.wander, this.wandered.write); this.wandered.swap();
  }

  reset(): void { for (const t of [this.rough.read, this.rough.write, this.field, this.held.read, this.held.write, this.wandered.read, this.wandered.write]) this.passes.draw(this.fill, t); }

  dispose(): void { for (const item of [this.seeds, this.rough, this.field, this.held, this.wandered, this.seed, this.flood, this.resolve, this.soften, this.hold, this.wander, this.fill]) item.dispose(); }
}
