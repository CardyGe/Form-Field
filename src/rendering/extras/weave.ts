import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Threads: the picture made again in cloth. Every thread, stitch or cross takes the picture's colour at its own middle. */
export class WeavePass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly stitch = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform vec2 uSun; uniform float uAspect, uAmount, uForm, uCount, uThick, uFibre, uShade, uShine, uCloth, uLoose, uPhase, uPixel;
vec4 pick(vec2 q) { return textureLod(uMip, clamp(q / vec2(uAspect, 1.) + .5, 0., 1.), max(log2(.6 / uCount / uPixel), 0.)); }
// A thread seen across: x from -1 to 1 over its width, l along it.
vec4 thread(vec4 c, float x, float l, vec2 across, float dip) {
  float round_ = sqrt(max(1. - x * x, 0.)), light = dot(normalize(vec3(across * x, round_ + .15)), normalize(vec3(uSun, .9))), ply = .5 + .5 * sin((l * 5. + x * 1.4) * TAU), hair = noise(vec2(l * 30., x * 5.));
  float bright = value(c.rgb); c.rgb *= mix(1., (.3 + .95 * max(light, 0.)) * (1. - .55 * dip), uShade) * (1. - uFibre * (.32 * ply + .22 * hair)); c.rgb += (c.rgb * 1.1 + .05 * bright) * uShine * pow(max(light, 0.), 14.) * (1. - dip) * (1. - .4 * uFibre * ply); return c;
}
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.); p += uLoose * .5 / uCount * vec2(sin(p.y * 9. + uPhase) + .6 * sin(p.y * 23. + p.x * 5. - uPhase), sin(p.x * 8. - uPhase) + .6 * sin(p.x * 21. - p.y * 6. + uPhase));
  vec4 c = vec4(0.); float cover = 0.; vec2 q = p * uCount;
  if (uForm < .5) {
    vec2 cell = floor(q), f = fract(q) - .5; bool over = mod(cell.x + cell.y, 2.) < .5; float thick = uThick * .5;
    // The thread on top first; where it leaves a gap the one that crosses under it shows.
    for (int k = 0; k < 2; k++) {
      bool lying = (k == 0) == over; float side = lying ? f.y : f.x, along = lying ? f.x : f.y, x = side / thick; if (abs(x) > 1.) continue;
      vec4 s = pick((cell + (lying ? vec2(.5 + along * .6, .5) : vec2(.5, .5 + along * .6))) / uCount); float dip = k == 0 ? smoothstep(.25, .5, abs(along)) * .55 : .8; c = thread(s, x, (lying ? p.x : p.y) * uCount, lying ? vec2(0., 1.) : vec2(1., 0.), dip); cover = 1.; break;
    }
  } else if (uForm < 1.5) {
    // Each stitch is a V of two leaning loops that tuck under the stitch above.
    q.y *= 1.15; float row = floor(q.y), col = floor(q.x); float best = -9.;
    for (int j = 1; j >= -1; j--) { float r = row + float(j); vec2 f = vec2(fract(q.x) - .5, q.y - r); float s = sign(f.x + 1e-5), y = f.y; if (y < -.25 || y > 1.35) continue; vec2 a = vec2(abs(f.x), y); float mid = .25 + .2 * (y - .55) - .12 * (y - .55) * (y - .55), x = (a.x - mid) / (.27 * uThick); if (abs(x) > 1.) continue;
      vec4 t = pick(vec2(col + .5, (r + .55) / 1.15) / uCount); c = thread(t, x * s, y * .6 + col, normalize(vec2(1., -.35 * s)), clamp(smoothstep(.75, 1.35, y) + smoothstep(.1, -.25, y) * .6, 0., 1.)); cover = 1.; break; }
  } else {
    vec2 cell = floor(q), f = fract(q) - .5; vec4 s = pick((cell + .5) / uCount); float d1 = (f.x - f.y) * .70710678, d2 = (f.x + f.y) * .70710678, w = .2 * uThick; float len1 = abs(d2), len2 = abs(d1);
    if (abs(d1) < w && len1 < .62) { c = thread(s, d1 / w, d2 * 2. + cell.x, vec2(.7071, -.7071), smoothstep(.4, .62, len1) * .7); cover = 1.; } else if (abs(d2) < w && len2 < .62) { c = thread(s, d2 / w, d1 * 2. + cell.y, vec2(.7071, .7071), .35 + smoothstep(.4, .62, len2) * .5); cover = 1.; }
  }
  vec4 under = plain; vec2 h = abs(fract(q) - .5); under.rgb *= uCloth * (.75 + .25 * smoothstep(.1, .4, max(h.x, h.y)));
  vec4 all = mix(under, c, cover); gl_FragColor = mix(plain, all, uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, a = Math.round(p.weaveTurns ?? 0) * phase + 2.1, mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    return this.run(shot, this.stitch, { uSource: shot.source, uMip: mip, uSun: [Math.cos(a) * .6, Math.sin(a) * .6], uAspect: width / height, uAmount: Math.min(1, p.weaveAmount), uForm: Math.round(p.weaveForm ?? 0), uCount: Math.round(p.weaveCount ?? 60), uThick: p.weaveThick ?? .9, uFibre: p.weaveFibre ?? .4, uShade: p.weaveShade ?? .8, uShine: p.weaveShine ?? .4, uCloth: p.weaveCloth ?? .1, uLoose: p.weaveLoose ?? .3, uPhase: Math.round(p.weaveRuns ?? 1) * phase, uPixel: 1 / height }, this.target('cloth', width, height));
  }
}
