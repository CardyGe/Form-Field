import type * as THREE from 'three';
import { ExtraPass, Level, levelGLSL, Nearest, Slope, Soften, type Shot } from './base';

/** Extrude: the bright shapes are the front of solid blocks that run back into the dark. Each place looks forward along the block for the first shape that covers it, and steps as far as the nearest shape is away, so no thin one is missed. */
export class ExtrudePass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly slope = new Slope(f => this.program(f));
  private readonly level = new Level(f => this.program(f));
  private readonly nearest = new Nearest(f => this.program(f));
  private readonly rise = this.program(levelGLSL + /* glsl */`
uniform sampler2D uSoft; uniform float uFrom;
// How far each place stands above the threshold.
void main() { vec4 c = texture2D(uSoft, vUv); gl_FragColor = vec4(c.rgb, value(c.rgb) - raise(uFrom, .35)); }`);
  private readonly pull = this.program(/* glsl */`
uniform sampler2D uSource, uSoft, uSlope, uNearest; uniform vec2 uCentre, uWay; uniform float uAspect, uAmount, uForm, uDepth, uTwist, uSide, uRibs, uRib, uFade, uBack, uFill, uRun, uPixel;
vec2 shape;
// Where the face lies that covers p from this far back.
vec2 front(vec2 p, float z) {
  if (uForm > .5 && uForm < 1.5) return p - uWay * z * uDepth * .5;
  vec2 q = (p - uCentre) * (1. + z * uDepth * 3.); return uCentre + (uForm > 1.5 ? spin(uTwist * z * 3.) * q : q);
}
float solid(vec2 q) { vec2 u = q / shape + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return 0.; return texture2D(uSoft, u).a; }
float away(vec2 q) { vec2 b = abs(q) - shape * .5, u = q / shape + .5; float out_ = max(b.x, b.y); return out_ > 0. ? out_ + .003 : texture2D(uNearest, u).a; }
void main() {
  shape = vec2(uAspect, 1.); vec2 p = (vUv - .5) * shape; vec4 c = texture2D(uSource, vUv);
  float lie = texture2D(uSoft, vUv).a, on = smoothstep(-.012, .012, lie), last = 0., hit = -1., arm = length(p - uCentre) * uDepth * 3., z = 0.;
  vec3 back = c.rgb * mix(1., uBack, uAmount), wall = vec3(0.); float cover = 0.;
  if (on < 1.) for (int i = 0; i < 72; i++) {
    // How fast the look forward moves over the picture, so a step in depth is never longer than the way to the nearest shape.
    float speed = uForm > .5 && uForm < 1.5 ? uDepth * .5 : arm + (uForm > 1.5 ? length(p - uCentre) * (1. + 3. * uDepth * z) * abs(uTwist) * 3. : 0.);
    z += max(abs(away(front(p, z))) * .9, .0011) / max(speed, 1e-3); if (z > 1.) break;
    if (solid(front(p, z)) > 0.) { float a = last, b = z; for (int k = 0; k < 6; k++) { float m = (a + b) * .5; if (solid(front(p, m)) > 0.) b = m; else a = m; } hit = b; break; }
    last = z;
  }
  if (hit >= 0.) {
    vec2 q = front(p, hit), u = q / shape + .5; vec2 g = texture2D(uSlope, u).gb; float steep = length(g); vec2 n = -g / max(steep, 1e-4);
    vec3 face = texture2D(uSoft, u).rgb; float top = max(face.r, max(face.g, face.b)); face = mix(face, face / max(top, .05), .55);
    float light = .28 + .72 * pow(clamp(dot(n, normalize(vec2(-.55, .83))) * .5 + .5, 0., 1.), 1.6);
    float at = hit * uRibs - uRun, wide = fwidth(hit * uRibs), rib = uRib * smoothstep(.36, .5, abs(fract(at) - .5)) * smoothstep(1.2, .3, wide);
    wall = face * light * uSide * (1. + rib * 1.6) * exp(-hit * uFade * 4.); cover = smoothstep(0., .02, uDepth);
  }
  vec3 under = mix(back, wall + back * .15, cover); float lip = exp(-abs(lie) * 22.) * on;
  vec3 front_ = c.rgb * mix(1., uFill, uAmount) * (1. + lip * .5 * uAmount);
  vec3 all = mix(under, front_, on); gl_FragColor = vec4(all, max(c.a, clamp(max(all.r, max(all.g, all.b)) * cover, 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.extrudeAmount), t = Math.round(p.extrudeTurns ?? 1) * phase, sway = p.extrudeSway ?? 0, a = (p.extrudeAngle ?? -50) * Math.PI / 180 + sway * .9 * Math.sin(t);
    const lines = Math.min(height, 1080), wide = Math.round(540 * aspect), cut = this.soften.draw('soft', .0028 + .012 * (p.extrudeSmooth ?? 0), lines, shot.source, aspect, this.into, this.with(shot));
    const soft = this.run(shot, this.rise, { uSoft: cut, uLevel: this.level.draw(cut, this.intoMips, this.with(shot)), uFrom: p.extrudeFrom ?? .35 }, this.target('rise', lines * aspect, lines)), slope = this.slope.draw(.005, shot.source, aspect, this.into, this.with(shot));
    const nearest = this.nearest.draw(cut, p.extrudeFrom ?? .35, .35, wide, 540, this.kinds, this.with(shot));
    return this.run(shot, this.pull, { uSource: shot.source, uNearest: nearest, uSoft: soft, uSlope: slope, uCentre: [(p.extrudeX ?? 0) * aspect + sway * .3 * Math.cos(t), (p.extrudeY ?? 0) + sway * .22 * Math.sin(t)], uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uAmount: amount, uForm: Math.round(p.extrudeForm ?? 0),
      uDepth: (p.extrudeDepth ?? .5) * amount, uTwist: (p.extrudeTwist ?? 0) * amount, uSide: p.extrudeSide ?? 1, uRibs: p.extrudeRibs ?? 20, uRib: p.extrudeRib ?? 0, uFade: p.extrudeFade ?? .5, uBack: p.extrudeBack ?? 0, uFill: p.extrudeFill ?? 1, uRun: Math.round(p.extrudeRuns ?? 1) * phase / (Math.PI * 2), uPixel: 1 / height }, this.target('pulled', width, height));
  }
}
