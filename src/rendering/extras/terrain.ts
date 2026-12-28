import type * as THREE from 'three';
import { copyFragment, ExtraPass, Slope, Soften, type Shot } from './base';

/** Landscape: the picture lies down and rises where it is bright, and you fly over it. It is laid out mirrored, so a whole number of its lengths closes the loop. */
export class TerrainPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly slope = new Slope(f => this.program(f));
  private readonly copy = this.program(copyFragment);
  private readonly land = this.program(/* glsl */`
uniform sampler2D uSource, uMip, uSoft, uSlope; uniform float uAspect, uAmount, uForm, uHeight, uTilt, uFly, uAside, uScale, uFog, uSky, uLines, uGlow, uShade, uBank, uPixel, uNear;
vec2 lay(vec2 x) { return fold(vec2(x.x / uAspect, x.y) / uScale + vec2(.5 + uAside, .5 + uFly)); }
float up(vec2 x) { return texture2D(uSlope, lay(x)).r * uHeight; }
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.) * spin(uBank); float s = sin(uTilt), k = cos(uTilt);
  // At rest the eye hangs straight over the picture and sees exactly the frame; then it leans back towards the horizon.
  vec3 fwd = vec3(0., s, -k), rise = vec3(0., k, s), eye = -fwd * uNear + vec3(0., 0., uHeight * .9), ray = normalize(fwd * .9 + vec3(1., 0., 0.) * p.x + rise * p.y);
  float t = 0., far = 14., lastT, h = 0.; bool hit = false;
  vec3 mist = texture2D(uSoft, vec2(vUv.x, .5)).rgb * .35, sky = mix(mist * uSky * exp(-max(ray.z, 0.) * 5.) * 2.2, vec3(0.), 0.) + plain.rgb * uSky * .5 * smoothstep(0., .25, ray.z);
  if (ray.z < -.0005 || eye.z < uHeight) {
    t = max((uHeight - eye.z) / min(ray.z, -.0005), .02); lastT = t; float jog = hash(gl_FragCoord.xy);
    float end = ray.z < -.0005 ? min(-eye.z / ray.z, far) : far, stride = max((end - t) / 90., .0012); t += stride * jog * .5;
    for (int i = 0; i < 110; i++) { vec3 x = eye + ray * t; float gap = x.z - up(x.xy); if (gap < 0.) { hit = true; break; } lastT = t; t += max(min(gap * .7, .4), stride * .5) * (1. + t * .05); if (t > end) { hit = ray.z < -.0005 && end < far; t = min(t, end); break; } }
    if (hit) for (int i = 0; i < 6; i++) { float m = (t + lastT) * .5; vec3 x = eye + ray * m; if (x.z < up(x.xy)) t = m; else lastT = m; }
  }
  vec3 col = sky; float a = plain.a;
  if (hit) {
    vec3 x = eye + ray * t; vec2 u = lay(x.xy); h = texture2D(uSlope, u).r; vec2 e = vec2(.006, 0.); vec3 n = normalize(vec3(up(x.xy - e) - up(x.xy + e), up(x.xy - e.yx) - up(x.xy + e.yx), 2. * e.x));
    float foot = t * uPixel / .9 / max(abs(ray.z), .08) / uScale; vec4 c = textureLod(uMip, u, max(log2(foot / uPixel) * .75, 0.));
    float sun = max(dot(n, normalize(vec3(-.6, .35, .55))), 0.), edge = pow(1. - max(dot(n, -ray), 0.), 3.), lit = mix(1., .22 + 1.15 * sun, uShade);
    vec3 pure = c.rgb / max(max(c.r, max(c.g, c.b)), .12); col = c.rgb * lit + c.rgb * edge * uGlow * .6;
    if (uForm > .5) {
      vec2 at = uForm < 1.5 ? (x.xy + vec2(0., uFly * uScale)) * uLines / 2. / uScale : vec2(h * uLines * .8), w = max(fwidth(at), vec2(1e-4)), near = abs(fract(at - .5) - .5) / w;
      float line = uForm < 1.5 ? max(smoothstep(1.4, .3, near.x) * min(1., .45 / w.x), smoothstep(1.4, .3, near.y) * min(1., .45 / w.y)) : smoothstep(1.4, .3, near.x) * min(1., .5 / w.x), haze = exp(-(uForm < 1.5 ? min(abs(fract(at.x - .5) - .5), abs(fract(at.y - .5) - .5)) : abs(fract(at.x - .5) - .5)) * 14.);
      col = c.rgb * .1 * lit + (pure * (.25 + .75 * h) + .1 * h) * (line * 1.1 + haze * uGlow * .22);
    }
    float clear = exp(-t * uFog * uFog * 1.6); col = mix(mist * uSky * 1.6, col, clear); a = max(c.a, clamp(max(col.r, max(col.g, col.b)), 0., 1.));
  }
  gl_FragColor = mix(plain, vec4(col, a), smoothstep(0., .12, uAmount));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.terrainAmount), turn = phase / (Math.PI * 2), scale = p.terrainScale ?? 1;
    const mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps')), soft = this.soften.draw('soft', .05, 270, shot.source, aspect, this.into, this.with(shot)), slope = this.slope.draw(.003 + .02 * ((p.terrainSmooth ?? .3) ** 1.5), shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.land, { uSource: shot.source, uMip: mip, uSoft: soft, uSlope: slope, uAspect: aspect, uAmount: amount, uForm: Math.round(p.terrainForm ?? 0), uHeight: (p.terrainHeight ?? .4) * .6 * amount, uTilt: (p.terrainTilt ?? 68) * Math.PI / 180 * amount, uFly: 2 * Math.round(p.terrainRuns ?? 1) * turn,
      uAside: (p.terrainSway ?? 0) * .25 * Math.sin(phase), uBank: -(p.terrainSway ?? 0) * .22 * Math.cos(phase), uScale: scale, uFog: p.terrainFog ?? .5, uSky: p.terrainSky ?? .5, uLines: Math.round(p.terrainLines ?? 24), uGlow: p.terrainGlow ?? .5, uShade: p.terrainShade ?? .6, uPixel: 1 / height, uNear: .9 - .45 * amount * (p.terrainNear ?? .3) }, this.target('land', width, height));
  }
}
