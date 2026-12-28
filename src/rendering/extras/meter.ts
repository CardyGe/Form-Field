import type * as THREE from 'three';
import { copyFragment, ExtraPass, type Shot } from './base';

/** Waveform: the picture drawn as a broadcast monitor measures it. Every column of the picture becomes a column of light at the heights of its brightness. */
export class MeterPass extends ExtraPass {
  private readonly copy = this.program(copyFragment);
  private readonly measure = this.program(/* glsl */`
uniform sampler2D uMip; uniform float uAspect, uForm, uFlip, uLod, uColour;
// Each row of this target is one level; each column gathers the picture's column under it.
void main() {
  bool parade = uForm > .5 && uForm < 1.5; float part = parade ? floor(vUv.x * 3.) : 0., x = parade ? fract(vUv.x * 3.) : vUv.x, level = vUv.y; vec3 sum = vec3(0.); float wide = 1.2 / 270.;
  for (int i = 0; i < 160; i++) {
    float t = (float(i) + .5) / 160.; vec2 q = uFlip > .5 ? vec2(t, x) : vec2(x, t); vec3 c = textureLod(uMip, q, uLod).rgb; float lit = smoothstep(.0005, .006, max(c.r, max(c.g, c.b))); vec3 s = sqrt(clamp(c, 0., 1.)) * .9 + .05;
    if (parade) { float v = part < .5 ? s.r : part < 1.5 ? s.g : s.b, d = (v - level) / wide; sum += (part < .5 ? vec3(1., .16, .1) : part < 1.5 ? vec3(.15, 1., .25) : vec3(.15, .35, 1.)) * exp(-d * d) * lit * smoothstep(.055, .08, v); }
    else if (uForm > 1.5 && uForm < 2.5) { vec3 d = (s - level) / wide; sum += exp(-d * d) * lit * smoothstep(.055, .08, s); }
    else { float v = value(c) * .9 + .05, d = (v - level) / wide; vec3 tint = c / max(max(c.r, max(c.g, c.b)), .04); sum += mix(vec3(.45, 1., .6), tint, uColour) * exp(-d * d) * lit; }
  }
  gl_FragColor = vec4(sum / 160., 1.);
}`);
  private readonly show = this.program(/* glsl */`
uniform sampler2D uSource, uTrace, uGlow; uniform float uAspect, uAmount, uForm, uLight, uPicture, uGrid, uHeight, uTurn, uMirror, uInner, uHaze;
void main() {
  vec4 plain = texture2D(uSource, vUv); vec2 p = (vUv - .5) * vec2(uAspect, 1.), at; float in_, wide;
  if (uForm > 2.5) { float r = length(p), a = atan(p.y, p.x) / TAU + .5 + uTurn; at = vec2(1. - abs(1. - 2. * fract(a)), (r - uInner * .4) / (uHeight * .5)); wide = fwidth(at.y); in_ = step(0., at.y) * step(at.y, 1.); }
  else { float y = p.y / uHeight; if (uMirror > .5) y = abs(y); else y += .5; at = vec2(vUv.x, uMirror > .5 ? y * 2. : y); wide = fwidth(at.y); in_ = step(0., at.y) * step(at.y, 1.); }
  vec3 l = (texture2D(uTrace, at).rgb * 18. + texture2D(uGlow, at).rgb * 16. * uHaze) * in_ * uLight; l /= 1. + max(l.r, max(l.g, l.b)) * .55; float lines = at.y * 10. , near = abs(fract(lines - .5) - .5) / max(wide * 10., 1e-4); l += vec3(.9, .62, .25) * uGrid * .3 * smoothstep(1.2, .3, near) * in_;
  vec3 col = plain.rgb * mix(1., uPicture, uAmount) + l * uAmount; gl_FragColor = vec4(col, max(plain.a, clamp(max(l.r, max(l.g, l.b)) * uAmount, 0., 1.)));
}`);
  private readonly blur = this.program(/* glsl */`uniform sampler2D uSource; uniform vec2 uStep; void main() { vec4 s = vec4(0.); float n = 0.; for (int i = -7; i <= 7; i++) { float t = float(i) / 3., w = exp(-.5 * t * t); s += texture2D(uSource, vUv + uStep * t) * w; n += w; } gl_FragColor = s / n; }`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, form = Math.round(p.meterForm ?? 0), columns = Math.round(960 * Math.max(.1, p.meterFine ?? 1)), mip = this.run(shot, this.copy, { uSource: shot.source }, this.target('mip', width, height, 'mipmaps'));
    const trace = this.run(shot, this.measure, { uMip: mip, uAspect: aspect, uForm: form, uFlip: Math.round(p.meterFlip ?? 0), uLod: Math.max(0, Math.log2(height / 540)), uColour: p.meterColour ?? .8 }, this.target('trace', columns, 540));
    const a = this.run(shot, this.blur, { uSource: trace, uStep: [.004, 0] }, this.target('glowA', columns / 2, 270)), glow = this.run(shot, this.blur, { uSource: a, uStep: [0, .009] }, this.target('glowB', columns / 2, 270));
    return this.run(shot, this.show, { uSource: shot.source, uTrace: trace, uGlow: glow, uAspect: aspect, uAmount: Math.min(1, p.meterAmount), uForm: form, uLight: p.meterLight ?? 1, uPicture: p.meterPicture ?? .1, uGrid: p.meterGrid ?? .3, uHeight: p.meterHeight ?? .9, uTurn: Math.round(p.meterTurns ?? 0) * phase / (Math.PI * 2), uMirror: Math.round(p.meterMirror ?? 0), uInner: p.meterInner ?? .4, uHaze: p.meterGlow ?? .5 }, this.target('shown', width, height));
  }
}
