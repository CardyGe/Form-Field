import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Silk: the picture is printed on cloth that hangs, flies or lies crumpled. The folds carry the print with them and shine along their backs. */
export class SilkPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly cloth = this.program(/* glsl */`
uniform sampler2D uSource, uSoft; uniform float uAspect, uAmount, uForm, uFolds, uDeep, uSharp, uSheen, uShade, uPhase, uSway;
float crest(float x) { float s = sin(x), k = uSharp * .75; return (exp(k * 2.2 * (s - 1.)) - exp(-k * 4.4)) / max(1. - exp(-k * 4.4), 1e-3) * 2. - 1.; }
float cloth(vec2 p) {
  float f = uFolds;
  if (uForm < .5) { float w = p.x + .1 * sin(p.y * 2.3 + uPhase) * uSway + .035 * sin(p.x * 9. + 1.) + .06 * p.y * sin(p.x * 3.7); return (crest(w * f * 2.4 + 1.1 * sin(w * f * .7 + 2.) + uSway * .8 * sin(uPhase + p.x * 2.)) + .35 * crest(w * f * 5.3 + p.y * 1.4 + 1.7)) * (.62 - .38 * p.y); }
  if (uForm < 1.5) { float x = p.x / uAspect + .5, w = p.x * f * 1.7 + p.y * f * (.55 + .3 * sin(p.x * 2.)) - uPhase * 2.; return (crest(w) * .8 + .4 * crest(p.x * f * 2.7 - p.y * f * 1.5 - uPhase * 3. + 1.) + .25 * sin(p.y * f * 1.9 + p.x * 3. - uPhase)) * (.25 + .75 * smoothstep(0., .7, x)); }
  float h = 0., a = 1.; vec2 q = p * f * .62; vec2 drift = uSway * .35 * vec2(cos(uPhase), sin(uPhase));
  for (int i = 0; i < 3; i++) { float n = noise(q + drift + 7.3 * float(i)) * 2. - 1.; h += a * (1. - sqrt(n * n + .03 + .12 * (1. - uSharp)) * 1.7); a *= .34; q = q * spin(1.1) * 1.8 + drift * .5; } return h * .75;
}
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, e = vec2(.0035, 0.); vec4 plain = texture2D(uSource, vUv); float h = cloth(p), size = uDeep * uAmount;
  vec2 g = vec2(cloth(p + e) - cloth(p - e), cloth(p + e.yx) - cloth(p - e.yx)) / (2. * e.x) / uFolds; g /= 1. + .12 * length(g);
  vec2 q = fold((p - g * size * .075) / shape + .5); vec4 c = texture2D(uSource, q); vec3 around = texture2D(uSoft, q).rgb;
  vec3 n = normalize(vec3(-g * size * 1.1, 1.)), sun = normalize(vec3(-.5, .62, .75)); n = normalize(vec3(-g * size * 2.2, 1.)); float light = dot(n, sun) / sun.z, dark = smoothstep(-1.1, .8, h);
  vec3 half_ = normalize(sun + vec3(0., 0., 1.)); float th = dot(n, half_), sheen = pow(clamp(th, 0., 1.), 13.) + .4 * pow(clamp(dot(n, normalize(vec3(.6, -.3, .8))), 0., 1.), 10.), base = pow(half_.z, 13.) + .4 * pow(.77, 10.);
  float shade = mix(1., clamp(light, 0., 1.6) * mix(.25, 1.05, dark), uShade * min(size * 3., 1.)); vec3 col = c.rgb * shade;
  col += (around * 1.3 + around / max(max(around.r, max(around.g, around.b)), .12) * .3 + .05 * smoothstep(0., .1, max(around.r, max(around.g, around.b)))) * uSheen * max(sheen - base, 0.) * min(size * 3., 1.) * 2.2;
  gl_FragColor = vec4(col, max(c.a, clamp(max(col.r, max(col.g, col.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, soft = this.soften.draw('soft', .015, 360, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.cloth, { uSource: shot.source, uSoft: soft, uAspect: aspect, uAmount: Math.min(1, p.silkAmount), uForm: Math.round(p.silkForm ?? 0), uFolds: p.silkFolds ?? 4, uDeep: p.silkDepth ?? .5, uSharp: p.silkSharp ?? .5, uSheen: p.silkSheen ?? .5, uShade: p.silkShade ?? .7, uSway: p.silkSway ?? .5, uPhase: Math.round(p.silkRuns ?? 1) * phase }, this.target('cloth', width, height));
  }
}
