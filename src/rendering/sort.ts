/**
 * Pixel sort finish: sorts runs of pixels by brightness, hue or saturation into long streaks.
 *
 * This file holds the rules (when the pass runs, which controls apply) and a CPU reference of the sort the shader
 * must match, so they can be tested apart from the GPU.
 */
import { moves } from '../react/links';
import type { Layer } from '../shared/types';
import { SORT_KEYS } from '../core/finishing';

export const SORT_SHAPES = ['Across', 'Rays', 'Rings'];
export const SORT_BY = ['Brightness', 'Hue', 'Saturation'];

/** A tiled pattern's source is a tile, not the frame, so it cannot be sorted frame-wide. */
export function supportsSort(layer: Pick<Layer, 'kind'>): boolean {
  return layer.kind !== 'graphic';
}

const amountOn = (layer: Pick<Layer, 'params' | 'modulations' | 'links'>, key: string) => (layer.params[key] ?? 0) > 0 || moves(layer, key);

export function sortActive(layer: Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>): boolean {
  return supportsSort(layer) && amountOn(layer, 'sortAmount');
}

/** Whether a sort control applies, given the layer's other choices. Pixel sort itself is always shown; unknown keys are not. */
export function sortControlVisible(layer: Pick<Layer, 'params' | 'modulations' | 'links'>, key: string): boolean {
  if (!SORT_KEYS.includes(key)) return false;
  if (key === 'sortAmount') return true;
  if (!amountOn(layer, 'sortAmount')) return false;
  const shape = Math.round(layer.params.sortShape ?? 0);
  if (key === 'sortAngle') return shape === 0;
  if (key === 'sortCentreX' || key === 'sortCentreY') return shape !== 0;
  if (key === 'sortSwingDepth') return amountOn(layer, 'sortSwing');
  return true;
}

/** Whether a sorted value falls in the range, or outside it when inverted. */
export function inRange(value: number, low: number, high: number, invert: boolean): boolean {
  return (value >= low && value <= high) !== invert;
}

/** For each sample, where its run starts. An inactive sample is its own run; long runs restart every `maxRun` samples. */
export function runStarts(active: boolean[], maxRun: number): number[] {
  const max = Math.max(1, Math.floor(maxRun)), out: number[] = [];
  let start = 0;
  for (let i = 0; i < active.length; i++) {
    if (!active[i]) { out.push(i); continue; }
    if (i === 0 || !active[i - 1]) start = i;
    out.push(start + Math.floor((i - start) / max) * max);
  }
  return out;
}

/**
 * CPU reference for one sort line: for each output position, the source index it takes. Each run is sorted by value
 * (ties keep their original order), highest first when reversed; inactive samples stay where they are.
 */
export function sortLine(values: number[], active: boolean[], maxRun: number, reverse: boolean): number[] {
  const starts = runStarts(active, maxRun), out = values.map((_, i) => i);
  for (let i = 0; i < values.length;) {
    let end = i + 1;
    while (end < values.length && starts[end] === starts[i]) end++;
    if (active[i]) {
      const run = out.slice(i, end).sort((a, b) => (reverse ? values[b] - values[a] : values[a] - values[b]) || a - b);
      out.splice(i, end - i, ...run);
    }
    i = end;
  }
  return out;
}

/** The range with its ends moved by a sine of the loop phase: `cycles` whole swings per loop, so the loop closes. */
export function swingRange(low: number, high: number, depth: number, cycles: number, wrapped: number): [number, number] {
  const shift = depth * Math.sin(cycles * wrapped);
  return [low + shift, high + shift];
}

/**
 * Samples per sort line: the frame span in output pixels, capped at 4096 and rounded up to a power of two, so every
 * output pixel up to 4K gets its own sample. The cap keeps the key exact in float32: run start ≤ 4095, so
 * R = start * 4096 + value ≤ 4095 * 4096 + 4095 = 2^24 - 1, the largest whole number float32 holds exactly.
 */
export function sortLineLength(span: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(1, Math.min(4096, span))));
}

/** Output pixels per side of the block Across moves as one: whole pixels of a 1080-line frame, at least 1. */
export const sortPixel = (width: number, height: number) => Math.max(1, Math.floor(Math.min(width, height) / 1080));

/** The largest power of two within `most`, so a line's samples still suit the bitonic network. */
const widest = (most: number) => 2 ** Math.floor(Math.log2(most));

/**
 * Across: the frame's rotated bounding box cut into sort lines. `dir` is the sort direction in pixels with y down (angle
 * 0 runs left to right, 90 downward). Lines are `spacing` pixels per sample along `dir` and `lineSpacing` apart across
 * it, one line per output pixel across up to 1080 lines and one per whole pixel of a 1080-line frame above: a 4K frame
 * moves 2x2 blocks whole, for a quarter of the work. `samples` of each line's `length` are stored; the rest lie past the frame.
 * `most` is the GPU's largest target side: lines and samples keep within it, set further apart if they must.
 */
export function sortAcross(width: number, height: number, angle: number, most = Infinity) {
  // Snapped, so quarter turns land on pixel centres exactly.
  const turn = angle * Math.PI / 180, snap = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  const dir: [number, number] = [snap(Math.cos(turn)), snap(Math.sin(turn))];
  const span = width * Math.abs(dir[0]) + height * Math.abs(dir[1]), across = width * Math.abs(dir[1]) + height * Math.abs(dir[0]);
  const pixel = sortPixel(width, height), length = Math.min(sortLineLength(span / pixel), widest(most)), spacing = Math.max(pixel, span / length);
  const samples = Math.min(length, Math.ceil(span / spacing - 1e-6)), lines = Math.max(1, Math.min(most, Math.ceil(across / pixel - 1e-6)));
  return { dir, span, across, length, spacing, samples, lines, lineSpacing: across / lines };
}

/**
 * For each line, the first and last sample within a sample of the frame, clamped to the stored samples, into `into`
 * (two per line). The pass never draws or reads the others: past the frame they would key below or above every sample
 * between, so they never move. An empty line is stored as 1, 0.
 */
export function sortLineRanges(width: number, height: number, g: ReturnType<typeof sortAcross>, into: Float32Array): Float32Array {
  const [dx, dy] = g.dir, size = [width, height], dir = [dx, dy];
  for (let j = 0; j < g.lines; j++) {
    const u = (j + .5) * g.lineSpacing - g.across / 2, base = [width / 2 - u * dy, height / 2 + u * dx];
    let t0 = -Infinity, t1 = Infinity, empty = false;
    for (let a = 0; a < 2; a++) {
      if (Math.abs(dir[a]) > 1e-9) {
        const e0 = -base[a] / dir[a], e1 = (size[a] - base[a]) / dir[a];
        t0 = Math.max(t0, Math.min(e0, e1)); t1 = Math.min(t1, Math.max(e0, e1));
      } else if (base[a] < 0 || base[a] > size[a]) empty = true;
    }
    const at = (t: number, margin: number) => Math.min(g.samples - 1, Math.max(0, Math.floor((t + g.span / 2) / g.spacing) + margin));
    if (empty || t0 > t1) { into[2 * j] = 1; into[2 * j + 1] = 0; } else { into[2 * j] = at(t0, -1); into[2 * j + 1] = at(t1, 1); }
  }
  return into;
}

const TAU = Math.PI * 2;

/**
 * Rays and Rings: sort lines around a centre given in frame units (-.5..+.5 of width and height, Y up), here in pixels
 * with y down; `radius` reaches the farthest corner. Rays (shape 1): one ray per output pixel of circumference at that
 * radius, at most 2048 (for cost), `lineSpacing` radians apart, each `samples` samples `spacing` px apart outward. Rings (shape 2):
 * one ring per output pixel of radius, `lineSpacing` px apart; ring j holds sortLineLength of its own circumference in
 * samples, at most 2048 for cost (see sortPolarRanges), and `length` is the outermost ring's. `most` as for sortAcross;
 * WebGL 2 guarantees 2048, so it only ever cuts Rays' samples and Rings' count.
 */
export function sortPolar(width: number, height: number, shape: number, centreX: number, centreY: number, most = Infinity) {
  const centre: [number, number] = [width * (.5 + centreX), height * (.5 - centreY)];
  const radius = Math.max(1, ...[0, width].flatMap(x => [0, height].map(y => Math.hypot(x - centre[0], y - centre[1]))));
  if (shape === 1) {
    const length = Math.min(sortLineLength(radius), widest(most)), spacing = Math.max(1, radius / length), lines = Math.min(2048, most, Math.ceil(TAU * radius - 1e-6));
    return { shape, centre, radius, length, spacing, samples: Math.min(length, Math.ceil(radius / spacing - 1e-6)), lines, lineSpacing: TAU / lines };
  }
  const lines = Math.max(1, Math.min(most, Math.ceil(radius - 1e-6))), lineSpacing = radius / lines, length = ringSamples(TAU * (lines - .5) * lineSpacing);
  return { shape, centre, radius, length, spacing: 1, samples: length, lines, lineSpacing };
}

const ringSamples = (circumference: number) => Math.min(2048, sortLineLength(circumference));

/** How far a ray from `centre` at angle `a` (y down) runs inside the frame. */
function rayExit(width: number, height: number, centre: [number, number], a: number): number {
  const d = [Math.cos(a), Math.sin(a)], size = [width, height];
  let t = Infinity;
  for (let i = 0; i < 2; i++) if (Math.abs(d[i]) > 1e-12) t = Math.min(t, ((d[i] > 0 ? size[i] : 0) - centre[i]) / d[i]);
  return Math.max(0, t);
}

/**
 * sortLineRanges for Rays and Rings, with the lines turned by `turn` radians. A ray's range runs from the centre to a
 * sample past where its angular cell (the angles whose nearest ray it is) leaves the frame; a ring's is all its samples,
 * so its sample count is range end + 1.
 */
export function sortPolarRanges(width: number, height: number, g: ReturnType<typeof sortPolar>, turn: number, into: Float32Array): Float32Array {
  const corners = [0, width].flatMap(x => [0, height].map(y => [x, y]));
  for (let j = 0; j < g.lines; j++) {
    into[2 * j] = 0;
    if (g.shape !== 1) { into[2 * j + 1] = ringSamples(TAU * (j + .5) * g.lineSpacing) - 1; continue; }
    const from = j * g.lineSpacing + turn;
    let exit = Math.max(rayExit(width, height, g.centre, from), rayExit(width, height, g.centre, from + g.lineSpacing));
    for (const [x, y] of corners) {
      const a = Math.atan2(y - g.centre[1], x - g.centre[0]), within = (((a - from) % TAU) + TAU) % TAU;
      if (within < g.lineSpacing) exit = Math.max(exit, Math.hypot(x - g.centre[0], y - g.centre[1]));
    }
    into[2 * j + 1] = Math.min(g.samples - 1, Math.floor(exit / g.spacing) + 1);
  }
  return into;
}

/** Max run in buffer samples: `length` pixels of a 1080-line frame, at `spacing` pixels per sample. */
export function sortMaxRun(length: number, height: number, spacing: number): number {
  return Math.max(1, Math.floor(length * height / 1080 / spacing + 1e-9));
}

/**
 * The bitonic network on lines of `length` samples, every merge ascending, as XOR masks (each block's mirror, then
 * halving distances), three steps to a pass: on this machine that beat one, two and four, and limits on far steps.
 */
export function sortPasses(length: number): number[][] {
  const masks: number[] = [], passes: number[][] = [];
  for (let k = 2; k <= length; k *= 2) { masks.push(k - 1); for (let j = k / 4; j >= 1; j /= 2) masks.push(j); }
  for (let i = 0; i < masks.length; i += 3) passes.push(masks.slice(i, i + 3));
  return passes;
}

/*
 * The pass, in buffer space: each line is a texel row, each sample a texel. Geometry is the mapping between buffer
 * samples and frame points (in pixels, y down), by the SHAPE define: Across (0), Rays (1, rows are angles, samples
 * radius) or Rings (2, rows are radii, samples angles). A define rather than a uniform, so each shape is its own
 * program and Across compiles exactly as it did alone. Polar uniforms: uCentre in pixels, uTurn the spin in radians, uSpan.y the
 * line count; uStep is (radius per sample, radians per ray) for Rays and (unused, radius per ring) for Rings.
 */
const sortCommon = /* glsl */`
precision highp float;
precision highp int;
#ifndef SHAPE
#define SHAPE 0
#endif
uniform vec2 uSize, uDir, uSpan, uStep, uCentre;
uniform int uSamples;
uniform float uTurn, uUneven;
const float TAU = 6.28318530718;
// 0..1 for a line, so lines can differ.
float lineHash(int j) { uint h = uint(j) * 747796405u + 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; return float((h >> 22u) ^ h) / 4294967296.; }
// The samples of line j that can matter (see sortLineRanges); empty when x > y.
uniform sampler2D uRange;
ivec2 lineRange(int j) { return ivec2(texelFetch(uRange, ivec2(0, j), 0).rg); }
bool outside(ivec2 b, ivec2 range) { return b.x < range.x || b.x > range.y; }
// Rings: ring j's sample count (its range is all of them).
float ringSamples(int j) { return float(lineRange(j).y + 1); }
// Rings: where ring j starts, so with uneven runs the ends of the rings never line up.
float ringTurn(int j) { return uUneven * TAU * lineHash(j); }
vec2 polarPoint(float r, float a) { return uCentre + r * vec2(cos(a), sin(a)); }
vec2 framePoint(ivec2 b) {
#if SHAPE == 1
  return polarPoint((float(b.x) + .5) * uStep.x, (float(b.y) + .5) * uStep.y + uTurn);
#elif SHAPE == 2
  return polarPoint((float(b.y) + .5) * uStep.y, (float(b.x) + .5) * TAU / ringSamples(b.y) + uTurn + ringTurn(b.y));
#else
  vec2 t = (vec2(b) + .5) * uStep - .5 * uSpan;
  return .5 * uSize + t.x * uDir + t.y * vec2(-uDir.y, uDir.x);
#endif
}
// A frame point's distance from the centre and its turn past the first ray or sample, 0 to 1.
vec2 polarOf(vec2 point) {
  vec2 r = point - uCentre;
  return vec2(length(r), r == vec2(0.) ? 0. : fract((atan(r.y, r.x) - uTurn) / TAU));
}
// The nearest buffer sample to a frame point.
ivec2 bufferAt(vec2 point) {
#if SHAPE == 0
  vec2 r = point - .5 * uSize, t = (vec2(dot(r, uDir), dot(r, vec2(-uDir.y, uDir.x))) + .5 * uSpan) / uStep;
  return clamp(ivec2(floor(t)), ivec2(0), ivec2(uSamples, int(ceil(uSpan.y / uStep.y - 1e-3))) - 1);
#else
  vec2 p = polarOf(point);
  int lines = int(uSpan.y);
#if SHAPE == 1
  return ivec2(min(int(floor(p.x / uStep.x)), uSamples - 1), min(int(floor(p.y * float(lines))), lines - 1));
#else
  int j = min(int(floor(p.x / uStep.y)), lines - 1);
  float n = ringSamples(j);
  return ivec2(min(int(floor(fract(p.y - ringTurn(j) / TAU) * n)), int(n) - 1), j);
#endif
#endif
}
bool inFrame(vec2 point) { return all(greaterThanEqual(point, vec2(0.))) && all(lessThan(point, uSize)); }
uniform int uBy;
uniform float uLow, uHigh, uInvert;
// Brightness of the unpremultiplied colour: linear Y encoded as the display would, so the range reads as people see it
// (as Characters' tone does).
float brightnessOf(vec3 u) { float y = clamp(dot(u, vec3(.2126, .7152, .0722)), 0., 1.); return y <= .0031308 ? 12.92 * y : 1.055 * pow(y, 1. / 2.4) - .055; }
int quantised(float v) { return int(floor(clamp(v, 0., 1.) * 4095. + .5)); }
// The range always tests brightness, in 4096 steps.
int brightness(vec4 c) { return quantised(brightnessOf(c.rgb / c.a)); }
// The sort key: Brightness, Hue or Saturation (Sort by) of the unpremultiplied colour, in 4096 steps.
int level(vec4 c) {
  vec3 u = c.rgb / c.a;
  float hi = max(u.r, max(u.g, u.b)), lo = min(u.r, min(u.g, u.b)), d = hi - lo, v;
  if (uBy == 0) v = brightnessOf(u);
  else if (uBy == 2) v = hi > 0. ? d / hi : 0.;
  else if (d <= 0.) v = 0.;
  else v = fract((hi == u.r ? (u.g - u.b) / d : hi == u.g ? 2. + (u.b - u.r) / d : 4. + (u.r - u.g) / d) / 6. + 1.);
  return quantised(v);
}
bool inValueRange(int q) { float v = float(q) / 4095.; return (v >= uLow && v <= uHigh) != (uInvert > .5); }
// Whether a pixel's colour can join a run: covered and its brightness in range.
bool sorts(vec4 c) { return c.a >= 1. / 255. && inValueRange(brightness(c)); }
// The source pixel at a frame pixel (y down), read whole from a source of any size.
vec4 framePixel(sampler2D source, ivec2 px) {
  vec2 uv = (vec2(px.x, uSize.y - 1. - float(px.y)) + .5) / uSize;
  return texelFetch(source, ivec2(uv * vec2(textureSize(source, 0))), 0);
}
`;

/** Map: each buffer sample takes the frame pixel under it, premultiplied, whole. Samples past the frame take the edge. */
export const sortMapFragment = sortCommon + /* glsl */`
uniform sampler2D uSource;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy);
  if (outside(b, lineRange(b.y))) discard;
  ivec2 px = ivec2(floor(framePoint(b)));
  gl_FragColor = framePixel(uSource, clamp(px, ivec2(0), ivec2(uSize) - 1));
}
`;

/**
 * Runs, in three modes. 0: each sample points at the sample before it when both are active, else at itself. 1: three
 * pointer jumps, so each pass reaches 8 times as far (log2 of the line's samples jumps reach every run's start). 2: the key, R = run start * 4096 plus the
 * 12-bit value (4095 minus it when reversed) and G = the sample's index; Max run splits runs and Chance drops whole
 * runs. An inactive sample keys as its own run, so it stays put. A ray's first sample never sorts, so the centre stays.
 */
export const sortRunFragment = sortCommon + /* glsl */`
uniform sampler2D uColour, uKeys;
uniform int uMode, uMaxRun;
uniform float uReverse, uChance, uSeed, uRunPixels;
// Max run in samples: uMaxRun, or for a ring, uRunPixels over that ring's pixels per sample.
int maxRun(int j, ivec2 range) {
#if SHAPE != 2
  float most = float(uMaxRun);
#else
  float most = max(1., floor(uRunPixels * float(range.y + 1) / (TAU * (float(j) + .5) * uStep.y) + 1e-6));
#endif
  // Uneven: each line's longest run is its own share of the whole, so long streaks never all restart in a row.
  return max(1, int(most * (1. - .85 * uUneven * lineHash(j + 4099))));
}
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
bool sortable(ivec2 b, out int q) {
  vec4 c = texelFetch(uColour, b, 0);
  q = 0;
  if ((SHAPE == 1 && b.x == 0) || !inFrame(framePoint(b)) || c.a < 1. / 255.) return false;
  q = level(c);
  return inValueRange(brightness(c));
}
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy), range = lineRange(b.y);
  if (outside(b, range)) discard;
  int i = b.x, q, before;
  if (uMode == 0) {
    bool on = sortable(b, q);
    gl_FragColor = vec4(float(on && i > range.x && sortable(ivec2(i - 1, b.y), before) ? i - 1 : i), 0., 0., 1.);
  } else if (uMode == 1) {
    // Three jumps: following the pointers 8 times.
    int p = i;
    for (int n = 0; n < 8; n++) p = int(texelFetch(uKeys, ivec2(p, b.y), 0).r);
    gl_FragColor = vec4(float(p), 0., 0., 1.);
  } else {
    bool on = sortable(b, q);
    int start = int(texelFetch(uKeys, b, 0).r);
    if (on) {
      int run = maxRun(b.y, range);
      start += (i - start) / run * run;
      uvec3 h = pcg(uvec3(uint(start), uint(b.y), uint(uSeed) + 7919u));
      if (uChance < 1. && float(h.x >> 8u) / 16777216. >= uChance) on = false;
    }
    gl_FragColor = vec4(on ? float(start) * 4096. + float(uReverse > .5 ? 4095 - q : q) : float(i) * 4096., float(i), 0., 1.);
  }
}
`;

/**
 * `steps` steps of the bitonic network in one pass, every merge ascending: step t pairs each sample with the one
 * uMasks[t] away by XOR (a block's mirror is its size minus one), and the lower position keeps the smaller key (R, then
 * G). The 2^steps samples the result depends on are read once and the steps run on them here, unrolled, which saves the
 * writes and reads of the passes between. Samples outside the line's range key below or above all others.
 */
export function sortStepFragment(steps: number): string {
  const lanes = 1 << steps, code: string[] = [];
  for (let l = 1; l < lanes; l++) {
    const bit = 31 - Math.clz32(l);
    code.push(`int p${l} = p${l ^ (1 << bit)} ^ uMasks[${bit}];`);
  }
  for (let l = 0; l < lanes; l++) code.push(`vec2 k${l} = keyAt(p${l}, b.y, range);`);
  for (let t = 0; t < steps; t++) for (let l = 0; l < lanes; l++) if (!(l & (1 << t))) code.push(`order(k${l}, k${l | (1 << t)}, p${l} < p${l | (1 << t)});`);
  return sortCommon + /* glsl */`
uniform sampler2D uKeys;
uniform int uMasks[3];
vec2 keyAt(int p, int y, ivec2 range) { return p < range.x ? vec2(-1.) : p > range.y ? vec2(3e38) : texelFetch(uKeys, ivec2(p, y), 0).rg; }
// The lower position keeps the smaller key.
void order(inout vec2 a, inout vec2 b, bool aLower) {
  if ((a.x > b.x || (a.x == b.x && a.y > b.y)) == aLower) { vec2 t = a; a = b; b = t; }
}
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy), range = lineRange(b.y);
  if (outside(b, range)) discard;
  int p0 = b.x;
  ${code.join('\n  ')}
  gl_FragColor = vec4(k0, 0., 1.);
}
`;
}

/**
 * Gather: where the sample that sorted to buffer sample b came from (its index along the line), and the frame point a
 * frame pixel takes when it moves as its nearest sample did: along the line for Across, out along its own ray for
 * Rays, and around its own circle for Rings, so its radius holds.
 */
export const sortGatherFragment = /* glsl */`
uniform sampler2D uColour, uKeys;
int gatheredFrom(ivec2 b) { return int(texelFetch(uKeys, b, 0).g); }
vec2 movedPoint(vec2 point, ivec2 b, int from) {
#if SHAPE == 0
  return point + framePoint(ivec2(from, b.y)) - framePoint(b);
#else
  vec2 r = point - uCentre;
  float d = float(from - b.x);
#if SHAPE == 1
  return r == vec2(0.) ? point : uCentre + r * (1. + d * uStep.x / length(r));
#else
  float a = d * TAU / ringSamples(b.y), c = cos(a), s = sin(a);
  return uCentre + vec2(c * r.x - s * r.y, s * r.x + c * r.y);
#endif
#endif
}
`;

/**
 * Back: a frame pixel that cannot sort (empty or out of range), or whose nearest sample did not move, stays plain, byte
 * for byte, so off-axis resampling never drops or repeats unsorted pixels. A pixel whose sample moved moves the same
 * distance along the line and takes the source pixel it lands on, so a run lands whole without holes; if that pixel
 * is outside the frame or cannot sort (the run's edge), it takes the moved sample's own colour instead. Mixed with
 * plain by the amount.
 */
export const sortBackFragment = sortCommon + sortGatherFragment + /* glsl */`
uniform sampler2D uSource;
uniform float uAmount;
void main() {
  vec2 point = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec4 plain = framePixel(uSource, ivec2(floor(point)));
  ivec2 b = bufferAt(point), range = lineRange(b.y);
  // An empty range is unreachable from a frame pixel (the nearest line passes within half a pixel of its centre, so it
  // meets the frame); checked anyway so clamp never sees min > max.
  if (!sorts(plain) || range.x > range.y) { gl_FragColor = plain; return; }
  b.x = clamp(b.x, range.x, range.y);
  int from = gatheredFrom(b);
  if (from == b.x) { gl_FragColor = plain; return; }
  vec2 moved = movedPoint(point, b, from);
  vec4 sorted = inFrame(moved) ? framePixel(uSource, ivec2(floor(moved))) : vec4(0.);
  if (!sorts(sorted)) sorted = texelFetch(uColour, ivec2(from, b.y), 0);
  gl_FragColor = uAmount >= 1. ? sorted : mix(plain, sorted, uAmount);
}
`;
