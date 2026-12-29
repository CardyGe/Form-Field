import * as THREE from 'three';
import { copyFragment, ExtraPass, Slope, Soften, type Shot } from './base';

/** Solid: the picture is wrapped round a turning ball, cube, ring, drum or knot, raised where it is bright, with the picture itself behind. */
export class WrapPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly slope = new Slope(f => this.program(f));
  private readonly copy = this.program(copyFragment);
  private readonly solid = this.program(/* glsl */`
uniform sampler2D uSource, uMip, uSoft, uSlope; uniform mat3 uTurn; uniform float uAspect, uAmount, uForm, uSize, uRelief, uRepeat, uShine, uRim, uShade, uBehind, uSlide, uPixel;
vec2 place(vec3 q) {
  if (uForm < .5) return vec2(atan(q.x, q.z) / TAU * 2. * uRepeat, asin(clamp(q.y / max(length(q), 1e-4), -1., 1.)) / TAU * 2. * uRepeat + .5);
  if (uForm < 1.5) { vec3 a = abs(q); vec2 u = a.x > a.y && a.x > a.z ? q.zy * vec2(-sign(q.x), 1.) : a.y > a.z ? q.xz * vec2(1., -sign(q.y)) : q.xy * vec2(sign(q.z), 1.); return u / 1.44 * uRepeat * .5 * vec2(1. / uAspect * 1.4, 1.) + .5; }
  if (uForm < 2.5) return vec2(atan(q.x, q.z) / TAU * 4. * uRepeat, atan(q.y, length(q.xz) - .78) / TAU * 2. * uRepeat);
  if (abs(q.y) > .735 && length(q.xz) < .81) return q.xz * vec2(1., -sign(q.y)) / 1.66 * uRepeat * vec2(1. / uAspect * 1.4, 1.) + .5;
  return vec2(atan(q.x, q.z) / TAU * 2. * uRepeat, q.y / 1.5 * uRepeat * .5 + .5);
}
vec2 seen(vec3 q) { return place(q) + vec2(uSlide, 0.); }
float body(vec3 q) {
  if (uForm < .5) return length(q) - 1.;
  if (uForm < 1.5) { vec3 a = abs(q) - .68; return length(max(a, 0.)) + min(max(a.x, max(a.y, a.z)), 0.) - .04; }
  if (uForm < 2.5) return length(vec2(length(q.xz) - .78, q.y)) - .36;
  vec2 d = vec2(length(q.xz) - .8, abs(q.y) - .72); return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .03;
}
float scene(vec3 q) { return body(q) - uRelief * .22 * texture2D(uSlope, fold(seen(q))).r; }
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec4 plain = texture2D(uSource, vUv); vec3 far = mix(plain.rgb, texture2D(uSoft, vUv).rgb, uAmount) * mix(1., uBehind, uAmount);
  // Seen from three and a half away, so that a size of 1 fills the height.
  vec3 ray = normalize(vec3(p / (uSize * .5), -3.46)); mat3 back = uTurn; vec3 o = back * vec3(0., 0., 3.6), v = back * ray; float t = 2., near = 9., d = 0.; bool hit = false;
  for (int i = 0; i < 72; i++) { d = scene(o + v * t); if (d < near) near = d; if (d < .0015) { hit = true; break; } t += d * mix(.95, .6, step(.01, uRelief)); if (t > 6.) break; }
  float glow = uRim * exp(-max(near, 0.) * 9.) * .45; vec4 c = vec4(far, plain.a);
  if (hit) {
    vec3 q = o + v * t; vec2 e = vec2(.004, 0.), u = seen(q); vec3 n = normalize(vec3(scene(q + e.xyy) - scene(q - e.xyy), scene(q + e.yxy) - scene(q - e.yxy), scene(q + e.yyx) - scene(q - e.yyx)));
    // The seam of the angle must not blur the copies: the footprint is measured from the body, not from the wrapped place.
    float foot = t * uPixel / (uSize * 1.73) / max(abs(dot(n, v)), .15) * uRepeat * .7; vec4 s = textureLod(uMip, fold(u), max(log2(foot / uPixel), 0.));
    vec3 view = -v, sun = normalize(back * vec3(-.55, .75, .6)), half_ = normalize(sun + view), r = reflect(v, n) * back; float light = max(dot(n, sun), 0.), rim = pow(1. - max(dot(n, view), 0.), 3.);
    // The highlight is the light of the picture: on a black part there is none, or it would be a grey spot.
    vec3 sky = texture2D(uSoft, fold(r.xy * .5 + .5)).rgb, under = texture2D(uSoft, fold(u)).rgb; vec3 col = s.rgb * mix(1., .16 + 1.1 * light, uShade) ;
    col += sky * uShine * (.12 + rim * .9) + uShine * (sky / max(max(sky.r, max(sky.g, sky.b)), .08) * .3 + .25) * smoothstep(0., .3, max(under.r, max(under.g, under.b)) + max(sky.r, max(sky.g, sky.b))) * pow(max(dot(n, half_), 0.), 60.) + uRim * rim * (sky * .9 + .12);
    c = vec4(col, max(s.a, clamp(max(col.r, max(col.g, col.b)), 0., 1.)));
  } else { vec3 g = texture2D(uSoft, vUv).rgb; g = (g / max(max(g.r, max(g.g, g.b)), .15) * .8 + .05) * glow * uAmount; c.rgb += g; c.a = max(c.a, clamp(max(g.r, max(g.g, g.b)), 0., 1.)); }
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.wrapAmount), { sin, cos, PI } = Math;
    const y = Math.round(p.wrapSpins ?? 1) * phase + (p.wrapTurn ?? 0) * PI / 180, x = (p.wrapTilt ?? 20) * PI / 180 + (p.wrapSway ?? 0) * .5 * sin(phase), z = (p.wrapLean ?? 0) * PI / 180 + (p.wrapSway ?? 0) * .25 * cos(phase);
    const [cy, sy, cx, sx, cz, sz] = [cos(y), sin(y), cos(x), sin(x), cos(z), sin(z)];
    const turn = new THREE.Matrix3().set(cy, 0, -sy, 0, 1, 0, sy, 0, cy).multiply(new THREE.Matrix3().set(1, 0, 0, 0, cx, sx, 0, -sx, cx)).multiply(new THREE.Matrix3().set(cz, sz, 0, -sz, cz, 0, 0, 0, 1));
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps')), soft = this.soften.draw('soft', .02, 270, shot.source, aspect, this.into, this.with(shot)), slope = this.slope.draw(.004 + .012 * (p.wrapRelief ?? 0), shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.solid, { uSource: shot.source, uMip: mip, uSoft: soft, uSlope: slope, uTurn: turn, uAspect: aspect, uAmount: amount, uForm: Math.round(p.wrapForm ?? 0), uSize: Math.max(.002, (p.wrapSize ?? .8) * Math.sqrt(amount)), uRelief: p.wrapRelief ?? 0, uRepeat: Math.round(p.wrapRepeat ?? 1), uShine: p.wrapShine ?? 0, uRim: p.wrapRim ?? 0, uShade: p.wrapShade ?? .5, uBehind: p.wrapBehind ?? 0,
      uSlide: 2 * Math.round(p.wrapSlides ?? 0) * phase / (PI * 2), uPixel: 1 / height }, this.target('solid', width, height));
  }
}
