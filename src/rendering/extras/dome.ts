import type * as THREE from 'three';
import { domesAt } from '../extras';
import { ExtraPass, type Shot } from './base';

/** Prism dome: shells of glass burst from a point and run out over the picture, dragging it with them and splitting its light. Behind each the picture is whole again. */
export class DomePass extends ExtraPass {
  private readonly glass = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uSun;
uniform float uAspect, uAmount, uWidth, uBend, uRipple, uScale, uSplit, uFilm, uShimmer, uRim, uStill, uPhase, uPixel;
// The domes on their way, newest first: where each starts, how far it has grown, and how it stands.
uniform float uX[4], uY[4], uFull[4], uOwn[4], uAge[4], uForce[4], uCharge[4], uFlare[4], uKind[4];
// Value noise with its slope: x the height, yz the way up.
vec3 hill(vec2 p) {
  vec2 c = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  float a = hash(c), b = hash(c + vec2(1., 0.)), d = hash(c + vec2(0., 1.)), e = hash(c + vec2(1., 1.)), k = a - b - d + e;
  return vec3(a + (b - a) * u.x + (d - a) * u.y + k * u.x * u.y, du * vec2(b - a + k * u.y, d - a + k * u.x));
}
// Folds in molten glass: a slow swell bends the finer one.
vec3 molten(vec2 p) {
  vec3 a = hill(p), b = hill(spin(.9) * p * 2.1 + a.yz * .35 + 7.);
  return vec3(a.x * .65 + b.x * .35, a.yz + (b.yz * spin(.9)) * .6);
}
// The nearest facet: its own number, and how far its edge is.
vec3 facet(vec2 p) {
  vec2 c = floor(p), own = c; float near = 9., next = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 i = c + vec2(float(x), float(y)); float d = length(p - i - .5 - (hash2(i) - .5) * .8);
    if (d < near) { next = near; near = d; own = i; } else next = min(next, d);
  }
  return vec3(own, next - near);
}
void main() {
  vec2 shape = vec2(uAspect, 1.), here = (vUv - .5) * shape;
  vec2 bend = vec2(0.), fan = vec2(0.), lean = vec2(0.); float cover = 0., depth = 0., bevel = 0., glow = 0.; vec3 rim = vec3(0.);
  for (int j = 0; j < 4; j++) {
    float full = uFull[j], age = uAge[j], force = uForce[j], glass = uKind[j], wide = min(uWidth, full); if (force <= 0.) continue;
    vec2 p = here - vec2(uX[j], uY[j]), seed = uOwn[j] * vec2(17.3, 9.1), flow = uStill > .5 ? vec2(cos(uPhase), sin(uPhase)) * .45 : vec2(.9, -.6) * age;
    float r = length(p); vec2 out_ = p / max(r, 1e-4);
    // The lip is nearly round: it breathes a little, as a bubble does.
    float edge = full * (1. + (hill(out_ * 1.6 + seed + flow).x - .5) * .16 * uRipple), t = (r - edge + wide) / max(wide, 1e-4);
    float line = .0014 + .002 * smoothstep(0., .5, full), off = r - edge;
    vec3 lip = exp(-pow((vec3(off) + vec3(-1., 0., 1.) * line * 1.2 * uSplit) / line, vec3(2.)));
    rim += lip * force * (1. + 2. * uFlare[j]) * (.35 + .65 * pow(max(dot(out_, uSun), 0.), 2.));
    if (t <= 0. || t >= 1.) continue;
    // Soft from inside, pulled hardest just behind the lip, where the glass turns under and squeezes everything into a line.
    float under = 1. - smoothstep(.9, 1., t), swell = pow(t, 1.7) * under * force, body = smoothstep(0., .55, t) * under * force;
    vec2 way = out_ * swell * uBend * wide * (1. + .5 * uCharge[j]), tilt = vec2(0.); float thick = 0.;
    if (glass < .5) {
      vec3 m = molten(p * uScale + seed + flow); tilt = m.yz * .5; thick = m.x;
    } else if (glass < 1.5) {
      // Facets belong to the dome and grow with it.
      vec3 f = facet(p / (full + .25) * uScale * 1.6 + seed); vec2 h = hash2(f.xy + seed);
      tilt = (h - .5) * 2.4 + .35 * vec2(sin(age * 9. + h.x * TAU), cos(age * 9. + h.y * TAU)); thick = h.x;
      bevel += (1. - smoothstep(0., .07, f.z)) * body;
    } else {
      float ribs = fract(t * uScale * 1.4); tilt = out_ * (ribs - .5) * 2.2 + (hill(p * 3. + seed + flow).yz) * .18; thick = ribs * .6;
      bevel += smoothstep(.88, 1., ribs) * body;
    }
    // The folds spread the colours far more than the dome itself does, so the picture in it stays readable.
    vec2 fold_ = tilt * uRipple * body * min(wide, .6) * .3; bend += way + fold_; fan += way * .3 + fold_ * .9;
    lean += (tilt * uRipple + out_ * t * t * uBend) * body; cover = max(cover, body); depth += (thick * .8 + t * .9) * body; glow = max(glow, body * uFlare[j]);
  }
  bend *= uAmount; fan *= uAmount * uSplit; cover *= uAmount;
  // Every colour takes its own path through the glass. As many paths as the smear is long.
  float smear = length(fan) / uPixel, steps = smear < .5 ? 1. : clamp(ceil(smear / 4.), 6., 24.), jog = steps > 1. ? hash(gl_FragCoord.xy) - .5 : 0.;
  vec3 sum = vec3(0.), weight = vec3(0.), solid = vec3(0.);
  for (int i = 0; i < 24; i++) {
    if (float(i) >= steps) break;
    float s = (float(i) + .5 + jog) / steps; vec3 w = steps > 1. ? max(1. - abs(s - vec3(.12, .5, .88)) * 2.9, .0) + .004 : vec3(1.);
    vec4 seen = texture2D(uSource, fold((here - bend - fan * (s - .5)) / shape + .5));
    sum += seen.rgb * w; solid += seen.a * w; weight += w;
  }
  // As solid as its most solid colour, or a colour that lands in a see-through gap would burn out.
  solid /= weight; vec4 c = vec4(sum / weight, max(solid.r, max(solid.g, solid.b)));
  vec3 n = normalize(vec3(lean * 1.3, 1.)), rainbow = .5 + .5 * cos(TAU * (depth * 1.7 + dot(lean, vec2(.7, .5)) + vec3(0., .33, .67)));
  // Richer and brighter, but colours that are vivid keep their hue, and none is pushed up to where the output bleaches it.
  float top = max(c.r, max(c.g, c.b)), pale = min(c.r, min(c.g, c.b)) / max(top, 1e-4), grey = dot(c.rgb, vec3(.333)), room = max(top, .76 * c.a);
  c.rgb = max(grey + (c.rgb - grey) * (1. + .8 * cover * uSplit * clamp(pale * 2., 0., 1.)), 0.) * (1. + .5 * cover * uSplit) * mix(vec3(1.), .25 + rainbow * 1.7, uFilm * cover);
  c.rgb *= min(1., room / max(max(c.r, max(c.g, c.b)), 1e-4));
  float flash = pow(max(dot(n, normalize(vec3(uSun * .9, 1.))), 0.), 34.);
  // Sparks: each in its own place on the glass, lit for a moment as the light swings past.
  vec2 grid = here * 18., cell = floor(grid), h = hash2(cell + 41.), at = abs(fract(grid) - .3 - .4 * hash2(cell + 97.));
  float lit = step(.6, h.x) * pow(.5 + .5 * sin(uPhase * floor(6. + h.y * 12.) + h.x * 900.), 10.), spark = lit * (exp(-dot(at, at) * 500.) * 2.5 + exp(-at.x * 55. - at.y * 11.) + exp(-at.y * 55. - at.x * 11.));
  float local = max(c.r, max(c.g, c.b));
  c.rgb += ((c.rgb * 1.6 + .03 * c.a) * (flash * (.35 + rainbow) + bevel * .5) + (.4 + rainbow) * smoothstep(.02, .3, local) * spark * 2.6 * c.a) * uShimmer * cover * (1. + 1.5 * glow);
  c.rgb += (c.rgb * 1.5 + .7 * c.a) * rim * uRim * uAmount;
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, sun = phase + 2.2, size = p.domeSize ?? 1, thick = p.domeWidth ?? .5, glass = Math.round(p.domeGlass ?? 0), still = Math.round(p.domeHits ?? 5) < 1;
    const domes = still ? [{ own: 0, age: .5, size: 1, force: 1, charge: 0, flare: 0, drop: false }] : domesAt(p, phase);
    const shells = Array.from({ length: 4 }, (_, j) => {
      const d = domes[j]; if (!d) return { x: 0, y: 0, full: 0, own: 0, age: 0, force: 0, charge: 0, flare: 0, kind: 0 };
      // A drop comes from the centre, however far the others wander.
      const stray = still ? 0 : (p.domeWander ?? 0) * (d.drop ? 1 - (p.domeBuild ?? 0) : 1), x = ((p.domeX ?? 0) + (d.own * .618034 % 1 - .5) * .8 * stray) * aspect, y = (p.domeY ?? 0) + (d.own * .754878 % 1 - .5) * .8 * stray;
      // A dome on its way leaves the frame whole; one that stands still stays in it at any size.
      const far = Math.hypot(aspect / 2 + Math.abs(x), .5 + Math.abs(y)) + (still ? 0 : thick);
      return { ...d, x, y, full: d.size * size * far, kind: glass > 2 ? (d.own + 2) % 3 : glass };
    });
    const each = (key: keyof (typeof shells)[number]) => shells.map(s => s[key]);
    return this.run(shot, this.glass, { uSource: shot.source, uSun: [Math.cos(sun), Math.sin(sun)], uAspect: aspect, uAmount: Math.min(1, p.domeAmount), uWidth: thick,
      uBend: p.domeBend ?? .5, uRipple: p.domeRipple ?? .5, uScale: p.domeScale ?? 5, uSplit: p.domeSplit ?? .6, uFilm: p.domeFilm ?? 0, uShimmer: p.domeShimmer ?? 0, uRim: p.domeRim ?? 0,
      uX: each('x'), uY: each('y'), uFull: each('full'), uOwn: each('own'), uAge: each('age'), uForce: each('force'), uCharge: each('charge'), uFlare: each('flare'), uKind: each('kind'),
      uStill: still ? 1 : 0, uPhase: phase, uPixel: 1 / height }, this.target('glass', width, height));
  }
}
