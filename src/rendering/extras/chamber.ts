import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Room: you stand inside, and the picture is on the walls. Each ray is met by the nearest of the walls round it. */
export class ChamberPass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly inside = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform vec2 uStand, uLook; uniform float uAspect, uAmount, uForm, uDeep, uLens, uTwist, uEdge, uFog, uRun, uRoll, uStretch, uFrame, uShade, uPixel;
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.) * spin(uRoll) - uLook; vec3 v = vec3(p / uLens, 1.); vec2 o = uStand;
  int sides = uForm < 1.5 ? 4 : uForm < 2.5 ? 3 : uForm < 3.5 ? 6 : 2; bool room = uForm < .5; float z = 1e4, side = 0., lean = 0.; vec2 at = vec2(0.);
  // The walls turn with depth: the way they lie is found where the ray lands, and looked at again from there.
  for (int k = 0; k < 5; k++) {
    float best = 1e4; vec2 dd = v.xy * spin(lean), oo = o * spin(lean);
    for (int i = 0; i < 6; i++) {
      if (i >= sides) break; float a = (float(i) + (sides == 4 || sides == 2 ? .5 : sides == 3 ? .25 : 0.)) / float(sides) * TAU + (sides == 4 ? -.7853982 : 0.); vec2 n = vec2(cos(a), sin(a)), m = vec2(-n.y, n.x);
      float wide = sides == 4 ? (mod(float(i), 2.) < .5 ? uAspect * .5 : .5) : sides == 6 ? .62 : sides == 3 ? .42 : .3, run = dot(dd, n); if (run <= 1e-5) continue; float t = (wide - dot(oo, n)) / run; if (t < best) { best = t; side = float(i); at = vec2(dot(oo + dd * t, m), wide); }
    }
    z = k == 0 ? best : mix(z, best, .7); if (uTwist == 0.) break; lean = uTwist * min(z, 12.) * .5;
  }
  float half_ = sides == 4 ? (mod(side, 2.) < .5 ? .5 : uAspect * .5) : sides == 6 ? .62 * .57735 : sides == 3 ? .42 * 1.73205 : 1e4, deep = 1.2 + uDeep * 5.; vec2 u; float bright = 1., line; bool end = room && z > deep;
  if (end) { vec2 x = o + v.xy * deep; z = deep; u = x / vec2(uAspect, 1.) + .5; vec2 d = vec2(uAspect, 1.) * .5 - abs(x); line = min(d.x, d.y); }
  else {
    // Each wall carries on from the end wall's edge, as though the light ran along it.
    bool across = sides == 4 && mod(side, 2.) < .5; float along = (room ? (deep - z) : z) * uStretch + uRun;
    vec2 wall = (sides == 4 ? (across ? vec2(along / uAspect, at.x) : vec2(-at.x / uAspect, along)) : vec2(along / uAspect, at.x)) + (sides == 4 ? vec2(0.) : vec2(0., side * .37));
    if (room) wall = across ? vec2(-along / uAspect, side < 1. ? at.x + .5 : .5 - at.x) : vec2(side < 2. ? .5 - at.x / uAspect : at.x / uAspect + .5, -along); else wall += .5;
    u = wall; line = half_ - abs(at.x); if (room) line = min(line, deep - z); bright = 1. - uShade * (across ? .55 : side < 2. ? .2 : .35);
    float every = abs(fract(z * .5 + uRun * .5 / max(uStretch, .01)) - .5) * 2.; if (!room && uFrame > 0.) line = min(line, mix(9., every, uFrame));
  }
  float foot = z * uPixel / uLens * (end ? 1. : 1. + .5 * z); vec4 c = textureLod(uMip, fold(u), max(log2(foot / uPixel) * .8, 0.)); float thin = .004 + z * uPixel * 1.2, clear = exp(-z * uFog * .55);
  c.rgb *= bright; float top = max(c.r, max(c.g, c.b)), lit = uEdge * (smoothstep(thin * 1.6, thin * .4, line) + .4 * exp(-max(line, 0.) * 16.));
  c.rgb += (c.rgb / max(top, .1) * .7 + .22) * lit * (1. - .5 * min(top, 1.)); c.a = max(c.a, clamp(lit, 0., 1.)); c *= clear;
  gl_FragColor = mix(plain, c, uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, form = Math.round(p.chamberForm ?? 0), sway = p.chamberSway ?? 0, t = Math.round(p.chamberSways ?? 1) * phase, stretch = p.chamberStretch ?? .6;
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    // The picture repeats, mirrored, every second length: the side walls count lengths in frame widths.
    return this.run(shot, this.inside, { uSource: shot.source, uMip: mip, uStand: [sway * .28 * aspect * Math.sin(t) * (form > 1 ? .3 : 1), sway * .22 * Math.cos(t) * (form > 1 ? .4 : 1)], uLook: [(p.chamberX ?? 0) * aspect, p.chamberY ?? 0], uAspect: aspect, uAmount: Math.min(1, p.chamberAmount), uForm: form, uDeep: p.chamberDepth ?? .3, uLens: p.chamberLens ?? .6,
      uTwist: form ? p.chamberTwist ?? 0 : 0, uEdge: p.chamberEdge ?? 0, uFog: p.chamberFog ?? 0, uRun: 2 * Math.round(p.chamberRuns ?? 1) * phase / (Math.PI * 2) * 1, uRoll: Math.round(p.chamberTurns ?? 0) * phase, uStretch: stretch, uFrame: p.chamberFrame ?? 0, uShade: p.chamberShade ?? .5, uPixel: 1 / height }, this.target('inside', width, height));
  }
}
