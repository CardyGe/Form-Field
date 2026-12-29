import type * as THREE from 'three';
import { ExtraPass, Level, levelGLSL, paletteGLSL, paletteOf, Soften, type Shot } from './base';

/** Sparks: each lives in its own place on a grid, is thrown from a bright spot, flies and dies a whole number of times per loop. */
export class SparkPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly level = new Level(f => this.program(f));
  /** Every flight worked out once, four texels each: both ends (coarse, then the rest, as half floats alone would step), colour and width, strength. */
  private readonly plan = this.program(paletteGLSL + levelGLSL + /* glsl */`
uniform sampler2D uNear; uniform vec2 uHalf; uniform float uAspect, uForm, uMany, uTravel, uTail, uWind, uFrom, uColour, uLives, uBlink, uTime;
vec2 path(vec2 way, vec4 h, float f) { vec2 side = vec2(-way.y, way.x); return way * f + side * sin(f * (3. + h.x * 5.) + h.y * TAU) * uWind * .28 * f; }
void main() {
  vec2 q = floor(gl_FragCoord.xy); float slot = mod(q.x, 32.), part = mod(slot, 4.), m = floor(slot / 4.), sheet = floor(q.y / (uHalf.y * 2.)), grid = uMany * (sheet < .5 ? .35 : sheet < 1.5 ? .55 : .85);
  vec2 i = vec2(floor(q.x / 32.), mod(q.y, uHalf.y * 2.)) - uHalf; vec4 h = vec4(hash2(i + sheet * 57. + m * 191.), hash2(i + sheet * 57. + m * 191. + 700.));
  float lives = uLives + floor(h.w * 2.), t = uTime * lives + h.z, life = mod(floor(t), lives), f = fract(t);
  // A new place each time it is thrown.
  vec4 b = vec4(hash2(i * 3. + life * 31. + sheet * 57. + m * 17.), hash2(i * 5. + life * 13. + m * 71. + 300.));
  float from = raise(uFrom, .25); vec2 born = i + b.xy, at = born / grid / vec2(uAspect, 1.) + .5; vec3 c = texture2D(uNear, at).rgb; float on = at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1. ? 0. : smoothstep(from - .03, from + .09, value(c));
  if (part < 1.5) {
    vec2 way = uForm < .5 ? vec2((b.z - .5) * .5, 1.) : uForm < 1.5 ? vec2((b.z - .5) * .3, -1.) : uForm < 2.5 ? normalize(born + vec2(1e-3)) : vec2(cos(b.z * TAU), sin(b.z * TAU)) * .5;
    way *= uTravel * (.45 + .5 * b.w); float go = uForm > 1.5 && uForm < 2.5 ? 1. - (1. - f) * (1. - f) : f;
    vec4 ends = vec4(b.xy + path(way, h, go), b.xy + path(way, h, max(go - uTail * .35 * (1. - f * .5), 0.))), coarse = floor(ends * 64.) / 64.;
    gl_FragColor = on <= 0. ? vec4(99.) : part < .5 ? coarse : ends - coarse; return;
  }
  c /= max(max(c.r, max(c.g, c.b)), .05);
  if (uColour > .5) c = uColour < 1.5 ? mix(vec3(1., .82, .45), vec3(1., .16, .02), smoothstep(.05, .7, f)) : uColour < 2.5 ? vec3(1., .97, .92) : ink(h.y);
  float burn = smoothstep(0., .08, f) * (1. - f * f * f) * (1. - uBlink * (.5 + .5 * sin(f * 60. * (.4 + h.y) + h.x * TAU)));
  gl_FragColor = part < 2.5 ? vec4(c, (.45 + 1.1 * h.x * h.x) * (1. - .6 * f)) : vec4(burn * on * (.9 + .9 * h.x));
}`);
  private readonly fly = this.program(/* glsl */`
uniform sampler2D uPlan; uniform vec2 uHalf; uniform float uAspect, uMany, uSize, uGlow, uPixel;
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec3 light = vec3(0.);
  for (int n = 0; n < 3; n++) {
    float grid = uMany * (n == 0 ? .35 : n == 1 ? .55 : .85), most = (uSize * 1.55 * 7. + uPixel * 2.) * grid + .03; vec2 g = p * grid, cell = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int m = 0; m < 8; m++) {
      vec2 i = cell + vec2(float(x), float(y)); ivec2 q = ivec2(int(i.x + uHalf.x) * 32 + m * 4, int(i.y + uHalf.y) + n * int(uHalf.y) * 2);
      vec4 ends = texelFetch(uPlan, q, 0); vec2 to = g - i, low = min(ends.xy, ends.zw) - most, high = max(ends.xy, ends.zw) + most; if (any(lessThan(to, low)) || any(greaterThan(to, high))) continue;
      ends += texelFetch(uPlan, q + ivec2(1, 0), 0); vec4 c = texelFetch(uPlan, q + ivec2(2, 0), 0); vec2 a = to - ends.zw, l = ends.xy - ends.zw;
      float s = clamp(dot(a, l) / max(dot(l, l), 1e-6), 0., 1.), off = length(a - l * s) / grid, body = uSize * c.a, drawn = min(length(l) / grid / (body * 4.), 1.), wide = body * mix(1., .25 + .75 * s, drawn), near = min(wide * 7. + uPixel * 2., max(.45 / grid, wide + uPixel * 2.)); if (off > near) continue;
      // A place sees only the flights of the cells next to its own: they fade before they leave its sight, so none is cut off.
      vec2 inside = smoothstep(0., .3, min(to + 1., 2. - to)); float glow = 1. - off / near;
      light += (mix(c.rgb, vec3(1.), .55) * smoothstep(wide * 1.2 + uPixel, max(wide * .35 - uPixel, 0.), off) * 1.3 * min(wide / uPixel * 1.5, 1.) + c.rgb * uGlow * glow * glow * glow * .55) * mix(1., .12 + .88 * s * s, drawn) * inside.x * inside.y * texelFetch(uPlan, q + ivec2(3, 0), 0).r;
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
    const many = p.sparkMany ?? 7, half = [Math.ceil(aspect * many * .425) + 2, Math.ceil(many * .425) + 2];
    const plan = this.run(shot, this.plan, { uNear: near, uLevel: this.level.draw(near, this.intoMips, this.with(shot)), uHalf: half, uAspect: aspect, uForm: Math.round(p.sparkForm ?? 0), uMany: many, uTravel: p.sparkTravel ?? .8, uTail: p.sparkTail ?? 0, uWind: p.sparkWind ?? 0, uFrom: p.sparkFrom ?? .25,
      uColour: Math.round(p.sparkColour ?? 0), uLives: Math.round(p.sparkLives ?? 3), uBlink: p.sparkBlink ?? 0, uTime: (phase / (Math.PI * 2) % 1 + 1) % 1, ...paletteOf(shot.palette) }, this.target('plan', half[0] * 64, half[1] * 6, 'nearest'));
    const sparks = this.run(shot, this.fly, { uPlan: plan, uHalf: half, uAspect: aspect, uMany: many, uSize: (p.sparkSize ?? 2) / 1080, uGlow: p.sparkGlow ?? 0, uPixel: .5 / lines }, this.target('sparks', lines * aspect, lines));
    return this.run(shot, this.lay, { uSource: shot.source, uSparks: sparks, uAmount: Math.min(1, p.sparkAmount), uPicture: p.sparkPicture ?? 1 }, this.target('laid', width, height));
  }
}
