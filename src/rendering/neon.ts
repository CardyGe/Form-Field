/**
 * Neon trails: finds the edges of the picture, lights them up as thin lines and combs glowing hairs out of them along a slow
 * current. Nothing is kept between frames: every hair is walked back to the edge it grows from, so any frame draws the same
 * however it is reached, and loops close exactly.
 */
export const NEON_FLOWS = ['Swirls', 'Wind', 'Outward', 'Spiral'];
export const NEON_COLOURS = ['Picture', 'White', 'Palette', 'Spectrum'];
/** A hair is walked in two rounds, fine steps inside coarse ones, so 32 reads do the work of 192. */
export const NEON_FINE = 8, NEON_COARSE = 24;

const common = /* glsl */`
precision highp float;
varying vec2 vUv;
const float TAU = 6.28318530718;
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777216.;
}
float noise(vec2 p) {
  vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x), mix(hash(c + vec2(0., 1.)), hash(c + vec2(1., 1.)), f.x), f.y);
}
`;

/** A small copy as the eye weighs it, softened one way at a time: broad shapes stay, grain goes. Alpha rides along, so cut-out shapes have edges too. */
export const neonSoftFragment = common + /* glsl */`
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uFirst;
void main() {
  vec4 sum = vec4(0.); float weight = 0.;
  for (int i = -5; i <= 5; i++) {
    float t = float(i) / 2.2, w = exp(-.5 * t * t);
    vec4 c = texture2D(uSource, vUv + uStep * t);
    sum += (uFirst > .5 ? sqrt(clamp(c, 0., 1.)) : c) * w; weight += w;
  }
  gl_FragColor = sum / weight;
}`;

/** Which way the hairs lie at every place, one unit long. */
export const neonFlowFragment = common + /* glsl */`
uniform float uAspect, uKind, uCurl, uScale, uTurn, uSeed;
uniform vec2 uAngle;
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.), base = vec2(0.), at = p * uScale + uSeed * .37 + .4 * vec2(cos(uTurn), sin(uTurn));
  float r = max(length(p), .02), e = .02;
  if (uKind > 2.5) base = (p + vec2(-p.y, p.x) * 1.4) / r;
  else if (uKind > 1.5) base = p / r;
  else if (uKind > .5) base = uAngle;
  // A quarter turn of a slope runs along the noise's contours, so the hairs swirl without bunching up.
  vec2 slope = vec2(noise(at + vec2(e, 0.)) - noise(at - vec2(e, 0.)), noise(at + vec2(0., e)) - noise(at - vec2(0., e))) / (2. * e);
  vec2 v = base * 1.2 + vec2(-slope.y, slope.x) * (uKind < .5 ? 1. : uCurl) + 1e-4;
  gl_FragColor = vec4(v / max(length(v), 1e-3), 0., 1.);
}`;

/** The edges, one thin line each: only where the change is steepest across itself. */
export const neonEdgeFragment = common + /* glsl */`
uniform sampler2D uSource, uSoft;
uniform vec2 uStep;
uniform float uFrom, uAcross, uColour, uCount, uAspect, uTurn, uSeed;
uniform vec3 uPalette[6];
vec3 slope(vec2 at) {
  vec4 l = texture2D(uSoft, at - vec2(uStep.x, 0.)), r = texture2D(uSoft, at + vec2(uStep.x, 0.)), d = texture2D(uSoft, at - vec2(0., uStep.y)), u = texture2D(uSoft, at + vec2(0., uStep.y));
  vec4 gx = r - l, gy = u - d;
  // The direction of the channel that changes most, the strength of all of them.
  vec4 size = gx * gx + gy * gy;
  float most = max(max(size.x, size.y), max(size.z, size.w));
  vec2 way = size.x == most ? vec2(gx.x, gy.x) : size.y == most ? vec2(gx.y, gy.y) : size.z == most ? vec2(gx.z, gy.z) : vec2(gx.w, gy.w);
  return vec3(way, sqrt(most + dot(size, vec4(.25))));
}
void main() {
  vec3 g = slope(vUv);
  vec2 across = g.xy / max(length(g.xy), 1e-5) * uStep;
  // Compared as far out as the softening reaches, so a soft edge still gives one thin line.
  vec2 out_ = across * uAcross;
  float near = max(slope(vUv + out_).z, slope(vUv - out_).z), ridge = smoothstep(-.1, .12, (g.z - near) / max(g.z, 1e-4));
  float line = ridge * smoothstep(uFrom, uFrom * 1.8 + .04, g.z);
  vec4 c = texture2D(uSource, vUv), s = texture2D(uSoft, vUv + across * 1.5);
  // The brighter side's colour at full strength: a dim edge still makes a bright line.
  vec3 ink = max(max(c.rgb / max(c.a, 1e-3), s.rgb * s.rgb), vec3(0.));
  float top = max(ink.r, max(ink.g, ink.b));
  ink = pow(ink / max(top, 1e-3), vec3(1.35)) * (.55 + .75 * sqrt(clamp(top, 0., 1.)));
  if (uColour > 2.5) ink = pow(max(.5 + .5 * cos(TAU * (vUv.x * .5 + vUv.y * .35 + .3 * noise(vUv * 3. + uSeed) + vec3(0., .33, .67)) - uTurn), vec3(0.)), vec3(1.6)) * 1.3;
  else if (uColour > 1.5) { float at = clamp(noise(vUv * vec2(uAspect, 1.) * 3.5 + uSeed) * 1.5 - .25, 0., .999) * (uCount - 1.); int i = int(at); ink = mix(uPalette[i], uPalette[i + 1 < int(uCount) ? i + 1 : i], fract(at)) * 1.2; }
  else if (uColour > .5) ink = vec3(1.);
  gl_FragColor = vec4(ink * line, line);
}`;

/** One round of the walk back along the current, keeping the brightest edge met. The first round also picks which places grow a hair. */
export const neonWalkFragment = common + /* glsl */`
uniform sampler2D uSource, uFlow;
uniform float uAspect, uStep, uHair, uTurn, uPulses, uFirst, uSeed, uLines;
uniform int uCount;
void main() {
  vec2 at = vUv, shape = vec2(1. / uAspect, 1.);
  vec3 best = vec3(0.);
  float whole = uStep * float(uCount);
  for (int i = 0; i < uCount; i++) {
    float t = float(i) / float(uCount);
    vec3 c = texture2D(uSource, at).rgb;
    if (uFirst > .5) {
      // Hairs stand about three pixels apart and keep their places, so a moving edge combs through them.
      if (uHair > 0.) c *= mix(1., smoothstep(.6, .9, noise(at * vec2(uAspect, 1.) * uLines / 3.2 + uSeed)) * 1.7, uHair);
    } else {
      c *= exp(-2.6 * t) * (1. - t);
      if (uPulses != 0.) { float beat = .5 + .5 * cos(TAU * (t * 2.5 + noise(at * 7. + uSeed) * 2.) - uPulses * uTurn); c *= .25 + 1.35 * beat * beat * beat; }
    }
    best = max(best, c);
    vec2 v = texture2D(uFlow, at).xy, mid = at - v * shape * uStep * .5;
    at -= texture2D(uFlow, mid).xy * shape * uStep;
    if (at != clamp(at, 0., 1.)) break;
  }
  gl_FragColor = vec4(best, 1.);
}`;

export const neonMixFragment = common + /* glsl */`
uniform sampler2D uSource, uEdges, uTrails;
uniform float uAmount, uPicture, uLine, uTrail;
void main() {
  vec4 c = texture2D(uSource, vUv);
  vec3 light = (texture2D(uEdges, vUv).rgb * uLine * 2. + texture2D(uTrails, vUv).rgb * uTrail * 1.6) * uAmount;
  gl_FragColor = vec4(c.rgb * mix(1., uPicture, uAmount) + light, max(c.a, clamp(max(light.r, max(light.g, light.b)), 0., 1.)));
}`;
