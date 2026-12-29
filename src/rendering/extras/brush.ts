import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Where the 64 taps lie on a disc and what each weighs: eight to a wedge, evenly over it, each wedge a little further out than the last. */
const taps = Array.from({ length: 64 }, (_, n) => { const k = n >> 3, i = n & 7, part = (x: number) => x - Math.floor(x), r = Math.sqrt((i + part(k * .618 + .3)) / 8), a = (k + part(i * .618 + .1) - .5) / 4 * Math.PI;
  return `vec3(${[r * Math.cos(a), r * Math.sin(a), Math.exp(-2 * r * r)].map(x => x.toFixed(6)).join()})`; }).join();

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
uniform sampler2D uSource, uTensor; uniform float uAspect, uSize, uStretch, uHard; const vec3 TAPS[64] = vec3[64](${taps});
void main() {
  vec3 t = texture2D(uTensor, vUv).rgb; float half_ = (t.x - t.y) * .5, root = sqrt(half_ * half_ + t.z * t.z), even_ = root / ((t.x + t.y) * .5 + 1e-5), angle = .5 * atan(2. * t.z, t.x - t.y) + 1.5707963, long_ = 1. + even_ * uStretch * 1.6;
  mat2 lean = mat2(uSize / uAspect, 0., 0., uSize) * spin(-angle) * mat2(long_, 0., 0., 1. / sqrt(long_)); vec4 mean[8]; vec3 spread[8]; float solid = 0., all = 0.;
  for (int k = 0; k < 8; k++) { vec4 m = vec4(0.); vec3 v = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec3 tap = TAPS[k * 8 + i]; float near = tap.z; vec2 o = lean * tap.xy;
      vec4 s = texture2D(uSource, fold(vUv + o)); vec3 c = sqrt(max(s.rgb, 0.)); solid += s.a * near; all += near; m += vec4(c, 1.) * near; v += c * c * near;
    }
    mean[k] = m; spread[k] = v; }
  vec4 sum = vec4(0.);
  // Neighbours lend each wedge a third of theirs, so no seam shows where one gives way to the next.
  for (int k = 0; k < 8; k++) { int l = (k + 7) % 8, r = (k + 1) % 8; vec4 n = mean[k] + (mean[l] + mean[r]) * .34; vec3 m = n.rgb / n.w, v = abs((spread[k] + (spread[l] + spread[r]) * .34) / n.w - m * m); float w = 1. / (1. + pow(sqrt(v.r + v.g + v.b) * uHard, 8.)); sum += vec4(m, 1.) * (w + 1e-6); }
  vec3 c = sum.rgb / sum.w; gl_FragColor = vec4(c * c, solid / all);
}`);
  private readonly hairs = this.program(/* glsl */`
uniform float uAspect, uFine; void main() { vec2 q = vUv * vec2(uAspect, 1.) * uFine; gl_FragColor = vec4(noise(q) * .65 + noise(q * 2.1 + 9.) * .35); }`);
  private readonly comb = this.program(/* glsl */`
uniform sampler2D uTensor, uHairs; uniform float uAspect, uLong;
void main() {
  float sum = 0., weight = 0.; vec2 shape = vec2(uAspect, 1.);
  for (int s = 0; s < 2; s++) { vec2 q = vUv; float way = s == 0 ? 1. : -1., old = 0.; vec2 last = vec2(0.);
    for (int i = 0; i < 14; i++) {
      float w = 1. - float(i) / 14.; sum += texture2D(uHairs, fold(q)).r * w; weight += w;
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
    const hairs = this.run(shot, this.hairs, { uAspect: aspect, uFine: 420 - 300 * (p.brushCoarse ?? .4) }, this.target('hairs', w, lines));
    const comb = this.run(shot, this.comb, { uTensor: tensor, uHairs: hairs, uAspect: aspect, uLong: .015 + .05 * (p.brushLong ?? .5) }, this.target('comb', w, lines));
    return this.run(shot, this.varnish, { uSource: shot.source, uPaint: paint, uComb: comb, uTexel: [1 / w, 1 / lines], uSun: [Math.cos(a), Math.sin(a)], uAmount: amount, uRelief: (p.brushRelief ?? .5) * amount, uShine: p.brushShine ?? .4, uRich: p.brushRich ?? .3 }, this.target('varnish', width, height));
  }
}
