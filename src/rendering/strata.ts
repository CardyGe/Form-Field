/**
 * Strata finish: adds up the layer's brightness along rays, outward both ways from a pivot, and draws a glowing contour
 * line each time the total passes another step. Black adds almost nothing, so lines carry on past a bright subject.
 *
 * This file holds the rules (when it runs, which controls apply, where the rays lie, how fast lines may flow) and the
 * shaders. StrataPass.ts owns the targets and runs them. Lengths are in frame heights and y points up, so every output
 * size gives the same lines.
 */
import { moves } from '../react/links';
import type { Layer } from '../shared/types';
import { STRATA_KEYS } from '../core/finishing';
import { RING_TIERS } from '../core/rings';
import { GRADIENT_PALETTES } from './colour-lens';

export const STRATA_SHAPES = ['Across', 'Rays'];
/** Spectrum keeps the place it was saved under; palettes added since come after it. */
const SPECTRUM_AT = 10;
export const STRATA_COLOURS = [...GRADIENT_PALETTES.slice(0, SPECTRUM_AT).map(p => p.name), 'Spectrum', ...GRADIENT_PALETTES.slice(SPECTRUM_AT).map(p => p.name)];
const SPECTRUM = ['#ff2a2a', '#ffd21e', '#16e08a', '#1ec8ff', '#5a35ff', '#ff35c8'];
/** Whole turns of the colours a second, by Safety: a turn sweeps large areas from light to dark and back. */
export const STRATA_COLOUR_HZ = [.5, 1, Infinity];
const TAU = Math.PI * 2;

type Params = Record<string, number>;
type Shown = Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (p: Params, key: string, fallback: number) => Number.isFinite(p[key]) ? p[key] : fallback;

/** A tiled pattern's source is a tile, not the frame, so rays cannot cross it. */
export function supportsStrata(layer: Pick<Layer, 'kind'>): boolean { return layer.kind !== 'graphic'; }
/** The Strata instrument is this pass: always on, with its controls in the instrument's own panel, not in Finish. */
export function ownsStrata(layer: Pick<Layer, 'kind'>): boolean { return layer.kind === 'strata'; }

const on = (layer: Shown) => ownsStrata(layer) || (layer.params.strataAmount ?? 0) > 0 || moves(layer, 'strataAmount');
export function strataActive(layer: Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>): boolean { return supportsStrata(layer) && on(layer); }

/** Whether a control applies, given the layer's other choices. Strata itself is always shown, but not on the Strata instrument; unknown keys are not. */
export function strataControlVisible(layer: Shown, key: string): boolean {
  if (!STRATA_KEYS.includes(key)) return false;
  if (key === 'strataAmount') return !ownsStrata(layer);
  if (!on(layer)) return false;
  const rays = Math.round(layer.params.strataShape ?? 0) === 1;
  if (key === 'strataAngle') return !rays;
  if (key === 'strataCentreX' || key === 'strataCentreY') return rays;
  return true;
}

/** Lines and colour turns per loop after the Safety cap. Both stay whole, so the loop closes at every setting. */
export function strataFlow(p: Params, loopSeconds: number): { lines: number; colour: number; limited: boolean } {
  const tier = clamp(Math.round(num(p, 'strataSafety', 1)), 0, 2), loop = loopSeconds > 0 && Number.isFinite(loopSeconds) ? loopSeconds : 10;
  const cap = (want: number, hz: number) => Math.sign(want) * Math.min(Math.abs(want), Math.floor(hz * loop + 1e-9)) + 0;
  const wantLines = Math.round(num(p, 'strataFlow', 20)), wantColour = Math.round(num(p, 'strataColourFlow', 1));
  const lines = cap(wantLines, RING_TIERS[tier].edgeHz), colour = cap(wantColour, STRATA_COLOUR_HZ[tier]);
  return { lines, colour, limited: lines !== wantLines || colour !== wantColour };
}

/**
 * Keeps one layer's lines in place in a live show while its loop changes length. The capped counts are whole, so a new
 * length gives a new count, and count times phase would leap by whole lines late in the loop. The leap is taken off
 * here, so only the speed changes. Counts stay whole, so the loop still closes.
 */
export class StrataHold {
  private last: { lines: number; colour: number } | null = null;
  private phase = 0;
  private lines = 0;
  private turns = 0;
  /** What to add to the lines and colour turns at this phase. */
  at(p: Params, phase: number, loopSeconds: number): { lines: number; turns: number } {
    const now = strataFlow(p, loopSeconds), at = this.phase / TAU, last = this.last ?? now; // from the last frame drawn, so this frame's step is all at the new speed
    this.lines = (this.lines + (last.lines - now.lines) * at) % 1;
    this.turns = (this.turns + (last.colour - now.colour) * at) % 1;
    this.last = now; this.phase = phase;
    return { lines: this.lines, turns: this.turns };
  }
}

/** One line for the panel when Safety holds a flow back; empty otherwise. */
export function strataLimitNote(p: Params, loopSeconds: number): string {
  const f = strataFlow(p, loopSeconds);
  return f.limited ? `Safety holds Flow at ${f.lines} and Colour flow at ${f.colour} for a ${Number(loopSeconds.toFixed(1))} s loop.` : '';
}

/** The line colours, linear: the palette's own hues, each lifted so its strongest channel can glow. Black becomes grey. */
export function strataColours(index: number, palette: string[]): [number, number, number][] {
  const i = Math.round(index), stops = i === SPECTRUM_AT ? SPECTRUM : i > 0 ? (GRADIENT_PALETTES[i > SPECTRUM_AT ? i - 1 : i] ?? GRADIENT_PALETTES[1]).stops : palette.slice(0, 5);
  const linear = (c: number) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  const colours = stops.map(hex => {
    const c = [1, 3, 5].map(at => linear((parseInt(hex.slice(at, at + 2), 16) || 0) / 255)), peak = Math.max(...c);
    return (peak < .001 ? [.5, .5, .5] : c.map(v => v * Math.max(1, .5 / peak))) as [number, number, number];
  });
  return colours.length ? colours : [[1, 1, 1]];
}

/**
 * Where the rays lie. A ray sample is (s, t): along the ray and across the rays. Across: s along `dir`, t beside it.
 * Rays: s is the distance from `centre`, t the angle past `base`. `side` caps samples and rays.
 */
export interface StrataLayout {
  shape: 0 | 1; dir: [number, number]; centre: [number, number]; base: number;
  start: [number, number]; step: [number, number]; samples: number; rays: number; pivot: number; wrap: boolean;
}

export function strataAcross(aspect: number, height: number, angle: number, pivot: number, side: number): StrataLayout {
  const turn = angle * Math.PI / 180, snap = (v: number) => Math.abs(v) < 1e-9 ? 0 : v;
  const dir: [number, number] = [snap(Math.cos(turn)), snap(-Math.sin(turn))];
  const span = aspect * Math.abs(dir[0]) + Math.abs(dir[1]), across = aspect * Math.abs(dir[1]) + Math.abs(dir[0]);
  const samples = clamp(Math.ceil(span * height - 1e-6), 1, side), rays = clamp(Math.ceil(across * height - 1e-6), 1, side);
  return { shape: 0, dir, centre: [0, 0], base: 0, start: [-span / 2, -across / 2], step: [span / samples, across / rays], samples, rays, pivot: clamp(pivot, -1, 1) * span / 2, wrap: false };
}

/** `centreX`, `centreY` in frame units from the middle, y up. Outside the frame only the slice that crosses it gets rays. */
export function strataRays(aspect: number, height: number, centreX: number, centreY: number, pivot: number, side: number): StrataLayout {
  const cx = centreX * aspect, cy = centreY, x = aspect / 2, y = .5;
  const near = Math.hypot(Math.max(Math.abs(cx) - x, 0), Math.max(Math.abs(cy) - y, 0));
  const corners = [[-x, -y], [x, -y], [-x, y], [x, y]].map(([a, b]) => [a - cx, b - cy]);
  const far = Math.max(...corners.map(([a, b]) => Math.hypot(a, b)));
  const outside = near > 0, base = outside ? Math.atan2(-cy, -cx) : 0;
  let lo = -Math.PI, hi = Math.PI;
  if (outside) {
    const turns = corners.map(([a, b]) => { const d = Math.atan2(b, a) - base; return d - TAU * Math.round(d / TAU); });
    lo = Math.min(...turns); hi = Math.max(...turns);
  }
  const samples = clamp(Math.ceil((far - near) * height - 1e-6), 1, side), rays = clamp(Math.ceil((hi - lo) * far * height - 1e-6), 1, side);
  return { shape: 1, dir: [1, 0], centre: [cx, cy], base, start: [near, lo], step: [(far - near) / samples, (hi - lo) / rays], samples, rays, pivot: near + (far - near) * (clamp(pivot, -1, 1) + 1) / 2, wrap: !outside };
}

/** CPU reference for one ray: the running total up to and including each sample. */
export function strataSum(values: ArrayLike<number>): Float64Array {
  const out = new Float64Array(values.length);
  for (let i = 0, total = 0; i < values.length; i++) out[i] = total += values[i];
  return out;
}

/** Everything a frame needs. Studio fills it from a layer; phases are in whole lines and whole colour turns. */
export interface StrataSettings {
  amount: number; shape: number; angle: number; centreX: number; centreY: number; pivot: number;
  density: number; width: number; fill: number; shade: number; ground: number; carry: number; black: number; dots: number;
  spread: number; lines: number; turns: number; colours: [number, number, number][];
}

export function strataSettings(p: Params, palette: string[], phase: number, loopSeconds: number, hold = { lines: 0, turns: 0 }): StrataSettings {
  const flow = strataFlow(p, loopSeconds), at = phase / TAU, unit = (key: string, fallback: number) => clamp(num(p, key, fallback), 0, 1);
  return {
    amount: unit('strataAmount', 0), shape: Math.round(num(p, 'strataShape', 0)), angle: num(p, 'strataAngle', 90),
    centreX: num(p, 'strataCentreX', 0), centreY: num(p, 'strataCentreY', -.5), pivot: num(p, 'strataPivot', 0),
    // 20 to 640 lines for one frame height of white, in even steps by ratio.
    density: 20 * 2 ** (5 * unit('strataDensity', .5)), width: clamp(num(p, 'strataWidth', 1.5), .25, 12),
    fill: unit('strataFill', .15) ** 2, shade: unit('strataShade', 0), ground: unit('strataGround', 1), carry: .06 * unit('strataCarry', .2), black: Math.min(.98, unit('strataBlack', .03)), dots: unit('strataDots', 0),
    spread: 4 * Math.max(0, num(p, 'strataSpread', 1)),
    // Kept under one line and one turn, so float precision holds for any count.
    lines: (flow.lines * at + num(p, 'strataPush', 0) + hold.lines) % 1, turns: (flow.colour * at + hold.turns) % 1,
    colours: strataColours(num(p, 'strataColours', 0), palette),
  };
}

const rayCommon = /* glsl */`
precision highp float;
precision highp int;
varying vec2 vUv;
uniform float uAspect, uBase;
uniform vec2 uDir, uCentre, uStart, uStep;
uniform int uShape, uSamples, uRays;
const float TAU = 6.28318530718;
// Brightness as people see it (encoded), clamped: one broken pixel would otherwise spoil everything further along its ray.
float seen(vec4 c) {
  if (c.a < 1. / 255.) return 0.;
  float y = dot(c.rgb, vec3(.2126, .7152, .0722)) / c.a;
  y = isnan(y) ? 0. : clamp(y, 0., 1.);
  return y <= .0031308 ? 12.92 * y : 1.055 * pow(y, 1. / 2.4) - .055;
}
`;

/**
 * Lay out: row j is a ray, texel i a sample on it. R is the brightness above Black level plus the carry, G is where the
 * sample is clearly lit, past the noise of a compressed picture; both times the step. Brightness is as people see it (encoded), clamped, and scaled by alpha.
 */
export const strataLayFragment = rayCommon + /* glsl */`
uniform sampler2D uSource;
uniform float uBlack, uCarry;
void main() {
  vec2 st = uStart + gl_FragCoord.xy * uStep;
  vec2 p = uShape == 1 ? uCentre + st.x * vec2(cos(uBase + st.y), sin(uBase + st.y)) : uDir * st.x + vec2(-uDir.y, uDir.x) * st.y;
  vec2 uv = p / vec2(uAspect, 1.) + .5;
  float lit = 0.;
  if (all(greaterThanEqual(uv, vec2(0.))) && all(lessThanEqual(uv, vec2(1.)))) {
    vec4 c = texture2D(uSource, uv);
    if (c.a >= 1. / 255.) lit = max(seen(c) - uBlack, 0.) / (1. - uBlack) * min(c.a, 1.);
  }
  gl_FragColor = vec4((lit + uCarry) * uStep.x, smoothstep(.04, .12, lit) * uStep.x, 0., 1.);
}
`;

/**
 * Sum, in three stages over blocks of eight samples: each sample's total from its block's start; the totals of whole blocks,
 * an eighth as wide, where each pass adds eight stretches of uReach blocks, so three passes reach 4096 samples; then both together.
 */
export const strataSumFragment = /* glsl */`
precision highp float;
precision highp int;
uniform sampler2D uSum, uBlocks;
uniform int uStage, uReach;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec2 total = vec2(0.);
  if (uStage == 0) {
    for (int k = 0; k <= (at.x & 7); k++) total += texelFetch(uSum, ivec2(at.x - k, at.y), 0).rg;
  } else if (uStage == 1) {
    for (int k = 0; k < 8; k++) {
      int block = at.x - k * uReach;
      if (block < 0) break;
      total += uReach == 1 ? texelFetch(uSum, ivec2(block * 8 + 7, at.y), 0).rg : texelFetch(uBlocks, ivec2(block, at.y), 0).rg;
    }
  } else {
    total = texelFetch(uSum, at, 0).rg;
    if (at.x > 7) total += texelFetch(uBlocks, ivec2((at.x >> 3) - 1, at.y), 0).rg;
  }
  gl_FragColor = vec4(total, 0., 1.);
}
`;

/**
 * Draw. Slopes come from the unwrapped total, a line is never drawn under a pixel wide (it dims instead), and where
 * lines crowd past two pixels they settle to their average, so nothing crawls. Dots swaps that average for sparkle on a
 * 1080-line grid.
 */
export const strataDrawFragment = rayCommon + /* glsl */`
uniform sampler2D uSource, uSum;
uniform float uPivot, uDensity, uLineWidth, uFill, uShade, uGround, uDots, uSpread, uLines, uTurns, uAmount, uPixel;
uniform int uWrap, uCount;
uniform vec3 uColours[6];
vec2 cell(int i, int j) {
  if (i < 0) return vec2(0.);
  j = uWrap == 1 ? (j + uRays) % uRays : clamp(j, 0, uRays - 1);
  return texelFetch(uSum, ivec2(min(i, uSamples - 1), j), 0).rg;
}
// The total from the start of the ray to s. Texel i holds the total at the end of sample i. 32-bit targets may not filter, so blend here.
vec2 totalAt(float s, float t) {
  float x = clamp((s - uStart.x) / uStep.x, 0., float(uSamples)), y = (t - uStart.y) / uStep.y - .5;
  int i = int(floor(x)), j = int(floor(y));
  return mix(mix(cell(i - 1, j), cell(i, j), fract(x)), mix(cell(i - 1, j + 1), cell(i, j + 1), fract(x)), fract(y));
}
// totalAt, and how lit the ray is there, from the samples either side.
vec2 totalHere(vec2 ray, out float lit) {
  float x = (ray.x - uStart.x) / uStep.x, y = (ray.y - uStart.y) / uStep.y - .5;
  int i = int(floor(x)), j = int(floor(y));
  vec2 at = fract(vec2(x, y)), a = mix(cell(i - 2, j), cell(i - 2, j + 1), at.y), b = mix(cell(i - 1, j), cell(i - 1, j + 1), at.y);
  vec2 c = mix(cell(i, j), cell(i, j + 1), at.y), d = mix(cell(i + 1, j), cell(i + 1, j + 1), at.y);
  lit = (mix(c.y, d.y, at.x) - mix(a.y, b.y, at.x)) / (2. * uStep.x);
  return mix(b, c, at.x);
}
vec2 rayAt(vec2 p) {
  if (uShape == 0) return vec2(dot(p, uDir), dot(p, vec2(-uDir.y, uDir.x)));
  vec2 r = p - uCentre;
  float s = length(r), t = s < 1e-6 ? 0. : atan(r.y, r.x) - uBase;
  return vec2(s, t - TAU * floor(t / TAU + .5));
}
// x: total since the pivot, negative before it. y: how much of the way was lit.
vec2 since(vec2 ray) { return totalAt(ray.x, ray.y) - totalAt(uPivot, ray.y); }
vec3 colourAt(float turn) {
  float x = fract(turn) * float(uCount);
  int i = min(int(x), uCount - 1);
  return mix(uColours[i], uColours[(i + 1) % uCount], smoothstep(0., 1., x - float(i)));
}
// Distance to the nearest line, in lines.
float fromLine(float total, float shift) { return abs(fract(abs(total) * uDensity - uLines + shift + .5) - .5); }
void main() {
  vec4 plain = texture2D(uSource, vUv);
  float here;
  vec2 ray = rayAt((vUv - .5) * vec2(uAspect, 1.)), way = totalHere(ray, here) - totalAt(uPivot, ray.y), f = abs(way);
  // Lines show past the first lit thing, and on anything lit, so the pivot leaves no gap. The slope softens the outline.
  float met = max(smoothstep(.003, .003 + max(.007, fwidth(f.y)), f.y), smoothstep(0., 1., here));
  // Lines per output pixel here (from the signed total, which has no fold at the pivot), and this pixel's distance to the nearest line in lines.
  float slope = max(length(vec2(dFdx(way.x), dFdy(way.x))) * uDensity, 1e-6), off = fromLine(f.x, 0.);
  float want = .5 * uLineWidth * slope, drawn = max(want, .5 * slope);
  float line = (1. - smoothstep(drawn - .75 * slope, drawn + .75 * slope, off)) * min(1., want / drawn);
  float crowded = clamp(slope * 2. - 1., 0., 1.);
  float halo = .3 * exp(-off / slope / (2.5 * uPixel)) * (1. - crowded);
  line = mix(line, min(.6, 2. * want), crowded);
  if (uDots > 0.) {
    float grid = max(uPixel, 1.);
    vec2 size = vec2(uAspect, 1.) * uPixel * 1080., speck = floor(vUv * size / grid), at = (speck + .5) * grid / size;
    // Each dot sits a little off its line, which breaks the grid's moire into glitter.
    uvec2 h = uvec2(speck) * uvec2(1597334673u, 3812015801u);
    float shift = float(((h.x ^ h.y) * 1597334673u) >> 8) / 16777216. * .8;
    float spark = step(fromLine(since(rayAt((at - .5) * vec2(uAspect, 1.))).x, shift), .07) * 1.6;
    line = mix(line, spark, uDots * smoothstep(.25, .5, slope * uPixel));
  }
  vec3 c = colourAt(f.x * uSpread - uTurns);
  // Past the subject, fill grows with the light the ray has crossed: one that only grazed an edge would leave a flat wedge.
  float fill = uFill * max(clamp(here, 0., 1.), smoothstep(0., 6., f.y * uDensity));
  float cover = met * min(1., line + halo + fill);
  vec3 light = met * (c * (fill + halo) + mix(c, vec3(1.), .12) * 1.25 * line);
  // Shade follows the subject's own light, and leaves the lines beyond it alone.
  if (uShade > 0.) { float y = seen(plain); light *= mix(1., .1 + 2.1 * y * y, uShade * clamp(here, 0., 1.)); }
  float ground = uGround * plain.a;
  vec4 strata = vec4(light, cover + ground * (1. - cover));
  gl_FragColor = uAmount >= 1. ? strata : mix(plain, strata, uAmount);
}
`;
