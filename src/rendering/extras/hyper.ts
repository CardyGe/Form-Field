import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Infinite tiles: the hyperbolic plane in a disc. A place outside the middle tile is mirrored in the tile's edges until it lands inside. */
export class HyperPass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly tile = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform vec2 uDrift, uEdge; uniform float uAspect, uAmount, uForm, uSides, uSize, uZoom, uTurn, uSpin, uLine, uFlip, uFade, uFar, uPixel;
vec2 over(vec2 a, vec2 b) { return vec2(dot(a, b), a.y * b.x - a.x * b.y) / dot(b, b); }
vec2 times(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, z; float rim = 1.;
  if (uForm < 1.5) { z = p / uFar * spin(uSpin); float r = length(z); rim = smoothstep(1., 1. - 2. * uPixel / uFar, r); if (r >= .9995) z *= .9995 / r; }
  else { vec2 w = vec2(p.x, max(p.y + .5, .0004)) * 2.6; z = over(w - vec2(0., 1.), w + vec2(0., 1.)); }
  float out_ = min(dot(z, z), .99999), flips = 0., edge = 0.;
  // A walk through this world: it carries every tile to where another was.
  z = over(z - uDrift, vec2(1., 0.) - times(vec2(uDrift.x, -uDrift.y), z));
  float sector = TAU / uSides;
  for (int i = 0; i < 48; i++) {
    float turn = floor(atan(z.y, z.x) / sector + .5) * sector; mat2 to = spin(turn); vec2 q = z * mat2(cos(turn), sin(turn), -sin(turn), cos(turn)); q = vec2(dot(z, vec2(cos(turn), sin(turn))), dot(z, vec2(-sin(turn), cos(turn))));
    vec2 d = q - vec2(uEdge.x, 0.); float r2 = dot(d, d); edge = sqrt(r2) - uEdge.y; if (edge >= 0.) break;
    q = vec2(uEdge.x, 0.) + d * uEdge.y * uEdge.y / r2; z = q.x * vec2(cos(turn), sin(turn)) + q.y * vec2(-sin(turn), cos(turn)); flips += 1.;
  }
  vec2 seen = z / uSize * .5 * uZoom * spin(uTurn), uv = seen / shape + .5; vec2 dx = dFdx(uv), dy = dFdy(uv); float most = max(dot(dx, dx), dot(dy, dy)); if (most > .02) { dx *= .14 / sqrt(most); dy *= .14 / sqrt(most); }
  vec4 c = textureGrad(uMip, fold(uv), dx, dy), plain = texture2D(uSource, vUv); float wide = .02 / max(1. - dot(z, z), .2), soft = max(fwidth(edge), 1e-4);
  float line = smoothstep(wide * .5 + soft, wide * .5 - soft, edge) * clamp(wide / soft, 0., 1.) + .35 * exp(-edge * 16.);
  c.rgb *= 1. - uFlip * .7 * mod(flips, 2.); float top = max(c.r, max(c.g, c.b)); c.rgb += (c.rgb / max(top, .1) * .8 + .08 * c.a) * line * uLine * (1. - .5 * min(top, 1.));
  c.rgb *= 1. - uFade * smoothstep(.35, 1., out_); c = uForm < .5 ? c * rim + vec4(vec3(.9), 1.) * uLine * .25 * exp(-abs(length(p) - uFar) * 220.) : c;
  float whole = smoothstep(0., 1., uAmount); gl_FragColor = mix(plain, c, whole);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, sides = Math.round(p.hyperSides ?? 5), form = Math.round(p.hyperForm ?? 0), { sin, cos, tan, PI } = Math;
    // Too few to a corner and the tiles would lie flat or close into a ball.
    let meet = Math.round(p.hyperMeet ?? 4); while ((sides - 2) * (meet - 2) <= 4) meet++;
    const inner = Math.tanh(Math.acosh(cos(PI / meet) / sin(PI / sides)) / 2), size = Math.tanh(Math.acosh(1 / (tan(PI / sides) * tan(PI / meet))) / 2), t = Math.round(p.hyperDrifts ?? 1) * phase, drift = (p.hyperDrift ?? 0) * .62;
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    return this.run(shot, this.tile, { uSource: shot.source, uMip: mip, uDrift: [cos(t) * drift, sin(t) * drift], uEdge: [(1 + inner * inner) / (2 * inner), (1 - inner * inner) / (2 * inner)], uAspect: aspect, uAmount: Math.min(1, p.hyperAmount), uForm: form, uSides: sides, uSize: size, uZoom: p.hyperZoom ?? 1,
      uTurn: (p.hyperTurn ?? 0) * PI / 180, uSpin: Math.round(p.hyperTurns ?? 0) * phase, uLine: p.hyperLine ?? 0, uFlip: p.hyperFlip ?? 0, uFade: p.hyperFade ?? 0, uFar: form ? Math.hypot(aspect, 1) / 2 * 1.01 : .485, uPixel: 1 / height }, this.target('tiled', width, height));
  }
}
