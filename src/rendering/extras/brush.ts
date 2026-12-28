import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/**
 * Oil paint: an anisotropic Kuwahara filter. Round each place eight wedges of the picture, stretched along its shapes, are weighed by how even they are,
 * so flats melt together and edges stay. Bristles are noise drawn out along the same way, lit from one side.
 */
export class BrushPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly tensor = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uTexel;
vec3 at(float x, float y) { return sqrt(max(texture2D(uSource, clamp(vUv + vec2(x, y) * uTexel, 0., 1.)).rgb, 0.)); }
void main() {
  vec3 a = at(-1., -1.), b = at(0., -1.), c = at(1., -1.), d = at(-1., 0.), e = at(1., 0.), f = at(-1., 1.), g = at(0., 1.), h = at(1., 1.);
  vec3 x = (c + 2. * e + h - a - 2. * d - f) * .25, y = (f + 2. * g + h - a - 2. * b - c) * .25; gl_FragColor = vec4(dot(x, x), dot(y, y), dot(x, y), 1.);
}`);
  private readonly dab = this.program(/* glsl */`
uniform sampler2D uSource, uTensor; uniform float uAspect, uSize, uStretch, uHard;
void main() {
  vec3 t = texture2D(uTensor, vUv).rgb; float half_ = (t.x - t.y) * .5, root = sqrt(half_ * half_ + t.z * t.z), even_ = root / ((t.x + t.y) * .5 + 1e-5), angle = .5 * atan(2. * t.z, t.x - t.y) + 1.5707963, long_ = 1. + even_ * uStretch * 1.6;
  mat2 turn = spin(-angle); vec4 mean[8]; vec3 spread[8]; for (int k = 0; k < 8; k++) { mean[k] = vec4(0.); spread[k] = vec3(0.); } vec4 mid = texture2D(uSource, vUv); float solid = 0., all = 0.;
  for (int i = 0; i < 64; i++) {
    // Even over the disc, by the golden angle.
    float r = sqrt((float(i) + .5) / 64.), a = float(i) * 2.39996323; vec2 v = r * vec2(cos(a), sin(a)), o = turn * (v * vec2(long_, 1. / sqrt(long_))) * uSize;
    vec4 s = texture2D(uSource, fold(vUv + o / vec2(uAspect, 1.))); vec3 c = sqrt(max(s.rgb, 0.)); float near = exp(-2. * r * r); solid += s.a * near; all += near;
    float w = a / TAU * 8.; w = mod(w, 8.); for (int k = 0; k < 8; k++) { float d = abs(mod(w - float(k) + 4., 8.) - 4.), u = near * max(1. - d / 1.5, 0.); mean[k] += vec4(c, 1.) * u; spread[k] += c * c * u; }
  }
  vec4 sum = vec4(0.);
  for (int k = 0; k < 8; k++) { vec3 m = mean[k].rgb / mean[k].w, v = abs(spread[k] / mean[k].w - m * m); float w = 1. / (1. + pow(sqrt(v.r + v.g + v.b) * uHard, 8.)); sum += vec4(m, 1.) * (w + 1e-6); }
  vec3 c = sum.rgb / sum.w; gl_FragColor = vec4(c * c, solid / all);
}`);
  private readonly comb = this.program(/* glsl */`
uniform sampler2D uTensor; uniform float uAspect, uLong, uFine;
void main() {
  float sum = 0., weight = 0.; vec2 shape = vec2(uAspect, 1.);
  for (int s = 0; s < 2; s++) { vec2 q = vUv; float way = s == 0 ? 1. : -1., old = 0.; vec2 last = vec2(0.);
    for (int i = 0; i < 14; i++) {
      float w = 1. - float(i) / 14.; sum += (noise(q * shape * uFine) * .65 + noise(q * shape * uFine * 2.1 + 9.) * .35) * w; weight += w;
      vec3 t = texture2D(uTensor, q).rgb; float a = .5 * atan(2. * t.z, t.x - t.y) + 1.5707963; vec2 d = vec2(cos(a), sin(a)); if (i > 0 && dot(d, last) < 0.) d = -d; last = d; q += d * way * uLong / 14. / shape;
    } }
  float flat_ = sum / weight; gl_FragColor = vec4(vec3(smoothstep(.36, .64, flat_)), 1.);
}`);
  private readonly varnish = this.program(/* glsl */`
uniform sampler2D uSource, uPaint, uComb; uniform vec2 uTexel, uSun; uniform float uAmount, uRelief, uShine, uRich;
float lie(vec2 u) { return texture2D(uComb, u).r * .5 + value(texture2D(uPaint, u).rgb) * .5; }
void main() {
  vec4 plain = texture2D(uSource, vUv), c = texture2D(uPaint, vUv); vec2 e = uTexel; float body = smoothstep(.02, .25, value(c.rgb));
  vec2 g = vec2(lie(vUv + vec2(e.x, 0.)) - lie(vUv - vec2(e.x, 0.)), lie(vUv + vec2(0., e.y)) - lie(vUv - vec2(0., e.y))) * uRelief * 3.; vec3 n = normalize(vec3(-g, 1.)), sun = normalize(vec3(uSun * .75, .8));
  float light = dot(n, sun) / sun.z, shine = pow(max(dot(n, normalize(sun + vec3(0., 0., 1.))), 0.), 40.); float grey = dot(c.rgb, vec3(.2126, .7152, .0722)); vec3 rich = max(mix(vec3(grey), c.rgb, 1. + uRich * .5), 0.);
  vec3 col = rich * mix(1., clamp(light, .2, 1.8), body); col += (rich * .8 + .08) * uShine * max(shine - pow(normalize(sun + vec3(0., 0., 1.)).z, 40.), 0.) * body * 1.4;
  gl_FragColor = mix(plain, vec4(col, c.a), smoothstep(0., .2, uAmount));
}`);

  render(shot: Shot): THREE.Texture {
    // shortcut: the strokes are laid at up to 1080 lines and enlarged for 4K, where the bristles still are drawn finer; paint has no finer detail to lose.
    const { p, width, height, phase } = shot, aspect = width / height, lines = Math.min(height, 1080), w = Math.round(lines * aspect), amount = Math.min(1, p.brushAmount), size = (.004 + .03 * (p.brushSize ?? .4)) * Math.max(.12, amount), a = Math.round(p.brushTurns ?? 0) * phase + 2.2;
    const base = this.soften.draw('base', .0012, lines, shot.source, aspect, this.into, this.with(shot));
    const tensor = this.soften.draw('tensor', .006 + size * .4, 540, this.run(shot, this.tensor, { uSource: base, uTexel: [1 / (540 * aspect), 1 / 540] }, this.target('tensorRaw', 540 * aspect, 540)), aspect, this.into, this.with(shot));
    const paint = this.run(shot, this.dab, { uSource: base, uTensor: tensor, uAspect: aspect, uSize: size, uStretch: p.brushStretch ?? .6, uHard: 12 }, this.target('paint', w, lines));
    const comb = this.run(shot, this.comb, { uTensor: tensor, uAspect: aspect, uLong: .015 + .05 * (p.brushLong ?? .5), uFine: 420 - 300 * (p.brushCoarse ?? .4) }, this.target('comb', w, lines));
    return this.run(shot, this.varnish, { uSource: shot.source, uPaint: paint, uComb: comb, uTexel: [1 / w, 1 / lines], uSun: [Math.cos(a), Math.sin(a)], uAmount: amount, uRelief: (p.brushRelief ?? .5) * amount, uShine: p.brushShine ?? .4, uRich: p.brushRich ?? .3 }, this.target('varnish', width, height));
  }
}
