import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

/** Pixel stretch: beyond a line every place shows the colour at the line, so the picture runs out in ribbons, which then bend like cloth. */
export class SmearPass extends ExtraPass {
  private readonly pull = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uWay; uniform float uAspect, uAmount, uForm, uAt, uWave, uScale, uTwist, uSheen, uFade, uRun, uPixel;
float bend(float far, float t) { return (sin(far * uScale * 5. - uRun + t * 2.1) + .45 * sin(far * uScale * 8.3 - uRun * 2. - t * 4.7 + 1.3) + .22 * sin(far * uScale * 15. - uRun * 3. + t * 9. + 4.)) * .6; }
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, side = vec2(-uWay.y, uWay.x); float s = dot(p, uWay), t = dot(p, side), r = length(p), a = atan(p.y, p.x), far, from = uAt, lie, light = 0.;
  if (uForm < .5) far = s - (uAt * 2. - 1.) * .5 * (abs(uWay.x) * uAspect + abs(uWay.y)); else if (uForm < 1.5) far = abs(s) - uAt * .5 * (abs(uWay.x) * uAspect + abs(uWay.y));
  else if (uForm < 2.5) far = r - uAt * .5; else far = uAt * .75 - r;
  vec4 plain = texture2D(uSource, vUv); if (far <= 0.) { gl_FragColor = plain; return; }
  // The bend grows with the way from the line, so the ribbons leave the picture without a step.
  float ramp = far * far / (far + .22) * uWave * .9, e = .004; bool round_ = uForm > 1.5; float along = round_ ? a : t;
  float w = bend(far, round_ ? sin(a) * 1.5 : t), push = ramp * w;
  light = ramp * (bend(far, (round_ ? sin(a + e) * 1.5 : t + e)) - w) / e + ramp * (bend(far + e, round_ ? sin(a) * 1.5 : t) - w) / e;
  float keep = 1. - uAmount, open = exp(-uTwist * far * 1.6); vec4 sum = vec4(0.);
  for (int i = 0; i < 5; i++) {
    float off = (float(i) - 2.) * uPixel * .7; vec2 q;
    if (round_) { float edge = uForm < 2.5 ? r - far * uAmount : r + far * uAmount, b = a + (push * 1.4 + uTwist * far * 2.) * uAmount + off / max(edge, .05); q = vec2(cos(b), sin(b)) * edge; }
    else q = uWay * (s - sign(uForm < .5 ? 1. : s) * far * uAmount) + side * (mix(t, t * open, uAmount) + push * uAmount + off);
    sum += texture2D(uSource, fold(q / shape + .5)) * .2;
  }
  vec4 c = sum; float lit = clamp(light * 1.6, -1., 1.); c.rgb *= 1. + uSheen * uAmount * lit * .75; c.rgb += c.rgb * uSheen * uAmount * pow(max(lit, 0.), 4.) * 1.2;
  c.rgb *= 1. - uFade * uAmount * smoothstep(0., 1.1, far); c.rgb *= 1. - .3 * uAmount * uSheen * exp(-far * 60.);
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, a = (p.smearAngle ?? 0) * Math.PI / 180, sway = (p.smearSway ?? 0) * .3 * Math.sin(Math.round(p.smearSways ?? 1) * phase);
    return this.run(shot, this.pull, { uSource: shot.source, uWay: [Math.cos(a), Math.sin(a)], uAspect: width / height, uAmount: Math.min(1, p.smearAmount) ** 1.4, uForm: Math.round(p.smearForm ?? 1), uAt: Math.min(1, Math.max(0, (p.smearAt ?? .35) + sway)), uWave: p.smearWave ?? 0, uScale: p.smearScale ?? 1.6, uTwist: p.smearTwist ?? 0,
      uSheen: p.smearSheen ?? 0, uFade: p.smearFade ?? 0, uRun: Math.round(p.smearRuns ?? 1) * phase, uPixel: 1 / height }, this.target('pulled', width, height));
  }
}
