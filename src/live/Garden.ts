/**
 * Garden: people grow flowers. They open wherever somebody is, creep outwards while they stay, and fly off as petals
 * when they move, after teamLab's "Flowers and People". One small texture holds how far each of about five thousand
 * flowers has grown; the petals in the air need no state of their own, only when they left and how fast.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const GRID = [96, 54] as const, COUNT = GRID[0] * GRID[1], LOOSE = 3;

const siteGLSL = /* glsl */`
const vec2 GRID = vec2(${GRID[0]}., ${GRID[1]}.), WIDE = vec2(9. / 16., 1.);
${hashGLSL}
/** Where a flower stands: its square of the grid, well off the middle. */
vec2 site(vec2 cell) { return (cell + .5 + (hash2(cell + 5.) - .5) * 1.1) / GRID; }`;

/** r: how far open, 0..1. g: seconds since its petals flew. ba: how fast they left, picture heights a second. */
const growFragment = /* glsl */`
${siteGLSL}
uniform sampler2D uState, uBody, uFlow, uStill;
uniform float uStep, uSeed, uGrowth, uSpread, uScatter, uLinger, uMeadow, uReverse, uTime;
void main() {
  vec2 cell = floor(vUv * GRID), at = site(cell); vec4 s = texture2D(uState, vUv), body = texture2D(uBody, clamp(at, 0., 1.));
  float own = hash(cell + 21.);
  vec2 near = clamp(at - body.gb * max(body.r + .015, 0.) * WIDE, 0., 1.), flow = texture2D(uFlow, near).rg;
  float speed = length(flow), still = min(texture2D(uStill, near).g, 30.);
  // On somebody at once; then further and further out for as long as they stay.
  float reach = .006 + uReverse * .05 + uSpread * .42 * (1. - exp(-still / 4.)) * (.45 + .55 * own);
  float want = body.a * step(body.r, reach);
  // With or without anyone, a few grow from the floor up.
  float wave = .5 + .5 * sin(at.x * 7. + uTime * .13 + 2. * sin(at.y * 5. - uTime * .09));
  want = max(want, step(own, uMeadow * (.95 * exp(-at.y * (3. + 5. * wave)) + .05 * wave)) * .85);
  float rate = (.6 + .8 * own) / mix(3., .3, uGrowth);
  s.r += clamp(want - s.r, -uStep / uLinger, uStep * rate);
  s.g = min(s.g + uStep, 60.);
  float go = uScatter * 4.5 * smoothstep(.0025, .014, speed) * smoothstep(.07, .0, body.r) * body.a;
  if (s.r > .3 && s.g > .5 && hash(cell + uSeed * 911.) < go * uStep) {
    vec2 r = hash2(cell + uSeed * 77.) - .5;
    s = vec4(.12, 0., flow * 30. / WIDE * (.5 + .7 * own) + r * .25 + body.gb * .08);
  }
  gl_FragColor = s;
}`;

const flowerVertex = /* glsl */`
precision highp float;
attribute vec3 ref;
uniform sampler2D uState, uCamera, uBody; uniform float uSize, uLeaves, uWind, uTime, uMix, uReverse, uFlying, uPixel;
varying vec2 vP; varying vec3 vColour, vHeart; varying float vOpen, vLeaf, vOwn, vAlpha, vSoft;
${siteGLSL}
${inkGLSL}
void main() {
  vec4 s = texture2D(uState, (ref.xy + .5) / GRID); vec2 at = site(ref.xy);
  float own = hash(ref.xy + 21.), other = hash(ref.xy + 47. + ref.z * 13.), leaf = step(ref.z, uLeaves * .5) * (1. - uFlying);
  gl_Position = vec4(2., 2., 0., 1.); vP = position.xy; vOwn = other; vLeaf = leaf; vAlpha = 1.; vOpen = s.r; vSoft = 1.;
  // Colour comes in drifts, as planted, not flower by flower.
  float drift = .5 + .25 * sin(at.x * 5.3 + 1.7 * sin(at.y * 4.1 + 1.)) + .25 * sin(at.y * 6.1 - at.x * 2.7 + 2.);
  float hue = drift * .7 + (other - .5) * .9 * uMix;
  vec4 body = texture2D(uBody, clamp(at, 0., 1.)); float on = (1. - uFlying) * (1. - uReverse) * body.a * smoothstep(.018, -.008, body.r);
  // Whoever is there wears the next colour along, so they stand out from what grew around them.
  hue += .3 * on;
  vColour = ink(hue); vHeart = ink(hue + .4);
  float turn = other * 6.2831853, size = mix(.014, .062, uSize) * (.65 + .7 * own * own + .25 * other); vec2 shape = vec2(1.);
  if (uFlying > .5) {
    // One petal, tumbling: thrown, held back by the air, then falling slowly on the wind.
    float k = ref.z, age = s.g * (.75 + .5 * other), life = 1.5 + 2.2 * other * other;
    if (age > life) return;
    vec2 fling = s.ba * (.55 + .9 * hash(ref.xy + k * 31.)) + (hash2(ref.xy + k * 91.) - .5) * .34;
    at += (fling * (1. - exp(-age * 1.9)) / 1.9 + vec2(.05 * uWind * age + .035 * sin(age * 2.7 + turn), -.045 * age * age * (.35 + .4 * other))) * WIDE;
    turn += age * (other - .5) * 7.; shape = vec2(.5 * mix(.25, 1., abs(cos(age * (2.5 + 3. * other) + turn))), .78); size *= .8;
    vColour *= .75; vAlpha = smoothstep(0., .08, age) * (1. - smoothstep(.65, 1., age / life)); vOpen = 1.;
  } else {
    if (s.r < .02) return;
    float o = s.r; o = 1. - pow(1. - o, 2.5) * cos(o * 5.5); size *= max(o, 0.) * mix(1., 1.35, leaf);
    turn += .16 * uWind * sin(uTime * 1.1 + at.x * 9. + at.y * 5. + own * 2.);
    at += vec2(sin(uTime * .9 + at.x * 7. + at.y * 3.), .4 * cos(uTime * .7 + at.x * 5.)) * .006 * uWind * WIDE;
    // The camera's own light keeps the folds of whoever is underneath.
    float lum = dot(texture2D(uCamera, clamp(at, 0., 1.)).rgb, vec3(.3, .6, .1)), by = body.a * exp(-max(body.r, 0.) * 7.);
    vColour *= mix(.26 + .4 * by, .6 + 1.1 * smoothstep(.02, .8, lum), on); vHeart *= mix(.4, 1., on);
  }
  vSoft = 1.5 / max(size * 1080. * uPixel, 1.);
  vec2 q = position.xy * shape * size; float c = cos(turn), n = sin(turn);
  gl_Position = vec4((at + mat2(c, n, -n, c) * q * WIDE) * 2. - 1., 0., 1.);
}`;
const flowerFragment = /* glsl */`
precision highp float; varying vec2 vP; varying vec3 vColour, vHeart; varying float vOpen, vLeaf, vOwn, vAlpha, vSoft;
uniform float uKind, uFlying;
/** The petal's edge at k: 0 along its middle, 1 where it meets the next. */
float edge(float k) {
  if (uKind < .5) return 1. - .42 * pow(k, 3.);
  if (uKind < 1.5) return 1. - .62 * pow(k, 1.15);
  if (uKind < 2.5) return 1. - .5 * pow(k, 3.5) - .2 * exp(-k * k * 60.);
  return 1. - .5 * pow(k, 5.);
}
void main() {
  float r = length(vP); if (r > 1.) discard;
  vec3 c; float a;
  if (uFlying > .5) {
    float w = 1. - pow(abs(vP.y + .1), 2.4); a = smoothstep(0., vSoft * 2., w * .85 - abs(vP.x));
    c = vColour * (.55 + .5 * smoothstep(-1., .8, vP.y)) * (.85 + .15 * cos(vP.x * 9.));
  } else if (vLeaf > .5) {
    float w = .42 * (1. - vP.y * vP.y) * (1. - .25 * vP.y); a = smoothstep(0., vSoft * 1.5, w - abs(vP.x));
    float rib = exp(-abs(vP.x) * 34.) + .35 * smoothstep(.75, 1., sin((vP.y + abs(vP.x) * 1.1) * 26.));
    c = mix(vec3(.004, .04, .022), vec3(.03, .17, .07), .5 + .5 * vP.x / max(w, .01)) * (.8 + .5 * vOwn) + vec3(.03, .09, .04) * rib;
  } else {
    float n = uKind < .5 ? 5. : uKind < 1.5 ? 6. : uKind < 2.5 ? 5. : 13., angle = atan(vP.y, vP.x);
    c = vec3(0.); a = 0.;
    for (int layer = 0; layer < 2; layer++) {
      float l = float(layer), big = mix(1., .66, l), k = abs(fract((angle / 6.2831853 + l * .5 / n) * n) - .5) * 2.; k = 1. - k;
      float to = edge(k) * big * mix(.45, 1., vOpen), in_ = smoothstep(0., vSoft * 1.6, to - r), along = r / max(to, .01);
      // Deep at the throat, light at the rim, a fold down the middle and shade where the next petal lies over.
      vec3 petal = mix(vHeart * .35 + vColour * .25, vColour, smoothstep(.1, .75, along)) * (.62 + .5 * along) * (1. - .55 * pow(k, 3.)) * (.9 + .1 * cos(k * 22.)) + vColour * .22 * exp(-k * 14.) * along + vec3(.05) * smoothstep(.75, 1., along);
      // The top ring casts a soft shade on the one below.
      if (layer == 1) c *= 1. - .45 * smoothstep(.2, 0., r - to) * (1. - in_);
      c = mix(c, petal * mix(.8, 1.08, l), in_); a = max(a, in_);
    }
    float heart = uKind > 2.5 ? .3 : .17, dots = .6 + .4 * sin(angle * 11. + r * 60.) * sin(r * 70.);
    c = mix(c, mix(vec3(1., .62, .08), vHeart, .25) * dots * (1.15 - r / heart * .5), smoothstep(0., vSoft * 2., heart * vOpen - r));
  }
  a *= vAlpha;
  gl_FragColor = vec4(c * a, a);
}`;
/** What lies behind: the palette's ground, a little lighter around people. */
const groundFragment = /* glsl */`
uniform sampler2D uBody; uniform vec3 uGround;
void main() { vec4 b = texture2D(uBody, vUv); gl_FragColor = vec4(uGround * (.35 + .5 * (1. - vUv.y) + 1.6 * b.a * exp(-max(b.r, 0.) * 5.)), 1.); }`;

export class Garden extends Lit {
  private readonly state: Pair;
  private readonly grow: THREE.ShaderMaterial;
  private readonly ground: THREE.ShaderMaterial;
  private readonly bare: THREE.ShaderMaterial;
  private readonly flowers = new THREE.Scene();
  private readonly shared: Record<string, THREE.IUniform>;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private count = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    const none = () => ({ value: null }), n = (value = 0) => ({ value });
    this.state = this.own(passes.pair(...GRID, { float: true, nearest: true }));
    this.grow = this.own(passes.material(growFragment, { uState: none(), uBody: none(), uFlow: none(), uStill: none(),
      ...Object.fromEntries(['uStep', 'uSeed', 'uGrowth', 'uSpread', 'uScatter', 'uLinger', 'uMeadow', 'uReverse', 'uTime'].map(k => [k, n()])) }));
    this.ground = this.own(passes.material(groundFragment, { uBody: none(), uGround: { value: new THREE.Vector3() } }));
    this.bare = this.own(passes.material('void main() { gl_FragColor = vec4(0., 60., 0., 0.); }', {}));
    this.shared = { uState: none(), uCamera: none(), uBody: none(), uInk: this.inks, ...Object.fromEntries(['uSize', 'uLeaves', 'uWind', 'uTime', 'uMix', 'uReverse', 'uPixel', 'uKind'].map(k => [k, n()])) };
    // Drawn in a shuffled order, so no flower's neighbours always lie on the same side of it. The first of them can be leaves.
    const order = Array.from({ length: COUNT }, (_, i) => i);
    for (let i = COUNT - 1, seed = 7; i > 0; i--) { seed = seed * 48271 % 2147483647; const j = seed % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    for (const flying of [0, 1]) {
      const refs = new Float32Array(COUNT * (flying ? LOOSE : 1) * 3);
      for (let i = 0; i < refs.length / 3; i++) { const cell = order[i % COUNT]; refs.set([cell % GRID[0], Math.floor(cell / GRID[0]), flying ? Math.floor(i / COUNT) + 1 : i / COUNT], i * 3); }
      const geometry = this.own(new THREE.InstancedBufferGeometry()), plane = new THREE.PlaneGeometry(2, 2);
      geometry.index = plane.index; geometry.setAttribute('position', plane.getAttribute('position'));
      geometry.setAttribute('ref', new THREE.InstancedBufferAttribute(refs, 3)); geometry.instanceCount = refs.length / 3;
      const material = this.own(new THREE.ShaderMaterial({ vertexShader: flowerVertex, fragmentShader: flowerFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...this.shared, uFlying: n(flying) } }));
      const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = -flying; this.flowers.add(mesh);
    }
    this.clear();
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.garden, reverse = feed.reverse ? 1 : 0, { renderer } = this.passes;
    if (seconds > 0) {
      const g = this.grow.uniforms;
      g.uState.value = this.state.read.texture; g.uBody.value = feed.body; g.uFlow.value = feed.flow; g.uStill.value = feed.still;
      g.uStep.value = seconds; g.uSeed.value = (this.count++ * .61803398875) % 1; g.uGrowth.value = p.growth; g.uSpread.value = p.spread; g.uScatter.value = p.scatter; g.uLinger.value = p.linger; g.uMeadow.value = p.meadow; g.uReverse.value = reverse; g.uTime.value = time;
      this.draw(this.grow, this.state.write); this.state.swap();
    }
    this.readInks(p.palette);
    const ground = new THREE.Color(p.palette[5]), u = this.ground.uniforms, s = this.shared;
    u.uBody.value = feed.body; u.uGround.value.set(ground.r, ground.g, ground.b); this.draw(this.ground, this.scene);
    s.uState.value = this.state.read.texture; s.uCamera.value = feed.camera; s.uBody.value = feed.body; s.uSize.value = p.size; s.uLeaves.value = p.leaves; s.uWind.value = p.wind; s.uTime.value = time;
    s.uMix.value = p.mix; s.uReverse.value = reverse; s.uPixel.value = this.height / 1080; s.uKind.value = p.petal;
    renderer.setRenderTarget(this.scene); renderer.render(this.flowers, this.camera);
    this.finish(p.glow, .4);
  }

  clear(): void {
    // Nothing open, and no petals in the air: they left long ago.
    this.draw(this.bare, this.state.read);
  }
}
