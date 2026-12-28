/**
 * Corridor: every moment is a drawing in light that sinks away from you. The outline of the people and of the picture's own
 * frame is kept several times a second; each keeps its place in time as a place in depth, so standing still builds a hallway
 * of yourself and waving an arm opens a fan. Far lines roughen and fall apart into dust. Known as edge feedback, but drawn
 * from kept outlines instead of from the last picture, so lines stay sharp and it moves alike at any frame rate.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';
import type { Signals } from '../react/signals';

/** 40 outlines, about 58 MB on the graphics card. */
const KEPT = 40, SIZE = [800, 450] as const, CHANCE = 256;

/** r: distance to the outline, .5 on it, more inside. g: folds, faces and one body in front of another. b: the room's own lines. */
const keepFragment = /* glsl */`
${depthGLSL}
uniform sampler2D uCamera, uBody; uniform float uReverse;
float luma(vec2 p) { return sqrt(dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114))); }
void main() {
  vec4 body = texture2D(uBody, vUv), d = depthAt(vUv); vec2 e = vec2(9. / 16., 1.) * .0026; float lines = 0., steps = 0.;
  if (uReverse < .5) {
    float l = luma(vUv - vec2(e.x, 0.)), r = luma(vUv + vec2(e.x, 0.)), b = luma(vUv - vec2(0., e.y)), t = luma(vUv + vec2(0., e.y)), here = luma(vUv);
    // A line is the crest of an edge: strong here, and the light on both sides differs, whatever the room's brightness.
    lines = smoothstep(.12, .34, length(vec2(r - l, t - b)) / (.26 + here));
    vec4 dl = depthAt(vUv - vec2(e.x, 0.)), dr = depthAt(vUv + vec2(e.x, 0.)), db = depthAt(vUv - vec2(0., e.y)), dt = depthAt(vUv + vec2(0., e.y));
    steps = smoothstep(.016, .05, max(abs(dl.r + dr.r - 2. * d.r), abs(db.r + dt.r - 2. * d.r)) + .5 * max(abs(dl.b - dr.b), abs(db.b - dt.b)));
  }
  float inside = smoothstep(.004, .016, -body.r) * step(.05, body.a);
  gl_FragColor = vec4(body.a < .02 ? 0. : clamp(.5 - body.r * 8., 0., 1.), max(lines * .7, steps) * inside, max(lines, steps) * (1. - smoothstep(.1, .4, d.a)), 1.);
}`;

const showFragment = /* glsl */`
precision highp float; precision highp sampler2DArray; varying vec2 vUv;
uniform sampler2DArray uKept; uniform sampler2D uChance; uniform vec2 uEye, uBend, uSize; uniform float uBorn[${KEPT}], uLoud[${KEPT}], uHit[${KEPT}];
uniform float uNewest, uHeld, uSpeed, uWidth, uSolid, uRough, uDust, uDetail, uRoom, uFrame, uSound, uSpread, uHue, uReach, uGap, uReverse, uTime;
${inkGLSL}
void main() {
  float wide = uSize.x / uSize.y, px = 1. / uSize.y; vec2 p = (vUv - .5) * vec2(wide, 1.);
  vec3 sum = vec3(0.); float open = 1.;
  for (int k = 0; k < ${KEPT}; k++) {
    if (float(k) >= uHeld || open < .02) break;
    int slot = int(mod(uNewest - float(k) + ${KEPT}., ${KEPT}.)); float age = uTime - uBorn[slot], z = 1. + age * uSpeed, back = 1. - 1. / z;
    float old = clamp(age / uReach, 0., 1.), fade = (1. - old) * (1. - old * .55) * (k == 0 ? 1. : smoothstep(0., uGap, age)); if (old >= 1.) break;
    float id = mod(uBorn[slot] * 17.31, 251.);
    // The far end hangs from the point you look at, and the hallway may bend on its way there.
    vec2 q = (p - uEye * back - uBend * back * back) * z;
    if (uReverse < .5 && (abs(q.x) > wide * .5 + .05 || abs(q.y) > .55)) continue;
    vec2 rough = old > .02 && uRough > 0. ? texture(uChance, (q * 24. + id) / ${CHANCE}.).rg - .5 : vec2(0.);
    vec2 r = q + rough * uRough * .06 * smoothstep(.02, .7, old);
    float w = max(uWidth / pow(z, .55), px * .75), lit = 0., inside = 0.;
    // The frame. Its lines carry the sound that was in the room when they were made.
    vec2 edge = abs(r) - vec2(wide, 1.) * .5 + w * z * 1.4 + .004; float rim = max(edge.x, edge.y);
    if (abs(rim) < (w + px) * z + .036) {
      float side = edge.x > edge.y ? r.y : r.x;
      rim += uLoud[slot] * uSound * (.6 * sin(side * 21. + id) + .4 * sin(side * 47. - id * 2.)) * .035 * smoothstep(0., .3, back);
      lit = uFrame * (1. - smoothstep(w - px, w + px, abs(rim) / z)) * (.55 + .9 * uHit[slot]);
    }
    // Reverse: people stand in front of the wall, so their outlines open outwards instead of shrinking behind them.
    vec2 at = r; float zb = z; if (uReverse > .5) { zb = 1. / (1. + (z - 1.) * .5); at = p * zb + rough * uRough * .06 * old; }
    vec2 uv = at / vec2(wide, 1.) + .5; float cloud = 0.;
    if ((uReverse < .5 || old < .55) && all(greaterThan(uv, vec2(.001))) && all(lessThan(uv, vec2(.999)))) {
      vec4 s = texture(uKept, vec3(uv, float(slot))); float d = (.5 - s.r) / 8.;
      lit = max(lit, (1. - smoothstep(w - px, w + px, abs(d) / zb)) * (1. + .8 * uHit[slot])); inside = smoothstep(px, -px, d / zb);
      // Lines inside people and in the room run together far off, so they are lighter there, or the far end would be one white glare.
      lit = max(lit, max(s.g * s.g * uDetail * (k == 0 ? .9 : .3 * (1. - old)), s.b * s.b * uRoom * (k == 0 ? .5 : .28 * (1. - old) / z)));
      // Dust hangs where the lines have been, and inside the nearest body.
      cloud = (max(exp(-abs(d) * 46.) - .052, 0.) * .10 + inside * .03) * uDust;
    }
    if (lit + cloud > .0005) {
      vec2 speck = uReverse > .5 ? p : at; float cells = 300. / exp2(max(0., ceil(log2(600. * (uReverse > .5 ? 1. : zb) * px)))), gone = uDust * 1.25 * smoothstep(.12, .95, old);
      vec4 chance = texelFetch(uChance, ivec2(mod(floor(speck * cells) + floor(id * vec2(3., 7.)), ${CHANCE}.)), 0);
      lit = max(lit * smoothstep(gone - .08, gone + .02, chance.r), step(1. - cloud, chance.g * .996 + chance.b * .0039) * .8);
    } else if (inside <= 0.) continue;
    vec3 c = mix(ink(uHue + old * uSpread), vec3(1.), .55 * exp(-age * 9.) + .25 * uHit[slot]);
    sum += c * lit * fade * open * (1.15 + .5 * float(k == 0));
    open *= 1. - uSolid * inside * (uReverse > .5 ? 0. : 1.);
  }
  gl_FragColor = vec4(sum, 1.);
}`;

export class Corridor extends Lit {
  private readonly kept: THREE.WebGLArrayRenderTarget;
  private readonly keep: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly born = new Array<number>(KEPT).fill(0);
  private readonly loud = new Array<number>(KEPT).fill(0);
  private readonly hit = new Array<number>(KEPT).fill(0);
  private newest = 0;
  private held = 0;
  private last = 0;
  private bass = 0;
  private beat = 0;
  private beaten = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.kept = this.own(new THREE.WebGLArrayRenderTarget(...SIZE, KEPT, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    this.kept.texture.colorSpace = THREE.NoColorSpace;
    const chance = this.own(new THREE.DataTexture(Uint8Array.from({ length: CHANCE * CHANCE * 4 }, () => Math.random() * 256), CHANCE, CHANCE));
    chance.wrapS = chance.wrapT = THREE.RepeatWrapping; chance.minFilter = chance.magFilter = THREE.LinearFilter; chance.needsUpdate = true;
    this.keep = this.own(passes.material(keepFragment, { uCamera: { value: null }, uBody: { value: null }, uDepth: { value: null }, uReverse: { value: 0 } }));
    this.show = this.own(passes.material(showFragment, { uKept: { value: this.kept.texture }, uChance: { value: chance }, uInk: this.inks, uEye: { value: new THREE.Vector2() }, uBend: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() },
      uBorn: { value: this.born }, uLoud: { value: this.loud }, uHit: { value: this.hit },
      ...Object.fromEntries(['uNewest', 'uHeld', 'uSpeed', 'uWidth', 'uSolid', 'uRough', 'uDust', 'uDetail', 'uRoom', 'uFrame', 'uSound', 'uSpread', 'uHue', 'uReach', 'uGap', 'uReverse', 'uTime'].map(k => [k, { value: 0 }])) }));
  }

  setSignals(signals: Signals): void { this.bass = signals['audio.bass'] ?? 0; this.beat = signals['beat.pulse'] ?? 0; }

  step(_seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.corridor, u = this.show.uniforms, k = this.keep.uniforms, gap = .045 + p.gap * p.gap * .5;
    this.beaten = Math.max(this.beaten, this.beat);
    // The nearest drawing is always now; it is left behind, and a new one begun, once every gap.
    if (!this.held || time - this.last >= gap) {
      this.newest = (this.newest + 1) % KEPT; this.held = Math.min(KEPT, this.held + 1);
      this.last = this.held > 1 && time - this.last < gap * 2 ? this.last + gap : time;
      this.hit[this.newest] = this.beaten; this.beaten = 0;
    }
    this.born[this.newest] = time; this.loud[this.newest] = this.bass; this.hit[this.newest] = Math.max(this.hit[this.newest], this.beat);
    k.uCamera.value = feed.camera; k.uBody.value = feed.body; k.uDepth.value = feed.depth; k.uReverse.value = feed.reverse ? 1 : 0;
    this.passes.draw(this.keep, this.kept, this.newest);

    this.readInks(p.palette);
    u.uTime.value = time; u.uNewest.value = this.newest; u.uHeld.value = this.held; u.uReach.value = Math.min(gap * (KEPT - 1), .6 + p.length * 6); u.uSpeed.value = p.speed * p.speed * 3; u.uGap.value = gap;
    u.uWidth.value = .0008 + .006 * p.width * p.width; u.uSolid.value = p.solid; u.uRough.value = p.rough; u.uDust.value = p.dust; u.uDetail.value = p.detail; u.uRoom.value = p.room; u.uFrame.value = p.frame; u.uSound.value = p.sound;
    u.uSpread.value = p.spread * .8; u.uHue.value = 0; u.uReverse.value = feed.reverse ? 1 : 0;
    (u.uEye.value as THREE.Vector2).set(Math.sin(time * .11) * .22 * p.look, .04 + Math.sin(time * .083 + 1) * .07 * p.look);
    (u.uBend.value as THREE.Vector2).set(Math.sin(time * .19) * .6 * p.bend, Math.cos(time * .15) * .22 * p.bend);
    (u.uSize.value as THREE.Vector2).set(this.width, this.height);
    this.draw(this.show, this.scene);
    this.finish(p.glow, .05);
  }

  clear(): void { this.held = 0; }
}
