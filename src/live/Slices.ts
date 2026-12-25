/**
 * Time Slice: every line of the picture is a different moment, after slit-scan photography. The last seconds are kept as
 * a stack of small pictures of the people alone, and each point of the wall reads its own depth into the stack: down the
 * body, across it, in rings, in woven blocks or in slow liquid. Standing still, every moment is the same and you are
 * whole; moving, you bend like rubber.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL, personGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';

/** 96 pictures at 30 a second: a little over three seconds, about 90 MB on the graphics card. */
const KEPT = 96, SIZE = [640, 360] as const, EVERY = 1 / 30;

/** The people alone. r: their light, evened out so a dim room still shows a face. gb: how they were moving. a: how much of a person it is, or in Reverse how near one. */
const keepFragment = /* glsl */`
${personGLSL}
uniform sampler2D uCamera, uBody, uFlow; uniform float uReverse, uContrast;
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
void main() {
  vec4 body = texture2D(uBody, vUv); vec2 moving = clamp(texture2D(uFlow, vUv).rg * 12.5 + .5, 0., 1.);
  if (uReverse > .5) { float r = max(body.r, 0.); gl_FragColor = vec4(.5 + .5 * sin(r * 34.), moving, body.a * exp(-r * 5.) * .95); return; }
  float around = 0., here = luma(vUv);
  for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; around += luma(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .06) * .125; }
  // Brighter or darker than what is around it, mixed with its own light.
  float shape = clamp(.5 + (here - around) / (around + .16) * (.6 + uContrast), 0., 1.);
  gl_FragColor = vec4(mix(here, shape, .3 + .5 * uContrast), moving, person(vUv));
}`;

const showFragment = /* glsl */`
precision highp float; precision highp sampler2DArray; varying vec2 vUv;
uniform sampler2DArray uKept; uniform sampler2D uBody;
uniform float uNewest, uHeld, uDepth, uShape, uBands, uColour, uEcho, uEdge, uTime, uFlow, uPart;
${inkGLSL}
${hashGLSL}
vec4 layer(vec2 p, float ago) { return texture(uKept, vec3(p, mod(uNewest - ago + ${KEPT}., ${KEPT}.))); }
vec4 at(vec2 p, float ago) {
  ago = clamp(ago - uPart, 0., uHeld - 1.);
  float a = floor(ago), b = min(a + 1., uHeld - 1.), part = ago - a;
  // Between two pictures people are where their movement puts them, so a fast arm bends instead of stepping.
  vec2 m = layer(p, a).gb - .5, n = layer(p, b).gb - .5, move = (dot(m, m) > dot(n, n) ? m : n) * .08; move *= step(.001, length(move));
  return mix(layer(p + move * part, a), layer(p - move * (1. - part), b), part);
}
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float fold(float t) { return 1. - abs(1. - 2. * fract(t * .5)); }
/** The palette's colour with the grey taken out of it. */
vec3 deep(vec3 c) { return max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.35), 0.); }
/** How far back this point looks: 0 now, 1 as far as Time goes. */
float ago(vec2 p) {
  float t, run = uTime * uFlow * .5, n = mix(40., 6., uBands);
  if (uShape < .5) t = 1. - p.y;
  else if (uShape < 1.5) t = p.x;
  else if (uShape < 2.5) t = length((p - vec2(.5, .48)) * vec2(16. / 9., 1.)) * 1.05;
  else if (uShape < 3.5) { vec2 cells = vec2(16., 9.) * mix(3., 1., uBands), c = floor(p * cells); t = hash(c + 7.) * .75 + .25 * mod(c.x + c.y, 2.); return fold(t + run); }
  else { vec2 q = p * vec2(16. / 9., 1.) * 2.1; t = noise(q + vec2(0., -run)) * .62 + noise(q * 2.3 + vec2(run * 1.3, 4.)) * .3 + .1 * (1. - p.y); }
  t = fold(t + run);
  return uBands > .01 ? mix(t, (floor(t * n) + .5) / n, smoothstep(0., .08, uBands)) : t;
}
void main() {
  float t = ago(vUv), frames = t * uDepth;
  vec4 c = at(vUv, frames);
  vec3 tint = deep(ink(t * .85 + uTime * .015));
  float shade = c.r;
  // Now is close to white light; the further back, the deeper the colour.
  vec3 lit = mix(vec3(shade) * vec3(1., .97, .93), tint * (.05 + .85 * shade * shade) + vec3(.1) * pow(shade, 5.), uColour);
  vec3 sum = lit * c.a;
  // The outline burns, brightest where the slices pull apart.
  vec2 e = vec2(9. / 16., 1.) * .0035;
  float l = at(vUv - vec2(e.x, 0.), frames).a, r = at(vUv + vec2(e.x, 0.), frames).a, b = at(vUv - vec2(0., e.y), frames).a, u = at(vUv + vec2(0., e.y), frames).a;
  sum += mix(vec3(1.), tint, .9) * min(1., length(vec2(r - l, u - b)) * 1.1) * uEdge * 1.3;
  // Behind them, every moment at once: a long exposure of where they have been.
  vec3 trail = vec3(0.);
  if (uEcho > 0.) for (int i = 0; i < 14; i++) {
    float back = (float(i) + .5) / 14.;
    float a = layer(vUv, min(uHeld - 1., floor(back * uDepth * 1.05))).a;
    trail += deep(ink(back * .85 + uTime * .015)) * a * a * (1.15 - back * .75);
  }
  sum += trail * uEcho * .17 * (1. - c.a * .85);
  // Nobody there: the moments themselves pass over the wall.
  float empty = 1. - smoothstep(0., .4, texture2D(uBody, vUv).a), line = pow(.5 + .5 * cos((t * 9. - uTime * .35) * 6.2831853), 24.);
  sum += tint * (line * .16 + .012) * empty * (.4 + .6 * noise(vUv * vec2(5., 3.) + uTime * .1));
  gl_FragColor = vec4(sum, 1.);
}`;

export class Slices extends Lit {
  private readonly kept: THREE.WebGLArrayRenderTarget;
  private readonly keep: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private newest = 0;
  private held = 0;
  private since = 0;
  private fresh = false;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.kept = this.own(new THREE.WebGLArrayRenderTarget(...SIZE, KEPT, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    this.kept.texture.colorSpace = THREE.NoColorSpace;
    this.keep = this.own(passes.material(keepFragment, { uPeople: { value: null }, uReady: { value: 0 }, uCamera: { value: null }, uBody: { value: null }, uFlow: { value: null }, uReverse: { value: 0 }, uContrast: { value: 0 } }));
    this.show = this.own(passes.material(showFragment, { uKept: { value: this.kept.texture }, uBody: { value: null }, uInk: this.inks,
      ...Object.fromEntries(['uNewest', 'uHeld', 'uDepth', 'uShape', 'uBands', 'uColour', 'uEcho', 'uEdge', 'uTime', 'uFlow', 'uPart'].map(k => [k, { value: 0 }])) }));
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.slices, k = this.keep.uniforms, u = this.show.uniforms;
    this.since += seconds;
    this.fresh ||= feed.newPeople;
    // One picture per finding of people, or a moving edge comes out in steps; without any, at a steady rate all the same.
    if ((this.fresh && this.since >= EVERY * .7) || this.since >= EVERY * 2 || !this.held) {
      this.fresh = false; this.since = 0;
      this.newest = (this.newest + 1) % KEPT; this.held = Math.min(KEPT, this.held + 1);
      k.uPeople.value = feed.people; k.uReady.value = feed.peopleReady ? 1 : 0; k.uCamera.value = feed.camera; k.uBody.value = feed.body; k.uFlow.value = feed.flow;
      k.uReverse.value = feed.reverse ? 1 : 0; k.uContrast.value = p.contrast;
      this.passes.draw(this.keep, this.kept, this.newest);
    }
    this.readInks(p.palette);
    u.uBody.value = feed.body; u.uNewest.value = this.newest; u.uHeld.value = this.held; u.uPart.value = Math.min(1, this.since / EVERY); u.uDepth.value = Math.min(p.time / EVERY, KEPT - 3);
    u.uShape.value = p.shape; u.uBands.value = p.bands; u.uColour.value = 1 - (1 - p.colour) ** 3; u.uEcho.value = p.echo; u.uEdge.value = p.edge; u.uTime.value = time; u.uFlow.value = p.flow;
    this.draw(this.show, this.scene);
    this.finish(p.glow);
  }

  clear(): void { this.held = 0; }
}
