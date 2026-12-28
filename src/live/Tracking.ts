/**
 * Movement tracking: turns camera frames into the textures looks read.
 * Analysis runs only when a new camera frame has arrived.
 */
import * as THREE from 'three';
import type { Passes, Pair } from './passes';
import type { FrameSource, TrackingFeed } from './look';
import { mirrored, usesDepth, usesPeople, type LiveSettings } from './settings';
import { bodySlopeFragment, cameraFragment, flowFragment, lumaFragment, smoothFragment, standInFragment, wallSeenFragment, wallShownFragment } from './tracking-shaders';
import type { Mask, MaskProvider, PeopleStatus } from './MaskProvider';
import type { DepthProvider } from './DepthProvider';
import { Depth } from './Depth';
import { People } from './People';
import { copyFragment } from './people-shaders';
import { BODY_SIZE, BodyField } from './BodyField';
import { pictureToCamera } from './wall';
import { invert } from '../map/homography';
import { SHADOW_SIZE, WallShadow, linear, type WallLevels } from './WallShadow';

export const CAMERA_SIZE = [1280, 720] as const;
export const FLOW_SIZE = [320, 180] as const;
/** The averaged brightness the tracker compares, frame to frame. */
const LUMA_SIZE = [160, 90] as const;
/** Without a new camera frame for this long, movement is dropped: a camera that went away must not keep painting. */
const STALE_MS = 500;
/** Frame ids sent to person finding are offset per source, so a mask from an earlier source is never mistaken for a new one. */
const EPOCH = 1e9;
/** The mask's own jitter, as a share of the slope the tracker reads in Reverse. */
const MASK_NOISE = .006;
/** Dark without anyone in Reverse, so a wandering light stands in for a person. The other looks have a waiting picture of their own. */
const WANDERS = new Set<LiveSettings['look']>(['smoke', 'paint', 'signal', 'strata', 'dust']);
/** What was shown is remembered this often: about once a camera frame. */
const SHOWN_EVERY_MS = 28;
const NOT_STARTED: PeopleStatus = { state: 'loading' };

export class Tracking implements TrackingFeed {
  fresh = false;
  newImage = false;
  newPeople = false;
  /** One texture per source element: three sizes a texture once, and a camera and a file differ. */
  private sourceTexture: THREE.Texture | null = null;
  private readonly frames: Pair;
  private readonly flows: Pair;
  private readonly lumas: Pair;
  /** read: the picture the newest people were found in. write: the one being looked at now. */
  private readonly looked: Pair;
  private readonly keepLooked: THREE.ShaderMaterial;
  private askedFrame = -1;
  private foundMask: Mask | null = null;
  private readonly average: THREE.ShaderMaterial;
  private readonly raw: THREE.WebGLRenderTarget;
  private readonly copy: THREE.ShaderMaterial;
  private readonly measure: THREE.ShaderMaterial;
  private readonly smooth: THREE.ShaderMaterial;
  private readonly zero: THREE.ShaderMaterial;
  /** The space around people, for every look. */
  private readonly field: BodyField;
  private readonly slope: THREE.ShaderMaterial;
  private readonly standIn: THREE.ShaderMaterial;
  private standInTarget: THREE.WebGLRenderTarget | null = null;
  reverse = false;
  private wanders = false;
  /** Reverse, on the wall itself: how the bare wall looks dark and lit, once it has been learnt, and the small pictures compared with it. */
  private levels: WallLevels | null = null;
  private readonly seen: THREE.WebGLRenderTarget;
  private readonly shown: THREE.WebGLRenderTarget;
  private readonly seeing: THREE.ShaderMaterial;
  private readonly showing: THREE.ShaderMaterial;
  private shownAt = 0;
  private view = '';
  private fieldMasks = 0;
  private fieldPresence = -1;
  private maskFrame = 0;
  private maskAt = 0;
  private element: FrameSource['element'] = null;
  private frameId = -1;
  private primed = false;
  private moving = false;
  private lastFrameAt = 0;
  private readonly peopleStage: People;
  private providerElement: FrameSource['element'] = null;
  private provider: MaskProvider | null = null;
  private providerKind = '';
  private epoch = 0;
  /** Counts restarts after a stalled camera, so people settle again. */
  private restarts = 0;
  /** Seconds of capped display time, for the slow memory. */
  private clock = 0;

  /** Made when a look first wants depth, and kept: looks come and go, the helper does not. */
  private depthStage: Depth | null = null;
  private depthProvider: DepthProvider | null = null;
  private depthFrame = -1;
  private depthMasks = -1;

  constructor(private readonly passes: Passes, private readonly makeProvider?: () => MaskProvider, private readonly makeDepth?: () => DepthProvider) {
    this.frames = passes.pair(...CAMERA_SIZE);
    this.looked = passes.pair(...CAMERA_SIZE);
    this.keepLooked = passes.material(copyFragment, { uImage: { value: null } });
    this.flows = passes.pair(...FLOW_SIZE);
    this.lumas = passes.pair(...LUMA_SIZE);
    this.average = passes.material(lumaFragment, { uImage: { value: null } });
    this.raw = passes.target(...FLOW_SIZE);
    this.copy = passes.material(cameraFragment, { uImage: { value: null }, uMirror: { value: 1 }, uWarp: { value: new THREE.Matrix3() }, uCrop: { value: new THREE.Vector2(1, 1) } });
    this.measure = passes.material(flowFragment, { uNow: { value: null }, uBefore: { value: null }, uNoise: { value: 0 }, uSensitivity: { value: 1 }, uShare: { value: 1 }, uBox: { value: new THREE.Vector4(0, 1, 0, 1) } });
    this.smooth = passes.material(smoothFragment, { uOld: { value: null }, uNew: { value: this.raw.texture } });
    this.zero = passes.material('void main(){gl_FragColor=vec4(0.);}', {});
    this.field = new BodyField(passes);
    this.slope = passes.material(bodySlopeFragment, { uBody: { value: this.field.texture } });
    this.standIn = passes.material(standInFragment, { uBody: { value: this.field.texture } });
    this.peopleStage = new People(passes, FLOW_SIZE, LUMA_SIZE);
    const cell = () => ({ value: new THREE.Vector2(1 / SHADOW_SIZE[0], 1 / SHADOW_SIZE[1]) });
    this.seen = byteTarget(); this.shown = byteTarget();
    this.seeing = passes.material(wallSeenFragment, { uImage: { value: null }, uCrop: this.copy.uniforms.uCrop, uCell: cell() });
    this.showing = passes.material(wallShownFragment, { uImage: { value: null }, uToPicture: { value: new THREE.Matrix3() }, uCell: cell() });
    this.reset();
  }

  get people(): THREE.Texture { return this.peopleStage.people; }
  get depth(): THREE.Texture { return this.depthStage?.texture ?? this.field.texture; }
  get depthPresence(): number { return this.depthStage?.presence ?? 0; }
  /** For the scripted checks and diagnostics. */
  get depthReport() { return { status: this.depthProvider?.status ?? null, found: this.depthStage?.found ?? 0, target: this.depthStage?.target ?? null }; }
  get still(): THREE.Texture { return this.peopleStage.still; }
  get peopleReady(): boolean { return this.provider !== null && this.peopleStage.ready; }
  get peopleStatus(): PeopleStatus { return this.provider?.status ?? NOT_STARTED; }
  get roomCaptured(): boolean { return this.peopleStage.roomCaptured; }
  /** For the scripted checks and diagnostics: the textures as targets, and how many masks were used. */
  get peopleTargets() { return { people: this.peopleStage.peopleTarget, still: this.peopleStage.stillTarget, masks: this.peopleStage.masks, provider: this.provider }; }
  captureRoom(): void { this.peopleStage.captureRoom(); }

  get camera(): THREE.Texture { return this.reverse && this.standInTarget ? this.standInTarget.texture : this.frames.read.texture; }
  get found(): THREE.Texture { return this.reverse ? this.camera : this.looked.read.texture; }
  /** What the camera really sees, for the operator's setup views. */
  get picture(): THREE.Texture { return this.frames.read.texture; }
  get body(): THREE.Texture { return this.wanders ? this.field.inhabited : this.field.texture; }
  /** Where the picture is cut away in Reverse. */
  get shadow(): THREE.Texture { return this.field.shadow; }
  get hasImage(): boolean { return this.frameId >= 0; }
  get flow(): THREE.Texture { return this.flows.read.texture; }
  get flowTarget(): THREE.WebGLRenderTarget { return this.flows.read; }
  /** How the source is cropped to 16:9, so a mask made from the raw source lines up with `camera`. */
  get crop(): THREE.Vector2 { return this.copy.uniforms.uCrop.value as THREE.Vector2; }

  /** The camera as it is, neither lined up nor mirrored, for setting the wall's corners by hand. */
  drawRaw(target: THREE.WebGLRenderTarget): void {
    const u = this.copy.uniforms;
    if (!u.uImage.value || !this.hasImage) { this.passes.draw(this.zero, target); return; }
    const warp = u.uWarp.value as THREE.Matrix3, kept = warp.clone(), mirror = u.uMirror.value;
    warp.identity(); u.uMirror.value = 0;
    this.passes.draw(this.copy, target);
    warp.copy(kept); u.uMirror.value = mirror;
  }

  /** Whether the bare wall has been learnt with the camera in use. */
  get knowsWall(): boolean { return this.levels !== null; }
  learnWall(levels: WallLevels): void { this.levels = levels; this.providerKind = ''; }
  /** One look at the camera for learning the wall, as linear RGB. Null before its first frame. Waits for the GPU: for setting up only. */
  glimpse(): Float32Array | null {
    if (!this.sourceTexture || !this.hasImage) return null;
    this.sourceTexture.needsUpdate = true; this.drawSeen();
    const pixels = new Uint8Array(SHADOW_SIZE[0] * SHADOW_SIZE[1] * 4);
    this.passes.renderer.readRenderTargetPixels(this.seen, 0, 0, ...SHADOW_SIZE, pixels);
    return linear(pixels);
  }
  private drawSeen(): void { this.seeing.uniforms.uImage.value = this.sourceTexture; this.passes.draw(this.seeing, this.seen); }

  /** After a frame is drawn: remembers what is on the wall now, under this Master level. `picture` gives it, only when it is wanted. */
  remember(picture: () => THREE.Texture, master: number): void {
    const { provider } = this, now = performance.now();
    if (!(provider instanceof WallShadow) || now - this.shownAt < SHOWN_EVERY_MS) return;
    this.shownAt = now;
    this.showing.uniforms.uImage.value = picture(); this.passes.draw(this.showing, this.shown);
    this.read(this.shown, pixels => provider.show(pixels, now, master));
  }
  private read(target: THREE.WebGLRenderTarget, use: (pixels: Uint8Array) => void): void {
    const pixels = new Uint8Array(SHADOW_SIZE[0] * SHADOW_SIZE[1] * 4);
    this.passes.renderer.readRenderTargetPixelsAsync(target, 0, 0, ...SHADOW_SIZE, pixels).then(() => use(pixels)).catch(() => {});
  }

  /** One display frame: movement from new camera frames, and people when the look wants them. `step` is the capped time step. */
  update(source: FrameSource, settings: LiveSettings, step = 0): void {
    this.reverse = settings.reverse.on; this.newPeople = false;
    this.wanders = this.reverse && WANDERS.has(settings.look);
    const view = JSON.stringify([this.reverse, mirrored(settings), this.reverse && settings.reverse.wall]);
    if (view !== this.view) {
      // The camera now lands somewhere else in the picture: nothing found before it lines up with what comes next.
      this.view = view;
      const h = this.reverse ? pictureToCamera(settings.reverse.wall) : null, warp = this.copy.uniforms.uWarp.value as THREE.Matrix3;
      if (h) warp.set(...h); else warp.identity();
      const back = h && invert(h);
      if (back) (this.showing.uniforms.uToPicture.value as THREE.Matrix3).set(...back);
      this.primed = false; this.stillFlow(); this.field.reset(); this.depthStage?.reset();
    }
    if (this.levels && this.providerElement !== source.element) this.levels = null;
    const wall = this.reverse && settings.reverse.wall && settings.source.kind === 'camera' ? this.levels : null;
    const kind = usesPeople(settings) ? settings.source.kind + (wall ? ':wall' : '') : '';
    // A new kind of source or a different source element starts person finding afresh. Another look does not: the people are still there.
    if (kind !== this.providerKind || (this.provider && this.providerElement !== source.element)) {
      this.provider?.dispose();
      this.provider = null;
      this.peopleStage.reset(); this.field.reset();
      this.providerKind = kind;
      if (kind && this.makeProvider) {
        try { this.provider = wall ? new WallShadow(wall) : this.makeProvider(); }
        catch (error) { this.provider = new FailedProvider(error); }
      }
    }
    this.providerElement = source.element;
    const before = this.frameId, restartsBefore = this.restarts;
    this.analyse(source, settings);
    this.followPeopleFrame(settings, step, before, restartsBefore);
    this.stepDepth(settings, step);
  }

  /** How near things are, after people: their outline keeps its edges. Its own provider, so trouble with either leaves the other alone. */
  private stepDepth(settings: LiveSettings, step: number): void {
    if (!usesDepth(settings)) return;
    if (!this.depthStage) { this.depthStage = new Depth(this.passes); try { this.depthProvider = this.makeDepth?.() ?? null; } catch { this.depthProvider = null; } }
    // Lined up with the wall, the camera sees the picture itself, and depth would be read out of the artwork.
    const provider = this.reverse && settings.reverse.wall ? null : this.depthProvider, { masks } = this.peopleStage;
    if (provider && this.element && this.frameId >= 0 && this.frameId !== this.depthFrame) { this.depthFrame = this.frameId; provider.submit(this.element, this.epoch * EPOCH + this.frameId); }
    this.depthStage.update(step, provider, this.epoch * EPOCH, { people: this.people, body: this.field.texture, mirror: mirrored(settings), warp: this.copy.uniforms.uWarp.value as THREE.Matrix3, changed: masks !== this.depthMasks || this.peopleStage.presence < 1 });
    this.depthMasks = masks;
  }

  private followPeopleFrame(settings: LiveSettings, step: number, before: number, restartsBefore: number): void {
    if (!this.provider) return;
    this.clock += step;
    const newFrame = this.frameId !== before && this.frameId >= 0;
    // Person finding must never stop Live: if it throws, it is marked failed and Live carries on without it.
    try {
      const { provider } = this, id = this.epoch * EPOCH + this.frameId;
      this.pairFound(provider);
      if (provider instanceof WallShadow) {
        const now = performance.now();
        if (newFrame && this.element) { this.drawSeen(); this.read(this.seen, pixels => provider.see(pixels, id, now)); }
      } else if (this.element && this.frameId >= 0 && id !== this.askedFrame && (newFrame || (settings.look === 'signal' && settings.signal.ink > 0)) && provider.submit(this.element, id) !== false) {
        // The black and white body needs people as often as it can get them, so there a frame is offered until it is taken. It costs
        // about a sixth of the frame rate, so other looks wait for the camera's next frame.
        this.askedFrame = id;
        this.keepLooked.uniforms.uImage.value = this.frames.read.texture; this.passes.draw(this.keepLooked, this.looked.write);
        this.pairFound(provider);
      }
      this.peopleStage.update(step, { camera: this.camera, flow: this.flow, luma: this.lumas.read.texture, crop: this.crop, warp: this.copy.uniforms.uWarp.value as THREE.Matrix3, fresh: newFrame && this.primed,
        seconds: this.clock, restarted: this.restarts !== restartsBefore }, this.provider, this.epoch * EPOCH, settings);
      this.followPeople(settings, step);
    } catch (error) {
      this.provider.dispose(); this.provider = new FailedProvider(error);
    }
  }

  /** A new answer belongs to the picture last handed over. Called before the next one is, so it cannot be drawn over first. */
  private pairFound(provider: MaskProvider): void {
    const mask = provider.latest();
    if (mask && mask !== this.foundMask) { this.foundMask = mask; this.looked.swap(); }
  }

  /** After people: the space around them, and in Reverse the movement and the stand-in camera made from it. */
  private followPeople(settings: LiveSettings, step: number): void {
    const { masks, presence } = this.peopleStage, now = performance.now();
    if (masks !== this.fieldMasks || presence !== this.fieldPresence) {
      const newMask = masks !== this.fieldMasks;
      this.fieldMasks = masks; this.fieldPresence = presence;
      this.field.update(this.people); this.newPeople = newMask;
      if (this.reverse) {
        this.standInTarget ??= this.passes.target(BODY_SIZE[0], BODY_SIZE[1]);
        this.passes.draw(this.standIn, this.standInTarget);
      }
      if (this.reverse && newMask) {
        this.passes.draw(this.slope, this.lumas.write); this.lumas.swap();
        // Looks read movement per camera frame; masks come less often.
        const frames = Math.max(1, this.frameId - this.maskFrame), stale = now - this.maskAt > STALE_MS;
        this.maskFrame = this.frameId; this.maskAt = now;
        if (stale) this.passes.draw(this.slope, this.lumas.write);
        this.measureFlow(settings, MASK_NOISE, 1 / Math.min(4, frames));
      }
    }
    if (this.reverse) {
      this.field.stepShadow(step, this.flow, this.levels ? this.levels.delayMs / 33 + 1 : 0);
      if (this.wanders) this.field.stepWander(this.clock, step);
      if (this.moving && now - this.maskAt > STALE_MS) this.stillFlow();
    }
  }

  private measureFlow(settings: LiveSettings, noise: number, share: number): void {
    const u = this.measure.uniforms, box = settings.box;
    u.uNow.value = this.lumas.read.texture; u.uBefore.value = this.lumas.write.texture;
    u.uNoise.value = noise; u.uSensitivity.value = settings.sensitivity; u.uShare.value = share;
    (u.uBox.value as THREE.Vector4).set(box.left, box.right, box.bottom, box.top);
    this.passes.draw(this.measure, this.raw);
    this.smooth.uniforms.uOld.value = this.flows.read.texture;
    this.passes.draw(this.smooth, this.flows.write);
    this.flows.swap();
    this.fresh = true; this.moving = true;
  }

  private analyse(source: FrameSource, settings: LiveSettings): void {
    this.fresh = false;
    this.newImage = false;
    const element = source.element, now = performance.now();
    const ready = element && !(element instanceof HTMLVideoElement && (element.readyState < 2 || !element.videoWidth));
    if (!ready || element !== this.element) {
      // No camera, or a different one: the last frame and its movement no longer mean anything.
      if (this.primed || this.moving) this.reset();
      // People from the old source never carry over.
      if ((ready ? element : null) !== this.element) { this.epoch++; this.peopleStage.reset(); this.field.reset(); this.depthStage?.reset(); }
      this.element = ready ? element : null;
      this.frameId = -1;
      this.sourceTexture?.dispose();
      this.sourceTexture = null;
      if (!ready) return;
      // A video needs VideoTexture: a plain texture would be sized from the element's (empty) width attribute.
      const texture = element instanceof HTMLVideoElement ? new THREE.VideoTexture(element) : new THREE.CanvasTexture(element);
      texture.colorSpace = THREE.NoColorSpace; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
      this.sourceTexture = texture; this.copy.uniforms.uImage.value = texture;
    }
    if (source.frameId === this.frameId) {
      if (this.moving && !this.reverse && now - this.lastFrameAt > STALE_MS) this.stillFlow();
      return;
    }
    // After a gap (sleep, a stalled camera, a dragged window) the last frame is too old to compare with:
    // the difference would read as movement everywhere. Start again from this frame.
    if (this.primed && now - this.lastFrameAt > STALE_MS) { this.stillFlow(); this.primed = false; this.restarts++; }
    this.frameId = source.frameId; this.lastFrameAt = now;
    const width = element instanceof HTMLVideoElement ? element.videoWidth : element.width, height = element instanceof HTMLVideoElement ? element.videoHeight : element.height;
    const aspect = width / height, wide = 16 / 9;
    (this.copy.uniforms.uCrop.value as THREE.Vector2).set(Math.min(1, wide / aspect), Math.min(1, aspect / wide));
    this.copy.uniforms.uMirror.value = mirrored(settings) ? 1 : 0;
    this.sourceTexture!.needsUpdate = true;
    this.passes.draw(this.copy, this.frames.write);
    this.frames.swap();
    this.newImage = true;
    if (this.reverse) { this.primed = true; return; }
    this.average.uniforms.uImage.value = this.frames.read.texture;
    this.passes.draw(this.average, this.lumas.write);
    this.lumas.swap();
    if (!this.primed) {
      // The first frame has nothing to compare with: hold it as its own "before".
      this.passes.draw(this.average, this.lumas.write);
      this.primed = true;
      return;
    }
    this.measureFlow(settings, settings.noiseFloor, 1);
  }

  dispose(): void {
    this.sourceTexture?.dispose();
    this.provider?.dispose(); this.provider = null;
    this.depthProvider?.dispose(); this.depthStage?.dispose();
    this.peopleStage.dispose(); this.standInTarget?.dispose();
    for (const item of [this.frames, this.looked, this.keepLooked, this.flows, this.lumas, this.average, this.raw, this.copy, this.measure, this.smooth, this.zero, this.field, this.slope, this.standIn, this.seen, this.shown, this.seeing, this.showing]) item.dispose();
  }

  private stillFlow(): void {
    this.passes.draw(this.zero, this.flows.read); this.passes.draw(this.zero, this.flows.write);
    this.moving = false;
  }

  private reset(): void {
    this.stillFlow();
    this.passes.draw(this.zero, this.frames.read); this.passes.draw(this.zero, this.frames.write);
    this.primed = false;
  }
}

function byteTarget(): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(...SHADOW_SIZE, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
  target.texture.colorSpace = THREE.NoColorSpace;
  return target;
}

/** Stands in for person finding that could not start or broke: says why, and finds nobody. */
class FailedProvider implements MaskProvider {
  readonly status: PeopleStatus;
  readonly ready = false;
  constructor(error: unknown) { this.status = { state: 'failed', reason: (error as Error)?.message ?? String(error) }; }
  submit(): void {}
  latest(): null { return null; }
  dispose(): void {}
}
