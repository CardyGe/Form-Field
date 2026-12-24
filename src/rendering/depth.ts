/**
 * The Depth finishes. Depth, Raster lines and Point cloud read a height out of the picture itself (its light, softened; no camera, no model) and
 * look at it from an angle; Light rays spill its bright parts outward from a point. All are functions of the picture and the loop
 * phase alone, so every frame draws the same however it is reached, and loops close exactly.
 */
import type { Layer } from '../shared/types';
import { moves } from '../react/links';

type Params = Record<string, number>;
type Shown = Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>;

/** What stands nearest the eye. */
export const DEPTH_FROM = ['Bright', 'Dark', 'Warm colours'];
export const DEPTH_VIEWS = ['Picture', 'Depth map'];
export const RASTER_COLOURS = ['Picture', 'White', 'Palette'];
export const POINTS_FORMS = ['Sheet', 'Ball', 'Tunnel'];
/** The most dots a cloud can hold; a very wide wall gets fewer rows' worth rather than more dots. */
export const POINTS_DOTS = 220_000;
export const RASTER_ROWS = 200;
export const RASTER_COLUMNS = 420;

export const supportsDepth = (layer: Pick<Layer, 'kind'>): boolean => layer.kind !== 'graphic';
const running = (layer: Shown, key: string) => supportsDepth(layer) && ((layer.params[key] ?? 0) > 0 || moves(layer, key));
export const popActive = (layer: Shown): boolean => running(layer, 'popAmount');
export const rasterActive = (layer: Shown): boolean => running(layer, 'rasterAmount');
export const raysActive = (layer: Shown): boolean => running(layer, 'rayAmount');
export const pointsActive = (layer: Shown): boolean => running(layer, 'pointsAmount');
export const neonActive = (layer: Shown): boolean => running(layer, 'neonAmount');
export const depthActive = (layer: Shown): boolean => popActive(layer) || rasterActive(layer) || pointsActive(layer) || neonActive(layer) || raysActive(layer);

/** Whether a control applies, given the layer's other choices: only an effect's amount while it is off. */
export function depthControlVisible(layer: Shown, key: string): boolean {
  if (['popAmount', 'rasterAmount', 'pointsAmount', 'neonAmount', 'rayAmount'].includes(key)) return true;
  const has = (k: string) => (layer.params[k] ?? 0) !== 0 || moves(layer, k);
  if (key.startsWith('pop')) return popActive(layer) && (key !== 'popTurns' || has('popSway')) && (key !== 'popLightAngle' || has('popLight') || has('popShadow'));
  if (key.startsWith('raster')) return rasterActive(layer) && (key !== 'rasterTurns' || has('rasterSway'));
  if (key.startsWith('points')) return pointsActive(layer) && (key !== 'pointsTurns' || has('pointsSway') || has('pointsScatter')) && (key !== 'pointsFocus' || has('pointsBlur')) && (key !== 'pointsTravel' || Math.round(layer.params.pointsForm ?? 0) === 2);
  if (key.startsWith('neon')) {
    const flow = Math.round(layer.params.neonFlow ?? 0), hairs = has('neonLength') && has('neonTrail');
    return neonActive(layer) && (hairs || !['neonHair', 'neonFlow', 'neonAngle', 'neonCurl', 'neonScale', 'neonCycles', 'neonPulses'].includes(key)) && (key !== 'neonAngle' || flow === 1) && (key !== 'neonCurl' || flow > 0);
  }
  return raysActive(layer) && (key !== 'rayTurns' || has('rayStreaks') || has('raySway'));
}

/** Where the eye leans, in frame heights: a set lean plus a whole number of slow circles per loop. */
export function popView(p: Params, phase: number): [number, number] {
  const turn = Math.round(p.popTurns ?? 1) * phase, sway = p.popSway ?? 0;
  return [(p.popTiltX ?? 0) + sway * Math.sin(turn), (p.popTiltY ?? 0) + sway * .6 * Math.cos(turn)];
}

/** How far the lines have moved on, as a part of one line's place: whole lines per loop leave the last frame meeting the first. */
export function rasterShift(perLoop: number, phase: number): number {
  const at = Math.round(perLoop) * phase / (Math.PI * 2);
  return at - Math.floor(at);
}

const common = /* glsl */`
precision highp float;
varying vec2 vUv;
// Half the eye's brightness, half the strongest channel: a deep blue still has some height.
float value(vec3 c) { return sqrt(clamp(mix(dot(c, vec3(.2126, .7152, .0722)), max(c.r, max(c.g, c.b)), .5), 0., 1.)); }
`;

/** The height map: red, 0 far to 1 near. Transparent parts lie at the back. */
export const heightFragment = common + /* glsl */`
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uFrom;
void main() {
  float h = 0.;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec4 c = texture2D(uSource, vUv + (vec2(float(x), float(y)) - .5) * uTexel * .5);
    vec3 rgb = c.rgb / max(c.a, 1e-4);
    float v = value(rgb);
    if (uFrom > 1.5) v = clamp(.5 + .5 * (rgb.r * .8 + rgb.g * .2 - rgb.b) / max(max(rgb.r, max(rgb.g, rgb.b)), .02), 0., 1.) * smoothstep(0., .25, v);
    else if (uFrom > .5) v = 1. - v;
    h += v * clamp(c.a, 0., 1.);
  }
  gl_FragColor = vec4(h * .25, 0., 0., 1.);
}`;

export const heightBlurFragment = common + /* glsl */`
uniform sampler2D uSource;
uniform vec2 uStep;
void main() {
  float sum = 0., weight = 0.;
  for (int i = -8; i <= 8; i++) { float t = float(i) / 3.2, w = exp(-.5 * t * t); sum += texture2D(uSource, vUv + uStep * t).r * w; weight += w; }
  gl_FragColor = vec4(sum / weight, 0., 0., 1.);
}`;

/** Depth: walks each line of sight down through the height map to the first thing it meets, then lights and shades what it found. */
export const popFragment = common + /* glsl */`
uniform sampler2D uSource, uHeight;
uniform vec2 uView;
uniform float uAspect, uDeep, uOn, uBulge, uSteps, uLight, uShadow, uFog, uMap;
uniform vec2 uSun;
vec2 fold(vec2 q) { return 1. - abs(1. - mod(q, 2.)); }
float height(vec2 q) {
  float h = texture2D(uHeight, fold(q)).r;
  if (uSteps < .5) return h;
  float s = h * uSteps, f = fract(s);
  return (floor(s) + smoothstep(.42, .58, f)) / uSteps;
}
void main() {
  vec2 shape = vec2(uAspect, 1.), lean = (uView + (vUv - .5) * shape * uBulge) * uDeep / shape;
  // Near things slide with the eye and far ones against it, so the middle depth stays put.
  float high = 1., low = 1., steps = clamp(ceil(length(lean * shape) * 300.), 6., 64.);
  // A step about every four pixels at 1080 lines: a short line of sight needs few.
  for (int i = 1; i <= 64; i++) {
    low = max(1. - float(i) / steps, 0.);
    if (height(vUv - lean * (low - .5)) >= low) break;
    high = low;
  }
  for (int i = 0; i < 6; i++) { float mid = (high + low) * .5; if (height(vUv - lean * (mid - .5)) >= mid) low = mid; else high = mid; }
  float t = low;
  vec2 q = vUv - lean * (t - .5);
  vec4 found = texture2D(uSource, fold(q));
  vec2 e = vec2(1. / uAspect, 1.) * (uSteps < .5 ? 5. : 3.) / 1080.;
  vec2 slope = vec2(height(q + vec2(e.x, 0.)) - height(q - vec2(e.x, 0.)), height(q + vec2(0., e.y)) - height(q - vec2(0., e.y))) / (2. * e * shape);
  vec3 normal = normalize(vec3(-slope * uDeep * .9, 1.)), sun = normalize(vec3(uSun, .75));
  float lit = max(dot(normal, sun), 0.) / sun.z;
  float shine = pow(max(dot(normal, normalize(sun + vec3(0., 0., 1.))), 0.), 36.) * (1. - normal.z) * 5.;
  float dark = 0.;
  if (uShadow * uOn > 0.) for (int i = 1; i <= 14; i++) {
    float s = float(i) / 14.; s *= s;
    dark = max(dark, (height(q + uSun / shape * s * uDeep * 1.1) - t - s * .75) * 5. * (1.2 - s));
  }
  vec3 rgb = found.rgb * mix(1., min(lit, 2.2), min(uLight, 1.) * uOn);
  rgb += (found.rgb * .8 + found.a * .12) * shine * uLight * uOn;
  rgb *= 1. - clamp(dark, 0., 1.) * uShadow * uOn;
  rgb *= mix(1., pow(clamp(t, 0., 1.), 1.4) * 1.15, uFog * uOn);
  rgb = mix(rgb, vec3(t * t) * found.a, uMap * uOn);
  gl_FragColor = vec4(rgb, found.a);
}`;

/** Raster lines: each vertex is a place along a line (x), the line (y) and its part (z): 0 and 1 the surface to the next line, 2 and 3 the line's two sides. */
export const rasterVertex = /* glsl */`
uniform sampler2D uSource, uHeight;
uniform float uAspect, uLines, uShift, uTall, uWidth, uColumns;
uniform vec2 uTilt, uTurn, uPixels;
varying vec3 vAt;
varying float vSide, vLine;
const float EYE = 2.4;
// The sheet runs on past the picture's sides, mirrored, so its far corners still reach the frame's.
vec2 on(float u, float y) { return vec2(1. - abs(1. - abs(u)), 1. - clamp(y, 0., 1.)); }
vec4 place(float u, float y) {
  float h = texture2D(uHeight, on(u, y)).r;
  // The sheet leans back; it is made taller to match, so it still fills the frame.
  vec3 p = vec3((u - .5) * uAspect * 1.12, (.5 - y) * 1.4 / max(uTilt.x, .42), (h - .3) * uTall);
  p = vec3(p.x, p.y * uTilt.x + p.z * uTilt.y, p.z * uTilt.x - p.y * uTilt.y);
  p = vec3(p.x * uTurn.x + p.z * uTurn.y, p.y, p.z * uTurn.x - p.x * uTurn.y);
  // The far edge falls short as the sheet leans, so it is raised to meet the top of the frame.
  p.y += uTilt.y * .11;
  float w = max(EYE - p.z, .2);
  return vec4(p.xy * EYE * 2. / vec2(uAspect, 1.), 0., w);
}
void main() {
  float part = position.z, along = position.x * 1.4 - .2, y = (position.y + uShift + (part < .5 ? 1. : 0.) - .5) / uLines;
  vec4 at = place(along, y);
  vLine = step(1.5, part); vSide = 0.;
  if (part > 1.5) {
    float d = 1.4 / uColumns;
    vec4 a = place(along - d, y), b = place(along + d, y);
    vec2 run = (b.xy / b.w - a.xy / a.w) * uPixels, across = normalize(vec2(-run.y, run.x) + vec2(0., 1e-5));
    float half_ = uWidth * .5 * clamp(EYE / at.w, .5, 2.) + 1.;
    vSide = (part > 2.5 ? 1. : -1.) * half_;
    at.xy += across * vSide / uPixels * 2. * at.w;
  }
  vAt = vec3(on(along, y), clamp(min(y * uLines, (1. - y) * uLines), 0., 1.));
  gl_Position = at;
}`;
export const rasterFragment = /* glsl */`
precision highp float;
uniform sampler2D uSource, uHeight;
uniform float uWidth, uSurface, uColour, uCount;
uniform vec3 uPalette[6];
varying vec3 vAt;
varying float vSide, vLine;
void main() {
  vec4 c = texture2D(uSource, vAt.xy);
  float h = texture2D(uHeight, vAt.xy).r;
  if (vLine < .5) { gl_FragColor = vec4(c.rgb * uSurface * vAt.z, c.a); return; }
  // Where the layer is see-through, so are its lines and the sheet between them.
  vec3 ink = c.rgb * 1.5 + .025 * c.a;
  if (uColour > 1.5) { float at = clamp(h, 0., .999) * (uCount - 1.); int i = int(at); ink = mix(uPalette[i], uPalette[i + 1 < int(uCount) ? i + 1 : i], fract(at)) * (.12 + 1.5 * h * h) * c.a; }
  else if (uColour > .5) ink = vec3(.05 + 1.25 * h * h) * c.a;
  float cover = clamp(uWidth * .5 + .5 - abs(vSide), 0., 1.) * min(uWidth, 1.) * vAt.z;
  gl_FragColor = vec4(ink * cover, c.a * cover);
}`;

/** Point cloud: every dot takes its colour and height from the picture and hangs in space on a sheet, a ball or a tunnel wall. */
export const pointsVertex = /* glsl */`
uniform sampler2D uSource, uHeight;
uniform float uAspect, uRows, uColumns, uTotal, uForm, uTall, uScatter, uSize, uLines, uBlur, uFocus, uFog, uDrift, uTravel, uColour, uCount;
uniform vec2 uTilt, uTurn;
uniform vec3 uPalette[6];
varying vec3 vInk;
varying float vPx;
const float EYE = 2.4, TAU = 6.28318530718;
float hash(uint n) { n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16; return float(n >> 8) / 16777216.; }
float tri(float x) { return 1. - abs(1. - mod(x, 2.)); }
void main() {
  uint id = uint(gl_VertexID);
  float i = float(gl_VertexID);
  vec3 loose = vec3(hash(id * 3u + 1u), hash(id * 3u + 2u), hash(id * 3u + 3u));
  // Each loose dot circles its own place, one whole turn per sway, so the loop closes.
  vec3 drift = (loose - .5) * .7 + .3 * vec3(cos(uDrift + TAU * loose.y), sin(uDrift + TAU * loose.z), sin(uDrift + TAU * loose.x)) * loose.z;
  vec2 at; vec3 p;
  // Dots a golden angle apart cover a ball or a tube evenly.
  float round_ = mod(i * .61803398875, 1.), along = (i + .5) / uTotal;
  if (uForm < .5) {
    vec2 grid = (vec2(mod(i, uColumns), floor(i / uColumns)) + .5) / vec2(uColumns, uRows) + (loose.xy - .5) * uScatter * 1.5 / vec2(uColumns, uRows);
    at = clamp(grid, 0., 1.);
    float h = texture2D(uHeight, at).r;
    p = vec3((grid.x - .5) * uAspect * 1.04, (grid.y - .5) * 1.04, (h - .35) * uTall);
  } else if (uForm < 1.5) {
    float y = 1. - 2. * along, ring = sqrt(max(1. - y * y, 0.));
    at = vec2(tri(round_ * 4.), .5 + asin(clamp(y, -1., 1.)) / 3.14159265);
    float h = texture2D(uHeight, at).r;
    p = vec3(ring * cos(TAU * round_), y, ring * sin(TAU * round_)) * (.36 + (h - .3) * uTall * .42);
  } else {
    float deep = fract(along + uTravel);
    at = vec2(tri(round_ * 4.), tri(along * 4.));
    float h = texture2D(uHeight, at).r;
    p = vec3(vec2(cos(TAU * round_), sin(TAU * round_)) * (.75 - h * uTall * .55), EYE - .1 - deep * 7.);
  }
  p += drift * uScatter * (uForm > 1.5 ? .5 : .35);
  vec4 c = texture2D(uSource, at);
  float h = texture2D(uHeight, at).r;
  if (uForm < 1.5) {
    p.xz = vec2(p.x * uTurn.x + p.z * uTurn.y, p.z * uTurn.x - p.x * uTurn.y);
    p.yz = vec2(p.y * uTilt.x + p.z * uTilt.y, p.z * uTilt.x - p.y * uTilt.y);
  } else {
    // Down a tunnel, turning rolls the tube and leaning steers the far end.
    p.xy = vec2(p.x * uTurn.x - p.y * uTurn.y, p.x * uTurn.y + p.y * uTurn.x);
    p.y += uTilt.y * (EYE - p.z) * .12;
  }
  float w = EYE - p.z;
  if (w < .12 || c.a < .004) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vInk = vec3(0.); vPx = 1.; return; }
  gl_Position = vec4(p.xy * EYE * 2. / vec2(uAspect, 1.), 0., w);
  float sharp = uSize * uLines / 1080. * (.55 + .9 * h) * min(EYE / w, 5.) * (uForm > 1.5 ? 1.5 : 1.);
  float soft = uBlur * abs(1. / w - 1. / max(EYE - uFocus, .3)) * EYE * uLines * .05;
  float px = clamp(sqrt(sharp * sharp + soft * soft), 1., uLines * .06);
  vec3 ink = c.rgb * 1.6 + .012 * c.a;
  if (uColour > 1.5) { float to = clamp(h, 0., .999) * (uCount - 1.); int k = int(to); ink = mix(uPalette[k], uPalette[k + 1 < int(uCount) ? k + 1 : k], fract(to)) * (.08 + 1.8 * h * h) * c.a; }
  else if (uColour > .5) ink = vec3(.03 + 1.5 * h * h) * c.a;
  // A dot spread wider is dimmer by as much, and so is one crowded by its neighbours, so size and blur never blow the picture out.
  float cell = uLines * uLines * uAspect / uTotal * (uForm > .5 ? .8 : 1.) * pow(EYE / w, 2.);
  ink *= min(sharp * sharp / (px * px), 1.) * min(1., 1.6 * cell / max(sharp * sharp * .785, .01));
  ink *= mix(1., clamp(uForm > 1.5 ? 4.2 / (w + .7) * smoothstep(7.3, 4., w) : pow(clamp(1.1 + p.z * 1.1, 0., 1.6), 2.), 0., uForm > 1.5 ? 2.6 : 1.6), uFog);
  if (uForm > 1.5) ink *= smoothstep(.12, .5, w);
  vInk = ink; vPx = px + 1.;
  gl_PointSize = px + 1.;
}`;
export const pointsFragment = /* glsl */`
precision highp float;
varying vec3 vInk;
varying float vPx;
void main() {
  vec3 light = vInk * clamp((vPx * .5 - length(gl_PointCoord - .5) * vPx), 0., 1.);
  gl_FragColor = vec4(light, clamp(max(light.r, max(light.g, light.b)), 0., 1.));
}`;

/** The bright parts that throw rays, at half size. */
export const rayBrightFragment = common + /* glsl */`
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uFrom, uWhite;
void main() {
  vec3 sum = vec3(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec3 c = max(texture2D(uSource, vUv + (vec2(float(x), float(y)) - .5) * uTexel * .5).rgb, vec3(0.));
    float v = value(c);
    sum += mix(c, vec3(v * v), uWhite) * smoothstep(uFrom, min(uFrom + .3, 1.), v);
  }
  gl_FragColor = vec4(sum * .25, 1.);
}`;
/** One of three rounds of eight reads towards the centre, each round eight times finer: 512 reads' worth of smooth light. */
export const raySpreadFragment = common + /* glsl */`
uniform sampler2D uSource;
uniform vec2 uCentre;
uniform float uReach;
void main() {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float t = float(i) / 8. * uReach;
    vec2 at = mix(vUv, uCentre, t);
    if (at == clamp(at, 0., 1.)) sum += texture2D(uSource, at).rgb * (1. - t);
  }
  gl_FragColor = vec4(sum / 8., 1.);
}`;
export const rayMixFragment = common + /* glsl */`
uniform sampler2D uSource, uRays;
uniform vec2 uCentre, uDrift;
uniform float uAspect, uAmount, uStreaks, uDim, uSeed;
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777216.;
}
float noise(vec2 p) {
  vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x), mix(hash(c + vec2(0., 1.)), hash(c + vec2(1., 1.)), f.x), f.y);
}
void main() {
  vec4 c = texture2D(uSource, vUv);
  vec3 light = texture2D(uRays, vUv).rgb;
  // Shafts: noise read round a circle, so it meets itself, and moved round another, so the loop does too.
  vec2 way = (vUv - uCentre) * vec2(uAspect, 1.); way /= max(length(way), 1e-4);
  float shaft = noise(way * 9. + uDrift * 2. + uSeed) * .65 + noise(way * 23. - uDrift * 3. + uSeed + 40.) * .35;
  light *= mix(1., smoothstep(.32, .72, shaft) * 2.1, uStreaks) * uAmount;
  // Light needs no surface to land on, so over a gap it shows as itself.
  float a = max(c.a, clamp(max(light.r, max(light.g, light.b)), 0., 1.));
  gl_FragColor = vec4(c.rgb * (1. - uDim * min(uAmount * 4., 1.)) + light, a);
}`;
