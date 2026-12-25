import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, type Shot } from './base';

/**
 * Labyrinth: what a reaction and its diffusion draw, reached from the picture in a few rounds every frame. Each round keeps what is
 * brighter than its surroundings and pushes it to black or white, so the picture's own lines settle into paths of one width.
 */
export class MazePass extends ExtraPass {
  private readonly sow = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uTexel, uGrid;
void main() {
  vec4 c = vec4(0.);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) c += texture2D(uSource, vUv + (vec2(float(x), float(y)) - 1.) * uTexel * .33);
  float v = value(c.rgb / 9.);
  // A faint fixed grain, so the maze also grows where the picture is flat or black.
  gl_FragColor = vec4((v - .5) * 2. + (noise(spin(.6) * vUv * uGrid * .31) + noise(spin(1.9) * vUv * uGrid * .23) - 1.) * .4, v, c.a / 9., 1.);
}`);
  private readonly across = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uStep;
void main() {
  float near = 0., far = 0., wn = 0., wf = 0.; vec4 c = texture2D(uSource, vUv);
  for (int i = -7; i <= 7; i++) {
    float t = float(i), v = texture2D(uSource, vUv + uStep * t).r, a = exp(-t * t / 3.92), b = exp(-t * t / 10.04);
    near += v * a; wn += a; far += v * b; wf += b;
  }
  gl_FragColor = vec4(near / wn, far / wf, c.g, c.b);
}`);
  private readonly down = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uStep; uniform float uWeight, uPush;
void main() {
  float near = 0., far = 0., wn = 0., wf = 0.; vec4 c = texture2D(uSource, vUv);
  for (int i = -7; i <= 7; i++) {
    float t = float(i), a = exp(-t * t / 3.92), b = exp(-t * t / 10.04); vec2 v = texture2D(uSource, vUv + uStep * t).rg;
    near += v.r * a; wn += a; far += v.g * b; wf += b;
  }
  float x = (near / wn - far / wf) * uPush + (c.b - .42) * uWeight;
  gl_FragColor = vec4(tanh(x), c.b, c.a, 1.);
}`);
  private readonly ink = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uMaze; uniform vec2 uTexel; uniform float uAmount, uRelief, uColour, uPicture;
float at(vec2 q) { return texture2D(uMaze, q).r; }
void main() {
  vec4 c = texture2D(uSource, vUv); vec3 m = texture2D(uMaze, vUv).rgb;
  // Four soft reads round off the steps of the smaller maze.
  float u = 0.; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) u += at(vUv + (vec2(float(x), float(y)) - .5) * uTexel) * .25;
  vec2 g = vec2(at(vUv + vec2(uTexel.x, 0.)) - at(vUv - vec2(uTexel.x, 0.)), at(vUv + vec2(0., uTexel.y)) - at(vUv - vec2(0., uTexel.y)));
  float w = max(fwidth(u), .02), path = smoothstep(-w, w, u);
  vec3 soft = c.rgb, n = normalize(vec3(-g * 1.6, 1.));
  float lit = mix(1., clamp(dot(n, normalize(vec3(-.5, .7, .6))) * 1.75, 0., 2.) * (.5 + .5 * smoothstep(-.1, .9, u)) + pow(max(dot(n, normalize(vec3(-.3, .42, 1.))), 0.), 30.) * .5, uRelief);
  float bright = max(c.r, max(c.g, c.b));
  vec3 lift = soft / max(bright, .04) * max(bright, .5 * smoothstep(0., .08, bright)), rgb, back = soft * uPicture;
  if (uColour < .5) rgb = lift; else if (uColour < 1.5) rgb = vec3(.95) * c.a; else if (uColour < 2.5) rgb = ink(m.g) * c.a;
  else { rgb = lift; back = max(back, lift.brg * .55); }
  gl_FragColor = mix(c, vec4(mix(back, rgb * lit, path), c.a), uAmount);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height } = shot, aspect = width / height, lines = Math.min(620, Math.round(1080 * 8 / (p.mazeSize ?? 30))), w = Math.round(lines * aspect), step = [1 / w, 1 / lines];
    const a = this.target('a', w, lines), b = this.target('b', w, lines);
    let now = this.run(shot, this.sow, { uSource: shot.source, uTexel: step, uGrid: [w, lines] }, a);
    for (let i = 0; i < Math.round(p.mazeRounds ?? 9); i++) {
      now = this.run(shot, this.across, { uSource: now, uStep: [step[0], 0] }, b);
      now = this.run(shot, this.down, { uSource: now, uStep: [0, step[1]], uWeight: (p.mazeWeight ?? .5) * .9, uPush: 6.5 }, a);
    }
    return this.run(shot, this.ink, { uSource: shot.source, uMaze: now, uTexel: step, uAmount: Math.min(1, p.mazeAmount), uRelief: p.mazeRelief ?? 0, uColour: Math.round(p.mazeColour ?? 0), uPicture: p.mazePicture ?? 0, ...paletteOf(shot.palette) }, this.target('ink', width, height));
  }
}
