import type * as THREE from 'three';
import { punchMove, type CameraMove } from '../extras';
import { ExtraPass, type Shot } from './base';

/** Punch: the picture seen by a camera that is hit, smeared along the way it moved. */
export class PunchPass extends ExtraPass {
  private readonly move = this.program(/* glsl */`
uniform sampler2D uSource; uniform mat3 uNow, uFrom; uniform float uAspect, uSplit, uSteps;
void main() {
  vec3 p = vec3((vUv - .5) * vec2(uAspect, 1.), 1.); vec2 shape = vec2(uAspect, 1.), a = (uFrom * p).xy, b = (uNow * p).xy;
  if (uSteps < 1.5) { gl_FragColor = texture2D(uSource, fold(b / shape + .5)); return; }
  vec4 sum = vec4(0.), weight = vec4(0.); float jog = hash(gl_FragCoord.xy) - .5;
  for (int i = 0; i < 20; i++) {
    if (float(i) >= uSteps) break;
    float t = clamp((float(i) + .5 + jog) / uSteps, 0., 1.);
    // Red is caught late, blue early: a smear with a rainbow edge.
    vec3 w = mix(vec3(1.), max(1. - abs(t - vec3(1., .5, 0.)) * 1.8, .02), uSplit);
    vec4 k = vec4(w, w.g);
    sum += texture2D(uSource, fold(mix(a, b, t) / shape + .5)) * k; weight += k;
  }
  gl_FragColor = sum / weight;
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, { now, from } = punchMove(p, phase);
    const matrix = (m: CameraMove): number[] => { const c = Math.cos(m.turn) / m.zoom, s = Math.sin(m.turn) / m.zoom; return [c, s, 0, -s, c, 0, m.x, m.y, 1]; };
    const a = matrix(now), b = matrix(from), corner = Math.hypot((a[0] - b[0]) * width / height / 2, (a[1] - b[1]) / 2) + Math.hypot(a[6] - b[6], a[7] - b[7]);
    // A step for every few pixels of smear, so a calm moment stays sharp and costs little.
    return this.run(shot, this.move, { uSource: shot.source, uNow: this.fill(0, a), uFrom: this.fill(1, b), uAspect: width / height, uSplit: p.punchSplit ?? 0, uSteps: corner * height < .5 ? 1 : Math.min(20, Math.max(6, Math.ceil(corner * 260))) }, this.target('moved', width, height));
  }
  private readonly matrices = [this.move.uniforms.uNow.value as THREE.Matrix3, this.move.uniforms.uFrom.value as THREE.Matrix3];
  private fill(i: number, from: number[]): THREE.Matrix3 { return this.matrices[i].fromArray(from); }
}
