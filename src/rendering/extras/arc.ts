import type * as THREE from 'three';
import { HaloPass } from '../HaloPass';
import { ExtraPass, paletteGLSL, paletteOf, Slope, type Shot } from './base';

/** Electric: each bolt is the line where a wandering field crosses nothing, bent round the picture's light and struck anew on its own beat. */
export class ArcPass extends ExtraPass {
  private readonly slope = new Slope(f => this.program(f));
  private readonly halo = new HaloPass();
  private readonly bolt = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uSlope; uniform vec2 uWrithe; uniform float uAspect, uAmount, uBolts, uSize, uJag, uFollow, uWidth, uColour, uPicture, uStrikes, uTime, uPixel;
void main() {
  vec4 c = texture2D(uSource, vUv); float h = texture2D(uSlope, vUv).r;
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec3 light = vec3(0.);
  vec3 own = c.rgb / max(max(c.r, max(c.g, c.b)), .02);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= uBolts) break;
    float n = float(i), beat = uTime * uStrikes + n / uBolts + hash(vec2(n, 9.)) * .3, strike = uStrikes > .5 ? mod(floor(beat), uStrikes) : 0., at = fract(beat);
    vec2 s = hash2(vec2(strike * 7. + n, n * 31. + 2.)) * 60. + 10.;
    vec2 q = p * uSize + s, w = uWrithe * (.6 + .4 * n);
    vec2 j = vec2(noise(q * 2.2 + w), noise(q * 2.2 + 40. - w)) - .5;
    j += (vec2(noise(q * 5.1 - w), noise(q * 5.1 + 70. + w)) - .5) * .5;
    j += (vec2(noise(q * 12. + w * 2.), noise(q * 12. + 90.)) - .5) * .2;
    j += (vec2(noise(q * 27.), noise(q * 27. + 30. + w * 2.)) - .5) * .07;
    float f = noise(q * .8 + j * uJag * .95 + w * .5) - .5 + (h - .3) * uFollow * .9;
    float px = abs(f) / max(length(vec2(dFdx(f), dFdy(f))), 1e-5) * uPixel;
    float life = uStrikes > .5 ? exp(-at * 2.2) * (.65 + .35 * hash(vec2(floor(at * 7.), n + strike * 3.))) * smoothstep(1., .85, at) : .8;
    float alive = smoothstep(.3, .5, noise(p * 2.2 + s.yx)), core = smoothstep(uWidth * .5 + .7, max(uWidth * .5 - .7, 0.), px), haze = 1. / (1. + pow(px / (uWidth * 2.2), 1.6)) * smoothstep(90., 0., px);
    vec3 tone = uColour < .5 ? own * .8 + .2 : uColour < 1.5 ? vec3(.25, .55, 1.) : uColour < 2.5 ? vec3(.62, .22, 1.) : ink((n + .5) / uBolts);
    light += (mix(tone, vec3(1.), .8) * core * 2.6 + tone * haze * .75) * life * alive;
  }
  light *= uAmount * smoothstep(0., .25, uAmount + .1);
  gl_FragColor = vec4(c.rgb * mix(1., uPicture, uAmount) + light, max(c.a, min(max(light.r, max(light.g, light.b)), 1.)));
}`);
  constructor() { super(); this.programs.push(...this.halo.programs); }

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, crawl = (p.arcCrawl ?? .4) * 1.2, amount = Math.min(1, p.arcAmount);
    const slope = this.slope.draw(.012, shot.source, aspect, this.into, this.with(shot));
    const lit = this.run(shot, this.bolt, { uSource: shot.source, uSlope: slope, uWrithe: [Math.cos(phase) * crawl, Math.sin(phase) * crawl], uAspect: aspect, uAmount: amount, uBolts: Math.round(p.arcCount ?? 4), uSize: p.arcSize ?? 2, uJag: p.arcJag ?? .5, uFollow: p.arcFollow ?? 0,
      uWidth: p.arcWidth ?? 2, uColour: Math.round(p.arcColour ?? 1), uPicture: p.arcPicture ?? 1, uStrikes: Math.round(p.arcStrikes ?? 0), uTime: (phase / (Math.PI * 2) % 1 + 1) % 1, uPixel: 1080 / height, ...paletteOf(shot.palette) }, this.target('lit', width, height));
    return this.halo.render(lit, amount * (p.arcGlow ?? .5) * .8, .5, width, height, shot.draw, false);
  }
  override release(): void { super.release(); this.halo.dispose(); }
  override dispose(): void { super.dispose(); this.halo.dispose(); }
}
