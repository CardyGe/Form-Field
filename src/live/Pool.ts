/**
 * Pool: shallow water over a dark floor. Moving pushes a wave ahead of you, and the light through the surface gathers
 * into bright moving lines on the floor. Those caustics are real: a sheet of light, one small square per ripple, is bent
 * by the slope of the water and drawn where it lands, and squares that crowd together are brighter (Evan Wallace, 2011).
 * Red, green and blue bend by different amounts, so the lines split into colours.
 */
import * as THREE from 'three';
import { Lit, hashGLSL, inkGLSL, personGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const WATER = [480, 270] as const, SHEET = [384, 216] as const;

const waterGLSL = /* glsl */`
uniform sampler2D uWater; uniform float uSwell, uTime;
/** The slope of the surface: the ripples people make, on a slow swell that is always there. */
vec2 slope(vec2 uv) {
  vec2 px = 1. / vec2(${WATER[0]}., ${WATER[1]}.), c = clamp(uv, px, 1. - px);
  vec2 s = vec2(texture2D(uWater, c + vec2(px.x, 0.)).r - texture2D(uWater, c - vec2(px.x, 0.)).r, texture2D(uWater, c + vec2(0., px.y)).r - texture2D(uWater, c - vec2(0., px.y)).r) * ${WATER[1] / 2}.;
  vec2 p = uv * vec2(16. / 9., 1.); p += .05 * vec2(sin(p.y * 5. + uTime * .31), cos(p.x * 4. - uTime * .27));
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 2.3999632 + .4, f = 11. + float(i) * 5.3; vec2 d = vec2(cos(a), sin(a));
    s += d * cos(dot(p, d) * f + uTime * (.6 + .22 * float(i)) + float(i) * 1.7) * uSwell * .2;
  }
  return s;
}`;

const rippleFragment = /* glsl */`
uniform sampler2D uState, uBody, uFlow; uniform float uStep, uSpeed, uCalm, uMove; uniform vec3 uDrop;
void main() {
  vec2 px = 1. / vec2(${WATER[0]}., ${WATER[1]}.); vec2 s = texture2D(uState, vUv).rg;
  float round = (texture2D(uState, vUv + vec2(px.x, 0.)).r + texture2D(uState, vUv - vec2(px.x, 0.)).r + texture2D(uState, vUv + vec2(0., px.y)).r + texture2D(uState, vUv - vec2(0., px.y)).r) * .25;
  float v = s.g + (round - s.r) * uSpeed;
  // Thin water: the finest wrinkles go first.
  float vr = (texture2D(uState, vUv + vec2(px.x, 0.)).g + texture2D(uState, vUv - vec2(px.x, 0.)).g + texture2D(uState, vUv + vec2(0., px.y)).g + texture2D(uState, vUv - vec2(0., px.y)).g) * .25;
  v = mix(v, vr, .04);
  vec4 body = texture2D(uBody, vUv); vec2 flow = texture2D(uFlow, vUv - body.gb * max(body.r + .012, 0.) * vec2(9. / 16., 1.)).rg; float fast = length(flow);
  // Water piles up in front of a moving body and dips behind it.
  v += uMove * body.a * dot(flow * smoothstep(.0008, .003, fast), body.gb) * exp(-abs(body.r) * 38.) * uStep * 2.2;
  vec2 d = (vUv - uDrop.xy) * vec2(16. / 9., 1.);
  float h = s.r + v - uDrop.z * exp(-dot(d, d) * 2600.);
  v *= exp(-uStep / uCalm);
  // Ripples leave at the edges instead of coming back.
  vec2 rim = smoothstep(vec2(0.), vec2(.03, .05), min(vUv, 1. - vUv)); float keep = mix(.93, 1., rim.x * rim.y);
  gl_FragColor = vec4(clamp(h, -.2, .2) * keep * exp(-uStep * .25), v * keep, 0., 1.);
}`;

const sheetVertex = /* glsl */`
precision highp float; ${waterGLSL}
uniform float uDepth; varying vec2 vFrom;
void main() {
  vec2 at = (uv - .5) * 1.12 + .5; vFrom = at * vec2(16. / 9., 1.);
  gl_Position = vec4((at - slope(at) * uDepth * vec2(9. / 16., 1.)) * 2. - 1., 0., 1.);
}`;
const sheetFragment = /* glsl */`
precision highp float; varying vec2 vFrom; uniform vec3 uTint; uniform float uRows;
void main() {
  vec2 a = dFdx(vFrom), b = dFdy(vFrom);
  // How much of the sheet of light landed on this pixel: 1 on flat water.
  gl_FragColor = vec4(uTint * min(abs(a.x * b.y - a.y * b.x) * uRows * uRows, 14.), 1.);
}`;

const poolFragment = /* glsl */`
${waterGLSL}
${inkGLSL}
${personGLSL}
${hashGLSL}
uniform sampler2D uLight, uCamera, uBody; uniform float uReflect, uGlint, uReverse; uniform vec3 uGround;
void main() {
  vec2 s = slope(vUv); vec4 body = texture2D(uBody, vUv);
  // The floor is seen through the same water, so it bends too.
  vec3 light = texture2D(uLight, clamp(vUv + s * .012 * vec2(9. / 16., 1.), 0., 1.)).rgb;
  float lum = dot(light, vec3(.3, .4, .3));
  vec2 p = vUv * vec2(16. / 9., 1.);
  float where = .5 + .3 * sin(p.x * 1.6 + uTime * .05 + sin(p.y * 2.1)) + .2 * sin(p.y * 2.7 - uTime * .07 + p.x);
  vec3 water = ink(where * .5 + .02), bright = ink(where * .5 + .28);
  vec3 lines = pow(max(light - .8, 0.), vec3(1.15));
  vec3 c = uGround * .5 + water * (.012 + .05 * min(lum, 2.) * lum) + mix(bright, vec3(1.), .12) * lines * .42;
  if (uReverse < .5) {
    // You, seen in the surface: clear while it is calm, in pieces when you stir it.
    vec2 q = clamp(vUv + s * .05 * vec2(9. / 16., 1.), 0., 1.); float me = person(q), seen = dot(texture2D(uCamera, q).rgb, vec3(.3, .6, .1));
    vec3 skin = mix(water, bright, smoothstep(.1, .9, seen)) * (.05 + 1.05 * smoothstep(.02, .95, seen)) + bright * lines * .4;
    c = mix(c, skin, me * uReflect);
  }
  // Around people the water carries their light.
  c += bright * body.a * exp(-max(body.r, 0.) * 9.) * .05 * (.5 + min(lum, 3.));
  vec3 n = normalize(vec3(-s * 1.6, 1.)); float shine = pow(max(dot(n, normalize(vec3(-.35, .55, 1.15))), 0.), 260.);
  c += vec3(1., .97, .92) * shine * uGlint * 1.6;
  gl_FragColor = vec4(c, 1.);
}`;

export class Pool extends Lit {
  private readonly water: Pair;
  private readonly light: THREE.WebGLRenderTarget;
  private readonly ripple: THREE.ShaderMaterial;
  private readonly sheet: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly sheets = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pulse = 0;
  private before = 0;
  private wait = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    const none = () => ({ value: null }), n = (value = 0) => ({ value }), surface = { uWater: none(), uSwell: n(), uTime: n() };
    this.water = this.own(passes.pair(...WATER));
    this.light = this.own(passes.target(Math.ceil(width / 2), Math.ceil(height / 2)));
    this.ripple = this.own(passes.material(rippleFragment, { uState: none(), uBody: none(), uFlow: none(), uStep: n(), uSpeed: n(), uCalm: n(), uMove: n(), uDrop: { value: new THREE.Vector3() } }));
    this.sheet = this.own(new THREE.ShaderMaterial({ vertexShader: sheetVertex, fragmentShader: sheetFragment, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...surface, uDepth: n(), uRows: n(), uTint: { value: new THREE.Vector3() } } }));
    this.show = this.own(passes.material(poolFragment, { ...surface, uInk: this.inks, uPeople: none(), uReady: n(), uLight: { value: this.light.texture }, uCamera: none(), uBody: none(), uReflect: n(), uGlint: n(), uReverse: n(), uGround: { value: new THREE.Vector3() } }));
    const mesh = new THREE.Mesh(this.own(new THREE.PlaneGeometry(2, 2, ...SHEET)), this.sheet); mesh.frustumCulled = false; this.sheets.add(mesh);
    this.clear();
  }

  setSignals(signals: Record<string, number>): void { this.pulse = signals['beat.pulse'] ?? 0; }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.pool, r = this.ripple.uniforms, s = this.sheet.uniforms, u = this.show.uniforms, { renderer } = this.passes;
    if (seconds > 0) {
      // Below about 30 frames a second the waves slow down instead: past .75 of a point a step the water would blow up.
      const c = .12 + .5 * p.speed, steps = Math.min(6, Math.max(1, Math.ceil(seconds * c * WATER[1] / .62))), each = seconds / steps, across = Math.min(.75, c * each * WATER[1]);
      r.uBody.value = feed.body; r.uFlow.value = feed.flow; r.uStep.value = each; r.uSpeed.value = 2 * across * across; r.uCalm.value = .4 + 5 * p.calm * p.calm; r.uMove.value = p.response;
      // A drop now and then, and one on every beat.
      this.wait -= seconds;
      const beat = this.pulse > this.before + .3; this.before = this.pulse;
      const falls = p.rain > 0 && (beat || this.wait <= 0);
      if (falls && !beat) this.wait = (.12 + 2.4 * (1 - p.rain) ** 2) * (.4 + 1.2 * Math.random());
      r.uDrop.value.set(.05 + .9 * Math.random(), .06 + .88 * Math.random(), falls ? (beat ? .03 : .008 + .014 * Math.random()) : 0);
      for (let i = 0; i < steps; i++) { r.uState.value = this.water.read.texture; this.draw(this.ripple, this.water.write); this.water.swap(); r.uDrop.value.z = 0; }
    }
    this.readInks(p.palette);
    s.uWater.value = this.water.read.texture; s.uSwell.value = p.swell; s.uTime.value = time; s.uRows.value = this.light.height;
    this.empty(this.light);
    const apart = p.rainbow * .3;
    for (let i = 0; i < 3; i++) {
      s.uDepth.value = (.015 + .13 * p.depth) * (1 + (i - 1) * apart); s.uTint.value.set(Number(i === 0), Number(i === 1), Number(i === 2));
      renderer.setRenderTarget(this.light); renderer.render(this.sheets, this.camera);
    }
    const ground = new THREE.Color(p.palette[5]);
    u.uPeople.value = feed.people; u.uReady.value = feed.peopleReady ? 1 : 0; u.uCamera.value = feed.camera; u.uBody.value = feed.body; u.uReflect.value = p.reflection; u.uGlint.value = p.glint; u.uReverse.value = feed.reverse ? 1 : 0; u.uGround.value.set(ground.r, ground.g, ground.b);
    this.draw(this.show, this.scene);
    this.finish(p.glow, .4);
  }

  protected resized(): void { this.light.setSize(Math.ceil(this.width / 2), Math.ceil(this.height / 2)); }
  clear(): void { this.empty(this.water.read, this.water.write); }
}
