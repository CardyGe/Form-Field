import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Rave glasses: a diffraction grating in front of the eye. Every light is seen again beside itself, spread into its colours. */
export class GratePass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly lights = this.program(/* glsl */`
uniform sampler2D uSource, uAround; uniform float uFrom, uPure;
// A light is what stands out from its surroundings: a picture that is bright all over would only throw fog.
void main() { vec3 c = texture2D(uSource, vUv).rgb; float v = value(c), on = smoothstep(uFrom, min(uFrom + .3, 1.), v) * smoothstep(.04, .3, v - value(texture2D(uAround, vUv).rgb) * .92), top = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(mix(c, vec3(top), uPure) * on, 1.); }`);
  private readonly fan = this.program(/* glsl */`
uniform sampler2D uLights; uniform float uAspect, uForm, uSpokes, uReach, uLong, uOrders, uTurn;
vec3 rainbow(float u) { return clamp(vec3(1.5 - abs(u - .82) * 5.2, 1.45 - abs(u - .5) * 5., 1.5 - abs(u - .16) * 5.2), 0., 1.) + vec3(.35, 0., .5) * smoothstep(.2, 0., u); }
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape; vec3 sum = vec3(0.); float jog = hash(gl_FragCoord.xy) - .5;
  int spokes = int(uSpokes);
  for (int o = 1; o <= 3; o++) {
    if (float(o) > uOrders) break; float order = float(o), dim = o == 1 ? 1. : o == 2 ? .5 : .28;
    for (int s = 0; s < 12; s++) {
      if (s >= spokes) break; float a = float(s) / float(spokes) * TAU + uTurn;
      for (int n = 0; n < 16; n++) {
        float u = (float(n) + .5 + jog * .8) / 16., far = uReach * order * (1. + (u - .5) * uLong), b = a + (uForm > .5 ? (u - .5) * 1.5 + order * .35 : 0.);
        vec2 q = (p - vec2(cos(b), sin(b)) * far) / shape + .5; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
        sum += texture2D(uLights, q).rgb * rainbow(u) * dim;
      }
    }
  }
  gl_FragColor = vec4(sum / (3.2 * sqrt(float(spokes))), 1.);
}`);
  private readonly lay = this.program(/* glsl */`
uniform sampler2D uSource, uFan; uniform float uAmount, uLight, uPicture;
void main() {
  vec4 c = texture2D(uSource, vUv); vec3 l = texture2D(uFan, vUv).rgb;
  // Where many lights overlap their rainbows add up to grey fog: only the pure colour is kept.
  l = max(l - min(l.r, min(l.g, l.b)) * .92, 0.) * 1.3; l *= max(l.r, max(l.g, l.b)) / (max(l.r, max(l.g, l.b)) + .35) * uLight * uAmount; l /= 1. + max(l.r, max(l.g, l.b)) * .5;
  c.rgb *= mix(1., uPicture, uAmount); c.rgb += l * (1. - .5 * clamp(max(c.r, max(c.g, c.b)), 0., 1.));
  gl_FragColor = vec4(c.rgb, max(c.a, clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, lines = 432;
    const around = this.soften.draw('around', .05, 270, shot.source, aspect, this.into, this.with(shot));
    const lights = this.soften.draw('lights', .0028, lines, this.run(shot, this.lights, { uSource: shot.source, uAround: around, uFrom: p.grateFrom ?? .35, uPure: p.gratePure ?? .8 }, this.target('lightsA', lines * aspect, lines)), aspect, this.into, this.with(shot));
    const fan = this.run(shot, this.fan, { uLights: lights, uAspect: aspect, uForm: Math.round(p.grateForm ?? 0), uSpokes: Math.round(p.grateSpokes ?? 6), uReach: (p.grateReach ?? .45) * (1 + (p.grateBreath ?? 0) * .35 * Math.sin(phase)), uLong: p.grateLength ?? .6, uOrders: Math.round(p.grateOrders ?? 2),
      uTurn: (p.grateTurn ?? 0) * Math.PI / 180 + Math.round(p.grateTurns ?? 0) * phase }, this.target('fan', lines * aspect, lines));
    const smooth = this.soften.draw('smooth', .0025, lines, fan, aspect, this.into, this.with(shot));
    return this.run(shot, this.lay, { uSource: shot.source, uFan: smooth, uAmount: Math.min(1, p.grateAmount), uLight: p.grateLight ?? 1, uPicture: p.gratePicture ?? 1 }, this.target('laid', width, height));
  }
}
