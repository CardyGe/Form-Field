import * as THREE from 'three';
import { POINTS_DOTS, pointsFragment, pointsVertex, RASTER_COLUMNS, RASTER_ROWS, heightBlurFragment, heightFragment, popFragment, popView, rasterFragment, rasterShift, rasterVertex, rayBrightFragment, rayMixFragment, raySpreadFragment } from './depth';
import { fullscreenVertex } from './shaders';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;
type Params = Record<string, number>;
const HEIGHT_LINES = 540, RADIANS = Math.PI / 180;

export function program(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, vertexShader = fullscreenVertex): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
}
export function made(): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
}
export const fit = (rt: THREE.WebGLRenderTarget, width: number, height: number) => { if (rt.width !== width || rt.height !== height) rt.setSize(width, height); return rt; };
export const vec = () => ({ value: new THREE.Vector2() }), num = (value = 0) => ({ value }), map = () => ({ value: null as THREE.Texture | null });
const over = { blending: THREE.CustomBlending, transparent: true } as const;

/** Runs Depth, Raster lines, Point cloud and Light rays (see depth.ts) on any picture, premultiplied and linear. Keeps nothing between frames but its targets. */
export class DepthPass {
  private readonly heights = [made(), made()] as const;
  private readonly light = [made(), made()] as const;
  /** Each effect's own output, as one may feed the next. */
  private readonly popped = made();
  private readonly lined = made();
  private readonly lit = made();
  private readonly height = program(heightFragment, { uSource: map(), uTexel: vec(), uFrom: num() });
  private readonly blur = program(heightBlurFragment, { uSource: map(), uStep: vec() });
  private readonly pop = program(popFragment, { uSource: map(), uHeight: map(), uView: vec(), uSun: vec(), uAspect: num(1), uDeep: num(), uOn: num(), uBulge: num(), uSteps: num(), uLight: num(), uShadow: num(), uFog: num(), uMap: num() });
  private readonly raster = program(rasterFragment, {
    uSource: map(), uHeight: map(), uAspect: num(1), uLines: num(1), uShift: num(), uTall: num(), uWidth: num(1), uColumns: num(RASTER_COLUMNS), uTilt: vec(), uTurn: vec(), uPixels: vec(),
    uSurface: num(), uColour: num(), uCount: num(1), uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
  }, rasterVertex);
  private readonly dot = program(pointsFragment, {
    uSource: map(), uHeight: map(), uAspect: num(1), uRows: num(1), uColumns: num(1), uTotal: num(1), uForm: num(), uTall: num(), uScatter: num(), uSize: num(1), uLines: num(1080), uBlur: num(), uFocus: num(), uFog: num(), uDrift: num(), uTravel: num(),
    uTilt: vec(), uTurn: vec(), uColour: num(), uCount: num(1), uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
  }, pointsVertex);
  private readonly clouded = made();
  private dots: THREE.Scene | null = null;
  /** The plain layer mixed into the lines, colour and transparency alike, for a part amount. */
  private readonly fade = program('precision highp float; varying vec2 vUv; uniform sampler2D uSource; void main() { gl_FragColor = texture2D(uSource, vUv); }', { uSource: map() });
  private readonly bright = program(rayBrightFragment, { uSource: map(), uTexel: vec(), uFrom: num(), uWhite: num() });
  private readonly spread = program(raySpreadFragment, { uSource: map(), uCentre: vec(), uReach: num() });
  private readonly mix = program(rayMixFragment, { uSource: map(), uRays: map(), uCentre: vec(), uDrift: vec(), uAspect: num(1), uAmount: num(), uStreaks: num(), uDim: num(), uSeed: num() });
  /** For compiling before the first frame. */
  readonly popPrograms = [this.height, this.blur, this.pop];
  readonly rasterPrograms = [this.height, this.blur, this.raster, this.fade];
  readonly pointsPrograms = [this.height, this.blur, this.dot, this.fade];
  readonly rayPrograms = [this.bright, this.spread, this.mix];
  private sheet: THREE.Scene | null = null;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    Object.assign(this.raster, { ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    // Dots add their light to one another, so none has to be drawn before another.
    Object.assign(this.dot, { ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation });
    Object.assign(this.fade, { ...over, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor });
  }

  private heightOf(source: THREE.Texture, from: number, soft: number, aspect: number, draw: Draw): THREE.Texture {
    const [a, b] = this.heights, width = Math.round(HEIGHT_LINES * aspect);
    fit(a, width, HEIGHT_LINES); fit(b, width, HEIGHT_LINES);
    const h = this.height.uniforms, u = this.blur.uniforms, sigma = .0015 + soft * soft * .06;
    h.uSource.value = source; h.uTexel.value.set(1 / width, 1 / HEIGHT_LINES); h.uFrom.value = Math.round(from);
    draw(this.height, a);
    // A quarter of the blur first, so the wide one's far-apart reads never comb a sharp edge.
    for (const wide of [sigma * .25, sigma]) {
      u.uSource.value = a.texture; u.uStep.value.set(wide / aspect, 0); draw(this.blur, b);
      u.uSource.value = b.texture; u.uStep.value.set(0, wide); draw(this.blur, a);
    }
    h.uSource.value = u.uSource.value = null;
    return a.texture;
  }

  renderPop(source: THREE.Texture, p: Params, phase: number, width: number, height: number, draw: Draw): THREE.Texture {
    const amount = Math.min(1, p.popAmount ?? 0);
    if (amount <= 0) return source;
    const u = this.pop.uniforms, sun = (p.popLightAngle ?? 120) * RADIANS;
    u.uHeight.value = this.heightOf(source, p.popFrom ?? 0, p.popSoft ?? 0, width / height, draw);
    u.uSource.value = source; u.uAspect.value = width / height;
    u.uView.value.fromArray(popView(p, phase)); u.uSun.value.set(Math.cos(sun), Math.sin(sun));
    // The light comes in over the first tenth, so an amount rising from nothing never snaps.
    u.uDeep.value = amount * .5; u.uOn.value = Math.min(1, amount * 10); u.uBulge.value = p.popBulge ?? 0;
    u.uSteps.value = Math.round(p.popSteps ?? 0); u.uLight.value = p.popLight ?? 0; u.uShadow.value = p.popShadow ?? 0; u.uFog.value = p.popFog ?? 0; u.uMap.value = Math.round(p.popShow ?? 0);
    draw(this.pop, fit(this.popped, width, height));
    u.uSource.value = u.uHeight.value = null;
    return this.popped.texture;
  }

  /** Lines from the back to the front, each with the surface that hides what is behind it, so one unsorted draw is enough. */
  private build(): THREE.Scene {
    const columns = RASTER_COLUMNS, rows = RASTER_ROWS + 1, wide = columns + 1, places = new Float32Array(rows * wide * 4 * 3), index = new Uint32Array(rows * columns * 12);
    let n = 0, k = 0;
    for (let row = 0; row < rows; row++) for (let part = 0; part < 4; part += 2) {
      const first = n / 3;
      for (let i = 0; i < wide; i++) for (const side of [part, part + 1]) { places[n++] = i / columns; places[n++] = row; places[n++] = side; }
      for (let i = 0; i < columns; i++) { const a = first + i * 2; for (const v of [a, a + 1, a + 2, a + 2, a + 1, a + 3]) index[k++] = v; }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3)); geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geometry, this.raster), scene = new THREE.Scene();
    mesh.frustumCulled = false; scene.add(mesh);
    return scene;
  }

  renderRaster(source: THREE.Texture, p: Params, palette: string[], phase: number, width: number, height: number, renderer: THREE.WebGLRenderer, draw: Draw): THREE.Texture {
    const amount = Math.min(1, p.rasterAmount ?? 0);
    if (amount <= 0) return source;
    const u = this.raster.uniforms, aspect = width / height, tilt = (p.rasterTilt ?? 0) * RADIANS, lines = Math.min(RASTER_ROWS, Math.max(1, Math.round(p.rasterLines ?? 90)));
    const turn = ((p.rasterTurn ?? 0) + (p.rasterSway ?? 0) * Math.sin(Math.round(p.rasterTurns ?? 1) * phase)) * RADIANS;
    u.uHeight.value = this.heightOf(source, 0, p.rasterSoft ?? 0, aspect, draw);
    u.uSource.value = source; u.uAspect.value = aspect; u.uLines.value = lines; u.uShift.value = rasterShift(p.rasterScroll ?? 0, phase) - 1; u.uTall.value = p.rasterHeight ?? 0;
    u.uWidth.value = (p.rasterWidth ?? 1.5) * height / 1080; u.uTilt.value.set(Math.cos(tilt), Math.sin(tilt)); u.uTurn.value.set(Math.cos(turn), Math.sin(turn)); u.uPixels.value.set(width, height);
    u.uSurface.value = p.rasterSurface ?? 0; u.uColour.value = Math.round(p.rasterColour ?? 0);
    const colours = u.uPalette.value as THREE.Color[]; u.uCount.value = Math.max(1, Math.min(colours.length, palette.length));
    palette.slice(0, colours.length).forEach((c, i) => colours[i].set(c));
    this.sheet ??= this.build();
    const mesh = this.sheet.children[0] as THREE.Mesh<THREE.BufferGeometry>;
    mesh.geometry.setDrawRange(0, (lines + 1) * RASTER_COLUMNS * 12);
    this.over(this.sheet, fit(this.lined, width, height), source, amount, renderer, draw);
    u.uSource.value = u.uHeight.value = null;
    return this.lined.texture;
  }

  /** Draws a scene on nothing, then as much of the plain layer as a part amount leaves. */
  private over(scene: THREE.Scene, output: THREE.WebGLRenderTarget, source: THREE.Texture, amount: number, renderer: THREE.WebGLRenderer, draw: Draw): void {
    const clear = renderer.autoClear;
    renderer.setRenderTarget(output); renderer.setClearColor(0, 0); renderer.clear();
    renderer.autoClear = false;
    try {
      renderer.render(scene, this.camera);
      if (amount < 1) { this.fade.uniforms.uSource.value = source; this.fade.blendAlpha = 1 - amount; draw(this.fade, output); this.fade.uniforms.uSource.value = null; }
    } finally { renderer.autoClear = clear; }
  }

  renderCloud(source: THREE.Texture, p: Params, palette: string[], phase: number, width: number, height: number, renderer: THREE.WebGLRenderer, draw: Draw): THREE.Texture {
    const amount = Math.min(1, p.pointsAmount ?? 0);
    if (amount <= 0) return source;
    const u = this.dot.uniforms, aspect = width / height, tau = Math.PI * 2, turns = Math.round(p.pointsTurns ?? 1) * phase, form = Math.round(p.pointsForm ?? 0);
    const rows = Math.max(1, Math.round(p.pointsDots ?? 180)), columns = Math.max(1, Math.min(Math.round(rows * aspect), Math.floor(POINTS_DOTS / rows)));
    const tilt = (p.pointsTilt ?? 0) * RADIANS, turn = ((p.pointsTurn ?? 0) + (p.pointsSway ?? 0) * Math.sin(turns)) * RADIANS + Math.round(p.pointsSpins ?? 0) * phase;
    u.uHeight.value = this.heightOf(source, 0, p.pointsSoft ?? .25, aspect, draw);
    u.uSource.value = source; u.uAspect.value = aspect; u.uRows.value = rows; u.uColumns.value = columns; u.uTotal.value = rows * columns; u.uForm.value = form; u.uTall.value = p.pointsHeight ?? .5;
    u.uScatter.value = p.pointsScatter ?? 0; u.uSize.value = p.pointsSize ?? 3; u.uLines.value = height; u.uBlur.value = p.pointsBlur ?? 0; u.uFocus.value = p.pointsFocus ?? 0; u.uFog.value = p.pointsFog ?? 0;
    u.uDrift.value = turns; u.uTravel.value = Math.round(p.pointsTravel ?? 1) * phase / tau; u.uColour.value = Math.round(p.pointsColour ?? 0);
    u.uTilt.value.set(Math.cos(tilt), Math.sin(tilt)); u.uTurn.value.set(Math.cos(turn), Math.sin(turn));
    const colours = u.uPalette.value as THREE.Color[]; u.uCount.value = Math.max(1, Math.min(colours.length, palette.length));
    palette.slice(0, colours.length).forEach((c, i) => colours[i].set(c));
    if (!this.dots) {
      // The shader places every dot from its number alone, so the geometry only has to be long enough.
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(POINTS_DOTS), 1));
      geometry.boundingSphere = new THREE.Sphere();
      const points = new THREE.Points(geometry, this.dot); points.frustumCulled = false; this.dots = new THREE.Scene(); this.dots.add(points);
    }
    (this.dots.children[0] as THREE.Points).geometry.setDrawRange(0, rows * columns);
    this.over(this.dots, fit(this.clouded, width, height), source, amount, renderer, draw);
    u.uSource.value = u.uHeight.value = null;
    return this.clouded.texture;
  }

  renderRays(source: THREE.Texture, p: Params, phase: number, width: number, height: number, draw: Draw): THREE.Texture {
    const amount = p.rayAmount ?? 0;
    if (amount <= 0) return source;
    const [a, b] = this.light, w = Math.ceil(width / 2), h = Math.ceil(height / 2), turn = Math.round(p.rayTurns ?? 1) * phase, sway = (p.raySway ?? 0) * .35;
    fit(a, w, h); fit(b, w, h);
    const k = this.bright.uniforms, s = this.spread.uniforms, u = this.mix.uniforms;
    u.uCentre.value.set(.5 + (p.rayX ?? 0) + sway * Math.sin(turn) * height / width, .5 + (p.rayY ?? 0) + sway * Math.cos(turn));
    k.uSource.value = source; k.uTexel.value.set(1 / w, 1 / h); k.uFrom.value = p.rayFrom ?? 0; k.uWhite.value = p.rayWhite ?? 0;
    draw(this.bright, a);
    s.uCentre.value.copy(u.uCentre.value);
    let [from, to] = [a, b];
    for (const finer of [1, 8, 64]) { s.uSource.value = from.texture; s.uReach.value = (p.rayLength ?? .5) / finer; draw(this.spread, to); [from, to] = [to, from]; }
    u.uSource.value = source; u.uRays.value = from.texture; u.uAspect.value = width / height; u.uAmount.value = amount * 2.5; u.uStreaks.value = p.rayStreaks ?? 0; u.uDim.value = p.rayDim ?? 0;
    u.uDrift.value.set(Math.cos(turn), Math.sin(turn)); u.uSeed.value = Math.floor((p.seed ?? 0) % 1000);
    draw(this.mix, fit(this.lit, width, height));
    k.uSource.value = s.uSource.value = u.uSource.value = u.uRays.value = null;
    return this.lit.texture;
  }

  /** Frees the targets and keeps the programs. */
  release(): void { for (const rt of [...this.heights, ...this.light, this.popped, this.lined, this.clouded, this.lit]) rt.setSize(1, 1); }

  dispose(): void {
    for (const item of [...this.heights, ...this.light, this.popped, this.lined, this.clouded, this.lit, ...this.popPrograms, this.raster, this.dot, this.fade, ...this.rayPrograms]) item.dispose();
    (this.sheet?.children[0] as THREE.Mesh | undefined)?.geometry.dispose(); this.sheet = null;
    (this.dots?.children[0] as THREE.Points | undefined)?.geometry.dispose(); this.dots = null;
  }
}
