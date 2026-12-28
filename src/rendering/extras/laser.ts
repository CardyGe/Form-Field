import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, type Shot } from './base';

const MOST = 24;
/** Lasers: every beam first reads the picture along its way for its colour, then all are drawn through drifting smoke. */
export class LaserPass extends ExtraPass {
  private readonly aim = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource; uniform vec4 uFrom[4]; uniform float uAspect, uLasers, uMany, uSpread, uSweep, uWave, uSwing, uColour, uFollow;
void main() {
  float i = floor(gl_FragCoord.x), k = floor(gl_FragCoord.y); if (gl_FragCoord.y > 4.) k -= 4.;
  vec4 from = uFrom[int(k)]; float at = uMany > 1. ? (i + .5) / uMany - .5 : 0., way = mod(k, 2.) < .5 ? 1. : -1.;
  float swing = sin(uSwing + at * uWave * 9. + k * 1.7), open = uSpread * (1. + .35 * uSweep * sin(uSwing + k));
  float a = from.z + way * (at * open * from.w + swing * uSweep * .5);
  if (gl_FragCoord.y > 4.) { gl_FragColor = vec4(a, step(i + .5, uMany) * step(k + .5, uLasers), 0., 1.); return; }
  vec2 dir = vec2(cos(a), sin(a)); vec3 sum = vec3(0.); float weight = 1e-4, top = 0.;
  for (int n = 0; n < 28; n++) {
    vec2 q = (from.xy + dir * (.08 + float(n) * .06)) / vec2(uAspect, 1.) + .5; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
    vec3 c = texture2D(uSource, q).rgb; float v = value(c); sum += c * v * v; weight += v * v; top += v * .09;
  }
  vec3 c = sum / weight; c /= max(max(c.r, max(c.g, c.b)), .02);
  // Pure colours, as a laser's are.
  float low = min(c.r, min(c.g, c.b)); c = max(c - low * .75, 0.); c /= max(max(c.r, max(c.g, c.b)), .02);
  if (uColour > .5) c = uColour < 1.5 ? ink(fract(at + .5)) : uColour < 2.5 ? vec3(.08, 1., .16) : vec3(.25, .72, 1.);
  gl_FragColor = vec4(c * mix(1., clamp(top * 1.4, 0., 1.3), uFollow), 1.);
}`);
  private readonly beams = this.program(/* glsl */`
uniform sampler2D uAim; uniform vec4 uFrom[4]; uniform float uAspect, uLasers, uMany, uSheet, uSpread, uWidth, uSmoke, uPhase, uSweep, uSwing, uPixel;
float smoke(vec2 p) { vec2 d = vec2(cos(uPhase), sin(uPhase)) * .5; float n = noise(p * 2.2 + d) * .55 + noise(p * 5.1 - d * 1.7 + 9.) * .3 + noise(p * 11. + d * 2.3 + 21.) * .15; return smoothstep(.25, .8, n); }
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec3 light = vec3(0.);
  if (uSheet > .5) {
    // A sheet of light overhead, seen from below: smoke drifts through it, far away near the line where it meets the eye.
    float tilt = sin(uSwing) * uSweep * .3, line = .02 + tilt * p.x + .05 * uSweep * sin(uSwing + 1.), v = p.y - line, up = abs(v), z = .11 / max(up, .004);
    vec2 q = vec2(p.x * z * 2.2, z + (v < 0. ? 40. : 0.)); float haze = mix(.45, smoke(q * 1.3), smoothstep(9., 2., z)) * .8 + mix(.4, smoke(q * 3.1 + 7.), smoothstep(4., 1., z)) * .35;
    float across = clamp((p.x / uAspect + .5), 0., .999), open = smoothstep(1., .75, abs(p.x) / (uAspect * .5) / (uSpread * 1.6 + .15)); vec3 c = vec3(0.); 
    float b = across * uMany - .5; for (int i = 0; i < 2; i++) { float n = clamp(floor(b) + float(i), 0., uMany - 1.); c += texelFetch(uAim, ivec2(int(n), 0), 0).rgb * (i == 0 ? 1. - fract(b) : fract(b)); }
    light = c * open * (exp(-up * 260.) * 1.4 + pow(haze, 1.6) * exp(-up * 2.2) * (.25 + uSmoke * 1.5) * smoothstep(0., .02, up));
  } else {
    float fog = mix(1., .35 + 1.25 * smoke(p * 1.6), uSmoke);
    for (int k = 0; k < 4; k++) {
      if (float(k) >= uLasers) break; vec2 d = p - uFrom[k].xy; float r = length(d); 
      for (int i = 0; i < ${MOST}; i++) {
        if (float(i) >= uMany) break; float a = texelFetch(uAim, ivec2(i, 4 + k), 0).r; vec2 way = vec2(cos(a), sin(a)); float along = dot(d, way); if (along < 0.) continue;
        float off = abs(d.x * way.y - d.y * way.x), wide = uWidth * (.8 + along * .5);
        float core = smoothstep(wide + uPixel, max(wide - uPixel, 0.), off) + .35 * exp(-off / (wide * 2.5)) + .1 * exp(-off * 26.);
        light += texelFetch(uAim, ivec2(i, k), 0).rgb * core * fog * (.35 + .65 * exp(-along * .55));
      }
      light += vec3(.9) * exp(-r * 60.) * .8;
    }
  }
  gl_FragColor = vec4(light, 1.);
}`);
  private readonly lay = this.program(/* glsl */`
uniform sampler2D uSource, uBeams; uniform float uAmount, uLight, uPicture;
void main() {
  vec4 c = texture2D(uSource, vUv); vec3 l = texture2D(uBeams, vUv).rgb * uLight * uAmount; l = l / (1. + max(l.r, max(l.g, l.b)) * .28);
  // Where a beam is hot its middle whitens.
  l += max(max(l.r, max(l.g, l.b)) - .75, 0.) * .5; c.rgb *= mix(1., uPicture, uAmount);
  c.rgb += l * (1. - .55 * clamp(max(c.r, max(c.g, c.b)), 0., 1.));
  gl_FragColor = vec4(c.rgb, max(c.a, clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, form = Math.round(p.laserForm ?? 0), e = aspect / 2, up = Math.PI / 2, count = Math.round(p.laserCount ?? 12);
    // Each: where it stands, the way it points, and how wide its fan can open.
    const lasers = [[[0, -.53, up, 2.9]], [[-e, -.53, .75, 1.5], [e, -.53, Math.PI - .75, 1.5]], [[-e * .75, .53, -up + .1, 1.7], [e * .75, .53, -up - .1, 1.7], [-e * .25, .53, -up, 1.7], [e * .25, .53, -up, 1.7]], [[0, 0, up, Math.PI * 2 / Math.max(.05, p.laserSpread ?? .6)]], [[0, -.6, up, 2.4]]][form];
    const from = Array.from({ length: 4 }, (_, i) => lasers[i] ?? [0, 0, 0, 0]).flat(), swing = Math.round(p.laserSweeps ?? 2) * phase, spread = p.laserSpread ?? .6, sweep = p.laserSweep ?? 0, lines = Math.min(1080, height);
    const aim = this.run(shot, this.aim, { uSource: shot.source, uFrom: from, uAspect: aspect, uLasers: lasers.length, uMany: count, uSpread: spread, uSweep: sweep, uWave: p.laserWave ?? 0, uSwing: swing, uColour: Math.round(p.laserColour ?? 0), uFollow: p.laserFollow ?? 0, ...paletteOf(shot.palette) }, this.target('aim', MOST, 8, 'nearest'));
    const beams = this.run(shot, this.beams, { uAim: aim, uFrom: from, uAspect: aspect, uLasers: lasers.length, uMany: count, uSheet: form === 4 ? 1 : 0, uSpread: spread, uWidth: (p.laserWidth ?? 2.5) / 2160, uSmoke: p.laserSmoke ?? 0, uPhase: phase, uSweep: sweep, uSwing: swing, uPixel: 1 / lines }, this.target('beams', lines * aspect, lines));
    return this.run(shot, this.lay, { uSource: shot.source, uBeams: beams, uAmount: Math.min(1, p.laserAmount), uLight: p.laserLight ?? 1, uPicture: p.laserPicture ?? 1 }, this.target('laid', width, height));
  }
}
