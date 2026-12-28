/**
 * Net: a net of light hung through the room. It drapes over whoever stands there, stretches when they push into it, and
 * rings when they leave. More nets hang behind the first, each a little less pushed, so a body becomes a nest of shells.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';
import type { Signals } from '../react/signals';

const FIELD = [320, 180] as const, NETS = 5;

/** r: how far the net is pushed towards you, g: how fast. b, a: the waves on it and their speed. */
const moveFragment = /* glsl */`
${depthGLSL}
uniform sampler2D uState, uBody; uniform float uStep, uTime, uSpring, uPush, uWave, uBass, uReverse;
float want(vec2 p) {
  vec4 body = texture2D(uBody, clamp(p, .002, .998));
  if (uReverse > .5) { float r = max(body.r, 0.); return body.a * exp(-r * 7.) * .9; }
  vec4 d = depthAt(p); float round = sqrt(clamp(-body.r * 8., 0., 1.)) * body.a;
  return d.a * (.20 + .34 * d.g + 3.4 * d.b + .55 * round) + (1. - d.a) * .14 * d.r;
}
void main() {
  vec2 e = 1. / vec2(${FIELD[0]}., ${FIELD[1]}.), at = (vUv - .5) * vec2(16. / 9., 1.);
  vec4 s = texture2D(uState, vUv), around = texture2D(uState, vUv + vec2(e.x, 0.)) + texture2D(uState, vUv - vec2(e.x, 0.)) + texture2D(uState, vUv + vec2(0., e.y)) + texture2D(uState, vUv - vec2(0., e.y));
  float to = want(vUv) * 2.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; to += want(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .014); } to *= uPush / 8.;
  // Cloth: it is pulled straight by what is round it, so it spans between a head and a shoulder instead of dropping in.
  float stiff = 190., drag = 2. * sqrt(stiff) * mix(1., .16, uSpring);
  s.g = (s.g + (stiff * (to - s.r) + 900. * (around.r * .25 - s.r)) * uStep) / (1. + drag * uStep); s.r += clamp(s.g, -8., 8.) * uStep;
  s.a = (s.a + (9000. * (around.b * .25 - s.b) - 3. * s.b + (to - s.r) * 30. * uSpring) * uStep) / (1. + 1.3 * uStep); s.b += clamp(s.a, -5., 5.) * uStep;
  gl_FragColor = clamp(s, vec4(-.6, -8., -.3, -5.), vec4(1.6, 8., .3, 5.));
}`;

const netVertex = /* glsl */`
precision highp float;
uniform sampler2D uState; uniform mat4 uView; uniform float uGap, uWave, uTime, uBass, uCount;
varying vec2 vAt, vIn; varying float vHigh, vSlope, vNet, vAway;
void main() {
  float net = float(gl_InstanceID); vec2 at = (uv - .5) * vec2(1.22, 1.16) + .5, e = vec2(9. / 16., 1.) * .008, in_ = clamp(at, .004, .996);
  vec4 s = texture2D(uState, in_); float hold = pow(.62, net);
  vec2 p = (at - .5) * vec2(16. / 9., 1.);
  float swell = sin(dot(p, vec2(3.1, 1.7)) + uTime * .7 + net * .9) * sin(dot(p, vec2(-2.2, 4.1)) - uTime * .53 + net * 1.7) + .5 * sin(p.x * 9. + uTime * 1.3 + net) * sin(p.y * 7. - uTime * .9);
  float high = (s.r + s.b) * hold + swell * uWave * (.05 + .09 * uBass);
  vHigh = s.r * hold; vNet = net; vAt = p; vIn = at;
  vSlope = length(vec2(texture2D(uState, in_ + vec2(e.x, 0.)).r - texture2D(uState, in_ - vec2(e.x, 0.)).r, texture2D(uState, in_ + vec2(0., e.y)).r - texture2D(uState, in_ - vec2(0., e.y)).r)) / .016 * hold;
  vec4 seen = uView * vec4(p * (1. + .1 * net), high * .62 - net * uGap, 1.); vAway = -seen.z;
  // The eye stands 1.9 away and the net fills the frame from there.
  gl_Position = vec4(seen.xy * 1.9 / vec2(16. / 18., .5), 0., max(-seen.z, .05));
}`;
const netFragment = /* glsl */`
precision highp float; varying vec2 vAt, vIn; varying float vHigh, vSlope, vNet, vAway;
uniform sampler2D uBody; uniform float uReverse, uMesh, uWidth, uFold, uRings, uSpread, uPixel, uCount, uShape, uTime, uHit;
${inkGLSL}
/** A line every whole number, never thinner than the screen can show and dimmer instead. */
float lines(float x, float w) { float f = fwidth(x), d = abs(fract(x - .5) - .5), wide = max(w, f * .7); return (1. - smoothstep(wide, wide + f, d)) * min(1., w / wide * 1.4) * (1. - smoothstep(.35, .8, f)); }
void main() {
  vec2 q = vAt * uMesh; float w = uWidth, a;
  if (uShape < .5) a = max(lines(q.x, w), lines(q.y, w));
  else if (uShape < 1.5) { vec2 k = vec2(q.x * .866 + q.y * .5, q.y); a = max(max(lines(k.x, w), lines(k.y, w)), lines(k.x - k.y, w)); }
  else if (uShape < 2.5) a = lines(q.y, w * 1.4);
  else { vec2 c = abs(fract(q) - .5) * 2., f = fwidth(q); float r = max(w * 3.2, length(f)); a = (1. - smoothstep(r - length(f), r + length(f), length(1. - c))) * min(1., w * 3.2 / r); }
  // Outlines inside outlines, like the rings of a tree, sinking inwards.
  vec4 body = texture2D(uBody, clamp(vIn, .002, .998)); float r = body.r * (uReverse > .5 ? -1. : 1.), in_ = body.a * smoothstep(.006, -.006, r);
  float ring = uRings * body.a * (lines(r * 42. + uTime * .3, .07) * in_ * (.35 + .65 * exp(r * 12.)) + 1.8 * exp(-abs(body.r) * 330.));
  float fold = smoothstep(.1, 2.6, vSlope), light = (.10 + .62 * in_ * (uReverse > .5 ? exp(-abs(body.r) * 7.) : 1.) + .5 * smoothstep(.1, .8, vHigh) + 1.6 * fold * uFold) * pow(.62, vNet);
  vec3 c = ink(uSpread * (.62 - .62 * clamp(vHigh * 1.15, 0., 1.) + .12 * vNet) + .02 * vAt.x);
  c = mix(c, vec3(1.), .35 * fold * uFold);
  // The net fades out into the dark at its hem.
  vec2 hem = smoothstep(vec2(1.02, .575), vec2(.80, .44), abs(vAt));
  gl_FragColor = vec4(c * (a * light + ring * .55 * pow(.55, vNet)) * (.35 + .65 * hem.x * hem.y) * (1. + .7 * uHit) * 1.5, 1.);
}`;

export class Net extends Lit {
  private readonly state: Pair;
  private readonly move: THREE.ShaderMaterial;
  private readonly net: THREE.ShaderMaterial;
  private readonly cloth: THREE.InstancedBufferGeometry;
  private readonly world = new THREE.Scene();
  private readonly eye = new THREE.PerspectiveCamera();
  private bass = 0;
  private beat = 0;
  private hit = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.scene.samples = 4;
    const n = (...keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 as unknown }]));
    this.state = this.own(passes.pair(...FIELD, { float: true }));
    this.move = this.own(passes.material(moveFragment, n('uDepth', 'uState', 'uBody', 'uStep', 'uTime', 'uSpring', 'uPush', 'uWave', 'uBass', 'uReverse')));
    this.net = this.own(new THREE.ShaderMaterial({ vertexShader: netVertex, fragmentShader: netFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      uniforms: { ...n('uState', 'uBody', 'uReverse', 'uGap', 'uWave', 'uTime', 'uBass', 'uCount', 'uMesh', 'uWidth', 'uFold', 'uRings', 'uSpread', 'uPixel', 'uShape', 'uHit'), uInk: this.inks, uView: { value: this.eye.matrixWorldInverse } } }));
    const plane = this.own(new THREE.PlaneGeometry(2, 2, 256, 144));
    this.cloth = this.own(new THREE.InstancedBufferGeometry()); this.cloth.index = plane.index; this.cloth.setAttribute('position', plane.attributes.position); this.cloth.setAttribute('uv', plane.attributes.uv);
    const mesh = new THREE.Mesh(this.cloth, this.net); mesh.frustumCulled = false; this.world.add(mesh);
    this.clear();
  }

  setSignals(signals: Signals): void { this.bass = signals['audio.bass'] ?? 0; this.beat = signals['beat.pulse'] ?? 0; }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.net, m = this.move.uniforms, u = this.net.uniforms, steps = Math.min(12, Math.ceil(seconds * 120));
    m.uDepth.value = feed.depth; m.uBody.value = feed.body; m.uStep.value = steps ? seconds / steps : 0; m.uTime.value = time; m.uSpring.value = p.spring; m.uPush.value = p.push * 1.5; m.uReverse.value = feed.reverse ? 1 : 0;
    for (let i = 0; i < steps; i++) { m.uState.value = this.state.read.texture; this.draw(this.move, this.state.write); this.state.swap(); }
    this.hit = Math.max(this.beat * p.sound, this.hit * Math.exp(-seconds / .2));
    const reach = feed.reverse ? .15 : 1, yaw = (p.turn * .75 + Math.sin(time * .15) * .10) * reach, pitch = (.10 + Math.sin(time * .11 + 1) * .06) * reach;
    this.eye.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(1.9);
    this.eye.lookAt(0, 0, 0); this.eye.updateMatrixWorld();
    this.readInks(p.palette);
    u.uState.value = this.state.read.texture; u.uBody.value = feed.body; u.uReverse.value = feed.reverse ? 1 : 0; u.uGap.value = p.gap * .5; u.uWave.value = p.wave * 1.6; u.uTime.value = time; u.uBass.value = this.bass * p.sound; u.uCount.value = p.nets;
    u.uMesh.value = p.mesh; u.uWidth.value = .012 + p.width * p.width * .16; u.uFold.value = p.fold; u.uRings.value = p.rings; u.uSpread.value = p.spread; u.uPixel.value = 1 / this.height; u.uShape.value = Math.round(p.shape); u.uHit.value = this.hit;
    this.cloth.instanceCount = Math.min(NETS, Math.round(p.nets));
    this.empty(this.scene); this.passes.renderer.render(this.world, this.eye);
    this.finish(p.glow, .12);
  }

  clear(): void { this.empty(this.state.read, this.state.write); }
}
