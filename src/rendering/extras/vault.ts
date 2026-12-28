import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

const MOST = 24, TAU = Math.PI * 2;
const noise = (i: number, k: number) => { const n = Math.sin(i * 127.1 + k * 311.7 + 5.3) * 43758.5453; return n - Math.floor(n); };
/** Where every ring stands: whole swings, turns or steps per loop, so the last meets the first. */
export function vaultAngles(p: Record<string, number>, phase: number): number[] {
  const move = Math.round(p.vaultMove ?? 2), n = Math.round(p.vaultTurns ?? 2), swing = p.vaultSwing ?? .6, lag = p.vaultLag ?? 0, step = (p.vaultTurn ?? 40) * Math.PI / 180;
  return Array.from({ length: MOST }, (_, i) => {
    const way = i % 2 ? -1 : 1, rest = step * i;
    if (move === 0) return rest + way * swing * 1.4 * Math.sin(n * phase - lag * i * .7);
    if (move === 1) return rest + way * n * phase;
    // One step would land where it began, so one means there and back.
    const goes = Math.abs(n) === 1 ? n * 2 : n, steps = Math.max(1, Math.abs(goes)), t = (((phase / TAU * goes - lag * i * .06) % steps) + steps) % steps, k = Math.floor(t), f = Math.min(1, (t - k) * 2.2), ease = f < 1 ? 1 - (1 - f) ** 3 * Math.cos(f * 4.5) : 1;
    const at = (j: number) => (noise(i, j % steps) * 2 - 1) * swing * 2.2;
    return rest + at(k) + (at(k + 1) - at(k)) * ease;
  });
}
/** Turning rings: found from the middle out, so an inner ring always lies on the one outside it. */
export class VaultPass extends ExtraPass {
  private readonly cut = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uCentre; uniform float uAngles[${MOST}], uAspect, uAmount, uForm, uRings, uZoom, uDepth, uLine, uFar, uPixel;
float reach(vec2 p) {
  if (uForm < .5) return length(p); if (uForm < 1.5) return max(abs(p.x), abs(p.y)) * 1.13; if (uForm < 2.5) { p = abs(p); return max(p.x * .8660254 + p.y * .5, p.y) * 1.07; }
  return max(abs(p.x) * .8660254 + p.y * .5, -p.y) * 1.45;
}
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape - uCentre, q = p; float wide = uFar / uRings, off = 9., under = 9., ring = uRings - 1.; vec2 e = vec2(.002, 0.), n = vec2(0.);
  for (int i = 0; i < ${MOST}; i++) {
    if (float(i) >= uRings) break; float a = uAngles[i]; q = p * spin(a); float r = reach(q), edge = (float(i) + 1.) * wide - r;
    if (edge > 0. || float(i) > uRings - 1.5) { off = float(i) > uRings - 1.5 ? 9. : edge; ring = float(i); n = vec2(reach((p + e) * spin(a)) - r, reach((p + e.yx) * spin(a)) - r) / e.x; break; }
    under = min(under, -edge);
  }
  float close = 1. + uZoom * .6 * uAmount * (mod(ring, 2.) < .5 ? 1. : -.35); vec4 c = texture2D(uSource, fold((q / close + uCentre) / shape + .5));
  float lit = dot(n, normalize(vec2(-.5, .85))), lip = smoothstep(.004 + uPixel, .004 - uPixel, off), bevel = exp(-off * 90.);
  float shade = 1. - uDepth * uAmount * .85 * exp(-under / (.004 + wide * .22)) * (1. - .35 * lit), top = max(c.r, max(c.g, c.b));
  c.rgb *= shade * (1. + uDepth * uAmount * bevel * lit * .8);
  c.rgb += (c.rgb / max(top, .08) * .7 + .25 * c.a) * lip * uLine * uAmount * (.35 + .65 * max(lit, 0.));
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.vaultAmount), x = (p.vaultX ?? 0) * aspect, y = p.vaultY ?? 0;
    return this.run(shot, this.cut, { uSource: shot.source, uCentre: [x, y], uAngles: vaultAngles(p, phase).map(a => a * amount ** 2), uAspect: aspect, uAmount: amount, uForm: Math.round(p.vaultForm ?? 0), uRings: Math.round(p.vaultCount ?? 7), uZoom: p.vaultZoom ?? 0, uDepth: p.vaultDepth ?? 0, uLine: p.vaultLine ?? 0,
      uFar: Math.hypot(aspect / 2 + Math.abs(x), .5 + Math.abs(y)) * 1.02, uPixel: 1 / height }, this.target('cut', width, height));
  }
}
