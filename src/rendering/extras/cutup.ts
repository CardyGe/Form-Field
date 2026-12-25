import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

/** Cut-up: halves the frame again and again, by chance and by how much is going on there, and gives every panel its own view of the picture. */
export class CutupPass extends ExtraPass {
  // 512 on a side, so each smaller copy of it holds exactly one panel's average in every pixel.
  private readonly busy = this.program(/* glsl */`
uniform sampler2D uSource;
void main() {
  float v = value(texture2D(uSource, vUv).rgb), x = value(texture2D(uSource, vUv + vec2(1.5 / 512., 0.)).rgb), y = value(texture2D(uSource, vUv + vec2(0., 1.5 / 512.)).rgb);
  gl_FragColor = vec4(texture2D(uSource, vUv).rgb, abs(x - v) + abs(y - v));
}`);
  private readonly cut = this.program(/* glsl */`
uniform sampler2D uSource, uBusyMap; uniform vec2 uFrame;
uniform float uAmount, uInside, uLevels, uBusy, uFollow, uZoom, uLine, uLight, uInvert, uCuts, uTime, uSeed;
void main() {
  vec2 lo = vec2(0.), size = vec2(1.), id = vec2(uSeed, 3.); float turn = 0.;
  for (int n = 0; n < 6; n++) {
    if (float(n) >= uLevels) break;
    vec2 mid = lo + size * .5, r = hash2(id + turn * 13.);
    float level = 9. + log2(max(size.x, size.y)), much = smoothstep(.004, .06, textureLod(uBusyMap, mid, level).a);
    if (n > 0 && r.x > mix(uBusy, much * (.35 + uBusy), uFollow)) break;
    // Most cuts quarter a panel; some only halve it.
    vec2 at = step(mid, vUv), both = n == 0 || r.y < .5 ? vec2(1.) : r.y < .75 ? vec2(1., 0.) : vec2(0., 1.);
    size *= mix(vec2(1.), vec2(.5), both); lo += at * size * both;
    id = id * 2. + at * both + both * 5. + 11. * float(n + 1);
    // Every panel is cut anew the same number of times a loop, but at its own moment.
    if (n < 2 && uCuts > .5) turn = mod(floor(uTime * uCuts + hash(id + 401.)), uCuts) + 1.;
  }
  id += turn * 29.;
  vec2 mid = lo + size * .5, l = (vUv - lo) / size, a = hash2(id + 5.), b = hash2(id + 71.), c2 = hash2(id + 133.);
  float inside = uInside > 3.5 ? (a.x < .5 ? 0. : a.x < .72 ? 1. : a.x < .92 ? 2. : 3.) : uInside;
  vec2 to = vUv, wander = (b - .5) * .5;
  if (inside < .5) to = mid + wander * uZoom + (vUv - mid) * mix(1., .16 + .3 * c2.x, uZoom);
  else if (inside < 1.5) to = .5 + (l - .5) * size / max(size.x, size.y);
  else if (inside < 2.5) to = mid + (vUv - mid) * mix(vec2(1.), vec2(-1.), step(vec2(.5), b)) * (b.x < .5 && b.y < .5 ? vec2(-1., 1.) : vec2(1.)) + wander * .5 * uZoom;
  vec4 c = texture2D(uSource, fold(mix(vUv, to, uAmount * uAmount * (3. - 2. * uAmount))));
  if (inside > 2.5) { vec4 flat_ = textureLod(uBusyMap, mid, 9. + log2(max(size.x, size.y))); c = mix(c, vec4(flat_.rgb * 1.4, clamp(max(flat_.r, max(flat_.g, flat_.b)) * 6., 0., 1.)), uAmount); }
  if (c2.y < uInvert) c.rgb = mix(c.rgb, max(c.r, max(c.g, c.b)) + min(c.r, min(c.g, c.b)) - c.rgb, uAmount);
  vec2 edge = min(vUv - lo, lo + size - vUv) * uFrame; float line = 1. - smoothstep(uLine * .5 - .5, uLine * .5 + .5, min(edge.x, edge.y));
  line *= step(.01, uLine);
  gl_FragColor = mix(c, vec4(vec3(uLight), uLight) * c.a, line);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, amount = Math.min(1, p.cutupAmount), scale = height / 1080;
    const map = this.run(shot, this.busy, { uSource: shot.source }, this.target('busy', 512, 512, 'mipmaps'));
    return this.run(shot, this.cut, { uSource: shot.source, uBusyMap: map, uFrame: [width / scale, 1080], uAmount: amount, uInside: Math.round(p.cutupInside ?? 4), uLevels: Math.round(p.cutupLevels ?? 4), uBusy: p.cutupBusy ?? .6, uFollow: p.cutupFollow ?? 0,
      uZoom: p.cutupZoom ?? .5, uLine: (p.cutupLine ?? 0) * Math.min(1, amount * 4), uLight: p.cutupLight ?? 0, uInvert: p.cutupInvert ?? 0, uCuts: Math.round(p.cutupCuts ?? 0), uTime: (phase / (Math.PI * 2) % 1 + 1) % 1, uSeed: Math.floor((p.seed ?? 0) % 997) }, this.target('cut', width, height));
  }
}
