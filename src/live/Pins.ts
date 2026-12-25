/**
 * Pins: a wall of real rods, pushed out into the shape of whoever stands there, after MIT's inFORM and Daniel Rozin's
 * mechanical mirrors. One small texture over the wall holds how far out each place is and how fast it moves, on a spring,
 * and the ripples people leave; every pin is a solid prism that reads its own height from it.
 *
 * The wall stays square to the picture and only the eye moves aside, like a view camera: it fills the frame from any side,
 * and people stay where they really stand.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const FIELD = [256, 144] as const;
/** How far the wall goes on past the picture, in picture heights: pins set back show a little more of it. */
const PAST = [.16, .13] as const;
const HALF = 8 / 9;

/** r how far out, g its speed, b the ripple on top, a the ripple's speed. */
const moveFragment = /* glsl */`
${depthGLSL}
${hashGLSL}
uniform sampler2D uState, uBody; uniform float uStep, uTime, uSpring, uWave, uReverse;
void main() {
  vec2 e = 1. / vec2(${FIELD[0]}., ${FIELD[1]}.), at = (vUv - .5) * vec2(16. / 9., 1.);
  vec4 s = texture2D(uState, vUv), d = depthAt(vUv), body = texture2D(uBody, clamp(vUv, .002, .998));
  vec4 around = texture2D(uState, vUv + vec2(e.x, 0.)) + texture2D(uState, vUv - vec2(e.x, 0.)) + texture2D(uState, vUv + vec2(0., e.y)) + texture2D(uState, vUv - vec2(0., e.y));
  // Long swells that cross and bend each other.
  float bend = sin(dot(at, vec2(1.7, 2.9)) - uTime * .23), one = .5 + .5 * sin(dot(at, vec2(5.2, 2.1)) + 1.5 * bend - uTime * .62), two = .5 + .5 * sin(dot(at, vec2(-3.1, 5.6)) + 1.2 * sin(at.x * 2.6 + uTime * .17) + uTime * .43);
  float swell = one * one * one * .7 + two * two * two * .45, want = .03 + uWave * .8 * swell * (1. - .65 * body.a * exp(-max(body.r, 0.) * 5.) * (1. - uReverse)) + (1. - d.a) * (1. - uReverse) * .12 * d.r;
  if (uReverse > .5) {
    float r = max(body.r, 0.), crest = .5 + .5 * sin(r * 30. - uTime * 3.4), ring = .55 * exp(-r * 14.) + .6 * crest * crest * exp(-r * 3.2);
    want = mix(want, want * .5 + ring, body.a) * smoothstep(-.03, .0, body.r);
  } else {
    float round = sqrt(clamp(-body.r * 9., 0., 1.)) * body.a;
    want = mix(want, clamp(.3 + .5 * d.g * d.g + 3.2 * d.b + .45 * round, .25, 1.4), d.a);
  }
  float own = .85 + .3 * hash(floor(gl_FragCoord.xy) + 700.), stiff = 130. * own, drag = 2. * sqrt(stiff) * mix(1., .13, uSpring);
  s.g = (s.g + (stiff * (want - s.r) + 260. * (around.r * .25 - s.r)) * uStep) / (1. + drag * uStep);
  s.r += clamp(s.g, -9., 9.) * uStep;
  // Whatever moves rings the wall around it. Reverse makes rings of its own, which would pile up here.
  s.a = (s.a + (${(.25 * FIELD[1] * FIELD[1]).toFixed(1)} * (around.b - 4. * s.b) - 5. * s.b + (want - s.r) * 26. * uSpring * (1. - .85 * uReverse)) * uStep) / (1. + 1.5 * uStep);
  s.b += clamp(s.a, -6., 6.) * uStep;
  gl_FragColor = clamp(s, vec4(-.5, -9., -.4, -6.), vec4(1.8, 9., .4, 6.));
}`;

/** What the pins and their light read: r height, g speed, b height around there. */
const fieldFragment = /* glsl */`
uniform sampler2D uState;
void main() {
  vec4 s = texture2D(uState, vUv); float sum = 0., all = 0.;
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec4 q = texture2D(uState, vUv + vec2(float(x), float(y)) * 1.5 / vec2(${FIELD[0]}., ${FIELD[1]}.)); float w = exp(-float(x * x + y * y) * .16); sum += (q.r + q.b) * w; all += w; }
  gl_FragColor = vec4(max(s.r + s.b, -.2), s.g + s.a, max(sum / all, -.2), 1.);
}`;

const wallGLSL = /* glsl */`
precision highp float;
const vec2 WALL = vec2(${(HALF + PAST[0]).toFixed(5)}, ${(.5 + PAST[1]).toFixed(5)});
uniform sampler2D uField; uniform float uShape, uPitch, uTall;
${hashGLSL}
vec2 onWall(vec2 p) { return clamp(p * vec2(9. / 16., 1.) + .5, vec2(.004), vec2(.996)); }
/** The middle of the pin that covers p. Round and hex pins stand in offset rows. */
vec2 middleOf(vec2 p) {
  if (uShape < .5) return (floor(p / uPitch) + .5) * uPitch;
  vec2 cell = vec2(uPitch, uPitch * 1.7320508), a = (floor(p / cell) + .5) * cell, b = floor(p / cell + .5) * cell;
  vec2 da = p - a, db = p - b; return dot(da, da) < dot(db, db) ? a : b;
}
/** Where a pin's face is, towards the eye. No two pins are cut to quite the same length. */
float topOf(vec2 middle) { return (texture2D(uField, onWall(middle)).r - .3) * uTall + (hash(floor(middle / uPitch * 4. + .5) + 1700.) - .5) * uPitch * .12; }`;

/** Every pin's top painted flat on the wall, so light can be walked past the pins at one read a step. r the top, g the wall around it. */
const topsFragment = /* glsl */`
varying vec2 vUv;
${wallGLSL}
void main() { vec2 p = (vUv - .5) * 2. * WALL; gl_FragColor = vec4(topOf(middleOf(p)), (texture2D(uField, onWall(p)).b - .3) * uTall, 0., 1.); }`;

const pinVertex = /* glsl */`
${wallGLSL}
${inkGLSL}
uniform vec3 uEye; uniform vec2 uFirst; uniform float uAcross, uRadius, uColour;
varying vec3 vAt, vNormal; varying vec2 vLocal; flat varying vec2 vMiddle, vTilt; flat varying float vTop, vOut, vSpeed; flat varying vec3 vPaint;
void main() {
  float id = float(gl_InstanceID); vec2 cell = vec2(mod(id, uAcross), floor(id / uAcross)) + uFirst;
  vMiddle = uShape < .5 ? (cell + .5) * uPitch : vec2(cell.x + .5 * mod(cell.y, 2.), cell.y * .8660254) * uPitch;
  vec2 uv = onWall(vMiddle); vec4 f = texture2D(uField, uv); vec2 e = vec2(9. / 16., 1.) * max(uPitch, .012);
  vTop = topOf(vMiddle); vOut = f.r; vSpeed = f.g;
  // Each face leans a little the way the shape does, and a little its own way, as a hand-built wall would.
  vTilt = -vec2(texture2D(uField, uv + vec2(e.x, 0.)).b - texture2D(uField, uv - vec2(e.x, 0.)).b, texture2D(uField, uv + vec2(0., e.y)).b - texture2D(uField, uv - vec2(0., e.y)).b) / (2. * e.y) * uTall * .75;
  vTilt = vTilt / (1. + .55 * length(vTilt)) + (hash2(cell + 571.) - .5) * .07;
  float t = clamp(f.r, 0., 1.15);
  vPaint = mix(vec3(.8), ink(clamp(.01 + t * .7 + (hash(cell + 509.) - .5) * .07, 0., .8)), uColour);
  vLocal = position.xy; vNormal = normal;
  // A pin is only as long as can be seen past the pins next to it: hidden sides cost as much as shown ones.
  float to = vTop;
  if (position.z < .5) {
    float sides = uShape < .5 ? 4. : 6.;
    for (float i = 0.; i < sides; i++) { float a = i / sides * 6.2831853; to = min(to, topOf(middleOf(vMiddle + vec2(cos(a), sin(a)) * uPitch))); }
    to -= (uPitch - uRadius * 2.) * 4. + uPitch * .2;
  }
  vAt = vec3(vMiddle + position.xy * uRadius, to);
  float w = uEye.z - vAt.z;
  gl_Position = vec4(((vAt.xy - uEye.xy) * uEye.z + uEye.xy * w) / vec2(${HALF}, .5), w * 1.2857143 - 1.1428571, w);
}`;
const pinFragment = /* glsl */`
${wallGLSL}
uniform vec3 uEye, uKey, uRim, uKeyLight, uRimLight, uInk[5]; uniform float uRadius, uPixel, uTips; uniform sampler2D uTops;
varying vec3 vAt, vNormal; varying vec2 vLocal; flat varying vec2 vMiddle, vTilt; flat varying float vTop, vOut, vSpeed; flat varying vec3 vPaint;
vec4 topAt(vec2 p) { return texture2D(uTops, p / WALL * .5 + .5); }
/** How much of a lamp gets past the pins in between: hard where they touch, softer further off. */
float reaches(vec3 to, int steps) {
  float flatFar = max(length(to.xy), 1e-3), rise = to.z / flatFar, open = 1.; vec2 way = to.xy / flatFar;
  for (int i = 0; i < steps; i++) {
    float k = float(i), far = uPitch * (.4 + .62 * k + .08 * k * k);
    open = min(open, 1. - smoothstep(0., uPitch * .25 + far * .22, topAt(vAt.xy + way * far).r - vAt.z - rise * far));
  }
  return open;
}
float gloss(vec3 n, vec3 l, vec3 v, float tight) { return pow(max(dot(n, normalize(l + v + vec3(0., 0., 1e-4))), 0.), tight) * (tight + 8.) * .04; }
void main() {
  bool face = vNormal.z > .5; vec3 n = vNormal; float below = vTop - vAt.z;
  // The cut edge is rounded over, never thinner than the screen can show.
  float bevel = max(uRadius * .13, uPixel * 1.1), fine = smoothstep(2., 5., uRadius / uPixel);
  if (face) {
    vec2 a = abs(vLocal), out_ = uShape < .5 ? (a.x > a.y ? vec2(sign(vLocal.x), 0.) : vec2(0., sign(vLocal.y))) : vLocal / max(length(vLocal), 1e-3);
    float edge = 1. - length(vLocal);
    if (uShape < .5) edge = 1. - max(a.x, a.y);
    else if (uShape > 1.5) { vec2 h = vec2(.5, .8660254); float p1 = a.x, p2 = dot(a, h); edge = 1. - max(p1, p2); out_ = p1 > p2 ? vec2(sign(vLocal.x), 0.) : h * sign(vLocal + 1e-5); }
    float turn = 1. - smoothstep(0., bevel, edge * uRadius);
    n = normalize(vec3(vTilt + (uShape > .5 && uShape < 1.5 ? vLocal * .3 : vec2(0.)) + out_ * turn * .9 * fine, 1.));
  } else n = normalize(vNormal + vec3(0., 0., .9 * fine * (1. - smoothstep(0., bevel, below))));
  vec3 v = normalize(uEye - vAt), key = uKey - vAt, rim = uRim - vAt; float keyFar = max(length(key), 1e-3), rimFar = max(length(rim), 1e-3); vec3 kl = key / keyFar, rl = rim / rimFar;
  // How much open air there is: pins around that stand higher close it off.
  float shut = 0., all = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7853982 + .39; vec2 way = vec2(cos(a), sin(a)); float w = face ? 1. : max(dot(way, vNormal.xy), 0.);
    float near = max(topAt(vAt.xy + way * uPitch * .8).r - vAt.z, 0.) / uPitch, wide = max(topAt(vAt.xy + way * uPitch * 3.).g - vAt.z, 0.) / (uPitch * 3.);
    shut += w * (.6 * near / (near + .7) + .4 * wide / (wide + .5)); all += w;
  }
  float air = 1. - shut / max(all, 1e-3); air *= air;
  float keyOn = max(dot(n, kl), 0.), rimOn = max(dot(n, rl), 0.);
  if (keyOn > 0.) keyOn *= reaches(key, 10); if (rimOn > 0.) rimOn *= reaches(rim, 6);
  vec3 keyIn = uKeyLight * keyOn / (keyFar * keyFar + .3), rimIn = uRimLight * rimOn / (rimFar * rimFar);
  // Pins set back are the dark of the wall.
  float deep = mix(.035, 1., pow(smoothstep(.0, .7, vOut), 2.3)); vec3 paint = vPaint * deep;
  vec3 c = paint * (keyIn + rimIn) + paint * air * (uKeyLight * .012 + uRimLight * .02 * (1.2 - n.z));
  c += (.09 + .91 * deep) * (mix(vec3(1.), vPaint, .35) * (keyIn * gloss(n, kl, v, 70.) * .45 + rimIn * gloss(n, rl, v, 40.) * .5));
  // A pin on the move lights at its tip.
  float tip = uTips * smoothstep(.5, 4., abs(vSpeed)) * smoothstep(.1, .7, vOut);
  c += mix(uInk[1], uInk[3], .5) * tip * (face ? 1.2 : 2.2 * exp(-max(below, 0.) / (uPitch * 1.2)));
  gl_FragColor = vec4(min(max(c, 0.), vec3(5.)), 1.);
}`;

/** One pin, its inside radius 1 and z from 0 (the wall) to 1 (its face): sides, then the face. No back: it is never seen. */
function pin(sides: number, smooth: boolean): THREE.InstancedBufferGeometry {
  const at: number[] = [], normals: number[] = [], index: number[] = [], turn = Math.PI * 2 / sides, far = smooth ? 1 : 1 / Math.cos(turn / 2);
  const corner = (a: number, z: number, n: number | null) => { at.push(Math.cos(a) * far, Math.sin(a) * far, z); normals.push(...(n === null ? [0, 0, 1] : [Math.cos(n), Math.sin(n), 0])); return at.length / 3 - 1; };
  for (let i = 0; i < sides; i++) {
    const a = (i - .5) * turn, b = a + turn, [from, to] = smooth ? [a, b] : [i * turn, i * turn];
    const p = corner(a, 0, from), q = corner(b, 0, to), r = corner(b, 1, to), s = corner(a, 1, from);
    index.push(p, q, r, p, r, s);
  }
  // The face as a fan. Few corners matter: there are twenty thousand pins.
  const first = at.length / 3;
  for (let i = 0; i < sides; i++) { corner((i - .5) * turn, 1, null); if (i > 1) index.push(first, first + i - 1, first + i); }
  const geometry = new THREE.InstancedBufferGeometry(); geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

export class Pins extends Lit {
  private readonly state: Pair;
  private readonly field: THREE.WebGLRenderTarget;
  private readonly tops: THREE.WebGLRenderTarget;
  private readonly paintTops: THREE.ShaderMaterial;
  private readonly move: THREE.ShaderMaterial;
  private readonly gather: THREE.ShaderMaterial;
  private readonly pins: THREE.ShaderMaterial;
  private readonly shapes: THREE.InstancedBufferGeometry[];
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly wall = new THREE.Scene();
  /** Only for three.js: the pins place themselves. */
  private readonly camera = new THREE.Camera();

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    // Before its first use, so it is made this way: solid things, with clean edges.
    this.scene.samples = 4; this.scene.depthBuffer = true;
    const n = (keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 }])), v = () => ({ value: new THREE.Vector3() });
    this.state = this.own(passes.pair(...FIELD, { float: true, nearest: true }));
    this.field = this.own(passes.target(...FIELD));
    this.move = this.own(passes.material(moveFragment, { uState: { value: null }, uBody: { value: null }, uDepth: { value: null }, ...n(['uStep', 'uTime', 'uSpring', 'uWave', 'uReverse']) }));
    this.gather = this.own(passes.material(fieldFragment, { uState: { value: null } }));
    this.tops = this.own(passes.target(1152, 692));
    this.paintTops = this.own(passes.material(topsFragment, { uField: { value: this.field.texture }, ...n(['uShape', 'uPitch', 'uTall']) }));
    this.pins = this.own(new THREE.ShaderMaterial({ vertexShader: pinVertex, fragmentShader: pinFragment, blending: THREE.NoBlending, toneMapped: false, uniforms: {
      uField: { value: this.field.texture }, uTops: { value: this.tops.texture }, uInk: this.inks, uEye: v(), uKey: v(), uRim: v(), uKeyLight: v(), uRimLight: v(), uFirst: { value: new THREE.Vector2() },
      ...n(['uShape', 'uPitch', 'uTall', 'uAcross', 'uRadius', 'uColour', 'uPixel', 'uTips']) } }));
    this.shapes = [pin(4, false), pin(20, true), pin(6, false), pin(9, true)].map(g => this.own(g));
    this.mesh = new THREE.Mesh(this.shapes[0], this.pins); this.mesh.frustumCulled = false; this.wall.add(this.mesh);
    this.clear();
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.pins, m = this.move.uniforms, u = this.pins.uniforms, shape = Math.round(p.shape);
    // Short steps of their own, or a slow frame would throw the springs.
    const steps = Math.min(12, Math.ceil(seconds * 120));
    m.uBody.value = feed.body; m.uDepth.value = feed.depth; m.uStep.value = steps ? seconds / steps : 0; m.uSpring.value = p.spring; m.uWave.value = p.wave; m.uReverse.value = feed.reverse ? 1 : 0;
    for (let i = 1; i <= steps; i++) {
      m.uTime.value = time - seconds * (1 - i / steps); m.uState.value = this.state.read.texture;
      this.draw(this.move, this.state.write); this.state.swap();
    }
    this.gather.uniforms.uState.value = this.state.read.texture; this.draw(this.gather, this.field);

    const pitch = 1.25 / p.count, row = shape ? pitch * Math.sqrt(3) / 2 : pitch, across = Math.ceil((HALF + PAST[0]) / pitch), up = Math.ceil((.5 + PAST[1]) / row);
    this.mesh.geometry = this.shapes[shape === 1 && p.count > 64 ? 3 : shape]; this.mesh.geometry.instanceCount = across * 2 * up * 2;
    u.uFirst.value.set(-across, -up); u.uAcross.value = across * 2;
    u.uShape.value = shape; u.uPitch.value = pitch; u.uRadius.value = pitch * .5 * (1 - p.gap * .6); u.uPixel.value = 1 / this.height;
    u.uTall.value = .06 + p.push * .46; u.uColour.value = p.colour; u.uTips.value = p.glow;
    u.uEye.value.set(p.turn * .95 + Math.sin(time * .13) * .09, -.24 + Math.sin(time * .097 + 1) * .07, 1.5);
    const a = p.light * Math.PI * 2;
    u.uKey.value.set(Math.cos(a) * 1.25, Math.sin(a) * .95, .8); u.uRim.value.set(-Math.cos(a) * 1.3, -Math.sin(a) * 1, .42);
    this.readInks(p.palette);
    const lamp = (to: THREE.Vector3, ink: number, plain: number, power: number) => { const c = this.inks.value[ink], most = Math.max(c.x, c.y, c.z, 1e-3); to.set(c.x / most, c.y / most, c.z / most).lerp(new THREE.Vector3(1, 1, 1), plain).multiplyScalar(power); };
    lamp(u.uKeyLight.value, 0, .1 + .65 * p.colour, 2.9); lamp(u.uRimLight.value, 2, .2 * p.colour, 2.8);
    for (const k of ['uShape', 'uPitch', 'uTall']) this.paintTops.uniforms[k].value = u[k].value;
    this.draw(this.paintTops, this.tops);
    this.empty(this.scene); this.passes.renderer.render(this.wall, this.camera);
    this.finish(p.glow);
  }

  clear(): void { this.empty(this.state.read); }
}
