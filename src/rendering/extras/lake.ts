import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

const WAVES = 10;
/** Reflection: a sheet of dark water under the picture. Each place on it looks up at the picture, thrown about by the ripples there. */
export class LakePass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly water = this.program(/* glsl */`
uniform sampler2D uSource, uMip; uniform vec4 uWaves[${WAVES}]; uniform float uAspect, uAmount, uForm, uLine, uRipple, uLight, uFade, uBlur, uTint, uGlint, uDrop, uPixel, uRings;
void main() {
  vec4 plain = texture2D(uSource, vUv); float y = vUv.y, mid = .5; bool roof = uForm > .5 && y > mid; if (roof) y = 1. - y; float down = uLine - y;
  vec2 up = vUv; if (uForm < .5) up.y = vUv.y; vec4 dry = plain; if (down <= 0.) { gl_FragColor = dry; return; }
  // The floor runs away from the eye to the line: near the line a small step up the picture is a long way over the water.
  float far = .5 / (down / max(uLine, .02) * .5 + .02); vec2 at = vec2((vUv.x - .5) * uAspect * far * .55, far), slope = vec2(0.);
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uWaves[i]; float size = length(w.xy) * far * uPixel * 4.; slope += w.xy / length(w.xy) * w.z * cos(dot(w.xy, at) + w.w) * exp(-size * size * 2.); }
  // Drops: each falls somewhere in its own square of the water, over and over, and its ring runs out and dies.
  float hits = 0.; if (uRings > 0.) for (int k = 0; k < 9; k++) {
    vec2 i = floor(at * vec2(2.4, .9)) + vec2(float(k % 3), float(k / 3)) - 1., h = hash2(i + 71.); float t = uDrop + hash(i + 7.), life = fract(t);
    vec2 to = at - (i + .2 + .6 * h) / vec2(2.4, .9); float r = length(to * vec2(1., .55)), x = (r - life * .5) * 26.;
    float wave = exp(-x * x * .35) * (1. - life) * smoothstep(0., .05, life) * exp(-max(far - 2., 0.) * .35); slope += to / max(length(to), .02) * sin(x * 1.6) * wave * uRings * 2.4; hits += wave * uRings;
  }
  slope *= mix(uRipple, 1., clamp(hits, 0., 1.)); float reach = down / max(uLine, .02); vec2 q = vec2(vUv.x + slope.x * (.02 + .07 * reach) / uAspect, uLine + down * (1. + slope.y * .5) + abs(slope.y) * .02 * reach);
  if (roof) q.y = 1. - q.y; vec4 c = textureLod(uMip, fold(q), uBlur * (1. + 4. * reach) + 1.2 * uRipple * reach);
  float light = uLight * mix(1., exp(-reach * 1.8), uFade); vec3 col = c.rgb * mix(vec3(1.), vec3(.35, .75, 1.), uTint) * light;
  col += c.rgb * uGlint * pow(clamp(slope.y * .5 + .5, 0., 1.), 4.) * 1.5 * light; col += (c.rgb + textureLod(uMip, fold(q), 6.).rgb * .6) * hits * .9 * light; float lip = exp(-down * 160.) * uGlint; col += (c.rgb + .04) * lip * .6;
  gl_FragColor = mix(plain, vec4(col, max(c.a * min(light, 1.), clamp(max(col.r, max(col.g, col.b)), 0., 1.))), uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, scale = p.lakeScale ?? 4, runs = Math.round(p.lakeRuns ?? 2), form = Math.round(p.lakeForm ?? 0);
    const waves = Array.from({ length: WAVES }, (_, i) => { const k = scale * 1.4 * 1.28 ** i, a = 1.5708 + (i % 2 ? 1 : -1) * (.25 + (i * .37) % 1) * .9; return [Math.cos(a) * k, Math.sin(a) * k, .34 / (1 + i * .22), i * 2.4 + Math.max(1, Math.round(runs * Math.sqrt(1.28 ** i))) * phase]; }).flat();
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    return this.run(shot, this.water, { uSource: shot.source, uMip: mip, uWaves: waves, uAspect: width / height, uAmount: Math.min(1, p.lakeAmount), uForm: form, uLine: form ? (p.lakeLine ?? .4) * .8 : p.lakeLine ?? .4, uRipple: p.lakeRipple ?? .4, uLight: p.lakeLight ?? .8, uFade: p.lakeFade ?? .4, uBlur: p.lakeBlur ?? .2, uTint: p.lakeTint ?? .2, uGlint: p.lakeGlint ?? .4, uDrop: Math.round(p.lakeDrops ?? 6) * phase / (Math.PI * 2) + 64, uRings: p.lakeRings ?? 0, uPixel: 1 / height }, this.target('wet', width, height));
  }
}
