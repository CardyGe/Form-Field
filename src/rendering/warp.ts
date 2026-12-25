/**
 * Warp finish: Warp, Liquid, Luma Warp, Polar and Mirror, which move the picture's pixels.
 *
 * This file holds the rules for when the pass runs and the maths it shares, which can be tested directly.
 * Distances are shares of frame height and motion is in whole cycles per loop, so the look matches at every
 * export size and the loop closes exactly.
 */
import { moves } from '../react/links';
import { Matrix3 } from 'three';
import { LIQUID_KEYS, LUMA_WARP_KEYS, MIRROR_KEYS, POLAR_KEYS, WARP_KEYS } from '../core/finishing';
import { imageFit, sourceViewMatrix } from './source-view';
import type { Layer } from '../shared/types';

export const WARP_FIELDS = ['Waves', 'Noise', 'Ripple', 'Magnetic', 'Plasma', 'Twirl', 'Lenses', 'Zigzag', 'Panels', 'Ribbed glass'];
export const LIQUID_STYLES = ['Swirl', 'Flow', 'Ridge', 'Vortex', 'Chaos', 'Whirlpools', 'Melt', 'Marbled'];
export const LUMA_SOURCES = ['This layer', 'Layer below'];
export const LUMA_CHANNELS = ['Brightness', 'Red', 'Green', 'Blue', 'Saturation'];
export const LUMA_MODES = ['Push', 'Edges', 'Contours'];
export const POLAR_MODES = ['To circle', 'Unroll', 'Tunnel', 'Endless picture'];
export const MIRROR_MODES = ['Left-right', 'Top-bottom', 'Four-way', 'Kaleidoscope', 'Tiles', 'Triangles'];

const AMOUNTS = ['bendAmount', 'liquidAmount', 'lumaWarpAmount', 'polarAmount', 'mirrorAmount'];
const TAU = Math.PI * 2;

export function warpActive(layer: Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>): boolean {
  return AMOUNTS.some(key => (layer.params[key] ?? 0) > 0 || moves(layer, key));
}

const WARP_AMOUNT_OF: Record<string, string> = {};
for (const [keys, amount] of [[WARP_KEYS, 'bendAmount'], [LIQUID_KEYS, 'liquidAmount'], [LUMA_WARP_KEYS, 'lumaWarpAmount'], [POLAR_KEYS, 'polarAmount'], [MIRROR_KEYS, 'mirrorAmount']] as const) for (const key of keys) WARP_AMOUNT_OF[key] = amount;

/**
 * Whether a warp control applies. Every effect shows only its amount until the amount is above 0 or animated, and
 * then only the controls its current type uses.
 */
export function warpControlVisible(layer: Pick<Layer, 'params' | 'modulations' | 'links'>, key: string): boolean {
  const amount = WARP_AMOUNT_OF[key];
  if (!amount) return false;
  if (key === amount) return true;
  if (!((layer.params[amount] ?? 0) > 0 || moves(layer, amount))) return false;
  const p = layer.params;
  switch (key) {
    case 'bendDetail': return Math.round(p.bendField ?? 0) === 1;
    case 'bendPoints': return [2, 3, 6].includes(Math.round(p.bendField ?? 0));
    case 'bendFalloff': return [2, 3, 5].includes(Math.round(p.bendField ?? 0));
    case 'bendScale': return Math.round(p.bendField ?? 0) !== 5;
    case 'bendAngle': return [0, 7, 8, 9].includes(Math.round(p.bendField ?? 0));
    case 'liquidDetail': return ![5, 7].includes(Math.round(p.liquidStyle ?? 0));
    case 'liquidTrail': return Math.round(p.liquidStyle ?? 0) === 1;
    case 'lumaWarpAngle': return Math.round(p.lumaWarpMode ?? 0) === 0;
    case 'mirrorSegments': return Math.round(p.mirrorMode ?? 0) >= 3;
    case 'polarRepeats': return Math.round(p.polarMode ?? 0) !== 1;
    case 'polarTravel': return Math.round(p.polarMode ?? 0) >= 2;
    default: return true;
  }
}

/** Whether a layer that can show sits under the layer with this id (the first layer is the bottom). Zero opacity shows
 * nothing unless opacity is animated, when it can rise. */
export function visibleBelow(layers: readonly Pick<Layer, 'id' | 'visible' | 'opacity' | 'modulations' | 'links'>[], id: string): boolean {
  const index = layers.findIndex(layer => layer.id === id);
  return index > 0 && layers.slice(0, index).some(layer => layer.visible && (layer.opacity > 0 || moves(layer, 'opacity')));
}

/**
 * Mirror and Polar work in the layer's own space, so they pivot on its transformed centre and follow its turn and scale.
 * `view` takes a frame position to the layer's and `inverse` takes it back. A layer at its default transform is not
 * `moved`, and unless it is a bounded Image the pass then skips both, so its reads stay exactly what they were.
 */
export function layerWarpView(transform: Layer['transform'], aspect: number): { moved: boolean; view: Matrix3; inverse: Matrix3 } {
  const moved = transform.x !== 0 || transform.y !== 0 || transform.scale !== 1 || transform.rotation !== 0;
  if (!moved) return { moved, view: new Matrix3(), inverse: new Matrix3() };
  const view = sourceViewMatrix(transform, aspect);
  return { moved, view, inverse: view.clone().invert() };
}

/**
 * The one definition of a bounded Image's picture, for Mirror and Polar. An Image shown once is bounded whenever its
 * picture does not fill the frame: moved, or Contain with bars. `extent` is the picture's true rectangle about the
 * layer's centre, in layer units: Cover runs past the layer box on one axis and Contain's bars are not picture.
 * `inset` is how far inside that rectangle a read must stay so its filter touches picture only. The source is cut hard
 * at the edge and read with a four-texel filter, which spans up to one texel along each frame axis, so across a turned
 * edge that is |nx| + |ny| texels. Never more than half the picture, so the safe rectangle cannot turn inside out.
 */
export function warpPicture(layer: Pick<Layer, 'kind' | 'image' | 'params' | 'transform'>, width: number, height: number): { bounded: boolean; extent: [number, number]; inset: [number, number] } {
  const aspect = width / height, pose = layerWarpView(layer.transform, aspect);
  const extent: [number, number] = layer.kind === 'image' && layer.image ? imageFit(layer.image, aspect) : [1, 1];
  const repeat = Number.isFinite(layer.params.repeat) ? layer.params.repeat : 1;
  const bounded = layer.kind === 'image' && !!layer.image && repeat <= 1 && (pose.moved || extent[0] < 1 || extent[1] < 1);
  const e = pose.inverse.elements;
  const axis = (i: number, size: number): number => {
    // One layer unit along this axis, in texels of the frame.
    const x = e[i] * width, y = e[i + 1] * height;
    return Math.min(size / 2, (Math.abs(x) + Math.abs(y)) / (x * x + y * y));
  };
  return { bounded, extent, inset: [axis(0, extent[0]), axis(3, extent[1])] };
}

/** Small deterministic generator, so the same seed always places the same points. */
function hash(n: number): number {
  let h = (Math.imul(n | 0, 0x9e3779b1) ^ 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Magnet points inside the frame, 10% to 90% across, with alternating pull and push. */
export function warpPoints(count: number, seed: number): { x: number; y: number; polarity: number }[] {
  const n = Math.max(1, Math.round(count));
  return Array.from({ length: n }, (_, i) => ({
    x: .1 + .8 * hash(seed * 131 + i * 2 + 1),
    y: .1 + .8 * hash(seed * 131 + i * 2 + 2),
    polarity: i % 2 === 0 ? 1 : -1,
  }));
}

/** Folds an angle into one mirrored wedge of a kaleidoscope with `segments` wedges. */
export function foldAngle(angle: number, segments: number): number {
  const wedge = TAU / Math.max(1, segments);
  const a = ((angle % wedge) + wedge) % wedge;
  return Math.min(a, wedge - a);
}

/** A circular path that returns to its start after any whole number of cycles. */
export function loopOffset(phase: number, cycles: number): [number, number] {
  if (!cycles) return [0, 0];
  return [Math.sin(cycles * phase), Math.cos(cycles * phase) - 1];
}

/**
 * How strongly a tone drives Luma Warp: nothing up to the threshold, then rising to 1 at full tone.
 * Single precision, the same as the shader, so a value lands on the same number in both.
 */
export function lumaDriver(value: number, threshold: number): number {
  if (value <= threshold || threshold >= 1) return 0;
  return Math.fround(Math.min(1, (value - threshold) / (1 - threshold)));
}

const currentGLSL = /* glsl */`
uniform vec2 uLiquidDrift;
uniform float uSeed, uLiquidScale, uLiquidTurn;
uniform int uLiquidStyle, uLiquidDetail;
const float TAU = 6.28318530718;
float latticeValue(vec2 cell) {
  vec3 q = fract(vec3(cell.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** Value noise with its slope: x is the value, yz the gradient. Same lattice as valueNoise. */
vec3 sloped(vec2 x) {
  vec2 i = floor(x), f = x - i, u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = latticeValue(i), b = latticeValue(i + vec2(1., 0.)), c = latticeValue(i + vec2(0., 1.)), d = latticeValue(i + vec2(1., 1.));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du.x * (b - a + k * u.y), du.y * (c - a + k * u.x)) * 2. - vec3(1., 0., 0.);
}

/** Fractal noise on a closed circle, so whole cycles return exactly. The slope is per unit of the noise's own space,
 * which keeps the current's speed the same at every Liquid scale. */
vec3 liquidNoise(vec2 p) {
  vec2 orbit = .5 * vec2(cos(uLiquidTurn), sin(uLiquidTurn)), start = vec2(uSeed * .53, uSeed * .29);
  vec3 sum = vec3(0.);
  float amplitude = 1., total = 0., frequency = 1.;
  for (int i = 0; i < uLiquidDetail; i++) {
    vec3 n = sloped(p * uLiquidScale * frequency + start + float(i) * 13. + orbit);
    sum += vec3(amplitude * n.x, amplitude * frequency * n.yz);
    total += amplitude; amplitude *= .5; frequency *= 2.;
  }
  return sum / total;
}

/** A quarter turn of a slope follows the noise's contour lines, so the current neither gathers nor thins the picture,
 * except where the speed limit in liquidCurrent engages. */
vec2 turned(vec2 slope) { return vec2(-slope.y, slope.x) * .5; }

vec2 swirlCurrent(vec2 p) { return turned(liquidNoise(p).yz); }

/** Ridge reshapes the noise as 1 - abs(2n - 1). With n in 0..1, 2n - 1 is the signed noise. The crease is
 * rounded, because a current that flips instantly would tear the picture along it: slightly for Ridge, more for Chaos,
 * where two ridges cross. */
vec2 ridgeFrom(vec3 n, float round) { return turned(-n.x / sqrt(n.x * n.x + round) * n.yz); }

/** Turns about the frame centre, with bands of faster and slower rotation travelling outward. Speed depends only on
 * the radius, so alone this neither gathers nor thins the picture. Added to another current, the speed limit can. */
vec2 spiralCurrent(vec2 p) {
  float r = length(p);
  return vec2(-p.y, p.x) / sqrt(r * r + .01) * (.5 + .25 * cos(TAU * uLiquidScale * r - uLiquidTurn));
}

/** Whirlpools: one in every cell of a loose grid, each turning its own way, still at its rim. */
vec2 whirlpools(vec2 p) {
  vec2 q = p * uLiquidScale + uSeed * .31, home = floor(q), v = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = home + vec2(i, j);
    float a = latticeValue(cell + 5.), b = latticeValue(cell + 51.);
    vec2 d = q - cell - .5 - .28 * vec2(cos(TAU * a + uLiquidTurn), sin(TAU * b + uLiquidTurn));
    float r = length(d);
    v += vec2(-d.y, d.x) / max(r, .02) * smoothstep(0., .12, r) * exp(-r * r * 5.) * (latticeValue(cell + 97.) < .5 ? -1. : 1.) * 1.5;
  }
  return v;
}

/** Melt: the picture runs down in drips, each column at its own pace. Reads climb, so what is above slides down. */
vec2 meltCurrent(vec2 p) {
  vec2 orbit = .35 * vec2(cos(uLiquidTurn), sin(uLiquidTurn));
  float run = 0., amplitude = .6, frequency = uLiquidScale * 2.;
  for (int i = 0; i < uLiquidDetail; i++) { run += amplitude * (sloped(vec2(p.x * frequency, uSeed * .37 + float(i) * 13.) + orbit).x * .5 + .5); amplitude *= .5; frequency *= 2.1; }
  return vec2(.08 * sin(p.y * 9. + run * 6.), smoothstep(.34, .72, run) * 1.5);
}

/** Marbled: a comb drawn one way and then the other through floating ink. */
vec2 marbledCurrent(vec2 p) {
  float k = TAU * uLiquidScale * .6;
  return .8 * vec2(sin(k * p.y + 1.4 * sin(k * .5 * p.x + uLiquidTurn) + uSeed), .75 * sin(k * p.x + 1.4 * sin(k * .5 * p.y - uLiquidTurn) + uSeed * 1.7));
}

vec2 liquidCurrent(vec2 p) {
  vec2 v;
  if (uLiquidStyle == 0) v = swirlCurrent(p);
  else if (uLiquidStyle == 1) v = swirlCurrent(p) + uLiquidDrift * .6;
  else if (uLiquidStyle == 2) v = ridgeFrom(liquidNoise(p), .0025);
  else if (uLiquidStyle == 3) v = swirlCurrent(p) + spiralCurrent(p);
  else if (uLiquidStyle == 5) v = whirlpools(p);
  else if (uLiquidStyle == 6) v = meltCurrent(p);
  else if (uLiquidStyle == 7) v = marbledCurrent(p);
  else {
    // Chaos is Ridge plus Vortex. The ridges are read at a position they have already moved, once,
    // and Swirl shares the first noise read.
    vec3 n = liquidNoise(p);
    v = ridgeFrom(liquidNoise(p + ridgeFrom(n, .02) * .2 / uLiquidScale), .02) + turned(n.yz) + spiralCurrent(p);
  }
  // Speed is at most 1, so a step never travels further than its share of the amount.
  float speed = length(v);
  return speed > 1. ? v / speed : v;
}

`;

/** Rows of the baked current per frame height, fixed so every render size follows the same current. Fine noise takes more. */
export function currentRows(scale: number, detail: number): number {
  return scale * 2 ** (detail - 1) > 32 ? 1080 : 540;
}

/**
 * Liquid's current, baked once a frame: each picture pixel follows it through up to 16 double steps, and the noise
 * behind it costs far more than a texture read. `uCover` is the half extent it spans, in frame heights.
 */
export const currentFragment = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uCover;
${currentGLSL}
void main() { gl_FragColor = vec4(liquidCurrent((vUv * 2. - 1.) * uCover), 0., 1.); }`;

/** How far Luma Warp's softness blurs the driver (one sigma), in frame heights. */
export const lumaSigma = (soft: number) => soft * .08;

/**
 * Rows of Luma Warp's driver picture for a frame height: at least four per sigma so the blur stays smooth when it is
 * enlarged, at least an eighth of the frame so shrinking it skips no pixel, and in doubling steps so animating
 * Softness rarely resizes it. Softness 0 keeps every pixel.
 */
export function driverRows(soft: number, height: number): number {
  const need = Math.max(4 / Math.max(lumaSigma(soft), 1e-6), height / 8);
  return Math.min(height, 135 * 2 ** Math.max(0, Math.ceil(Math.log2(need / 135) - 1e-9)));
}

/**
 * Luma Warp's driver: the chosen channel in perceptual tone, rescaled above the threshold, then weighted by coverage so
 * a soft edge fades out, in red, and the coverage itself in green. Colour is premultiplied, so it is made straight
 * first. Each driver pixel averages the frame pixels under it.
 */
export const driverFragment = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uPixel;
uniform float uTaps, uLumaThreshold;
uniform int uLumaChannel;
vec2 driver(vec4 s) {
  if (s.a <= .001) return vec2(0.);
  vec3 c = clamp(s.rgb / s.a, 0., 1.);
  float tone;
  if (uLumaChannel == 0) tone = pow(dot(c, vec3(.2126, .7152, .0722)), 1. / 2.2);
  else if (uLumaChannel == 4) {
    vec3 p = pow(c, vec3(1. / 2.2));
    float high = max(p.r, max(p.g, p.b));
    tone = high > 0. ? (high - min(p.r, min(p.g, p.b))) / high : 0.;
  } else tone = pow(uLumaChannel == 1 ? c.r : uLumaChannel == 2 ? c.g : c.b, 1. / 2.2);
  return vec2(tone <= uLumaThreshold ? 0. : min(1., (tone - uLumaThreshold) / (1. - uLumaThreshold)), 1.) * min(s.a, 1.);
}
void main() {
  vec2 sum = vec2(0.);
  for (float y = .5; y < uTaps; y++) for (float x = .5; x < uTaps; x++) sum += driver(texture2D(uSource, vUv + (vec2(x, y) / uTaps - .5) * uPixel));
  gl_FragColor = vec4(sum / (uTaps * uTaps), 0., 1.);
}`;

/** One direction of the driver's Gaussian blur: 21 reads over 2.5 sigma each way. */
export const driverBlurFragment = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uStep;
void main() {
  vec2 sum = vec2(0.);
  float total = 0.;
  for (int i = -10; i <= 10; i++) { float x = float(i) * .25, w = exp(-.5 * x * x); sum += w * texture2D(uSource, vUv + x * uStep).rg; total += w; }
  gl_FragColor = vec4(sum / total, 0., 1.);
}`;

/**
 * The shared warp pass. Every warp adds to `warpedUv`, the one place a pixel's read position is decided,
 * so filtering, mirrored edges and colour fringes work the same for all of them.
 * Non-graphic sources are already in frame coordinates, so `vUv` is both the frame and the source position.
 * Mirror and Polar alone step into the layer's own space, through uLayerView, and back out.
 */
export const warpFragment = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uResolution, uBendDirection;
uniform float uAspect, uBendAmount, uBendScale, uBendFalloff, uBendChroma, uBendTurn;
uniform int uBendField, uBendDetail, uBendCount;
uniform vec3 uBendPoints[8];
uniform sampler2D uCurrent, uDriver;
uniform vec2 uCurrentCover;
uniform vec4 uCurrentScale;
uniform float uLiquidAmount, uLiquidTrail, uLiquidChroma;
uniform int uLiquidSteps;
uniform vec2 uLumaDirection;
uniform float uLumaAmount, uLumaSoft, uLumaChroma;
uniform int uLumaSource, uLumaMode;
uniform vec2 uPolarCentre;
uniform float uPolarRepeats, uPolarTravel;
uniform float uPolarAmount, uPolarTwist, uMirrorAmount, uMirrorTurn;
uniform int uPolarMode, uMirrorMode, uMirrorSegments;
uniform mat3 uLayerView, uLayerInverse;
uniform int uLayerMoved, uLayerBounded;
uniform vec2 uLayerExtent, uPictureInset;
${currentGLSL}const float PI = 3.14159265359;
const int WARP_TAPS = 4;
const int TRAIL_SAMPLES = 8;

// Per-type strength, so one Warp amount pushes about as far on every type. Measured in docs/warp-proof.md.
const float WAVES_GAIN = .55, NOISE_GAIN = 1.6, RIPPLE_GAIN = 1.8, MAGNETIC_GAIN = 2.4, PLASMA_GAIN = 1.25;

/** A strengthened field never pushes past the amount's own ceiling. */
vec2 withinReach(vec2 v) { float size = length(v); return size > 1. ? v / size : v; }

/** Waves: two sines along the chosen direction. Length is at most sqrt(.8 * .8 + .6 * .6) = 1, where both sines peak. */
vec2 wavesField(vec2 p) {
  vec2 across = vec2(-uBendDirection.y, uBendDirection.x);
  float k = TAU * uBendScale;
  return across * .8 * sin(k * dot(p, uBendDirection) + uBendTurn + uSeed)
    + uBendDirection * .6 * sin(k * .618 * dot(p, across) - uBendTurn + uSeed * 1.7);
}

float valueNoise(vec2 x) {
  vec2 i = floor(x), f = x - i;
  f = f * f * (3. - 2. * f);
  float low = mix(latticeValue(i), latticeValue(i + vec2(1., 0.)), f.x);
  float high = mix(latticeValue(i + vec2(0., 1.)), latticeValue(i + vec2(1., 1.)), f.x);
  return mix(low, high, f.y) * 2. - 1.;
}

/** Noise: each octave moves around a closed circle, so whole cycles return exactly. */
vec2 noiseField(vec2 p) {
  vec2 orbit = .5 * vec2(cos(uBendTurn), sin(uBendTurn)), sum = vec2(0.), start = vec2(uSeed * .37, uSeed * .73);
  float amplitude = 1., total = 0., frequency = uBendScale;
  for (int i = 0; i < uBendDetail; i++) {
    vec2 q = p * frequency + start + float(i) * 13.;
    sum += amplitude * vec2(valueNoise(q + orbit), valueNoise(q.yx - orbit.yx + 17.));
    total += amplitude; amplitude *= .5; frequency *= 2.;
  }
  return sum / total * .7071;
}

vec2 pointAt(int i) { return (uBendPoints[i].xy - .5) * vec2(uAspect, 1.); }

/** Ripple: rings spread from each point and fade with distance. */
vec2 rippleField(vec2 p) {
  vec2 sum = vec2(0.);
  float fade = mix(.5, 6., uBendFalloff);
  for (int i = 0; i < uBendCount; i++) {
    vec2 d = p - pointAt(i);
    float r = length(d);
    sum += uBendPoints[i].z * d / sqrt(r * r + .0025) * sin(TAU * uBendScale * r - uBendTurn) * exp(-r * fade);
  }
  sum *= RIPPLE_GAIN;
  return sum / sqrt(1. + dot(sum, sum));
}

/** Magnetic: points circle slowly, pulling and pushing the picture around them. */
vec2 magneticField(vec2 p) {
  vec2 sum = vec2(0.);
  float fade = mix(.5, 6., uBendFalloff) * uBendScale / 3.;
  for (int i = 0; i < uBendCount; i++) {
    float turn = uBendTurn + float(i) * 2.4;
    vec2 d = pointAt(i) + .06 * vec2(cos(turn), sin(turn)) - p;
    float r = length(d);
    sum += uBendPoints[i].z * d / sqrt(r * r + .01) * exp(-r * fade);
  }
  sum *= MAGNETIC_GAIN;
  return sum / sqrt(1. + dot(sum, sum));
}

/** Plasma: four interfering sines on each axis. */
vec2 plasmaField(vec2 p) {
  float k = TAU * uBendScale, t = uBendTurn, s = uSeed;
  float a = sin(k * p.x + t + s) + sin(k * .8 * p.y - t + 1.7 + s) + sin(k * .6 * (p.x + p.y) + 2. * t + 4.1) + sin(k * .7 * length(p + .3) - t);
  float b = sin(k * p.y + t + 2.3 + s) + sin(k * .8 * p.x + t + 5.1 - s) + sin(k * .6 * (p.x - p.y) - 2. * t + .9) + sin(k * .7 * length(p - .3) + t);
  return vec2(a, b) * .25 * .7071;
}

/** Twirl: the picture wound about the middle, tightest at the centre, winding and unwinding a little. The one field
 * worked out as a true turn, so it takes the amount itself. */
vec2 twirlMove(vec2 p) {
  float r = length(p), turn = uBendAmount * 9. * (.72 + .28 * cos(uBendTurn)) * exp(-r * r * mix(1.2, 12., uBendFalloff));
  float c = cos(turn), s = sin(turn);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y) - p;
}

/** Lenses: round glass balls that drift slowly and magnify what lies under them. Where two meet, one is in front. */
vec2 lensesField(vec2 p) {
  float size = min(.62 / sqrt(uBendScale), .45), inside = 1.;
  vec2 to = vec2(0.);
  for (int i = 0; i < uBendCount; i++) {
    float turn = uBendTurn + float(i) * 2.4;
    vec2 d = p - pointAt(i) - .12 * vec2(cos(turn), sin(turn) * .8);
    float r = length(d) / (size * (.6 + .4 * fract(float(i) * .618 + .3)));
    if (r < 1.) { inside = r; to = d; }
  }
  // Magnified in the middle and squeezed up at the rim. Pushed hard it turns the picture over, as a real ball does.
  return -to * 4.6 * sqrt(1. - inside * inside);
}

/** Zigzag: chevrons across the chosen direction, their points a little rounded. */
vec2 zigzagField(vec2 p) {
  float x = p.x * uBendDirection.x + p.y * uBendDirection.y, wave = asin(.985 * sin(TAU * uBendScale * x + uBendTurn + uSeed)) / 1.4;
  return vec2(-uBendDirection.y, uBendDirection.x) * wave * .8;
}

/** Panels: strips along the chosen direction, each sliding its own way and back. */
vec2 panelsField(vec2 p) {
  float strip = floor(dot(p, vec2(-uBendDirection.y, uBendDirection.x)) * uBendScale * 2. + uSeed);
  float own = latticeValue(vec2(strip, 7.)), pace = 1. + floor(latticeValue(vec2(strip, 23.)) * 2.);
  return uBendDirection * sin(pace * uBendTurn + TAU * own) * mix(.35, 1., latticeValue(vec2(strip, 41.)));
}

/** Ribbed glass: upright rods, each a strong lens across itself, sliding past the picture. */
vec2 ribbedField(vec2 p) {
  float x = dot(p, uBendDirection) * uBendScale * 2.5 + uBendTurn / TAU, l = fract(x) - .5;
  return uBendDirection * -l * 1.5 * (.35 + .65 * 4. * l * l);
}

vec2 bendField(vec2 p) {
  if (uBendField == 0) return wavesField(p) * WAVES_GAIN;
  if (uBendField == 1) return withinReach(noiseField(p) * NOISE_GAIN);
  if (uBendField == 2) return rippleField(p);
  if (uBendField == 3) return magneticField(p);
  if (uBendField == 6) return lensesField(p);
  if (uBendField == 7) return zigzagField(p);
  if (uBendField == 8) return panelsField(p);
  if (uBendField == 9) return ribbedField(p);
  return withinReach(plasmaField(p) * PLASMA_GAIN);
}

/** The current at a position: the baked field, or worked out in full for a read that strays past what it covers. */
vec2 currentAt(vec2 p) {
  if (abs(p.x) >= uCurrentCover.x || abs(p.y) >= uCurrentCover.y) return liquidCurrent(p);
  return texture2D(uCurrent, p * uCurrentScale.xy + uCurrentScale.zw).xy;
}

/** Trail samples behind the final position, as offsets so later warps carry them along. Slot 0 is the head. */
vec2 trailOffset[TRAIL_SAMPLES];
float trailWeight[TRAIL_SAMPLES];
int trailCount = 1;

/** How far red and blue read from green. Each effect adds its own movement, scaled by its own fringe control.
 * Mirror and Polar add nothing, so a large fold never inflates it. Set by warpedUv. */
vec2 warpFringe;

/** Follows the current in midpoint steps, each moving amount * .5 / steps of frame height. */
vec2 liquidUv(vec2 uv) {
  vec2 frame = vec2(uAspect, 1.), start = (uv - .5) * frame, p = start;
  vec2 path[TRAIL_SAMPLES];
  float h = uLiquidAmount * .5 / float(uLiquidSteps);
  // The trail reuses positions the integration already found, so it adds texture reads but no field evaluations.
  int count = uLiquidTrail > 0. ? (uLiquidSteps + 1 < TRAIL_SAMPLES ? uLiquidSteps + 1 : TRAIL_SAMPLES) : 1, next = 0;
  float stride = float(uLiquidSteps) / max(1., float(count - 1));
  for (int s = 0; s < uLiquidSteps; s++) {
    if (next < count - 1 && s == int(floor(float(next) * stride + .5))) { path[next] = p; next++; }
    p += currentAt(p + currentAt(p) * h * .5) * h;
  }
  trailCount = count;
  if (count > 1) {
    // Weights fall off exponentially from the head and sum to 1. At trail 0 the head has all of it.
    float falloff = uLiquidTrail * .8, weight = 1., total = 0.;
    for (int i = 0; i < count; i++) { trailWeight[i] = weight; total += weight; weight *= falloff; }
    for (int i = 0; i < count; i++) trailWeight[i] /= total;
    for (int i = 1; i < count; i++) trailOffset[i] = (path[count - 1 - i] - p) / frame;
  }
  warpFringe += (p - start) / frame * uLiquidChroma * .08;
  return p / frame + .5;
}

vec2 mirrored(vec2 uv);
vec2 heldUv(vec2 at);

/** The driver at one position, from the softened driver picture. The layer below melts the picture past its own soft
 * edge. This layer's driver is its picture, so it is read where the picture is read and divided by the softened
 * coverage: near its edge it keeps its level instead of fading toward the empty frame. */
float lumaRead(vec2 at) {
  if (uLumaSource == 1) return texture2D(uDriver, mirrored(at)).r;
  vec2 d = texture2D(uDriver, mirrored(heldUv(at))).rg;
  return d.r / max(d.g, .001);
}

/** The driver in x and its slope per frame height in yz, from one symmetric eight-read kernel. */
vec3 lumaField(vec2 at) {
  if (uLumaMode == 0) return vec3(lumaRead(at), 0., 0.);
  float reach = max(uLumaSoft * .03, .002);
  vec2 unit = reach / vec2(uAspect, 1.), slope = vec2(0.);
  for (int i = 0; i < 8; i++) {
    vec2 p = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : i == 3 ? vec2(0., -1.)
      : i == 4 ? vec2(.5, .5) : i == 5 ? vec2(-.5, .5) : i == 6 ? vec2(.5, -.5) : vec2(-.5, -.5);
    slope += lumaRead(at + p * unit) * (i < 4 ? 1. : 2.) * p;
  }
  return vec3(0., slope / (4. * reach));
}

/** Luma moves the read position by the driver. This layer's driver is read where earlier warps already put the pixel;
 * the layer below is not bent by them, so it is read at the pixel itself. Neither reads Luma's own result. */
vec2 lumaUv(vec2 uv) {
  vec2 frame = vec2(uAspect, 1.);
  vec3 field = lumaField(uLumaSource == 1 ? vUv : uv);
  // Empty pixels have no driver, so nothing outside this layer's picture moves.
  if (uLumaSource == 0) field *= min(texture2D(uSource, mirrored(heldUv(uv))).a, 1.);
  vec2 along = uLumaDirection * field.x;
  if (uLumaMode != 0) {
    // A full-tone change across a tenth of the frame nears full strength. The length stays under 1 and eases through 0.
    vec2 slope = field.yz * .1;
    slope /= sqrt(1. + dot(slope, slope));
    along = uLumaMode == 1 ? slope : vec2(-slope.y, slope.x);
  }
  vec2 move = along * uLumaAmount * .5 / frame;
  warpFringe += move * uLumaChroma * .08;
  return uv + move;
}

/** How the position leaving Mirror and Polar changes per screen pixel, worked out by hand. A screen derivative of a
 * folded or wrapped position is wrong on the pixels that straddle the line, so these stages never take one. */
vec2 readDx, readDy;
/** The position leaving Mirror and Polar, and the final head position. */
vec2 readBase, readHead;
/** How the later warps' move changes per screen pixel. */
vec2 moveDx, moveDy;
/** True when Mirror or Polar shaped this read. */
bool reshaped;
// Set while this pixel's Mirror and Polar read is held inside a bounded Image's picture.
bool pictureRead;
// Set for a pixel inside a bounded Image's picture under Mirror or Polar, while Warp, Liquid or Luma moves its read on.
bool pictureHold;

vec2 rotated(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

/** The shader's copy of foldAngle above: folds an angle into one mirrored wedge. */
float foldAngle(float angle, float segments) {
  float wedge = TAU / max(1., segments), a = mod(angle, wedge);
  return min(a, wedge - a);
}

/** Folds about the layer's centre, in height units so a wedge is a true angle at any frame shape. The position is
 * already in the layer's space. The mirror lines turn and the picture stays put. Left-right keeps the layer's left half
 * and Top-bottom its top half. */
vec2 mirrorUv(vec2 uv) {
  vec2 frame = vec2(uAspect, 1.), p = rotated((uv - .5) * frame, -uMirrorTurn);
  vec2 ax = rotated(readDx * frame, -uMirrorTurn), ay = rotated(readDy * frame, -uMirrorTurn);
  if (uMirrorMode == 3) {
    float r = length(p), wedge = TAU / float(uMirrorSegments), angle = r > 0. ? atan(p.y, p.x) : 0.;
    float folded = foldAngle(angle, float(uMirrorSegments)), side = mod(angle, wedge) > wedge * .5 ? -1. : 1.;
    vec2 e = r > 0. ? p / r : vec2(1., 0.), t = vec2(-e.y, e.x);
    vec2 E = vec2(cos(folded), sin(folded)), T = side * vec2(-E.y, E.x);
    ax = E * dot(e, ax) + T * dot(t, ax);
    ay = E * dot(e, ay) + T * dot(t, ay);
    p = E * r;
  } else if (uMirrorMode == 4) {
    // Tiles: every square of the grid is the middle one, turned over at each line.
    float side = 2.4 / float(uMirrorSegments);
    vec2 cell = floor(p / side + .5), flip = 1. - 2. * mod(abs(cell), 2.);
    p = (p - cell * side) * flip; ax *= flip; ay *= flip;
  } else if (uMirrorMode == 5) {
    // Triangles: reflected in the sides of the middle triangle until it lies inside. Every reflection brings it nearer.
    float inside = .9 / float(uMirrorSegments);
    for (int i = 0; i < 48; i++) {
      bool out_ = false;
      for (int k = 0; k < 3; k++) {
        float a = TAU * float(k) / 3. + PI * .5;
        vec2 n = vec2(cos(a), sin(a));
        float d = dot(p, n) - inside;
        if (d > 0.) { p -= 2. * d * n; ax -= 2. * dot(ax, n) * n; ay -= 2. * dot(ay, n) * n; out_ = true; }
      }
      if (!out_) break;
    }
  } else {
    vec2 flip = vec2(uMirrorMode != 1 && p.x > 0. ? -1. : 1., uMirrorMode != 0 && p.y < 0. ? -1. : 1.);
    p *= flip; ax *= flip; ay *= flip;
  }
  readDx = rotated(ax, uMirrorTurn) / frame;
  readDy = rotated(ay, uMirrorTurn) / frame;
  return rotated(p, uMirrorTurn) / frame + .5;
}

/** Moves from the plain position toward a polar one, in the layer's space. Radius and angle are in height units around
 * the centre, which the Polar controls offset from the layer's pivot, and the radius reaches 1 at the corner furthest
 * from it. To circle runs across the picture and back as the angle goes round, so the two ends of the turn meet on the
 * same column and there is no seam, at any amount. */
vec2 polarUv(vec2 uv) {
  vec2 frame = vec2(uAspect, 1.), ax = readDx * frame, ay = readDy * frame, target, tx, ty;
  float reach = length(.5 * frame + abs(uPolarCentre));
  if (uPolarMode == 2) {
    // Tunnel: depth is the log of the radius, so the picture keeps its shape all the way in. It repeats every 2, there
    // and back, so whole loops of travel close; a twist winds it into a spiral.
    vec2 p = (uv - .5) * frame - uPolarCentre;
    float r = length(p), safe = max(r, .012), depth = log(reach / safe) * uPolarRepeats / PI, turn = r > 0. ? atan(p.x, p.y) : 0.;
    float angle = turn + PI * uPolarTwist * depth / uPolarRepeats, wrapped = mod(angle + PI, TAU) - PI, side = wrapped < 0. ? -1. : 1.;
    vec2 outward = p / safe, around = vec2(p.y, -p.x) / (safe * safe);
    vec2 in_ = -vec2(dot(outward, ax), dot(outward, ay)) / safe * uPolarRepeats / PI * step(.012, r);
    vec2 turns = vec2(dot(around, ax), dot(around, ay)) + PI * uPolarTwist / uPolarRepeats * in_;
    target = vec2(abs(wrapped) / PI * uPolarRepeats, depth + uPolarTravel);
    tx = vec2(side * turns.x / PI * uPolarRepeats, in_.x);
    ty = vec2(side * turns.y / PI * uPolarRepeats, in_.y);
  } else if (uPolarMode == 3) {
    // Endless picture: the picture holds a smaller copy of itself, and so on inwards. Seen through a logarithm the copies
    // are a grid; turning that grid until a whole number of copies is lost each time round joins them into one spiral.
    vec2 p = (uv - .5) * frame - uPolarCentre;
    float r = max(length(p), .002), ratio = log(1. + 3. / uPolarRepeats), lost = (1. + floor(uPolarTwist + .5)) * ratio / TAU;
    vec2 at = vec2(log(r), atan(p.y, p.x)), w = vec2(at.x + at.y * lost - uPolarTravel * ratio * .5, at.y - at.x * lost);
    vec2 out_ = exp(w.x) * vec2(cos(w.y), sin(w.y));
    float copy = exp(-ratio * ceil(log(max(max(abs(out_.x) / frame.x, abs(out_.y)) * 2., 1e-6)) / ratio));
    // How far and which way a small step moves: the same in every direction, as the whole map only turns and grows.
    vec2 k = vec2(out_.x * p.x + out_.y * p.y, out_.y * p.x - out_.x * p.y) / (r * r) * copy;
    k = vec2(k.x + k.y * lost, k.y - k.x * lost);
    target = out_ * copy / frame + .5;
    tx = vec2(k.x * ax.x - k.y * ax.y, k.x * ax.y + k.y * ax.x) / frame;
    ty = vec2(k.x * ay.x - k.y * ay.y, k.x * ay.y + k.y * ay.x) / frame;
  } else if (uPolarMode == 0) {
    vec2 p = (uv - .5) * frame - uPolarCentre;
    // The floor keeps the footprint finite at the centre, where every angle meets.
    float r = length(p), safe = max(r, .5 / uResolution.y);
    float angle = (r > 0. ? atan(p.x, p.y) : 0.) + TAU * uPolarTwist * r / reach;
    float wrapped = mod(angle + PI, TAU) - PI, side = wrapped < 0. ? -1. : 1.;
    vec2 outward = p / safe, around = vec2(p.y, -p.x) / (safe * safe);
    float rx = dot(outward, ax), ry = dot(outward, ay);
    float turnX = dot(around, ax) + TAU * uPolarTwist * rx / reach, turnY = dot(around, ay) + TAU * uPolarTwist * ry / reach;
    target = vec2(abs(wrapped) / PI * uPolarRepeats, r / reach);
    tx = vec2(side * turnX / PI * uPolarRepeats, rx / reach);
    ty = vec2(side * turnY / PI * uPolarRepeats, ry / reach);
  } else {
    // Unroll: across the frame is the angle and up the frame is the radius.
    float r = uv.y * reach, angle = (uv.x - .5) * TAU + TAU * uPolarTwist * uv.y;
    vec2 outward = vec2(sin(angle), cos(angle)), around = vec2(cos(angle), -sin(angle));
    target = (uPolarCentre + r * outward) / frame + .5;
    tx = (outward * reach * readDx.y + around * r * TAU * (readDx.x + uPolarTwist * readDx.y)) / frame;
    ty = (outward * reach * readDy.y + around * r * TAU * (readDy.x + uPolarTwist * readDy.y)) / frame;
  }
  readDx = mix(readDx, tx, uPolarAmount);
  readDy = mix(readDy, ty, uPolarAmount);
  return mix(uv, target, uPolarAmount);
}

/** The picture rule for a bounded Image, in the layer's space: every Mirror and Polar read made from inside the
 * picture lands safely inside the picture, or the pixel keeps its own position. A read first folds back and forth
 * between the picture's true edges, as a full-frame layer's does at the frame's. */
vec2 foldPicture(vec2 at) {
  vec2 m = mod(at - .5 + .5 * uLayerExtent, 2. * uLayerExtent);
  return vec2(m.x > uLayerExtent.x ? 2. * uLayerExtent.x - m.x : m.x, m.y > uLayerExtent.y ? 2. * uLayerExtent.y - m.y : m.y) + .5 - .5 * uLayerExtent;
}

/** The nearest position whose filtered read touches picture only, so none mixes in the nothing past the edge. */
vec2 safePicture(vec2 at) {
  vec2 reach = .5 * uLayerExtent - uPictureInset;
  return clamp(at, .5 - reach, .5 + reach);
}

bool offFrame(vec2 at) { return at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.; }

/** One tap of a filtered read. Where a pixel squeezes much of the picture into itself, as at the middle of To circle,
 * its taps spread further than any inset. Under the picture rule each tap of the Mirror and Polar read is itself held
 * safely inside the picture, or falls back to the read's own centre. Later warps then carry it as they carry that centre. */
vec2 tapUv(vec2 at, vec2 offset) {
  if (!pictureRead) return at + offset;
  vec2 tap = (uLayerInverse * vec3(safePicture(foldPicture((uLayerView * vec3(readBase + offset, 1.)).xy)), 1.)).xy;
  return (offFrame(tap) ? readBase : tap) + (at - readBase);
}

/** The picture rule after a later warp. Mirror and Polar leave a pixel inside the picture with a safe read, or with
 * its own position: the last safe position. Warp, Liquid and Luma then move that read, and a colour fringe, a trail
 * sample or a filter tap moves it again, perhaps past the edge onto nothing. So with a later warp on, every position
 * the pixel reads is folded into the frame and held inside the picture once more, or falls back to the last safe
 * position if it still leaves the frame. Luma's driver from this layer is read through the same hold. */
vec2 heldUv(vec2 at) {
  if (!pictureHold) return at;
  // Folded into the frame first: that is where the source is, and it keeps a read that crosses the frame's edge
  // continuous with its neighbours. Folding into the picture can put it back past the frame when the picture runs off
  // it, so both folds run twice; one pass still tore a picture lying mostly off the frame.
  vec2 held = at;
  for (int i = 0; i < 2; i++) held = (uLayerInverse * vec3(safePicture(foldPicture((uLayerView * vec3(mirrored(held), 1.)).xy)), 1.)).xy;
  return offFrame(held) ? readBase : held;
}

/** Warp, Liquid and Luma, from a position Mirror and Polar have already set. */
vec2 laterUv(vec2 uv) {
  vec2 frame = vec2(uAspect, 1.), moved = uv;
  // Warp: amount 1 moves a pixel at most half the frame height.
  if (uBendAmount > 0.) {
    vec2 from = (moved - .5) * frame, move = (uBendField == 5 ? twirlMove(from) : bendField(from) * uBendAmount * .5) / frame;
    moved += move;
    warpFringe += move * uBendChroma * .08;
  }
  if (uLiquidAmount > 0.) moved = liquidUv(moved);
  if (uLumaAmount > 0.) moved = lumaUv(moved);
  return moved;
}

/** Where this pixel reads from. Warps compose here in order: Mirror, Polar, Warp, Liquid, Luma.
 * Not folded is the plain side of Mirror's crossfade. */
vec2 warpedUv(vec2 uv, bool folded) {
  warpFringe = vec2(0.);
  // Kept from before any branch, so every pixel of a 2x2 block takes these from the same code path.
  vec2 plainDx = dFdx(uv), plainDy = dFdy(uv);
  readDx = plainDx; readDy = plainDy;
  vec2 base = uv;
  reshaped = folded || uPolarAmount > 0.;
  pictureRead = false; pictureHold = false;
  // Skipped at a default transform unless the layer is a bounded Image, so a full-frame read takes exactly the path it always did.
  bool inLayer = reshaped && uLayerMoved == 1;
  vec2 own = inLayer ? (uLayerView * vec3(uv, 1.)).xy : uv;
  // A bounded Image ends at its own edge: Cover puts that past the layer box on one axis, and Contain inside it.
  // Pixels beyond it take no fold, so no stray copy of the picture appears there.
  vec2 edgeLow = .5 - .5 * uLayerExtent, edgeHigh = .5 + .5 * uLayerExtent;
  // They stay marked as reshaped, so a 2x2 block on that edge keeps its worked-out footprint and not the jump between them.
  bool beyond = inLayer && uLayerBounded == 1 && (own.x < edgeLow.x || own.x > edgeHigh.x || own.y < edgeLow.y || own.y > edgeHigh.y);
  if (reshaped && !beyond) {
    if (inLayer) {
      mat2 toLayer = mat2(uLayerView);
      base = own; readDx = toLayer * readDx; readDy = toLayer * readDy;
    }
    if (folded) base = mirrorUv(base);
    if (uPolarAmount > 0.) base = polarUv(base);
    if (inLayer) {
      // The picture rule: inside a bounded Image, the read folds at the picture's edge and lands safely inside it.
      vec2 atEdge = uLayerBounded == 1 ? foldPicture(base) : base;
      if (uLayerBounded == 1) base = safePicture(atEdge);
      mat2 toFrame = mat2(uLayerInverse);
      base = (uLayerInverse * vec3(base, 1.)).xy; readDx = toFrame * readDx; readDy = toFrame * readDy;
      if (uLayerBounded == 1) {
        // Or the pixel keeps its own position. A read at the edge that never left its own pixel is exact where it is,
        // so a kept side stays plain to its last pixel. And source past the frame does not exist, so a fold that needs
        // it is not taken and the picture never vanishes.
        vec2 away = abs((uLayerInverse * vec3(atEdge, 1.)).xy - uv) * uResolution;
        bool onOwn = atEdge != safePicture(atEdge) && away.x < .5 && away.y < .5;
        if (onOwn || offFrame(base)) { base = uv; readDx = plainDx; readDy = plainDy; }
        else pictureRead = true;
        pictureHold = uBendAmount > 0. || uLiquidAmount > 0. || uLumaAmount > 0.;
      }
    }
  }
  readBase = base;
  // Where a 2x2 block straddles a fold, a screen derivative of the later move cancels between the mirrored pixels.
  // Those pixels step the later warps along their own side of the fold instead.
  vec2 baseDx = (dFdx(base) - readDx) * uResolution, baseDy = (dFdy(base) - readDy) * uResolution;
  bool straddles = reshaped && (uBendAmount > 0. || uLiquidAmount > 0. || uLumaAmount > 0.)
    && (dot(baseDx, baseDx) > .0625 || dot(baseDy, baseDy) > .0625);
  vec2 stepX = vec2(0.), stepY = vec2(0.), warped = base;
  // One call in a loop: the later warps are large, and the head read comes last so its fringe and trail are the ones kept.
  for (int i = straddles ? 0 : 2; i < 3; i++) {
    vec2 from = i == 0 ? base + readDx : i == 1 ? base + readDy : base;
    warpFringe = vec2(0.);
    warped = laterUv(from);
    if (i == 0) stepX = warped - from;
    else if (i == 1) stepY = warped - from;
  }
  readHead = warped;
  vec2 move = warped - base;
  moveDx = dFdx(move); moveDy = dFdy(move);
  if (straddles) {
    vec2 sideX = stepX - move, sideY = stepY - move;
    if (dot(sideX, sideX) > dot(moveDx, moveDx)) moveDx = sideX;
    if (dot(sideY, sideY) > dot(moveDy, moveDy)) moveDy = sideY;
  }
  return warped;
}

/** Folds a position back into the frame, so a push past the edge shows picture rather than a streak or a gap. */
vec2 mirrored(vec2 uv) {
  vec2 m = mod(uv, 2.);
  return vec2(m.x > 1. ? 2. - m.x : m.x, m.y > 1. ? 2. - m.y : m.y);
}

struct Gathered { vec3 covered; vec3 light; float alpha; };

void gather(vec2 uv, float weight, inout Gathered g, inout float peak) {
  vec4 s = texture2D(uSource, mirrored(heldUv(uv)));
  g.alpha += s.a * weight;
  // Light with no coverage has no straight colour to bound, so it passes as it is.
  if (s.a > .001) { g.covered += s.rgb * weight; peak = max(peak, max(s.r, max(s.g, s.b)) / s.a); }
  else g.light += s.rgb * weight;
}

/** How far the grid of reads spreads for this footprint. Zero while a pixel covers at most one source texel. */
vec2 tapReach(vec2 footprint) {
  float widest = max(footprint.x, footprint.y);
  if (WARP_TAPS == 1 || widest <= 1.) return vec2(0.);
  return footprint * 1.25 / uResolution * smoothstep(1., 1.5, widest);
}

vec2 tapPosition(int i) {
  return i == 0 ? vec2(.125, .375) : i == 1 ? vec2(-.375, .125) : i == 2 ? vec2(-.125, -.375) : vec2(.375, -.125);
}

/** One tap while a pixel covers at most one source texel. Past that, a rotated grid of four whose
 * spread grows from nothing, so squeezed detail does not sparkle and the change never shows.
 * The grid spans 1.25 footprints: a plain box still lets a fine checker shimmer. */
Gathered readAt(vec2 uv, vec2 footprint, float weight, inout float peak) {
  Gathered g = Gathered(vec3(0.), vec3(0.), 0.);
  vec2 reach = tapReach(footprint);
  if (reach == vec2(0.)) { gather(uv, weight, g, peak); return g; }
  for (int i = 0; i < 4; i++) gather(tapUv(uv, reach * tapPosition(i)), .25 * weight, g, peak);
  return g;
}

/** A tail sample takes the same filtered read as the head and adds to its running total. */
void addTail(vec2 uv, vec2 footprint, float weight, inout Gathered sum, inout float peak) {
  Gathered t = readAt(uv, footprint, weight, peak);
  sum.covered += t.covered; sum.light += t.light; sum.alpha += t.alpha;
}

/** Texels this position covers per screen pixel, along the source's axes. Without Mirror or Polar this is the plain
 * screen derivative. With them, the turn or reflection they apply is taken out first: it moves pixels without
 * squeezing them, so a reflected side filters exactly like the kept side at every mirror angle. */
vec2 footprintOf(vec2 at) {
  if (!reshaped) {
    vec2 wide = fwidth(at) * uResolution;
    // Lenses, Panels and Ribbed glass break the picture at their edges. A jump there is a cut, not a squeeze.
    return uBendAmount > 0. && (uBendField == 6 || uBendField >= 8) && max(wide.x, wide.y) > 12. ? vec2(1.) : wide;
  }
  vec2 tail = at - readHead;
  vec2 x = (readDx + moveDx + dFdx(tail)) * uResolution, y = (readDy + moveDy + dFdy(tail)) * uResolution;
  vec2 bx = readDx * uResolution, by = readDy * uResolution;
  float side = bx.x * by.y - bx.y * by.x < 0. ? -1. : 1.;
  // The nearest pure turn to the base's change, after undoing any reflection.
  vec2 turn = vec2(bx.x + side * by.y, bx.y - side * by.x);
  float size = length(turn);
  turn = size > 0. ? turn / size : vec2(1., 0.);
  vec2 alongX = turn.x * x - side * turn.y * y, alongY = turn.y * x + side * turn.x * y;
  return abs(alongX) + abs(alongY);
}

/** One complete filtered read of the layer, folded by Mirror or not. */
void picture(bool folded) {
  vec2 warped = warpedUv(vUv, folded);
  vec2 footprint = footprintOf(warped);
  float peak = 0.;
  // Every trail sample takes the same filtered read, so the most a squeezed, fringed pixel can read is
  // 3 * 8 * 4 = 96. An unsqueezed pixel reads once per sample: 8, or 24 with fringe.
  bool fringed = warpFringe != vec2(0.);
  float head = trailCount > 1 ? trailWeight[0] : 1.;
  Gathered g = readAt(warped, footprint, head, peak);
  Gathered r = g, b = g;
  if (fringed) { r = readAt(warped + warpFringe, footprint, head, peak); b = readAt(warped - warpFringe, footprint, head, peak); }
  float tailPeak = 0.;
  for (int i = 1; i < trailCount; i++) {
    vec2 at = warped + trailOffset[i], spread = footprintOf(at);
    addTail(at, spread, trailWeight[i], g, tailPeak);
    if (fringed) { addTail(at + warpFringe, spread, trailWeight[i], r, tailPeak); addTail(at - warpFringe, spread, trailWeight[i], b, tailPeak); }
  }
  // The tail loosens the fringe bound only as far as the trail is turned up, so a faint trail cannot jump it.
  if (trailCount > 1) peak = mix(peak, max(peak, tailPeak), uLiquidTrail);
  vec3 covered = g.covered, light = g.light;
  if (fringed) {
    // Red and blue read other pixels than the alpha, so at a soft edge colour can outrun coverage.
    // Only that change is bounded, by the brightest straight colour read, so over-range light stays.
    // Uncovered light always passes, and counts against the room left for covered colour.
    light = vec3(r.light.r, g.light.g, b.light.b);
    vec3 room = max(vec3(g.alpha * peak), g.covered + g.light) - light;
    covered = min(vec3(r.covered.r, g.covered.g, b.covered.b), max(room, vec3(0.)));
  }
  gl_FragColor = vec4(covered + light, g.alpha);
}

/** Mirror's amount crossfades two complete reads, each already filtered and bounded. Premultiplied mixing adds no light.
 * At 0 only the plain read runs and at 1 only the mirrored one. */
void main() {
  picture(uMirrorAmount > 0.);
  if (uMirrorAmount > 0. && uMirrorAmount < 1.) {
    vec4 mirroredPicture = gl_FragColor;
    picture(false);
    gl_FragColor = mix(gl_FragColor, mirroredPicture, uMirrorAmount);
  }
}
`;
