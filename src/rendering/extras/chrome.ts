import type * as THREE from 'three';
import { ExtraPass, Slope, type Shot } from './base';

/** Chrome: the picture's softened light is pressed into a sheet of metal, which mirrors a studio of soft lights that turns round it. */
export class ChromePass extends ExtraPass {
  private readonly slope = new Slope(f => this.program(f));
  private readonly metal = this.program(/* glsl */`
uniform sampler2D uSource, uSlope;
uniform float uAspect, uAmount, uDeep, uFinish, uMelt, uScale, uTint, uCover, uTurn, uCycle;
float swell(vec2 p) {
  p += .55 * sin(p.yx * 1.3 + vec2(0., 2.) + uCycle) + .3 * sin(p.yx * 2.3 + vec2(4., 1.) - uCycle);
  return sin(p.x + 1.) * sin(p.y * .9 + .4 * sin(p.x)) + .35 * sin(p.x * 1.9 + p.y * 1.7 + uCycle);
}
// The room: a bright sky over a dark floor, meeting in a hard line, with tall soft boxes standing round it.
float room(vec3 r) {
  float e = asin(clamp(r.y, -1., 1.)) / 1.5708, a = atan(r.x, r.z) + uTurn;
  float sky = mix(1.25, .02, pow(clamp(abs(e * 1.1 - .1), 0., 1.), .55)) * mix(.62, 1., smoothstep(0., .1, e)), ground = mix(.004, .42, pow(clamp(-e, 0., 1.), 1.6));
  float l = mix(ground, sky, smoothstep(-.012, .022, e + .015 * sin(a * 2.)));
  float box = smoothstep(.75, .93, sin(a * 2. + .6)) * smoothstep(.1, .2, abs(e)) * smoothstep(.8, .5, abs(e));
  return mix(l, l * l * 1.15, .6) + box * 1.7;
}
vec3 film(float path) { vec3 s = sin(3.14159 * path / vec3(.65, .53, .45)); return s * s; }
void main() {
  vec4 c = texture2D(uSource, vUv);
  vec3 s = texture2D(uSlope, vUv).rgb;
  vec2 p = (vUv - .5) * vec2(uAspect, 1.);
  float h = s.r, e = .01, w = 0.;
  vec2 tip = s.gb * uDeep;
  if (uMelt > 0.) { vec2 q = p * uScale * 3.; w = swell(q); tip += (vec2(swell(q + vec2(e, 0.)), swell(q + vec2(0., e))) - w) / e * uMelt * .32; }
  vec3 n = normalize(vec3(-tip * uAmount, 1.)), ray = normalize(vec3(p * .5, -1.6));
  vec3 r = reflect(ray, n);
  float l = room(r), rim = pow(1. - clamp(dot(n, -ray), 0., 1.), 2.);
  vec3 metal;
  if (uFinish < .5) metal = l * mix(vec3(1., .93, .9), vec3(.84, .94, 1.08), smoothstep(-.3, .4, r.y));
  else if (uFinish < 1.5) metal = mix(vec3(.16, .035, .004), vec3(1., .56, .14), clamp(l, 0., 1.)) * (.25 + l) + max(l - 1., 0.) * vec3(.9, .75, .45);
  else if (uFinish < 2.5) metal = film(.16 + h * .62 + w * .16 * uMelt + rim * .9) * (.3 + .85 * l) + max(l - 1.1, 0.) * .8;
  else if (uFinish < 3.5) {
    float along = dot(r.xy, vec2(.8, .6)) * 1.6 + h * .5 + uTurn / TAU;
    vec3 rainbow = .5 + .5 * cos(TAU * (along + vec3(0., .33, .67)));
    metal = mix(vec3(dot(rainbow, vec3(.33))), rainbow, .8) * (.35 + .75 * l) + pow(clamp(l, 0., 1.), 4.) * .25;
  } else metal = vec3(.012, .013, .016) + pow(l, 3.) * vec3(.62, .68, .75) * (.25 + rim * 2.) + c.rgb * .3;
  vec3 own = c.rgb / max(max(c.r, max(c.g, c.b)), .02);
  metal *= mix(vec3(1.), own * 1.15, uTint * smoothstep(0., .15, h));
  float k = uAmount * mix(smoothstep(.03, .3, h), 1., uCover);
  gl_FragColor = vec4(mix(c.rgb, metal * c.a, min(k * 1.6, 1.)), c.a);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, soft = p.chromeSoft ?? .4;
    const slope = this.slope.draw(.0025 + soft * soft * .055, shot.source, aspect, this.into, this.with(shot));
    // Softer pictures have gentler slopes; deepening them to match keeps Relief meaning the same.
    return this.run(shot, this.metal, { uSource: shot.source, uSlope: slope, uAspect: aspect, uAmount: Math.min(1, p.chromeAmount), uDeep: (p.chromeRelief ?? .5) ** 1.5 * (.1 + soft * .55), uFinish: Math.round(p.chromeFinish ?? 0),
      uMelt: p.chromeMelt ?? 0, uScale: p.chromeScale ?? 2, uTint: p.chromeTint ?? 0, uCover: p.chromeCover ?? 1, uTurn: Math.round(p.chromeTurns ?? 1) * phase, uCycle: Math.round(p.chromeCycles ?? 1) * phase }, this.target('metal', width, height));
  }
}
