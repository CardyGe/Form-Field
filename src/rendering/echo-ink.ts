/** How an echo is coloured and how it falls apart. Signal Melt's poses and the Afterimage instrument share it. Age runs 0 (now) to 1 (gone). */
export const echoInkGLSL = /* glsl */`
uniform vec3 uEchoInk[5];
/** Colour is age: the palette in its own order, first to last. */
vec3 ageInk(float age) {
  float t = clamp(age * 1.18, 0., 1.) * 4.; int i = int(min(floor(t), 3.));
  return mix(uEchoInk[i], uEchoInk[i + 1], smoothstep(.1, .9, t - float(i)));
}
float echoHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float echoNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(echoHash(i), echoHash(i + vec2(1., 0.)), f.x), mix(echoHash(i + vec2(0., 1.)), echoHash(i + 1.), f.x), f.y);
}
/** The wash inside goes first. */
float washLife(float age) { return pow(1. - smoothstep(.0, .72, age), 1.3); }
/** The outline stays, then breaks into scraps. The tear belongs to the pose (seed), so it never shimmers. p in picture heights. */
float lineLife(vec2 p, float age, float seed, float tear) {
  float n = echoNoise(p * 13. + seed * 61.7) * .65 + echoNoise(p * 37. + seed * 17.3) * .35;
  float gone = tear * smoothstep(.5, 1., age) * .8;
  return smoothstep(gone - .06, gone + .06, n + .06 * step(gone, 0.)) * (1. - smoothstep(.86, 1., age));
}
/** Old lines crackle: how far this point is pushed aside, in picture heights. */
vec2 crackle(vec2 p, float age, float seed, float tear) {
  return (vec2(echoNoise(p * 55. + seed * 31.), echoNoise(p * 55. + seed * 47. + 9.)) - .5) * .016 * tear * age * age;
}
/** A line of light: white-hot in the middle while it is new. */
vec3 hotLine(vec3 ink, float line, float age) { return mix(ink, vec3(max(ink.r, max(ink.g, ink.b))), .38 * line * line * (1. - .5 * age)) * line; }`;
