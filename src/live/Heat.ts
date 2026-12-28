/**
 * Heat: only change gives light. Whatever moves burns, then cools through the palette and runs down like a reflection on a
 * wet floor; whatever stands still goes dark and glassy until only its edge is left. The more the room moves, the more of
 * the room itself comes up out of the dark.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const FIELD = [960, 540] as const;

/** r: light smoothed over a few dots, so a dark room's camera noise is not taken for movement. */
const seeFragment = /* glsl */`
uniform sampler2D uCamera, uBefore, uBody; uniform float uEase, uReverse;
float luma(vec2 p) { return sqrt(dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114))); }
void main() {
  vec2 e = vec2(9. / 16., 1.) * .0032;
  float now = luma(vUv) * .28 + (luma(vUv + e) + luma(vUv - e) + luma(vUv + vec2(e.x, -e.y)) + luma(vUv + vec2(-e.x, e.y))) * .18;
  // Reverse: the camera cannot be used, so it is the light round people that changes as they move.
  if (uReverse > .5) { vec4 body = texture2D(uBody, vUv); now = exp(-max(body.r, 0.) * 11.) * body.a; }
  float slow = texture2D(uBefore, vUv).g;
  // g follows more slowly: the difference is what has just changed, however few pictures a second the camera sends.
  gl_FragColor = vec4(now, mix(slow, now, uEase), abs(now - slow), 1.);
}`;

const noiseGLSL = hashGLSL + 'float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }';

/** r: heat, 1 just moved. g: heat that has run down over the floor. */
const heatFragment = /* glsl */`
${depthGLSL}
${noiseGLSL}
uniform float uTime; uniform sampler2D uHeat, uSeen, uFlow, uBody; uniform float uGain, uCool, uRun, uStep, uPeopleOnly, uFirst, uReverse;
void main() {
  vec2 e = 1. / vec2(${FIELD[0]}., ${FIELD[1]}.); vec4 flow = texture2D(uFlow, vUv); float person = max(depthAt(vUv).a, smoothstep(.05, -.0, texture2D(uBody, vUv).r) * step(.05, texture2D(uBody, vUv).a));
  // Heat is carried along a little with the movement that made it, so it trails off limbs instead of printing them.
  vec2 from = vUv - flow.rg * .35 * flow.b;
  // Reverse: it streams off them, outwards over the wall.
  if (uReverse > .5) { vec4 body = texture2D(uBody, vUv); vec2 p = vUv * vec2(16. / 9., 1.) * 9. + vec2(0., -uTime * .8); float lick = noise(p) + .5 * noise(p * 2.7 + 9.); vec2 curl = vec2(noise(p * 1.4 + 31.), noise(p * 1.4 + 77.)) - .5;
    from = vUv - (body.gb * (.03 + .34 * lick * lick) + curl * .35 + vec2(0., .06)) * vec2(9. / 16., 1.) * uStep * body.a; person = 1.; }
  vec4 h = texture2D(uHeat, from) * .6 + (texture2D(uHeat, from + vec2(e.x, 0.)) + texture2D(uHeat, from - vec2(e.x, 0.)) + texture2D(uHeat, from + vec2(0., e.y)) + texture2D(uHeat, from - vec2(0., e.y))) * .1;
  float seen = texture2D(uSeen, vUv).b, changed = smoothstep(.04, .34, seen * (.35 + uGain)) * mix(1., person, uPeopleOnly);
  float heat = max(h.r * exp(-uStep / uCool), min(changed * 1.05, 1.));
  // Light spilt on the floor: heat falls, spreads and fades.
  vec2 up = vec2(0., uStep * .55);
  float below = max(texture2D(uHeat, vUv + up).g, texture2D(uHeat, vUv + up).r * .55); below = mix(below, .5 * (texture2D(uHeat, vUv + up + vec2(e.x * 3., 0.)).g + texture2D(uHeat, vUv + up - vec2(e.x * 3., 0.)).g), .35);
  gl_FragColor = uFirst > .5 ? vec4(0.) : vec4(heat, below * exp(-uStep / (.05 + uRun * .9)) * step(.001, uRun), 0., 1.);
}`;

const showFragment = /* glsl */`
${depthGLSL}
${noiseGLSL}
uniform sampler2D uHeat, uSeen, uBody, uCamera; uniform float uEdge, uGlass, uRoom, uRun, uSpread, uReverse, uEnergy, uTime;
${inkGLSL}
float line(vec2 e) {
  float l = texture2D(uSeen, vUv - vec2(e.x, 0.)).r, r = texture2D(uSeen, vUv + vec2(e.x, 0.)).r, b = texture2D(uSeen, vUv - vec2(0., e.y)).r, t = texture2D(uSeen, vUv + vec2(0., e.y)).r;
  return length(vec2(r - l, t - b)) / (.2 + texture2D(uSeen, vUv).r);
}
void main() {
  vec4 h = texture2D(uHeat, vUv), d = depthAt(vUv), body = texture2D(uBody, vUv); vec2 e = vec2(9. / 16., 1.) * .0028;
  float heat = h.r, here = texture2D(uSeen, vUv).r, person = d.a;
  // Hot is the palette's first colour, cooling runs through the others: brightness falls faster than colour does.
  float cold = 1. - heat; vec3 burn = ink(cold * .78 * uSpread);
  vec3 c = burn * (pow(heat, 2.3) * 2.2 + .12 * heat) * (uReverse > .5 ? .9 : .3 + 1.1 * here);
  c += vec3(1.) * pow(heat, 7.) * .35;
  c += ink((1. - min(h.g * 1.6, 1.)) * .78 * uSpread + .1) * h.g * h.g * 2.2 * uRun * (1. - .8 * person);
  if (uReverse < .5) {
    float edge = max(smoothstep(.08, .5, line(e)), .8 * exp(-abs(body.r) * 260.) * step(.05, body.a));
    // Glass: a body shows where its surface turns away from you, as an X-ray does.
    vec3 n = depthNormal(vUv, 3.4); float turn = 1. - clamp(n.z, 0., 1.);
    vec3 still = ink(.42 * uSpread + .22 * (1. - d.r)); float near = .35 + .65 * d.r;
    c += still * edge * uEdge * mix(.35 * uRoom + .1, 1., person) * near * .9;
    c += mix(still, ink(.6 * uSpread), turn) * person * uGlass * (pow(turn, 1.5) * 1.5 + .05 + .10 * here) * near;
    // The room swells up with how much is going on, slowly.
    float swell = uRoom * (.12 + .5 * uEnergy) * (.8 + .2 * sin(uTime * .5 + d.r * 5.));
    c += ink(.6 * uSpread + .16 * d.r) * here * here * swell * (1. - person) * (.35 + .9 * d.r);
  } else c += (ink(.5 * uSpread) * exp(-max(body.r, 0.) * 70.) + ink(.7 * uSpread) * exp(-max(body.r, 0.) * 9.) * .12) * body.a * uEdge;
  // Nobody there: a last warmth drifts through the dark, so the wall is waiting and not switched off.
  vec2 q = vUv * vec2(16. / 9., 1.) * 1.7; float veil = noise(q + vec2(uTime * .05, -uTime * .07) + noise(q * 1.9 - uTime * .06) * 1.3); veil = smoothstep(.52, 1., veil);
  c += ink((.55 + .3 * veil) * uSpread) * veil * veil * .22 * (1. - smoothstep(0., .25, uEnergy)) * (1. - body.a);
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;

export class Heat extends Lit {
  private readonly seen: Pair;
  private readonly heat: Pair;
  private readonly see: THREE.ShaderMaterial;
  private readonly warm: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly sum: THREE.WebGLRenderTarget;
  private readonly measure: THREE.ShaderMaterial;
  private readonly pixels = new Uint8Array(16 * 9 * 4);
  private reading = false;
  private energy = 0;
  private wanted = 0;
  private fresh = true;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    const n = (...keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 as unknown }]));
    this.seen = this.own(passes.pair(...FIELD)); this.heat = this.own(passes.pair(...FIELD));
    this.see = this.own(passes.material(seeFragment, n('uCamera', 'uBefore', 'uEase', 'uBody', 'uReverse')));
    this.warm = this.own(passes.material(heatFragment, n('uDepth', 'uHeat', 'uSeen', 'uFlow', 'uBody', 'uGain', 'uCool', 'uRun', 'uStep', 'uPeopleOnly', 'uFirst', 'uReverse', 'uTime')));
    this.show = this.own(passes.material(showFragment, { ...n('uDepth', 'uHeat', 'uSeen', 'uBody', 'uCamera', 'uEdge', 'uGlass', 'uRoom', 'uRun', 'uSpread', 'uReverse', 'uEnergy', 'uTime'), uInk: this.inks }));
    this.sum = this.own(new THREE.WebGLRenderTarget(16, 9, { type: THREE.UnsignedByteType, depthBuffer: false })); this.sum.texture.colorSpace = THREE.NoColorSpace;
    this.measure = this.own(passes.material('uniform sampler2D uHeat; void main() { float s = 0.; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texture2D(uHeat, vUv + (vec2(float(x), float(y)) - 1.5) / vec2(64., 36.)).r; gl_FragColor = vec4(s / 16.); }', n('uHeat')));
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.heat, w = this.warm.uniforms, u = this.show.uniforms;
    if (this.fresh) { this.empty(this.heat.read); this.energy = this.wanted = 0; }
    const reverse = feed.reverse ? 1 : 0; this.see.uniforms.uBody.value = feed.body; this.see.uniforms.uReverse.value = w.uReverse.value = reverse;
    this.see.uniforms.uCamera.value = feed.camera; this.see.uniforms.uBefore.value = this.seen.read.texture; this.see.uniforms.uEase.value = this.fresh ? 1 : 1 - Math.exp(-seconds / .09);
    this.draw(this.see, this.seen.write); this.seen.swap();
    w.uDepth.value = feed.depth; w.uHeat.value = this.heat.read.texture; w.uSeen.value = this.seen.read.texture; w.uFlow.value = feed.flow; w.uBody.value = feed.body;
    w.uGain.value = p.response * 1.5 / (1 + this.energy * 2.2); w.uCool.value = .12 + p.cool * p.cool * 4; w.uRun.value = p.run; w.uStep.value = seconds; w.uTime.value = time; w.uPeopleOnly.value = p.only; w.uFirst.value = this.fresh || !feed.hasImage ? 1 : 0;
    this.draw(this.warm, this.heat.write); this.heat.swap(); this.fresh = !feed.hasImage;
    if (!this.reading) {
      this.reading = true; this.measure.uniforms.uHeat.value = this.heat.read.texture; this.draw(this.measure, this.sum);
      this.passes.renderer.readRenderTargetPixelsAsync(this.sum, 0, 0, 16, 9, this.pixels).then(() => { let s = 0; for (let i = 0; i < this.pixels.length; i += 4) s += this.pixels[i]; this.wanted = Math.min(1, s / 144 / 255 * 5); }).catch(() => {}).finally(() => { this.reading = false; });
    }
    this.energy += (this.wanted - this.energy) * (1 - Math.exp(-seconds / (this.wanted > this.energy ? .7 : 1.8)));
    this.readInks(p.palette);
    u.uDepth.value = feed.depth; u.uHeat.value = this.heat.read.texture; u.uSeen.value = this.seen.read.texture; u.uBody.value = feed.body;
    u.uEdge.value = p.edge; u.uGlass.value = p.glass; u.uRoom.value = p.room; u.uRun.value = p.run; u.uSpread.value = p.spread; u.uReverse.value = reverse; u.uEnergy.value = this.energy; u.uTime.value = time;
    this.draw(this.show, this.scene);
    this.finish(p.glow, .55);
  }

  clear(): void { this.fresh = true; }
}
