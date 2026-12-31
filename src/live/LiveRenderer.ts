/**
 * The real-time renderer for Live mode.
 *
 * It has its own clock: each display frame it measures the step, caps it, and
 * advances tracking and the current look. Nothing here loops or can be seeked,
 * which is why it does not share StudioRenderer.
 */
import { glided } from '../core/glide';
import * as THREE from 'three';
import { Passes } from './passes';
import { capStep } from './maths';
import { defaultLiveSettings, followsBodies, type LiveSettings } from './settings';
import type { FrameSource } from './look';
import type { MaskProvider } from './MaskProvider';
import type { DepthProvider } from './DepthProvider';
import { Tracking, FLOW_SIZE } from './Tracking';
import { Paint } from './Paint';
import { Signal } from './Signal';
import { Morphogen } from './Morphogen';
import { MorphogenPlay } from '../morphogen/play';
import { FlashLimiter } from '../map/flash-limiter';
import { Smoke } from './Smoke';
import { Kaleidoscope } from './Kaleidoscope';
import { Relief } from './Relief';
import { Strata } from './Strata';
import { Bender } from './Bender';
import { Meridian } from './Meridian';
import { Shadows } from './Shadows';
import { Dust } from './Dust';
import { Slices } from './Slices';
import { Garden } from './Garden';
import { Strings } from './Strings';
import { Pool } from './Pool';
import { Feed } from './Feed';
import { Statue } from './Statue';
import { Sheets } from './Sheets';
import { Pins } from './Pins';
import { Orbit } from './Orbit';
import { Scan } from './Scan';
import { Corridor } from './Corridor';
import { Voxels } from './Voxels';
import { Heat } from './Heat';
import { Net } from './Net';
import { WallLimiterGl } from '../map/wall-limiter-gl';
import { LIMITER, limiterScales, stepLimiterFade } from '../meridian/wall-limiter';
import { MERIDIAN_DEFAULTS } from '../meridian/parameters';
import { FrameGate } from '../rendering/gate';
import { MeridianGovernor } from '../meridian/governor';
import type { Look } from './look';
import { FIND_SIZE, findWall, type WallResult } from './wall-find';
import { GUARD_COLUMNS, GUARD_MAX_STEP, GUARD_ROWS, flashGuardApplyGLSL, flashGuardGateGLSL, flashGuardStepGLSL } from '../rendering/flash-guard';
import { trackingViewFragment } from './tracking-shaders';
import { LiveModulator } from './modulate';
import { EFFECTS_LOOP, effectsPalette, effectsProject, hasEffects, type LiveEffects } from './effects';
import { depthGLSL } from './Depth';
import { personGLSL } from './Lit';
import { StudioRenderer } from '../rendering/StudioRenderer';
import type { Project } from '../shared/types';
import type { Signals } from '../react/signals';
import { Bodies } from './Bodies';
import type { MidimixStatus } from '../morphogen/midimix-mode';

const looks = { paint: Paint, smoke: Smoke, relief: Relief, signal: Signal, morphogen: Morphogen, meridian: Meridian, kaleidoscope: Kaleidoscope, strata: Strata, bender: Bender,
  shadows: Shadows, dust: Dust, slices: Slices, garden: Garden, strings: Strings, pool: Pool,
  feed: Feed, statue: Statue, sheets: Sheets, pins: Pins, orbit: Orbit, scan: Scan,
  corridor: Corridor, voxels: Voxels, heat: Heat, net: Net };
const CONTEXT_LOST = 'the graphics card reset; the limiter starts again as soon as it is back';
/** Meridian on the Live output, with its guard on, keeps to the same flash rule as the wall in Map, at Flash Guard's default strictness. */
const MERIDIAN_HOLDS = limiterScales({ safetyMaxFlashes: MERIDIAN_DEFAULTS.safetyMaxFlashes, safetyRedLimit: MERIDIAN_DEFAULTS.safetyRedLimit });

/** Operator setup view: the camera dimmed, people in blue with a pink outline. Never shown in the artwork window. */
const peopleViewFragment = /* glsl */`
uniform sampler2D uCamera, uPeople; uniform vec2 uTexel; uniform float uRoomMissing;
void main() {
  vec3 camera = texture2D(uCamera, vUv).rgb;
  float p = texture2D(uPeople, vUv).r;
  vec2 e = uTexel * 3.;
  float edge = step(.3, abs(texture2D(uPeople, vUv + vec2(e.x, 0.)).r - texture2D(uPeople, vUv - vec2(e.x, 0.)).r)
    + abs(texture2D(uPeople, vUv + vec2(0., e.y)).r - texture2D(uPeople, vUv - vec2(0., e.y)).r));
  vec3 c = camera * .45 + vec3(.05, .75, .9) * p * .55;
  c = mix(c, vec3(1., .2, .75), edge);
  // Use empty room is on but nothing is captured: an amber corner.
  if (uRoomMissing > .5 && vUv.x > .94 && vUv.y > .9) c = vec3(.95, .7, .2);
  gl_FragColor = vec4(c, 1.);
}`;

/** Seconds one look takes to become the next. */
const FADE = .7;
const fadeFragment = 'uniform sampler2D uFrom, uTo; uniform float uPart; void main() { gl_FragColor = mix(texture2D(uFrom, vUv), texture2D(uTo, vUv), smoothstep(0., 1., uPart)); }';

/** Effects on a part of the picture: 1 people, 2 what is behind them, 3 near, 4 far. */
const partFragment = /* glsl */`
uniform sampler2D uPlain, uTreated; uniform float uOn;
${personGLSL}
${depthGLSL}
void main() {
  float part = uOn < 2.5 ? person(vUv) : smoothstep(.3, .6, depthAt(vUv).r);
  if (uOn > 1.5 && uOn < 2.5 || uOn > 3.5) part = 1. - part;
  gl_FragColor = vec4(mix(texture2D(uPlain, vUv).rgb, texture2D(uTreated, vUv).rgb, part), 1.);
}`;

export type LiveView = 'art' | 'tracking' | 'people' | 'wall';

const finalFragment = /* glsl */`
uniform sampler2D uImage, uShadow; uniform float uBlackout, uEncode, uGain, uRedScale, uCut, uGap;
vec3 encode(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec3 c = texture2D(uImage, vUv).rgb;
  if (uEncode > .5 && (uGain < 1. || uRedScale < 1.)) c = (vec3(dot(c, vec3(.2126, .7152, .0722))) * (1. - uRedScale) + c * uRedScale) * uGain;
  // Reverse: nothing lands on the people in front of the wall.
  if (uCut > .5) c *= smoothstep(uGap, uGap + .022, texture2D(uShadow, vUv).r);
  gl_FragColor = vec4(mix(c, encode(c), uEncode) * (1. - uBlackout), 1.);
}`;

export class LiveRenderer {
  settings: LiveSettings = defaultLiveSettings();
  blackout = false;
  /** The Output guard: holds back rapid flashing in the artwork, Meridian's through its flash limiter. Map turns this off for its Live, because the wall has its own guard. */
  flashGuard = false;
  /** Map's Live only: whether Meridian goes through its flash limiter, by the wall's guard. Null (Camera): the Output guard decides. */
  meridianGuard: boolean | null = null;
  /** This frame's sound, beat, tempo and MIDI; the settings' links read them. */
  signals: Signals = {};
  private readonly modulator = new LiveModulator();
  /** What the people are doing, while a link listens to them. */
  private bodies: Bodies | null = null;
  private heard: Signals = {};
  /** The settings the last frame was drawn with (links applied), for the scripted checks. */
  drawn: LiveSettings = this.settings;
  /** The others are the operator's setup views. The artwork window never uses them. */
  view: LiveView = 'art';
  /** While the wall is being found the output is one plain level: 0 dark, 1 white. */
  private plain: number | null = null;
  /** Called with the outcome when the wall was looked for without being asked: Reverse has just started on an output. */
  onWall: ((result: WallResult) => void) | null = null;
  private readonly projects: boolean;
  private wallTried: FrameSource['element'] = null;
  private shownPicture: THREE.WebGLRenderTarget | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly passes: Passes;
  private readonly final: THREE.ShaderMaterial;
  private readonly trackingView: THREE.ShaderMaterial;
  private peopleView: THREE.ShaderMaterial | null = null;
  private readonly tracking: Tracking;
  private look: Look | null = null;
  private signalSource: FrameSource['element'] = null;
  /** The artwork as last shown, before the guards. */
  private art: THREE.Texture | null = null;
  /** Another look was chosen: its first pictures come up out of the last one of the look before, which is held still. */
  private fade: { from: THREE.WebGLRenderTarget; mixed: THREE.WebGLRenderTarget; material: THREE.ShaderMaterial; part: number } | null = null;
  private lookKind: LiveSettings['look'] | null = null;
  /** Create's own effects, in this context; made with the first one added. */
  private effects: { studio: StudioRenderer; from: LiveEffects | null; palette: string; project: Project | null; part: THREE.ShaderMaterial | null; mixed: THREE.WebGLRenderTarget | null } | null = null;
  /** The effects that could not be drawn: the plain picture shows until they are changed. */
  private effectsFailed: LiveEffects | null = null;
  /** What is being performed on Morphogen. It outlives the GPU look. */
  morphogenPlay = new MorphogenPlay();
  private flashLimiter: FlashLimiter | null = null;
  private flashTarget: THREE.WebGLRenderTarget | null = null;
  private flashPending = 0;
  private flashRead = -1;
  private readonly black: THREE.DataTexture;
  private scratch: THREE.WebGLRenderTarget;
  private guard: { step: THREE.ShaderMaterial; show: THREE.ShaderMaterial; gate: THREE.ShaderMaterial; gates: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; frames: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; fresh: boolean } | null = null;
  private width = 0;
  private height = 0;
  private time = 0;
  private raf = 0;
  private last = 0;
  private running = false;
  private disposed = false;
  private counted = { frames: 0, since: 0, worst: 0 };
  /** The flash limiter for Meridian's output, its 8-bit input, and whether it must start again from the next picture. */
  private limiter: WallLimiterGl | null = null;
  private limitInput: THREE.WebGLRenderTarget | null = null;
  private limitFresh = true;
  /** The graphics context is lost: the limiter's own pictures and programs went with it and are made again on its return. */
  private contextLost = false;
  private limitCost = 0;
  /** Why the limiter could not run on the last Meridian frame; null when it ran. The picture is shown without it meanwhile (the artwork window's basic limiter still runs). */
  limiterError: string | null = null;
  /** Whether the last frame went through the limiter. */
  limited = false;
  /** Meridian's guard was switched off while it limited: how far the limit has eased away, 0 to 1. Null when it is not easing. */
  private limiterFade: number | null = null;
  /** Last frame: whether Meridian's guard was on, and whether Meridian's artwork was drawn, so a switch is told from a change of look. */
  private guardWas = false;
  private meridianWas = false;
  /** The guard was switched on over Meridian: the limiter starts from the picture on screen, as the wall's does, not from black. */
  private primeFromPicture = false;
  /** The share of the picture the limiter is holding back now; 0 when it is not running. */
  get limitedArea(): number { return this.limited ? this.limiter?.limitedArea ?? 0 : 0; }
  /** Meridian's quality governor for this output: bloom, then tearing, then small marks, when frames stay slow. */
  private readonly governor = new MeridianGovernor();
  /**
   * Installed only by the scripted checks (live-checks.ts, never imported by the app): replaces the finished artwork, for
   * example with a strobe, before it reaches the limiter.
   */
  private checkImage: ((image: THREE.Texture) => THREE.Texture) | null = null;
  private readonly onContextLost = () => {
    this.contextLost = true; this.limiter = null; this.limitInput = null; this.limitFresh = true; this.limited = false; this.limiterFade = null;
    if (this.settings.look === 'meridian' && this.guardWas) this.limiterError = CONTEXT_LOST;
  };
  private readonly onContextRestored = () => { this.contextLost = false; this.limitFresh = true; this.restartLook(); };

  /** `makeProvider` starts person finding when a look needs people. Without it, people are never found. */
  /** How many frames have been drawn: Map waits for one before it shows Live. */
  framesDrawn = 0;

  /** preserveDrawingBuffer: keep the picture after it is shown, so Map's compositor can copy this canvas (Live in Map). */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly source: FrameSource, makeProvider?: () => MaskProvider, options: { preserveDrawingBuffer?: boolean; limitFlashes?: boolean; projects?: boolean; makeDepth?: () => DepthProvider } = {}) {
    this.projects = options.projects === true;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: options.preserveDrawingBuffer === true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    try { this.passes = new Passes(this.renderer); } catch (error) { this.renderer.dispose(); throw error; }
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.final = this.passes.material(finalFragment, { uImage: { value: this.black }, uBlackout: { value: 0 }, uEncode: { value: 1 }, uGain: { value: 1 }, uRedScale: { value: 1 }, uShadow: { value: this.black }, uCut: { value: 0 }, uGap: { value: 0 } });
    if (options.limitFlashes) {
      this.flashLimiter = new FlashLimiter();
      this.flashTarget = new THREE.WebGLRenderTarget(64, 36, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
      this.flashTarget.texture.colorSpace = THREE.NoColorSpace;
    }
    this.tracking = new Tracking(this.passes, makeProvider, options.makeDepth);
    this.trackingView = this.passes.material(trackingViewFragment, { uCamera: { value: null }, uFlow: { value: null }, uBox: { value: new THREE.Vector4(0, 1, 0, 1) } });
    this.scratch = this.passes.target(1, 1);
    this.counted.since = performance.now();
    // three makes its own resources again after a lost context; the look's simulation has lost its state, so it starts again.
    // The limiter's raw resources are let go without touching the lost context and built afresh on the first frame back,
    // starting from black so even that frame is limited.
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  /** The artwork window's basic flash limiter, while the Output guard is on. In Map, the wall's own limiter does this job instead. */
  private limitFlashes(): void {
    if (!this.flashLimiter || !this.flashTarget) return;
    if (!this.flashGuard) {
      if (this.flashRead < 0) return;
      this.flashLimiter = new FlashLimiter(); this.flashRead = -1;
      this.final.uniforms.uGain.value = 1; this.final.uniforms.uRedScale.value = 1;
      return;
    }
    if (this.flashPending >= 6) return;
    const u = this.final.uniforms, gain = u.uGain.value, redScale = u.uRedScale.value, blackout = u.uBlackout.value, taken = this.time, pixels = new Uint8Array(64 * 36 * 4);
    u.uGain.value = 1; u.uRedScale.value = 1; u.uBlackout.value = 0;
    this.passes.draw(this.final, this.flashTarget);
    u.uGain.value = gain; u.uRedScale.value = redScale; u.uBlackout.value = blackout;
    this.renderer.setRenderTarget(null);
    this.flashPending++;
    this.renderer.readRenderTargetPixelsAsync(this.flashTarget, 0, 0, 64, 36, pixels).then(() => {
      if (this.disposed || !this.flashLimiter || !this.flashGuard || taken < this.flashRead) return;
      this.flashRead = taken;
      const c = this.flashLimiter.push(pixels, 64, 36, taken);
      u.uGain.value = c.gain; u.uRedScale.value = c.redScale;
    }).catch(() => {}).finally(() => { this.flashPending--; });
  }

  /** How much light the basic limiter lets through now: 1 while it holds nothing back. */
  get limiterLight(): number { return Math.min(this.final.uniforms.uGain.value, this.final.uniforms.uRedScale.value); }

  /** The picture with Camera's effects over it. Whatever goes wrong with them, the show goes on without. */
  private withEffects(image: THREE.Texture): THREE.Texture {
    const { effects: from } = this.settings;
    if (!hasEffects(from)) { this.endEffects(); return image; }
    if (this.contextLost || this.effectsFailed === from) return image;
    try {
      const colours = effectsPalette(this.settings), palette = colours.join();
      const e = this.effects ??= { studio: new StudioRenderer(this.canvas, this.renderer), from: null, palette: '', project: null, part: null, mixed: null };
      if (e.from !== from || e.palette !== palette) { e.from = from; e.palette = palette; e.project = effectsProject(from, colours); }
      const now = performance.now(), treated = e.studio.treat(glided(e.project!, now), image, this.time % EFFECTS_LOOP / EFFECTS_LOOP * Math.PI * 2, this.width, this.height, { signals: this.heard, now });
      if (!treated || from.on === 'all') return treated ?? image;
      e.part ??= this.passes.material(partFragment, { uPlain: { value: null }, uTreated: { value: null }, uPeople: { value: null }, uDepth: { value: null }, uReady: { value: 1 }, uOn: { value: 1 } });
      e.mixed ??= this.passes.target(this.width, this.height);
      if (e.mixed.width !== this.width) e.mixed.setSize(this.width, this.height);
      const u = e.part.uniforms;
      u.uPlain.value = image; u.uTreated.value = treated; u.uPeople.value = this.tracking.people; u.uDepth.value = this.tracking.depth;
      u.uOn.value = { all: 0, people: 1, background: 2, near: 3, far: 4 }[from.on];
      this.passes.draw(e.part, e.mixed);
      return e.mixed.texture;
    } catch (error) {
      console.warn('Camera effects could not be drawn.', error);
      this.effectsFailed = from;
      return image;
    }
  }
  private endEffects(): void { const e = this.effects; this.effects = null; this.effectsFailed = null; e?.part?.dispose(); e?.mixed?.dispose(); e?.studio.dispose(); }

  private readonly restartLook = () => { this.look?.dispose(); this.look = null; this.lookKind = null; this.art = null; this.endFade(); };

  private startFade(shown: THREE.Texture): void {
    const from = this.passes.target(this.width, this.height), mixed = this.passes.target(this.width, this.height);
    const material = this.passes.material(fadeFragment, { uFrom: { value: shown }, uTo: { value: shown }, uPart: { value: 0 } });
    this.passes.draw(material, from); material.uniforms.uFrom.value = from.texture;
    // Chosen again half-way: it carries on from the mixture on screen.
    this.endFade(); this.fade = { from, mixed, material, part: 0 };
  }
  private stepFade(image: THREE.Texture, seconds: number): THREE.Texture {
    const fade = this.fade!;
    if (this.look?.ready ?? true) fade.part += seconds / FADE;
    if (fade.part >= 1) { this.endFade(); return image; }
    fade.material.uniforms.uTo.value = image; fade.material.uniforms.uPart.value = fade.part;
    this.passes.draw(fade.material, fade.mixed);
    return fade.mixed.texture;
  }
  private endFade(): void { this.fade?.from.dispose(); this.fade?.mixed.dispose(); this.fade?.material.dispose(); this.fade = null; }

  /** False while the look is still forming its first picture. */
  get lookReady(): boolean { return !!this.look && this.lookKind === this.settings.look && (this.look.ready ?? true); }
  /** Morphogen mode on the MIDImix, when the look on screen has one. */
  get midimix(): MidimixStatus | null { return this.look?.midimix ?? null; }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true; this.last = performance.now();
    const gate = new FrameGate(this.renderer.getContext() as WebGL2RenderingContext);
    const loop = (now: number) => {
      if (!this.running) return;
      // The time a frame waited goes to the next one.
      if (!gate.due(now)) { this.raf = requestAnimationFrame(loop); return; }
      const elapsed = now - this.last; this.last = now;
      if (elapsed > this.counted.worst) this.counted.worst = elapsed;
      this.frame(elapsed / 1000); gate.sent();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void { this.running = false; cancelAnimationFrame(this.raf); }

  /** The output's Master, which dims the canvas from outside (see shared/master): Reverse has to know how bright the wall really is. */
  master = 1;

  /** One display frame. `seconds` is the time since the last one; it is capped so a stall cannot fling the picture. */
  frame(seconds: number): void {
    if (this.disposed) return;
    const step = capStep(seconds);
    this.time += step;
    this.resize();
    if (this.plain !== null) {
      const level = this.blackout ? 0 : this.plain;
      this.renderer.setRenderTarget(null); this.renderer.setClearColor(new THREE.Color(level, level, level), 1); this.renderer.clear();
      this.limitFresh = true; this.framesDrawn++; this.counted.frames++;
      return;
    }
    // The settings as set, with this frame's links applied to a copy. Everything below draws from the copy.
    const follows = followsBodies(this.settings);
    this.heard = follows && this.bodies ? { ...this.signals, ...this.bodies.signals } : this.signals;
    const settings = this.drawn = this.modulator.apply(this.settings, this.heard, step);
    this.tracking.update(this.source, settings, step);
    if (follows && !this.contextLost) (this.bodies ??= new Bodies(this.passes)).update(this.tracking, step);
    else if (this.bodies) { this.bodies.dispose(); this.bodies = null; }
    this.learnWallOnce(settings);
    if (this.lookKind !== this.settings.look) {
      // Switching looks starts the new one fresh; each keeps its own settings.
      if (this.look && this.art && !this.contextLost) this.startFade(this.art);
      this.look?.dispose();
      // Choosing another look ends the performance; a graphics recovery (no previous kind) carries it across.
      if (this.lookKind !== null) this.morphogenPlay = new MorphogenPlay();
      this.look = new looks[this.settings.look](this.passes, this.width, this.height);
      this.look.adoptPlay?.(this.morphogenPlay);
      this.lookKind = this.settings.look;
      this.governor.reset();
    }
    if (!this.look) return;
    if ((this.settings.look === 'signal' || this.settings.look === 'strata') && this.signalSource !== this.source.element) this.look.clear();
    this.signalSource = this.source.element;
    this.look.setSignals?.(this.signals, this.settings);
    const guardOn = this.meridianGuard ?? this.flashGuard;
    if (this.look instanceof Meridian) { this.look.signals = this.signals; this.look.quality = this.governor.update(seconds * 1000); this.look.guard = guardOn; }
    this.look.step(step, this.time, this.tracking, settings);
    let image: THREE.Texture = this.look.output, encode = 1;
    if (this.checkImage) image = this.checkImage(image);
    if (this.fade) image = this.stepFade(image, step);
    this.art = image;
    if (this.view === 'art') image = this.withEffects(image);
    if (this.view === 'tracking') {
      const u = this.trackingView.uniforms, box = this.settings.box;
      u.uCamera.value = this.tracking.picture; u.uFlow.value = this.tracking.flow;
      (u.uBox.value as THREE.Vector4).set(box.left, box.right, box.bottom, box.top);
      this.passes.draw(this.trackingView, this.scratch);
      image = this.scratch.texture; encode = 0;
    } else if (this.view === 'wall') {
      this.tracking.drawRaw(this.scratch);
      image = this.scratch.texture; encode = 0;
    } else if (this.view === 'people') {
      this.peopleView ??= this.passes.material(peopleViewFragment, { uCamera: { value: null }, uPeople: { value: null }, uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) }, uRoomMissing: { value: 0 } });
      const u = this.peopleView.uniforms;
      u.uCamera.value = this.tracking.picture; u.uPeople.value = this.tracking.people;
      u.uRoomMissing.value = this.settings.people.useEmptyRoom && !this.tracking.roomCaptured ? 1 : 0;
      this.passes.draw(this.peopleView, this.scratch);
      image = this.scratch.texture; encode = 0;
    }
    // One limiter at a time: Meridian goes through the wall's limiter below; every other look through the area guard here.
    const areaGuarded = this.flashGuard && this.view === 'art' && !this.blackout && this.settings.look !== 'meridian';
    if (areaGuarded) image = this.stepGuard(image, step);
    else if (this.guard) this.guard.fresh = true;
    this.final.uniforms.uImage.value = image;
    this.final.uniforms.uEncode.value = encode;
    this.final.uniforms.uBlackout.value = this.blackout ? 1 : 0;
    this.final.uniforms.uCut.value = settings.reverse.on && this.view === 'art' ? 1 : 0;
    this.final.uniforms.uShadow.value = this.tracking.shadow; this.final.uniforms.uGap.value = settings.reverse.gap;
    // With its guard on, Meridian's artwork goes through the wall's flash limiter. Once it has been used, every other picture goes
    // through it too, unchanged (the limit faded fully away), so it knows what the wall showed and switching the guard or Meridian
    // back on is limited. The setup views are the operator's only, so they never do.
    const meridianArt = this.settings.look === 'meridian' && this.view === 'art';
    if (meridianArt && this.meridianWas && !this.contextLost && guardOn !== this.guardWas) {
      // Switched mid-show, as the wall's guard is: off, the limit eases away; on, it holds from the picture on screen, or from
      // wherever its easing had reached.
      if (!guardOn) { if (this.limited) this.limiterFade ??= 0; }
      else if (this.limiterFade === null) this.primeFromPicture = this.limitFresh;
    }
    // Meridian fading in over another look: its limiter starts from that picture too.
    if (meridianArt && !this.meridianWas && this.fade) this.primeFromPicture = this.limitFresh;
    if (!meridianArt) { this.limiterFade = null; this.primeFromPicture = false; }
    this.guardWas = guardOn; this.meridianWas = meridianArt;
    const guarded = meridianArt && (guardOn || this.limiterFade !== null);
    const following = !guarded && this.view === 'art' && this.limiter !== null;
    if (this.contextLost) {
      this.limited = false;
      this.limiterError = guarded ? CONTEXT_LOST : null;
    } else if (guarded) {
      let fade = 0;
      if (this.limiterFade !== null) {
        // Switched back on part-way, the limit returns at the same pace rather than snapping on in one frame.
        this.limiterFade = stepLimiterFade(this.limiterFade, Number.isFinite(seconds) ? Math.min(LIMITER.longestStep, Math.max(0, seconds)) : 0, guardOn);
        fade = this.limiterFade ?? (guardOn ? 0 : 1);
      }
      if (!this.limitOutput(seconds, fade)) { this.passes.draw(this.final, null); this.limitFresh = true; this.limited = false; this.limiterFade = null; }
    } else {
      if (!following || !this.limitOutput(seconds, 1)) { this.passes.draw(this.final, null); this.limitFresh = this.limitFresh || !following; }
      if (this.view !== 'art') this.limitFresh = true;
      this.limited = false;
      // A limiter that is switched off has nothing to warn about.
      this.limiterError = null;
    }
    // The artwork window's own flash protection reads the picture before the limiters and dims the whole output on top.
    if (encode === 1) this.limitFlashes();
    this.tracking.remember(() => {
      this.shownPicture ??= new THREE.WebGLRenderTarget(640, 360, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
      this.passes.draw(this.final, this.shownPicture);
      return this.shownPicture.texture;
    }, this.master);
    this.framesDrawn++;
    this.counted.frames++;
  }

  /**
   * Draws the finished picture through the flash limiter onto the canvas, in the frame it limits, with no readback. Returns
   * false, having drawn nothing, if the limiter cannot run: the caller then shows the picture as it is and the warning stands.
   */
  private limitOutput(seconds: number, fade: number): boolean {
    const started = performance.now(), gl = this.renderer.getContext() as WebGL2RenderingContext;
    try {
      if (!this.limiter || this.limiter.width !== this.width || this.limiter.height !== this.height) {
        this.limiter?.dispose(); this.limitInput?.dispose();
        this.limiter = new WallLimiterGl(gl, this.width, this.height);
        this.limitInput = new THREE.WebGLRenderTarget(this.width, this.height, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
        this.limitInput.texture.colorSpace = THREE.NoColorSpace;
        this.limitFresh = true;
      }
      const dt = Number.isFinite(seconds) ? Math.min(LIMITER.longestStep, Math.max(0, seconds)) : 0;
      if (this.limitFresh) {
        // A fresh start (first use, a new size, a graphics reset, back from a setup view) begins from black, so the picture
        // that follows is already limited: a large bright arrival climbs by the rule rather than appearing at once. A guard
        // switched on over Meridian begins from the picture already on screen, so switching it on never dips to black.
        const blackout = this.final.uniforms.uBlackout.value;
        if (!this.primeFromPicture) this.final.uniforms.uBlackout.value = 1;
        this.primeFromPicture = false;
        this.passes.draw(this.final, this.limitInput!);
        this.final.uniforms.uBlackout.value = blackout;
        const start = this.limitTexture();
        const primed = this.limiter.limit(start, null, 0, 0, true, MERIDIAN_HOLDS);
        this.renderer.resetState();
        if (!primed) { this.limiterError = this.limiter.error ?? 'the flash limiter could not start'; return false; }
      }
      this.passes.draw(this.final, this.limitInput!);
      const done = this.limiter.limit(this.limitTexture(), null, dt, fade, false, MERIDIAN_HOLDS);
      this.renderer.resetState();
      if (!done) { this.limiterError = this.limiter.error ?? 'the flash limiter could not start'; return false; }
      this.limitFresh = false; this.limiterError = null; this.limited = fade < 1;
      this.limitCost = this.limitCost * .95 + (performance.now() - started) * .05;
      return true;
    } catch (error) {
      this.renderer.resetState();
      this.limiterError = String((error as Error)?.message ?? error);
      return false;
    }
  }

  private limitTexture(): WebGLTexture {
    const texture = (this.renderer.properties.get(this.limitInput!.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!texture) throw new Error('the picture to limit could not be found');
    return texture;
  }

  /** Meridian's own state and the limiter's, for the operator and the scripted checks: numbers and words, never a picture. */
  meridianReport(): (ReturnType<Meridian['diagnostics']> & { limiter: { on: boolean; error: string | null; area: number; cpuMs: number } }) | null {
    if (!(this.look instanceof Meridian)) return null;
    return { ...this.look.diagnostics(), limiter: { on: this.limited, error: this.limiterError, area: this.limiter?.limitedArea ?? 0, cpuMs: this.limitCost } };
  }

  /** One flash-guard step from the finished artwork; returns the cells for the final pass. */
  private stepGuard(image: THREE.Texture, seconds: number): THREE.Texture {
    this.guard ??= {
      step: this.passes.material(`${flashGuardStepGLSL}\nvoid main() { gl_FragColor = flashGuardStep(vUv); }`, { uGuardSource: { value: null }, uGuardLast: { value: null }, uGuardState: { value: null }, uGuardGate: { value: null }, uGuardSeconds: { value: 0 }, uGuardReset: { value: 1 }, uGuardEncoded: { value: 0 } }),
      gate: this.passes.material(`${flashGuardGateGLSL}\nvoid main() { gl_FragColor = flashGuardGate(); }`, { uGuardCells: { value: null }, uGuardGateLast: { value: null }, uGuardSeconds: { value: 0 }, uGuardReset: { value: 1 } }),
      gates: [this.passes.target(1, 1), this.passes.target(1, 1)],
      show: this.passes.material(`${flashGuardApplyGLSL}\nvoid main() { gl_FragColor = flashGuardShow(vUv); }`, { uGuardImage: { value: null }, uGuardPrevious: { value: null }, uGuardCells: { value: null }, uGuardImageEncoded: { value: 0 } }),
      targets: [this.passes.target(GUARD_COLUMNS, GUARD_ROWS), this.passes.target(GUARD_COLUMNS, GUARD_ROWS)],
      frames: [this.passes.target(this.width, this.height), this.passes.target(this.width, this.height)],
      fresh: true,
    };
    const g = this.guard, u = g.step.uniforms;
    if (g.frames[0].width !== this.width || g.frames[0].height !== this.height) { g.frames.forEach(t => t.setSize(this.width, this.height)); g.fresh = true; }
    u.uGuardSource.value = image; u.uGuardState.value = g.targets[0].texture; u.uGuardLast.value = g.fresh ? image : g.frames[0].texture; u.uGuardGate.value = g.gates[0].texture;
    u.uGuardSeconds.value = Math.min(GUARD_MAX_STEP, seconds); u.uGuardReset.value = g.fresh ? 1 : 0;
    this.passes.draw(g.step, g.targets[1]);
    g.targets.reverse();
    const a = g.gate.uniforms;
    a.uGuardCells.value = g.targets[0].texture; a.uGuardGateLast.value = g.gates[0].texture;
    a.uGuardSeconds.value = Math.min(GUARD_MAX_STEP, seconds); a.uGuardReset.value = g.fresh ? 1 : 0;
    this.passes.draw(g.gate, g.gates[1]);
    g.gates.reverse();
    a.uGuardCells.value = null; a.uGuardGateLast.value = null; u.uGuardGate.value = null;
    const s = g.show.uniforms;
    s.uGuardImage.value = image; s.uGuardPrevious.value = g.fresh ? image : g.frames[0].texture; s.uGuardCells.value = g.targets[0].texture;
    this.passes.draw(g.show, g.frames[1]);
    g.frames.reverse(); g.fresh = false;
    u.uGuardState.value = null; u.uGuardLast.value = null; s.uGuardPrevious.value = null; s.uGuardCells.value = null;
    return g.frames[0].texture;
  }

  /** Reverse: shows the wall dark, then white, once each, and finds the picture in the camera's view from the difference. */
  async findWall(): Promise<WallResult> {
    if (this.plain !== null || this.blackout) return { failed: 'dim' };
    this.wallTried = this.source.element;
    try {
      this.plain = 0; const dark = await this.watch();
      this.plain = 1; const lit = await this.watch();
      if (!dark || !lit) return { failed: 'dim' };
      const result = findWall(dark.brightness, lit.brightness, ...FIND_SIZE);
      // However the corners are found, by this or by hand, this is how the wall looks dark and lit.
      if (!('failed' in result && result.failed === 'dim') && dark.colour && lit.colour) this.tracking.learnWall({ dark: dark.colour, white: lit.colour, delayMs: lit.delayMs, master: Math.max(.01, this.master) });
      return result;
    } finally { this.plain = null; }
  }

  /** Reverse needs to know the wall: with a camera on an output, it is learnt as soon as there is something to see. */
  private learnWallOnce(settings: LiveSettings): void {
    const { element } = this.source;
    if (!this.projects || !settings.reverse.on || settings.source.kind !== 'camera' || this.blackout || !element || element === this.wallTried || !this.tracking.hasImage) return;
    const saved = settings.reverse.wall;
    void this.findWall().then(result => {
      // Corners already saved are kept if they are still about right, or if only their shape could not be made out this time.
      const kept = saved && ('corners' in result ? result.corners.every(([x, y], i) => Math.hypot(x - saved[i][0], y - saved[i][1]) < .03) : result.failed !== 'dim');
      if (!kept) this.onWall?.(result);
    });
  }

  /** The camera's view once the wall has settled, averaged over a few frames, and how long it took to change. Null if the camera sends nothing. */
  private async watch(): Promise<{ brightness: Float32Array; colour: Float32Array | null; delayMs: number } | null> {
    const [w, h] = FIND_SIZE, sum = new Float32Array(w * h), started = performance.now();
    const context = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!, levels: [number, number][] = [];
    let last = -1, count = 0, colour: Float32Array | null = null;
    while (count < 8 && performance.now() - started < 2900 && !this.disposed) {
      const { element, frameId } = this.source;
      if (element && frameId !== last) {
        last = frameId;
        const width = element instanceof HTMLVideoElement ? element.videoWidth : element.width, height = element instanceof HTMLVideoElement ? element.videoHeight : element.height;
        // The same 16:9 crop the tracker takes.
        const cw = Math.min(width, height * 16 / 9), ch = Math.min(height, width * 9 / 16), now = performance.now() - started;
        context.drawImage(element, (width - cw) / 2, (height - ch) / 2, cw, ch, 0, 0, w, h);
        const { data } = context.getImageData(0, 0, w, h), bright = (i: number) => data[i * 4] * .2126 + data[i * 4 + 1] * .7152 + data[i * 4 + 2] * .0722;
        let level = 0;
        for (let i = 0; i < sum.length; i += 7) level += bright(i);
        levels.push([now, level]);
        // A projector, a camera and its automatic exposure all lag behind.
        if (now > 900) {
          for (let i = 0; i < sum.length; i++) sum[i] += bright(i);
          const seen = this.tracking.glimpse();
          if (seen) colour = colour ? colour.map((v, i) => v + seen[i]) : seen;
          count++;
        }
      }
      await new Promise(done => setTimeout(done, 8));
    }
    if (!count) return null;
    const half = (levels[0][1] + levels[levels.length - 1][1]) / 2, rising = levels[levels.length - 1][1] > half;
    const crossed = levels.find(([, level]) => level > half === rising)?.[0] ?? 100;
    return { brightness: sum.map(v => v / count), colour: colour && colour.map(v => v / count), delayMs: Math.min(400, Math.max(20, crossed)) };
  }

  /** Wipes the artwork back to its ground. */
  clear(): void { this.look?.clear(); this.effects?.studio.restartFeedback(); }
  /** Gives the graphics context back at once, for a canvas that will not be used again (Map's Live). */
  loseContext(): void { this.renderer.forceContextLoss(); }

  /** Frame rate and the longest gap between frames since the last call. */
  stats(): { fps: number; worstMs: number; frames: number } {
    const now = performance.now(), seconds = Math.max(1e-3, (now - this.counted.since) / 1000);
    const result = { fps: this.counted.frames / seconds, worstMs: this.counted.worst, frames: this.counted.frames };
    this.counted = { frames: 0, since: now, worst: 0 };
    return result;
  }

  /** People and the still timers as floats, row 0 at the bottom. For the scripted checks. */
  readPeople(): { people: { data: Float32Array; width: number; height: number }; still: { data: Float32Array; width: number; height: number } } {
    const read = (target: THREE.WebGLRenderTarget) => {
      const { width, height } = target;
      if (target.texture.type === THREE.FloatType) { const data = new Float32Array(width * height * 4); this.renderer.readRenderTargetPixels(target, 0, 0, width, height, data); return { data, width, height }; }
      const half = new Uint16Array(width * height * 4); this.renderer.readRenderTargetPixels(target, 0, 0, width, height, half);
      return { data: Float32Array.from(half, THREE.DataUtils.fromHalfFloat), width, height };
    };
    const { people, still } = this.tracking.peopleTargets;
    return { people: read(people), still: read(still) };
  }

  /** Read-only person-finding state: never any picture. */
  peopleDiagnostics(): { status: unknown; ready: boolean; masks: number; delegate: string; roomCaptured: boolean } {
    const t = this.tracking.peopleTargets;
    return { status: this.tracking.peopleStatus, ready: this.tracking.peopleReady, masks: t.masks, delegate: (t.provider as { delegate?: string } | null)?.delegate ?? '', roomCaptured: this.tracking.roomCaptured };
  }

  /** Read-only depth state: never any picture. */
  depthDiagnostics(): { status: unknown; found: number; presence: number } { const { status, found } = this.tracking.depthReport; return { status, found, presence: this.tracking.depthPresence }; }

  signalInteraction(): {energy:number;charge:number;burst:number} | null { return this.look instanceof Signal ? this.look.readGesture() : null; }

  captureRoom(): void { this.tracking.captureRoom(); }
  get roomCaptured(): boolean { return this.tracking.roomCaptured; }

  /** The movement field as floats, row 0 at the bottom. For the scripted checks. */
  readFlow(): { data: Float32Array; width: number; height: number } {
    const [width, height] = FLOW_SIZE, half = new Uint16Array(width * height * 4);
    this.renderer.readRenderTargetPixels(this.tracking.flowTarget, 0, 0, width, height, half);
    return { data: Float32Array.from(half, THREE.DataUtils.fromHalfFloat), width, height };
  }

  dispose(): void {
    if (this.disposed) return;
    this.stop(); this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.flashTarget?.dispose(); this.bodies?.dispose();
    for (const item of [this.final, this.trackingView, this.tracking, this.black, this.scratch]) item.dispose();
    this.shownPicture?.dispose();
    this.limiter?.dispose(); this.limitInput?.dispose(); this.checkImage = null;
    this.peopleView?.dispose();
    this.guard?.step.dispose(); this.guard?.show.dispose(); this.guard?.gate.dispose(); this.guard?.gates.forEach(t => t.dispose()); this.guard?.targets.forEach(t => t.dispose()); this.guard?.frames.forEach(t => t.dispose());
    this.look?.dispose(); this.endFade(); this.endEffects();
    this.passes.dispose(); this.renderer.dispose();
  }

  private resize(): void {
    const height = this.settings.quality === 720 ? 720 : 1080, width = height * 16 / 9;
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.renderer.setSize(width, height, false);
    this.scratch.setSize(width, height);
    this.look?.resize(width, height);
  }
}
