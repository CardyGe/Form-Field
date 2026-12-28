import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Wobbulator: a television tube with coils and magnets held to it. The lines it draws are pushed about, and where they crowd together the glass burns brighter. */
export class WobbPass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly tube = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform float uAspect, uAmount, uForm, uForce, uWaves, uLines, uWidth, uPile, uSplit, uColour, uGlow, uPicture, uPhase, uPixel, uSpot;
// Where on the tube the beam was sent that ended up here.
vec2 sent(vec2 p) {
  float k = uWaves * 2.2;
  if (uForm < .5) return p + uForce * vec2(.2 * sin(p.y * k + uPhase) + .09 * sin(p.y * k * 2.3 - uPhase * 2.), .1 * sin(p.x * k * .7 - uPhase));
  if (uForm < 1.5) { vec2 q = p; for (int i = 0; i < 3; i++) { float n = float(i), a = uPhase * (i == 1 ? -1. : 1.) + n * 2.1; vec2 c = vec2(cos(a) * uAspect * .3, sin(a * (i == 2 ? 2. : 1.)) * .3), d = p - c; float r2 = dot(d, d) + .02; q += (i == 1 ? -1. : 1.) * uForce * .045 * (vec2(-d.y, d.x) * 1.4 + d) / r2 * exp(-r2 * 2.); } return q; }
  if (uForm < 2.5) { float r = length(p), a = uForce * (1.6 * exp(-r * 1.8) * sin(uPhase) + .7 * sin(r * k - uPhase)); return p * spin(a) * (1. + uForce * .25 * sin(r * k * 1.3 - uPhase)); }
  float fold_ = p.y + uForce * .33 * sin(p.x * k * .5 + uPhase) * cos(p.y * 2.2) + uForce * .12 * sin(p.x * k * 1.4 - uPhase * 2. + p.y * 3.); return vec2(p.x + uForce * .1 * sin(p.y * k - uPhase), fold_);
}
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, e = vec2(.002, 0.); vec2 q = sent(p), dx = (sent(p + e) - q) / e.x, dy = (sent(p + e.yx) - q) / e.x; float crowd = abs(dx.x * dy.y - dx.y * dy.x);
  float bright = mix(1., clamp(crowd, .12, 3.2), uPile); vec3 sum = vec3(0.); float solid = 0.;
  for (int c = 0; c < 3; c++) {
    vec2 s = c == 1 || uSplit <= 0. ? q : mix(p, q, 1. + (c == 0 ? 1. : -1.) * uSplit * .22); vec2 u = s / shape + .5; float in_ = smoothstep(0., .004, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y))); float line = (u.y * uLines), row = floor(line) + .5;
    // The beam is as wide as its line is bright. Where the lines are finer than the pixels only their light is left.
    vec4 t = textureLod(uMip, vec2(u.x, mix(row / uLines, u.y, smoothstep(.35, .9, fwidth(line)))), max(log2(.7 / uLines / uPixel), 0.)); float v = value(t.rgb), w = fwidth(line), beam = (.12 + .5 * uWidth) * (.35 + .65 * v), d = abs(line - row), on = mix(smoothstep(beam + w * .7, beam - w * .7, d) / (.45 + beam), 1., smoothstep(.35, .9, w)) + uGlow * .3 * exp(-d * 3.5);
    vec3 col = mix(vec3(max(t.r, max(t.g, t.b))) * vec3(.62, 1., .8), t.rgb, uColour) * on * in_ * bright; sum[c] = col[c]; solid = max(solid, t.a * in_ * min(on, 1.));
  }
  float top = max(sum.r, max(sum.g, sum.b)); sum += sum * uSpot * smoothstep(1.2, 3., crowd) * .8; sum /= 1. + max(top - .8, 0.) * .4; vec4 all = vec4(sum + plain.rgb * uPicture * .6, max(solid, plain.a * uPicture)); gl_FragColor = mix(plain, all, smoothstep(0., .35, uAmount));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, amount = Math.min(1, p.wobbAmount), mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    return this.run(shot, this.tube, { uSource: shot.source, uMip: mip, uAspect: width / height, uAmount: amount, uForm: Math.round(p.wobbForm ?? 0), uForce: (p.wobbForce ?? .5) * amount * 1.4, uWaves: p.wobbWaves ?? 3, uLines: Math.round(p.wobbLines ?? 110), uWidth: p.wobbWidth ?? .5, uPile: p.wobbPile ?? .7, uSpot: p.wobbPile ?? .7, uSplit: p.wobbSplit ?? .2, uColour: p.wobbColour ?? 1, uGlow: p.wobbGlow ?? .4, uPicture: p.wobbPicture ?? 0, uPhase: Math.round(p.wobbRuns ?? 1) * phase, uPixel: 1 / height }, this.target('tube', width, height));
  }
}
