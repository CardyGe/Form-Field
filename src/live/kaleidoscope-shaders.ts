/**
 * What Live's Kaleidoscope folds. A room folded straight from the camera is mostly dull wall, so the look makes a jewel out
 * of the people first: bands of palette light opening out of their outline, each a gradient with a bright lip, and the
 * camera's own light and shade inside them. A video file is folded as it is.
 */
import { kaleidoscopeGLSL } from '../rendering/kaleidoscope-glsl';

/** One texel: xy the middle of the person being folded, z how much of the camera's height their picture takes, w anybody there. */
export const aimFragment = /* glsl */`
uniform sampler2D uPeople, uBefore; uniform float uReady, uStep;
void main() {
  vec4 before = texture2D(uBefore, vec2(.5));
  vec3 sum = vec3(0.), all = vec3(0.); float squares = 0.;
  for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) {
    vec2 q = (vec2(float(x), float(y)) + .5) / vec2(32., 18.), off = (q - before.xy) * vec2(16. / 9., 1.);
    float p = smoothstep(.3, .7, texture2D(uPeople, q).r) * uReady;
    // It stays with one person instead of the gap between two, and goes to whoever is left when they leave.
    float near = p * exp(-dot(off, off) * 14.);
    sum += vec3(q, 1.) * near; squares += q.y * q.y * near; all += vec3(q, 1.) * p;
  }
  bool there = all.z > 1.5;
  vec3 from = sum.z > 1.5 ? sum : all;
  vec2 middle = there ? from.xy / from.z : vec2(.5);
  float tall = there && sum.z > 1.5 ? sqrt(max(squares / sum.z - middle.y * middle.y, 0.)) * 4.4 : .8;
  gl_FragColor = mix(before, vec4(middle, there ? clamp(tall, .42, 1.) : 1., there ? 1. : 0.), 1. - exp(-uStep / .45));
}`;

export const jewelFragment = /* glsl */`
uniform sampler2D uImage, uBody, uAim; uniform vec3 uRamp[5]; uniform float uTime, uPlain;
vec3 linear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 ring(float t) {
  t = fract(t) * 5.; int i = int(floor(t)) % 5; float f = fract(t);
  return mix(uRamp[i], uRamp[(i + 1) % 5], f * f * (3. - 2. * f));
}
void main() {
  vec3 seen = clamp(texture2D(uImage, vUv).rgb, 0., 1.);
  if (uPlain > .5) { gl_FragColor = vec4(linear(seen), 1.); return; }
  vec4 aim = texture2D(uAim, vec2(.5));
  vec2 want = aim.xy + (vUv - .5) * aim.z, p = clamp(want, vec2(.002), vec2(.998));
  vec4 body = texture2D(uBody, p);
  vec2 q = (vUv - .5) * vec2(16. / 9., 1.);
  // Nobody there: the same bands, opening out of slow drifting shapes.
  float idle = .28 + .2 * sin(q.x * 3.1 + 1.3 * sin(q.y * 2.3 + uTime * .13) - uTime * .17) + .2 * cos(q.y * 3.7 - 1.1 * sin(q.x * 2.1 - uTime * .11));
  float d = mix(idle, (body.r + length((want - p) * vec2(16. / 9., 1.))) / max(aim.z, .3), body.a), out_ = max(d, 0.);
  float wobble = .16 * sin(q.x * 7. + uTime * .31) * sin(q.y * 6. - uTime * .23);
  // Inside, the bands close in on the middle of the body; outside they open and slow down as they leave.
  float t = (d < 0. ? d * 15. : 6.6 * log(1. + d * 2.2)) - uTime * .32 + wobble, f = fract(t), id = floor(t), soft = clamp(fwidth(t) * 1.5, .001, .5);
  vec3 colour = ring(id * .19 + f * .2 + .02 * uTime);
  float lip = smoothstep(1., 1. - soft, f);
  // Shadows sink into the palette's darkest colour, so yellow never turns to mud, and fine engraved lines run along each band.
  vec3 deep = uRamp[0] * .07;
  float fine = fract(t * 5.), thin = clamp(fwidth(t) * 7.5, 0., 1.);
  float cut = mix(1. - .55 * smoothstep(.34, .12, abs(fine - .5)), .82, thin) ;
  colour = mix(deep, colour * mix(cut, 1., smoothstep(.55, .9, f)), f * f * (1.5 - .5 * f) * lip);
  colour += (colour * .8 + .16) * smoothstep(.88, .98, f) * lip;
  colour *= .1 + 1.3 * exp(-out_ * 1.35);
  seen = clamp(texture2D(uImage, p).rgb, 0., 1.);
  float luma = pow(smoothstep(.03, .9, dot(seen, vec3(.299, .587, .114))), 1.2);
  vec3 skin = ring(.3 + luma * .55 + .02 * uTime) * (.18 + 1.25 * luma);
  float inside = body.a * smoothstep(.006, -.006, d);
  colour = mix(colour, mix(skin, colour, .38), inside);
  colour += body.a * mix(ring(.1 + .02 * uTime), vec3(1.), .55) * exp(-d * d * 9000.) * .9;
  gl_FragColor = vec4(colour, 1.);
}`;

export const foldFragment = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uAspect, uReverse; uniform sampler2D uAim, uBody;
${kaleidoscopeGLSL}
void main() {
  // In Reverse the mirrors meet behind the person, so the pattern opens out of them wherever they stand.
  vec2 middle = mix(vec2(.5), texture2D(uAim, vec2(.5)).xy, uReverse);
  vec2 frame = (vUv - middle) * vec2(uAspect, 1.);
  vec4 colour = kaleidoscopeColor(frame, dFdx(vUv) * vec2(uAspect, 1.), dFdy(vUv) * vec2(uAspect, 1.));
  // Everybody in front of the picture lights it, not only the one it opens out of.
  vec4 body = texture2D(uBody, vUv);
  colour.rgb *= mix(1., .3 + 1.15 * exp(-max(body.r, 0.) * 2.2), body.a * uReverse);
  gl_FragColor = colour;
}`;
