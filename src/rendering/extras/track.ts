import type * as THREE from 'three';
import { ExtraPass, paletteGLSL, paletteOf, Slope, type Shot } from './base';

/** Digits three dots wide and five tall, each row three bits from the top left. */
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'].map(d => parseInt(d, 2));

/** Tracker: finds the brightest place in each part of the frame and marks it, as a camera that follows people does. */
export class TrackPass extends ExtraPass {
  private readonly slope = new Slope(f => this.program(f));
  private readonly find = this.program(/* glsl */`
uniform sampler2D uSource; uniform vec2 uGrid;
void main() {
  vec2 cell = floor(vUv * uGrid), sum = vec2(0.); float weight = 1e-6, top = 0.;
  // The middle of what is brightest, not its single brightest dot: it glides where that would jump.
  for (int y = 0; y < 10; y++) for (int x = 0; x < 10; x++) {
    vec2 q = (cell + (vec2(float(x), float(y)) + .5) / 10.) / uGrid; float h = texture2D(uSource, q).r, w = pow(h, 14.) + 1e-7;
    sum += q * w; weight += w; top = max(top, h);
  }
  gl_FragColor = vec4(sum / weight, top, 1.);
}`);
  /** The same points, with how strongly each is marked beside it. */
  private readonly keep = this.program(/* glsl */`
uniform sampler2D uPoints; uniform vec2 uGrid; uniform float uFrom;
vec4 point(ivec2 i) { return i.x < 0 || i.y < 0 || i.x >= int(uGrid.x) || i.y >= int(uGrid.y) ? vec4(0.) : texelFetch(uPoints, i, 0); }
// A point close to a brighter one in the next cell is the same light seen twice: it gives way as they meet.
float alive(ivec2 i, vec4 a) {
  if (a.z < uFrom) return 0.; float on = smoothstep(uFrom, uFrom + .06, a.z);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    vec4 b = point(ivec2(i.x + x, i.y + y));
    on *= 1. - smoothstep(-.03, .03, b.z - a.z + float(x + y * 2) * 1e-3) * smoothstep(.8, .5, length((b.xy - a.xy) * uGrid));
  }
  return on;
}
void main() { ivec2 i = ivec2(gl_FragCoord.xy); vec4 a = point(i); gl_FragColor = vec4(a.xyz, alive(i, a)); }`);
  private readonly mark = this.program(paletteGLSL + /* glsl */`
uniform sampler2D uSource, uPoints; uniform vec2 uGrid; uniform float uAspect, uAmount, uMark, uSize, uWidth, uLinks, uText, uInside, uColour, uPicture, uPixel, uDigits[10];
vec4 point(ivec2 i) { return i.x < 0 || i.y < 0 || i.x >= int(uGrid.x) || i.y >= int(uGrid.y) ? vec4(0.) : texelFetch(uPoints, i, 0); }
float stroke(float d) { return smoothstep(uWidth * .5 + .5 * uPixel, max(uWidth * .5 - .5 * uPixel, 0.), d); }
float digit(vec2 q, float n) {
  vec2 k = floor(q); if (k.x < 0. || k.x > 2. || k.y < 0. || k.y > 4.) return 0.;
  return mod(floor(uDigits[int(n)] / exp2(k.y * 3. + 2. - k.x)), 2.);
}
float number(vec2 q, float v) {
  float place = floor(q.x / 4.); if (place < 0. || place > 2.) return 0.;
  return digit(vec2(q.x - place * 4., q.y), mod(floor(v / pow(10., 2. - place) + 1e-3), 10.));
}
void main() {
  vec2 shape = vec2(uAspect, 1.) * 1080., at = vUv * shape; ivec2 cell = ivec2(floor(vUv * uGrid));
  float unit = 1080. / uGrid.y, ink_ = 0., within = 0., tone = 0.; vec2 centre = vUv; float half_ = 1.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 i = cell + ivec2(x, y); vec4 a = point(i); float on = a.w; if (on <= 0.) continue;
    float size = unit * uSize * (.45 + .55 * a.z) * (.7 + .6 * hash(vec2(i) + 3.)) * on; vec2 d = at - a.xy * shape, e = abs(d);
    float box = abs(max(e.x, e.y) - size), draw_;
    if (uMark < .5) draw_ = stroke(box);
    else if (uMark < 1.5) draw_ = stroke(box) * step(size * .55, min(e.x, e.y));
    else if (uMark < 2.5) draw_ = max(stroke(e.x) * step(e.y, size), stroke(e.y) * step(e.x, size)) * step(size * .25, max(e.x, e.y));
    else draw_ = max(stroke(abs(length(d) - size)), stroke(abs(length(d) - size * .2)));
    draw_ = max(draw_, stroke(length(d) - uWidth) * step(uMark, 1.5));
    if (uText > 0.) { vec2 q = (d - vec2(size + 8., size - 11.)) / 2.6; draw_ = max(draw_, max(number(q, a.x * 1000.), number(q - vec2(15., 0.), a.y * 1000.)) * uText * on); }
    if (draw_ > ink_) { ink_ = draw_; tone = hash(vec2(i) + 17.); }
    float in_ = uMark > 2.5 ? step(length(d), size) : step(max(e.x, e.y), size);
    if (in_ > within) { within = in_; centre = a.xy; half_ = size; }
    if (uLinks > 0.) for (int k = 0; k < 4; k++) {
      ivec2 j = i + (k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(0, 1) : k == 2 ? ivec2(1, 1) : ivec2(1, -1)); vec4 b = point(j); float too = b.w; if (too <= 0.) continue;
      vec2 to = (b.xy - a.xy) * shape; float t = clamp(dot(d, to) / max(dot(to, to), 1.), 0., 1.);
      // The line starts at the marks' edges.
      ink_ = max(ink_, stroke(length(d - to * t)) * uLinks * on * too * step(size, max(e.x, e.y)) * .8);
    }
  }
  vec4 c = texture2D(uSource, vUv), k = c;
  if (within > 0.) {
    if (uInside > .5 && uInside < 1.5) k.rgb = max(c.r, max(c.g, c.b)) + min(c.r, min(c.g, c.b)) - c.rgb;
    else if (uInside > 1.5 && uInside < 2.5) k = texture2D(uSource, centre + (vUv - centre) * .4);
    else if (uInside > 2.5 && uInside < 3.5) k = texture2D(uSource, centre + (floor((vUv - centre) * shape / half_ * 4.) + .5) * half_ / 4. / shape);
  }
  c.rgb *= mix(1., uPicture, uAmount); if (within > 0. && uInside > .5) c = mix(c, k, uAmount);
  vec3 line = uColour < .5 ? vec3(1.) : uColour < 1.5 ? clamp(texture2D(uSource, centre).rgb * 2. + .15, 0., 1.5) : ink(tone);
  ink_ *= uAmount;
  gl_FragColor = vec4(mix(c.rgb, line, ink_), max(c.a, ink_));
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height } = shot, aspect = width / height, rows = Math.max(1, Math.round(p.trackCount ?? 6)), grid = [Math.max(1, Math.round(rows * aspect)), rows];
    const slope = this.slope.draw(.005, shot.source, aspect, this.into, this.with(shot));
    const found = this.run(shot, this.find, { uSource: slope, uGrid: grid }, this.target('found', grid[0], grid[1], 'nearest'));
    const points = this.run(shot, this.keep, { uPoints: found, uGrid: grid, uFrom: p.trackFrom ?? .3 }, this.target('points', grid[0], grid[1], 'nearest'));
    return this.run(shot, this.mark, { uSource: shot.source, uPoints: points, uGrid: grid, uAspect: aspect, uAmount: Math.min(1, p.trackAmount), uMark: Math.round(p.trackMark ?? 0), uSize: (p.trackSize ?? .5) * .75, uWidth: p.trackWidth ?? 1.5, uLinks: p.trackLinks ?? 0,
      uText: p.trackText ?? 0, uInside: Math.round(p.trackInside ?? 0), uColour: Math.round(p.trackColour ?? 0), uPicture: p.trackPicture ?? 1, uPixel: 1080 / height, uDigits: DIGITS, ...paletteOf(shot.palette) }, this.target('marked', width, height));
  }
}
