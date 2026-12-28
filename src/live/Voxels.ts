/**
 * Voxels: the room and the people built from square tiles, each at its real distance. Near ones are big, outlined and
 * packed like a wall; far ones shrink to sparks that run towards the vanishing point. Moving knocks tiles loose, and they
 * find their way back. A venue is usually too dark for a camera to see its walls, so a room of tiles can be built instead.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';
import type { Signals } from '../react/signals';

const FIELD = [320, 180] as const, MOST = [240, 135] as const;
/** The built room: tiles round its four walls, and rows of them into the distance. */
const AROUND = 132, DEEP = 60;

/** r: how loose the tiles are here, gb: which way they were knocked. */
const looseFragment = /* glsl */`
uniform sampler2D uBefore, uFlow; uniform float uStep, uBack, uResponse;
void main() {
  vec4 s = texture2D(uBefore, vUv), f = texture2D(uFlow, vUv); float knock = clamp(f.b * uResponse * 1.4, 0., 1.);
  s *= exp(-uStep / uBack);
  vec2 way = f.rg / max(length(f.rg), 1e-4);
  if (knock > s.r) s = vec4(knock, mix(s.gb, way * knock, .7), 1.);
  gl_FragColor = s;
}`;

const vertex = /* glsl */`
precision highp float;
uniform sampler2D uLoose, uBody; uniform mat4 uView; uniform vec2 uGrid; uniform float uBuilt, uReal, uPixel, uSize, uTime, uTravel, uScatter, uRelief, uSpread, uSpark, uReverse, uHit, uBass, uBright, uTall;
flat varying vec3 vRim, vFill; flat varying float vPoint, vLine, vRound; uniform float uShape;
${depthGLSL}
${hashGLSL}
${inkGLSL}
const float LENS = .42; const vec2 ROOM = vec2(1.02, .60);
void hide() { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; }
void main() {
  float i = float(gl_VertexID); vec3 place, n = vec3(0., 0., 1.); float cell = 2. * 16. / 9. * LENS / uGrid.x, near, person = 0., show = 1., edge = 0., loose = 0.; vec2 chance;
  if (uBuilt > .5) {
    float row = floor(i / ${AROUND}.), k = i - row * ${AROUND}., gap = (ROOM.x + ROOM.y) * 4. / ${AROUND}., run = uTravel / (gap * 2.6), far = row + fract(run); chance = hash2(vec2(k, row - floor(run)) + 40.);
    float s = (k + .5) * gap, w = ROOM.x * 2., h = ROOM.y * 2.; vec2 wall, in_;
    if (s < w) { wall = vec2(s - ROOM.x, -ROOM.y); in_ = vec2(0., 1.); } else if (s < w + h) { wall = vec2(ROOM.x, s - w - ROOM.y); in_ = vec2(-1., 0.); }
    else if (s < 2. * w + h) { wall = vec2(ROOM.x - (s - w - h), ROOM.y); in_ = vec2(0., -1.); } else { wall = vec2(-ROOM.x, ROOM.y - (s - 2. * w - h)); in_ = vec2(1., 0.); }
    // Some tiles have come away from the wall and hang in the room. The bass shakes more of them off.
    float off = smoothstep(.93 - .28 * uScatter, 1., chance.x); off *= off * (.35 + .65 * uScatter) * (1. + 1.4 * uBass);
    float swell = .05 * sin(s * 5. + uTime * .7) * sin(far * .21 - uTime * .5);
    place = vec3(wall + in_ * (off * .55 + max(swell, 0.) * (.5 + 2. * uBass)), -.78 - far * gap * 2.6 - off * chance.y * .6); near = clamp(1.16 - (-place.z) / 6.4, 0., 1.);
    float hold = hash(vec2(k * 3.1, row - floor(run)) + 7.); show = (1. - uReal) * smoothstep(0., .12, near) * step(hold, .72 + .28 * near); cell = gap * .60;
    edge = step(.05, off) * step(.4, chance.y);
  } else {
    vec2 c = vec2(mod(i, uGrid.x), floor(i / uGrid.x)), at = (c + .5) / uGrid; chance = hash2(c + 3.);
    vec4 d = depthAt(at), l = texture2D(uLoose, at), body = texture2D(uBody, at); person = smoothstep(.35, .6, d.a); loose = l.r;
    float r = clamp(d.r + d.b * 1.6 * uRelief, 0., 1.1);
    if (uReverse > .5) { float rings = max(body.r, 0.); person = 1.; r = .25 + .6 * exp(-rings * 5.) * (.7 + .3 * sin(rings * 40. - uTime * 3.)); show = body.a * step(.004, body.r) * smoothstep(.05, .3, r - .25); }
    else show = max(person, uReal * step(.03, r));
    vec2 e = 1. / uGrid; float beside = min(min(depthAt(at + vec2(e.x, 0.)).a, depthAt(at - vec2(e.x, 0.)).a), depthAt(at + vec2(0., e.y)).a);
    
    n = depthNormal(at, 3.);
    place = vec3((at * 2. - 1.) * vec2(16. / 9., 1.) * LENS, -1.) / (.3 + .7 * r); near = r; cell *= mix(1., 1. / (.3 + .7 * r) * .92, person);
    // Knocked loose: each tile leaves its place its own way, mostly where the movement went and towards you, and comes back.
    // The harder the knock, the more of them let go; the others hold the shape.
    float go = person * smoothstep(.12, .9, loose) * smoothstep(1. - .75 * loose * uScatter, 1.15 - .5 * loose * uScatter, chance.x) * 2.4 * uScatter; place += vec3((l.gb * (.25 + chance.y) + (chance.yx - .5) * .7) * .42, .45 * chance.y * chance.y) * go; loose = go;
    place.z += (person > .5 ? .05 : .0) * uHit * chance.y; edge = max(person * step(beside, .4) * step(.35, chance.x), step(.35, go) * step(.4, chance.y));
  }
  if (show < .02 || hash(chance * 91.7) > show) { hide(); return; }
  vec4 seen = uView * vec4(place, 1.); float away = -seen.z; if (away < .16) { hide(); return; }
  gl_Position = vec4(seen.xy / (vec2(16. / 9., 1.) * LENS * .95) / away, clamp(away / 12., 0., 1.) * 2. - 1., 1.);
  // Tiles have gaps, so what stands behind a person is left out instead of showing through.
  vec2 on = gl_Position.xy * .5 + .5; if (uBuilt > .5 && uReverse < .5 && place.z < -.95 && depthAt(on).a * step(abs(gl_Position.x), 1.) > .35) { hide(); return; }
  float px = cell * uSize * uTall / (2. * LENS * .95) / away * (1. - .5 * min(loose, 1.));
  // Finer than the screen can show is drawn as fine as it goes, and dimmer.
  float want = max(px, 1.4 * uPixel); vPoint = min(want, 90. * uPixel); gl_PointSize = vPoint;
  float deep = clamp(1. - near, 0., 1.) * mix(1., .22, person * step(uReal, .5)), light = uBuilt > .5 ? .75 : .30 + mix(.75, 1.25, person) * pow(max(dot(n, normalize(vec3(-.5, .55, .75))), 0.), 1.5);
  vec3 tone = ink((deep * .8 + uBuilt * .07) * uSpread); float spark = step(1. - uSpark * .22, fract(chance.x * 7.31 + chance.y * 3.7));
  float twinkle = .8 + .2 * sin(uTime * (1. + 3. * chance.x) + chance.y * 6.28);
  float bright = uBright * light * twinkle * min(1., px * px / (want * want)) * mix(.38, 1.25, max(person * .9, smoothstep(.0, .75, near))) * (1. + .6 * uHit * chance.x) * mix(1., 1.9, step(1.5, uShape));
  float solid = max(edge, max(smoothstep(6., 3., vPoint / uPixel), step(.5, uShape)));
  vec3 pale = mix(tone, vec3(1.), .72);
  vRim = mix(tone, pale, .18 + .82 * max(edge, spark)) * bright * 1.6; vFill = mix(tone * .30, mix(tone, pale, max(edge * .9, spark * .7)) * 1.2, solid) * bright;
  vLine = clamp(1.6 * uPixel / vPoint + .055, .0, .5); vRound = uShape;
}`;
const fragment = /* glsl */`
precision highp float; flat varying vec3 vRim, vFill; flat varying float vPoint, vLine, vRound;
void main() {
  vec2 p = abs(gl_PointCoord - .5) * 2.; float gap = min(.12, 1. / vPoint), a = max(p.x, p.y);
  if (vRound > 1.5) a = max(p.x, p.y * 2.6); else if (vRound > .5 && vRound < 1.5) a = length(p);
  if (a > 1. - gap) discard;
  gl_FragColor = vec4(mix(vFill, vRim, smoothstep(1. - gap - vLine * 2. - .02, 1. - gap - vLine * 2. + .02, a) * step(vRound, .5)), 1.);
}`;

export class Voxels extends Lit {
  private readonly loose: Pair;
  private readonly knock: THREE.ShaderMaterial;
  private readonly tiles: THREE.ShaderMaterial[];
  private readonly shapes: THREE.BufferGeometry[];
  private readonly world = new THREE.Scene();
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly pivot = new THREE.Vector3(0, 0, -1.9);
  private travel = 0;
  private bass = 0;
  private hit = 0;
  private beat = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.scene.samples = 4; this.scene.depthBuffer = true;
    const n = (...keys: string[]) => Object.fromEntries(keys.map(k => [k, { value: 0 as unknown }]));
    this.loose = this.own(passes.pair(...FIELD));
    this.knock = this.own(passes.material(looseFragment, n('uBefore', 'uFlow', 'uStep', 'uBack', 'uResponse')));
    const shared = { ...n('uDepth', 'uLoose', 'uBody', 'uReal', 'uPixel', 'uSize', 'uTime', 'uTravel', 'uScatter', 'uRelief', 'uSpread', 'uSpark', 'uReverse', 'uHit', 'uBass', 'uBright', 'uTall', 'uShape'), uInk: this.inks, uView: { value: this.eye.matrixWorldInverse }, uGrid: { value: new THREE.Vector2() } };
    this.tiles = [0, 1].map(built => this.own(new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, blending: THREE.NoBlending, toneMapped: false, uniforms: { ...shared, uBuilt: { value: built } } })));
    this.shapes = this.tiles.map((material, built) => {
      const g = this.own(new THREE.BufferGeometry()), count = built ? AROUND * DEEP : MOST[0] * MOST[1];
      // The tiles place themselves by number; three.js wants something to count.
      g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(count * 4), 4)); 
      const points = new THREE.Points(g, material); points.frustumCulled = false; this.world.add(points); return g;
    });
    this.clear();
  }

  setSignals(signals: Signals): void { this.bass = signals['audio.bass'] ?? 0; this.beat = signals['beat.pulse'] ?? 0; }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.voxels, k = this.knock.uniforms, u = this.tiles[0].uniforms, across = Math.round(p.count), up = Math.round(across * 9 / 16);
    k.uBefore.value = this.loose.read.texture; k.uFlow.value = feed.flow; k.uStep.value = seconds; k.uBack.value = .12 + p.back * p.back * 3; k.uResponse.value = p.response;
    this.draw(this.knock, this.loose.write); this.loose.swap();
    // Wrapped where the pattern of tiles repeats is not possible, so it only has to stay small enough for a float.
    this.travel = (this.travel + seconds * p.flow * .9) % 4000;
    this.hit = Math.max(this.beat * p.beat, this.hit * Math.exp(-seconds / .18));
    const reach = feed.reverse ? .15 : 1, yaw = (p.turn * .42 + Math.sin(time * .17) * .1 * p.sway) * reach, pitch = (.03 + Math.sin(time * .13 + 1) * .05 * p.sway) * reach;
    this.eye.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(1.9).add(this.pivot);
    this.eye.lookAt(this.pivot); this.eye.updateMatrixWorld();
    this.readInks(p.palette);
    u.uDepth.value = feed.depth; u.uLoose.value = this.loose.read.texture; u.uBody.value = feed.body; (u.uGrid.value as THREE.Vector2).set(across, up);
    u.uReal.value = feed.reverse ? 0 : p.real * feed.depthPresence; u.uPixel.value = this.height / 1080; u.uTall.value = this.height; u.uSize.value = .45 + p.size * 1.1; u.uTime.value = time; u.uTravel.value = this.travel;
    u.uScatter.value = p.scatter; u.uRelief.value = 1; u.uSpread.value = p.spread; u.uSpark.value = p.spark; u.uReverse.value = feed.reverse ? 1 : 0; u.uHit.value = this.hit; u.uBass.value = this.bass * p.beat; u.uShape.value = Math.round(p.shape);
    this.shapes[0].setDrawRange(0, across * up);
    this.tiles.forEach((t, built) => { t.uniforms.uBright.value = built ? p.room * 1.4 : 1; });
    this.empty(this.scene); this.passes.renderer.render(this.world, this.eye);
    this.finish(p.glow, .12);
  }

  clear(): void { this.empty(this.loose.read); }
}
