import type * as THREE from 'three';
import { ExtraPass, Level, levelGLSL, Soften, type Shot } from './base';

/** Rave glasses: a diffraction grating in front of the eye. Every light is seen again beside itself, spread into its colours. */
export class GratePass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly level = new Level(f => this.program(f));
  private readonly lights = this.program(levelGLSL + /* glsl */`
uniform sampler2D uSource; uniform float uFrom, uPure, uAspect;
// A grating shows its colours only round points of light: a broad bright shape would throw fog. So the picture is taken as
// scattered lamps, each as bright as the picture is there; they stand still, so nothing jumps as the picture moves.
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.) * 4.6; float from = raise(uFrom, .35); vec3 sum = vec3(0.);
  for (int k = 0; k < 9; k++) {
    vec2 i = floor(p) + vec2(float(k % 3), float(k / 3)) - 1., at = (i + .5 + (hash2(i + 40.) - .5) * .8) / 4.6; float d = length(p / 4.6 - at); if (d > .04) continue;
    vec3 c = texture2D(uSource, clamp(at / vec2(uAspect, 1.) + .5, 0., 1.)).rgb; float top = max(c.r, max(c.g, c.b)); sum += mix(c, vec3(top), uPure) * smoothstep(from - .1, from + .15, value(c)) * (exp(-d * d / .00006) + .12 * exp(-d * d / .0005));
  }
  gl_FragColor = vec4(sum, 1.);
}`);
  private readonly fan = this.program(/* glsl */`
uniform sampler2D uLights; uniform float uAspect, uForm, uSpokes, uReach, uLong, uOrders, uTurn;
vec3 rainbow(float u) { return clamp(vec3(1.5 - abs(u - .82) * 5.2, 1.45 - abs(u - .5) * 5., 1.5 - abs(u - .16) * 5.2), 0., 1.) + vec3(.35, 0., .5) * smoothstep(.2, 0., u); }
// A ray fades in and out, or it is a stick.
float ray(float u) { return smoothstep(0., .3, u) * smoothstep(1., .45, u); }
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape; vec3 sum = vec3(0.); float jog = hash(gl_FragCoord.xy) - .5;
  int spokes = int(uSpokes);
  for (int o = 1; o <= 3; o++) {
    if (float(o) > uOrders) break; float order = float(o), dim = o == 1 ? 1. : o == 2 ? .5 : .28;
    for (int s = 0; s < 12; s++) {
      if (s >= spokes) break; float a = float(s) / float(spokes) * TAU + uTurn;
      for (int n = 0; n < 24; n++) {
        float u = (float(n) + .5 + jog) / 24., far = uReach * order * (1. + (u - .5) * uLong * 1.7), b = a + (uForm > .5 ? (u - .5) * 1.5 + order * .35 : 0.);
        vec2 q = (p - vec2(cos(b), sin(b)) * far) / shape + .5; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
        sum += texture2D(uLights, q).rgb * rainbow(u) * ray(u) * dim;
      }
    }
  }
  gl_FragColor = vec4(sum / .8, 1.);
}`);
  private readonly lay = this.program(/* glsl */`
uniform sampler2D uSource, uFan, uLights; uniform float uAmount, uLight, uPicture;
void main() {
  vec4 c = texture2D(uSource, vUv); vec3 l = texture2D(uFan, vUv).rgb;
  // Where many lights overlap their rainbows add up to grey fog: only the pure colour is kept.
  l = max(l - min(l.r, min(l.g, l.b)) * .92, 0.) * 1.3; l *= max(l.r, max(l.g, l.b)) / (max(l.r, max(l.g, l.b)) + .35) * uLight * uAmount; l /= 1. + max(l.r, max(l.g, l.b)) * .5;
  // The lamp itself, so its rays have a middle.
  vec3 lamp = texture2D(uLights, vUv).rgb; l += (lamp * .6 + lamp * lamp) * min(uLight, 1.) * uAmount;
  // On a bright picture they take its place: added to it, they would drown.
  c.rgb *= mix(1., uPicture, uAmount) * (1. - .7 * min(max(l.r, max(l.g, l.b)), 1.)); c.rgb += l * (1. - .5 * clamp(max(c.r, max(c.g, c.b)), 0., 1.));
  gl_FragColor = vec4(c.rgb, max(c.a, clamp(max(l.r, max(l.g, l.b)), 0., 1.)));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, lines = 432;
    const near = this.soften.draw('near', .008, 270, shot.source, aspect, this.into, this.with(shot));
    const lights = this.run(shot, this.lights, { uSource: near, uLevel: this.level.draw(near, this.intoMips, this.with(shot)), uFrom: p.grateFrom ?? .35, uPure: p.gratePure ?? .8, uAspect: aspect }, this.target('lights', lines * aspect, lines));
    const fan = this.run(shot, this.fan, { uLights: lights, uAspect: aspect, uForm: Math.round(p.grateForm ?? 0), uSpokes: Math.round(p.grateSpokes ?? 6), uReach: (p.grateReach ?? .45) * (1 + (p.grateBreath ?? 0) * .35 * Math.sin(phase)), uLong: p.grateLength ?? .6, uOrders: Math.round(p.grateOrders ?? 2),
      uTurn: (p.grateTurn ?? 0) * Math.PI / 180 + Math.round(p.grateTurns ?? 0) * phase }, this.target('fan', lines * aspect, lines));
    const smooth = this.soften.draw('smooth', .0034, lines, fan, aspect, this.into, this.with(shot));
    return this.run(shot, this.lay, { uSource: shot.source, uFan: smooth, uLights: lights, uAmount: Math.min(1, p.grateAmount), uLight: p.grateLight ?? 1, uPicture: p.gratePicture ?? 1 }, this.target('laid', width, height));
  }
}
