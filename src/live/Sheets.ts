/**
 * Sheets: a stack of glass sheets hanging in black space, each lit where it cuts through a body. A person is made into a
 * height (their distance, plus their own shape made much larger), so a body lies across several sheets and reads as a volume.
 * One camera ray meets every sheet, front to back, so the stack has true perspective.
 */
import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Pair, Passes } from './passes';
import type { LiveSettings } from './settings';

const MOST = 16;
/** A third of the picture is plenty: depth is soft, and lines are drawn from slopes, not from these texels. */
const FORM_SIZE = [640, 360] as const;

/** r: how near the body is, 0 to 1, going on past its outline. g: the same for the room. b: distance outside people. a: 1 once drawn. */
const formFragment = /* glsl */`
${depthGLSL}
uniform sampler2D uBody, uBefore; uniform float uSpan, uFollow;
void main() {
  vec4 field = texture2D(uBody, vUv); float r = min(field.r, 1.2);
  // At an outline depth is half the wall's, so it is read from a little further in.
  vec2 wide = vec2(9. / 16., 1.), at = vUv - field.gb * wide * clamp(r + .014, 0., .06);
  float body = 0., all = 0., room = 0., clear = 0.;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.399963, far = sqrt((float(i) + .5) / 16.); vec2 o = vec2(cos(a), sin(a)) * far * wide;
    vec4 d = depthAt(at + o * .013), e = depthAt(vUv + o * .02);
    float w = d.a * d.a + 1e-3, v = 1. - e.a + 1e-3;
    body += (.13 + .7 * d.g + uSpan * clamp(d.b * 5., -.5, .5)) * w; all += w; room += e.r * v; clear += v;
  }
  // Bodies are round: the outline lies further back than the middle.
  float round = sqrt(clamp(-r / .095 + .02, 0., 1.));
  body = body / all + uSpan * (round - .6) * .75;
  body = min(body, .8) + .16 * (1. - exp(-max(body - .8, 0.) / .16));
  room = room / clear * .94 + .03;
  vec4 now = vec4(body, room, r, 1.), before = texture2D(uBefore, vUv);
  // Depth trembles, so heights settle over a few frames; an outline that moves is taken nearly as it is, and somebody new at once.
  gl_FragColor = before.a < .5 ? now : vec4(mix(before.rg, now.rg, uFollow), mix(before.b, now.b, clamp(max(uFollow * 2.5, smoothstep(.08, .25, abs(now.b - before.b))), 0., 1.)), 1.);
}`;

/** rg: the body's slope in heights per picture height; b: how steep the room is; a: how near the room is, on its swell. */
const slopeFragment = /* glsl */`
uniform sampler2D uForm; uniform float uTime, uEmpty;
// The room swells slowly, and much more without real depth, so an empty stack is still a moving landscape.
float swell(vec2 p) {
  float s = sin(p.x * 7. + uTime * .31 + 2. * sin(p.y * 5. - uTime * .23)) + .6 * sin(p.y * 9. + uTime * .27 + 1.7 * sin(p.x * 4. + uTime * .19));
  return s * .022 + (s * .11 + .22) * uEmpty;
}
vec2 at(vec2 p) { return texture2D(uForm, p).rg + vec2(0., swell(p)); }
void main() {
  vec2 e = vec2(9. / 16., 1.) * .005;
  vec2 x = at(vUv + vec2(e.x, 0.)) - at(vUv - vec2(e.x, 0.)), y = at(vUv + vec2(0., e.y)) - at(vUv - vec2(0., e.y));
  gl_FragColor = vec4(vec2(x.r, y.r) / .01, length(vec2(x.g, y.g)) / .01, at(vUv).g);
}`;

const sceneFragment = /* glsl */`
${inkGLSL}
uniform sampler2D uForm, uSlope; uniform vec3 uEye; uniform mat3 uTurn;
uniform float uCount, uPhase, uDeep, uEdge, uFill, uDots, uRoom, uReverse, uTime, uPixel, uSpan;
const float AWAY = 2.3, WIDE = 1.06;
float line(float d, float w, float px) { return 1. - smoothstep(w, w + px, abs(d)); }
void main() {
  vec3 ray = uTurn * vec3((vUv - .5) * vec2(16. / 9., 1.) * WIDE, -AWAY), c = vec3(0.); float through = 1.;
  for (int i = 0; i < ${MOST}; i++) {
    float z = (uCount - 1. - float(i) + uPhase) / uCount;
    if (z < 0. || through < .01) break;
    // Where this ray meets the sheet; everything on it is measured in picture heights.
    float t = (uDeep * (z - .42) - uEye.z) / ray.z;
    if (t < .05) continue;
    vec2 p = uEye.xy + ray.xy * t; float px = uPixel * t * 1.3;
    vec2 q = abs(p) - vec2(16. / 9., 1.) * .5 + .03; float frame = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .03;
    if (frame > .03) continue;
    // Sheets come and go at the ends of the stack, and one about to pass the eye has thinned out.
    float shown = smoothstep(0., .07, z) * (1. - smoothstep(.92, 1., z)) * smoothstep(.05, .4, t);
    vec3 tint = ink(.02 + .78 * z);
    float inside = 1. - smoothstep(-px, 0., frame);

    // LEDs sit in a grid on the sheet, each showing one point of the picture.
    float cell = 1. / 84.; vec2 middle = (floor(p / cell) + .5) * cell;
    float led = 1. - smoothstep(.34 * cell - px * .5, .34 * cell + px * .5, length(p - middle));
    led = mix(led * 2., .73, smoothstep(.25, .6, px / cell));
    vec2 uv = mix(p, middle, uDots) * vec2(9. / 16., 1.) + .5;
    vec4 form = texture2D(uForm, uv), slope = texture2D(uSlope, uv);
    float grain = mix(1., led, uDots), thick = mix(.0006, cell * .5, uDots), soft = mix(px, px + cell * .2, uDots);

    float rim = 0., fill = 0., halo = 0.;
    if (uReverse < .5) {
      float steep = length(slope.rg), over = form.r - z, cut = -over / max(steep, .7), d = max(cut, form.b);
      // The sheets that cut the surface are bright. Those deep behind it would only repeat the outline.
      float near = exp(-max(over, 0.) * 2.5) * (1. - smoothstep(.55 * uSpan, 1.15 * uSpan, over)), sloped = mix(smoothstep(.15, .6, steep), 1., step(cut, form.b));
      float lit = .5 + .75 * clamp(.5 + .5 * dot(-slope.rg / max(steep, 1e-3), vec2(-.5, .86)), 0., 1.);
      rim = line(d, thick, soft) * near * lit * sloped;
      halo = exp(-abs(d) / .009) * near * lit * sloped;
      fill = (1. - smoothstep(-soft, 0., d)) * (.10 + .9 * exp(-max(over, 0.) * uCount * .8)) * near * (.35 + .65 * lit);
    } else {
      // People stand in front of the picture, so their outline grows away from them, a step further on every sheet back.
      float d = form.b - .02 - .5 * (1. - z), near = exp(-(1. - z) * 1.6) * step(form.b, 1.15);
      rim = line(d, thick, soft) * near; halo = exp(-abs(d) / .012) * near;
      fill = smoothstep(0., .01, d) * exp(-max(d, 0.) / .03) * near * .3;
    }
    // The room lies on the sheets as thin contour lines.
    float wall = (slope.a - z) / max(slope.b, .12), open = smoothstep(.0, .05, form.b);
    float contour = line(wall, thick * .6, soft) * open * smoothstep(.05, .3, slope.b);
    float wash = exp(-max(-wall, 0.) / .02) * step(wall, 0.) * open * smoothstep(.05, .3, slope.b);

    // Light enters glass at its edge and dies away inside; a pulse walks the stack from back to front.
    float pulse = pow(.5 + .5 * cos((z - uTime * .09) * 6.2831853), 6.), along = .5 + .5 * sin(atan(p.y, p.x) + uTime * .35 + z * 5.);
    float edge = line(frame + .0015, .0008, px) * (.22 + .9 * pulse) * (.35 + .9 * along), inner = exp(min(frame, 0.) / .028) * inside * (.10 + .4 * pulse) * along / uCount;

    vec3 light = tint * (rim * grain * uEdge * 2.6 + halo * grain * uEdge * .20 + fill * grain * uFill * 1.5);
    light += mix(tint, vec3(1.), .35) * rim * grain * uEdge * .7;
    light += tint * uRoom * grain * mix(1., 2.2, smoothstep(.45, 1.2, form.b)) * (contour * .55 + wash * .035);
    light *= inside; light += tint * (edge * (.35 + uEdge) + inner);
    c += light * shown * through;
    through *= 1. - shown * inside * clamp(.35 * rim * uEdge + .42 * fill * uFill * mix(1., 1.6, uDots), 0., .8);
  }
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;

export class Sheets extends Lit {
  private readonly forms: Pair;
  private readonly slopes: THREE.WebGLRenderTarget;
  private readonly form: THREE.ShaderMaterial;
  private readonly slope: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly lean = new THREE.Matrix4();
  private readonly angles = new THREE.Euler();
  private phase = .5;

  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.forms = this.own(passes.pair(...FORM_SIZE)); this.slopes = this.own(passes.target(...FORM_SIZE));
    this.form = this.own(passes.material(formFragment, { uDepth: { value: null }, uBody: { value: null }, uBefore: { value: null }, uSpan: { value: .4 }, uFollow: { value: 1 } }));
    this.slope = this.own(passes.material(slopeFragment, { uForm: { value: null }, uTime: { value: 0 }, uEmpty: { value: 0 } }));
    this.show = this.own(passes.material(sceneFragment, { uForm: { value: null }, uSlope: { value: this.slopes.texture }, uInk: this.inks, uEye: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Matrix3() },
      ...Object.fromEntries(['uCount', 'uPhase', 'uDeep', 'uEdge', 'uFill', 'uDots', 'uRoom', 'uReverse', 'uTime', 'uPixel', 'uSpan'].map(k => [k, { value: 0 }])) }));
    this.clear();
  }

  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.sheets, f = this.form.uniforms, u = this.show.uniforms, count = Math.round(p.count);
    f.uDepth.value = feed.depth; f.uBody.value = feed.body; f.uBefore.value = this.forms.read.texture;
    // A body lies across a few sheets however few there are.
    f.uSpan.value = u.uSpan.value = Math.max(.36, 2.4 / count); f.uFollow.value = 1 - Math.exp(-seconds * 14);
    this.draw(this.form, this.forms.write); this.forms.swap();
    this.slope.uniforms.uTime.value = time; this.slope.uniforms.uEmpty.value = 1 - feed.depthPresence;
    this.slope.uniforms.uForm.value = u.uForm.value = this.forms.read.texture; this.draw(this.slope, this.slopes);

    this.phase = ((this.phase + seconds * p.flow * 1.6) % 1 + 1) % 1;
    // In Reverse the picture has to stay near the people it grows out of.
    const calm = feed.reverse ? .35 : 1;
    this.angles.set((-.1 * Math.abs(p.turn) + Math.sin(time * .19 + 1) * .09 * p.sway) * calm, (p.turn * .7 + Math.sin(time * .27) * .22 * p.sway) * calm, 0, 'YXZ');
    this.lean.makeRotationFromEuler(this.angles);
    (u.uTurn.value as THREE.Matrix3).setFromMatrix4(this.lean); (u.uEye.value as THREE.Vector3).set(0, 0, 2.3).applyMatrix4(this.lean);
    this.readInks(p.palette);
    u.uCount.value = count; u.uPhase.value = this.phase; u.uDeep.value = .25 + 1.7 * p.gap; u.uEdge.value = p.edge; u.uFill.value = p.fill; u.uDots.value = p.dots;
    u.uRoom.value = p.room; u.uReverse.value = feed.reverse ? 1 : 0; u.uTime.value = time; u.uPixel.value = 1 / this.height;
    this.draw(this.show, this.scene);
    this.finish(p.glow);
  }

  clear(): void { this.empty(this.forms.read, this.forms.write); }
}
