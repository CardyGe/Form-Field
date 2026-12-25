import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Bokeh: the picture falls out of focus, and wherever it is bright a light hangs in front of it, opened into the shape of the lens. */
export class BokehPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly lights = this.program(/* glsl */`
uniform sampler2D uSource, uSoft, uNear; uniform float uAspect, uAmount, uShape, uMany, uSize, uFrom, uLight, uRing, uTurn, uDrift, uPhase, uBlur, uTwinkle, uPixel;
// How far the edge of the lens lies from its middle, that way: 1 at its furthest.
float opening(float a) {
  if (uShape < .5) return 1.;
  if (uShape < 1.5) return .866 / cos(mod(a + .5236, 1.0472) - .5236);
  if (uShape < 2.5) return .5 / cos(mod(a + 1.5708 + 1.0472, 2.0944) - 1.0472);
  if (uShape < 3.5) { float k = abs(mod(a - 1.5708 + .62832, 1.25664) - .62832); return .2245 / sin(k + .3142) * 1.376; }
  float x = abs(mod(a + 1.5708, TAU) - 3.14159) / 3.14159;
  return (13. * x - 22. * x * x + 10. * x * x * x) / (6. - 5. * x) * .92 + .06;
}
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec3 light = vec3(0.);
  for (int n = 0; n < 3; n++) {
    float k = float(n), grid = uMany * (n == 0 ? .55 : n == 1 ? .85 : 1.4); mat2 way = spin(k * 1.1 + .3);
    vec2 g = way * p * grid, cell = floor(g);
    // No light on this sheet opens wider, so most are passed over before the picture is read.
    float reach = uSize * .95 * sqrt(uAmount) * .84 + uPixel * grid * 1.5;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 i = cell + vec2(float(x), float(y)), a = hash2(i + k * 57.), b = hash2(i + k * 57. + 500.);
      vec2 mid = i + .5 + (a - .5) * .5 + uDrift * .22 * vec2(cos(uPhase + b.x * TAU), sin(uPhase * (b.y > .5 ? 1. : -1.) + a.x * TAU));
      vec2 at = mid / grid * way / vec2(uAspect, 1.) + .5;
      vec2 d = g - mid; if (dot(d, d) > reach * reach) continue;
      if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) continue;
      vec4 c = texture2D(uNear, at); float v = value(c.rgb), on = smoothstep(uFrom, uFrom + .25, v); if (on <= 0.) continue;
      float r = uSize * (.45 + .5 * b.y) * (.55 + .45 * v) * sqrt(uAmount) * .84;
      float turn = uTurn - k * 1.1 - .3, l = length(d) / max(r * opening(atan(d.y, d.x) + turn), 1e-4), soft = uPixel * grid / max(r, 1e-3) * 1.5;
      float body = smoothstep(1. + soft, 1. - soft, l) * mix(1., .3 + 1.5 * smoothstep(.72, .97, l), uRing);
      float blink = 1. - uTwinkle * (.5 + .5 * sin(uPhase * floor(2. + b.x * 5.) + a.y * TAU));
      light += c.rgb / max(max(c.r, max(c.g, c.b)), .05) * v * body * on * blink;
    }
  }
  light *= uLight * 1.1 * min(uAmount * 3., 1.);
  float blur = min(uBlur * uAmount * 8., 1.); vec4 c = mix(texture2D(uSource, vUv), texture2D(uSoft, vUv), blur);
  c.rgb *= 1. - .5 * min(uLight, 1.) * uAmount;
  gl_FragColor = vec4(c.rgb + light, max(c.a, min(max(light.r, max(light.g, light.b)), 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.bokehAmount), blur = p.bokehBlur ?? .5;
    const soft = this.soften.draw('soft', .0015 + .035 * (blur * amount) ** 1.5, 360, shot.source, aspect, this.into, this.with(shot));
    const near = this.soften.draw('near', .006, 270, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.lights, { uSource: shot.source, uSoft: soft, uNear: near, uAspect: aspect, uAmount: amount, uShape: Math.round(p.bokehShape ?? 0), uMany: p.bokehMany ?? 9, uSize: p.bokehSize ?? .7, uFrom: p.bokehFrom ?? .4, uLight: p.bokehLight ?? .7, uRing: p.bokehRing ?? 0,
      uTurn: (p.bokehTurn ?? 0) * Math.PI / 180, uDrift: p.bokehDrift ?? 0, uPhase: Math.round(p.bokehTurns ?? 1) * phase, uBlur: blur, uTwinkle: p.bokehTwinkle ?? 0, uPixel: 1 / height }, this.target('laid', width, height));
  }
}
