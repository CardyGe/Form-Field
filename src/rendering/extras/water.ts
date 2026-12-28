import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

const WAVES = 14;
/**
 * Underwater: sunlight through moving waves. Each place on the bottom finds the spot on the surface its light came through; where the
 * waves squeeze that spot small the light is bright. The bending of the waves is known exactly, so the net of light is sharp and never crawls.
 */
export class WaterPass extends ExtraPass {
  private readonly light = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec4 uWaves[${WAVES}]; uniform float uAspect, uAmount, uFocus, uBend, uLight, uSplit, uDeep, uOver, uTint;
void surface(vec2 x, out vec2 slope, out vec3 curve) {
  slope = vec2(0.); curve = vec3(0.);
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uWaves[i]; float a = dot(w.xy, x) + w.w, s = sin(a), c = cos(a); slope += w.z * w.xy * c; curve -= w.z * s * vec3(w.x * w.x, w.y * w.y, w.x * w.y); }
}
float gather(vec2 p, float deep) {
  vec2 x = p, g; vec3 h; for (int i = 0; i < 6; i++) { surface(x, g, h); x = mix(x, p - deep * g, .6); }
  surface(x, g, h); return 1. / max(abs((1. + deep * h.x) * (1. + deep * h.y) - deep * deep * h.z * h.z), .13);
}
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, g; vec3 h; surface(p, g, h);
  vec4 c = texture2D(uSource, fold(vUv + g * uBend * uAmount / shape)); float apart = uSplit * .22;
  vec3 sun = uSplit > 0. ? vec3(gather(p, uFocus * (1. - apart)), gather(p, uFocus), gather(p, uFocus * (1. + apart))) : vec3(gather(p, uFocus));
  sun = pow(sun, vec3(1.6)) * .42; vec3 lit = sun / (1. + sun * .15), sea = mix(vec3(1.), vec3(.32, .86, 1.), uTint);
  vec3 under = c.rgb * sea * ((1. - uDeep * .85) + lit * uLight * .95);
  vec3 bare = max(lit - .4, 0.) * uLight * uOver * .9 * mix(vec3(1.), vec3(.2, .8, 1.), .35 + uTint * .65) * (1. - clamp(max(c.r, max(c.g, c.b)), 0., 1.));
  gl_FragColor = mix(texture2D(uSource, vUv), vec4(under + bare, max(c.a, clamp(max(bare.r, max(bare.g, bare.b)), 0., 1.))), min(uAmount * 1.0, 1.));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, scale = p.waterScale ?? 4, runs = Math.round(p.waterRuns ?? 2);
    // Long waves run slowly and short ones fast, each a whole number of times per loop, all roughly one way as under a wind.
    const waves = Array.from({ length: WAVES }, (_, i) => { const k = scale * 2.6 * 1.17 ** i / 1.6, a = i * 2.39996 + .4, turns = Math.max(1, Math.round(runs * Math.sqrt(1.17 ** i))) * (i % 5 === 4 ? -1 : 1); return [Math.cos(a) * k, Math.sin(a) * k, .042 / k * 1.0, i * 1.9 + turns * phase]; }).flat();
    const focus = (.12 + 1.5 * (p.waterFocus ?? .5)) / scale * 1.9;
    return this.run(shot, this.light, { uSource: shot.source, uWaves: waves, uAspect: width / height, uAmount: Math.min(1, p.waterAmount), uFocus: focus, uBend: (p.waterBend ?? .4) * .55, uLight: p.waterLight ?? 1, uSplit: p.waterSplit ?? 0, uDeep: p.waterDeep ?? 0, uOver: p.waterOver ?? 0, uTint: p.waterTint ?? 0 }, this.target('lit', width, height));
  }
}
