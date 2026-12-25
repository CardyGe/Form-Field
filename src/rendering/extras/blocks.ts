import * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

const RADIANS = Math.PI / 180;

/** Blocks: the picture as an endless field of solid blocks, each as tall as it is bright. Every sight line walks the field cell by cell. */
export class BlocksPass extends ExtraPass {
  private readonly cell = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uGrid;
void main() {
  vec4 sum = vec4(0.); float weight = 0., a = 0.; vec2 at = floor(vUv * uGrid);
  for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) {
    vec4 c = texture2D(uSource, (at + (vec2(float(x), float(y)) + .5) / 6.) / uGrid); float w = .06 + value(c.rgb);
    sum += c * w; weight += w; a += c.a;
  }
  gl_FragColor = vec4(sum.rgb / weight, a / 36.);
}`);
  private readonly field = this.program(/* glsl */`
uniform sampler2D uSource, uCells;
uniform vec2 uGrid; uniform mat3 uEye;
uniform float uAspect, uTall, uGap, uForm, uFace, uBody, uFog, uVary, uWave, uWaved, uOn, uPixel;
const float FAR = 1.7;
vec4 cellOf(vec2 i) { vec2 m = mod(i, uGrid * 2.); return texelFetch(uCells, ivec2(mix(m, uGrid * 2. - 1. - m, step(uGrid, m))), 0); }
float tallOf(vec2 i, vec4 c, vec2 size) {
  float h = value(c.rgb);
  h += (hash(i + 7.) - .5) * uVary * (.25 + h);
  vec2 from = (i + .5 - uGrid * .5) * size;
  return max(h + uWave * (.5 + .5 * sin(length(from) * 16. - uWaved)) * .8, .02) * uTall;
}
vec4 look(vec2 at) {
  vec2 size = vec2(uAspect, 1.) / uGrid;
  vec3 from = uEye * vec3(0., 0., FAR), ray = uEye * vec3(at, -FAR);
  ray.z = min(ray.z, -1e-3);
  vec2 o = from.xy / size + uGrid * .5, d = ray.xy / size;
  d = mix(d, vec2(1e-5), lessThan(abs(d), vec2(1e-5)));
  float top = uTall * (1.12 + uVary + uWave * .8) + (uForm > 1.5 ? size.y : 0.), t = max((top - from.z) / ray.z, 0.), end = -from.z / ray.z;
  vec2 i = floor(o + d * t), way = sign(d), next = (i + max(way, 0.) - o) / d, hop = abs(1. / d);
  float reach = .5 - uGap * .5;
  vec3 sun = normalize(uEye * vec3(-.55, .6, .55));
  for (int n = 0; n < 90; n++) {
    float leave = min(min(next.x, next.y), end);
    vec4 c = cellOf(i); float h = tallOf(i, c, size); vec2 mid = i + .5;
    float hit = -1.; vec3 normal = vec3(0., 0., 1.);
    if (uForm < .5) {
      vec2 a = (mid - reach - o) / d, b = (mid + reach - o) / d, lo = min(a, b), hi = max(a, b);
      float in_ = max(lo.x, lo.y), out_ = min(hi.x, hi.y), cap = (h - from.z) / ray.z, first = max(in_, cap);
      if (first <= out_ && first <= end) { hit = first; if (in_ > cap) normal = lo.x > lo.y ? vec3(-way.x, 0., 0.) : vec3(0., -way.y, 0.); }
    } else if (uForm < 1.5) {
      vec2 k = o - mid; float A = dot(d, d), B = dot(k, d), D = B * B - A * (dot(k, k) - reach * reach);
      if (D > 0.) {
        float in_ = (-B - sqrt(D)) / A, out_ = (-B + sqrt(D)) / A, cap = (h - from.z) / ray.z, first = max(in_, cap);
        if (first <= out_ && first <= end) { hit = first; if (in_ > cap) normal = vec3(normalize(k + d * in_), 0.); }
      }
    } else {
      float r = reach * size.y; vec3 k = from - vec3((mid - uGrid * .5) * size, h); float A = dot(ray, ray), B = dot(k, ray), D = B * B - A * (dot(k, k) - r * r);
      if (D > 0.) { hit = (-B - sqrt(D)) / A; normal = (k + ray * hit) / r; if (hit < 0.) hit = -1.; }
    }
    if (hit >= 0.) {
      vec3 p = from + ray * hit; vec2 g = p.xy / size + uGrid * .5;
      bool face = normal.z > .99 && uForm < 1.5;
      vec3 own = face ? mix(c.rgb, texture2D(uSource, fold(g / uGrid)).rgb, uFace) : c.rgb;
      float lit = max(dot(normal, sun), 0.), deep = clamp(p.z / max(h, 1e-4), 0., 1.);
      vec3 stone = vec3(.5, .52, .56) * uBody * c.a * (.12 + .6 * lit);
      vec3 rgb;
      if (uForm > 1.5) {
        float shine = pow(max(dot(reflect(normalize(ray), normal), sun), 0.), 40.);
        rgb = (own + stone * .5) * (.18 + 1.15 * lit) + shine * (.1 * c.a + own) * 1.4;
      } else if (face) {
        vec2 q = abs(fract(g) - .5) / reach; float rim = uForm < .5 ? max(q.x, q.y) : length(q);
        rgb = own * mix(1., .85 + .5 * lit, uOn) + (stone + own * .6 * smoothstep(.8, .97, rim)) * uOn;
      } else rgb = (own * (.12 + .75 * lit) + stone) * (.12 + .88 * deep * deep);
      return vec4(rgb * mix(1., exp(-max(hit - .75, 0.) * 2.4), uFog * uOn), c.a);
    }
    if (leave >= end) return vec4(c.rgb * .05, c.a);
    if (next.x < next.y) { i.x += way.x; next.x += hop.x; } else { i.y += way.y; next.y += hop.y; }
  }
  return vec4(0., 0., 0., 1.);
}
void main() {
  vec2 at = (vUv - .5) * vec2(uAspect, 1.);
  vec4 seen = (look(at + vec2(.25, .1) * uPixel) + look(at - vec2(.25, .1) * uPixel)) * .5;
  // The field is still flat while it takes over from the picture.
  gl_FragColor = mix(texture2D(uSource, vUv), seen, uOn);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.blocksAmount), rows = Math.max(1, Math.round(p.blocksCount ?? 36)), grid = [Math.max(1, Math.round(rows * aspect)), rows];
    // Everything comes up from the flat picture: first the cells, then their height and the lean.
    const on = Math.min(1, amount * 6), rise = amount * amount * (3 - 2 * amount);
    const lean = (p.blocksTilt ?? 0) * RADIANS * rise, turn = ((p.blocksTurn ?? 0) + (p.blocksSway ?? 0) * Math.sin(Math.round(p.blocksTurns ?? 1) * phase)) * RADIANS * rise + Math.round(p.blocksSpins ?? 0) * phase * (amount > 0 ? 1 : 0);
    const eye = new THREE.Matrix4().makeRotationZ(turn).multiply(new THREE.Matrix4().makeRotationX(lean));
    const cells = this.run(shot, this.cell, { uSource: shot.source, uGrid: grid }, this.target('cells', grid[0], grid[1], 'nearest'));
    return this.run(shot, this.field, { uSource: shot.source, uCells: cells, uGrid: grid, uEye: new THREE.Matrix3().setFromMatrix4(eye), uAspect: aspect, uTall: (p.blocksHeight ?? .5) * .6 * rise, uGap: (p.blocksGap ?? 0) * on,
      uForm: Math.round(p.blocksForm ?? 0), uFace: 1 - (1 - (p.blocksFace ?? 0)) * on, uBody: p.blocksBody ?? 0, uFog: p.blocksFog ?? 0, uVary: p.blocksVary ?? 0, uWave: p.blocksWave ?? 0, uWaved: Math.round(p.blocksWaves ?? 0) * phase, uOn: on, uPixel: 1 / height },
      this.target('field', width, height));
  }
}
