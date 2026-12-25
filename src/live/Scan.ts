/**
 * Scan: the room and the people as a laser scanner sees them. Every point of light sits at its real distance, and a camera
 * that drifts around it shows that. Sheets of laser light pass through the depth and light what they touch, which then
 * cools through the palette. How hot a point is follows from how long ago a sheet passed its depth, not from a picture of
 * what was lit before, so nobody who moves leaves a ghost of themselves on the wall.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';
import type { Signals } from '../react/signals';

/** Points at most. The room shows half of its own, people all of theirs. */
const MOST = 300_000, BEATS = 3;
const FIELD = [960, 540] as const;
/** How far the sheets travel before the pattern repeats: a little more than the whole depth. */
const ROUND = 1.35;

/** r: distance, 0 far to 1 near, with people's own shape made bolder. g: a person. b: 0 where it steps from one thing to another. a: how bright it answers. */
const surfaceFragment = /* glsl */`
${depthGLSL}
uniform sampler2D uBefore, uCamera, uBody; uniform float uEase, uReverse;
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
const float BOLD = 1.5;
/** 1 where one side carries straight on and the other does not: a steep floor is no step. Also where a person begins or ends. */
float stepAt(vec4 d, vec2 e, float loose) {
  vec4 l = depthAt(vUv - e), r = depthAt(vUv + e); float z = d.r + d.b * BOLD, zl = l.r + l.b * BOLD, zr = r.r + r.b * BOLD;
  return max(smoothstep(.12, .3, abs(l.a - r.a)), max(smoothstep(.018, .04, abs(zl + zr - 2. * z) * loose), smoothstep(.05, .1, loose * max(abs(zl - z), abs(zr - z)))));
}
void main() {
  vec4 d = depthAt(vUv); vec2 e = vec2(9. / 16., 1.) * .006;
  float z = clamp(d.r + d.b * BOLD, 0., 1.1), before = texture2D(uBefore, vUv).r;
  // The model's small trembling is eased away; somebody arriving or leaving is taken at once, or points would fly between them and the wall.
  z = mix(before, z, max(uEase, smoothstep(.02, .06, abs(z - before))));
  // Well inside a body a limb may step more. Near its outline nothing may, or points would stretch from it to the wall.
  float loose = mix(1., .35, d.a * smoothstep(.015, .045, -texture2D(uBody, vUv).r)), keep = 1. - max(stepAt(d, vec2(e.x, 0.), loose), stepAt(d, vec2(0., e.y), loose));
  // A scanner also hears how well each point answers: that brings out faces, folds and things on a shelf.
  float here = luma(vUv), around = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; around += luma(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .022) * .125; }
  float answer = clamp(.35 + .9 * sqrt(max(here, 0.)) + 1.5 * (here - around) / (around + .12), .12, 2.2);
  vec3 n = depthNormal(vUv, mix(1.2, 4., d.a));
  float form = .1 + 1.15 * max(dot(n, normalize(vec3(-.55, .5, .7))), 0.);
  gl_FragColor = vec4(z, d.a, keep, mix(answer, 1., uReverse) * mix(1., form * 1.25, d.a));
}`;

const pointVertex = /* glsl */`
precision highp float;
/** xy: place in the picture, z and w: chance. */
attribute vec4 ref;
uniform sampler2D uSurface, uBody; uniform mat4 uView; uniform vec3 uBeats[${BEATS}]; uniform vec2 uTilt; uniform vec3 uCool, uWarm;
uniform float uPixel, uSize, uPhase, uCount, uWay, uWidth, uTrail, uRoom, uScatter, uReverse, uTime;
varying vec3 vColour; varying float vRadius, vPoint;
${inkGLSL}
const float ROWS = 230., LENS = .42;
/** Blue looks darker than yellow or white at the same strength: evened out. */
vec3 even(vec3 c) { return c * 1.35 / (.75 + dot(min(c, 1.), vec3(.21, .72, .07))); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vColour = vec3(0.); vRadius = vPoint = 1.;
  // In lines, like a scanner, but no two points quite in step.
  vec2 at = vec2(ref.x, (floor(ref.y * ROWS) + .5 + (ref.w - .5) * .3) / ROWS);
  // The room carries on a little past what the camera sees, so moving around it does not show where it was cut.
  at = (at - .5) * vec2(1.44, 1.2) + .5; vec2 past = max(max(-at, at - 1.), 0.);
  vec4 s = texture2D(uSurface, at); float person = smoothstep(.3, .7, s.g);
  if (s.b < .5 || ref.z > mix(.5, 1., person) || person * max(uReverse, step(1e-5, past.x + past.y)) > .5) return;
  // The far half of a room is most of what there is to see, so the sheets take their time there. They lean, or a flat wall would light up all at once.
  float q = pow(max(s.r, 0.), .62) + dot(at - .5, uTilt) + .012 * sin(at.x * 9. + uTime * .3) * sin(at.y * 7. - uTime * .23);
  // Reverse: the sheets run out of the people and over the room, still bending where it bends.
  if (uReverse > .5) { vec4 body = texture2D(uBody, at); q = mix(q, max(body.r, 0.) * 1.3 + q * .3, clamp(body.a, 0., 1.)); }
  float gap = ${ROUND} / uCount, back = mix(uWidth, uTrail, max(uWay, 0.)), front = mix(uWidth, uTrail, max(-uWay, 0.));
  float f = (uPhase - q) / gap, behind = fract(f) * gap, ahead = gap - behind, which = mod(floor(f), uCount);
  float close = min(behind, ahead) / uWidth, core = exp(-close * close), tail = max(exp(-behind / back), exp(-ahead / front));
  float age = clamp(-log(max(tail, 1e-4)) / 2.6, 0., 1.), hue = which * .2;
  float struck = 0.;
  for (int i = 0; i < ${BEATS}; i++) {
    float from = (uBeats[i].x - q) * uBeats[i].z;
    struck = max(struck, uBeats[i].y * (from > 0. ? exp(-from / .1) : exp(-from * from / .0012)));
  }
  // Points jump off where the light has just been, and settle.
  float shake = uScatter * (max(core, pow(max(tail, 0.), 3.)) + struck * 1.4 + .08);
  vec3 chance = fract(vec3(ref.z * 913.7, ref.w * 517.3, (ref.z + ref.w) * 771.1)) * 2. - 1.;
  float far = 1. / (.3 + .7 * s.r);
  vec3 place = vec3((at * 2. - 1.) * vec2(16. / 9., 1.) * LENS, -1.) * far;
  place += (chance * vec3(.1, .1, .2) + vec3(0., 0., .1)) * chance.z * chance.z * shake;
  vec4 seen = uView * vec4(place, 1.); float away = -seen.z;
  if (away < .2) return;
  gl_Position = vec4(seen.xy / (vec2(16. / 9., 1.) * LENS * .95) / away, 0., 1.);
  // The cloud thins out towards its own edges.
  float edge = (1. - smoothstep(.05, .13 + .09 * ref.w, past.x)) * (1. - smoothstep(0., .04 + .04 * ref.w, past.y));
  float light = 2.6 * (.4 + 1.6 * ref.w * ref.w * ref.w) * s.a;
  // Between sweeps people wait in another colour than the room, so they stand out before any light reaches them.
  vec3 rest = mix(uCool, uWarm, person); float lit = pow(max(tail, 0.), .8), hit = max(core, struck);
  // One colour takes over from the other quickly: half blue and half yellow is grey.
  vec3 c = mix(mix(ink(mix(hue, .8, age)), rest, pow(age, 6.)), mix(ink(hue + step(core, struck) * .4), vec3(1.), .12), smoothstep(.25, .5, hit));
  c *= max(mix(mix(.2, .5, person), mix(1.2, 1.5, person), lit), 3.4 * hit);
  vColour = even(c) * light * edge * mix(uRoom * (1.6 + uReverse) * (1. - .7 * smoothstep(.3, .9, s.r) * (1. - uReverse)), 1., person);
  float radius = mix(.45, 2.6, uSize * uSize) * uPixel * 2. / away * (1. + .25 * hit);
  // Finer than the screen's own dots is drawn as fine as they go, and dimmer.
  vRadius = clamp(radius, .62, 4.5 * uPixel); vColour *= min(1., radius * radius / .3844) / max(1., radius / (1.3 * uPixel));
  vPoint = ceil(vRadius * 3.4 + 1.); gl_PointSize = vPoint;
}`;
const pointFragment = /* glsl */`
precision highp float; varying vec3 vColour; varying float vRadius, vPoint;
void main() { vec2 p = (gl_PointCoord - .5) * vPoint / vRadius; gl_FragColor = vec4(vColour * max(exp(-dot(p, p)) - .05, 0.), 1.); }`;

export class Scan extends Lit {
  private readonly surface: Pair;
  private readonly measure: THREE.ShaderMaterial;
  private readonly light: THREE.ShaderMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly cloud = new THREE.Scene();
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly pivot = new THREE.Vector3(0, 0, -1.9);
  /** Each a sheet sent by a beat: where it is, how bright, and which way it goes. */
  private readonly beats = Array.from({ length: BEATS }, () => new THREE.Vector3(9, 0, 1));
  private phase = .3;
  private way = 1;
  private orbit = 1.1;
  private lean = 0;
  private beat = 0;
  private next = 0;
  private bass = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.surface = this.own(passes.pair(...FIELD));
    const n = (...keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 as unknown }]));
    this.measure = this.own(passes.material(surfaceFragment, n('uDepth', 'uBefore', 'uCamera', 'uBody', 'uEase', 'uReverse')));
    this.light = this.own(new THREE.ShaderMaterial({
      vertexShader: pointVertex, fragmentShader: pointFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      uniforms: { ...n('uSurface', 'uBody', 'uPixel', 'uSize', 'uPhase', 'uCount', 'uWay', 'uWidth', 'uTrail', 'uRoom', 'uScatter', 'uReverse', 'uTime'),
        uInk: this.inks, uView: { value: this.eye.matrixWorldInverse }, uBeats: { value: this.beats }, uTilt: { value: new THREE.Vector2() }, uCool: { value: new THREE.Vector3() }, uWarm: { value: new THREE.Vector3() } },
    }));
    // An even spread at any number of points (the R2 sequence), so Points only draws more or fewer of them.
    const refs = new Float32Array(MOST * 4);
    for (let i = 0; i < MOST; i++) refs.set([(i * .7548776662466927) % 1, (i * .5698402909980532) % 1, Math.random(), Math.random()], i * 4);
    this.geometry = this.own(new THREE.BufferGeometry());
    this.geometry.setAttribute('ref', new THREE.BufferAttribute(refs, 4));
    const points = new THREE.Points(this.geometry, this.light);
    points.frustumCulled = false; this.cloud.add(points);
    this.clear();
  }

  setSignals(signals: Signals, settings: LiveSettings): void {
    const pulse = signals['beat.pulse'] ?? 0, p = settings.scan;
    if (pulse > .5 && this.beat <= .5 && p.beat > 0) { const way = p.speed < 0 ? -1 : 1; this.beats[this.next++ % BEATS].set(way > 0 ? -.15 : 1.25, p.beat, way); }
    this.beat = pulse; this.bass = signals['audio.bass'] ?? 0;
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.scan, m = this.measure.uniforms, u = this.light.uniforms, reverse = feed.reverse ? 1 : 0;
    this.phase = (this.phase + seconds * p.speed * .6 + ROUND) % ROUND;
    this.way += ((p.speed < 0 ? -1 : 1) - this.way) * (1 - Math.exp(-seconds * 5));
    this.lean += seconds * .13; this.orbit += seconds * .32;
    for (const beat of this.beats) if (beat.y > 0) { beat.x += beat.z * seconds * 2.1; if (Math.abs(beat.x - .5) > 1.6) beat.y = 0; }

    m.uDepth.value = feed.depth; m.uBefore.value = this.surface.read.texture; m.uCamera.value = feed.camera; m.uBody.value = feed.body; m.uReverse.value = reverse; m.uEase.value = 1 - Math.exp(-seconds * 14);
    this.draw(this.measure, this.surface.write); this.surface.swap();

    // In Reverse the rings have to stay with the people in front of the wall, so the camera hardly moves.
    const reach = Math.sqrt(p.turn) * (reverse ? .15 : 1), yaw = Math.sin(this.orbit) * .26 * reach, pitch = (.09 + .06 * Math.sin(this.orbit * .73 + 1)) * reach, back = 1.9 + Math.sin(this.orbit * .57) * .1 * reach;
    this.eye.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(back).add(this.pivot);
    this.eye.lookAt(this.pivot); this.eye.updateMatrixWorld();

    const count = Math.round(MOST * (.12 + .88 * p.points));
    this.readInks(p.palette);
    // The room rests in the palette's darkest colour, people in the one furthest from it.
    const inks = this.inks.value, dark = (c: THREE.Vector3) => c.x * .21 + c.y * .72 + c.z * .07;
    const cool = inks.reduce((a, b) => dark(b) < dark(a) ? b : a);
    u.uCool.value = cool; u.uWarm.value = inks.reduce((a, b) => b.distanceTo(cool) > a.distanceTo(cool) ? b : a);
    u.uSurface.value = this.surface.read.texture; u.uBody.value = feed.body; u.uPixel.value = this.height / 1080; u.uSize.value = p.size;
    u.uPhase.value = this.phase; u.uCount.value = Math.round(p.sweeps); u.uWay.value = this.way; u.uWidth.value = .014 + .07 * p.width * p.width; u.uTrail.value = .015 + .4 * p.trail * p.trail;
    u.uRoom.value = p.room; u.uScatter.value = p.scatter * (1 + 1.5 * this.bass); u.uReverse.value = reverse; u.uTime.value = time;
    (u.uTilt.value as THREE.Vector2).set(.36 * Math.cos(this.lean), .24 * Math.sin(this.lean));
    this.geometry.setDrawRange(0, count);
    this.empty(this.scene);
    this.passes.renderer.setRenderTarget(this.scene); this.passes.renderer.render(this.cloud, this.eye);
    this.finish(p.glow, .35);
  }

  clear(): void { this.empty(this.surface.read, this.surface.write); this.beats.forEach(b => { b.y = 0; }); }
}
