/**
 * Strata in Live: people drawn as contour lines that stream away from them (the pass is rendering/StrataPass.ts).
 *
 * A line far from the body sits on the sum of everything before it, so any flicker in the camera shakes the whole
 * picture. Three things keep it calm: brightness is levelled against the subject's own average (an exposure change then
 * moves nothing, and a dim room still makes lines), the cut-out has a wide soft edge, and the result is averaged over
 * time, less where someone moves. People are cut out before the average, so the room never enters it.
 */
import * as THREE from 'three';
import { BloomPyramid, bloomWeights, glowBrightFragment, lightTarget } from '../rendering/bloom';
import { STRATA_COLOUR_HZ, strataColours, type StrataSettings } from '../rendering/strata';
import { StrataPass } from '../rendering/StrataPass';
import { RING_TIERS } from '../core/rings';
import { RATE_SECONDS, advancePhase } from './Kaleidoscope';
import type { Look, TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';
import { CAMERA_SIZE } from './Tracking';

const maskGLSL = /* glsl */`
uniform sampler2D uPeople; uniform float uRemove;
const vec2 MASK_PX = vec2(1. / 320., 1. / 180.);
float person(vec2 p) {
  float m = texture2D(uPeople, p).r * .25;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5707963;
    m += texture2D(uPeople, p + vec2(cos(a), sin(a)) * 1.5 * MASK_PX).r * .125;
    m += texture2D(uPeople, p + vec2(cos(a + .7853982), sin(a + .7853982)) * 2.2 * MASK_PX).r * .0625;
  }
  return mix(1., smoothstep(.28, .72, m), uRemove);
}`;

/** One pixel: what to multiply the picture by so the people in it average a middle grey. */
const levelFragment = maskGLSL + /* glsl */`
uniform sampler2D uCamera;
void main() {
  float light = 0., area = 0.;
  for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) {
    vec2 p = (vec2(float(x), float(y)) + .5) / vec2(32., 18.);
    float m = mix(1., texture2D(uPeople, p).r, uRemove);
    light += m * dot(texture2D(uCamera, p).rgb, vec3(.2126, .7152, .0722)); area += m;
  }
  gl_FragColor = vec4(area < 2. ? 1. : clamp(.46 / max(light / area, .02), .5, 5.), 0., 0., 1.);
}`;

/** The subject in grey, averaged with the last one. Shaded as the eye reads it, stored linear, as StrataPass expects. */
const subjectFragment = maskGLSL + /* glsl */`
uniform sampler2D uCamera, uFlow, uLevel, uLast, uField; uniform float uReverse;
uniform float uBody, uMovement, uSteady, uStep, uSeed;
void main() {
  float moving = texture2D(uFlow, vUv).b;
  float y = clamp(dot(texture2D(uCamera, vUv).rgb, vec3(.2126, .7152, .0722)) * texture2D(uLevel, vec2(.5)).r, 0., 1.);
  y = mix(y, 1., uBody);
  vec4 field = texture2D(uField, vUv);
  // Light falls away from people into the room, so lines ring them like hills on a map instead of stopping at a hard edge.
  // In Reverse that slope is the whole subject: nothing inside the person is seen.
  float around = field.a * exp(-max(field.r, 0.) * mix(4.2, 2.4, uReverse));
  float hill = around * mix(.42, .85 + .12 * sin(field.r * 21.), uReverse) + moving * uMovement * around * .5 * uReverse;
  y = min(1., max(min(1., y + moving * uMovement) * person(vUv) * (1. - uReverse), hill * max(uRemove, uReverse)));
  float now = y <= .04045 ? y / 12.92 : pow((y + .055) / 1.055, 2.4);
  float take = uSeed > .5 || uSteady <= 0. ? 1. : 1. - exp(-uStep / (uSteady * (1. - .85 * moving)));
  gl_FragColor = vec4(vec3(mix(texture2D(uLast, vUv).r, now, take)), 1.);
}`;

const showFragment = /* glsl */`
uniform sampler2D uImage, uGlow0, uGlow1, uGlow2, uGlow3, uGlow4; uniform float uWeights[5];
void main() {
  vec3 c = texture2D(uImage, vUv).rgb + texture2D(uGlow0, vUv).rgb * uWeights[0] + texture2D(uGlow1, vUv).rgb * uWeights[1]
    + texture2D(uGlow2, vUv).rgb * uWeights[2] + texture2D(uGlow3, vUv).rgb * uWeights[3] + texture2D(uGlow4, vUv).rgb * uWeights[4];
  gl_FragColor = vec4(c / max(1., max(c.r, max(c.g, c.b))), 1.);
}`;

/** A phase that repeats every 1, moved on by `perSecond` held to the Safety cap. */
export function advanceStrata(phase: number, perSecond: number, cap: number, seconds: number): number {
  return advancePhase(phase, Math.min(cap, Math.max(-cap, perSecond)) * RATE_SECONDS, seconds);
}

/** The pass's settings for Live's controls, with Live's own unlooped phases. */
export function liveStrataSettings(p: LiveSettings['strata'], lines: number, turns: number): StrataSettings {
  return {
    amount: 1, shape: p.shape, angle: p.angle, centreX: p.centreX, centreY: p.centreY, pivot: p.pivot,
    density: 20 * 2 ** (5 * p.density), width: p.width, fill: p.fill ** 2, shade: p.shade, ground: 1, carry: .06 * p.carry, black: p.black, dots: p.dots,
    spread: 4 * p.spread, lines: (lines + p.push) % 1, turns, colours: strataColours(0, p.palette),
  };
}

export class Strata implements Look {
  private readonly subject: Pair;
  private readonly level: THREE.WebGLRenderTarget;
  private readonly image: THREE.WebGLRenderTarget;
  private readonly bright = lightTarget(true);
  private readonly bloom = new BloomPyramid();
  private readonly pass = new StrataPass();
  private readonly measure: THREE.ShaderMaterial;
  private readonly prepare: THREE.ShaderMaterial;
  private readonly glow: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly most: number;
  private seed = true;
  private cutout = '';
  private lines = 0;
  private turns = 0;

  constructor(private readonly passes: Passes, width: number, height: number) {
    this.most = passes.renderer.capabilities.maxTextureSize;
    this.subject = passes.pair(...CAMERA_SIZE);
    this.level = passes.target(1, 1, { nearest: true });
    this.image = passes.target(width, height);
    this.measure = passes.material(levelFragment, { uCamera: { value: null }, uPeople: { value: null }, uRemove: { value: 1 } });
    this.prepare = passes.material(subjectFragment, {
      uCamera: { value: null }, uPeople: { value: null }, uFlow: { value: null }, uLevel: { value: this.level.texture }, uLast: { value: null },
      uRemove: { value: 1 }, uBody: { value: 0 }, uMovement: { value: 0 }, uSteady: { value: 0 }, uStep: { value: 0 }, uSeed: { value: 1 }, uField: { value: null }, uReverse: { value: 0 },
    });
    this.glow = passes.material(glowBrightFragment, { uSource: { value: null }, uThreshold: { value: .35 } });
    this.show = passes.material(showFragment, { uImage: { value: null }, uWeights: { value: [0, 0, 0, 0, 0] }, ...Object.fromEntries([0, 1, 2, 3, 4].map(i => [`uGlow${i}`, { value: null }])) });
    this.resize(width, height);
  }

  get output(): THREE.Texture { return this.image.texture; }

  step(seconds: number, _time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.strata, { width, height } = this.image, draw = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => this.passes.draw(m, t);
    // A mirrored or newly cut-out picture must not be averaged with the one before it.
    const cutout = `${settings.mirror}:${p.removeBackground}`;
    if (cutout !== this.cutout) { this.clear(); this.cutout = cutout; }
    this.lines = advanceStrata(this.lines, p.flow, RING_TIERS[p.safety].edgeHz, seconds);
    this.turns = advanceStrata(this.turns, p.colourFlow, STRATA_COLOUR_HZ[p.safety], seconds);
    const u = this.prepare.uniforms, m = this.measure.uniforms;
    m.uCamera.value = u.uCamera.value = feed.camera; m.uPeople.value = u.uPeople.value = feed.people;
    m.uRemove.value = u.uRemove.value = p.removeBackground ? 1 : 0;
    draw(this.measure, this.level);
    u.uField.value = feed.body; u.uReverse.value = feed.reverse ? 1 : 0;
    u.uFlow.value = feed.flow; u.uLast.value = this.subject.read.texture;
    u.uBody.value = p.body; u.uMovement.value = p.movement; u.uSteady.value = p.steady; u.uStep.value = seconds; u.uSeed.value = this.seed ? 1 : 0;
    draw(this.prepare, this.subject.write); this.subject.swap(); this.seed = false;
    const lines = this.pass.render(this.subject.read.texture, liveStrataSettings(p, this.lines, this.turns), width, height, this.most, draw);
    this.glow.uniforms.uSource.value = lines;
    draw(this.glow, this.bright);
    const s = this.show.uniforms;
    s.uImage.value = lines; s.uWeights.value = bloomWeights(p.glow, .4);
    this.bloom.render(this.bright.texture, width, height, draw).forEach((level, i) => { s[`uGlow${i}`].value = level; });
    draw(this.show, this.image);
  }

  resize(width: number, height: number): void { this.image.setSize(width, height); this.bright.setSize(Math.ceil(width / 2), Math.ceil(height / 2)); }

  /** Forgets the averaged picture; the next step starts from the camera alone. The lines keep flowing. */
  clear(): void { this.seed = true; }

  dispose(): void {
    for (const item of [this.subject, this.level, this.image, this.bright, this.bloom, this.pass, this.measure, this.prepare, this.glow, this.show]) item.dispose();
  }
}
