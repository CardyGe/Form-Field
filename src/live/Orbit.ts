/**
 * Orbit: ribbons of light circle whoever is there, in front of them and behind them, and light them as they pass.
 *
 * Where people are is measured on the GPU into two points (`state`), so nothing is read back. One function, ribbonAt, says
 * where a ribbon is; it draws the ribbons and also places the lamps along them, so a body is lit by the light one sees.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const MOST = 12, DRAWN = 320, LAMPS = 36;

/** Two points. First: middle x and y, spread x and y, in picture heights. Second: how near, spread of that, 1 once started. */
// shortcut: one middle for everybody, so the rings go round a crowd as a group; a ring per person needs people told apart.
const measureFragment = /* glsl */`
${depthGLSL}
uniform sampler2D uBefore; uniform float uEase, uFollow;
void main() {
  float n = 0.; vec3 sum = vec3(0.), square = vec3(0.);
  for (int y = 0; y < 24; y++) for (int x = 0; x < 40; x++) {
    vec2 p = (vec2(float(x), float(y)) + .5) / vec2(40., 24.); vec4 d = depthAt(p); float w = smoothstep(.4, .8, d.a);
    vec3 q = vec3(p.x * 16. / 9., p.y, d.g); n += w; sum += q * w; square += q * q * w;
  }
  float there = smoothstep(2., 8., n) * uFollow; n = max(n, 1e-3);
  vec3 mid = sum / n, spread = sqrt(max(square / n - mid * mid, 0.));
  bool first = gl_FragCoord.x < 1.;
  vec4 now = first ? mix(vec4(8. / 9., .5, .32, .2), vec4(mid.xy, spread.xy), there) : vec4(mix(vec2(.5, 0.), vec2(mid.z, spread.z), there), 0., 1.);
  vec4 before = texture2D(uBefore, vUv);
  gl_FragColor = before.a > 0. && texture2D(uBefore, vec2(.75, .5)).a > .5 ? mix(before, now, uEase) : now;
}`;

/** Places: x and y in picture heights, z as depth, 0 far to 1 near. */
const ribbonGLSL = /* glsl */`
#define TURN 6.2831853
uniform sampler2D uState; uniform vec4 uPose[${MOST}]; uniform float uRings, uRadius, uTilt, uWave, uTail, uWay, uReverse;
float odd(float i, float k) { return fract(i * k + .37); }
vec3 ribbonAt(int index, float a) {
  float i = float(index); vec4 who = texelFetch(uState, ivec2(0, 0), 0), deep = texelFetch(uState, ivec2(1, 0), 0), pose = uPose[index];
  float lean = uTilt * mix(.55, 1.2, odd(i, .7549)), az = pose.y;
  vec3 n = vec3(sin(lean) * cos(az), cos(lean), sin(lean) * sin(az)), u = normalize(cross(n, vec3(0., 0., 1.))), v = cross(u, n);
  // Whole waves to a turn, so a closed ring meets itself.
  float lift = uWave * (.34 * sin(2. * a + pose.z) + .16 * sin(3. * a - pose.z + i)) + (odd(i, .618) - .5) * 1.5 * (1. - uTilt);
  vec3 p = (u * cos(a) + v * sin(a)) * (1. + uWave * .16 * sin(2. * a - pose.z + i * 2.)) + n * lift;
  // Wide enough that a ribbon changes from in front to behind beside people, not across them.
  float own = mix(.84, 1.16, odd(i, .5698)), frame = .07 * uReverse;
  p *= vec3(min(mix(.1, .62, uRadius) + 1.35 * who.z + frame, .95), min(mix(.06, .34, uRadius) + 1.1 * who.w + frame, .6), mix(.3, .62, uRadius) + 2. * deep.y) * own;
  // Seen from a little above, and nearer is larger: a level hoop is an ellipse that is low in front and high behind.
  float close = 1. / (1. - clamp(p.z, -1.5, 1.5) * .34);
  return vec3(who.xy + vec2(p.x, p.y - p.z * .3) * close, deep.x + p.z * .5);
}
float closed() { return smoothstep(.92, 1., uTail); }
/** How bright a ribbon is from its head, 0, to its end, 1. */
float brightAt(float s) {
  float comet = pow(max(1. - s, 0.), 1.6) * (.5 + 1.8 * exp(-s * 9.)) * smoothstep(0., .006, s);
  return mix(comet, .42 + .9 * pow(.5 + .5 * cos(TURN * s), 5.), closed());
}
/** Colour along the tail, the same at both ends of a closed ring. */
float alongAt(float s) { return mix(s, .5 - .5 * cos(TURN * s), closed()); }
float angleAt(int i, float s) { return uPose[i].x - uWay * uTail * TURN * s; }`;

/** Lamps along the ribbons. First row: place and strength; second: colour. */
const lampFragment = /* glsl */`
${inkGLSL}
${ribbonGLSL}
void main() {
  int at = int(gl_FragCoord.x), rings = int(uRings), each = min(12, ${LAMPS} / rings), i = at / each, k = at - i * each;
  if (i >= rings) { gl_FragColor = vec4(0.); return; }
  float s = (float(k) + .5) / float(each);
  if (gl_FragCoord.y < 1.) gl_FragColor = vec4(ribbonAt(i, angleAt(i, s)), brightAt(s) * (.35 + uTail) * mix(5., 2.8, closed()) / float(each));
  else gl_FragColor = vec4(ink(float(i) * .2 + alongAt(s) * .16), 1.);
}`;

const lightGLSL = /* glsl */`
uniform sampler2D uLamps; uniform float uUsed;
/** Depth as picture heights, for light. */
const float DEEP = 1.7;`;

/** The room's light, small: it is soft, and people are taken out of it. */
const washFragment = /* glsl */`
${depthGLSL}
${lightGLSL}
void main() {
  vec4 d = depthAt(vUv); vec2 w = vec2(9. / 16., 1.) * .03;
  vec4 l = depthAt(vUv - vec2(w.x, 0.)), r = depthAt(vUv + vec2(w.x, 0.)), b = depthAt(vUv - vec2(0., w.y)), t = depthAt(vUv + vec2(0., w.y));
  float wall = 1. - d.a;
  vec3 n = normalize(vec3(-vec2(slopeOf(d, l, r), slopeOf(d, b, t)) / .03 * wall * .35, 1.));
  vec3 at = vec3(vUv.x * 16. / 9., vUv.y, mix(.28, .45 * (1. - exp(-d.r * 2.2)), wall) * DEEP), c = vec3(0.);
  for (int i = 0; i < int(uUsed); i++) {
    vec4 lamp = texelFetch(uLamps, ivec2(i, 0), 0); vec3 to = vec3(lamp.xy, lamp.z * DEEP) - at; float far = dot(to, to);
    c += texelFetch(uLamps, ivec2(i, 1), 0).rgb * lamp.w * max(dot(n, to) / sqrt(far + .01) + .15, 0.) / (1. + far * far * 60. + far * 14.);
  }
  // Many lamps on one grey wall would only add up to grey: each point leans to its strongest colour.
  // Weak light sinks into black, so the room is dark between the pools.
  float most = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * mix(vec3(1.), c / max(most, 1e-4), .75) * most / (most + .22), 1.);
}`;

const sceneFragment = /* glsl */`
${depthGLSL}
${inkGLSL}
${lightGLSL}
uniform sampler2D uWash, uCamera, uBody; uniform float uLit, uRoom, uReverse;
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
void main() {
  vec4 d = depthAt(vUv), body = texture2D(uBody, vUv);
  // Faces, folds and the room's own things, from the camera: lighter or darker than what is around.
  float around = 0., here = luma(vUv);
  for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; around += luma(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .016) * .125; }
  float fold = clamp((here - around) / (around + .14), -.8, .8) * (1. - uReverse);
  vec3 wash = texture2D(uWash, vUv).rgb;
  vec3 c = wash * uRoom * .55 * (1. + .3 * fold) * (1. - .6 * smoothstep(.35, 1.05, length((vUv - .5) * vec2(1.5, 1.2))));
  // In Reverse people are left dark, so the light they would have caught lies on the wall around them.
  float halo = uReverse * body.a * exp(-max(body.r, 0.) * 14.);
  c += halo * (wash * 2.2 * uLit + ink(vUv.x * .5 + vUv.y * .2) * .07);
  // The mask fades over a few points, where depth is half person and half wall: only the inner part of that is lit.
  float solid = smoothstep(.45, .85, d.a);
  if (solid > 0.) {
    vec2 e = vec2(9. / 16., 1.) * .003;
    vec2 bump = vec2(luma(vUv + vec2(e.x, 0.)) - luma(vUv - vec2(e.x, 0.)), luma(vUv + vec2(0., e.y)) - luma(vUv - vec2(0., e.y))) / (around + .15);
    // Depth is soft, so the outline is turned away by hand: that is what catches light from behind.
    float edge = smoothstep(-.03, -.003, body.r) * body.a, brink = exp(min(body.r, 0.) * 85.) * body.a;
    vec3 n = normalize(depthNormal(vUv, 3.2) + vec3(body.gb * edge * .9 - clamp(bump, -.5, .5) * .5 * (1. - uReverse), 0.));
    vec3 at = vec3(vUv.x * 16. / 9., vUv.y, (d.g + d.b * .6) * DEEP), skin = vec3(0.), shine = vec3(0.);
    for (int i = 0; i < int(uUsed); i++) {
      vec4 lamp = texelFetch(uLamps, ivec2(i, 0), 0); vec3 to = vec3(lamp.xy, lamp.z * DEEP) - at, colour = texelFetch(uLamps, ivec2(i, 1), 0).rgb; float far = dot(to, to); vec3 l = to / sqrt(far + .004);
      float lit = max(dot(n, l) + .08, 0.), fall = lamp.w / (1. + far * 26. + far * far * 160.);
      skin += colour * lit * lit * fall;
      vec3 h = normalize(l + vec3(0., 0., 1.001));
      // A lamp behind somebody catches the edge of them on its own side.
      shine += colour * fall * (pow(max(dot(n, h), 0.), 34.) * .35 + smoothstep(0., .25, -l.z) * smoothstep(-.1, .6, dot(body.gb, l.xy)) * brink * 3.);
    }
    vec3 person = (skin * (.7 + .6 * fold) + shine) * uLit * 2.4 + wash * brink * .1;
    float most = max(person.r, max(person.g, person.b));
    person *= mix(vec3(1.), person / max(most, 1e-4), .5) * most / (most + .16);
    c = mix(c, person, solid);
  }
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;

const stripVertex = /* glsl */`
precision highp float;
attribute float aRibbon;
uniform float uWidth, uLines;
varying float vX, vHalf, vZ, vBright, vFlip, vLine, vBend, vStrands; varying vec2 vAt; varying vec3 vInk, vInkB;
${inkGLSL}
${ribbonGLSL}
void main() {
  int i = int(aRibbon + .5); gl_Position = vec4(2., 2., 0., 1.); vX = vHalf = vZ = vBright = vFlip = vLine = vBend = vStrands = 0.; vAt = vec2(0.); vInk = vInkB = vec3(0.);
  if (i >= int(uRings)) return;
  // Points lie closer together near the head, where the shape is brightest.
  float s = mix(position.x * position.x, position.x, .6), a = angleAt(i, s);
  vec3 p = ribbonAt(i, a); vec2 next = ribbonAt(i, a + .02).xy, last = ribbonAt(i, a - .02).xy, way = (next - last) * 25., bend = (next + last - 2. * p.xy) * 2500.;
  float pace = length(way), turning = (way.x * bend.y - way.y * bend.x) / max(pace * pace * pace, 1e-4); way = pace > 1e-5 ? way / pace : vec2(1., 0.);
  // Coming straight at the camera it turns on the spot: there it narrows, or its sides would cross.
  pace = smoothstep(.02, .3, pace);
  // The band turns about its own line, and seen on edge it is a bright thread.
  float turn = cos(a + uPose[i].w), taper = mix(sqrt(max(1. - s, 0.)) * (.25 + .75 * smoothstep(0., .1, s)), 1., closed());
  float close = clamp(1. + (p.z - texelFetch(uState, ivec2(1, 0), 0).x) * 1.1, .5, 1.8), band = mix(.002, .075, pow(uWidth, 1.5)) * mix(.7, 1.3, odd(aRibbon, .437)) * min(1., uTail * 2.2) * taper * close * pace * uLines;
  vHalf = max(band * abs(turn), .8); vX = position.y * (vHalf + mix(2., 7., pace) * uLines / 1080.); vFlip = clamp(band * turn / 2., -1., 1.); vLine = turn * max(band - 2.3 * uLines / 1080. - .5, 0.);
  vZ = p.z; vBend = clamp(turning / uLines, -.08, .08); vBright = brightAt(s) * mix(.4, 1.25, clamp((close - .6) / .8, 0., 1.)) * mix(.3, 1., pace) * min(1., band / .8 + .25);
  vStrands = floor(mix(3., 9., odd(aRibbon, .891))) * step(.35, odd(aRibbon, .271));
  vInk = ink(aRibbon * .2 + alongAt(s) * .16); vInkB = ink(aRibbon * .2 + .12 + alongAt(s) * .24);
  vec2 at = p.xy + vec2(-way.y, way.x) * vX / uLines; vAt = at * vec2(9. / 16., 1.);
  gl_Position = vec4(vAt * 2. - 1., 0., 1.);
}`;
const stripFragment = /* glsl */`
precision highp float;
varying float vX, vHalf, vZ, vBright, vFlip, vLine, vBend, vStrands; varying vec2 vAt; varying vec3 vInk, vInkB;
uniform float uLines;
${depthGLSL}
void main() {
  // Only people hide a ribbon, each as a whole: the room's depth is too rough, and would cut light where nobody stands.
  vec4 d = depthAt(vAt); float seen = 1. - smoothstep(.15, .85, d.a) * (1. - smoothstep(-.03, .03, vZ - d.g));
  float cover = clamp(vHalf + .5 - abs(vX), 0., 1.), px = uLines / 1080., core = 1.15 * px + .25;
  // One edge is the hot thread that draws the band; from there it thins to the other.
  float line = vX - vLine, across = clamp((1. - vX / vHalf * vFlip) * .5, 0., 1.);
  float thread = exp(-line * line / (core * core * 2.)), veil = exp(-across * 5.) * (1. - across), wide = smoothstep(2., 8., vHalf / px);
  float n = across * vStrands, clear = 1. - smoothstep(.12, .4, fwidth(n)), strands = vStrands < 1. ? 0. : mix(.3, pow(.5 + .5 * cos(6.2831853 * n), 10.), clear), skirt = exp(-line * line / (px * px * 12.));
  vec3 c = mix(vInk, vInkB, across * wide);
  vec3 light = mix(c, vec3(1.), .25) * thread * 2.6 + c * c * skirt * .7 + (c * veil * mix(.4, .3, wide) + c * strands * .6 * wide * (1. - .6 * across)) * cover;
  // Inside a tight bend the band would fold over its own middle.
  gl_FragColor = vec4(max(light * vBright * seen * (1. - smoothstep(.45, .9, vX * vBend)), 0.), 1.);
}`;

export class Orbit extends Lit {
  private readonly state: Pair;
  private readonly lamps: THREE.WebGLRenderTarget;
  private readonly wash: THREE.WebGLRenderTarget;
  private readonly measure: THREE.ShaderMaterial;
  private readonly place: THREE.ShaderMaterial;
  private readonly washing: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly strip: THREE.ShaderMaterial;
  private readonly strips = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Per ribbon: how far round its head is, which way its orbit leans, its wave, its twist. */
  private readonly poses = Array.from({ length: MOST }, (_, i) => new THREE.Vector4(i * 2.4, i * 2.4 + .6, i * 1.7, i * 2.1));
  /** 1 or -1, passing through 0 when the speed changes sign: the tail draws in and comes out on the other side. */
  private way = 1;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    const none = () => ({ value: null }), n = (...keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 }]));
    this.state = this.own(passes.pair(2, 1, { float: true, nearest: true }));
    this.lamps = this.own(passes.target(LAMPS, 2, { float: true, nearest: true }));
    this.wash = this.own(passes.target(width >> 2, height >> 2));
    const ribbon = { uState: none(), uPose: { value: this.poses }, uInk: this.inks, ...n('uRings', 'uRadius', 'uTilt', 'uWave', 'uTail', 'uWay', 'uReverse') }, lit = { uDepth: none(), uLamps: { value: this.lamps.texture }, ...n('uUsed') };
    this.measure = this.own(passes.material(measureFragment, { uDepth: lit.uDepth, uBefore: none(), ...n('uEase', 'uFollow') }));
    this.place = this.own(passes.material(lampFragment, ribbon));
    this.washing = this.own(passes.material(washFragment, lit));
    this.show = this.own(passes.material(sceneFragment, { ...lit, uInk: this.inks, uWash: { value: this.wash.texture }, uCamera: none(), uBody: none(), ...n('uLit', 'uRoom', 'uReverse') }));
    this.strip = this.own(new THREE.ShaderMaterial({ vertexShader: stripVertex, fragmentShader: stripFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...ribbon, uDepth: lit.uDepth, ...n('uWidth', 'uLines') } }));
    const geometry = this.own(new THREE.InstancedBufferGeometry()), corners = new Float32Array((DRAWN + 1) * 6), index: number[] = [];
    for (let i = 0; i <= DRAWN; i++) { corners.set([i / DRAWN, -1, 0, i / DRAWN, 1, 0], i * 6); if (i < DRAWN) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    geometry.setAttribute('position', new THREE.BufferAttribute(corners, 3)); geometry.setIndex(index);
    geometry.setAttribute('aRibbon', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MOST }, (_, i) => i), 1)); geometry.instanceCount = MOST;
    const mesh = new THREE.Mesh(geometry, this.strip); mesh.frustumCulled = false; this.strips.add(mesh);
    this.clear();
  }

  step(seconds: number, _time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.orbit, m = this.measure.uniforms, r = this.strip.uniforms, s = this.show.uniforms, { renderer } = this.passes, rings = Math.round(p.rings), run = seconds * p.speed * 2.6;
    this.way += ((p.speed < 0 ? -1 : 1) - this.way) * (1 - Math.exp(-seconds * 3));
    this.poses.forEach((pose, i) => {
      const own = .75 + .5 * ((i * .618 + .2) % 1);
      pose.set((pose.x + run * own) % (Math.PI * 2), (pose.y + run * .09 * (i % 2 ? -1 : 1)) % (Math.PI * 2), (pose.z + run * .35 * own) % (Math.PI * 2), (pose.w + run * .22 * own) % (Math.PI * 2));
    });
    m.uDepth.value = feed.depth; m.uBefore.value = this.state.read.texture; m.uEase.value = 1 - Math.exp(-seconds * 3); m.uFollow.value = p.follow;
    this.draw(this.measure, this.state.write); this.state.swap();
    this.readInks(p.palette);
    r.uState.value = this.state.read.texture; r.uRings.value = rings; r.uRadius.value = p.radius; r.uTilt.value = p.tilt; r.uWave.value = p.wave; r.uTail.value = Math.max(p.tail, .1); r.uWay.value = this.way; r.uReverse.value = feed.reverse ? 1 : 0;
    r.uWidth.value = p.width; r.uLines.value = this.height;
    s.uUsed.value = rings * Math.min(12, Math.floor(LAMPS / rings)); s.uCamera.value = feed.camera; s.uBody.value = feed.body; s.uLit.value = p.body; s.uRoom.value = p.room; s.uReverse.value = r.uReverse.value;
    this.draw(this.place, this.lamps); this.draw(this.washing, this.wash); this.draw(this.show, this.scene);
    renderer.setRenderTarget(this.scene); renderer.render(this.strips, this.camera);
    this.finish(p.glow, .3);
  }

  protected resized(): void { this.wash.setSize(this.width >> 2, this.height >> 2); }
  clear(): void { this.empty(this.state.read, this.state.write); }
}
