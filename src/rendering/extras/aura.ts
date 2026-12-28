import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, Soften, type Shot } from './base';

const LINES = 540;
/**
 * Halo lines: how far every place is from the shapes in the picture, found by jump flooding, drawn as rings that run out.
 * The flood carries the way to the nearest shape, not where it is, so near a shape a half float is exact to a hair.
 */
export class AuraPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly sow = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uTexel; uniform float uFrom;
float at(vec2 q) { return value(texture2D(uSource, clamp(q, 0., 1.)).rgb); }
void main() {
  vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y); float v = at(vUv);
  // The true edge runs between two places of the grid.
  vec2 g = vec2(at(vUv + x) - at(vUv - x), at(vUv + y) - at(vUv - y)) * .5, off = clamp(g * (uFrom - v) / max(dot(g, g), 1e-6), -.7, .7);
  gl_FragColor = v > uFrom ? vec4(off, vec2(9999.)) : vec4(vec2(9999.), off);
}`);
  private readonly flood = this.program(/* glsl */`
uniform sampler2D uWays; uniform vec2 uSize; uniform float uStride;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy); vec4 best = vec4(9999.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 way = vec2(float(x), float(y)) * uStride; ivec2 j = i + ivec2(way); if (j.x < 0 || j.y < 0 || j.x >= int(uSize.x) || j.y >= int(uSize.y)) continue;
    vec4 o = texelFetch(uWays, j, 0);
    if (o.x < 5000.) { o.xy += way; if (dot(o.xy, o.xy) < dot(best.xy, best.xy)) best.xy = o.xy; }
    if (o.z < 5000.) { o.zw += way; if (dot(o.zw, o.zw) < dot(best.zw, best.zw)) best.zw = o.zw; }
  }
  gl_FragColor = best;
}`);
  /** The colour of the nearest shape, and how far it is: above 0 outside, below 0 inside, in frame heights. */
  private readonly read = this.program(/* glsl */`
uniform sampler2D uSource, uWays; uniform vec2 uSize;
void main() {
  vec4 o = texelFetch(uWays, ivec2(gl_FragCoord.xy), 0); bool none = o.x > 5000.;
  vec3 c = texture2D(uSource, clamp(vUv + (none ? vec2(0.) : o.xy * 1.03) / uSize, 0., 1.)).rgb;
  float outside = none ? 4. : length(o.xy) / uSize.y, inside = o.z > 5000. ? 4. : length(o.zw) / uSize.y;
  gl_FragColor = vec4(c / max(max(c.r, max(c.g, c.b)), .02), outside > .0015 ? min(outside, 4.) : -min(inside, 4.));
}`);
  private readonly ink = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uField; uniform float uAspect, uAmount, uForm, uSide, uGap, uWidth, uReach, uWave, uColour, uGlow, uPicture, uFlow, uPhase, uPixel;
void main() {
  vec4 c = texture2D(uSource, vUv), f = texture2D(uField, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.);
  float d = f.a, far = abs(d); vec2 drift = vec2(cos(uPhase), sin(uPhase)) * .35;
  far *= 1. + (noise(p * 2.6 + drift + 5.) + .5 * noise(p * 6. - drift + 11.) - .75) * uWave * 1.6;
  float side = uSide < .5 ? smoothstep(-.001, .003, d) : uSide < 1.5 ? smoothstep(.001, -.003, d) : 1.;
  float x = far / uGap - uFlow, k = fract(x), id = floor(x), fade = (1. - smoothstep(uReach * .15, uReach, far)) * side;
  vec3 tone = uColour < .5 ? f.rgb : uColour < 1.5 ? vec3(1.) : uColour < 2.5 ? ink(fract(far / uReach * .999)) * 1.2 : .55 + .5 * cos(TAU * (far / uReach * 1.4 + vec3(0., .33, .67)));
  vec3 light; float solid = 0.;
  if (uForm < .5) {
    float off = min(k, 1. - k) * uGap, thin = uWidth * .5 * (1. - .6 * far / uReach);
    light = tone * (1.25 * smoothstep(thin + uPixel, max(thin - uPixel, 0.), off) + uGlow * .6 * exp(-off / (.004 + .1 * uGap)) );
  } else if (uForm < 1.5) {
    float soft = uPixel / uGap * 1.5, on = smoothstep(.5 + soft, .5 - soft, abs(k - .5) * 2. / clamp(uWidth * 260. * .5, .12, 1.8));
    light = tone * on * (.55 + .45 * k) + tone * uGlow * .16;
  } else {
    // Sheets of paper, each lying on the one further out and lit from above.
    float edge = (1. - k) * uGap; vec2 g = vec2(dFdx(far), dFdy(far)); float lit = dot(normalize(g + 1e-6), normalize(vec2(.5, .85)));
    float shade = 1. - .75 * exp(-k * uGap / (.006 + .02 * uGlow)), rim = smoothstep(uWidth + uPixel, uWidth, edge) * max(-lit, 0.);
    light = tone * (.16 + .62 * pow(1. - far / (uReach * 1.15 + far), 1.2)) * shade * (.82 + .18 * hash(vec2(mod(id + uFlow, 97.), 3.))) + rim * .35 * tone; solid = fade;
  }
  light *= fade * uAmount;
  vec3 back = c.rgb * mix(1., uPicture, uAmount) * (1. - solid * uAmount);
  back += light * (1. - clamp(max(back.r, max(back.g, back.b)), 0., 1.) * .6);
  gl_FragColor = vec4(back, max(c.a, clamp(max(light.r, max(light.g, light.b)) + solid * uAmount, 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, w = Math.round(LINES * aspect), size = [w, LINES], smooth = p.auraSmooth ?? .3;
    const near = this.soften.draw('near', .0018 + .03 * smooth * smooth, LINES, shot.source, aspect, this.into, this.with(shot));
    let ways = this.run(shot, this.sow, { uSource: near, uTexel: [1 / w, 1 / LINES], uFrom: p.auraFrom ?? .4 }, this.target('ways', w, LINES, 'nearest')), turn = 0;
    // From half the frame down to one place, and once more for the few it misses.
    for (const stride of [512, 256, 128, 64, 32, 16, 8, 4, 2, 1, 1]) ways = this.run(shot, this.flood, { uWays: ways, uSize: size, uStride: stride }, this.target(turn++ % 2 ? 'ways' : 'other', w, LINES, 'nearest'));
    const field = this.soften.draw('field', .004, LINES, this.run(shot, this.read, { uSource: near, uWays: ways, uSize: size }, this.target('read', w, LINES)), aspect, this.into, this.with(shot));
    return this.run(shot, this.ink, { uSource: shot.source, uField: field, uAspect: aspect, uAmount: Math.min(1, p.auraAmount), uForm: Math.round(p.auraForm ?? 0), uSide: Math.round(p.auraSide ?? 0), uGap: p.auraGap ?? .045, uWidth: (p.auraWidth ?? 2.5) / 1080,
      uReach: p.auraReach ?? .6, uWave: p.auraWave ?? 0, uColour: Math.round(p.auraColour ?? 0), uGlow: p.auraGlow ?? 0, uPicture: p.auraPicture ?? 1, uFlow: Math.round(p.auraRuns ?? 6) * phase / (Math.PI * 2), uPhase: phase, uPixel: 1 / height, ...paletteOf(shot.palette) }, this.target('ink', width, height));
  }
}
