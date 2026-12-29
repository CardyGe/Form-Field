import type * as THREE from 'three';
import { ExtraPass, Slope, Soften, type Shot } from './base';

/** Extrude: the bright shapes are the front of solid blocks that run back into the dark. Each place looks forward along the block for the first shape that covers it. */
export class ExtrudePass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly slope = new Slope(f => this.program(f));
  private readonly rise = this.program(/* glsl */`
uniform sampler2D uSoft, uAround; uniform float uFrom;
// How far each place stands above the threshold. Where the picture is bright all over, the threshold rises to what is round it, so there still are shapes.
void main() { vec4 c = texture2D(uSoft, vUv); gl_FragColor = vec4(c.rgb, value(c.rgb) - uFrom - max(value(texture2D(uAround, vUv).rgb) - uFrom, 0.) * .85); }`);
  private readonly pull = this.program(/* glsl */`
uniform sampler2D uSource, uSoft, uSlope; uniform vec2 uCentre, uWay; uniform float uAspect, uAmount, uForm, uDepth, uTwist, uSide, uRibs, uRib, uFade, uBack, uFill, uRun, uPixel;
vec2 shape;
// Where the face lies that covers p from this far back.
vec2 front(vec2 p, float z) {
  if (uForm > .5 && uForm < 1.5) return p - uWay * z * uDepth * .5;
  vec2 q = (p - uCentre) * (1. + z * uDepth * 3.); return uCentre + (uForm > 1.5 ? spin(uTwist * z * 3.) * q : q);
}
float solid(vec2 q) { vec2 u = q / shape + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return 0.; return texture2D(uSoft, u).a; }
void main() {
  shape = vec2(uAspect, 1.); vec2 p = (vUv - .5) * shape; vec4 c = texture2D(uSource, vUv);
  float lie = texture2D(uSoft, vUv).a, on = smoothstep(-.012, .012, lie), jog = hash(gl_FragCoord.xy), last = 0., hit = -1.;
  vec3 back = c.rgb * mix(1., uBack, uAmount), wall = vec3(0.); float cover = 0.;
  if (on < 1.) for (int i = 1; i <= 72; i++) {
    float z = (float(i) - jog * .9) / 72.; z = z * (.35 + .65 * z);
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
    const lines = Math.min(height, 1080), around = this.soften.draw('around', .09, 216, shot.source, aspect, this.into, this.with(shot));
    const soft = this.run(shot, this.rise, { uSoft: this.soften.draw('soft', .0012 + .012 * (p.extrudeSmooth ?? 0), lines, shot.source, aspect, this.into, this.with(shot)), uAround: around, uFrom: p.extrudeFrom ?? .3 }, this.target('rise', lines * aspect, lines)), slope = this.slope.draw(.005, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.pull, { uSource: shot.source, uSoft: soft, uSlope: slope, uCentre: [(p.extrudeX ?? 0) * aspect + sway * .3 * Math.cos(t), (p.extrudeY ?? 0) + sway * .22 * Math.sin(t)], uWay: [Math.cos(a), Math.sin(a)], uAspect: aspect, uAmount: amount, uForm: Math.round(p.extrudeForm ?? 0),
      uDepth: (p.extrudeDepth ?? .5) * amount, uTwist: (p.extrudeTwist ?? 0) * amount, uSide: p.extrudeSide ?? 1, uRibs: p.extrudeRibs ?? 20, uRib: p.extrudeRib ?? 0, uFade: p.extrudeFade ?? .5, uBack: p.extrudeBack ?? 0, uFill: p.extrudeFill ?? 1, uRun: Math.round(p.extrudeRuns ?? 1) * phase / (Math.PI * 2), uPixel: 1 / height }, this.target('pulled', width, height));
  }
}
