/**
 * Air Bender: people are solid and glowing, and moving throws smoke off them.
 *
 * The smoke is Smoke's own simulation, run without colour so its brightness is how much smoke there is; that is coloured
 * here, thin to dense. The body is drawn over it from the people mask, lit from head to foot. With Room lines up, the room
 * behind stands in contour lines of its real depth, and each beat sends light through it from the back wall forward.
 */
import * as THREE from 'three';
import { BloomPyramid } from '../rendering/bloom';
import type { Signals } from '../react/signals';
import { depthGLSL } from './Depth';
import type { Look, TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import { BENDER_COLOURS, type LiveSettings } from './settings';
import { Smoke } from './Smoke';

const NEUTRAL = Array<string>(6).fill('#ffffff');

/** Where the people reach, in a 1 × 1 target: r their lowest point, g their highest, eased so the colours do not jump. */
// shortcut: one reach for everybody, so a child beside an adult gets less of the top colour; per-person needs separate masks.
const reachFragment = /* glsl */`
uniform sampler2D uPrevious, uPeople; uniform float uStep;
void main() {
  float low = 1., high = 0.;
  for (int y = 0; y < 36; y++) for (int x = 0; x < 32; x++) {
    vec2 p = (vec2(float(x), float(y)) + .5) / vec2(32., 36.);
    if (texture2D(uPeople, p).r > .5) { low = min(low, p.y); high = max(high, p.y); }
  }
  vec4 before = texture2D(uPrevious, vec2(.5));
  if (high < low) { gl_FragColor = before; return; }
  gl_FragColor = vec4(before.b < .5 ? vec2(low, high) : mix(before.rg, vec2(low, high), 1. - exp(-uStep * 3.)), 1., 1.);
}`;

const sceneFragment = /* glsl */`
${depthGLSL}
uniform float uRoom, uTime, uSweep;
uniform sampler2D uDye, uPeople, uBody, uCamera, uFlow, uReach; uniform float uReady, uReverse, uGlow; uniform vec3 uSkin[3], uSmoke[3];
const vec2 MASK_PX = vec2(1. / 320., 1. / 180.);
// The mask is coarse: averaged over a ring so a solid body has a clean outline.
float person(vec2 p) {
  float m = texture2D(uPeople, p).r * .2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7853982; vec2 d = vec2(cos(a), sin(a)) * MASK_PX;
    m += texture2D(uPeople, p + d * 1.2).r * .06 + texture2D(uPeople, p + d * 2.4).r * .04;
  }
  return m * uReady;
}
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
vec3 blend(vec3 a, vec3 b, vec3 c, float t) { return t < .5 ? mix(a, b, smoothstep(0., 1., t * 2.)) : mix(b, c, smoothstep(0., 1., t * 2. - 1.)); }
/** Lines of equal distance. They keep one width on screen however steep the room is, and thin out where they would crowd. */
vec3 roomLines(vec2 p, vec4 body, float smoke) {
  vec4 d = depthAt(p); vec2 e = vec2(9. / 16., 1.) / 540., w = e * 2.6;
  // Averaged a little wider than the depth picture's own points, or a line across a flat wall wobbles.
  d.r = d.r * .28 + .18 * (depthAt(p + w).r + depthAt(p - w).r + depthAt(p + vec2(w.x, -w.y)).r + depthAt(p + vec2(-w.x, w.y)).r);
  float level = d.r * 26. - uTime * .12, steep = length(vec2(depthAt(p + vec2(e.x, 0.)).r - depthAt(p - vec2(e.x, 0.)).r, depthAt(p + vec2(0., e.y)).r - depthAt(p - vec2(0., e.y)).r)) * 13.;
  float off = abs(fract(level) - .5) , wide = max(steep, .012), line = smoothstep(wide * 1.5, wide * .3, off) * (1. - smoothstep(.16, .4, steep)) * smoothstep(.002, .02, steep);
  // Light runs from the back wall to the camera on the beat, and a slower one always does.
  float front = exp(-pow(abs(d.r - uSweep) * 9., 2.)) * step(uSweep, 1.4), drift = exp(-pow(abs(d.r - fract(uTime * .07) * 1.5 + .25) * 7., 2.));
  vec3 colour = mix(uSmoke[1], uSmoke[2], clamp(front + drift * .5, 0., 1.));
  float near = exp(-max(body.r, 0.) * 4.) * body.a;
  return colour * line * (.12 + .5 * near + 1.9 * front + .55 * drift) * (1. - .75 * smoke) * (1. - d.a) + colour * front * .035 * (1. - d.a);
}
void main() {
  float m = person(vUv), inside = smoothstep(.36, .64, m) * (1. - uReverse);
  vec4 dye = texture2D(uDye, vUv), body = texture2D(uBody, vUv);
  // Smoke pours the figure itself full; over the body only what was thrown off counts.
  float amount = dye.r * (1. - dye.a * smoothstep(.2, .6, m));
  float veil = 1. - exp(-pow(amount, 1.1) * 3.);
  // Billows: brighter on the side facing up and towards the person, darker behind, so dense smoke keeps its folds.
  vec2 e = vec2(9. / 16., 1.) * .006, light = normalize(vec2(-.3, .8) - body.gb * body.a);
  float slope = dot(vec2(texture2D(uDye, vUv + vec2(e.x, 0.)).r - texture2D(uDye, vUv - vec2(e.x, 0.)).r, texture2D(uDye, vUv + vec2(0., e.y)).r - texture2D(uDye, vUv - vec2(0., e.y)).r), light);
  float shade = clamp(.95 - slope * 1.6, .35, 1.6);
  vec3 smoke = blend(uSmoke[0], uSmoke[1], uSmoke[2], clamp(veil * mix(.65, 1.25, shade / 1.5), 0., 1.)) * veil * shade;
  // People light the smoke near them.
  smoke *= .6 + 1.1 * exp(-max(body.r, 0.) * 6.) * body.a;

  vec2 reach = texture2D(uReach, vec2(.5)).rg;
  float up = clamp((vUv.y - reach.x) / max(reach.y - reach.x, .05), 0., 1.);
  vec3 skin = blend(uSkin[0], uSkin[1], uSkin[2], up);
  // Folds and faces, from the camera: brighter or darker than what is around it, so a dim room still shows them.
  float around = 0.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; around += luma(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .022) * .125; }
  float fold = clamp((luma(vUv) - around) / (around + .12), -1., 1.);
  float deep = smoothstep(0., .05, -body.r);
  // Whatever moves fast burns hotter.
  float heat = smoothstep(.003, .014, length(texture2D(uFlow, vUv).rg));
  vec3 lit = skin * (.62 + .38 * deep) * (1. + .75 * fold) * (1. + .5 * heat);
  lit += mix(skin, vec3(1., .92, .8), .5) * heat * .2 * deep;
  if (uRoom > 0.) smoke += roomLines(vUv, body, veil) * uRoom * 1.6;
  gl_FragColor = vec4(mix(smoke, lit * (.55 + .6 * uGlow) + smoke * .3, inside), inside);
}`;

const finalFragment = /* glsl */`
uniform sampler2D uScene, uTight, uMid, uWide; uniform float uGlow;
vec3 rolloff(vec3 c) {
  float m = max(c.r, max(c.g, c.b)), k = .75;
  if (m <= k) return c;
  return c * (k + (1. - k) * (1. - exp(-(m - k) / (1. - k)))) / m;
}
void main() {
  vec3 glow = texture2D(uTight, vUv).rgb * .22 + texture2D(uMid, vUv).rgb * .2 + texture2D(uWide, vUv).rgb * .16;
  gl_FragColor = vec4(rolloff(texture2D(uScene, vUv).rgb + glow * uGlow), 1.);
}`;

export class Bender implements Look {
  private readonly smoke: Smoke;
  private readonly reach: Pair;
  private readonly measure: THREE.ShaderMaterial;
  private readonly scene: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private readonly drawn: THREE.WebGLRenderTarget;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly bloom = new BloomPyramid();
  /** How near the beat's light has come: past 1 it is gone. */
  private sweep = 9;
  private beat = 0;

  constructor(private readonly passes: Passes, private width: number, private height: number) {
    this.smoke = new Smoke(passes, width, height);
    this.smoke.plain = true;
    this.reach = passes.pair(1, 1, { float: true, nearest: true });
    this.drawn = passes.target(width, height);
    this.target = passes.target(width, height);
    const colours = () => ({ value: [0, 1, 2].map(() => new THREE.Color()) });
    this.measure = passes.material(reachFragment, { uPrevious: { value: null }, uPeople: { value: null }, uStep: { value: 0 } });
    this.scene = passes.material(sceneFragment, { uDye: { value: null }, uPeople: { value: null }, uBody: { value: null }, uCamera: { value: null }, uFlow: { value: null }, uReach: { value: null },
      uReady: { value: 0 }, uReverse: { value: 0 }, uGlow: { value: 1 }, uSkin: colours(), uSmoke: colours(), uDepth: { value: null }, uRoom: { value: 0 }, uTime: { value: 0 }, uSweep: { value: 9 } });
    this.final = passes.material(finalFragment, { uScene: { value: this.drawn.texture }, uTight: { value: null }, uMid: { value: null }, uWide: { value: null }, uGlow: { value: 1 } });
  }

  get output(): THREE.Texture { return this.target.texture; }

  setSignals(signals: Signals): void {
    const pulse = signals['beat.pulse'] ?? 0;
    if (pulse > .5 && this.beat <= .5) this.sweep = -.25;
    this.beat = pulse;
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const b = settings.bender, ready = feed.peopleReady ? 1 : 0;
    // Never quite 0, which would switch the smoke back to coming off the whole body.
    this.smoke.bend = Math.max(b.throw, .001);
    this.smoke.step(seconds, time, feed, { ...settings, smoke: { density: .3, vividness: 0, colourChange: 0, forever: false, palette: NEUTRAL,
      emit: b.smoke, smoulder: b.smoulder, response: b.throw, rise: b.rise * .35, swirl: b.swirl, lifeSeconds: b.lifeSeconds } });
    if (seconds > 0 && ready) {
      const m = this.measure.uniforms;
      m.uPrevious.value = this.reach.read.texture; m.uPeople.value = feed.people; m.uStep.value = seconds;
      this.passes.draw(this.measure, this.reach.write); this.reach.swap();
    }
    const s = this.scene.uniforms, colours = BENDER_COLOURS[b.colours];
    s.uDye.value = this.smoke.density; s.uPeople.value = feed.people; s.uBody.value = feed.body; s.uCamera.value = feed.camera; s.uFlow.value = feed.flow; s.uReach.value = this.reach.read.texture;
    this.sweep = Math.min(9, this.sweep + seconds * 2.2);
    s.uDepth.value = feed.depth; s.uRoom.value = b.room; s.uTime.value = time; s.uSweep.value = this.sweep;
    s.uReady.value = ready; s.uReverse.value = feed.reverse ? 1 : 0; s.uGlow.value = b.glow;
    // Hex colours become linear light here (three's colour management).
    (s.uSkin.value as THREE.Color[]).forEach((c, i) => c.set(colours.body[i])); (s.uSmoke.value as THREE.Color[]).forEach((c, i) => c.set(colours.smoke[i]));
    this.passes.draw(this.scene, this.drawn);
    const blurred = this.bloom.render(this.drawn.texture, this.width, this.height, (m, t) => this.passes.draw(m, t)), f = this.final.uniforms;
    f.uTight.value = blurred[1]; f.uMid.value = blurred[2]; f.uWide.value = blurred[4]; f.uGlow.value = b.glow;
    this.passes.draw(this.final, this.target);
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.smoke.resize(width, height); this.drawn.setSize(width, height); this.target.setSize(width, height);
  }

  clear(): void { this.smoke.clear(); }

  dispose(): void {
    for (const item of [this.smoke, this.reach, this.measure, this.scene, this.final, this.drawn, this.target, this.bloom]) item.dispose();
  }
}
