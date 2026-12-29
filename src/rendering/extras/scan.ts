import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, Slope, type Shot } from './base';

/** Scanner: a line of light runs over a dark picture, shoves it a little and leaves it lit for a while. */
export class ScanPass extends ExtraPass {
  private readonly slope = new Slope(f => this.program(f));
  private readonly sweep = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uSlope; uniform vec2 uWay; uniform float uAspect, uAmount, uForm, uLines, uTrail, uKick, uLight, uWidth, uWires, uRest, uColour, uRun, uFar, uPixel;
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape; float r = length(p), at, len; vec2 out_;
  // How far along the sweep this place lies, how long the whole sweep is there, and which way it runs.
  if (uForm < .5) { len = abs(uWay.x) * uAspect + abs(uWay.y); at = dot(p, uWay) / len + .5; out_ = uWay; }
  else if (uForm < 1.5) { at = fract((atan(p.y, p.x) - atan(uWay.y, uWay.x)) / TAU); len = TAU * max(r, .02); out_ = vec2(-p.y, p.x) / max(r, 1e-3); }
  else if (uForm < 2.5) { at = r / uFar; len = uFar; out_ = p / max(r, 1e-3); }
  else { vec3 s = texture2D(uSlope, vUv).rgb; vec2 g = s.gb * .6 + vec2(0., .36); at = s.r * .6 + vUv.y * .36 + .02; len = 1. / max(length(g), .3); out_ = g / max(length(g), .3); } // Partly by height: by light alone a flat ground would flash all at once.
  float back = sign(uRun), behind = fract(uRun - at * uLines); if (back < 0.) behind = 1. - behind;
  float gap = len / uLines, near = min(behind, 1. - behind) * gap;
  float shove = exp(-behind * gap * 14.) * smoothstep(0., .02, behind * gap) * uKick * .07 * uAmount * back; vec2 q = fold(vUv - out_ * shove / shape);
  vec4 c = texture2D(uSource, q);
  float lit = exp(-behind / uTrail * 3.2) * smoothstep(1., .97, behind), keep = mix(1., mix(uRest, 1., lit), uAmount);
  float thin = uWidth * .5, line = smoothstep(thin + uPixel, max(thin - uPixel, 0.), near) + .45 * exp(-near / (.006 + thin * 2.)) + .16 * exp(-near * 16.);
  vec3 s = texture2D(uSlope, q).rgb;
  // An outline runs where the picture changes fastest: steeper here than a little to either side.
  float steep = length(s.gb); vec2 step_ = s.gb / max(steep, 1e-3) * .0021 / shape;
  float wire = smoothstep(.0, .12, 1. - max(length(texture2D(uSlope, q + step_).gb), length(texture2D(uSlope, q - step_).gb)) / max(steep, 1e-3)) * smoothstep(5., 22., steep);
  vec3 tone = c.rgb / max(max(c.r, max(c.g, c.b)), .04); tone = mix(vec3(.75), tone, smoothstep(0., .06, max(c.r, max(c.g, c.b))));
  if (uColour > .5) tone = uColour < 1.5 ? vec3(1.) : uColour < 2.5 ? vec3(.16, 1., .42) : ink(fract(at));
  float over = smoothstep(.0, .3, s.r) * .8 + .2;
  vec3 l = tone * (line * uLight * over + wire * uWires * .7 * (1. - lit) + lit * wire * uWires * .35) * uAmount;
  c.rgb = c.rgb * keep * (1. + lit * uLight * .35 * uAmount) + l * (1. - .5 * clamp(max(c.r, max(c.g, c.b)) * keep, 0., 1.));
  gl_FragColor = vec4(c.rgb, max(c.a * mix(1., max(keep, .0), .0), clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, a = (p.scanAngle ?? 0) * Math.PI / 180;
    const slope = this.slope.draw(.0022, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.sweep, { uSource: shot.source, uSlope: slope, uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uAmount: Math.min(1, p.scanAmount), uForm: Math.round(p.scanForm ?? 0), uLines: Math.round(p.scanCount ?? 1), uTrail: p.scanTrail ?? .45, uKick: p.scanKick ?? 0,
      uLight: p.scanLight ?? 1, uWidth: (p.scanWidth ?? 3) / 1080, uWires: p.scanWires ?? 0, uRest: p.scanRest ?? 0, uColour: Math.round(p.scanColour ?? 0), uRun: Math.round(p.scanRuns ?? 3) * phase / (Math.PI * 2), uFar: Math.hypot(aspect, 1) / 2, uPixel: 1 / height, ...paletteOf(shot.palette) }, this.target('swept', width, height));
  }
}
