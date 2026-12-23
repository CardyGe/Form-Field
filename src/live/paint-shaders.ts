/**
 * Paint: movement lays wet paint on a canvas that keeps its history.
 * Style reference: Memo Akten, Body Paint.
 *
 * Three things make it read as paint rather than as marks:
 *   - a wind field: gestures leave momentum behind, so paint keeps flowing and smearing;
 *   - strokes: particles that follow the wind and people's outlines, each a row of brush hairs carrying two colours;
 *   - thickness: the paint has ridges that catch the light, and is wet and glossy before it dries.
 *
 * Particles live in two float textures:
 *   A: position xy (uv), velocity xy (uv per second)
 *   B: age 0..1, life in seconds (0 = resting), colour position 0..1, random seed
 */
const ASPECT = 'vec2(16. / 9., 1.)';
const common = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
// A slowly turning swirl with no sources or sinks, in two sizes.
vec2 swirl(vec2 p, float t) {
  p *= ${ASPECT};
  vec2 a = vec2(cos(p.y * 7. + t * .31) * sin(p.x * 5. - t * .23), -cos(p.x * 5. - t * .23) * sin(p.y * 7. + t * .31));
  vec2 b = vec2(cos(p.y * 17. - t * .47) * sin(p.x * 13. + t * .37), -cos(p.x * 13. + t * .37) * sin(p.y * 17. - t * .47));
  return a + b * .45;
}`;
const palette = /* glsl */`
uniform vec3 uPalette[5];
vec3 pigment(float c) {
  c = fract(c) * 5.;
  int i = int(mod(floor(c), 5.));
  return mix(uPalette[i], uPalette[i == 4 ? 0 : i + 1], smoothstep(.25, .75, fract(c)));
}`;

/** Wind: where gestures push it, it takes their speed; then it carries itself along, spreads and dies down. uv per second. */
export const windFragment = /* glsl */`
uniform sampler2D uWind, uFlow; uniform float uStep, uPush, uCalm; uniform vec2 uTexel;
void main() {
  vec2 here = texture2D(uWind, vUv).xy;
  vec2 p = vUv - here * uStep;
  vec2 w = texture2D(uWind, p).xy;
  vec2 around = (texture2D(uWind, p + vec2(uTexel.x, 0.)).xy + texture2D(uWind, p - vec2(uTexel.x, 0.)).xy
    + texture2D(uWind, p + vec2(0., uTexel.y)).xy + texture2D(uWind, p - vec2(0., uTexel.y)).xy) * .25;
  w = mix(w, around, .5);
  vec3 flow = texture2D(uFlow, vUv).rgb;
  w = mix(w, flow.rg * 30. * uPush, clamp(flow.b * uStep * 30., 0., 1.));
  w *= exp(-uStep * uCalm);
  float border = smoothstep(0., .04, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)));
  gl_FragColor = vec4(clamp(w, vec2(-1.5), vec2(1.5)) * border, 0., 1.);
}`;

/**
 * The way a brush wants to travel round somebody: along their outline, leaning in or out in slow regions, so a person
 * standing still is painted too. In Reverse it leans outward and reaches across the wall. uv per second.
 */
const contour = /* glsl */`
uniform sampler2D uBody; uniform float uReverse;
vec2 contour(vec2 p, float t) {
  vec4 body = texture2D(uBody, p);
  float lean = mix(1.45, .95, uReverse) + (noise(p * vec2(3.2, 1.8) + t * .06) - .5) * mix(1.1, 1.5, uReverse);
  float side = noise(p * vec2(1.6, .9) + vec2(7.3, t * .03)) > .5 ? 1. : -1.;
  vec2 along = mat2(cos(lean), side * sin(lean), -side * sin(lean), cos(lean)) * body.gb;
  float near = uReverse > .5 ? exp(-max(body.r, 0.) * 1.6) : smoothstep(.06, -.01, body.r) * 1.5;
  return along * near * body.a * mix(.13, .24, uReverse) / ${ASPECT};
}`;

/** Flight, death and birth. */
export const particleFragment = /* glsl */`
layout(location = 1) out highp vec4 outB;
uniform sampler2D uA, uB, uFlow, uWind;
uniform float uStep, uTime, uSeed, uResponse, uStroke, uSpread, uColourChange, uReady;
${common}
${contour}
// Even random numbers for births: the noise hash above gathers near zero, which made every rare thing common.
uint roll;
float random() { roll = roll * 747796405u + 2891336453u; uint w = ((roll >> ((roll >> 28u) + 4u)) ^ roll) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.; }
void main() {
  roll = uint(gl_FragCoord.x) + uint(gl_FragCoord.y) * 1973u + floatBitsToUint(uSeed) * 26699u; random();
  vec4 A = texture2D(uA, vUv), B = texture2D(uB, vUv);
  vec2 pos = A.xy, vel = A.zw; float age = B.x, life = B.y, colour = B.z, seed = B.w;
  if (life > 0. && age < 1.) {
    // A stroke is carried by the wind and the outline it is near, and turned by the swirl, so it curves instead of flying straight.
    vec2 wind = texture2D(uWind, pos).xy;
    vec2 carried = wind * 1.15 + swirl(pos + seed * .15, uTime) * (length(wind * ${ASPECT}) * .5 + .02) / ${ASPECT} + contour(pos, uTime) * (.5 + uStroke);
    vel = mix(vel, carried, 1. - exp(-1.5 * uStep));
    pos += vel * uStep; vel *= exp(-.5 * uStep); age += uStep / life;
    if (any(lessThan(pos, vec2(-.05))) || any(greaterThan(pos, vec2(1.05)))) age = 1.;
  } else {
    // Resting: look at one random place. The more it moves there, the likelier a stroke starts.
    vec2 q = vec2(random(), random());
    vec3 flow = texture2D(uFlow, q).rgb;
    vec4 body = texture2D(uBody, q);
    // With people found, strokes start on them (in Reverse, just outside them); a still person is painted slowly.
    float on = uReverse > .5 ? smoothstep(-.02, 0., body.r) * smoothstep(.1, .02, body.r) : smoothstep(.015, -.01, body.r);
    float where = mix(1., mix(.03, 1., on), uReady * body.a);
    float still = on * body.a * uReady * mix(.012, .006, uReverse);
    float chance = clamp((flow.b * where * mix(.0011, .0036, uReverse) + still) * sqrt(uResponse) * uStep * 5., 0., 1.);
    life = 0.; age = 1.; pos = vec2(-1.); vel = vec2(0.);
    if (random() < chance) {
      float r1 = random(), r2 = random(), r3 = random();
      // Direction comes mostly from the wind, which is the movement smoothed over space and time. Measured
      // point by point, movement reads as pushing straight out of every edge, which gives fur instead of strokes.
      vec2 wind = texture2D(uWind, q).xy * ${ASPECT};
      vec2 moved = wind + flow.rg * ${ASPECT} * 9. + contour(q, uTime) * ${ASPECT} * 1.4;
      float amount = length(moved);
      // Where there is change but no clear direction, throw paint any way round.
      float anyWay = (r3 - .5) * 6.2831853;
      vec2 heading = amount > 1e-3 ? moved / amount : vec2(cos(anyWay), sin(anyWay));
      float turn = (r1 - .5) * uSpread * .8;
      heading = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * heading;
      float speed = (.4 + .6 * r2) * (.15 + .85 * uStroke) * (.16 + 1.3 * clamp(amount / .5, 0., 1.));
      pos = q; vel = heading * speed / ${ASPECT};
      age = 0.; life = mix(1.1, 3.4, r3) * (.6 + .8 * uStroke);
      // Neighbouring strokes share a colour; one in eight is loaded with another, as a painter would.
      colour = uTime * uColourChange * .12 + q.x * .22 + q.y * .3 + (noise(q * 2.4 + uTime * .05) - .5) * .4 + (r2 - .5) * .05;
      colour = fract(colour + (random() < .06 ? .42 : 0.));
      seed = random();
    }
  }
  gl_FragColor = vec4(pos, vel);
  outB = vec4(age, life, colour, seed);
}`;

export const restFragment = /* glsl */`
layout(location = 1) out highp vec4 outB;
void main() { gl_FragColor = vec4(-1., -1., 0., 0.); outB = vec4(1., 0., 0., 0.); }`;

/**
 * The canvas before new strokes. Paint where the wind blows is dragged along, like a wet brush through it, and all of it
 * fades to the ground. The second picture is the paint itself: r how thick it is, g how wet, both settling as it dries.
 */
export const canvasFragment = /* glsl */`
layout(location = 1) out highp vec4 outPaint;
uniform sampler2D uCanvas, uPaint, uFlow, uWind;
uniform float uKeep, uSink, uStep, uTime, uDry; uniform vec3 uGround;
${common}
void main() {
  vec2 wind = texture2D(uWind, vUv).xy;
  float blowing = length(wind * ${ASPECT});
  // Paint that is barely pushed stays exactly where it is: moving it by less than a pixel, every frame, would only blur it.
  vec2 carry = (wind * .28 + swirl(vUv, uTime) * blowing * .16 / ${ASPECT}) * smoothstep(.06, .22, blowing);
  vec2 from = vUv - carry * uStep;
  // A proportional fade never quite arrives, and its faint tail is easy to see on a projector.
  // The small fixed step finishes it, so the wall returns to exactly the ground.
  vec3 left = (texture2D(uCanvas, from).rgb - uGround) * uKeep;
  gl_FragColor = vec4(uGround + sign(left) * max(abs(left) - uSink, 0.), 1.);
  vec4 paint = texture2D(uPaint, from);
  outPaint = vec4(paint.r * uKeep * exp(-uStep * .12), paint.g * exp(-uStep * uDry), 0., 1.);
}`;

/** The canvas as it is seen: paint thick enough to catch the light, glossy while it is wet and quieter once it has dried. */
export const paintLightFragment = /* glsl */`
uniform sampler2D uCanvas, uPaint, uBody; uniform vec2 uTexel; uniform vec3 uGround; uniform float uReverse;
float thick(vec2 o) { return texture2D(uPaint, vUv + o * uTexel).r; }
void main() {
  vec3 c = texture2D(uCanvas, vUv).rgb; vec4 paint = texture2D(uPaint, vUv);
  vec2 slope = vec2(thick(vec2(1.2, 0.)) - thick(vec2(-1.2, 0.)), thick(vec2(0., 1.2)) - thick(vec2(0., -1.2)));
  vec2 broad = vec2(thick(vec2(5., 0.)) - thick(vec2(-5., 0.)), thick(vec2(0., 5.)) - thick(vec2(0., -5.)));
  vec3 n = normalize(vec2(slope * 1.5 + broad * .55).xyy * vec3(1., 1., 0.) + vec3(0., 0., 1.)), light = normalize(vec3(-.5, .75, .75));
  float wet = clamp(paint.g, 0., 1.), covered = smoothstep(.02, .2, paint.r);
  float face = max(dot(n, light), 0.) / light.z, shine = pow(max(dot(n, normalize(light + vec3(0., 0., 1.))), 0.), 42.);
  vec3 lit = c * mix(1., .25 + .75 * face * face, covered) * mix(1., mix(.2, 1.15, wet), covered * (1. - uGround.r * .7));
  lit += (c * .7 + .12) * shine * covered * (.06 + .8 * wet) * .8 * step(.0008, dot(slope, slope) + dot(broad, broad));
  // The room is lit from the people, so whoever is here now stands out from everything painted before.
  vec4 body = texture2D(uBody, vUv);
  float lamp = uReverse > .5 ? .3 + .95 * exp(-max(body.r, 0.) * 2.6) : .13 + 1.1 * smoothstep(.022, -.008, body.r) + .3 * exp(-max(body.r, 0.) * 7.);
  gl_FragColor = vec4(lit * mix(1., lamp, covered * body.a * (1. - uGround.r * .6)), 1.);
}`;
export const fillFragment = /* glsl */`
layout(location = 1) out highp vec4 outPaint;
uniform vec3 uGround;
void main() { gl_FragColor = vec4(uGround, 1.); outPaint = vec4(0., 0., 0., 1.); }`;
export const zeroFragment = /* glsl */`void main() { gl_FragColor = vec4(0.); }`;

/** One brush mark per particle, from where it was to where it is. Most are narrow; a few are broad. */
export const streakVertex = /* glsl */`
attribute vec2 ref;
uniform sampler2D uA, uB; uniform vec2 uSize; uniform float uStep, uWidth;
${palette}
varying vec4 vMark; varying vec3 vColour, vOther; varying vec3 vBrush;
void main() {
  vec4 A = texture2D(uA, ref), B = texture2D(uB, ref);
  if (B.y <= 0. || B.x >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 to = A.xy * uSize, from = (A.xy - A.zw * uStep) * uSize, along = to - from;
  float reach = length(along);
  // A stroke that has stopped leaves nothing.
  if (reach < .12) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 dir = along / reach, side = vec2(-dir.y, dir.x);
  // The brush presses down, then lifts: the mark swells and tapers to a point.
  float width = uWidth * mix(.16, 1., pow(B.w, 2.2)) * pow(smoothstep(0., .16, B.x), .7) * mix(1., .35, smoothstep(.55, 1., B.x)) + 1.2;
  float cap = min(width * .16, 5.);
  vec2 p = from + dir * (position.x * (reach + cap * 2.) - cap) + side * position.y * width;
  float shade = fract(B.w * 7.31);
  vColour = pigment(B.z) * (.8 + .4 * shade); vOther = pigment(B.z + .05 + .07 * shade) * (.75 + .5 * shade);
  vMark = vec4(position.x * (reach + cap * 2.) - cap - reach * .5, position.y, reach * .5 + cap * .5, width);
  vBrush = vec3(B.w * 91.7, B.x, cap);
  gl_Position = vec4(p / uSize * 2. - 1., 0., 1.);
}`;
/** The brush: a row of hairs, each with its own load of two colours, running dry towards the end of the stroke. */
export const streakFragment = /* glsl */`
layout(location = 1) out highp vec4 outPaint;
varying vec4 vMark; varying vec3 vColour, vOther; varying vec3 vBrush;
uniform float uBristle;
float hair(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(fract(sin(i * 127.1 + vBrush.x) * 4375.85), fract(sin((i + 1.) * 127.1 + vBrush.x) * 4375.85), f); }
void main() {
  float across = vMark.y, width = vMark.w;
  float hairs = .6 * hair(across * min(width * .34, 15.) + 31.) + .4 * hair(across * min(width * .8, 41.) + 77.);
  float edge = smoothstep(.5, .5 - max(.06, 1.2 / width), abs(across) + (hairs - .5) * .1);
  float end = 1. - smoothstep(vMark.z - vBrush.z, vMark.z + vBrush.z * .5, abs(vMark.x));
  float dry = smoothstep(.3, 1., vBrush.y) * (.55 + .45 * uBristle) + uBristle * .16;
  float load = smoothstep(dry - .16, dry + .1, hairs + .1) * smoothstep(0., .04, vBrush.y);
  float alpha = edge * end * load * .93;
  vec3 colour = mix(vColour, vOther, smoothstep(.45, .75, hair(across * 5. + 11.)));
  // Paint is pushed to the edges of the mark and stands in ridges between the hairs.
  float ridge = .45 + .75 * hairs + .5 * smoothstep(.26, .46, abs(across));
  gl_FragColor = vec4(colour * (.86 + .28 * hairs), alpha);
  outPaint = vec4(ridge * smoothstep(2., 16., width), 1., 0., alpha);
}`;
