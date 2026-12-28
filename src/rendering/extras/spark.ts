import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, Soften, type Shot } from './base';

/** Sparks: each lives in its own place on a grid, is thrown from a bright spot, flies and dies a whole number of times per loop. */
export class SparkPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly fly = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uNear; uniform float uAspect, uForm, uMany, uSize, uTravel, uTail, uWind, uFrom, uColour, uGlow, uLives, uBlink, uTime, uPixel;
vec2 path(vec2 way, vec4 h, float f) { vec2 side = vec2(-way.y, way.x); return way * f + side * sin(f * (3. + h.x * 5.) + h.y * TAU) * uWind * .28 * f; }
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec3 light = vec3(0.);
  for (int n = 0; n < 3; n++) {
    float sheet = float(n), grid = uMany * (n == 0 ? .5 : n == 1 ? .8 : 1.25); vec2 g = p * grid, cell = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int m = 0; m < 4; m++) {
      vec2 i = cell + vec2(float(x), float(y)); vec4 h = vec4(hash2(i + sheet * 57. + float(m) * 191.), hash2(i + sheet * 57. + float(m) * 191. + 700.));
      float lives = uLives + floor(h.w * 2.), t = uTime * lives + h.z, life = mod(floor(t), lives), f = fract(t);
      // A new place each time it is thrown.
      vec4 b = vec4(hash2(i * 3. + life * 31. + sheet * 57. + float(m) * 17.), hash2(i * 5. + life * 13. + float(m) * 71. + 300.));
      vec2 born = i + b.xy, out_ = normalize(born + vec2(1e-3)), way = uForm < .5 ? vec2((b.z - .5) * .5, 1.) : uForm < 1.5 ? vec2((b.z - .5) * .3, -1.) : uForm < 2.5 ? out_ : vec2(cos(b.z * TAU), sin(b.z * TAU)) * .5;
      way *= uTravel * (.45 + .5 * b.w); float go = uForm < 1.5 ? f : uForm < 2.5 ? 1. - (1. - f) * (1. - f) : f;
      vec2 head = born + path(way, h, go), tail = born + path(way, h, max(go - uTail * .35 * (1. - f * .5), 0.)), a = g - tail, l = head - tail;
      float s = clamp(dot(a, l) / max(dot(l, l), 1e-6), 0., 1.), off = length(a - l * s) / grid, wide = uSize * (.45 + 1.1 * h.x * h.x) * (1. - .6 * f) * (.25 + .75 * s), near = wide * 7. + uPixel * 2.;
      if (off > near) continue;
      vec2 at = born / grid / vec2(uAspect, 1.) + .5; if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) continue;
      vec3 c = texture2D(uNear, at).rgb; float v = value(c), on = smoothstep(uFrom, uFrom + .2, v); if (on <= 0.) continue;
      c /= max(max(c.r, max(c.g, c.b)), .05);
      if (uColour > .5) c = uColour < 1.5 ? mix(vec3(1., .82, .45), vec3(1., .16, .02), smoothstep(.05, .7, f)) : uColour < 2.5 ? vec3(1., .97, .92) : ink(h.y);
      float burn = smoothstep(0., .08, f) * pow(1. - f, .8) * (1. - uBlink * (.5 + .5 * sin(f * 60. * (.4 + h.y) + h.x * TAU))) * (.3 + .7 * s), glow = 1. - off / near;
      light += (mix(c, vec3(1.), .55) * smoothstep(wide + uPixel, max(wide - uPixel, 0.), off) * 1.3 * min(wide / uPixel * 1.5, 1.) + c * uGlow * glow * glow * glow * .55) * burn * on * (.5 + .8 * h.x);
    }
  }
  gl_FragColor = vec4(light, 1.);
}`);
  private readonly lay = this.program(/* glsl */`
uniform sampler2D uSource, uSparks; uniform float uAmount, uPicture;
void main() {
  vec4 c = texture2D(uSource, vUv); vec3 l = texture2D(uSparks, vUv).rgb * uAmount; c.rgb = c.rgb * mix(1., uPicture, uAmount) + l;
  gl_FragColor = vec4(c.rgb, max(c.a, clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, lines = Math.min(1440, height);
    const near = this.soften.draw('near', .008, 270, shot.source, aspect, this.into, this.with(shot));
    const sparks = this.run(shot, this.fly, { uNear: near, uAspect: aspect, uForm: Math.round(p.sparkForm ?? 0), uMany: p.sparkMany ?? 7, uSize: (p.sparkSize ?? 2) / 1080, uTravel: p.sparkTravel ?? .8, uTail: p.sparkTail ?? 0, uWind: p.sparkWind ?? 0, uFrom: p.sparkFrom ?? .25,
      uColour: Math.round(p.sparkColour ?? 0), uGlow: p.sparkGlow ?? 0, uLives: Math.round(p.sparkLives ?? 3), uBlink: p.sparkBlink ?? 0, uTime: (phase / (Math.PI * 2) % 1 + 1) % 1, uPixel: .5 / lines, ...paletteOf(shot.palette) }, this.target('sparks', lines * aspect, lines));
    return this.run(shot, this.lay, { uSource: shot.source, uSparks: sparks, uAmount: Math.min(1, p.sparkAmount), uPicture: p.sparkPicture ?? 1 }, this.target('laid', width, height));
  }
}
