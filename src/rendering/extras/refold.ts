import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

/** Fractal mirror: fold the plane, move, turn, shrink, and fold again. What is left of every place looks into the picture. */
export class RefoldPass extends ExtraPass {
  private readonly folds = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uShift; uniform float uAspect, uAmount, uForm, uDepth, uAngle, uGrow, uZoom, uLine, uShade, uTurn, uPixel;
void main() {
  vec2 shape = vec2(uAspect, 1.); vec4 sum = vec4(0.); float whole = uAmount * uAmount * (3. - 2. * uAmount);
  for (int s = 0; s < 4; s++) {
    vec2 at = vUv + (vec2(s == 0 || s == 3 ? -.25 : .25, s < 2 ? -.25 : .25) + vec2(.12, -.12) * float(s % 2)) * uPixel / shape, p = (at - .5) * shape / uZoom * spin(uTurn) * 2.; float grown = 1., crease = 9., facet = 0.;
    for (int i = 0; i < 8; i++) {
      if (float(i) >= uDepth) break;
      if (uForm < .5) { crease = min(crease, min(abs(p.x), abs(p.y)) / grown); facet += step(p.x, 0.) + step(p.y, 0.); p = abs(p); }
      else if (uForm < 2.5) {
        // Three or six mirrors through the middle.
        crease = min(crease, abs(p.x) / grown); facet += step(p.x, 0.); p.x = abs(p.x); vec2 n = uForm < 1.5 ? vec2(-.5, .8660254) : vec2(-.8660254, .5);
        for (int k = 0; k < 2; k++) { float d = dot(p, n); crease = min(crease, abs(d) / grown); facet += step(0., d); p -= 2. * max(d, 0.) * n; crease = min(crease, abs(p.x) / grown); facet += step(p.x, 0.); p.x = abs(p.x); }
        p = -p.yx; p.x = abs(p.x);
      } else { crease = min(crease, abs(p.x) / grown); facet += step(p.x, 0.); p.x = abs(p.x); p *= spin(.7); }
      p -= uShift; p *= uGrow; grown *= uGrow; p *= spin(uAngle);
    }
    vec2 to = p / (2. * sqrt(grown)) / shape + .5; vec4 c = texture2D(uSource, fold(mix(at, to, whole)));
    float even = mod(facet, 2.), line = smoothstep(.0075, .001, crease * uZoom) + .3 * exp(-crease * uZoom * 34.);
    c.rgb *= 1. - uShade * whole * .75 * even; float top = max(c.r, max(c.g, c.b)); c.rgb += (c.rgb / max(top, .1) * .8 + .15) * c.a * line * uLine * whole * (1. - .6 * min(top, 1.));
    sum += c * .25;
  }
  gl_FragColor = sum;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, sway = (p.refoldSway ?? 0) * Math.sin(Math.round(p.refoldSways ?? 1) * phase), beside = (p.refoldSway ?? 0) * Math.cos(Math.round(p.refoldSways ?? 1) * phase), shift = p.refoldShift ?? .55;
    return this.run(shot, this.folds, { uSource: shot.source, uShift: [shift * (1 + beside * .3), shift * (.45 + beside * .25)], uAspect: width / height, uAmount: Math.min(1, p.refoldAmount), uForm: Math.round(p.refoldForm ?? 0), uDepth: Math.round(p.refoldDepth ?? 4), uAngle: (p.refoldTurn ?? 28) * Math.PI / 180 + sway * .7,
      uGrow: p.refoldGrow ?? 1.35, uZoom: p.refoldZoom ?? 1.2, uLine: p.refoldLine ?? 0, uShade: p.refoldShade ?? 0, uTurn: Math.round(p.refoldTurns ?? 0) * phase, uPixel: 1 / height }, this.target('folded', width, height));
  }
}
