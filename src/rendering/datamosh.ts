/**
 * Datamosh: what a broken video stream does. A stream keeps a whole picture only now and then and describes the frames between by
 * how each block moved. Here the whole picture is let go stale: every frame the last output is dragged along by the motion found
 * in the live picture, block by block, with only a trace of the new picture's edges put back.
 *
 * Loops close exactly: whole pictures come a whole number of times per loop, so a frame depends only on the frames since the last.
 */
import type { Layer } from '../shared/types';
import { moves } from '../react/links';
import { kaleidoscopeInput, supportsFeedback } from './feedback';

/** Replays the layer's own frames, as Feedback does, so it takes the same layers; never a Kaleidoscope folding the layer below. */
export const supportsMosh = (layer: Pick<Layer, 'kind' | 'params'>): boolean =>
  supportsFeedback(layer) && !(layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) === 2);

export const moshActive = (layer: Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>): boolean =>
  supportsMosh(layer) && ((layer.params.moshAmount ?? 0) > 0 || moves(layer, 'moshAmount'));

/** Where a loop frame falls between whole pictures: which run it is in, frames since that run's whole picture, and how long it lasts. */
export function moshKey(frame: number, total: number, perLoop: number): { run: number; since: number; span: number } {
  const n = Math.max(1, Math.min(total, Math.round(perLoop))), at = (j: number) => Math.floor(j * total / n);
  let j = 0;
  while (j + 1 < n && at(j + 1) <= frame) j++;
  return { run: j, since: frame - at(j), span: at(j + 1) - at(j) };
}

/** Whether a run has begun since the frame before: a wall whose clock takes long strides can pass a whole picture without landing on it. */
export const moshBegins = (before: { frame: number; run: number }, at: { frame: number; run: number; since: number }, total: number): boolean =>
  at.since === 0 || at.run !== before.run || at.frame < before.frame - total / 2;

/** The share of blocks already back to the live picture: none until the last `heal` of the span, then all by its end. */
export function moshHealed(since: number, span: number, heal: number): number {
  const length = span * Math.min(1, Math.max(0, heal));
  return length < 1 ? 0 : Math.min(1, Math.max(0, (since - (span - length)) / length));
}

const common = /* glsl */`
precision highp float;
varying vec2 vUv;
const vec3 LUMA = vec3(.2126, .7152, .0722);
float light(vec3 c) { return sqrt(max(dot(c, LUMA), 0.)); }
`;

/** Red: the brightness of the live picture; green: the frame before it. Small, so the search costs the same at 4K. */
export const moshLumaFragment = common + /* glsl */`
uniform sampler2D uNow, uBefore;
uniform vec2 uTexel;
void main() {
  vec2 sum = vec2(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec2 at = vUv + (vec2(float(x), float(y)) - .5) * uTexel * .5;
    sum += vec2(light(texture2D(uNow, at).rgb), light(texture2D(uBefore, at).rgb));
  }
  gl_FragColor = vec4(sum * .25, 0., 1.);
}`;

/** One texel per block: how far its picture moved since the frame before, in frame heights. Coarse steps over the whole reach, then two finer rounds. */
export const moshMotionFragment = common + /* glsl */`
uniform sampler2D uLuma, uHeld;
uniform vec2 uCells;
uniform float uAspect, uBlock, uHold;
const float REACH = .026;
float now[16];
vec2 spot[16];
float cost(vec2 move) {
  float sum = 0.;
  for (int i = 0; i < 16; i++) sum += abs(now[i] - texture2D(uLuma, spot[i] - move / vec2(uAspect, 1.)).g);
  // Moving has to be worth it: where the picture gives no answer, the block stays put.
  return sum / 16. + length(move) * .12;
}
void main() {
  if (uHold > .5) { gl_FragColor = texture2D(uHeld, vUv); return; }
  vec2 cell = floor(vUv * uCells), size = vec2(uBlock / uAspect, uBlock);
  for (int i = 0; i < 16; i++) {
    vec2 at = (vec2(float(i - (i / 4) * 4), float(i / 4)) + .5) / 4.;
    // A little wider than the block, so its edges are seen too.
    spot[i] = (cell + .5 + (at - .5) * 1.5) * size;
    now[i] = texture2D(uLuma, spot[i]).r;
  }
  float rest = cost(vec2(0.)), best = rest;
  vec2 found = vec2(0.);
  for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
    vec2 move = vec2(float(x), float(y)) * REACH / 4.; float c = cost(move);
    if (c < best) { best = c; found = move; }
  }
  for (int round = 1; round <= 3; round++) {
    vec2 middle = found; float by = REACH / 4. * pow(.36, float(round));
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 move = middle + vec2(float(x), float(y)) * by; float c = cost(move);
      if (c < best) { best = c; found = move; }
    }
  }
  if (rest - best < .0015) found = vec2(0.);
  gl_FragColor = vec4(found, 0., 1.);
}`;

/** The next output: the last one dragged along by the blocks' motion, with a trace of the live picture's edges. */
export const moshFragment = common + /* glsl */`
uniform sampler2D uNow, uBefore, uMotion;
uniform vec2 uCells, uSize;
uniform float uAspect, uBlock, uAmount, uPush, uSmooth, uWrong, uDetail, uHealed, uFrame, uSeed;
float hash(vec3 p) {
  uvec3 q = uvec3(ivec3(floor(p)) + 32768) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777216.;
}
vec2 motion(vec2 cell) { return texture2D(uMotion, (clamp(cell, vec2(0.), uCells - 1.) + .5) / uCells).xy; }
vec2 drifting(vec2 g) {
  vec2 c = floor(g - .5), f = fract(g - .5); f = f * f * (3. - 2. * f);
  return mix(mix(motion(c), motion(c + vec2(1., 0.)), f.x), mix(motion(c + vec2(0., 1.)), motion(c + vec2(1., 1.)), f.x), f.y);
}
// Broken blocks come in patches, so a low amount breaks regions, not confetti.
float patches(vec2 cell) {
  vec2 p = cell / 5., c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  float n = mix(mix(hash(vec3(c, uSeed + 3.)), hash(vec3(c + vec2(1., 0.), uSeed + 3.)), f.x), mix(hash(vec3(c + vec2(0., 1.), uSeed + 3.)), hash(vec3(c + vec2(1., 1.), uSeed + 3.)), f.x), f.y);
  return clamp((n * .75 + hash(vec3(cell, uSeed + 5.)) * .25 - .12) / .76, 0., 1.);
}
// Between pixels without softening (Catmull-Rom in nine reads), so a long drag stays crisp; held to its neighbours' range so it never rings.
vec4 sharp(sampler2D map, vec2 uv) {
  vec2 at = uv * uSize, mid = floor(at - .5) + .5, f = at - mid;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 a = (mid - 1.) / uSize, b = (mid + w2 / w12) / uSize, c = (mid + 2.) / uSize;
  vec4 n = texture2D(map, vec2(b.x, a.y)), s = texture2D(map, vec2(b.x, c.y)), w = texture2D(map, vec2(a.x, b.y)), e = texture2D(map, vec2(c.x, b.y)), m = texture2D(map, b);
  vec4 sum = (texture2D(map, a) * w0.x + n * w12.x + texture2D(map, vec2(c.x, a.y)) * w3.x) * w0.y
    + (w * w0.x + m * w12.x + e * w3.x) * w12.y
    + (texture2D(map, vec2(a.x, c.y)) * w0.x + s * w12.x + texture2D(map, c) * w3.x) * w3.y;
  return clamp(sum, min(m, min(min(n, s), min(w, e))), max(m, max(max(n, s), max(w, e))));
}
void main() {
  vec4 live = texture2D(uNow, vUv);
  vec2 g = vUv * vec2(uAspect, 1.) / uBlock, cell = floor(g);
  if (patches(cell) * .999 >= uAmount || hash(vec3(cell, uSeed + 11.)) < uHealed) { gl_FragColor = live; return; }
  vec2 move = mix(motion(cell), drifting(g), uSmooth);
  float beat = floor(uFrame / 5.);
  if (hash(vec3(cell, uSeed + beat * 7. + 100.)) < uWrong) {
    vec2 other = vec2(hash(vec3(cell, uSeed + beat * 7. + 200.)), hash(vec3(cell, uSeed + beat * 7. + 300.)));
    move = motion(cell + floor((other - .5) * 14.)) * 2.;
  }
  vec2 from = clamp(vUv - move * uPush / vec2(uAspect, 1.), .5 / uSize, 1. - .5 / uSize);
  vec4 kept = sharp(uBefore, from);
  if (uDetail > 0.) {
    vec2 r = vec2(1. / uAspect, 1.) * 6. / 1080.;
    vec3 a = vec3(0.), b = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 o = i == 0 ? vec2(r.x, 0.) : i == 1 ? vec2(-r.x, 0.) : i == 2 ? vec2(0., r.y) : vec2(0., -r.y);
      a += texture2D(uNow, vUv + o).rgb; b += texture2D(uBefore, from + o).rgb;
    }
    // Only an edge the dragged picture lacks, and only strong ones: what a starved stream still sends.
    vec3 edge = live.rgb - a * .25, had = kept.rgb - b * .25, lack = edge - had;
    float strong = smoothstep(.03, .2, light(abs(edge)) - light(abs(had)));
    kept.rgb = max(kept.rgb + lack * strong * uDetail, vec3(0.));
    kept.a = mix(kept.a, max(kept.a, live.a), strong * uDetail);
  }
  gl_FragColor = kept;
}`;
