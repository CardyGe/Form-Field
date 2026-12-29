import { BLENDS } from './mix';

/** Dark, middle and bright parts, each let through by its own amount; exactly the picture when all are 1. A strong colour counts as bright. */
const eq = /* glsl */`
vec3 eq(vec3 c, vec3 gain) {
  float l = sqrt(min(max(c.r, max(c.g, c.b)), 1.)), dark = 1. - smoothstep(.2, .5, l), bright = smoothstep(.55, .85, l);
  return c * (1. + dot(vec3(dark, 1. - dark - bright, bright), gain - 1.));
}`;

/**
 * Deck 1 into deck 2, in linear light over black. Every style gives exactly deck 1 at 0 and exactly deck 2 at 1.
 */
export const mixFragment = /* glsl */`${eq}
uniform vec3 uEqOne, uEqTwo;
uniform sampler2D uOne, uTwo;
uniform float uFader, uAspect, uTime;
uniform vec2 uLevel;
uniform int uStyle;
vec2 fold(vec2 p) { return 1. - abs(mod(p, 2.) - 1.); }
vec3 one(vec2 p) { vec4 c = texture2D(uOne, fold(p)); return eq(max(c.rgb, 0.) * c.a, uEqOne) * uLevel.x; }
vec3 two(vec2 p) { vec4 c = texture2D(uTwo, fold(p)); return eq(max(c.rgb, 0.) * c.a, uEqTwo) * uLevel.y; }
float light(vec3 c) { return sqrt(min(dot(c, vec3(.2126, .7152, .0722)), 1.)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * .5 + noise(p * 2.03 + 7.1) * .28 + noise(p * 4.1 + 3.7) * .15 + noise(p * 8.3) * .07; }
// Round the lines of a slow field, so what it carries flows instead of tearing.
float slow(vec2 p) { return noise(p) * .7 + noise(p * 2.1 + 5.3) * .3; }
vec2 swirl(vec2 p) { float e = .05, n = slow(p); return vec2(slow(p + vec2(0., e)) - n, n - slow(p + vec2(e, 0.))) / e; }
// Both whole in the middle, laid over each other as light: two bright pictures fill up instead of burning out. The curve is the
// eye's: a tenth of the light already looks like a third.
vec3 both(vec3 a, vec3 b, float t) { a = min(a, 1.) * pow(min(1., 2. - 2. * t), 1.8); b = min(b, 1.) * pow(min(1., 2. * t), 1.8); return a + b - a * b; }

vec3 melt(vec2 uv, float t) {
  vec2 q = vec2(uv.x * uAspect, uv.y), s = swirl(q * 1.6 + uTime * .06), e = vec2(.045 / uAspect, .045), warp = vec2(1. / uAspect, 1.);
  // Each picture is pushed along by the light of the other one.
  vec2 toOne = vec2(light(one(uv + vec2(e.x, 0.))) - light(one(uv - vec2(e.x, 0.))), light(one(uv + vec2(0., e.y))) - light(one(uv - vec2(0., e.y))));
  vec2 toTwo = vec2(light(two(uv + vec2(e.x, 0.))) - light(two(uv - vec2(e.x, 0.))), light(two(uv + vec2(0., e.y))) - light(two(uv - vec2(0., e.y))));
  vec2 out1 = (s * .2 + toTwo * .07) * warp * t, in2 = (s * .2 + toOne * .07) * warp * (1. - t);
  return both(one(uv + out1), two(uv - in2), smoothstep(0., 1., t));
}
vec3 burn(vec2 uv, float t) {
  float n = clamp((cloud(vec2(uv.x * uAspect, uv.y) * 2.6 + uTime * .05) - .22) / .56, 0., 1.), soft = .09, cut = mix(-soft * 2., 1. + soft * 2., t);
  float m = 1. - smoothstep(cut - soft, cut + soft, n), edge = m * (1. - m) * 4.;
  vec3 a = one(uv), b = two(uv);
  return mix(a, b, m) + max(a, b) * edge * 1.6;
}
vec3 grow(vec2 uv, float t) {
  vec3 a = one(uv), b = two(uv);
  // What is bright in the new picture comes first, what is bright in the old one goes last; the noise keeps black from turning all at once.
  float order = clamp(.55 * light(b) + .3 * (1. - light(a)) + .3 * (cloud(vec2(uv.x * uAspect, uv.y) * 3. + 9.) - .5), 0., 1.), soft = .16, cut = mix(.95 + soft, -soft, t);
  return mix(a, b, smoothstep(cut - soft, cut + soft, order));
}
vec3 zoom(vec2 uv, float t) {
  vec2 p = uv - .5; float a2 = t * t, b2 = (1. - t) * (1. - t); vec3 a = vec3(0.), b = vec3(0.);
  float jitter = hash(gl_FragCoord.xy * .013 + .5);
  for (int i = 0; i < 12; i++) {
    float k = (float(i) + jitter) / 12.;
    a += one(.5 + p * (1. - a2 * (.35 + .5 * k)));
    b += two(.5 + p * (1. + b2 * (.4 + .9 * k)));
  }
  return both(a / 12., b / 12., smoothstep(.12, .88, t));
}
void main() {
  float t = uFader; vec3 c;
  if (t <= 0.) c = one(vUv);
  else if (t >= 1.) c = two(vUv);
  else if (uStyle == ${BLENDS.melt.index}) c = melt(vUv, t);
  else if (uStyle == ${BLENDS.burn.index}) c = burn(vUv, t);
  else if (uStyle == ${BLENDS.light.index}) c = grow(vUv, t);
  else if (uStyle == ${BLENDS.zoom.index}) c = zoom(vUv, t);
  else if (uStyle == ${BLENDS.cut.index}) c = t < .5 ? one(vUv) : two(vUv);
  else c = both(one(vUv), two(vUv), t);
  gl_FragColor = vec4(c, 1.);
}`;

/** The last step on every way out: the guard's dimming, sRGB, a dither too small to see, and Blackout. */
export const showFragment = /* glsl */`${eq}
uniform vec3 uEq;
uniform sampler2D uImage;
uniform float uGain, uRedScale, uDark, uFlip;
void main() {
  vec4 s = texture2D(uImage, uFlip > .5 ? vec2(vUv.x, 1. - vUv.y) : vUv);
  vec3 c = clamp(eq(max(s.rgb, 0.) * s.a, uEq), 0., 1.);
  if (uGain < 1. || uRedScale < 1.) c = (vec3(dot(c, vec3(.2126, .7152, .0722))) * (1. - uRedScale) + c * uRedScale) * uGain;
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  gl_FragColor = vec4(clamp(c + dither / 255., 0., 1.) * (1. - uDark), 1.);
}`;
