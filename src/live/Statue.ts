/**
 * Statue: people and the room as one plain material, lit only by coloured lamps that circle among them. A lamp has a real
 * place in the room, so it can pass in front of somebody or behind them, and what is nearer throws its shadow on what is
 * further. Shadows are walked through the depth picture from the surface to each lamp.
 */
import * as THREE from 'three';
import { Lit, hashGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';
import type { Signals } from '../react/signals';

const MOST = 4;
/** Places: x in picture heights across, y up, z the depth 0 to 1 times this many picture heights. */
const spaceGLSL = /* glsl */`
const float DEEP = 1.15;
uniform vec4 uLamp[${MOST}]; uniform float uRelief, uLamps;
float surface(vec4 d) { return (d.r + d.b * uRelief * 1.6) * DEEP; }
vec3 placeOf(vec2 p) { return vec3(p.x * 16. / 9., p.y, surface(depthAt(p))); }`;

/** How much of each lamp reaches each point: rgba, one lamp each. */
const shadowFragment = /* glsl */`
${depthGLSL}
${spaceGLSL}
${hashGLSL}
uniform float uFrame;
void main() {
  vec3 at = placeOf(vUv); vec4 open = vec4(1.);
  float shift = hash(gl_FragCoord.xy + uFrame * 7.13);
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    vec3 to = uLamp[i].xyz - at; float dark = 0.;
    for (int s = 0; s < 22; s++) {
      float t = (float(s) + shift) / 22.; t *= t * .9 + .1;
      vec3 p = at + to * t; vec2 uv = p.xy * vec2(9. / 16., 1.);
      if (uv != clamp(uv, 0., 1.)) break;
      float over = surface(depthAt(uv)) - p.z - .02 - .03 * t;
      // What stands in the way is about as thick as a person: light passes behind them.
      dark = max(dark, smoothstep(0., .035 + .06 * t, over) * (1. - smoothstep(.3, .5, over)));
    }
    open[i] = 1. - dark;
  }
  gl_FragColor = open;
}`;

const sceneFragment = /* glsl */`
${depthGLSL}
${spaceGLSL}
${hashGLSL}
uniform sampler2D uShade, uCamera, uBody; uniform vec3 uInk[5]; uniform vec2 uHalf;
uniform float uReach, uRoom, uShadow, uDetail, uMaterial, uReverse, uTime;
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
void main() {
  // At an outline depth runs from one surface to the other in a few points: each side is read from just inside itself.
  vec4 body = texture2D(uBody, vUv); vec2 out2 = body.gb * vec2(9. / 16., 1.);
  float person = smoothstep(.4, .6, texture2D(uDepth, vUv).a), away = max(0., .014 - abs(body.r)) * (person > .5 ? -1. : 1.);
  vec2 me = clamp(vUv + out2 * away, vec2(.002), vec2(.998));
  vec4 d = depthAt(me); vec3 at = vec3(vUv.x * 16. / 9., vUv.y, surface(d));
  // The room's own small edges would look embossed, so it is read wider and plainer than people are.
  vec2 w = vec2(9. / 16., 1.) * .022;
  vec3 plain = normalize(vec3(-vec2(slopeOf(d, depthAt(me - vec2(w.x, 0.)), depthAt(me + vec2(w.x, 0.))), slopeOf(d, depthAt(me - vec2(0., w.y)), depthAt(me + vec2(0., w.y)))) / .022 * DEEP * .7, 1.));
  vec3 n = normalize(mix(plain, depthNormal(me, DEEP * (2.4 + 6.5 * uRelief)), person));
  // Depth is soft, so faces and folds come from the camera: its light and dark, taken as small bumps.
  float around = 0., here = luma(vUv);
  for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; around += luma(vUv + vec2(cos(a) * 9. / 16., sin(a)) * .014) * .125; }
  vec2 e = vec2(9. / 16., 1.) * .0028;
  vec2 bump = vec2(luma(vUv + vec2(e.x, 0.)) - luma(vUv - vec2(e.x, 0.)), luma(vUv + vec2(0., e.y)) - luma(vUv - vec2(0., e.y))) / (around + .15);
  float detail = uDetail * (1. - uReverse) * mix(.2, 1., person);
  n = normalize(n - vec3(clamp(bump, -.6, .6) * detail * 1.5, 0.));
  float grain = noise(vUv * vec2(620., 350.)) * .6 + noise(vUv * vec2(190., 107.)) * .4;
  float plaster = step(uMaterial, .5), wax = step(.5, uMaterial) * step(uMaterial, 1.5), metal = step(1.5, uMaterial);
  float fold = clamp((here - around) / (around + .12), -1., 1.) * detail;
  float albedo = (.8 + .1 * grain * plaster) * (1. + .5 * fold);
  // Averaged over a few points, so the shadows' own noise does not show.
  vec4 open = vec4(0.); float all = 0.;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 q = vUv + (vec2(float(x), float(y)) - .5) * uHalf; float w = exp(-abs(depthAt(q).r - d.r) * 40.) + 1e-4;
    open += texture2D(uShade, q) * w; all += w;
  }
  open = mix(vec4(1.), open / all, uShadow);
  float mine = mix(uRoom * mix(1., 1.5, uReverse), 1., person);
  float brink = exp(min(body.r, 0.) * 85.) * person;
  vec3 c = vec3(0.), eye = normalize(vec3((.5 - vUv) * vec2(16. / 9., 1.) * .5, 1.));
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    vec3 to = uLamp[i].xyz - at; float far = max(length(to), 1e-3); vec3 l = to / far, colour = uInk[i] * uLamp[i].w;
    float wrap = .04 + .5 * wax, lit = max((dot(n, l) + wrap) / (1. + wrap), 0.);
    float fall = 1. / (1. + far * far * mix(mix(34., 5., uReach), mix(9., 1., uReach), person)) * mix(2.6, 2.8, person);
    vec3 h = normalize(l + eye);
    float shine = pow(max(dot(n, h), 0.), mix(mix(18., 46., wax), 26., metal)) * (.12 * plaster + .5 * wax + 2.4 * metal);
    float rim = pow(clamp(1. - dot(n, eye), 0., 1.), 2.5) * max(dot(n, l), 0.) * (.5 + 1.6 * metal + wax);
    vec3 skin = colour * lit * lit * albedo * mix(1., .28, metal);
    // A lamp behind somebody catches the edge of them on its own side.
    float behind = smoothstep(.0, .25, -l.z) * smoothstep(-.1, .6, dot(body.gb, l.xy)) * brink * 9.;
    // Light gets a little way into wax and comes out warmer and further round.
    skin += wax * colour * colour * .35 * max(dot(n, l) * .5 + .5, 0.) * (1. - lit);
    c += (skin + mix(colour, vec3(max(colour.r, max(colour.g, colour.b))), .35) * (shine + rim * person)) * fall * open[i] + colour * behind * fall;
  }
  // Corners fall away, and the room gives way to people.
  // Lamps overlapping on a grey wall would only make more grey: each point leans to its own strongest colour.
  float peak = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  c = mix(c, (c - low * .8) * peak / max(peak - low * .8, 1e-4), .75 * (1. - person));
  c *= mine * mix(1. - .55 * smoothstep(.35, 1.05, length((vUv - vec2(.5, .45)) * vec2(1.5, 1.2))), 1., person);
  // The lamps themselves, hidden by whatever is in front of them.
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    float far = length(uLamp[i].xy - at.xy), seen = smoothstep(-.03, .03, uLamp[i].z - at.z);
    c += uInk[i] * uLamp[i].w * seen * (exp(-far * far * 7000.) * 5. + .00035 / (far * far + .0016));
  }
  gl_FragColor = vec4(c, 1.);
}`;

export class Statue extends Lit {
  private readonly shade: THREE.WebGLRenderTarget;
  private readonly shadows: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly lamps = Array.from({ length: MOST }, () => new THREE.Vector4());
  private turn = .6;
  /** A beat adds a quarter turn here, which the lamps then run through. */
  private owed = 0;
  private flare = 0;
  private beat = 0;
  private frameCount = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.shade = this.own(passes.target(width >> 1, height >> 1));
    const shared = { uDepth: { value: null }, uLamp: { value: this.lamps }, uLamps: { value: 3 }, uRelief: { value: 0 } };
    this.shadows = this.own(passes.material(shadowFragment, { ...shared, uFrame: { value: 0 } }));
    this.show = this.own(passes.material(sceneFragment, { ...shared, uShade: { value: this.shade.texture }, uCamera: { value: null }, uBody: { value: null }, uInk: this.inks, uHalf: { value: new THREE.Vector2(2 / width, 2 / height) },
      ...Object.fromEntries(['uReach', 'uRoom', 'uShadow', 'uDetail', 'uMaterial', 'uReverse', 'uTime'].map(k => [k, { value: 0 }])) }));
  }

  setSignals(signals: Signals, settings: LiveSettings): void {
    const pulse = signals['beat.pulse'] ?? 0;
    if (pulse > .5 && this.beat <= .5) { this.owed += settings.statue.jump * Math.PI * .5; this.flare = settings.statue.jump; }
    this.beat = pulse;
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.statue, u = this.show.uniforms, s = this.shadows.uniforms;
    const run = this.owed * (1 - Math.exp(-seconds * 9));
    this.owed -= run; this.flare *= Math.exp(-seconds * 5);
    this.turn += seconds * p.orbit * 1.5 + run;
    this.lamps.forEach((lamp, i) => {
      const a = this.turn * (i % 2 ? -.83 : 1) + i * Math.PI * 2 / Math.max(1, Math.round(p.lamps)) + i * .4;
      // An ellipse that leans on the room: nearest the camera on one side, behind people on the other.
      lamp.set(16 / 18 + Math.cos(a) * (.78 - .08 * i), .52 + p.height * .42 + Math.sin(a * .7 + i * 2 + time * .11) * .2, .86 + Math.sin(a) * .5, 1 + this.flare * 1.2);
    });
    this.readInks(p.palette);
    for (const m of [u, s]) { m.uDepth.value = feed.depth; m.uLamps.value = Math.round(p.lamps); m.uRelief.value = p.relief; }
    s.uFrame.value = this.frameCount = (this.frameCount + 1) % 8;
    this.draw(this.shadows, this.shade);
    u.uCamera.value = feed.camera; u.uBody.value = feed.body; u.uReach.value = p.reach; u.uRoom.value = p.room; u.uShadow.value = p.shadow; u.uDetail.value = p.detail; u.uMaterial.value = p.material; u.uReverse.value = feed.reverse ? 1 : 0; u.uTime.value = time;
    this.draw(this.show, this.scene);
    this.finish(p.glow);
  }

  protected resized(): void { this.shade.setSize(this.width >> 1, this.height >> 1); (this.show.uniforms.uHalf.value as THREE.Vector2).set(2 / this.width, 2 / this.height); }
  clear(): void {}
}
