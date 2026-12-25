/**
 * Strings: a wall of taut lines. Bodies push them aside, and a string let go rings like a real one, because it is one:
 * each is a row of 128 points obeying the wave equation (displacement and speed), with its two ends held. Sound shakes
 * them at their own pitch, low ones on the left and high ones on the right.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const POINTS = 128, MOST = 120, DRAWN = 256;

const layoutGLSL = /* glsl */`
uniform float uLayout, uCount;
const vec2 WIDE = vec2(9. / 16., 1.);
/** Where point t of string i rests (uv), and which way it can move. */
void rest(float i, float t, out vec2 at, out vec2 way) {
  float f = (i + .5) / uCount;
  if (uLayout < .5) { at = vec2(f, t * 1.04 - .02); way = vec2(1., 0.); }
  else if (uLayout < 1.5) { at = vec2(t * 1.04 - .02, f); way = vec2(0., 1.); }
  else if (uLayout < 2.5) { vec2 a = vec2(.5, 1.12), b = vec2(.5 + (f - .5) * 2.6, -.04); at = mix(a, b, t); vec2 d = normalize((b - a) / WIDE); way = vec2(-d.y, d.x); }
  else { float r = .06 + f * 1.02, a = t * 6.2831853; way = vec2(sin(a), cos(a)); at = vec2(.5, .48) + way * r * WIDE; }
}`;

const moveFragment = /* glsl */`
${layoutGLSL}
${hashGLSL}
uniform sampler2D uState, uBody; uniform float uStep, uSpeed, uRing, uPush, uWind, uTime, uSound, uPluck, uBeat; uniform vec3 uHeard;
const float N = ${POINTS}.;
vec2 near(float x) { if (uLayout > 2.5) x = mod(x + N, N); return x < 0. || x >= N ? vec2(0.) : texture2D(uState, vec2((x + .5) / N, vUv.y)).rg; }
void main() {
  float x = floor(vUv.x * N), i = floor(vUv.y * ${MOST}.), t = (x + .5) / N, f = (i + .5) / uCount, own = hash(vec2(i, 3.));
  if (i >= uCount) { gl_FragColor = vec4(0.); return; }
  vec2 s = near(x), a = near(x - 1.), b = near(x + 1.);
  float speed = uSpeed * (.8 + .4 * own), pull = speed * speed * (a.x + b.x - 2. * s.x) * N * N;
  // Each is tied back a little all along its length, so it bends round an arm and not from end to end.
  pull -= speed * speed * 16. * s.x;
  // Stiff bends settle first, so a plucked string ends as one smooth curve.
  float v = s.y + uStep * (pull - s.y / uRing) + (a.y + b.y - 2. * s.y) * min(.24, uStep * 14.);
  float shape = sin(t * 3.14159265 * (1. + floor(own * 3.)));
  // A breath of air, so the wall is never dead.
  v += uStep * uWind * .55 * sin(uTime * (.7 + .5 * own) + f * 21. + sin(t * 5. + uTime * .6 + f * 9.) * 1.5) * sin(t * 3.14159265);
  float loud = f < .5 ? mix(uHeard.x, uHeard.y, f * 2.) : mix(uHeard.y, uHeard.z, f * 2. - 1.);
  float tone = 3.14159265 * speed * (1. + floor(own * 3.));
  v += uStep * uSound * loud * loud * 5. * shape * sin(uTime * tone + own * 6.);
  v += uPluck * uSound * step(hash(vec2(i, uBeat)), .3) * 1.1 * exp(-pow((t - .25 - .5 * hash(vec2(i, uBeat + 7.))) * 7., 2.)) * (own < .5 ? -1. : 1.);
  vec2 at, way; rest(i, t, at, way);
  vec4 body = texture2D(uBody, clamp(at + way * s.x * WIDE, vec2(.002), vec2(.998)));
  float deep = .012 - body.r;
  if (body.a > .3 && deep > 0.) {
    // Somebody is in the way: out by the shorter side, and quiet while held.
    float side = dot(body.gb, way), out_ = side < 0. ? -1. : 1.;
    v += uStep * uPush * out_ * (22. + 1500. * min(deep, .07)) * uPush * smoothstep(.0, .25, abs(side)); v *= exp(-uStep * 16.);
  }
  float d = clamp(s.x + v * uStep, -.4, .4);
  gl_FragColor = vec4(d, clamp(v, -12., 12.), 0., 1.);
}`;

const stringVertex = /* glsl */`
precision highp float;
attribute float aString;
uniform sampler2D uState, uBody; uniform float uWidth, uLight, uTime, uPixel, uSpan;
varying float vAcross; varying vec3 vColour; varying float vCore;
${layoutGLSL}
${inkGLSL}
const float N = ${POINTS}.;
vec2 at_(float x) { x = uLayout > 2.5 ? mod(x + N, N) : clamp(x, 0., N - 1.); return texture2D(uState, vec2((x + .5) / N, (aString + .5) / ${MOST}.)).rg; }
/** Between points, a smooth curve through them. */
vec2 bend(float t) {
  float x = t * N - .5, i = floor(x), f = x - i; vec2 a = at_(i - 1.), b = at_(i), c = at_(i + 1.), d = at_(i + 2.);
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}
vec2 point(float t) { vec2 at, way; rest(aString, t, at, way); return at / WIDE + way * bend(t).x; }
void main() {
  gl_Position = vec4(2., 2., 0., 1.); vAcross = position.y; vColour = vec3(0.); vCore = 1.;
  if (aString >= uCount) return;
  float t = position.x, e = .5 / ${DRAWN}.; vec2 p = point(t), along = normalize(point(t + e) - point(t - e) + vec2(1e-6)), across = vec2(-along.y, along.x), s = bend(t);
  // A string shaking faster than the eye is a lens of thin light: as wide as it moved, and as much dimmer.
  float thin = mix(.0009, .0055, uWidth * uWidth), wide = thin + min(abs(s.y) * .012, .03), pixel = 1. / (1080. * uPixel), w = max(wide, pixel) + pixel;
  vec4 body = texture2D(uBody, clamp(p * WIDE, vec2(.002), vec2(.998)));
  float close = body.a * exp(-max(body.r, 0.) * mix(30., 7., uLight)), stir = min(1., abs(s.y) * .5 + abs(s.x) * 3.);
  float f = (aString + .5) / uCount;
  vec3 c = ink(f * .8 + uTime * .012 + s.x * .8);
  vColour = c * (.13 + 2.2 * uLight * close + .9 * stir) * mix(1., thin / wide, .72);
  vCore = w / pixel;
  gl_Position = vec4((p + across * position.y * w) * WIDE * 2. - 1., 0., 1.);
}`;
const stringFragment = /* glsl */`
precision highp float; varying float vAcross; varying vec3 vColour; varying float vCore;
void main() {
  float a = smoothstep(1., 1. - min(1., 1.6 / vCore), abs(vAcross));
  // Round, so a thick one is lit like a rod.
  gl_FragColor = vec4(vColour * a * (.55 + .75 * sqrt(max(0., 1. - vAcross * vAcross))), 1.);
}`;

export class Strings extends Lit {
  private readonly state: Pair;
  private readonly move: THREE.ShaderMaterial;
  private readonly look: THREE.ShaderMaterial;
  private readonly lines = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private heard: Record<string, number> = {};
  private beat = 0;
  private before = 0;
  private layout = -1;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    const none = () => ({ value: null }), n = (value = 0) => ({ value }), layout = { uLayout: n(), uCount: n(40) };
    this.state = this.own(passes.pair(POINTS, MOST, { float: true, nearest: true }));
    this.move = this.own(passes.material(moveFragment, { ...layout, uState: none(), uBody: none(), uHeard: { value: new THREE.Vector3() },
      ...Object.fromEntries(['uStep', 'uSpeed', 'uRing', 'uPush', 'uWind', 'uTime', 'uSound', 'uPluck', 'uBeat'].map(k => [k, n()])) }));
    this.look = this.own(new THREE.ShaderMaterial({ vertexShader: stringVertex, fragmentShader: stringFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { ...layout, uState: none(), uBody: none(), uInk: this.inks, ...Object.fromEntries(['uWidth', 'uLight', 'uTime', 'uPixel'].map(k => [k, n()])) } }));
    const geometry = this.own(new THREE.InstancedBufferGeometry()), corners = new Float32Array((DRAWN + 1) * 6), index: number[] = [];
    for (let i = 0; i <= DRAWN; i++) { corners.set([i / DRAWN, -1, 0, i / DRAWN, 1, 0], i * 6); if (i < DRAWN) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    geometry.setAttribute('position', new THREE.BufferAttribute(corners, 3)); geometry.setIndex(index);
    geometry.setAttribute('aString', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MOST }, (_, i) => i), 1)); geometry.instanceCount = MOST;
    const mesh = new THREE.Mesh(geometry, this.look); mesh.frustumCulled = false; this.lines.add(mesh);
    this.clear();
  }

  setSignals(signals: Record<string, number>): void { this.heard = signals; }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.strings, m = this.move.uniforms, s = this.look.uniforms, { renderer } = this.passes, signals = this.heard;
    if (p.layout !== this.layout) { this.layout = p.layout; this.clear(); }
    m.uLayout.value = p.layout; m.uCount.value = Math.round(p.count);
    const speed = 1.6 + 4 * p.tension, pulse = signals['beat.pulse'] ?? 0;
    // Small enough steps that a wave never crosses a whole point in one; when that takes too many, the wave slows.
    const steps = Math.min(40, Math.ceil(seconds * speed * 1.2 * POINTS / .8));
    m.uBody.value = feed.body; m.uSpeed.value = steps ? Math.min(speed, .8 * steps / (seconds * 1.2 * POINTS)) : speed; m.uRing.value = .12 + 2.6 * p.ring * p.ring; m.uPush.value = p.push; m.uWind.value = p.wind; m.uSound.value = p.sound;
    m.uHeard.value.set(signals['audio.bass'] ?? 0, signals['audio.mids'] ?? 0, signals['audio.highs'] ?? 0); m.uStep.value = seconds / Math.max(1, steps);
    if (pulse > this.before + .3) { this.beat = (this.beat + 1) % 997; m.uPluck.value = 1; } else m.uPluck.value = 0;
    this.before = pulse; m.uBeat.value = this.beat;
    for (let i = 0; i < steps; i++) {
      m.uState.value = this.state.read.texture; m.uTime.value = time + m.uStep.value * i;
      this.draw(this.move, this.state.write); this.state.swap(); m.uPluck.value = 0;
    }
    this.readInks(p.palette);
    s.uState.value = this.state.read.texture; s.uBody.value = feed.body; s.uWidth.value = p.width; s.uLight.value = p.light; s.uTime.value = time; s.uPixel.value = this.height / 1080;
    this.empty(this.scene); renderer.setRenderTarget(this.scene); renderer.render(this.lines, this.camera);
    this.finish(p.glow, .5);
  }

  clear(): void { this.empty(this.state.read, this.state.write); }
}
