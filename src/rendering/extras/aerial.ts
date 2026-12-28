import type * as THREE from 'three';
import { ExtraPass, type Shot } from './base';

/** Bad signal: a weak broadcast. Echoes of the picture, a hold that slips and rolls, lines that lean, snow, and colour that beats against the luma. */
export class AerialPass extends ExtraPass {
  private readonly receive = this.program(/* glsl */`
uniform sampler2D uSource; uniform float uAspect, uAmount, uGhost, uGhosts, uBend, uSkew, uRoll, uBar, uSnow, uRainbow, uHum, uColour, uSoft, uTurn, uSeed, uPixel;
vec3 yiq(vec3 c) { return vec3(dot(c, vec3(.299, .587, .114)), dot(c, vec3(.596, -.274, -.322)), dot(c, vec3(.211, -.523, .312))); }
vec3 back(vec3 y) { return vec3(y.x + .956 * y.y + .621 * y.z, y.x - .272 * y.y - .647 * y.z, y.x - 1.106 * y.y + 1.703 * y.z); }
void main() {
  vec4 plain = texture2D(uSource, vUv); float lines = 270., row = floor(vUv.y * lines), y = vUv.y + uRoll * uAmount, black = 0., roll = fract(y);
  if (uBar > 0.) { float gap = .055 * uBar; float d = min(roll, 1. - roll); black = smoothstep(gap, gap * .7, d); }
  float t = uTurn * TAU, wave = sin(vUv.y * 5. + t) * .5 + sin(vUv.y * 13. - t * 2.) * .25 + sin(vUv.y * 31. + t * 3.) * .1, slip = pow(noise(vec2(vUv.y * 5. + 20. * hash(vec2(uSeed, 2.)), 1.)), 6.) * uSkew;
  float off = (wave * uBend * .07 + slip * .8 + (hash(vec2(row, uSeed)) - .5) * (uBend * .006 + slip * .1)) * uAmount; vec2 q = vec2(vUv.x + off, roll);
  vec3 sum = vec3(0.), hue = vec3(0.); float solid = 0., n = 0.; for (int i = -3; i <= 3; i++) { float k = float(i), w = exp(-k * k * .22); vec4 c = texture2D(uSource, vec2(fold(q + vec2(k * uSoft * .0022, 0.)))); sum += vec3(yiq(sqrt(max(c.rgb, 0.))).x, 0., 0.) * w; hue += yiq(sqrt(max(texture2D(uSource, fold(q + vec2(k * .0045 - .004 * uSoft, 0.))).rgb, 0.))) * w; solid += c.a * w; n += w; }
  vec3 s = vec3(sum.x, hue.yz) / n; solid /= n;
  // Echoes come late, so they lie to the right, and every other one is negative.
  for (int i = 1; i <= 4; i++) { float k = float(i); if (k > uGhosts) break; vec3 g = yiq(sqrt(max(texture2D(uSource, fold(q - vec2(k * (.018 + .05 * uGhost) + .004 * sin(t + k), 0.))).rgb, 0.))); s += g * vec3(1., .7, .7) * uGhost * .55 / k * (mod(k, 2.) < .5 ? -.7 : 1.); }
  float edge = yiq(sqrt(max(texture2D(uSource, fold(q + vec2(.003, 0.))).rgb, 0.))).x - yiq(sqrt(max(texture2D(uSource, fold(q - vec2(.003, 0.))).rgb, 0.))).x, carrier = vUv.x * uAspect * 190. * TAU * .5 + row * 3.14159 + t * 4.;
  float beat = vUv.x * uAspect * 26. + vUv.y * 9. - t * 2.; s.yz += vec2(cos(beat), sin(beat)) * uRainbow * (.22 * smoothstep(.0, .5, s.x) + abs(edge) * 1.6); s.x += sin(carrier) * length(s.yz) * uRainbow * .22;
  float snow = hash(vec2(floor(vUv.x * uAspect * lines * .8), row) + uSeed * 37.), weak = uSnow * (.35 + .65 * smoothstep(.2, .9, noise(vec2(vUv.y * 4. + uSeed * .37, 3.)))); s.x = mix(s.x, snow * snow * .95, weak * .75 * (1. - .5 * s.x)); s.yz *= uColour * (1. - weak * .6);
  s.x *= 1. - uHum * .55 * smoothstep(.2, 1., sin((vUv.y + uTurn * 2.) * TAU) * .5 + .5); s.x = mix(s.x, .015, black); s.yz *= 1. - black; s.x *= .9 + .1 * cos(vUv.y * lines * TAU);
  vec3 col = max(back(s), 0.); col *= col; gl_FragColor = mix(plain, vec4(col, max(solid, clamp(max(col.r, max(col.g, col.b)), 0., 1.))), smoothstep(0., .3, uAmount));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, turn = phase / (Math.PI * 2), rolls = Math.round(p.aerialRolls ?? 2), at = turn * rolls, slip = p.aerialRoll ?? .4, k = Math.floor(at), f = at - k;
    // The hold keeps for most of the time, then lets a whole picture go by.
    const run = Math.min(1, Math.max(0, (f - (1 - slip)) / Math.max(slip, .001))), roll = slip > 0 && rolls ? (run * run * (3 - 2 * run)) : 0;
    return this.run(shot, this.receive, { uSource: shot.source, uAspect: width / height, uAmount: Math.min(1, p.aerialAmount), uGhost: p.aerialGhost ?? .4, uGhosts: Math.round(p.aerialGhosts ?? 2), uBend: p.aerialBend ?? .3, uSkew: p.aerialSkew ?? .4, uRoll: roll, uBar: roll > 0 && roll < 1 ? Math.min(1, roll * 12, (1 - roll) * 12) : 0, uSnow: p.aerialSnow ?? .3, uRainbow: p.aerialRainbow ?? .3, uHum: p.aerialHum ?? .3,
      uColour: p.aerialColour ?? 1, uSoft: p.aerialSoft ?? .4, uTurn: turn, uSeed: Math.floor((((turn % 1) + 1) % 1) * 96 + 1e-6), uPixel: 1 / height }, this.target('received', width, height));
  }
}
