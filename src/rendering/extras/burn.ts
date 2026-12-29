import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, Soften, type Shot } from './base';

/** Burn: the picture is eaten away from its weak places, with a glowing rim that creeps, spits and cools behind it. */
export class BurnPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly eat = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uSoft; uniform vec2 uDrift; uniform float uAspect, uAmount, uLevel, uForm, uScale, uRough, uFollow, uFrom, uRim, uHeat, uChar, uLeft, uFlicker, uAsh;
float cloud(vec2 q) { float h = 0., a = .55; for (int i = 0; i < 5; i++) { h += a * noise(q); a *= .28 + .36 * uRough; q = q * spin(.9) * 2.07 + 5.3; } return h; }
float field(vec2 p) { vec2 q = p * uScale; vec2 bend = vec2(noise(q * .7 + uDrift), noise(q * .7 - uDrift + 9.)) - .5; return cloud(q + bend * 1.2 + uDrift * .4); }
float ember(vec2 q) { q += (vec2(noise(q * .7), noise(q * .7 + 50.)) - .5) * 2.6; vec2 c = floor(q), h = hash2(c); float r = length(fract(q) - .22 - .56 * h) / (.04 + .17 * hash(c + 77.)); return step(.62, hash(c + 31.)) * (smoothstep(1., .3, r) + .3 * exp(-r * 1.4) * smoothstep(2.4, 1.4, r)); }
vec3 fire(float x) {
  if (uForm < .5) return vec3(1.5, .46, .06) * x + vec3(.3, .55, .25) * x * x * x * 1.6;
  if (uForm < 1.5) return vec3(.12, .55, 1.5) * x + vec3(.8, .75, .3) * x * x * x;
  if (uForm < 2.5) return vec3(.35, 1.4, .08) * x + vec3(.7, .3, .35) * x * x * x;
  vec3 c = uForm < 3.5 ? texture2D(uSoft, vUv).rgb : ink(clamp(x * .9, 0., 1.)); c /= max(max(c.r, max(c.g, c.b)), .06); return c * 1.3 * x + .5 * x * x * x;
}
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); vec4 plain = texture2D(uSource, vUv); float v = value(texture2D(uSoft, vUv).rgb), n = clamp((field(p) - .18) / .62, 0., 1.);
  float way = uFrom < .5 ? n : uFrom < 1.5 ? mix(n, length(p) / length(vec2(uAspect, 1.) * .5), .68) : uFrom < 2.5 ? mix(n, 1. - length(p) / length(vec2(uAspect, 1.) * .5), .68) : mix(n, vUv.y, .68);
  way = mix(way, v, uFollow * .75); float wide = .02 + uRim * .16, d = way - uLevel * (1. + wide); // Below 0 is gone.
  float spit = 1. - uFlicker * .75 * noise(p * uScale * 5. + vec2(uDrift.x * 6., uDrift.y * 6. + 3.)), x = clamp(1. - d / wide, 0., 1.), rim = d > 0. ? pow(x, 1.7) : exp(d / wide * 5.5) * .8, core = exp(-abs(d) / wide * 9.);
  float gone = smoothstep(.003, -.003, d), start = smoothstep(0., .03, uLevel); vec3 kept = plain.rgb * mix(1., 1. - uChar, start * smoothstep(wide * 3., wide * .4, d)), left = plain.rgb * uLeft * (.5 + .5 * n);
  float ash = d < 0. ? uAsh * exp(d / wide * 1.1) * max(ember(p * uScale * 11.), ember(p * spin(.63) * uScale * 7.3 + 31.)) * smoothstep(.3, .75, noise(p * uScale * 2.6 + uDrift * 5.)) : 0.; vec3 glow = fire(clamp(rim * spit + core * .5, 0., 1.25)) * uHeat * start + fire(.55) * ash * uHeat * start; float top = max(glow.r, max(glow.g, glow.b)); glow /= 1. + top * .25;
  vec3 col = mix(kept, left, gone) + glow; gl_FragColor = vec4(col, max(plain.a * mix(1., uLeft, gone), clamp(max(glow.r, max(glow.g, glow.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, n = Math.round(p.burnTurns ?? 1), swing = p.burnSwing ?? .5, t = Math.round(p.burnRuns ?? 1) * phase, amount = Math.min(1, p.burnAmount);
    const soft = this.soften.draw('soft', .006, 360, shot.source, aspect, this.into, this.with(shot)), level = amount * (1 - swing * (.5 + .5 * Math.cos(n * phase)));
    return this.run(shot, this.eat, { uSource: shot.source, uSoft: soft, uDrift: [Math.cos(t) * .35, Math.sin(t) * .35], uAspect: aspect, uAmount: amount, uLevel: level, uForm: Math.round(p.burnForm ?? 0), uFrom: Math.round(p.burnFrom ?? 0), uScale: p.burnScale ?? 3, uRough: p.burnRough ?? .5, uFollow: p.burnFollow ?? .3, uRim: p.burnRim ?? .4, uHeat: p.burnHeat ?? 1,
      uChar: p.burnChar ?? .7, uLeft: p.burnLeft ?? 0, uFlicker: p.burnFlicker ?? .5, uAsh: p.burnAsh ?? .5, ...paletteOf(shot.palette) }, this.target('eaten', width, height));
  }
}
