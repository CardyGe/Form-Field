/**
 * Dust: people are made of specks (docs/live-dust-design-2026-11-16.md). A quarter of a million of them live on the
 * graphics card as two textures of numbers. A speck waits until it finds somebody to be part of, rides their movement,
 * and is blasted off by a fast one; then the air carries it (the fluid Smoke uses), and Return is the share that fly back.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL, personGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';
import { Fluid } from './fluid';

/** 512 × 512 specks. */
const SIDE = 512, GRID: [number, number] = [192, 108];

const airFragment = /* glsl */`
uniform sampler2D uCurrent, uFlow, uBody; uniform vec2 uGrid; uniform float uStep, uResponse, uSwirl, uTime;
void main() {
  vec2 v = texture2D(uCurrent, vUv).xy; vec4 body = texture2D(uBody, vUv);
  // A limb drives the air it moves through, and some of the air ahead of it.
  vec2 limb = texture2D(uFlow, vUv - body.gb * max(body.r + .02, 0.) * vec2(9. / 16., 1.)).rg;
  float speed = length(limb), near = body.a * smoothstep(.14, 0., body.r) * smoothstep(.0015, .008, speed);
  v = mix(v, limb * uGrid * 34. * uResponse, clamp(near * uStep * 16., 0., 1.));
  vec2 p = vUv * vec2(16. / 9., 1.) * 5.;
  v += vec2(sin(p.y * 1.7 + uTime * .4) + sin(p.y * 3.1 - uTime * .7 + p.x), cos(p.x * 1.5 - uTime * .5) + cos(p.x * 2.9 + uTime * .6 + p.y)) * uGrid.y * .05 * uSwirl * uStep;
  gl_FragColor = vec4(v, 0., 1.);
}`;

/** A: place (uv) and speed (picture heights a second). B: what it is doing (0 waiting, 1 part of somebody, 2 in the air), its age in that, how long it has, how hot it is. */
const moveFragment = /* glsl */`
precision highp float; varying vec2 vUv;
layout(location = 1) out highp vec4 outB;
uniform sampler2D uA, uB, uFlow, uBody, uAir, uCamera; uniform vec2 uGrid;
uniform float uStep, uSeed, uReturn, uResponse, uEmit, uRise, uSwirl, uLife, uReverse, uTime, uDetail;
${personGLSL}
${hashGLSL}
const vec2 WIDE = vec2(9. / 16., 1.);
float member(vec2 p) {
  if (uReverse > .5) { vec4 b = texture2D(uBody, p); return b.a * smoothstep(.13, .02, b.r) * step(0., b.r) * uReady; }
  return smoothstep(.45, .6, texture2D(uPeople, p).r) * uReady;
}
void main() {
  vec4 a = texture2D(uA, vUv), b = texture2D(uB, vUv);
  vec2 id = vUv * ${SIDE}.; float own = hash(id + 3.); vec2 r = hash2(id + uSeed * 917.), r2 = hash2(id * 1.7 + uSeed * 431. + 9.);
  float mode = b.x; b.y += uStep;
  if (mode < .5) {
    // Looking for somebody: a few places tried each frame.
    for (int i = 0; i < 3; i++) {
      vec2 p = hash2(id + float(i) * 37. + uSeed * 911.);
      float bright = dot(texture2D(uCamera, p).rgb, vec3(.3, .6, .1));
      if (member(p) * mix(1., .35 + .9 * bright, uDetail * (1. - uReverse)) > hash(p * 913. + uSeed)) { a = vec4(p, 0., 0.); b = vec4(1., 0., .5 + 2.2 * r2.x, 0.); break; }
    }
    // A few drift in the room whoever is there.
    if (b.x < .5 && own < .008 && r2.y < uStep * .8) { a = vec4(r, 0., 0.); b = vec4(2., 0., 4. + 6. * r2.x, 0.); }
  } else {
    vec4 body = texture2D(uBody, a.xy); vec2 flow = texture2D(uFlow, a.xy).rg; float speed = length(flow);
    if (mode < 1.5) {
      // Part of somebody: carried by how they move.
      a.zw = flow * 30. / WIDE; a.xy += flow * 30. * uStep * step(.0008, speed);
      a.xy += (hash2(id + uSeed * 77.) - .5) * .0012 * WIDE;
      float in_ = member(a.xy);
      // Only fast movement tears specks off; Emit lets them go from the edges whatever happens.
      float torn = smoothstep(.0035, .016, speed) * uResponse * 2.6 + uEmit * (.12 + 1.6 * smoothstep(-.02, .0, body.r));
      if (r.x < torn * uStep || (in_ < .1 && r.y < .35)) {
        b = vec4(2., 0., uLife * (.35 + 1.3 * r2.x), smoothstep(.002, .02, speed));
        a.zw = flow * 30. / WIDE * (.7 + .9 * r2.y) * uResponse + (r - .5) * .14 * (.4 + uSwirl) + body.gb * .05;
      } else if (b.y > b.z) b.x = 0.;
    } else {
      // In the air.
      vec2 air = texture2D(uAir, a.xy).xy / uGrid / WIDE;
      a.zw += (air - a.zw) * (1. - exp(-uStep * (1.2 + 3. * own)));
      a.w += uRise * .5 * uStep * (.5 + own);
      vec2 turn = vec2(sin(a.y * 23. + a.x * 9. + uTime * 1.1 + own * 6.), cos(a.x * 31. - a.y * 11. - uTime * .9 + own * 6.));
      a.zw += turn * uSwirl * .35 * uStep;
      bool back = fract(own * 57.31) < uReturn && body.a > .3 && body.r < 3.;
      if (back) {
        // Home is the nearest body, and the pull grows with time.
        float pull = smoothstep(.25, 2.2, b.y); vec2 home = -body.gb * (.25 + 1.1 * max(body.r, 0.));
        vec2 round = vec2(-home.y, home.x) * (own - .5) * 1.4;
        a.zw += ((home + round) - a.zw) * (1. - exp(-uStep * 7. * pull)) * pull;
        b.y = min(b.y, b.z * .75);
        if (member(a.xy) > .6 && b.z > 0. && r.y < pull * .5) b = vec4(1., 0., .8 + 2.2 * r2.x, b.w);
      }
      a.xy += a.zw * WIDE * uStep; b.w *= exp(-uStep * 1.1);
      if (b.y > b.z || a.x < -.03 || a.x > 1.03 || a.y < -.03 || a.y > 1.03) b.x = 0.;
    }
  }
  gl_FragColor = a; outB = b;
}`;

const speckVertex = /* glsl */`
precision highp float;
attribute vec2 ref;
uniform sampler2D uA, uB, uCamera, uBody; uniform float uPixel, uSize, uKind, uDetail, uReverse, uTime;
varying vec3 vColour; varying float vHard;
${inkGLSL}
${hashGLSL}
void main() {
  vec4 a = texture2D(uA, ref), b = texture2D(uB, ref);
  gl_Position = vec4(2.); gl_PointSize = 1.; vColour = vec3(0.); vHard = uKind;
  if (b.x < .5) return;
  float own = hash(ref * ${SIDE}. + 3.), other = hash(ref * ${SIDE}. + 11.), fly = step(1.5, b.x);
  vec2 at = a.xy; float size = mix(1.4, 4.6, uSize) * (.6 + .8 * other);
  float shown = smoothstep(0., .12, b.y) * (1. - smoothstep(.55, 1., b.y / max(b.z, .01)));
  float fast = length(a.zw);
  // Faces and folds: the camera's own light decides how bright each speck on a person is.
  float seen = dot(texture2D(uCamera, a.xy).rgb, vec3(.3, .6, .1));
  float face = mix(1., .12 + 1.9 * smoothstep(.04, .85, seen), uDetail * (1. - fly) * (1. - uReverse));
  // A cloud never hides who it came from.
  shown *= mix(1.5, .55, fly);
  float hue = a.y * .55 + own * .3 + uTime * .02 + b.w * .25 + fly * .12;
  vec3 c = ink(hue) * face;
  if (uKind > 1.5) { // Pixels: on a grid, and hard
    vec2 cell = vec2(9. / 16., 1.) * mix(4., 16., uSize) / 1080.; at = (floor(at / cell) + .5) * cell; size = mix(4., 16., uSize) * mix(1., .75, step(.7, other));
    c *= 1.15;
  } else if (uKind > .5) { size *= .85; c = mix(c, vec3(1., .9, .75), .35 * b.w) * mix(.5, 2.6, max(fly * smoothstep(.02, .5, fast), b.w)); }
  else c *= mix(.85, 1.25, fly * smoothstep(.0, .4, fast));
  vColour = c * shown;
  gl_Position = vec4(at * 2. - 1., 0., 1.);
  gl_PointSize = max(1., size * uPixel);
  // Smaller than a pixel is drawn as one, and dimmer.
  if (uKind < 1.5) vColour *= min(1., size * uPixel);
}`;
const speckFragment = /* glsl */`
precision highp float; varying vec3 vColour; varying float vHard; uniform float uBright;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float a = vHard > 1.5 ? 1. : max(0., 1. - dot(p, p));
  gl_FragColor = vec4(vColour * a * uBright, 1.);
}`;
const fadeFragment = /* glsl */`uniform sampler2D uImage; uniform float uKeep; void main() { gl_FragColor = vec4(max(texture2D(uImage, vUv).rgb * uKeep - .0006, 0.), 1.); }`;
/** Light over light is held back before it can turn a full room into a white sheet. */
const lightFragment = /* glsl */`uniform sampler2D uImage; void main() { vec3 c = texture2D(uImage, vUv).rgb; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * (1. - exp(-m * 1.35)) / max(m, 1e-4), 1.); }`;

export class Dust extends Lit {
  private readonly state: Pair;
  private readonly trail: Pair;
  private readonly air: Fluid;
  private readonly blow: THREE.ShaderMaterial;
  private readonly move: THREE.ShaderMaterial;
  private readonly fade: THREE.ShaderMaterial;
  private readonly light: THREE.ShaderMaterial;
  private readonly specks: THREE.ShaderMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly points = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private count = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.state = this.own(passes.pair(SIDE, SIDE, { float: true, nearest: true, count: 2 }));
    this.trail = this.own(passes.pair(width, height));
    this.air = this.own(new Fluid(passes, GRID, [16, 9], 14));
    const grid = { value: new THREE.Vector2(...GRID) }, none = () => ({ value: null }), n = (value = 0) => ({ value });
    this.blow = this.own(passes.material(airFragment, { uCurrent: none(), uFlow: none(), uBody: none(), uGrid: grid, uStep: n(), uResponse: n(), uSwirl: n(), uTime: n() }));
    this.move = this.own(passes.material(moveFragment, { uA: none(), uB: none(), uFlow: none(), uBody: none(), uAir: none(), uCamera: none(), uPeople: none(), uReady: n(), uGrid: grid,
      ...Object.fromEntries(['uStep', 'uSeed', 'uReturn', 'uResponse', 'uEmit', 'uRise', 'uSwirl', 'uLife', 'uReverse', 'uTime', 'uDetail'].map(k => [k, n()])) }));
    this.fade = this.own(passes.material(fadeFragment, { uImage: none(), uKeep: n() }));
    this.light = this.own(passes.material(lightFragment, { uImage: none() }));
    this.specks = this.own(new THREE.ShaderMaterial({
      vertexShader: speckVertex, fragmentShader: speckFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      uniforms: { uA: none(), uB: none(), uCamera: none(), uBody: none(), uInk: this.inks, ...Object.fromEntries(['uPixel', 'uSize', 'uKind', 'uDetail', 'uReverse', 'uTime', 'uBright'].map(k => [k, n()])) },
    }));
    const refs = new Float32Array(SIDE * SIDE * 2);
    for (let i = 0; i < SIDE * SIDE; i++) { refs[i * 2] = (i % SIDE + .5) / SIDE; refs[i * 2 + 1] = (Math.floor(i / SIDE) + .5) / SIDE; }
    this.geometry = this.own(new THREE.BufferGeometry());
    this.geometry.setAttribute('ref', new THREE.BufferAttribute(refs, 2));
    // three wants a position to count by; the shader reads its own.
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3));
    const mesh = new THREE.Points(this.geometry, this.specks);
    mesh.frustumCulled = false; this.points.add(mesh);
    this.clear();
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.dust, reverse = feed.reverse ? 1 : 0, { renderer } = this.passes;
    if (seconds > 0) {
      const b = this.blow.uniforms, m = this.move.uniforms;
      b.uFlow.value = feed.flow; b.uBody.value = feed.body; b.uStep.value = seconds; b.uResponse.value = p.response; b.uSwirl.value = p.swirl; b.uTime.value = time;
      this.air.inject('velocity', this.blow);
      this.air.step(seconds, 8 + 34 * p.swirl, 2.2, 1, 0);
      m.uA.value = this.state.read.textures[0]; m.uB.value = this.state.read.textures[1]; m.uFlow.value = feed.flow; m.uBody.value = feed.body; m.uAir.value = this.air.velocity; m.uCamera.value = feed.camera;
      m.uPeople.value = feed.people; m.uReady.value = feed.peopleReady ? 1 : 0; m.uStep.value = seconds; m.uSeed.value = (this.count++ * .61803398875) % 1; m.uTime.value = time;
      m.uReturn.value = p.return; m.uResponse.value = p.response; m.uEmit.value = p.emit; m.uRise.value = p.rise; m.uSwirl.value = p.swirl; m.uLife.value = p.life; m.uReverse.value = reverse; m.uDetail.value = p.detail;
      this.draw(this.move, this.state.write); this.state.swap();
    }
    this.readInks(p.palette);
    this.fade.uniforms.uImage.value = this.trail.read.texture;
    // Trails is how long a speck's light stays: 0 not at all, 1 about a second.
    this.fade.uniforms.uKeep.value = p.trails > 0 ? Math.exp(-Math.max(seconds, 1 / 240) / (.02 + .4 * p.trails * p.trails)) : 0;
    this.draw(this.fade, this.trail.write);
    const s = this.specks.uniforms;
    s.uA.value = this.state.read.textures[0]; s.uB.value = this.state.read.textures[1]; s.uCamera.value = feed.camera; s.uBody.value = feed.body;
    s.uPixel.value = this.height / 1080; s.uSize.value = p.size; s.uKind.value = p.speck; s.uDetail.value = p.detail; s.uReverse.value = reverse; s.uTime.value = time;
    // Light that stays adds up, so each frame gives less of it.
    s.uBright.value = p.speck > 1.5 ? .7 : .62 * (1 - .8 * p.trails);
    this.specks.blendEquation = p.speck > 1.5 ? THREE.MaxEquation : THREE.AddEquation;
    this.geometry.setDrawRange(0, Math.round(SIDE * SIDE * (.03 + .97 * p.amount * p.amount)));
    renderer.setRenderTarget(this.trail.write); renderer.render(this.points, this.camera);
    this.trail.swap();
    this.light.uniforms.uImage.value = this.trail.read.texture; this.draw(this.light, this.scene);
    this.finish(p.glow, .4);
  }

  protected resized(): void { this.trail.setSize(this.width, this.height); this.empty(this.trail.read, this.trail.write); }
  clear(): void { this.empty(this.state.read, this.state.write, this.trail.read, this.trail.write); this.air.clear(); }
}
