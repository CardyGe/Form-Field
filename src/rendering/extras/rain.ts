import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Rain on glass: every drop is a small lens holding the picture upside down. Running drops wipe the mist and leave beads behind. */
export class RainPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly wet = this.program(/* glsl */`
uniform sampler2D uSource, uSoft; uniform float uAspect, uAmount, uDrops, uRun, uSize, uFog, uShine, uFalls, uTime, uPixel;
vec2 bend = vec2(0.); float cover = 0., clear_ = 0., gleam = 0., shade = 1.;
// One drop, d from its middle in its own radii. The nearest to the eye wins.
void drop(vec2 d, float r) {
  float l = length(d); if (l > 1. || r <= 0.) return;
  float in_ = smoothstep(1., 1. - min(uPixel * 1.5 / r, .8), l);
  bend = -d * r * (4. + 3. * l * l); cover = max(cover, in_);
  shade = mix(shade, 1. - .75 * smoothstep(.55, 1., l) * smoothstep(-.6, .8, d.y + .2), in_);
  gleam = mix(gleam, smoothstep(.34, .1, length(d - vec2(-.35, .42))) + .35 * smoothstep(.25, 0., abs(l - .78)) * smoothstep(.2, 1., -d.y), in_);
}
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.);
  for (int layer = 0; layer < 2; layer++) {
    float grid = (layer == 0 ? 17. : 8.) / uSize; vec2 cell = floor(p * grid);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 i = cell + vec2(float(x), float(y)) + float(layer) * 91., a = hash2(i), b = hash2(i + 53.);
      if (b.x > uDrops * (layer == 0 ? .95 : .55)) continue;
      // Each one gathers, sits and dries once a loop, in its own time.
      float life = fract(uTime + b.y), r = (.14 + .3 * a.x * a.y + .12 * a.x) * smoothstep(0., .12, life) * smoothstep(1., .7, life);
      drop((p - (i - float(layer) * 91. + .5 + (a - .5) * .7) / grid) * grid / max(r, 1e-3) * vec2(1., .92), r / grid * uAmount);
    }
  }
  for (int layer = 0; layer < 2; layer++) {
    float columns = (layer == 0 ? 8. : 5.) / uSize; float column = floor(p.x * columns);
    for (int x = -1; x <= 1; x++) {
      vec2 i = vec2(column + float(x), 400. + float(layer) * 77.), a = hash2(i), b = hash2(i + 19.);
      if (b.x > uRun) continue;
      // Whole falls a loop. It sticks and slips on the way, but never climbs.
      float t = fract(uTime * (uFalls + floor(b.y * 2.) * step(.5, uFalls)) + a.x + .07 * float(layer)), f = t + .038 * sin(t * TAU * 4.) + .012 * sin(t * TAU * 9. + a.y * 6.);
      float r = (.13 + .1 * a.y) / columns * uAmount, top = .5 + r * 3. - f * (1. + r * 6. + .45), way = (i.x + .5 + (a.y - .5) * .5) / columns;
      float swing = .1 / columns; vec2 mid = vec2(way + swing * sin(top * 17. + a.x * 40.), top);
      float above = p.y - top, path = way + swing * sin(p.y * 17. + a.x * 40.), off = abs(p.x - path);
      if (above > 0. && above < .45) {
        float fade = 1. - above / .45; clear_ = max(clear_, smoothstep(r * .95, r * .55, off) * smoothstep(0., .35, fade));
        // Beads left on the track, shrinking as they dry.
        float rung = floor(p.y * columns * 5.), jog = hash(vec2(i.x * 7. + 3., rung));
        if (jog > .35) drop((p - vec2(path + (jog - .7) * r, (rung + .5) / columns / 5.)) / max(r * .42 * jog * fade, 1e-5), r * .42 * jog * fade);
      }
      vec2 d = (p - mid) / max(r, 1e-5); d.y *= d.y > 0. ? .62 : 1.05; d.x *= 1. + max(d.y, 0.) * .5;
      drop(d, r);
    }
  }
  float mist = uFog * uAmount * (1. - clear_);
  vec4 c = mix(texture2D(uSource, vUv), texture2D(uSoft, vUv), smoothstep(0., .2, mist));
  c.rgb = c.rgb * (1. - .12 * mist) + .018 * mist * c.a;
  vec4 seen = texture2D(uSource, fold(vUv + bend / vec2(uAspect, 1.))); seen.rgb *= shade; c = mix(c, seen, cover);
  c.rgb += (texture2D(uSoft, vUv).rgb * 2. + .12 * c.a) * gleam * cover * uShine;
  gl_FragColor = c;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, h = Math.min(360, height / 2), aspect = width / height, sigma = .004 + .022 * (p.rainFog ?? 0) * Math.min(1, p.rainAmount);
    const soft = this.soften.draw('soft', sigma, h, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.wet, { uSource: shot.source, uSoft: soft, uAspect: aspect, uAmount: Math.min(1, p.rainAmount), uDrops: p.rainDrops ?? .6, uRun: p.rainRun ?? .5, uSize: p.rainSize ?? 1, uFog: p.rainFog ?? 0, uShine: p.rainShine ?? 0,
      uFalls: Math.round(p.rainFalls ?? 1), uTime: phase / (Math.PI * 2), uPixel: 1 / height }, this.target('wet', width, height));
  }
}
