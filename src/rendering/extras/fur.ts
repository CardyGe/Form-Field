import type * as THREE from 'three';
import { ExtraPass, Slope, type Shot } from './base';

/** Fur: every strand is rooted in the picture and takes its colour there. Each place looks down through the coat, tips first, for the strand it meets. */
export class FurPass extends ExtraPass {
  private readonly slope = new Slope(f => this.program(f));
  private readonly coat = this.program(/* glsl */`
uniform sampler2D uSource, uSlope; uniform vec2 uWay; uniform float uAspect, uAmount, uLength, uFine, uBright, uComb, uWind, uGusts, uClump, uShine, uShade, uPhase, uPixel;
vec2 blow(vec2 p) {
  float a = dot(p, uWay), b = dot(p, vec2(-uWay.y, uWay.x)), g = sin(a * 5. - uPhase + 1.3 * sin(b * 4. + 1.)) + .5 * sin(a * 11. + b * 6. - uPhase * 2.);
  return uWay * (.55 + .45 * g * uGusts) + vec2(-uWay.y, uWay.x) * .35 * uGusts * sin(a * 7. - b * 5. - uPhase);
}
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape; vec4 plain = texture2D(uSource, vUv), c = plain; float tall = uLength * uAmount * .22, grid = 45. + uFine * uFine * 300., found = 0.; vec2 comb = texture2D(uSlope, vUv).gb;
  comb = comb / (length(comb) + 1.5) * uComb * 1.2; vec2 lean = (blow(p) * uWind + comb) * tall; float jog = hash(gl_FragCoord.xy);
  for (int i = 0; i < 40; i++) {
    float h = 1. - (float(i) + jog) / 40.; vec2 q = p - lean * (h * h * .7 + h * .3);
    // The roots stand in wandering rows, or the coat shows its grid.
    vec2 bunch = (hash2(floor(q * grid / 7.) + 91.) - .5) * uClump * 5. * h + (vec2(noise(q * grid * .31), noise(q * grid * .31 + 60.)) - .5) * 3.4, cell = floor(q * grid + bunch);
    vec2 r = hash2(cell), at = fract(q * grid + bunch) - .5 - (r - .5) * .7; vec2 root = (cell + .5 - bunch) / grid; vec4 s = texture2D(uSource, clamp(root / shape + .5, 0., 1.)); float v = value(s.rgb), up = mix(1., v, uBright) * (.55 + .45 * hash(cell + 47.));
    float thin = .7 * (1. - .72 * h / max(up, .01)); if (h > up || length(at) > thin) continue;
    float way = dot(normalize(lean + vec2(1e-5)), normalize(vec2(-.5, .8))), round_ = at.x / max(thin, .01) * .5 + .5; c = s; c.rgb *= mix(1., (.12 + 1.15 * pow(h / max(up, .05), 1.2)) * (.8 + .4 * r.y) * (.85 + .3 * round_), uShade);
    c.rgb += (s.rgb * .9 + .06 * v) * uShine * pow(clamp(h / max(up, .05), 0., 1.), 3.) * (.35 + .65 * max(way, 0.)) * r.x; found = 1.; break;
  }
  if (found < .5) c.rgb *= mix(1., .1, uShade);
  gl_FragColor = mix(plain, c, smoothstep(0., .25, uAmount));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, a = (p.furAngle ?? -60) * Math.PI / 180, slope = this.slope.draw(.02, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.coat, { uSource: shot.source, uSlope: slope, uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uAmount: Math.min(1, p.furAmount), uLength: p.furLength ?? .5, uFine: p.furFine ?? .5, uBright: p.furBright ?? .5, uComb: p.furComb ?? .5, uWind: p.furWind ?? .6, uGusts: p.furGusts ?? .5, uClump: p.furClump ?? .3, uShine: p.furShine ?? .4, uShade: p.furShade ?? .8, uPhase: Math.round(p.furRuns ?? 2) * phase, uPixel: 1 / height }, this.target('coat', width, height));
  }
}
