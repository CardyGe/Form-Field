import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Circuit bend: the picture as an old console holds it, in small tiles of a few colours, with its memory wired wrong. */
export class CircuitPass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly bend = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform float uAspect, uAmount, uLines, uSwap, uWires, uScroll, uColours, uCycle, uRepeat, uGrid, uSeed, uTurn, uPixel, uStep;
vec3 crush(vec3 c, vec2 dot_) { float n = max(uColours - 1., 1.); mat2 b = mat2(0., .5, .75, .25); float d = b[int(mod(dot_.x, 2.))][int(mod(dot_.y, 2.))] - .375; c = sqrt(max(c, 0.)); c = floor(c * n + .5 + d * .8) / n; return c * c; }
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 size = vec2(floor(uLines * uAspect / 8. + .5) * 8., uLines), dot_ = floor(vUv * size), tile = floor(dot_ / 8.), in_ = dot_ - tile * 8., many = size / 8.;
  // A few regions of the screen go wrong together, each in its own way, as memory pages would.
  float page = floor(tile.y / 2.) + floor(tile.x / 6.) * 31.; vec2 h = hash2(vec2(page, uSeed)); float bad = step(h.x, uSwap), wire = floor(h.y * uWires * 3.99 + .01), lone = step(hash(tile + uSeed * 19.), uSwap * uSwap * .35);
  vec2 t = tile; if (bad > .5) { int x = int(t.x), y = int(t.y), mask = int(1. + floor(hash(vec2(page, uSeed + 3.)) * 7.)) << int(wire); t = vec2(float(x ^ mask), float(y ^ (mask >> 1))); if (h.y > .7) t = floor(t / (1. + wire)) * (1. + wire); }
  if (lone > .5) t = floor(hash2(tile + uSeed * 7.) * many);
  float line = floor(dot_.y / 8.), slide = floor((hash(vec2(floor(line / 3.), 5.)) - .5) * 2. * uScroll * 5. + .5) * uTurn * many.x; t.x += floor(slide); in_.x += floor(fract(slide) * 8.); if (in_.x > 7.) { in_.x -= 8.; t.x += 1.; }
  if (bad > .5 && hash(vec2(page, uSeed + 11.)) < uRepeat) in_ = vec2(in_.x, floor(hash(vec2(page, 2.)) * 8.)); else if (bad > .5 && h.y < .25) in_ = 7. - in_;
  vec2 q = (mod(t, many) * 8. + in_ + .5) / size; vec4 c = textureLod(uMip, q, max(log2(1. / (uLines * uPixel)) - .5, 0.)); vec3 col = crush(c.rgb, dot_);
  // Wrong palette: the channels change places, and step on through the loop.
  float turn = floor(hash(vec2(page, uSeed + 23.)) * 5.99); if ((bad > .5 || lone > .5) && hash(vec2(page, 41. + uSeed)) < uCycle) { turn = mod(turn + uStep, 6.); vec3 k = col; col = turn < 1. ? k.gbr : turn < 2. ? k.brg : turn < 3. ? k.grb : turn < 4. ? (max(k.r, max(k.g, k.b)) - k) : turn < 5. ? k.rrb : k.bgg; }
  vec2 f = fract(vUv * size); float px = 1. / (uLines * uPixel); vec2 e = min(f, 1. - f) * px; col *= 1. - uGrid * .55 * (1. - smoothstep(.0, 1.2, min(e.x, e.y))) * smoothstep(2., 4., px); vec2 te = min(mod(dot_, 8.), 7. - mod(dot_, 8.)); col *= 1. + uGrid * .12 * step(min(te.x, te.y), .5);
  gl_FragColor = mix(plain, vec4(col, max(c.a, clamp(max(col.r, max(col.g, col.b)), 0., 1.))), uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, turn = (((phase / (Math.PI * 2)) % 1) + 1) % 1, deals = Math.round(p.circuitDeals ?? 8), deal = Math.floor(turn * deals + 1e-6), mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    return this.run(shot, this.bend, { uSource: shot.source, uMip: mip, uAspect: width / height, uAmount: Math.min(1, p.circuitAmount), uLines: Math.round((p.circuitLines ?? 224) / 8) * 8, uSwap: p.circuitSwap ?? .4, uWires: p.circuitWires ?? .5, uScroll: p.circuitScroll ?? 0, uColours: Math.round(p.circuitColours ?? 5), uCycle: p.circuitCycle ?? .5, uRepeat: p.circuitRepeat ?? .4, uGrid: p.circuitGrid ?? .3, uSeed: deal + 1, uStep: Math.floor(turn * deals * 4 + 1e-6) % 6, uTurn: turn, uPixel: 1 / height }, this.target('bent', width, height));
  }
}
