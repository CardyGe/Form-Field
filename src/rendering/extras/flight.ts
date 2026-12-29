import type * as THREE from 'three';
import { copyFragment, ExtraPass, Level, levelGLSL, Soften, type Shot } from './base';

/** Fly-through: sheet after sheet of the picture's bright parts comes out of the distance and passes the eye. */
export class FlightPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly level = new Level(f => this.program(f));
  private readonly copy = this.program(copyFragment);
  private readonly fly = this.program(levelGLSL + /* glsl */`
uniform sampler2D uSource, uMip, uCut; uniform vec2 uCentre; uniform float uAspect, uAmount, uSheets, uRun, uSpan, uFrom, uTwist, uScatter, uFog, uPicture, uEdge, uPixel, uSize;
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape - uCentre; vec4 plain = texture2D(uSource, vUv); vec3 sum = vec3(0.); float from = raise(uFrom, .45), left = 1., gone = floor(uRun), part = uRun - gone;
  // The nearest first. A sheet's own number travels with it, so nothing jumps as it moves up a place.
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uSheets || left < .01) break; float k = (float(i) + 1. - part) / uSheets, z = .4 + k * k * uSpan, id = mod(float(i) + gone, uSheets); vec2 h = hash2(vec2(id, 11.)) - .5;
    vec2 q = p * z / uSize; q = q * spin(uTwist * k * 2.) - h * uScatter * shape * 1.2; vec2 u = q / shape + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) continue;
    // Cut from a softened copy, so a sheet has a clean outline and the picture's own fine detail stays on it, not in holes through it.
    vec4 c = textureLod(uMip, u, max(log2(z / uSize), 0.)); float v = value(texture2D(uCut, u).rgb), soft = .012 + .03 * z, side = smoothstep(0., .02, min(min(u.x, 1. - u.x) * uAspect, min(u.y, 1. - u.y))), on = smoothstep(from - soft, from + soft, v) * side;
    float near = smoothstep(.02, .34, k), far = smoothstep(1., 1. - 2. / uSheets, k), rim = uEdge * smoothstep(.16, .0, abs(v - from - .03)); on *= near * far;
    vec3 col = (c.rgb + c.rgb / max(max(c.r, max(c.g, c.b)), .1) * rim * .9) * exp(-k * uFog * 3.2) * mix(.7, 1.25, near); sum += col * on * left; left *= 1. - on * .97;
    // It throws a shadow on the ones behind it, a little to the side.
    left *= 1. - .6 * near * far * side * smoothstep(from - .16, from + .02, value(texture2D(uCut, u + vec2(-.008, .014)).rgb));
  }
  vec4 all = vec4(sum + plain.rgb * uPicture * left, max(plain.a * uPicture, 1. - left)); gl_FragColor = mix(plain, all, uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, sheets = Math.round(p.flightSheets ?? 12), sway = (p.flightSway ?? 0) * .3, runs = Math.round(p.flightRuns ?? 1);
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps')), run = ((runs * sheets * phase / (Math.PI * 2)) % sheets + sheets) % sheets;
    const cut = this.soften.draw('cut', .01, 540, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.fly, { uSource: shot.source, uMip: mip, uCut: cut, uLevel: this.level.draw(cut, this.intoMips, this.with(shot)), uCentre: [sway * aspect * Math.sin(phase), sway * Math.cos(phase)], uAspect: aspect, uAmount: Math.min(1, p.flightAmount), uSheets: sheets, uRun: run, uSpan: 1 + 5 * (p.flightDepth ?? .5), uFrom: p.flightFrom ?? .45, uTwist: (p.flightTwist ?? 0) * 1.6,
      uScatter: p.flightScatter ?? 0, uFog: p.flightFog ?? .5, uPicture: p.flightPicture ?? 0, uEdge: p.flightEdge ?? 0, uSize: p.flightSize ?? 1, uPixel: 1 / height }, this.target('flown', width, height));
  }
}
