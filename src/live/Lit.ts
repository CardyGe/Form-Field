/**
 * What the library looks share: colours from a palette, a clean outline from the people mask, and the finish, where the
 * picture's own light blooms and bright parts roll off without losing their colour.
 */
import * as THREE from 'three';
import { BloomPyramid, bloomWeights } from '../rendering/bloom';
import type { Look, TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';

/** ink(t): the palette's five bright colours in order, round and round, one turn per 1. */
export const inkGLSL = /* glsl */`
uniform vec3 uInk[5];
vec3 ink(float t) {
  t = fract(t) * 5.; int i = int(min(floor(t), 4.));
  return mix(uInk[i], uInk[i == 4 ? 0 : i + 1], smoothstep(0., 1., t - float(i)));
}`;
/** person(p): the coarse mask averaged over a ring, so a solid body has a clean outline. */
export const personGLSL = /* glsl */`
uniform sampler2D uPeople; uniform float uReady;
const vec2 MASK_PX = vec2(1. / 320., 1. / 180.);
float person(vec2 p) {
  float m = texture2D(uPeople, p).r * .2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7853982; vec2 d = vec2(cos(a), sin(a)) * MASK_PX;
    m += texture2D(uPeople, p + d * 1.2).r * .06 + texture2D(uPeople, p + d * 2.4).r * .04;
  }
  return smoothstep(.34, .66, m) * uReady;
}`;
export const hashGLSL = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }`;

const finishFragment = /* glsl */`
uniform sampler2D uScene, uGlow0, uGlow1, uGlow2, uGlow3, uGlow4; uniform float uWeights[5], uFrame;
${hashGLSL}
vec3 rolloff(vec3 c) {
  float m = max(c.r, max(c.g, c.b)), k = .7;
  if (m <= k) return c;
  float to = k + (1. - k) * (1. - exp(-(m - k) / (1. - k)));
  // Far over the top, light heads for white, as it does to the eye.
  return mix(c * to / m, vec3(to), .45 * smoothstep(1.2, 5., m));
}
void main() {
  vec3 c = texture2D(uScene, vUv).rgb + texture2D(uGlow0, vUv).rgb * uWeights[0] + texture2D(uGlow1, vUv).rgb * uWeights[1]
    + texture2D(uGlow2, vUv).rgb * uWeights[2] + texture2D(uGlow3, vUv).rgb * uWeights[3] + texture2D(uGlow4, vUv).rgb * uWeights[4];
  c = rolloff(max(c, 0.));
  // Under one step of the screen's own levels: long gradients on a big wall do not band.
  c += (hash(gl_FragCoord.xy + uFrame) - .5) / 255. * (2.4 * pow(c, vec3(.58)) + .02) * step(.0002, c);
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;

export abstract class Lit implements Look {
  /** Where a look draws its picture, in linear light. */
  protected readonly scene: THREE.WebGLRenderTarget;
  private readonly result: THREE.WebGLRenderTarget;
  private readonly bloom = new BloomPyramid();
  private readonly finishing: THREE.ShaderMaterial;
  protected readonly inks = { value: Array.from({ length: 5 }, () => new THREE.Vector3()) };
  private readonly owned: { dispose(): void }[] = [];
  private frame = 0;

  constructor(protected readonly passes: Passes, protected width: number, protected height: number) {
    this.scene = this.own(passes.target(width, height));
    this.result = this.own(passes.target(width, height));
    this.finishing = this.own(passes.material(finishFragment, { uScene: { value: this.scene.texture }, uWeights: { value: [0, 0, 0, 0, 0] }, uFrame: { value: 0 },
      ...Object.fromEntries([0, 1, 2, 3, 4].map(i => [`uGlow${i}`, { value: null }])) }));
  }

  get output(): THREE.Texture { return this.result.texture; }
  abstract step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void;
  abstract clear(): void;

  /** Something to let go of with the look. */
  protected own<T extends { dispose(): void }>(item: T): T { this.owned.push(item); return item; }
  protected draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget): void { this.passes.draw(material, target); }
  protected empty(...targets: THREE.WebGLRenderTarget[]): void {
    const { renderer } = this.passes;
    for (const target of targets) { renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); }
  }
  protected readInks(palette: readonly string[]): void {
    const colour = new THREE.Color();
    // Hex colours become linear light here (three's colour management). The sixth entry of a palette is its ground.
    this.inks.value.forEach((v, i) => { colour.set(palette[i]); v.set(colour.r, colour.g, colour.b); });
  }
  /** The scene's light blooms, wider with `size`, and it becomes the output. */
  protected finish(glow: number, size = .45): void {
    const u = this.finishing.uniforms;
    u.uWeights.value = bloomWeights(glow * .5, size); u.uFrame.value = this.frame = (this.frame + 1) % 64;
    this.bloom.render(this.scene.texture, this.width, this.height, (m, t) => this.passes.draw(m, t)).forEach((level, i) => { u[`uGlow${i}`].value = level; });
    this.draw(this.finishing, this.result);
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.scene.setSize(width, height); this.result.setSize(width, height);
    this.resized();
  }
  protected resized(): void {}

  dispose(): void { this.bloom.dispose(); for (const item of this.owned) item.dispose(); }
}
