import * as THREE from 'three';
import { fullscreenVertex } from '../shaders';

export interface Shot {
  source: THREE.Texture; p: Record<string, number>; palette: string[]; phase: number; width: number; height: number;
  draw: (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
}
type Value = number | number[] | THREE.Texture | THREE.Vector2 | THREE.Color[] | THREE.Matrix3 | null;

/** The uniforms a shader names, each with a value to rest at: a program built ahead of its first use is drawn once with these. */
function declared(fragment: string): Record<string, THREE.IUniform> {
  const uniforms: Record<string, THREE.IUniform> = {};
  for (const [, type, names] of fragment.matchAll(/uniform\s+(\w+)\s+([^;]+);/g)) for (const name of names.split(',')) {
    const [, key, count] = name.trim().match(/^(\w+)(?:\[(\d+)\])?$/)!;
    const rest = (): unknown => type === 'float' ? 0 : type === 'vec2' ? new THREE.Vector2() : type === 'vec3' ? new THREE.Color(0) : type === 'vec4' ? new THREE.Vector4() : type === 'mat3' ? new THREE.Matrix3() : null;
    uniforms[key] = { value: count ? Array.from({ length: +count }, rest) : rest() };
  }
  return uniforms;
}

/** One effect: its programs, and targets it makes on first use. Pictures are premultiplied and linear. Nothing is kept between frames. */
export abstract class ExtraPass {
  readonly programs: THREE.ShaderMaterial[] = [];
  private readonly targets: Record<string, THREE.WebGLRenderTarget> = {};
  abstract render(shot: Shot): THREE.Texture;

  protected program(fragmentShader: string): THREE.ShaderMaterial {
    const material = new THREE.ShaderMaterial({ vertexShader: fullscreenVertex, fragmentShader: common + fragmentShader, uniforms: declared(fragmentShader), depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.programs.push(material);
    return material;
  }
  protected target(name: string, width: number, height: number, kind: 'smooth' | 'nearest' | 'mipmaps' = 'smooth'): THREE.WebGLRenderTarget {
    const filter = kind === 'nearest' ? THREE.NearestFilter : THREE.LinearFilter;
    const rt = this.targets[name] ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, stencilBuffer: false,
      magFilter: filter, minFilter: kind === 'mipmaps' ? THREE.LinearMipmapLinearFilter : filter, generateMipmaps: kind === 'mipmaps' });
    const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    return rt;
  }
  /** Draws with these uniforms, then lets go of the textures. */
  protected run(shot: Shot, material: THREE.ShaderMaterial, values: Record<string, Value>, target: THREE.WebGLRenderTarget): THREE.Texture {
    for (const [key, value] of Object.entries(values)) material.uniforms[key].value = value;
    shot.draw(material, target);
    for (const key of Object.keys(values)) if (material.uniforms[key].value instanceof THREE.Texture) material.uniforms[key].value = null;
    return target.texture;
  }
  protected readonly into: Target = (name, width, height) => this.target(name, width, height);
  protected readonly kinds: Kinds = (name, width, height, kind) => this.target(name, width, height, kind);
  protected readonly intoMips: Target = (name, width, height) => this.target(name, width, height, 'mipmaps');
  protected with(shot: Shot): Run { return (material, values, target) => this.run(shot, material, values, target); }
  release(): void { for (const rt of Object.values(this.targets)) rt.setSize(1, 1); }
  dispose(): void { for (const item of [...Object.values(this.targets), ...this.programs]) item.dispose(); }
}

export const common = /* glsl */`
precision highp float;
varying vec2 vUv;
const float TAU = 6.28318530718;
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777216.;
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + vec2(317., 1171.))); }
float noise(vec2 p) {
  vec2 c = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(c), hash(c + vec2(1., 0.)), f.x), mix(hash(c + vec2(0., 1.)), hash(c + vec2(1., 1.)), f.x), f.y);
}
// Half the eye's brightness, half the strongest channel: a deep blue still has some height.
float value(vec3 c) { return sqrt(clamp(mix(dot(c, vec3(.2126, .7152, .0722)), max(c.r, max(c.g, c.b)), .5), 0., 1.)); }
vec2 fold(vec2 q) { return 1. - abs(1. - mod(q, 2.)); }
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

type Make = (fragment: string) => THREE.ShaderMaterial;
type Target = (name: string, width: number, height: number) => THREE.WebGLRenderTarget;
type Kinds = (name: string, width: number, height: number, kind: 'smooth' | 'nearest' | 'mipmaps') => THREE.WebGLRenderTarget;
type Run = (material: THREE.ShaderMaterial, values: Record<string, Value>, target: THREE.WebGLRenderTarget) => THREE.Texture;

/** Copies the picture into a target with smaller copies of itself, for effects that show it far away. */
export const copyFragment = /* glsl */`uniform sampler2D uSource; void main() { gl_FragColor = texture2D(uSource, vUv); }`;

/** A Gaussian blur into a target `lines` tall; `sigma` is in frame heights. */
export class Soften {
  private readonly blur: THREE.ShaderMaterial;
  constructor(make: Make) {
    this.blur = make(/* glsl */`
      uniform sampler2D uSource; uniform vec2 uStep;
      void main() {
        vec4 sum = vec4(0.); float weight = 0.;
        for (int i = -8; i <= 8; i++) { float t = float(i) / 3.2, w = exp(-.5 * t * t); sum += texture2D(uSource, fold(vUv + uStep * t)) * w; weight += w; }
        gl_FragColor = sum / weight;
      }`);
  }
  draw(name: string, sigma: number, lines: number, now: THREE.Texture, aspect: number, target: Target, run: Run): THREE.Texture {
    const a = target(name + 'A', lines * aspect, lines), b = target(name + 'B', lines * aspect, lines);
    // A part of the blur first, so the wide one's far-apart reads never comb a sharp edge. That part must itself read less than
    // a pixel apart, so a wide blur takes one more step to the same width.
    for (const wide of (sigma * lines > 8 ? [.1, .23, 1] : [.25, 1]).map(k => k * sigma)) { now = run(this.blur, { uSource: now, uStep: [wide / aspect, 0] }, b); now = run(this.blur, { uSource: now, uStep: [0, wide] }, a); }
    return now;
  }
}

/**
 * Where a picture parts into light and dark: halfway between its lighter half and its darker half, read with `raise()`.
 * A threshold is lifted by as much as that lies above the threshold's opening setting, so a picture that is bright all over
 * still has shapes, and a dark one is read as before.
 */
export class Level {
  private readonly mean: THREE.ShaderMaterial;
  private readonly halves: THREE.ShaderMaterial;
  constructor(make: Make) {
    this.mean = make(/* glsl */`uniform sampler2D uSource; void main() { gl_FragColor = vec4(value(texture2D(uSource, vUv).rgb), 0., 0., 1.); }`);
    this.halves = make(/* glsl */`uniform sampler2D uSource; void main() { float v = texture2D(uSource, vUv).r, m = textureLod(uSource, vec2(.5), 12.).r, up = smoothstep(m - .04, m + .04, v); gl_FragColor = vec4(v * up, up, v * (1. - up), 1. - up); }`);
  }
  /** `target` must give targets with smaller copies. */
  draw(soft: THREE.Texture, target: Target, run: Run): THREE.Texture {
    return run(this.halves, { uSource: run(this.mean, { uSource: soft }, target('mean', 128, 72)) }, target('halves', 128, 72));
  }
}
export const levelGLSL = /* glsl */`
uniform sampler2D uLevel;
float raise(float from, float opening) { vec4 h = textureLod(uLevel, vec2(.5), 12.); return min(from + max((h.r / max(h.g, 1e-3) + h.b / max(h.a, 1e-3)) * .5 - opening, 0.), .97); }
`;

/**
 * How far every place is from the shapes in the picture, found by jump flooding: above 0 outside, below 0 inside, in frame
 * heights, beside the colour of the nearest shape. The flood carries the way to the shape, not where it is, so near a shape a
 * half float is exact to a hair.
 */
export class Nearest {
  private readonly level: Level;
  private readonly sow: THREE.ShaderMaterial;
  private readonly flood: THREE.ShaderMaterial;
  private readonly read: THREE.ShaderMaterial;
  constructor(make: Make) {
    this.level = new Level(make);
    this.sow = make(levelGLSL + /* glsl */`
uniform sampler2D uSource; uniform vec2 uTexel; uniform float uFrom, uOpening;
float at(vec2 q) { return value(texture2D(uSource, clamp(q, 0., 1.)).rgb); }
void main() {
  vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y); float v = at(vUv), from = raise(uFrom, uOpening);
  // The true edge runs between two places of the grid.
  vec2 g = vec2(at(vUv + x) - at(vUv - x), at(vUv + y) - at(vUv - y)) * .5, off = clamp(g * (from - v) / max(dot(g, g), 1e-6), -.7, .7);
  gl_FragColor = v > from ? vec4(off, vec2(9999.)) : vec4(vec2(9999.), off);
}`);
    this.flood = make(/* glsl */`
uniform sampler2D uWays; uniform vec2 uSize; uniform float uStride;
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy); vec4 best = vec4(9999.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 way = vec2(float(x), float(y)) * uStride; ivec2 j = i + ivec2(way); if (j.x < 0 || j.y < 0 || j.x >= int(uSize.x) || j.y >= int(uSize.y)) continue;
    vec4 o = texelFetch(uWays, j, 0);
    if (o.x < 5000.) { o.xy += way; if (dot(o.xy, o.xy) < dot(best.xy, best.xy)) best.xy = o.xy; }
    if (o.z < 5000.) { o.zw += way; if (dot(o.zw, o.zw) < dot(best.zw, best.zw)) best.zw = o.zw; }
  }
  gl_FragColor = best;
}`);
    this.read = make(/* glsl */`
uniform sampler2D uSource, uWays; uniform vec2 uSize;
void main() {
  vec4 o = texelFetch(uWays, ivec2(gl_FragCoord.xy), 0); bool none = o.x > 5000.;
  vec3 c = texture2D(uSource, clamp(vUv + (none ? vec2(0.) : o.xy * 1.03) / uSize, 0., 1.)).rgb;
  float outside = none ? 4. : length(o.xy) / uSize.y, inside = o.z > 5000. ? 4. : length(o.zw) / uSize.y;
  gl_FragColor = vec4(c / max(max(c.r, max(c.g, c.b)), .02), outside > .0015 ? min(outside, 4.) : -min(inside, 4.));
}`);
  }
  draw(soft: THREE.Texture, from: number, opening: number, w: number, h: number, target: Kinds, run: Run): THREE.Texture {
    const size = [w, h], level = this.level.draw(soft, (n, a, b) => target(n, a, b, 'mipmaps'), run);
    let ways = run(this.sow, { uSource: soft, uLevel: level, uTexel: [1 / w, 1 / h], uFrom: from, uOpening: opening }, target('ways', w, h, 'nearest')), turn = 0;
    // From half the frame down to one place, and once more for the few it misses.
    for (const stride of [512, 256, 128, 64, 32, 16, 8, 4, 2, 1, 1]) ways = run(this.flood, { uWays: ways, uSize: size, uStride: stride }, target(turn++ % 2 ? 'ways' : 'other', w, h, 'nearest'));
    return run(this.read, { uSource: soft, uWays: ways, uSize: size }, target('read', w, h, 'smooth'));
  }
}

/** Red: the picture as a height, 0 to 1. Green and blue: its slope, across and up, in heights per frame height. All softened together, so the slope stays free of steps. */
export class Slope {
  private readonly read: THREE.ShaderMaterial;
  private readonly soften: Soften;
  constructor(make: Make) {
    this.read = make(/* glsl */`
      uniform sampler2D uSource; uniform vec2 uTexel; uniform float uLines;
      float at(vec2 q) { return value(texture2D(uSource, clamp(q, 0., 1.)).rgb); }
      void main() {
        vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y);
        float l = at(vUv - x), r = at(vUv + x), d = at(vUv - y), u = at(vUv + y);
        gl_FragColor = vec4((at(vUv) * 2. + l + r + d + u) / 6., vec2(r - l, u - d) * uLines * .5, 1.);
      }`);
    this.soften = new Soften(make);
  }
  draw(sigma: number, source: THREE.Texture, aspect: number, target: Target, run: Run): THREE.Texture {
    const lines = 540, w = Math.round(lines * aspect);
    return this.soften.draw('slope', sigma, lines, run(this.read, { uSource: source, uTexel: [1 / w, 1 / lines], uLines: lines }, target('slopeA', w, lines)), aspect, target, run);
  }
}
export const paletteOf = (palette: string[]): { uPalette: THREE.Color[]; uCount: number } => {
  const colours = Array.from({ length: 6 }, (_, i) => new THREE.Color(palette[Math.min(i, palette.length - 1)] ?? '#ffffff'));
  return { uPalette: colours, uCount: Math.max(1, Math.min(6, palette.length)) };
};
export const paletteGLSL = /* glsl */`
uniform vec3 uPalette[6]; uniform float uCount;
vec3 ink(float at) { float x = clamp(at, 0., .9999) * (uCount - 1.); int i = int(x); return mix(uPalette[i], uPalette[min(i + 1, 5)], fract(x)); }
`;
