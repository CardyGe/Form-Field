import type * as THREE from 'three';
import { ExtraPass, Nearest, paletteGLSL, paletteOf, Soften, type Shot } from './base';

const LINES = 540;
/** Halo lines: how far every place is from the shapes in the picture, drawn as rings that run out. */
export class AuraPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly nearest = new Nearest(f => this.program(f));
  private readonly ink = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uField; uniform float uAspect, uAmount, uForm, uSide, uGap, uWidth, uReach, uWave, uColour, uGlow, uPicture, uFlow, uPhase, uPixel;
void main() {
  vec4 c = texture2D(uSource, vUv), f = texture2D(uField, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.);
  float d = f.a, far = abs(d); vec2 drift = vec2(cos(uPhase), sin(uPhase)) * .35;
  far *= 1. + (noise(p * 2.6 + drift + 5.) + .5 * noise(p * 6. - drift + 11.) - .75) * uWave * 1.6;
  float side = uSide < .5 ? smoothstep(-.001, .003, d) : uSide < 1.5 ? smoothstep(.001, -.003, d) : 1.;
  float x = far / uGap - uFlow, k = fract(x), id = floor(x), fade = (1. - smoothstep(uReach * .15, uReach, far)) * side;
  // The colours run from ring to ring, so a narrow gap between two shapes shows more than the first. A sheet of paper has one all over.
  float at = uForm > 1.5 ? id + .5 + uFlow : far / uGap; vec3 tone = uColour < .5 ? f.rgb : uColour < 1.5 ? vec3(1.) : uColour < 2.5 ? ink(1. - abs(1. - mod(at * .3, 2.))) * 1.2 : .55 + .5 * cos(TAU * (at * .17 + vec3(0., .33, .67)));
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
    const { p, width, height, phase } = shot, aspect = width / height, w = Math.round(LINES * aspect), smooth = p.auraSmooth ?? .3;
    const near = this.soften.draw('near', .0018 + .03 * smooth * smooth, LINES, shot.source, aspect, this.into, this.with(shot));
    const field = this.soften.draw('field', .004, LINES, this.nearest.draw(near, p.auraFrom ?? .4, .4, w, LINES, this.kinds, this.with(shot)), aspect, this.into, this.with(shot));
    return this.run(shot, this.ink, { uSource: shot.source, uField: field, uAspect: aspect, uAmount: Math.min(1, p.auraAmount), uForm: Math.round(p.auraForm ?? 0), uSide: Math.round(p.auraSide ?? 0), uGap: p.auraGap ?? .045, uWidth: (p.auraWidth ?? 2.5) / 1080,
      uReach: p.auraReach ?? .6, uWave: p.auraWave ?? 0, uColour: Math.round(p.auraColour ?? 0), uGlow: p.auraGlow ?? 0, uPicture: p.auraPicture ?? 1, uFlow: Math.round(p.auraRuns ?? 6) * phase / (Math.PI * 2), uPhase: phase, uPixel: 1 / height, ...paletteOf(shot.palette) }, this.target('ink', width, height));
  }
}
