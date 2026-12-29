import type * as THREE from 'three';
import { ExtraPass, Level, levelGLSL, paletteGLSL, paletteOf, Soften, type Shot } from './base';

/** Smoke: every place looks back along a curling draught for the light the smoke there came from. Nothing is remembered, so any frame draws alone. */
export class VapourPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly level = new Level(f => this.program(f));
  private readonly blow = this.program(paletteGLSL + levelGLSL + /* glsl */`
uniform sampler2D uSource; uniform vec2 uWay; uniform float uAspect, uLength, uCurl, uScale, uWisps, uFrom, uTint, uRise;
// Noise that comes round again every eight along its first axis, so the draught can blow for ever.
float round_(vec2 p) {
  vec2 c = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); float a = mod(c.x, 8.), b = mod(c.x + 1., 8.);
  return mix(mix(hash(vec2(a, c.y)), hash(vec2(b, c.y)), f.x), mix(hash(vec2(a, c.y + 1.)), hash(vec2(b, c.y + 1.)), f.x), f.y);
}
float hill(vec2 q) { return round_(q) + .45 * round_(q * 2. + vec2(0., 17.)); }
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.), at = p, side = vec2(-uWay.y, uWay.x); vec3 sum = vec3(0.); float weight = 0., stride = uLength / 44., lit = 0.;
  float jog = hash(gl_FragCoord.xy) - .5, from = raise(uFrom, .15);
  for (int i = 0; i < 44; i++) {
    float k = (float(i) + .5) / 44., w = (1. - k) * (1. - k * .6), age = smoothstep(0., .35, k);
    vec2 q = vec2(dot(at, uWay), dot(at, side)) * uScale - vec2(uRise, 0.);
    float h = hill(q), e = .06; vec2 g = vec2(hill(q + vec2(e, 0.)) - h, hill(q + vec2(0., e)) - h) / e;
    // The draught turns round the hills, and blows forward.
    vec2 v = vec2(1., 0.) + vec2(g.y, -g.x) * uCurl * 1.5;
    at -= (uWay * v.x + side * v.y) * stride * (1. + jog * .5);
    vec3 c = texture2D(uSource, clamp(at / vec2(uAspect, 1.) + .5, 0., 1.)).rgb; float on = smoothstep(from, from + .3, value(c));
    vec2 s = vec2(dot(at, uWay), dot(at, side)) * uScale; float comb = mix(1., smoothstep(.32, .75, round_(vec2(s.x * .5 - uRise * .5 * 2., s.y * 5.)) * .6 + round_(vec2(s.x - uRise, s.y * 11. + 3.)) * .4) * 1.7, uWisps * (.35 + .65 * age));
    sum += c * on * w * comb; lit += on * w * comb; weight += w;
  }
  vec3 smoke = sum / weight; float much = lit / weight; smoke = mix(smoke, ink(clamp(much * 1.5, 0., 1.)) * much, uTint);
  gl_FragColor = vec4(smoke, much);
}`);
  private readonly lay = this.program(/* glsl */`
uniform sampler2D uSource, uSmoke; uniform float uAmount, uLight, uPicture;
void main() {
  vec4 c = texture2D(uSource, vUv), s = texture2D(uSmoke, vUv); vec3 l = s.rgb * uLight * 2.4 * uAmount; l /= 1. + max(l.r, max(l.g, l.b)) * .35;
  // Smoke has a body: it hides what it drifts over, so on a bright picture it does not just burn out.
  c.rgb *= mix(1., uPicture, uAmount) * (1. - .8 * uAmount * smoothstep(0., .55, s.a)); c.rgb += l * (1. - .6 * clamp(max(c.r, max(c.g, c.b)), 0., 1.));
  gl_FragColor = vec4(c.rgb, max(c.a, clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, a = (p.vapourAngle ?? 90) * Math.PI / 180, lines = 432;
    const near = this.soften.draw('near', .003, 360, shot.source, aspect, this.into, this.with(shot));
    const raw = this.run(shot, this.blow, { uSource: near, uLevel: this.level.draw(near, this.intoMips, this.with(shot)), uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uLength: p.vapourLength ?? .5, uCurl: p.vapourCurl ?? .5, uScale: p.vapourScale ?? 3, uWisps: p.vapourWisps ?? 0, uFrom: p.vapourFrom ?? .15, uTint: p.vapourTint ?? 0,
      uRise: Math.round(p.vapourRuns ?? 1) * 8 * phase / (Math.PI * 2), ...paletteOf(shot.palette) }, this.target('raw', lines * aspect, lines));
    const smoke = this.soften.draw('smoke', .0028, lines, raw, aspect, this.into, this.with(shot));
    return this.run(shot, this.lay, { uSource: shot.source, uSmoke: smoke, uAmount: Math.min(1, p.vapourAmount), uLight: p.vapourLight ?? 1, uPicture: p.vapourPicture ?? 1 }, this.target('laid', width, height));
  }
}
