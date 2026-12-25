import type * as THREE from 'three';
import { beatAt } from '../extras';
import { ExtraPass, type Shot } from './base';

/** Shatter: every shard keeps its place on the glass and shows the picture moved, turned and tilted, so there are never holes to fill. */
export class ShatterPass extends ExtraPass {
  private readonly glass = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uCentre, uSun;
uniform float uAspect, uAmount, uForm, uCount, uSpread, uTumble, uSplit, uEdge, uGlint, uGap, uBeat, uHits, uReturn, uDrift, uPhase, uPixel;
const float BEND = 1.8;
// Shards round a hit are laid out in a stretched space, small by the middle, and measured in the real one, so their edges stay straight.
vec2 lay(vec2 p) {
  if (uForm < .5) return p * uCount;
  if (uForm < 1.5) return p * uCount * pow(max(length(p), 1e-4), 1. / BEND - 1.);
  return spin(.5) * p * vec2(uCount * 2.6, uCount * .4);
}
vec2 unlay(vec2 s) {
  if (uForm > 1.5) return s;
  if (uForm < .5) return s / uCount;
  return s * pow(max(length(s), 1e-4), BEND - 1.) * pow(uCount, -BEND);
}
vec2 wide() { return vec2(uCount * 2.6, uCount * .4); }
vec2 seed(vec2 i) { return i + .5 + (hash2(i) - .5) * .92; }
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape - uCentre, s = lay(p), cell = floor(s);
  float near = 1e9; vec2 own = vec2(0.), mid = vec2(0.), real = p;
  // Slivers are even shards of a squeezed space, measured there.
  if (uForm > 1.5) p = s;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 i = cell + vec2(float(x), float(y)), q = unlay(seed(i)); float d = dot(p - q, p - q);
    if (d < near) { near = d; own = i; mid = q; }
  }
  float edge = 1e9; vec2 side = vec2(0.);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 i = own + vec2(float(x), float(y)); if (x == 0 && y == 0) continue;
    vec2 q = unlay(seed(i)), away = q - mid; float len = max(length(away), 1e-5), d = dot((q + mid) * .5 - p, away / len);
    if (d < edge) { edge = d; side = away / len; }
  }
  if (uForm > 1.5) { edge *= length(side / wide()); side = normalize(side * wide() * spin(.5)); mid = mid / wide() * spin(.5); p = real; }
  vec2 a = hash2(own + 31.), b = hash2(own + 87.); float far = length(mid);
  // The break runs outward from the hit, then every shard falls back into place.
  float at = fract(uBeat - far * .12 * step(.5, uHits)), burst = (1. - exp(-at * 28.)) * pow(1. - at, 2.2);
  float force = uAmount * (uHits > .5 ? mix(1. - uReturn, 1., burst) : 1.);
  vec2 float_ = vec2(sin(uPhase + a.x * TAU), cos(uPhase + a.y * TAU)) * uDrift;
  vec2 tilt = ((a - .5) * 2.4 + float_ * .7) * force;
  float turn = ((b.x - .5) * 2.2 + float_.x * .25) * uTumble * force, grow = 1. / (1. + force * uSpread * (.15 + b.y * .9));
  vec2 fly = (mid / max(far, .05) * (.08 + .34 * a.x) + (b - .5) * .3) * force * uSpread;
  vec2 q = spin(turn) * (p - mid) * grow + mid - fly + tilt * .05 * uSpread + uCentre;
  vec2 fan = (tilt * .035 + side * .01 * force) * uSplit;
  vec2 g = fold((q - fan) / shape + .5), k = fold(q / shape + .5), m = fold((q + fan) / shape + .5);
  vec4 c = texture2D(uSource, k); c.r = texture2D(uSource, g).r; c.b = texture2D(uSource, m).b;
  vec3 normal = normalize(vec3(tilt * .55, 1.));
  float lit = 1. + dot(tilt, uSun) * .8 * min(uGlint * 2., 1.), flash = pow(max(dot(normal, normalize(vec3(uSun * .6, 1.))), 0.), 60.) * min(force * 3., 1.) * uGlint;
  c.rgb = c.rgb * max(lit, .06) + (c.rgb * .9 + .1 * c.a) * flash;
  float wide = (.0035 + .006 * a.y) * min(force * 4., 1.), rim = (1. - smoothstep(wide * .25, wide + uPixel, edge)) * min(force * 4., 1.);
  float caught = pow(max(dot(side, uSun), 0.), 2.) + .22;
  c.rgb += (c.rgb * 1.6 + .5 * c.a) * rim * caught * uEdge;
  c *= smoothstep(-uPixel * .5, uPixel, edge - uGap * .02 * force * (.4 + b.y));
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, hits = Math.round(p.shatterHits ?? 0), sun = phase + 2.2;
    return this.run(shot, this.glass, { uSource: shot.source, uCentre: [(p.shatterX ?? 0) * width / height, p.shatterY ?? 0], uSun: [Math.cos(sun), Math.sin(sun)], uAspect: width / height, uAmount: Math.min(1, p.shatterAmount), uForm: Math.round(p.shatterForm ?? 0),
      uCount: (p.shatterCount ?? 6) * (Math.round(p.shatterForm ?? 0) === 1 ? .8 : 1), uSpread: p.shatterSpread ?? .5, uTumble: p.shatterTumble ?? 0, uSplit: p.shatterSplit ?? 0, uEdge: p.shatterEdge ?? 0, uGlint: p.shatterGlint ?? 0, uGap: p.shatterGap ?? 0,
      uBeat: hits > 0 ? beatAt(hits, phase).at : 0, uHits: hits, uReturn: p.shatterReturn ?? 0, uDrift: p.shatterDrift ?? 0, uPhase: phase, uPixel: 1 / height }, this.target('glass', width, height));
  }
}
