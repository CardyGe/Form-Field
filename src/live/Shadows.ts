/**
 * Colour Shadows: a row of coloured lamps on the floor, and a wall. Everyone casts one shadow per lamp, after Olafur
 * Eliasson's "Your uncertain shadow (colour)" (2010). On a lit wall the lamps add up to white and a shadow is whatever
 * light is left; on a dark wall the shadows are the light.
 *
 * A shadow is the space around people (BodyField) read from further away: scaled about its lamp, so it grows and slides
 * apart as a real one does, and its edge softens with distance for the price of one texture read. Each lamp sees people
 * a little later than the one before it, so moving throws them out one after another and standing still gathers them in.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';
import { BODY_SIZE } from './BodyField';

const MOST = 7, KEPT = 56, EVERY = 1 / 30;
const lampGLSL = /* glsl */`
uniform float uLamps, uSpread, uSize, uSoft, uDrift, uTime;
uniform sampler2D ${Array.from({ length: MOST }, (_, i) => `uSeen${i}`).join(', ')};
float seen(int i, vec2 p) {
  vec2 q = clamp(p, vec2(.002), vec2(.998)); float past = 6. * max(abs(p.x - q.x) * 1.7778, p.y - q.y);
  // Off the camera's sides somebody ends; below it they go on down to their feet.
  ${Array.from({ length: MOST }, (_, i) => `if (i == ${i}) return texture2D(uSeen${i}, q).r + max(past, 0.);`).join('\n  ')}
  return 4.;
}
/** -1 to 1 along the row. */
float place(int i) { return uLamps < 1.5 ? 0. : (float(i) / (uLamps - 1.) - .5) * 2.; }
float wander(int i) { return uDrift * sin(uTime * (.23 + .05 * float(i)) + float(i) * 2.4); }`;

const beamsFragment = /* glsl */`
${lampGLSL}
${inkGLSL}
uniform float uBeams;
// Lamps hang in the haze behind people, and light streams past them across the wall.
void main() {
  vec3 sum = vec3(0.); vec2 wide = vec2(16. / 9., 1.);
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    float k = place(i);
    vec2 lamp = vec2(.5 + k * (.12 + .3 * uSpread) + .1 * wander(i), .62 + .2 * cos(uTime * .17 + float(i) * 1.9) * (.3 + uDrift));
    vec2 to = (vUv - lamp) * wide; float far = length(to); vec2 along = to / max(far, 1e-4);
    // Walked from the lamp outward, the narrowest gap passed on the way is how much light gets through.
    float t = .012, open = 1.;
    for (int s = 0; s < 22; s++) {
      if (t >= far || open < .01) break;
      float d = seen(i, lamp + along * t / wide);
      open = min(open, .5 + .5 * d / (t * (.03 + .09 * uSoft)));
      t += clamp(d, .012, .12);
    }
    open = smoothstep(0., 1., open);
    sum += ink(float(i) / 5.) * open * (.022 / (far + .07) + .3 * exp(-far * 3.));
  }
  gl_FragColor = vec4(sum * uBeams * 2.6 / (1. + .35 * uLamps), 1.);
}`;

const wallFragment = /* glsl */`
${lampGLSL}
${inkGLSL}
uniform sampler2D uBeam; uniform float uLit, uBeams; uniform vec3 uWhite;
float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 lit = vec3(0.), glow = vec3(0.), all = vec3(1e-3);
  float shown = 0.;
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    float k = place(i), order = fract(float(i) * .618034 + .3);
    // The lamp on the floor. A shadow spreads out from it.
    vec2 lamp = vec2(.5 + k * .42 * uSpread + .05 * wander(i), .05);
    // Some smaller than life and some larger, so heads stay in the picture.
    float grow = 1. + .95 * uSize * (order - .38) + .06 * uDrift * sin(uTime * .31 + float(i) * 4.);
    vec2 slide = vec2(-k * .2 * uSpread, 0.);
    vec2 p = lamp + (vUv - slide - lamp) / grow;
    float d = seen(i, p) * grow, soft = .0025 + uSoft * abs(grow - 1.) * (.03 + .13 * max(vUv.y, 0.));
    float dark = 1. - smoothstep(-soft, soft, d);
    vec3 colour = ink(float(i) / 5.) * (i > 4 ? .6 : 1.);
    // A pool of light, brightest near the floor on the lamp's own side.
    vec2 off = (vUv - vec2(.5 + k * .3, .3)) * vec2(1.15, .8);
    float pool = .4 + .75 * exp(-dot(off, off) * 2.4);
    all += colour; lit += colour * (1. - dark) * pool;
    // On a dark wall the shadow is the light: strongest at its edge, thinning towards the head, more so for the big ones behind.
    float inner = exp(min(d, 0.) * 26.) * .6, body = mix(1., .5, clamp(vUv.y * 1.1, 0., 1.)) / (1. + .9 * max(grow - 1., 0.));
    glow += colour * dark * body * (.34 + inner) + colour * exp(-max(d, 0.) * (16. - 9. * uSoft)) * .055 * step(d, 3.);
    shown += step(d, 3.);
  }
  // On a lit wall the lamps are balanced to add up to white, whatever the palette.
  lit = lit / all * uWhite;
  // With nobody there the lamps still wash the dark wall.
  vec3 wash = vec3(0.);
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uLamps) break;
    vec2 off = (vUv - vec2(.5 + place(i) * .4 + .08 * wander(i), -.05)) * vec2(2.6, 1.25);
    wash += ink(float(i) / 5.) * exp(-dot(off, off) * 3.2);
  }
  vec3 dark = glow * 1.15 + wash * mix(.13, .035, clamp(shown, 0., 1.));
  vec3 c = mix(dark, lit, uLit);
  c *= .97 + .06 * grain(gl_FragCoord.xy / 2.) * uLit;
  gl_FragColor = vec4(c + texture2D(uBeam, vUv).rgb * step(.001, uBeams) * mix(1., .4, uLit), 1.);
}`;

export class Shadows extends Lit {
  /** The space around people over the last second and a half, one small picture a camera frame. */
  private readonly kept: THREE.WebGLRenderTarget[];
  private readonly copy: THREE.ShaderMaterial;
  private readonly haze: THREE.WebGLRenderTarget;
  private readonly beams: THREE.ShaderMaterial;
  private readonly wall: THREE.ShaderMaterial;
  private at = 0;
  private due = 0;
  private count = 0;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.kept = Array.from({ length: KEPT }, () => this.own(passes.target(...BODY_SIZE)));
    this.copy = this.own(passes.material('uniform sampler2D uField; void main() { gl_FragColor = texture2D(uField, vUv); }', { uField: { value: null } }));
    const lamps = { uLamps: { value: 5 }, uSpread: { value: 0 }, uSize: { value: 0 }, uSoft: { value: 0 }, uDrift: { value: 0 }, uTime: { value: 0 }, uInk: this.inks,
      ...Object.fromEntries(Array.from({ length: MOST }, (_, i) => [`uSeen${i}`, { value: null }])) };
    this.haze = this.own(passes.target(Math.ceil(width / 2), Math.ceil(height / 2)));
    this.beams = this.own(passes.material(beamsFragment, { ...lamps, uBeams: { value: 0 } }));
    this.wall = this.own(passes.material(wallFragment, { ...lamps, uBeams: this.beams.uniforms.uBeams, uBeam: { value: this.haze.texture }, uLit: { value: 0 }, uWhite: { value: new THREE.Vector3(.86, .84, .8) } }));
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.shadows, u = this.wall.uniforms;
    this.due -= seconds;
    if (this.due <= 0 || !this.count) {
      this.due = Math.max(0, this.due + EVERY);
      this.at = (this.at + 1) % KEPT; this.count = Math.min(KEPT, this.count + 1);
      this.copy.uniforms.uField.value = feed.body; this.draw(this.copy, this.kept[this.at]);
    }
    this.readInks(p.palette);
    const lamps = Math.round(p.lamps);
    for (let i = 0; i < MOST; i++) {
      // The nearest lamp to the middle of the order sees people now, the rest later and later.
      const ago = i < lamps && i ? Math.min(this.count - 1, Math.round(p.lag * i / Math.max(1, lamps - 1) / EVERY)) : 0;
      u[`uSeen${i}`].value = this.beams.uniforms[`uSeen${i}`].value = this.kept[(this.at - ago + KEPT) % KEPT].texture;
    }
    for (const m of [u, this.beams.uniforms]) { m.uLamps.value = lamps; m.uSpread.value = p.spread; m.uSize.value = p.size; m.uSoft.value = p.soft; m.uDrift.value = p.drift; m.uTime.value = time; }
    u.uBeams.value = p.beams; u.uLit.value = p.lit;
    if (p.beams > 0) this.draw(this.beams, this.haze);
    this.draw(this.wall, this.scene);
    this.finish(p.glow);
  }

  protected resized(): void { this.haze.setSize(Math.ceil(this.width / 2), Math.ceil(this.height / 2)); }
  clear(): void { this.count = 0; }
}
