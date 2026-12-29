import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Blur: along a zoom, a turn or a line in two trips, so a long streak is still smooth; or soft all over, beside a sharp strip, or through frosted glass. */
export class DefocusPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly streak = this.program(/* glsl */`
uniform sampler2D uSource, uSharp; uniform vec2 uCentre, uWay; uniform float uAspect, uForm, uLong, uKeep, uLift, uStep;
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, d = p - uCentre; vec4 sum = vec4(0.); float weight = 0., open = uForm > 2.5 ? 1. : smoothstep(uKeep * .55, uKeep * .55 + .45, length(d) + .001 + step(uKeep, 0.)), much = uLong * (uStep < 1. ? 1. : open);
  for (int i = 0; i < 20; i++) {
    float k = (float(i) + .5) / 20. - .5, t = k * uStep * much; vec2 q = uForm < 1.5 ? uCentre + d * exp(t) : uForm < 2.5 ? uCentre + d * spin(t) : p + uWay * t;
    vec4 c = texture2D(uSource, fold(q / shape + .5)); float v = max(c.r, max(c.g, c.b)), w = (1. + uLift * 7. * v * v * v) * (uStep < 1. ? 1. - 2. * abs(k) : 1. - 1.6 * k * k); // The first trip's streaks fade into each other, so the second's copies never show.
    sum += c * w; weight += w;
  }
  // The first trip is as long everywhere, so the second never steps over a gap in it. Where the picture is kept sharp neither shows.
  gl_FragColor = uStep < 1. ? sum / weight : mix(texture2D(uSharp, vUv), sum / weight, smoothstep(0., .08, open));
}`);
  private readonly mixIn = this.program(/* glsl */`
uniform sampler2D uSource, uNear, uFar; uniform vec2 uCentre, uWay; uniform float uAspect, uAmount, uForm, uKeep, uLift;
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape; vec4 c = texture2D(uSource, vUv), near = texture2D(uNear, vUv), far = texture2D(uFar, vUv);
  if (uForm > 4.5) {
    // Grains of glass, each looking its own way.
    vec2 g = p * 240., i = floor(g); vec2 a = hash2(i) - .5, b = vec2(noise(p * 26.), noise(p * 26. + 40.)) - .5; vec4 sum = vec4(0.);
    for (int k = 0; k < 6; k++) { vec2 j = hash2(i + float(k) * 37. + 9.) - .5; sum += texture2D(uNear, fold(vUv + (j * .11 + a * .05 + b * .07) * uAmount / shape)); }
    c = mix(c, sum / 6. * (1. + (a.x + b.y) * .18 * uAmount) , min(uAmount * 5., 1.)); gl_FragColor = c; return;
  }
  float much = uForm < .5 ? uAmount : uAmount * smoothstep(uKeep * .3, uKeep * .3 + .38, abs(dot(p - uCentre, vec2(-uWay.y, uWay.x))));
  vec4 soft = mix(mix(c, near, smoothstep(0., .22, much)), far, smoothstep(.16, 1., much)); float v = max(soft.r, max(soft.g, soft.b));
  soft.rgb *= 1. + uLift * much * .9 * v; gl_FragColor = soft;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, form = Math.round(p.defocusForm ?? 1), amount = Math.min(1, p.defocusAmount), a = (p.defocusAngle ?? 0) * Math.PI / 180, turn = Math.round(p.defocusTurns ?? 1) * phase, sway = (p.defocusSway ?? 0) * .35;
    const common = { uCentre: [((p.defocusX ?? 0) + Math.cos(turn) * sway) * aspect, (p.defocusY ?? 0) + Math.sin(turn) * sway], uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uForm: form, uKeep: p.defocusKeep ?? 0 };
    if (form > 0 && form < 4) {
      const long = amount ** 1.5 * [0, 1.3, 1.5, .8][form], lift = p.defocusLift ?? 0;
      const first = this.run(shot, this.streak, { ...common, uSource: shot.source, uSharp: shot.source, uLong: long, uLift: lift, uStep: 2 / 20 }, this.target('first', width, height));
      return this.run(shot, this.streak, { ...common, uSource: first, uSharp: shot.source, uLong: long, uLift: lift, uStep: 1 }, this.target('second', width, height));
    }
    const near = this.soften.draw('near', .0012 + .006 * amount, 540, shot.source, aspect, this.into, this.with(shot)), far = this.soften.draw('far', .004 + .055 * amount * amount, 360, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.mixIn, { ...common, uSource: shot.source, uNear: near, uFar: far, uAmount: amount, uLift: p.defocusLift ?? 0 }, this.target('mixed', width, height));
  }
}
