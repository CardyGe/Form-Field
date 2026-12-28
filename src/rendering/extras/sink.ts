import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Black hole: light passing a heavy star bends towards it, so the picture behind is squeezed into a ring round the dark. */
export class SinkPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly bend = this.program(/* glsl */`
uniform sampler2D uSource, uSoft; uniform vec4 uHoles[4]; uniform float uAspect, uAmount, uMany, uPull, uSwirl, uRing, uDisc, uSplit, uSpin, uPixel;
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, move = vec2(0.), at = p; float dark = 1.; vec3 light = vec3(0.);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uMany) break; vec2 c = uHoles[i].xy, d = p - c; float size = uHoles[i].z, r = max(length(d), 1e-4); vec2 out_ = d / r; if (size <= 0.) continue;
    float reach = size * 1.7 * sqrt(uPull), near = size / r;
    // Round it first, faster the closer, then in towards the star.
    vec2 turned = d * spin(uSwirl * 5. * near * near * near) - d; move += turned - out_ * reach * reach / r;
    dark *= smoothstep(size - uPixel * 1.5, size + uPixel * 1.5, r);
    float a = atan(d.y, d.x), off = r / size - 1.; vec3 round_ = texture2D(uSoft, fold(vec2(a / TAU * 2. + float(i) * .3, .5 + .3 * sin(a)))).rgb; round_ = round_ / max(max(round_.r, max(round_.g, round_.b)), .08);
    float bright = .55 + .45 * sin(a + 2.2), hot = exp(-pow(max(off, 0.) * size / (.0022 + size * .018), 2.)) * step(0., off) + .3 * exp(-max(off, 0.) * 9.);
    light += (round_ * .75 + .3) * hot * bright * uRing * 1.25;
    if (uDisc > 0. && off > 0.) {
      // Bands of light that stream round: long along the way they go, thin across it.
      float lane = off * 9., wind = a * 2. / TAU * 3. - uSpin / TAU * 3. + 1.6 / (off + .45); vec2 q = vec2(mod(wind, 6.), lane);
      float grain = mix(mix(noise(vec2(q.x * 2., q.y)), noise(vec2((q.x - 6.) * 2., q.y)), smoothstep(5., 6., q.x)), .5, .15); 
      light += round_ * pow(smoothstep(.3, .85, grain), 1.5) * exp(-off * 2.6) * smoothstep(0., .12, off) * (.35 + .65 * bright) * uDisc * 1.3;
    }
  }
  vec3 sum = vec3(0.), weight = vec3(0.); float solid = 0.;
  for (int i = 0; i < 7; i++) {
    float s = (float(i) + .5) / 7.; vec3 w = max(1. - abs(s - vec3(.15, .5, .85)) * 2.6, 0.) + .003;
    vec4 c = texture2D(uSource, fold((p + move * (1. + (s - .5) * uSplit * .4)) / shape + .5)); sum += c.rgb * w; weight += w; solid = max(solid, c.a);
  }
  vec3 c = sum / weight * mix(1., dark, min(uAmount * 4., 1.)); light *= dark * min(uAmount * 2., 1.); light /= 1. + max(light.r, max(light.g, light.b)) * .3;
  gl_FragColor = vec4(c + light * (1. - .5 * clamp(max(c.r, max(c.g, c.b)), 0., 1.)), max(max(solid, 1. - dark), clamp(max(light.r, max(light.g, light.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, many = Math.round(p.sinkCount ?? 1), amount = Math.min(1, p.sinkAmount), t = Math.round(p.sinkTurns ?? 1) * phase, orbit = p.sinkOrbit ?? 0;
    const holes = Array.from({ length: 4 }, (_, i) => {
      const a = t + i * Math.PI * 2 / many, ring = many > 1 ? .12 + orbit * .3 : orbit * .28;
      return [(p.sinkX ?? 0) * aspect + Math.cos(a) * ring * aspect * .75, (p.sinkY ?? 0) + Math.sin(many > 1 ? a : a * 2) * ring * .8, i < many ? (p.sinkSize ?? .2) * [1, .72, .85, .6][i] / Math.sqrt(many) ** .6 * amount : 0, 0];
    }).flat();
    const soft = this.soften.draw('soft', .02, 180, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.bend, { uSource: shot.source, uSoft: soft, uHoles: holes, uAspect: aspect, uAmount: amount, uMany: many, uPull: p.sinkPull ?? 1, uSwirl: p.sinkSwirl ?? 0, uRing: p.sinkRing ?? 1, uDisc: p.sinkDisc ?? 0, uSplit: p.sinkSplit ?? 0,
      uSpin: Math.round(p.sinkSpins ?? 3) * phase * 2, uPixel: 1 / height }, this.target('bent', width, height));
  }
}
