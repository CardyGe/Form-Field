import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

/** Glitch: the picture breaks for a moment on the beat, in slices, blocks and split colours, and is whole again. Each break is dealt from its own number. */
export class JoltPass extends ExtraPass {
  private readonly tear = this.program(/* glsl */`
uniform sampler2D uSource; uniform float uAspect, uAmount, uForce, uSeed, uSlices, uBlocks, uShift, uSplit, uRepeat, uFlash, uLines, uSize, uPixel;
void main() {
  vec4 plain = texture2D(uSource, vUv); if (uForce <= 0.) { gl_FragColor = plain; return; } vec2 q = vUv; float split = uSplit * (.004 + .026 * hash(vec2(uSeed, 3.))) * uForce, lift = 0.; bool torn = false;
  // Slices of uneven height, each thrown sideways its own way.
  for (int i = 0; i < 2; i++) { float k = float(i), n = mix(2., 26., uSlices * uSlices) * (1. + k * 1.3) * (.6 + .8 * hash(vec2(uSeed, 20. + k))), row = floor(vUv.y * n + hash(vec2(uSeed, 40. + k))); vec2 h = hash2(vec2(row + k * 57., uSeed)); if (h.x < .12 + .24 * uForce) { q.x += (h.y - .5) * uShift * .55 * uForce / (1. + k * .5); split *= 1.4; torn = true; } }
  // Blocks that show another part of the picture, or the same part again and again.
  for (int i = 0; i < 9; i++) {
    float k = float(i); if (k >= uBlocks * 9.) break; vec2 a = hash2(vec2(k * 3., uSeed + 5.)), b = hash2(vec2(k * 3. + 1., uSeed + 5.)), c = hash2(vec2(k * 3. + 2., uSeed + 5.)); vec2 size = vec2(.05 + .42 * b.x * b.x, .02 + .22 * b.y * b.y) * (.35 + uSize * 1.3), at = a * 1.1 - .05, d = vUv - at;
    if (abs(d.x) < size.x * .5 && abs(d.y) < size.y * .5 && c.x < uForce * 1.3) { q = c.y < uRepeat ? vec2(at.x - size.x * .5, vUv.y + (a.x - .5) * uShift * .3) : vUv + (hash2(vec2(k, uSeed + 9.)) - .5) * uShift * .9; lift = c.y > .82 ? 1. : 0.; torn = true; }
  }
  vec3 col = vec3(texture2D(uSource, fold(q + vec2(split, 0.))).r, texture2D(uSource, fold(q)).g, texture2D(uSource, fold(q - vec2(split, 0.))).b); float a = max(texture2D(uSource, fold(q)).a, clamp(max(col.r, max(col.g, col.b)), 0., 1.));
  col = mix(col, (1. - clamp(col, 0., 1.)) * .9 * a * smoothstep(0., .3, max(col.r, max(col.g, col.b))), lift * uFlash); // Black stays black: a negative of nothing is a grey slab. if (torn) col *= 1. - uLines * .6 * step(.5, fract(vUv.y * 180.));
  gl_FragColor = mix(plain, vec4(col, a), uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, hits = Math.round(p.joltHits ?? 8), turn = phase / (Math.PI * 2), at = (((turn * hits) % hits) + hits) % hits, beat = Math.floor(at), t = at - beat, hold = p.joltHold ?? .4, steps = Math.round(p.joltSteps ?? 3);
    const pick = Math.abs(Math.sin(beat * 78.233 + 12.9) * 43758.5453) % 1, on = pick < (p.joltChance ?? 1) + 1e-6 && t < hold, step = Math.floor(t / hold * steps), force = on ? 1 - step / steps * .55 : 0;
    return this.run(shot, this.tear, { uSource: shot.source, uAspect: width / height, uAmount: Math.min(1, p.joltAmount), uForce: force, uSeed: beat * 17 + step + 1, uSlices: p.joltSlices ?? .4, uBlocks: p.joltBlocks ?? .5, uShift: p.joltShift ?? .5, uSplit: p.joltSplit ?? .5, uRepeat: p.joltStretch ?? .4, uFlash: p.joltInvert ?? .4, uLines: p.joltLines ?? .3, uSize: p.joltSize ?? .5, uPixel: 1 / height }, this.target('torn', width, height));
  }
}
