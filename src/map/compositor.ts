/**
 * The Map compositor: plays every instrument source with its own StudioRenderer (the stage 0 route) and draws the
 * stage on the graphics card (stage 4, see gpu.ts): each shape's picture through its placement (Fit, Pin in
 * perspective, Across group or stage), cut by its coverage, with its look and border, then the overlays, then the
 * stage corners. Used by the output window, and by the operator screen while the output is closed.
 *
 * The rules (sizing, clock, governor, fades, placement) are in playout.ts and placement.ts and tested there.
 */
import { glided } from '../core/glide';
import { advanceOrbitalClock, needsClock, type OrbitalClock } from '../core/orbital';
import { StudioRenderer } from '../rendering/StudioRenderer';
import { ProgramsCompiling } from '../rendering/program-gate';
import type { Project } from '../shared/types';
import { drawCommands, ringPx, shownOnWall, stageCommands, type DrawOptions } from './draw';
import { borderColour, fadeKey } from './edge';
import { advancePhase, blendAlphas, phaseLoopSeconds, sourceLoopSeconds, drawsThisFrame, fadeAlpha, frameCost, FrameTally, freezeLeaving, glideNow, governorStep, initialGovernor, GOVERNOR_SCALES, inStartOrder, meridianFirst, meridianQuality, meridianReduction, needsPrepare, RANK, rendererToEvict, shouldFade, type Governor, type Glide, type Playing } from './playout';
import { isEvolving } from '../core/playback';
import { LIVE_SOURCE_ID, SPEED_RANGE, STAGE_SIZE, usesLive, type FollowOutline, type Group, type Point, type Shape } from './show';
import type { BlendKind } from '../perform/types';
import { CarriedPace, CarriedTempo, performClock, type PerformDraw } from '../perform/wall-values';
import type { Scene } from './scenes';
import { LiveSlot, LIVE_ASPECT } from './liveSlot';
import { VideoSlot } from './videoSlot';
import { isVideoId, type VideoSource } from './show';
import type { LiveSettings } from '../live/settings';
import { flatten, ringBounds } from './outline';
import { IDENTITY, invert, multiply, quadToQuad, apply, type H3 } from './homography';
import { coverCrop, landing, landingAspect, sourceSizeFor, type Landing } from './placement';
import { Gpu, heldInverse, type ShapeDraw, type Texture, FLASH_PROBE } from './gpu';
import { FlashLimiter, type FlashCorrection } from './flash-limiter';
import { chaseHead, chaseOffsets, insetOutline, onlySurfaceDiffers, outlinePolygon, staggerDelays, withSurface } from './wild';
import { FrameHistory } from './frameHistory';
import { Modulator, tempoPhase, withParams, type Modulated } from './modulate';
import type { Link } from '../react/links';
import type { Signals } from '../react/signals';
import { StructureHold } from '../meridian/structure-hold';
import { guardBeforeCompositions, underOutputGuard, wallGuardPolicy, type WallGuardPolicy } from '../meridian/wall-guard';
import { LIMITER, limiterScales, stepLimiterFade } from '../meridian/wall-limiter';
import { borderPicture, borderRunPicture, coveragePicture, flatPatternPicture, outlinePath, patternPicture, type Box } from './coverage';
import type { MidimixStatus } from '../morphogen/midimix-mode';

/** What the compositor needs of a show: its shapes and groups, and each source's speed. Works for a stored show or the wall's. */
export interface PlayShow { shapes: Shape[]; sources: { id: string; speed: number; tempoSync?: number | null; followOutline?: FollowOutline | null }[]; groups: Group[]; links?: Link[];
  /** Live in Map: the wall is told whether the show uses Live; the operator screen has the scenes to work it out. */
  usesLive?: boolean; scenes?: Scene[];
  /** The show holds a guarded Meridian layer: told to the wall with the show, before its compositions arrive. */
  guardWall?: boolean;
  /** Stage 6: the videos shapes play. */
  videos?: VideoSource[] }

/**
 * Most instruments that play at once. Chromium caps live WebGL contexts per page; past the cap it silently kills the
 * oldest, so Map stays well under it. A source over the limit plays its shape's colour, and the operator is told why.
 */
export const MAX_LIVE_INSTRUMENTS = 24;
/** After its graphics context is lost, a source waits this long before it is started again. */
const RESTART_AFTER_MS = 5000;
/** A lost source context that comes back within this long carries on in place, where it was; otherwise it is restarted. */
const RESTORE_WAIT_MS = 2000;

// ---- Perform ----
/** How one shape takes its new look when a launch lands. */
export type ShapeBlend = { kind: BlendKind; durationMs: number };
/** Most sources kept ready beside the ones playing: Perform's renderer budget (8 playing, 8 armed, 1 leaving the ceiling). */
export const MAX_ARMED = 8;
/** While the wall settles after a show, the most one frame moves the fades on (seconds). */
const SETTLING_STEP_S = 0.05;

/** One instrument source on this stage. */
interface Slot {
  canvas: HTMLCanvasElement;
  /** Newer settings that can follow sound, arrived while `pending` was being prepared: used when it is ready. */
  latest?: Project | null;
  renderer: StudioRenderer | null;
  /** The composition being drawn, once prepared; the one being prepared, if any. */
  project: Project | null;
  pending: Project | null;
  phase: number;
  orbitalClock: OrbitalClock;
  /** The last drawn picture, on the stage's graphics card: it holds while frames are skipped or frozen. */
  texture: Texture | null;
  failed: string | null;
  /** A composition that could not be prepared is not tried again every frame; a new composition is. */
  failedProject: Project | null;
  /** An applied draft that could not start: `project` and its picture play on in its place until the studio sends the old look back. */
  keptOver?: Project | null;
  prepares: number;
  /** The composition last drawn. A source kept ready is drawn once for its composition, then waits. */
  shown: Project | null;
  /** Why it has a renderer (RANK), as of the last frame. */
  rank: number;
  /** Perform: when something last wanted it, so the look unused for longest is the first to give way. */
  lastUsed: number;
  /** Perform: nothing wants it now, but it stays ready in case the set comes back to it. */
  keptWarm: boolean;
  /** Perform: last wanted by a running show, rather than by Map. */
  showLook: boolean;
  /** Show time since this source last drew. It stands still under Freeze, so the Conductor does. */
  performanceDt: number;
  /** Its graphics context is lost and may come back: the shape holds its last picture, and the instrument keeps its place. */
  lost: boolean;
  /** Back from a lost context: its composition is being prepared again before it draws. */
  restoring: boolean;
  /** If the context has not come back by then, the source is let go and started again later. */
  lostTimer: number;
}

/** A shape's crossfade from what it played before to what it plays now. start is set once the new content is ready. */
interface Fade {
  from: Texture | string; start: number | null; duration: number;
  /** Perform: the launch's blend. Missing for Map's own crossfade. */
  kind?: BlendKind;
  /** Perform: the source it leaves, while that still plays: its moving picture is used instead of `from`, the copy. */
  fromSource?: string | null;
  /** Perform: `from` is a video's or Live's picture of this shape (width over height): it covers the place, cropped. */
  fromAspect?: number;
  /** Perform: `from` is a held mix with its own place on the stage (stage pixels to the picture). */
  fromInv?: H3;
  /**
   * Perform: the border the shape had when the blend began, at the strength it then showed. `same`: it is the border
   * the shape still has, so it stays. Otherwise `from` is the old border's picture (and its run), kept to fade out.
   */
  border?: { same: boolean; from: Texture | null; alpha: number; run: { texture: Texture; shape: Shape } | null };
}
const CHANGE_FADE_MS = 400;
/** Stagger: how many sources may keep a second of history at once (about 28 to 64 MB of graphics memory each). */
const MAX_HISTORIES = 4;

/** The pictures a shape reuses until it changes. */
interface Pictures {
  shape: Shape;
  geometry: string; path: Path2D; box: Box;
  coverageKey: string; coverage: Texture | null;
  decorKey: string; decor: Texture | null; borderColour: string;
  runKey: string; run: Texture | null;
  ownKey: string; own: Texture | null; ownFor: { shape: Shape; pinned: boolean; w: number; h: number } | null;
}

export interface SwapResult { id: string; revision: number; result: 'started' | 'failed' | 'lost' }
export interface CompositorStats {
  /** New pictures a second: at the last governor level that is every other frame. */
  fps: number;
  /** Refreshes the display missed in the last second, and whether the wall flash limiter dimmed the picture in it. */
  dropped: number;
  dimmed: boolean;
  /** Governor level: 0 full size; 1 and 2 drawn smaller; 3 also every other frame. */
  level: number;
  /** Sources whose composition could not be prepared, with the reason. */
  failing: { id: string; reason: string; /** The composition itself failed, not a limit or a restart. */ failed?: boolean }[];
  /** How many times each source has been prepared (for checks: editing one shape must not re-prepare another). */
  prepares: Record<string, number>;
  /** How many coverage pictures have been made (for checks: they are made when a shape changes, not every frame). */
  edgeBuilds: number;
  /** The stage's own graphics context was lost and is waiting to come back: the wall is black meanwhile. */
  contextLost: boolean;
  /** Live in Map: whether the show's Live runs (null: none, camera off). */
  live?: { running: boolean; state: string; midimix?: MidimixStatus | null; limiter?: { limiting: boolean; error: string | null } | null } | null;
  /** Stage 6: each video playing, by id: its state, and the beats a tempo loop plays as. */
  videos?: Record<string, { state: string; playsAs: number | null }>;
  linked?: Record<string, number>;
  /** How many times a playing effect took new settings without being prepared again (for checks). */
  adjusted?: number;
  /** How many applied drafts have crossfaded on to the wall (for checks). */
  crossfades?: number;
  /** What became of each applied draft, once each: it started, it failed (the old look still plays), or its renderer was lost first. */
  swapResults?: SwapResult[];
  staggered?: number;
  delayed?: number;
  /** Perform: the armed sources that are ready to land, and (once, as they happen) the launches that landed. */
  armed?: string[];
  landed?: { launchId: string; zones: number[] }[];
  /** Perform: the source each zone draws now, or null where it draws black. The studio believes it over its own bookkeeping. */
  drawing?: (string | null)[];
  /** Wall Flash Guard, for a show with Meridian: what it is doing and what it costs. */
  /** For the scripted checks: each Meridian source's Conductor and moves. */
  meridian?: Record<string, { status: string; beats: number; wave: number; frames: number; drops: number; holds: number; linkedSeed: boolean; phase: number }>;
  /** The basic wall flash limiter (any show, while the Output guard is on): whether it runs, its correction now, and the lowest since a check last set it. */
  wallLimiter?: { on: boolean; gain: number; redScale: number; lowestGain: number; lowestRedScale: number };
  flashGuard?: { failed: string | null; on: boolean; warn: boolean; limiting: boolean; area: number; cpuMs: number } | null;
  /** Meridian's quality governor on this wall: whether it is giving up bloom, tearing or small marks, and how far (0 to 3). */
  meridianQuality?: { reduced: boolean; level: number } | null;
  /** For the soak and the scripted checks: per-layer Meridian records held across all sources. */
  meridianRecords?: number;
  /** The compositor's own work per drawn frame on the CPU, in ms, smoothed. */
  cpuMs?: number;
  /** Since the wall started: graphics contexts lost (the stage's and the instruments'), and instruments started again from scratch. */
  contextLosses?: number;
  restarts?: number;
}

/** Runs each frame for each source, so it allocates nothing. */
const hasMeridian = (project: Project): boolean => { for (let i = 0; i < project.layers.length; i++) if (project.layers[i].kind === 'meridian') return true; return false; };
const kindsOf = (project: Project | null | undefined) => project ? project.layers.map(l => l.kind).join(',') : '';
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const opaque = (hex: string): [number, number, number, number] => [...rgb(hex), 1];
const BLACK: { kind: 'colour'; rgba: [number, number, number, number] } = { kind: 'colour', rgba: [0, 0, 0, 1] };
const NOTHING: { kind: 'colour'; rgba: [number, number, number, number] } = { kind: 'colour', rgba: [0, 0, 0, 0] };
const STAGE_RECT: Point[] = [{ x: 0, y: 0 }, { x: STAGE_SIZE.width, y: 0 }, { x: STAGE_SIZE.width, y: STAGE_SIZE.height }, { x: 0, y: STAGE_SIZE.height }];
/** The landing's inverse: stage pixels to the picture's square. A landing too flat to invert lands nowhere. */
const inverseOf = (l: Landing): H3 => invert(l.h) ?? [0, 0, -1, 0, 0, -1, 0, 0, 1];
/** A box's own square: Fit's grid pattern is drawn over the box, whatever the zoom. */
const boxInverse = (b: Box): H3 => invert([b.w || 1, 0, b.x, 0, b.h || 1, b.y, 0, 0, 1]) ?? IDENTITY;

export class MapCompositor {
  readonly canvas: HTMLCanvasElement;
  private readonly gpu: Gpu;
  private show: PlayShow = { shapes: [], sources: [], groups: [] };
  private projects = new Map<string, Project>();
  private options: DrawOptions = { blackout: false, testGrid: false, identifyId: null, crosshair: null, selectedId: null, selectedIndex: null, outlinesOnly: false, invalidIds: [], marks: null };
  private corners: H3 = IDENTITY;
  private frozen = false;
  private readonly slots = new Map<string, Slot>();
  private readonly playing = new Map<string, Playing>();
  private readonly fades = new Map<string, Fade>();
  private readonly pictures = new Map<string, Pictures>();
  private readonly glides = new Map<string, Glide>();
  private readonly modulator = new Modulator();
  private signals: Signals = {};
  /** What is drawn this frame: the show with its links applied. */
  private flashLimiter = new FlashLimiter();
  /** Scripted checks only: false switches off the basic wall flash limiter, to film an unlimited baseline. */
  private wallLimiterOn = true;
  /** The lowest output gain and red scale the basic limiter has applied since a check last set it, for the scripted checks. */
  private wallLowest: FlashCorrection = { gain: 1, redScale: 1 };
  private flashCorrection: FlashCorrection = { gain: 1, redScale: 1 };
  private drawn: Modulated<PlayShow> = { show: this.show, opacity: new Map(), speed: new Map(), params: new Map() };
  /** The overlay (test grid, names, identify, crosshair, selection), drawn in 2D when it changes. */
  private overlay: { key: string; canvas: OffscreenCanvas; texture: Texture | null; empty: boolean } | null = null;
  /** Sources whose graphics context was lost, and when they may start again. */
  private readonly restartAt = new Map<string, number>();
  /** Sources over MAX_LIVE_INSTRUMENTS this frame: they play their colour. */
  private readonly overLimit = new Set<string>();
  private governor: Governor = initialGovernor();
  private last: number | null = null;
  /** Whether the last frame was playing (drawn, or skipped by Map's every-other-frame step): Meridian's governor is timed by these. */
  private playedLast = false;
  private contextLosses = 0;
  /** A cost probe is drawing frames back to back: their intervals say nothing about the display, so no governor hears them. */
  private probing = false;
  private restarts = 0;
  private workMs = 0;
  private frameIndex = 0;
  private readonly tally = new FrameTally();
  private edgeBuilds = 0;
  private disposed = false;
  private lost = false;
  /** Something changed since the stage was last drawn: the show, the overlays, Freeze, or an instrument became ready. */
  private dirty = true;
  private optionsKey = '';
  /** Fades run on their own clock, which stands still while frozen, so Freeze holds a fade where it is. */
  private fadeClock = 0;
  private drawnShapes = new Set<string>();
  private overlayFor: { show: PlayShow; options: string } | null = null;
  // ---- Perform: all empty or null while no show runs, and then nothing here changes what Map draws. ----
  /** The sources kept ready, most urgent first. */
  private armed: string[] = [];
  private perform: PerformDraw | null = null;
  /** A source leaving through a blend keeps the speed and bar it had when its zone moved on. */
  private readonly leaving = new Map<string, { speed: number; offset: number }>();
  /** After a show: a loop locked to the tempo that is still playing keeps its speed and bar until its next loop boundary. */
  private readonly carried = new CarriedPace();
  /** A locked video's tempo after a show ends, to its next loop boundary, and the last tempo the show sent. */
  private readonly carriedTempo = new CarriedTempo();
  private showBpm: number | undefined;
  /** After a show: master, brightness and hue go back to plain over a short time, from where they were. */
  private easing: { from: PerformDraw; start: number; duration: number } | null = null;
  /**
   * From the moment Perform hands the wall back until its fades are done, a stalled frame (Map's looks all starting
   * at once) moves the fades only a little, so the wall comes up over its fade and never in one late step.
   */
  private settling = false;
  private readonly structureHold = new StructureHold();
  /** What the show's Meridian layers ask for, and what the wall does about it: nothing while the Output guard is off. */
  private guardAsked: WallGuardPolicy = wallGuardPolicy([]);
  private guardPolicy: WallGuardPolicy = this.guardAsked;
  private guardCost = 0;
  private limiterAt: number | null = null;
  /** The guard was switched off while limiting: how far the limit has eased away, 0 to 1. Null when it is not easing. */
  private limiterFade: number | null = null;
  private limitingUntil = 0;
  private limiterHolds = { light: 1, red: 1 };
  /** When the flash guard last stepped; null while it is off. */
  private guardClock: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = STAGE_SIZE.width;
    canvas.height = STAGE_SIZE.height;
    this.canvas = canvas;
    this.gpu = new Gpu(canvas);
    // A lost context blanks the wall until Chromium gives it back; then every picture is made again.
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.lost = true; this.contextLosses++; for (const id of [...this.swaps.keys()]) this.settleSwap(id, 'lost'); this.live?.dispose(); this.live = null; this.liveTexture = null; for (const v of this.videoSlots.values()) v.dispose(); this.videoSlots.clear(); this.videoTextures.clear(); this.carried.clear(); this.carriedTempo.clear(); });
    canvas.addEventListener('webglcontextrestored', () => {
      this.gpu.setUp();
      this.pictures.clear(); this.overlay = null; this.histories.clear();
      for (const slot of this.slots.values()) slot.texture = null;
      // The old pictures were on the lost card: those fades end, and the shapes show what they play now.
      for (const [id, fade] of [...this.fades]) { if (fade.border && !fade.border.same) fade.border = undefined; if (typeof fade.from !== 'string') this.fades.delete(id); }
      this.lost = false; this.dirty = true; this.limiterAt = null;
      if (this.guardPolicy.on) this.primeLimiter();
      this.updateLive();
      this.updateVideos();
    });
  }

  /** The shapes and sources to play, and the compositions the stage has for them (by source id). */
  /**
   * fade: a number is a scene switch's fade time; otherwise a change of content crossfades in 0.4 s. A map is
   * Perform's launch landing: each shape in it takes its new look with its own blend, and the others change as ever.
   * handover: Perform gives the wall back to Map. Every change is a fade of `fade` ms from what the show left on the
   * wall, and a shape whose look is not ready stays black until it is, then fades in: its flat fill is never shown.
   */
  setShow(show: PlayShow, projects: ReadonlyMap<string, Project>, fade?: number | ReadonlyMap<string, ShapeBlend>, handover = false): void {
    const before = this.show;
    const fadeMs = typeof fade === 'number' ? fade : undefined;
    const blends = fade !== undefined && typeof fade !== 'number' ? fade : null;
    const duration = fadeMs ?? CHANGE_FADE_MS;
    // A shape that changes in the middle of a fade or a blend starts from the mix on the wall, held before anything changes.
    if (handover) this.settling = true;
    const blendFor = (id: string): ShapeBlend | undefined => blends?.get(id) ?? (handover ? { kind: 'fade', durationMs: duration } : undefined);
    const playingOf = (shape: Shape): Playing => ({ sourceId: shape.sourceId, kinds: shape.sourceId === LIVE_SOURCE_ID ? 'live' : kindsOf(shape.sourceId ? projects.get(shape.sourceId) : null) });
    const mixes = this.holdMixes(show, blendFor, playingOf);
    // A scene switch glides brightness and visibility from where they are now, a glide still running included. A cut ends them.
    if (fadeMs === 0) this.glides.clear();
    else if (fadeMs !== undefined) {
      for (const shape of show.shapes) {
        const old = before.shapes.find(s => s.id === shape.id);
        if (!old) continue;
        const from = glideNow(this.glides.get(shape.id), this.fadeClock, old.brightness, shownOnWall(before, old, this.options.solo)), alpha = shownOnWall(show, shape, this.options.solo) ? 1 : 0;
        if (from.brightness !== shape.brightness || from.alpha !== alpha) this.glides.set(shape.id, { ...from, start: this.fadeClock, duration: fadeMs });
        else this.glides.delete(shape.id);
      }
    }
    this.show = show;
    this.projects = this.played(show, projects);
    this.dirty = true;
    this.guardAsked = wallGuardPolicy(this.projects.values());
    // The wall hears the show before its compositions: a guarded show is limited from its very first frame.
    if (show.guardWall) this.guardAsked = guardBeforeCompositions(this.guardAsked);
    this.applyGuard();
    // Fades start when a shape changes source, or its source changes instrument. The old picture is copied before
    // the old source is let go, so the shape holds it while the new one starts.
    for (const shape of show.shapes) {
      const next = playingOf(shape), was = this.playing.get(shape.id), blend = blendFor(shape.id), mix = mixes.get(shape.id);
      // A launch also blends a shape that was dark and plays the same source as it does in Map: it comes up, it does not pop.
      const appears = !!blends?.has(shape.id) && shownOnWall(show, shape, this.options.solo) && !before.shapes.some(s => s.id === shape.id && shownOnWall(before, s, this.options.solo));
      if (blend && !this.lost && (shouldFade(was, next) || appears)) this.startBlend(shape, was, blend, before, mix);
      // Handing back: a shape whose look is still being made ready waits in black, then fades in.
      else if (handover && !this.lost && shape.sourceId !== null && !shape.blocker && !this.fades.has(shape.id) && shownOnWall(show, shape, this.options.solo) && !this.isReady(shape.sourceId)) this.fades.set(shape.id, { from: '#000000', start: null, duration, kind: 'fade' });
      // An applied draft keeps playing its old look until the new one is ready: frame() starts that crossfade.
      else if (shouldFade(was, next) && !this.lost && !(was?.sourceId === shape.sourceId && shape.sourceId !== null && this.swaps.has(shape.sourceId))) {
        const old = was!.sourceId === LIVE_SOURCE_ID ? this.live?.current ?? null : isVideoId(was!.sourceId) ? this.videoSlots.get(was!.sourceId)?.current ?? null : was!.sourceId ? this.slots.get(was!.sourceId)?.texture : null;
        const held = this.fades.get(shape.id);
        // Changing again before the last change was ready keeps fading from what is on the wall, not from the colour.
        const from = mix ? mix.texture : old ? this.gpu.copy(old) : held ? held.from : shape.colour;
        if (held && held.from !== from && typeof held.from !== 'string') this.gpu.free(held.from);
        if (held) this.dropBorder(held);
        // A picture kept from a Perform blend keeps its own place.
        const kept = held && held.from === from ? held : undefined;
        this.fades.set(shape.id, { from, start: shape.sourceId === null ? this.fadeClock : null, duration, ...(mix ? { fromInv: mix.inv } : {}), ...(kept?.fromInv ? { fromInv: kept.fromInv } : {}), ...(kept?.fromAspect ? { fromAspect: kept.fromAspect } : {}) });
      }
      this.playing.set(shape.id, next);
    }
    // A held mix no blend took is let go.
    for (const [id, mix] of mixes) if (this.fades.get(id)?.from !== mix.texture) this.gpu.free(mix.texture);
    for (const id of [...this.playing.keys()]) if (!show.shapes.some(s => s.id === id)) { this.playing.delete(id); this.endFade(id); }
    // A shape removed mid-glide takes its glide with it, or the stage would be redrawn every frame from then on.
    for (const id of [...this.glides.keys()]) if (!show.shapes.some(s => s.id === id)) this.glides.delete(id);
    for (const id of [...this.pictures.keys()]) if (!show.shapes.some(s => s.id === id)) this.dropPictures(id);
    const live = new Set(show.sources.map(s => s.id));
    for (const [id, slot] of this.slots) if (!live.has(id)) this.release(id, slot);
    for (const id of [...this.restartAt.keys()]) if (!live.has(id)) this.restartAt.delete(id);
    // Live last, like the sources: a shape leaving Live has already copied its picture to fade from.
    this.updateLive();
    this.updateVideos();
  }

  // ---- Perform: arming, blends and values ----
  /**
   * The sources to keep ready for the next launch, most urgent first (at most MAX_ARMED): an instrument is prepared
   * and drawn once, a video loaded to its first picture, and then neither is drawn again until a shape plays it.
   */
  setArmed(ids: ReadonlySet<string>): void {
    const next = [...ids].slice(0, MAX_ARMED);
    if (next.length === this.armed.length && next.every((id, i) => id === this.armed[i])) return;
    this.armed = next;
    this.updateVideos();
  }
  /** Whether a launch of this source would show its picture at once. A source that is not ready keeps its zone as it is. */
  isReady(id: string): boolean {
    if (this.lost || this.disposed) return false;
    if (id === LIVE_SOURCE_ID) return !!this.live && !!this.liveTexture && (this.live.readiness === 'play' || this.live.readiness === 'hold');
    if (isVideoId(id)) return this.videoSlots.get(id)?.state === 'playing' && !!this.videoTextures.get(id);
    const slot = this.slots.get(id), project = this.projects.get(id);
    return !!slot && !!project && !!slot.renderer && !slot.lost && !slot.restoring && slot.project === project && slot.shown === project && !!slot.texture && slot.failedProject !== project;
  }
  /** The armed sources that are ready. */
  armedIds(): string[] { return this.armed.filter(id => this.isReady(id)); }
  /** A show is running or handing over: looks are made ready without holding up the wall. */
  private get gentle(): boolean { return this.perform !== null || this.armed.length > 0; }
  /** Armed looks are still being made ready, so the operator's preview can wait a moment. */
  get warming(): boolean { return this.armed.some(id => !isVideoId(id) && id !== LIVE_SOURCE_ID && !this.isReady(id) && !this.slots.get(id)?.failed); }
  /** Perform's values for drawing, or null when no show runs. They never change a composition or the show. */
  /** easeMs: when a show ends (null), master, brightness and hue go back to plain over this long, never in one step. */
  setPerformValues(values: PerformDraw | null, easeMs = 0): void {
    if (values === this.perform) return;
    if (!values && this.perform) {
      // A loop locked to the tempo that plays on keeps its speed and its bar to its next loop boundary, so its picture
      // does not jump as the show ends. Plain pace carries nothing, and removes anything that was there.
      for (const source of [...this.show.sources, ...(this.show.videos ?? [])]) {
        if (isVideoId(source.id) ? this.videoSlots.has(source.id) : this.slots.has(source.id)) this.carried.keep(source, this.speedOf(source.id), this.offsetOf(source.id));
        else this.carried.delete(source.id);
        if (isVideoId(source.id) && this.videoSlots.has(source.id) && this.showBpm !== undefined) this.carriedTempo.keep(source, this.showBpm, this.speedOf(source.id), this.offsetOf(source.id));
        else this.carriedTempo.delete(source.id);
      }
      this.easing = easeMs > 0 ? { from: this.perform, start: this.fadeClock, duration: easeMs } : null;
    } else {
      this.easing = null;
      // A new show starts from its own values: nothing is carried into it from the last one.
      if (values) { this.settling = false; if (!this.perform) { this.carried.clear(); this.carriedTempo.clear(); this.showBpm = undefined; } }
    }
    this.perform = values;
    this.dirty = true;
  }
  // With no show, and none just ended, these are 1 and 0 for every source: all three maps are empty.
  private speedOf(id: string): number { return this.perform?.speed.get(id) ?? this.leaving.get(id)?.speed ?? this.carried.get(id)?.speed ?? 1; }
  private offsetOf(id: string): number { return this.perform?.phaseOffsets.get(id) ?? this.leaving.get(id)?.offset ?? this.carried.get(id)?.offset ?? 0; }
  /** How far the values of a show that has ended have gone back to plain, 0 to 1; null when none are. */
  private easeAt(now: number): number | null { return this.easing ? fadeAlpha(this.easing.start, now, this.easing.duration) : null; }
  /** Perform's brightness and hue for a shape now; undefined for none. */
  private shapeValues(id: string, now: number): { brightness: number; hueDeg: number } | undefined {
    if (this.perform) return this.perform.shapes.get(id);
    const t = this.easeAt(now), from = this.easing?.from.shapes.get(id);
    return t === null || !from ? undefined : { brightness: from.brightness + (1 - from.brightness) * t, hueDeg: from.hueDeg * (1 - t) };
  }
  private masterNow(now: number): number {
    if (this.perform) return this.perform.master;
    const t = this.easeAt(now);
    if (t === null) return 1;
    const from = this.easing!.from.master;
    if (t >= 1) this.easing = null;
    return from + (1 - from) * t;
  }
  private dropBorder(fade: Fade): void {
    if (fade.border && !this.lost) { this.gpu.free(fade.border.from); this.gpu.free(fade.border.run?.texture); }
    fade.border = undefined;
  }
  /** How strongly a blend shows the border its shape now has, and the one it had. Map's own crossfade: fully, and none. */
  private borderAlphas(fade: Fade, now: number): { to: number; from: number } {
    if (!fade.kind) return { to: 1, from: 0 };
    const alphas = blendAlphas(fade.kind, fade.start === null ? 0 : fadeAlpha(fade.start, now, fade.duration));
    const old = (fade.border?.alpha ?? 0) * alphas.from;
    return fade.border?.same ? { to: Math.min(1, alphas.to + old), from: 0 } : { to: alphas.to, from: fade.border?.from ? old : 0 };
  }
  /** The picture a source shows now, and for a video or Live its width over height. */
  private currentOf(id: string | null): { texture: Texture; aspect?: number } | null {
    if (id === null) return null;
    if (id === LIVE_SOURCE_ID) { const t = this.live?.current; return t ? { texture: t, aspect: LIVE_ASPECT } : null; }
    if (isVideoId(id)) { const slot = this.videoSlots.get(id), t = slot?.current; return slot && t ? { texture: t, aspect: slot.aspect } : null; }
    const t = this.slots.get(id)?.texture;
    return t ? { texture: t } : null;
  }
  /** For every shape that changes what it plays while it is still fading or blending: the mix on the wall now, as one picture. */
  private holdMixes(show: PlayShow, blendFor: (shapeId: string) => ShapeBlend | undefined, playingOf: (shape: Shape) => Playing): Map<string, { texture: Texture; inv: H3 }> {
    const out = new Map<string, { texture: Texture; inv: H3 }>();
    if (this.lost || this.disposed) return out;
    for (const shape of show.shapes) {
      const blend = blendFor(shape.id), was = this.playing.get(shape.id);
      if (!was || !this.fades.has(shape.id)) continue;
      if (blend ? blend.kind === 'cut' || !(blend.durationMs > 0) || was.sourceId === shape.sourceId : !shouldFade(was, playingOf(shape))) continue;
      // A shape a scene is still gliding out is on the wall too. A launch brings such a shape up from black, as any dark one.
      const mix = this.holdMix(shape.id, !blend && this.glides.has(shape.id));
      if (mix) out.set(shape.id, mix);
    }
    return out;
  }
  /** A shape in the middle of a blend, as one picture of what is on the wall now. Null when it has none to hold. */
  private holdMix(shapeId: string, gliding = false): { texture: Texture; inv: H3 } | null {
    // As it was last drawn, links and all, so the held picture is the one on the wall.
    const drawn = this.drawn.show.shapes.find(s => s.id === shapeId);
    if (!drawn || drawn.blocker || (!gliding && !shownOnWall(this.drawn.show, drawn, this.options.solo))) return null;
    const picture = this.pictureOf(drawn, this.drawn.show, this.fadeClock);
    if (!picture || !picture.from) return null; // its blend had just finished
    const b = picture.p.box, x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(b.y));
    const rect = { x, y, w: Math.min(STAGE_SIZE.width, Math.ceil(b.x + b.w)) - x, h: Math.min(STAGE_SIZE.height, Math.ceil(b.y + b.h)) - y };
    if (rect.w < 1 || rect.h < 1) return null;
    return { texture: this.gpu.hold(picture, rect), inv: heldInverse(rect) };
  }

  // ---- Perform: a draft applied to the show ----
  /** Sources with a new composition on its way: their old look plays on until it is ready, then crossfades. */
  private readonly swaps = new Map<string, number>();
  private crossfades = 0;
  private swapResults: SwapResult[] = [];
  /** The next composition this source takes crossfades in. A source with no picture on the wall has nothing to fade from, so it counts as started. */
  crossfadeNext(id: string, revision: number): void {
    if (this.slots.get(id)?.texture) this.swaps.set(id, revision);
    else this.swapResults.push({ id, revision, result: 'started' });
  }
  /** What has become of applied drafts since this was last asked. */
  takeSwapResults(): SwapResult[] { const out = this.swapResults; this.swapResults = []; return out; }
  /** Every swap ends here, so the studio is always told and an Apply can never wait for ever. */
  private settleSwap(id: string, result: SwapResult['result']): void {
    const revision = this.swaps.get(id);
    if (revision === undefined) return;
    this.swaps.delete(id);
    this.swapResults.push({ id, revision, result });
  }
  /** The new composition is ready and not drawn yet: every shape playing it fades from the picture on the wall now. */
  private startSwap(id: string, texture: Texture): void {
    // A blend leaving this look reads it live, and must not jump to the new one.
    freezeLeaving<Texture>(this.fades.values(), id, () => this.gpu.copy(texture), t => this.gpu.free(t));
    let faded = false;
    for (const shape of this.show.shapes) {
      if (shape.sourceId !== id || shape.blocker || !shownOnWall(this.show, shape, this.options.solo)) continue;
      const mix = this.fades.has(shape.id) ? this.holdMix(shape.id) : null;
      // Read after holdMix, which ends a blend that has just finished.
      const held = this.fades.get(shape.id);
      if (held) { if (typeof held.from !== 'string') this.gpu.free(held.from); this.dropBorder(held); }
      this.fades.set(shape.id, { from: mix?.texture ?? this.gpu.copy(texture), ...(mix ? { fromInv: mix.inv } : {}), start: this.fadeClock, duration: CHANGE_FADE_MS });
      faded = true;
    }
    if (faded) this.crossfades++;
  }
  /** A launch lands on a shape: it leaves what it showed through the launch's blend. A cut has no blend at all. */
  private startBlend(shape: Shape, was: Playing | undefined, blend: ShapeBlend, previous: PlayShow, mix: { texture: Texture; inv: H3 } | undefined): void {
    const held = this.fades.get(shape.id);
    let next: Fade | null = null;
    if (blend.kind !== 'cut' && blend.durationMs > 0) {
      const base = { start: shape.sourceId === null ? this.fadeClock : null, duration: blend.durationMs, kind: blend.kind };
      const old = previous.shapes.find(s => s.id === shape.id);
      if (mix) next = { ...base, from: mix.texture, fromInv: mix.inv };
      // A shape that was dark comes up from black, never from its Map colour.
      else if (!old || !shownOnWall(previous, old, this.options.solo)) next = { ...base, from: '#000000' };
      else {
        // The copy is what the blend falls back on if the source it leaves has to stop; while it plays, it keeps moving.
        const leaves = was?.sourceId ?? null, current = this.currentOf(leaves);
        next = current ? { ...base, from: this.gpu.copy(current.texture), fromSource: leaves, fromAspect: current.aspect } : { ...base, from: old.colour };
      }
    }
    // The border on the wall now, at the strength it shows, is what the new blend leaves: the same one stays, another fades out.
    if (next) {
      const old = previous.shapes.find(s => s.id === shape.id), p = this.pictures.get(shape.id);
      const shown = !!old && !old.blocker && shownOnWall(previous, old, this.options.solo);
      const prior = held ? this.borderAlphas(held, this.fadeClock) : { to: 1, from: 0 };
      if (shown && p?.decor && prior.to > 0) {
        const project = shape.sourceId ? this.projects.get(shape.sourceId) : undefined;
        if (p.decorKey === this.decorKey(shape, project?.layers[0]?.palette ?? null)) next.border = { same: true, from: null, alpha: prior.to, run: null };
        else {
          // Its picture is taken from the shape's own, which makes a new one for the border it has now (if any).
          next.border = { same: false, from: p.decor, alpha: prior.to, run: p.run && old!.border.run ? { texture: p.run, shape: old! } : null };
          p.decor = null; p.decorKey = ''; p.borderColour = '\0';
          if (next.border.run) { p.run = null; p.runKey = ''; }
        }
      } else if (shown && held?.border?.from && prior.from > 0) {
        // Still on its way out from the blend before: it carries on from where it is.
        next.border = { same: false, from: held.border.from, alpha: prior.from, run: held.border.run };
        held.border = undefined;
      }
    }
    if (held && typeof held.from !== 'string' && held.from !== next?.from) this.gpu.free(held.from);
    if (held) this.dropBorder(held);
    if (!next) { this.fades.delete(shape.id); return; }
    this.fades.set(shape.id, next);
    if (next.fromSource) this.leaving.set(next.fromSource, { speed: this.speedOf(next.fromSource), offset: this.offsetOf(next.fromSource) });
  }

  // ---- Stage 6: videos ----
  private readonly videoSlots = new Map<string, VideoSlot>();
  private videoTextures = new Map<string, Texture | null>();
  /** One player per video a shape on screen plays; the others are closed. Perform also keeps armed videos, and one a blend is leaving. */
  private updateVideos(): void {
    const videos = this.show.videos ?? [];
    const wanted = new Set(this.lost || this.disposed ? [] : this.show.shapes.filter(s => isVideoId(s.sourceId) && !s.blocker).map(s => s.sourceId!));
    if (!this.lost && !this.disposed) {
      for (const id of this.armed) if (isVideoId(id)) wanted.add(id);
      for (const fade of this.fades.values()) if (isVideoId(fade.fromSource)) wanted.add(fade.fromSource);
    }
    for (const [id, slot] of this.videoSlots) if (!wanted.has(id) || !videos.some(v => v.id === id)) { slot.dispose(); this.videoSlots.delete(id); this.videoTextures.delete(id); this.carried.delete(id); this.carriedTempo.delete(id); this.dirty = true; }
    for (const video of videos) {
      if (!wanted.has(video.id)) continue;
      const slot = this.videoSlots.get(video.id);
      if (slot) slot.update(video);
      else { const made = new VideoSlot(this.gpu, video); made.setFrozen(this.frozen); this.videoSlots.set(video.id, made); }
    }
  }
  /** Find…'s Try again: every video that cannot play loads again. */
  videoRetry(): void { for (const slot of this.videoSlots.values()) if (slot.state !== 'playing') slot.retry(); }

  /** Called every frame by the operator screen, so only a real change counts. */
  setOptions(options: DrawOptions): void {
    const key = JSON.stringify(options);
    if (key === this.optionsKey) return;
    const guardWas = this.options.flashGuard === true;
    this.options = options; this.optionsKey = key; this.dirty = true;
    if (guardWas === (options.flashGuard === true)) return;
    this.applyGuard();
    this.live?.setGuard(this.guardPolicy.on);
    this.resetBasicLimiter();
  }
  /** The guard the wall runs now, after the show or the Output guard changed. */
  private applyGuard(): void {
    const wasOn = this.guardPolicy.on;
    this.guardPolicy = underOutputGuard(this.guardAsked, this.options.flashGuard === true);
    this.limiterHolds = limiterScales(this.guardPolicy.settings);
    // Turned off, or the last Meridian source left: the limit eases away.
    if (wasOn && !this.guardPolicy.on) this.limiterFade ??= 0;
    // Back on while the limit is still easing away: it carries on from where it is. Otherwise it starts from what the wall shows.
    else if (this.guardPolicy.on && !wasOn && this.limiterFade === null) this.primeLimiter();
  }
  /** The latest signals. A show that reacts is drawn again with them. */
  setSignals(signals: Signals): void {
    this.signals = signals;
    if (this.perform && signals['tempo.bpm'] !== undefined) this.showBpm = signals['tempo.bpm'];
    // Freeze holds the picture: links stay where they were until it is let go.
    if (this.frozen) return;
    if (this.show.links?.length || this.show.sources.some(s => s.tempoSync)) this.dirty = true;
  }
  setFrozen(frozen: boolean): void { if (frozen !== this.frozen) { this.frozen = frozen; this.frozenSignals = this.signals; this.live?.setFrozen(frozen); this.dirty = true; } }

  // ---- Live in Map ----
  private adjusted = 0;
  private live: LiveSlot | null = null;
  private liveTexture: Texture | null = null;
  private liveSettings: LiveSettings | null = null;
  /** The Live screen's settings while the show plays Live (null: it does not). */
  setLive(settings: LiveSettings | null): void { if (settings === this.liveSettings) return; this.liveSettings = settings; this.updateLive(); }
  liveClear(): void { this.live?.clear(); }
  liveCaptureRoom(): void { this.live?.captureRoom(); }
  liveRetry(): void { if (this.live && this.liveSettings) this.live.retry(this.liveSettings); }
  /** Keeps one Live while the show uses Live anywhere, shapes or scenes, so a scene switching back never waits; lets it go (camera off) once nothing does. */
  private updateLive(): void {
    const wanted = !this.disposed && !this.lost && !!this.liveSettings && (this.show.usesLive ?? usesLive(this.show));
    if (!wanted) { if (this.live) { this.live.dispose(); this.live = null; this.dirty = true; } return; }
    if (!this.live) { this.live = new LiveSlot(this.gpu, this.liveSettings!); this.live.setFrozen(this.frozen); }
    else this.live.setSettings(this.liveSettings!);
    this.live.setGuard(this.guardPolicy.on);
  }
  private frozenSignals: Signals = {};
  /** Where the stage's corners go on the projector (stage fractions), or null for none. The wall uses this; the operator screen never does. */
  setCorners(corners: Point[] | null): void {
    const to = corners?.map(p => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height }));
    const h = to ? quadToQuad(STAGE_RECT, to) : null;
    // The final pass needs output pixels to stage pixels.
    const next = (h && invert(h)) ?? IDENTITY;
    if (next.some((v, i) => v !== this.corners[i])) { this.corners = next; this.dirty = true; }
  }
  /** Draw the stage again on the next frame even if nothing changed. */
  invalidate(): void { this.dirty = true; }
  /** The operator's picture of the wall: started after a drawn frame, collected on a later one, never waited for. */
  requestPreview(): boolean { return !this.lost && this.gpu.requestPreview(); }
  collectPreview(): ImageData | null { return this.lost ? null : this.gpu.collectPreview(); }
  /** Whether a preview is still on its way; false after a lost context, when it never will arrive. */
  get previewPending(): boolean { return !this.lost && this.gpu.previewPending; }

  /**
   * Advances the clock, draws every source that is due, and composites the stage. Returns whether the stage was drawn:
   * a still show (nothing playing, no fade, nothing changed) is not drawn again.
   */
  frame(now: number): boolean {
    if (this.disposed || this.lost) return false;
    const started = performance.now();
    const seconds = this.last === null ? 0 : (now - this.last) / 1000;
    this.last = now;
    if (!this.frozen) this.fadeClock += (this.settling ? Math.min(seconds, SETTLING_STEP_S) : seconds) * 1000;
    const scale = GOVERNOR_SCALES[this.governor.level];
    const draw = !this.frozen && drawsThisFrame(this.governor.level, this.frameIndex);
    // Meridian's own governor hears every frame of a playing wall, including frames Map skips at its every-other-frame step
    // (NaN, which it ignores, after an idle or frozen frame).
    const paceMs = this.playedLast && !this.frozen && !this.probing ? seconds * 1000 : Number.NaN;

    this.overLimit.clear();
    let rendered = false;
    // The links applied for this frame (for drawing only); with none, the show itself.
    // Frozen, the links are held at the signals of the moment Freeze went on, and their smoothing stands still.
    // Videos' speed can be linked like an effect's, so the links see them as sources.
    const modShow = this.show.videos?.length ? { ...this.show, sources: [...this.show.sources, ...this.show.videos] } : this.show;
    this.drawn = this.modulator.apply(modShow, this.projects, this.frozen ? this.frozenSignals : this.signals, this.frozen ? 0 : seconds);
    const show = this.drawn.show;
    // Perform: the sources shapes are still blending away from keep playing. With no show running there are none.
    const fadingFrom = new Map<string, { shapes: Shape[]; dissolve: boolean }>();
    for (const [shapeId, fade] of this.fades) {
      const shape = fade.fromSource ? show.shapes.find(s => s.id === shapeId) : undefined;
      if (!shape) continue;
      const entry = fadingFrom.get(fade.fromSource!) ?? { shapes: [], dissolve: false };
      entry.shapes.push(shape); entry.dissolve ||= fade.kind === 'dissolve';
      fadingFrom.set(fade.fromSource!, entry);
    }
    let videoLeft = false;
    for (const id of [...this.leaving.keys()]) if (!fadingFrom.has(id)) { this.leaving.delete(id); videoLeft ||= isVideoId(id); }
    if (videoLeft) this.updateVideos();
    // After a show: a carried speed and bar end at the loop's next boundary, or at once when its source is changed.
    if (!this.frozen && this.carried.size) this.carried.step([...this.show.sources, ...(this.show.videos ?? [])], this.signals);
    if (!this.frozen) this.carriedTempo.step(this.show.videos ?? [], this.signals);
    // What each source is wanted for this frame, worked out for all of them before any renderer is asked for.
    const wanted = new Map<string, { users: Shape[]; fading: { shapes: Shape[]; dissolve: boolean } | undefined; waiting: boolean; rank: number }>();
    for (const source of this.show.sources) {
      if (!this.projects.get(source.id)) continue;
      // Only sources some visible shape plays are started; one whose shapes are all hidden gives its context back.
      // A shape gliding out of view after a scene switch still needs its picture.
      const users = show.shapes.filter(s => s.sourceId === source.id && (shownOnWall(show, s, this.options.solo) || this.glides.has(s.id)));
      const fading = fadingFrom.get(source.id);
      // A source kept ready for a launch is prepared and drawn once, then waits.
      const waiting = !users.length && !fading && this.armed.includes(source.id);
      if (users.length || fading || waiting) wanted.set(source.id, { users, fading, waiting, rank: users.length ? RANK.playing : fading ? (fading.dissolve ? RANK.dissolving : RANK.leaving) : RANK.armed });
    }
    // Every renderer carries this frame's rank before one can be taken for another: a look that has just landed is
    // already "playing", and one nothing wants any more is the first to go.
    for (const [id, slot] of this.slots) slot.rank = wanted.get(id)?.rank ?? -1;
    // With no show and nothing armed there is no limit, and Map starts its looks as it always has.
    let starts = this.gentle ? 1 : Infinity, releasedWarm = false;
    for (const source of inStartOrder(this.show.sources, this.armed)) {
      const project = this.projects.get(source.id);
      if (!project) continue;
      const want = wanted.get(source.id);
      // Off the wall before it started: there is no picture left to change, and it starts when it is next launched.
      if (!want) {
        this.settleSwap(source.id, 'started');
        const idle = this.slots.get(source.id);
        if (!idle) continue;
        // During a show a look that has left the wall stays ready, until a look that matters more needs its renderer.
        // Map's own looks are not kept: a show starts by giving their renderers back.
        if (this.perform && idle.showLook && idle.project === project && !idle.pending && idle.texture) { idle.keptWarm = true; continue; }
        // After a show the kept looks go one a frame: giving back a graphics context takes time.
        if (idle.keptWarm && releasedWarm) continue;
        releasedWarm ||= idle.keptWarm;
        this.release(source.id, idle);
        continue;
      }
      const { users, fading, waiting } = want;
      // Armed looks start one at a time, so several arriving together never add up to one long frame.
      if (waiting && !this.slots.has(source.id) && starts <= 0) continue;
      const isNew = !this.slots.has(source.id);
      const slot = this.slot(source.id, now, want.rank);
      if (!slot) continue;
      if (isNew && waiting) starts--;
      slot.lastUsed = now;
      // Fading or gliding out does not make it the show's: that is how Map's looks leave the wall as a show starts.
      if (!this.perform) slot.showLook = false; else if (waiting || users.some(s => shownOnWall(show, s, this.options.solo))) slot.showLook = true;
      // Back from being kept: it starts again from the top, as a newly made renderer would.
      if (slot.keptWarm) { slot.keptWarm = false; slot.phase = 0; slot.orbitalClock = { motion: 0, transition: 0 }; slot.shown = null; slot.renderer?.restartFeedback(); }
      // A setting that can follow sound changed (Map's Look tab): the playing effect is adjusted in place, never restarted.
      // The old look sent back after a draft could not start: it never stopped playing, so it is not started again.
      if (slot.keptOver && project !== slot.keptOver && slot.project && !slot.pending && !needsPrepare(slot.project, project)) { slot.project = project; slot.keptOver = null; slot.failedProject = null; slot.failed = null; }
      else if (project !== slot.project && slot.project && !slot.pending && slot.failedProject === null && !needsPrepare(slot.project, project)) { slot.project = project; this.adjusted++; }
      // A drag while a restart is still being prepared: the newer settings wait for it, rather than restarting it again.
      else if (slot.pending && project !== slot.pending && project !== slot.project && !needsPrepare(slot.pending, project)) slot.latest = project;
      else if (project !== slot.project && project !== slot.pending && project !== slot.failedProject) { slot.latest = null; this.prepare(slot, project, !!source.followOutline); }
      // A new look still being held for its first whole frame starts its crossfade once that frame is drawn, below.
      const swapAfterDraw = this.swaps.has(source.id) && slot.project === project && !!slot.renderer?.holding && draw;
      if (this.swaps.has(source.id) && !swapAfterDraw) {
        if (slot.project === project) { this.settleSwap(source.id, 'started'); if (slot.texture) this.startSwap(source.id, slot.texture); }
        else if (slot.failedProject === project) {
          this.settleSwap(source.id, 'failed');
          if (slot.project && slot.texture) slot.keptOver = project;
        }
      }
      if (!slot.project || !slot.renderer) continue;
      // Lost or being prepared again after a reset: the shape holds its last picture and the clocks wait.
      if (slot.lost || slot.restoring) continue;
      if (waiting && slot.shown === slot.project && slot.texture) continue;
      if (waiting) {
        // Its shaders are still linking, or another look has had this frame's first draw.
        if (slot.renderer.linking || starts <= 0) continue;
        starts--;
      }
      // Perform's speed for this source (1 without a show), and the beats taken off the count for its bar.
      const pace = this.speedOf(source.id);
      const clocked = needsClock(slot.project), speed = (this.drawn.speed.get(source.id) ?? source.speed) * pace;
      if (!this.frozen) {
        // In tempo sync the loop follows the clock's beats; without a clock it runs at its own speed.
        // Perform: a loop of n beats at speed s plays as n / s beats; a speed of 0 holds it where it is.
        const synced = !source.tempoSync ? null : pace > 0 ? tempoPhase(performClock(this.signals, this.offsetOf(source.id), 1), source.tempoSync / pace) : slot.phase;
        slot.phase = synced ?? advancePhase(slot.phase, seconds, slot.project, speed);
        if (clocked) advanceOrbitalClock(slot.orbitalClock, seconds, speed);
        // Meridian's Conductor keeps real show time: Perform's speed moves its loop, never its own motion limits.
        slot.performanceDt += seconds;
      }
      // Rings' Safety cap sees the loop as it really plays: Perform's speed, or the tempo sync (set even while frozen, after a reset).
      // A beat can outlive its bpm (End show hands over): the carried or show tempo stands in, as for videos below.
      const bpms = [this.signals['tempo.bpm'], this.carriedTempo.get(source.id), this.perform ? this.showBpm : undefined];
      if (clocked) slot.orbitalClock.loop = sourceLoopSeconds(slot.project, speed, source.tempoSync, pace, bpms);
      if (hasMeridian(slot.project)) slot.renderer.paceMeridian(paceMs);
      slot.renderer.liveSimulationLevel = this.governor.level;
      if (!draw) continue;
      // Drawn once, at the size of the largest place it lands on the stage.
      // Sized from the shapes as set, not as links move them: a zoom on the bass would otherwise resize the instrument many times a second.
      // A source kept ready is not on a shape yet: it is sized for the largest shape there is, so it never has to grow when it lands.
      const places = waiting ? this.show.shapes.filter(s => !s.blocker) : [...users, ...(fading?.shapes ?? []).filter(s => !users.includes(s))];
      // Meridian keeps sharp lines. Clouds keep a stable aspect and history: rounded scaled sizes can recreate their fixed simulation.
      // Their own live fallback reduces simulation work instead.
      const meridian = hasMeridian(slot.project);
      const size = sourceSizeFor(places.map(s => landing(this.show.shapes.find(x => x.id === s.id) ?? s, this.show)), (meridian || slot.project.layers.some(layer => layer.kind === 'smokecloud')) ? 1 : scale);
      try {
        if (meridian) slot.renderer.setPerformanceSignals(this.signals, slot.performanceDt, this.options.flashGuard === true);
        const asked = glided(slot.project, now);
        slot.renderer.render(withParams(asked, this.structureHold.apply(source.id, slot.project, this.drawn.params.get(source.id), slot.phase)), slot.phase, size.width, size.height, { signals: this.signals, now, asked, loop: phaseLoopSeconds(slot.project, speed, source.tempoSync, pace, bpms) }, true, clocked ? slot.orbitalClock : undefined);
        // Only a drawn frame uses up the Conductor's time: a draw the program gate refuses hands it on to the next one.
        slot.performanceDt = 0;
        if (swapAfterDraw) { this.settleSwap(source.id, 'started'); if (slot.texture) this.startSwap(source.id, slot.texture); }
        slot.texture = this.gpu.upload(slot.canvas, slot.texture);
        slot.shown = slot.project;
        slot.renderer.warmFinishes(slot.project);
        // A source drawn only to be ready changes nothing on the stage.
        if (!waiting) rendered = true;
        if (slot.failedProject === null) slot.failed = null;
      } catch (error) {
        // Graphics lost just before its event arrives: the look comes back by itself, so it has not failed.
        if (!(error instanceof ProgramsCompiling) && !slot.renderer.isContextLost()) {
          slot.failed = String((error as Error)?.message ?? error);
          // A held new look whose draw really fails would otherwise never answer its Apply.
          if (swapAfterDraw) this.settleSwap(source.id, 'failed');
        }
      }
    }

    // Each video's newest frame, once for every shape that plays it.
    for (const [id, slot] of this.videoSlots) {
      const had = !!this.videoTextures.get(id);
      // A video no shape on the wall shows (all hidden, soloed away, or only kept ready for Perform) waits on its last picture, not decoding.
      const idle = !fadingFrom.has(id) && !this.show.shapes.some(s => s.sourceId === id && !s.blocker && (shownOnWall(this.show, s, this.options.solo) || this.glides.has(s.id)));
      if (idle && had) { slot.holdArmed(); continue; }
      slot.setFrozen(this.frozen);
      // Perform's speed and bar for this video (1 and 0 without a show): the slot keeps a locked loop on the beat grid with them.
      const pace = this.speedOf(id), offset = this.offsetOf(id), linked = this.drawn.speed.get(id);
      const speed = pace === 1 ? linked : Math.min(SPEED_RANGE.max, (linked ?? this.show.videos?.find(v => v.id === id)?.speed ?? 1) * pace);
      // The studio stops sending the tempo's speed at End show, while the wall's values stay on through the handover.
      const heard = this.frozen ? this.frozenSignals : this.signals, showBpm = this.carriedTempo.get(id) ?? (this.perform ? this.showBpm : undefined);
      const now = slot.frame(showBpm !== undefined && heard['tempo.bpm'] === undefined ? { ...heard, 'tempo.bpm': showBpm } : heard, speed, pace, offset);
      this.videoTextures.set(id, now);
      // A video that fails mid-show stops giving a picture: its shapes go to their fill at once.
      if (slot.fresh || had !== !!now) rendered = true;
    }
    // Live's newest picture, once for every shape that plays it.
    // A Live whose own graphics context was lost is made again; meanwhile its shapes play their fill.
    if (this.live?.broken) {
      const play = this.live.morphogenPlay;
      this.live.dispose(); this.live = null; this.dirty = true; this.updateLive();
      if (this.live) (this.live as LiveSlot).morphogenPlay = play;
    }
    if (this.live) {
      if (!this.frozen) this.live.setSignals(this.signals);
      this.liveTexture = this.live.frame();
      if (this.live.fresh) rendered = true;
    } else this.liveTexture = null;
    // A border run moves every frame (it holds with Freeze).
    const running = !this.frozen && this.show.shapes.some(s => s.border.run && s.border.width > 0 && !s.blocker && shownOnWall(this.show, s, this.options.solo));
    const staggering = this.keepHistories(show);
    // The limiter may be holding light back from a still picture, under Freeze too, so a guarded wall is drawn every frame.
    const guarding = this.guardPolicy.on || this.limiterFade !== null;
    const drawn = this.dirty || rendered || running || staggering || guarding || this.fades.size > 0 || this.glides.size > 0 || this.easing !== null;
    if (this.settling && !this.easing && this.fades.size === 0 && this.glides.size === 0) this.settling = false;
    if (drawn) { this.composite(this.fadeClock); this.dirty = false; }
    this.limitFlashes(now, drawn);
    this.playedLast = !this.frozen && (drawn || !draw);
    this.frameIndex++;
    const work = performance.now() - started;
    if (drawn) this.workMs = this.workMs ? this.workMs * .95 + work * .05 : work;
    // The governor judges frames that draw; an idle frame says nothing about how heavy the show is.
    if (!this.frozen && drawn) this.governor = meridianFirst(governorStep(this.governor, frameCost(work, seconds * 1000)), this.meridianReduction());
    // A frame the instruments sat out shows no new picture; Freeze holds one on purpose, at the wall's full rate.
    this.tally.push(now, draw || this.frozen, Math.min(this.flashCorrection.gain, this.flashCorrection.redScale));
    return drawn;
  }

  /** Reads the finished wall without waiting and corrects later frames. A correction that changes redraws the stage. */
  private limitFlashes(now: number, drawn: boolean): void {
    if (!this.basicLimiting) return;
    for (let probe = this.gpu.collectFlashProbe(); probe; probe = this.gpu.collectFlashProbe()) {
      const next = this.flashLimiter.push(probe.pixels, FLASH_PROBE.width, FLASH_PROBE.height, probe.time);
      if (next.gain !== this.flashCorrection.gain || next.redScale !== this.flashCorrection.redScale) {
        this.flashCorrection = next; this.gpu.setOutputCorrection(next.gain, next.redScale); this.dirty = true;
        this.wallLowest = { gain: Math.min(this.wallLowest.gain, next.gain), redScale: Math.min(this.wallLowest.redScale, next.redScale) };
      }
    }
    // Keeps reading while dimmed, including under Freeze, so a steady picture always recovers.
    if (drawn || this.flashCorrection.gain < 1 || this.flashCorrection.redScale < 1) this.gpu.requestFlashProbe(now / 1000);
  }

  private get basicLimiting(): boolean { return this.wallLimiterOn && this.options.flashGuard === true; }

  /** Drops any correction at once and starts from a fresh history. */
  private resetBasicLimiter(): void {
    this.flashLimiter = new FlashLimiter();
    this.flashCorrection = { gain: 1, redScale: 1 }; this.wallLowest = { gain: 1, redScale: 1 };
    this.gpu.setOutputCorrection(1, 1);
    this.dirty = true;
  }

  private wallLimiterReport(): NonNullable<CompositorStats['wallLimiter']> {
    return { on: this.basicLimiting, ...this.flashCorrection, lowestGain: this.wallLowest.gain, lowestRedScale: this.wallLowest.redScale };
  }

  /**
   * For the scripted checks only (never reachable on a real wall): switches the basic wall flash limiter off, so a check can
   * film what a show does with no limiter at all, and back on. Off drops any correction at once; on starts from a fresh history.
   * Every call starts the lowest-correction record again from the correction now.
   */
  setWallLimiterForCheck(on: boolean): void {
    this.wallLowest = { ...this.flashCorrection };
    if (on === this.wallLimiterOn) return;
    this.wallLimiterOn = on;
    this.resetBasicLimiter();
  }

  stats(): CompositorStats {
    return {
      fps: Math.round(this.tally.fps), dropped: this.tally.dropped, dimmed: this.tally.dimmed, level: this.governor.level,
      failing: [
        // Capped, so one long error cannot push the whole report (and Perform's landings with it) over its size limit.
        ...[...this.slots].filter(([, s]) => s.failed).map(([id, s]) => ({ id, failed: true, reason: s.failed!.length > 200 ? `${s.failed!.slice(0, 199)}…` : s.failed! })),
        ...[...this.overLimit].map(id => ({ id, reason: `more than ${MAX_LIVE_INSTRUMENTS} instruments are playing at once` })),
        ...[...this.restartAt.keys()].filter(id => !this.slots.has(id)).map(id => ({ id, reason: 'the graphics card stopped this instrument; it will start again' })),
        ...(this.lost ? [{ id: 'stage', reason: 'the graphics card reset the projector picture; it will come back by itself' }] : []),
      ],
      prepares: Object.fromEntries([...this.slots].map(([id, s]) => [id, s.prepares])),
      edgeBuilds: this.edgeBuilds,
      contextLost: this.lost,
      live: this.live ? { running: this.live.state.status === 'running', state: this.live.state.status, midimix: this.live.midimix, limiter: this.live.limiter } : null,
      videos: Object.fromEntries([...this.videoSlots].map(([id, v]) => [id, { state: v.state, playsAs: v.playsAs }])),
      // For the scripted checks: the effect settings links are moving now, as drawn (source:layer:key → value).
      adjusted: this.adjusted,
      crossfades: this.crossfades,
      // Stage 7, for the scripted checks: sources keeping a history for Stagger, and shapes shown with a delay.
      staggered: this.histories.size, delayed: this.delays.size,
      linked: Object.fromEntries([...this.drawn.params].flatMap(([id, list]) => list.map(o => [`${id}:${o.layer}:${o.key}`, o.value])).slice(0, 16)),
      meridian: Object.fromEntries([...this.slots].flatMap(([id, s]) => { const report = s.renderer?.meridianReport(); return report ? [[id, { ...report, phase: s.phase }]] : []; })),
      meridianQuality: this.meridianQuality(), cpuMs: +this.workMs.toFixed(2), contextLosses: this.contextLosses, restarts: this.restarts,
      meridianRecords: [...this.slots.values()].reduce((n, s) => n + (s.renderer?.meridianRecords() ?? 0), 0),
      wallLimiter: this.wallLimiterReport(),
      flashGuard: this.guardPolicy.present ? { failed: this.gpu.guardError, on: this.guardPolicy.on, warn: this.guardPolicy.warn, limiting: performance.now() < this.limitingUntil, area: this.gpu.limitedArea, cpuMs: this.guardCost } : null,
    };
  }

  /**
   * For the soak and the scripted checks: the time of a whole drawn frame, CPU and graphics card together, each one waited for
   * with a one-pixel read. The median and worst of `count`, net of an empty round trip.
   */
  probeFrameCost(count = 24): { medianMs: number; worstMs: number } | null {
    if (this.lost || this.disposed) return null;
    const gl = this.gpu.gl, pixel = new Uint8Array(4), costs: number[] = [];
    this.probing = true;
    for (let i = 0; i < count; i++) {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const a = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const b = performance.now();
      this.dirty = true; this.frame(b);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      costs.push(Math.max(0, performance.now() - b - (b - a)));
    }
    this.probing = false;
    // The next real frame's interval includes the probe: it is not heard either.
    this.playedLast = false;
    costs.sort((x, y) => x - y);
    return { medianMs: +costs[costs.length >> 1].toFixed(2), worstMs: +costs[costs.length - 1].toFixed(2) };
  }

  /** The Meridian sources this wall has renderers for, with how far each has reduced (see meridianReduction in playout). */
  private *meridianSources(): Iterable<{ rank: number; keptWarm: boolean; quality: () => { reduced: boolean; level: number } }> {
    for (const slot of this.slots.values()) {
      const renderer = slot.renderer;
      if (!renderer || !slot.project || !hasMeridian(slot.project)) continue;
      yield { rank: slot.rank, keptWarm: slot.keptWarm, quality: () => renderer.meridianQuality() };
    }
  }

  /** Whether Meridian on this wall still has detail of its own to give up before Map draws every other frame. */
  private meridianReduction(): 'none' | 'reducing' | 'exhausted' { return meridianReduction(this.meridianSources()); }

  /** The most reduced Meridian source on the stage, or null when none plays Meridian. */
  private meridianQuality(): { reduced: boolean; level: number } | null { return meridianQuality(this.meridianSources()); }

  /**
   * For the scripted checks: a whole graphics card reset, as macOS gives one. Every context this wall uses is lost (the stage and
   * each instrument), and each is given back after `ms`. With `instrumentsOnly`, the stage keeps its context and only the
   * instruments lose theirs, so their shapes hold the last picture.
   */
  loseAllForCheck(ms: number, instrumentsOnly = false): Promise<void> {
    const contexts = [...(instrumentsOnly ? [] : [this.gpu.gl]), ...[...this.slots.values()].map(s => s.canvas.getContext('webgl2'))].map(gl => gl?.getExtension('WEBGL_lose_context')).filter((e): e is WEBGL_lose_context => !!e);
    for (const e of contexts) e.loseContext();
    return new Promise(done => window.setTimeout(() => { for (const e of contexts) e.restoreContext(); done(); }, ms));
  }

  /** A show was really loaded (not a scene change): what linked moves changed in the last one ends here. */
  resetPerformance(): void { for (const slot of this.slots.values()) slot.renderer?.resetMeridianPerformance(); }

  /**
   * For the scripted checks: what one limiter frame costs the graphics card in ms, net of an empty round trip, and how many
   * stage bytes it changes on the picture now showing. The limiter then starts afresh from the next picture.
   */
  probeGuardCost(): { medianMs: number; worstMs: number; changedBytes: number } | null {
    if (this.lost || !this.guardPolicy.on) return null;
    const gl = this.gpu.gl, costs: number[] = [], pixel = new Uint8Array(4), before = new Uint8Array(STAGE_SIZE.width * STAGE_SIZE.height * 4), after = new Uint8Array(before.length);
    this.gpu.readStage(before);
    if (!this.gpu.limitStage(0, 0, false)) return null;
    this.gpu.readStage(after);
    let changedBytes = 0;
    for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) changedBytes++;
    for (let i = 0; i < 40; i++) {
      // Reading a pixel really waits for the graphics card; gl.finish does not in Chromium.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const a = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const b = performance.now();
      this.gpu.limitStage(0, 0, false);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      costs.push(Math.max(0, performance.now() - b - (b - a)));
    }
    this.primeLimiter();
    costs.sort((x, y) => x - y);
    return { medianMs: costs[costs.length >> 1], worstMs: costs[costs.length - 1], changedBytes };
  }

  dispose(): void {
    this.disposed = true;
    if (!this.lost) for (const h of this.histories.values()) h.dispose();
    this.histories.clear();
    for (const [id, slot] of this.slots) this.release(id, slot);
    this.live?.dispose(); this.live = null;
    for (const v of this.videoSlots.values()) v.dispose(); this.videoSlots.clear();
    for (const id of [...this.pictures.keys()]) this.dropPictures(id);
    for (const id of [...this.fades.keys()]) this.endFade(id);
    this.gpu.free(this.overlay?.texture);
    this.gpu.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** Lets a source go, and gives its graphics context back now rather than whenever it is garbage collected. */
  private release(id: string, slot: Slot): void {
    window.clearTimeout(slot.lostTimer); slot.lost = false; slot.restoring = false;
    // Perform: a shape still blending away from this source holds its last picture as a still from here on.
    for (const fade of this.fades.values()) {
      if (fade.fromSource !== id) continue;
      if (slot.texture && !this.lost && !this.disposed) { if (typeof fade.from !== 'string') this.gpu.free(fade.from); fade.from = this.gpu.copy(slot.texture); }
      fade.fromSource = null;
    }
    this.carried.delete(id);
    this.settleSwap(id, 'lost');
    slot.renderer?.dispose();
    slot.renderer = null;
    if (!this.lost) this.gpu.free(slot.texture);
    slot.texture = null;
    this.dirty = true; // its shape now plays its own fill
    const gl = slot.canvas.getContext('webgl2') ?? slot.canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.slots.delete(id);
    this.structureHold.forget(id);
  }

  private endFade(id: string): void {
    const fade = this.fades.get(id);
    if (fade && typeof fade.from !== 'string' && !this.lost) this.gpu.free(fade.from);
    if (fade) this.dropBorder(fade);
    this.fades.delete(id);
  }

  private dropPictures(id: string): void {
    const p = this.pictures.get(id);
    if (p && !this.lost) { this.gpu.free(p.coverage); this.gpu.free(p.decor); this.gpu.free(p.run); this.gpu.free(p.own); }
    this.pictures.delete(id);
  }

  /** The source's slot, started if need be. Null while over the limit or waiting to restart after a lost context. */
  private slot(id: string, now: number, rank: number = RANK.playing): Slot | null {
    const existing = this.slots.get(id);
    if (existing) { existing.rank = rank; return existing; }
    if ((this.restartAt.get(id) ?? 0) > now) return null;
    if (this.slots.size >= MAX_LIVE_INSTRUMENTS) {
      // Perform: a source that matters more takes the renderer of the one that matters least (see RANK). A source
      // kept ready never takes one from a look that is playing, so arming cannot cost the stage a picture.
      const least = rendererToEvict(this.slots, rank);
      if (!least) { if (rank === RANK.playing) this.overLimit.add(id); return null; }
      this.release(least[0], least[1]);
    }
    this.restartAt.delete(id);
    const canvas = document.createElement('canvas');
    const slot: Slot = { canvas, renderer: null, project: null, pending: null, phase: 0, orbitalClock: { motion: 0, transition: 0 }, texture: null, failed: null, failedProject: null, prepares: 0, shown: null, rank, lastUsed: now, keptWarm: false, showLook: false, performanceDt: 0, lost: false, restoring: false, lostTimer: 0 };
    // A lost context: after a graphics card reset it usually comes back within a moment, and the instrument carries on where
    // it was (its clocks and Meridian's phrase live outside the graphics card) while its shape holds the last picture. One that
    // does not come back (too many contexts) drops the source: its shape plays its own fill, and the source starts again later.
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      if (this.slots.get(id) !== slot) return;
      this.contextLosses++;
      slot.lost = true; slot.restoring = false;
      window.clearTimeout(slot.lostTimer);
      slot.lostTimer = window.setTimeout(() => {
        if (this.slots.get(id) !== slot || !slot.lost) return;
        this.restarts++;
        this.release(id, slot);
        this.restartAt.set(id, performance.now() + RESTART_AFTER_MS);
      }, RESTORE_WAIT_MS);
    });
    try { slot.renderer = new StudioRenderer(canvas); }
    catch (error) { slot.failed = `This computer could not start an instrument: ${String((error as Error)?.message ?? error)}`; }
    // Listens after the renderer does: a pattern warmed up before the renderer clears its old state would be thrown away.
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.slots.get(id) !== slot || !slot.lost) return;
      window.clearTimeout(slot.lostTimer);
      slot.lost = false;
      const project = slot.project;
      if (!slot.renderer || !project) return;
      slot.restoring = true;
      slot.renderer.prepare(project).then(() => { if (this.slots.get(id) === slot) { slot.restoring = false; this.dirty = true; } })
        .catch(error => { if (this.slots.get(id) !== slot) return; slot.restoring = false; this.restarts++; this.release(id, slot); this.restartAt.set(id, performance.now() + RESTART_AFTER_MS); slot.failed = String((error as Error)?.message ?? error); });
    });
    this.slots.set(id, slot);
    return slot;
  }

  /** Prepares a composition in the background. Until it is ready the shape keeps its last picture. */
  private prepare(slot: Slot, project: Project, follows = false): void {
    // Without graphics there is nothing to prepare with: asked again each frame, it starts once they are back.
    if (!slot.renderer || slot.renderer.isContextLost()) return;
    slot.pending = project;
    slot.prepares++;
    // Always, not only during a show: the output can be open while Map is being edited, and a slow shader would stop every shape.
    slot.renderer.holdFirstDraw();
    slot.renderer.prepare(project).then(() => {
      if (slot.pending !== project) return; // a newer composition arrived meanwhile
      // An evolving composition plays from its start; a looping one carries on where it was.
      // Not when only the outline it follows moved: dragging a shape never sends its effect back to the start.
      if (isEvolving(project) && !(follows && slot.project && onlySurfaceDiffers(slot.project, project))) { slot.phase = 0; slot.renderer?.restartFeedback(); }
      slot.project = slot.latest && !needsPrepare(project, slot.latest) ? slot.latest : project; slot.latest = null; slot.pending = null; slot.failed = null; slot.failedProject = null; slot.keptOver = null;
      this.dirty = true;
    }).catch(error => {
      if (slot.pending !== project) return;
      slot.pending = null;
      // Interrupted by a graphics reset: not a fault of the look, so it is prepared again when they return.
      if (slot.lost || slot.renderer?.isContextLost()) { this.dirty = true; return; }
      slot.failedProject = project;
      slot.failed = String((error as Error)?.message ?? error);
      this.dirty = true;
    });
  }

  // ---- Stage 7: Outline drives the instrument, and Stagger ----
  private readonly outlined = new Map<string, { base: Project; key: string; played: Project }>();
  /**
   * The compositions as played: a source set to follow its shape's outline gets the outline of the first shape that
   * plays it as its instruments' surface. The same object is kept while nothing changes, so it is prepared again
   * only when the outline (to a thousandth of the picture) or the composition changes.
   */
  private played(show: PlayShow, projects: ReadonlyMap<string, Project>): Map<string, Project> {
    const out = new Map(projects);
    for (const source of show.sources) {
      const base = projects.get(source.id), shape = show.shapes.find(s => s.sourceId === source.id);
      if (!source.followOutline || !base || !shape) { this.outlined.delete(source.id); continue; }
      const inv = inverseOf(landing(shape, show));
      const picture = flatten(ringPx(shape.points)).map(p => apply(inv, p));
      // A smaller copy of the outline in the middle of the shape, so each way of following it has something to show.
      const rounded = insetOutline(outlinePolygon(picture, { x: 0, y: 0, w: 1, h: 1 })).map(p => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 }));
      // Corners pressed together at the picture's edge (a zoom or an offset) are one corner.
      const polygon = rounded.filter((p, i) => { const q = rounded[(i + 1) % rounded.length]; return rounded.length < 4 || Math.hypot(p.x - q.x, p.y - q.y) > .002; });
      const key = JSON.stringify([source.followOutline, polygon]), memo = this.outlined.get(source.id);
      if (memo && memo.base === base && memo.key === key) { out.set(source.id, memo.played); continue; }
      const played = withSurface(base, polygon, source.followOutline);
      this.outlined.set(source.id, { base, key, played });
      out.set(source.id, played);
    }
    for (const id of [...this.outlined.keys()]) if (!show.sources.some(s => s.id === id)) this.outlined.delete(id);
    return out;
  }

  private readonly histories = new Map<string, FrameHistory>();
  /** Each staggered shape's delay in seconds (only those above 0). */
  private delays = new Map<string, number>();
  /**
   * Keeps the last second of every source a staggered group plays, and lets the others go. Returns whether any shape
   * shows a delayed picture, so the stage is drawn each frame while it does (it holds with Freeze).
   */
  private keepHistories(show: PlayShow): boolean {
    this.delays = new Map();
    for (const group of show.groups) if (group.stagger) for (const [id, d] of staggerDelays(show, group.id)) if (d > 0) this.delays.set(id, d);
    const wanted = new Set<string>();
    // At most four sources keep a history (shapes of others show their source as it is now); with more than one, smaller copies.
    for (const shape of show.shapes) if (shape.sourceId && this.delays.has(shape.id) && shownOnWall(show, shape, this.options.solo) && (wanted.size < MAX_HISTORIES || wanted.has(shape.sourceId))) wanted.add(shape.sourceId);
    for (const [id, h] of this.histories) if (!wanted.has(id)) { h.dispose(); this.histories.delete(id); }
    if (!wanted.size) return false;
    for (const id of wanted) {
      const texture = id === LIVE_SOURCE_ID ? this.liveTexture : isVideoId(id) ? this.videoTextures.get(id) ?? null : this.slots.get(id)?.project ? this.slots.get(id)!.texture : null;
      if (!texture || this.frozen) continue;
      let h = this.histories.get(id);
      if (!h) { h = new FrameHistory(this.gpu); this.histories.set(id, h); }
      h.push(texture, this.fadeClock, wanted.size > 1 ? 640 : 960);
    }
    return !this.frozen;
  }

  private composite(now: number): void {
    const gpu = this.gpu;
    this.drawnShapes.clear();
    gpu.begin();
    if (!this.options.blackout) {
      // The test grid shows outlines, names and numbers instead of content.
      if (!this.options.testGrid && !this.options.outlinesOnly) {
        const show = this.drawn.show;
        for (const shape of show.shapes) {
          const glide = this.glides.get(shape.id), shown = shownOnWall(show, shape, this.options.solo);
          if (glide && fadeAlpha(glide.start, now, glide.duration) >= 1) this.glides.delete(shape.id);
          const at = glideNow(glide, now, shape.brightness, shown), alpha = at.alpha * (this.drawn.opacity.get(shape.id) ?? 1), { brightness } = at;
          if (alpha <= 0) continue;
          this.drawShape(brightness === shape.brightness ? shape : { ...shape, brightness }, now, alpha);
        }
      } else this.glides.clear();
    }
    // After the shapes and before the overlays and corners: the guard judges the finished picture, and never the operator's marks.
    if (this.guardPolicy.on || this.limiterFade !== null) this.limitWall();
    if (!this.options.blackout) {
      const overlay = this.overlayPicture();
      if (overlay) gpu.layer(overlay);
    }
    // The wall's last step. The operator's own screen and the test grid are not part of the show picture. One limiter at a
    // time: while the wall limiter above is guarding a Meridian show (or easing away), the area guard stands aside.
    const clock = performance.now();
    const wallLimiting = this.guardPolicy.on || this.limiterFade !== null;
    const guarded = !wallLimiting && this.options.flashGuard === true && !this.options.operator && !this.options.blackout && !this.options.testGrid;
    // Perform's master level dims the whole stage, last of all before the corners; 1 without a show.
    gpu.finish(this.corners, this.masterNow(now), guarded ? (this.guardClock === null ? 0 : (clock - this.guardClock) / 1000) : null);
    this.guardClock = guarded ? clock : null;
    // A fade on a shape that is not being drawn (hidden, a Blocker, test grid, blackout) has nothing to show: it ends,
    // so a still show stops being redrawn.
    for (const id of [...this.fades.keys()]) if (!this.drawnShapes.has(id)) this.endFade(id);
  }

  /**
   * Starts the limiter from the picture the wall is showing now, still held in the stage (black if nothing was drawn yet), so
   * the first frame of a newly guarded show is already limited. Changes nothing on the wall.
   */
  private primeLimiter(): void {
    this.limiterAt = null;
    if (!this.lost && !this.disposed) this.gpu.limitStage(0, 1, true);
  }

  /**
   * One frame of the wall limiter, in the frame it limits. Blackout is black at once, and coming back from it goes through the
   * limiter, so hammering it cannot strobe. Freeze keeps limiting. Switched off, the limit eases away in real time.
   */
  private limitWall(): void {
    const started = performance.now(), dt = this.limiterAt === null ? 0 : Math.min(LIMITER.longestStep, Math.max(0, (started - this.limiterAt) / 1000));
    this.limiterAt = started;
    if (this.limiterFade !== null) {
      // Switched back on part-way, the limit returns at the same pace rather than snapping on in one frame.
      this.limiterFade = stepLimiterFade(this.limiterFade, dt, this.guardPolicy.on);
      if (this.limiterFade === null && !this.guardPolicy.on) { this.limiterAt = null; return; }
    }
    if (!this.gpu.limitStage(dt, this.limiterFade ?? 0, false, this.limiterHolds)) this.limiterFade = null;
    if (this.gpu.limitedArea >= LIMITER.trigger) this.limitingUntil = started + 1500;
    this.guardCost = this.guardCost * .95 + (performance.now() - started) * .05;
  }

  /** The overlays drawn in 2D, and given to the graphics card only when they change. Null when there are none. */
  private overlayPicture(): Texture | null {
    if (this.overlay && this.overlayFor?.show === this.show && this.overlayFor.options === this.optionsKey) return this.overlay.empty ? null : this.overlay.texture;
    this.overlayFor = { show: this.show, options: this.optionsKey };
    const commands = stageCommands(this.show, this.options).filter(c => c.kind !== 'fill' && c.kind !== 'pattern');
    const key = commands.length ? JSON.stringify(commands, (k, v) => (k === 'shape' ? undefined : v)) : '';
    if (this.overlay && this.overlay.key === key) return this.overlay.empty ? null : this.overlay.texture;
    const canvas = this.overlay?.canvas ?? new OffscreenCanvas(STAGE_SIZE.width, STAGE_SIZE.height);
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCommands(ctx, commands);
    const texture = commands.length ? this.gpu.upload(canvas, this.overlay?.texture ?? null) : this.overlay?.texture ?? null;
    this.overlay = { key, canvas, texture, empty: commands.length === 0 };
    return commands.length ? texture : null;
  }

  /** The shape's cached pictures, made again only for what changed. */
  private picturesFor(shape: Shape, palette: string[] | null): Pictures {
    let p = this.pictures.get(shape.id);
    const colour = shape.border.width > 0 ? borderColour(shape, palette) : '';
    if (p && p.shape === shape && p.borderColour === colour) return p;
    const geometry = JSON.stringify([shape.points, shape.holes]);
    if (!p || p.geometry !== geometry) {
      const b = ringBounds([shape.points]);
      const box = { x: b.x0 * STAGE_SIZE.width, y: b.y0 * STAGE_SIZE.height, w: (b.x1 - b.x0) * STAGE_SIZE.width, h: (b.y1 - b.y0) * STAGE_SIZE.height };
      p = { shape, geometry, path: outlinePath(shape), box, coverageKey: '', coverage: p?.coverage ?? null, decorKey: '', decor: p?.decor ?? null, borderColour: '', runKey: '', run: p?.run ?? null, ownKey: '', own: p?.own ?? null, ownFor: null };
    }
    p.shape = shape; p.borderColour = colour;
    const coverageKey = `${fadeKey(shape)}|${geometry}`;
    if (p.coverageKey !== coverageKey) {
      p.coverage = this.gpu.upload(coveragePicture(shape, p.path, p.box), p.coverage);
      p.coverageKey = coverageKey;
      this.edgeBuilds++;
    }
    const decorKey = this.decorKey(shape, palette);
    if (p.decorKey !== decorKey) {
      if (shape.border.width > 0 && !shape.blocker) p.decor = this.gpu.upload(borderPicture(shape, p.path, p.box, borderColour(shape, palette)), p.decor);
      else { this.gpu.free(p.decor); p.decor = null; }
      p.decorKey = decorKey;
    }
    const runKey = shape.border.run && shape.border.width > 0 && !shape.blocker ? JSON.stringify([shape.points, shape.holes, shape.border.width, shape.border.glow]) : '';
    if (p.runKey !== runKey) {
      if (runKey) p.run = this.gpu.upload(borderRunPicture(shape, p.path, p.box), p.run);
      else { this.gpu.free(p.run); p.run = null; }
      p.runKey = runKey;
    }
    this.pictures.set(shape.id, p);
    return p;
  }
  private decorKey(shape: Shape, palette: string[] | null): string {
    return shape.border.width > 0 && !shape.blocker ? JSON.stringify([shape.points, shape.holes, shape.border, borderColour(shape, palette)]) : '';
  }

  /** The shape's own fill when it plays nothing: its plain colour, or its grid pattern (flat through a pin's perspective). */
  private own(shape: Shape, p: Pictures, land: Landing): ShapeDraw['content'] {
    if (shape.fill !== 'grid') return { kind: 'colour', rgba: opaque(shape.colour) };
    const pinned = shape.placement.kind === 'pin' && land.perspective;
    // Unchanged shape: the picture and its key are as they were (a pinned landing depends only on the shape).
    if (p.own && p.ownFor && p.ownFor.shape === shape && p.ownFor.pinned === pinned) return { kind: 'picture', texture: p.own, inv: pinned ? inverseOf(land) : boxInverse(p.box) };
    const corner = (u: number, v: number) => apply(land.h, { x: u, y: v });
    const landed = { w: Math.hypot(corner(1, 0).x - corner(0, 0).x, corner(1, 0).y - corner(0, 0).y), h: Math.hypot(corner(0, 1).x - corner(0, 0).x, corner(0, 1).y - corner(0, 0).y) };
    const key = pinned ? JSON.stringify(['pin', shape.colour, Math.round(landed.w / 16), Math.round(landed.h / 16)]) : JSON.stringify(['box', p.geometry, shape.colour, shape.name]);
    if (p.ownKey !== key) {
      p.own = this.gpu.upload(pinned ? flatPatternPicture(shape, landed) : patternPicture(shape, p.path, p.box), p.own);
      p.ownKey = key;
    }
    p.ownFor = { shape, pinned, w: landed.w, h: landed.h };
    return { kind: 'picture', texture: p.own!, inv: pinned ? inverseOf(land) : boxInverse(p.box) };
  }

  /** Where a shape's border run is: by the show's clock (it holds with Freeze), or the tempo's beats; chasing round its group. */
  private runHeadOf(shape: Shape, now: number): number {
    const signals = this.frozen ? this.frozenSignals : this.signals;
    const beat = signals['tempo.beat'] !== undefined && signals['tempo.phase'] !== undefined ? signals['tempo.beat'] + signals['tempo.phase'] : null;
    const group = shape.groupId ? this.drawn.show.groups.find(g => g.id === shape.groupId) : undefined;
    const offset = group?.chase ? chaseOffsets(this.drawn.show, group.id).get(shape.id) ?? 0 : 0;
    return chaseHead(shape.border.run!, now / 1000, beat, offset);
  }

  /** One shape: what it plays through its placement, its crossfade, its look, its coverage and its border. */
  private drawShape(shape: Shape, now: number, alpha = 1): void {
    const picture = this.pictureOf(shape, this.drawn.show, now);
    if (!picture) return;
    const { p, content, from, mix, decorAlpha, oldBorder } = picture;
    if (!shape.blocker) this.drawnShapes.add(shape.id);
    // Perform's values for this shape: its brightness times the shape's own, and a hue turn. None without a show.
    const perform = shape.blocker ? undefined : this.shapeValues(shape.id, now);
    const tint = rgb(shape.tint), b = shape.blocker ? 1 : shape.brightness * (perform?.brightness ?? 1);
    this.gpu.shape({
      rect: p.box, coverage: p.coverage!, content, from, mix,
      look: shape.blocker ? [1, 1, 1] : [tint[0] * b, tint[1] * b, tint[2] * b],
      decor: p.decor,
      alpha,
      run: p.run && shape.border.run ? { texture: p.run, head: this.runHeadOf(shape, now), length: shape.border.run.length } : null,
      hueDeg: perform?.hueDeg ?? 0,
      decorAlpha,
    });
    // Perform: the border the shape had before this blend fades out over it, with its own run if it had one.
    if (oldBorder) this.gpu.shape({
      rect: p.box, coverage: p.coverage!, content: NOTHING, from: null, mix: 1, look: [1, 1, 1], decor: oldBorder.texture, decorAlpha: oldBorder.alpha, alpha,
      run: oldBorder.run?.shape.border.run ? { texture: oldBorder.run.texture, head: this.runHeadOf(oldBorder.run.shape, now), length: oldBorder.run.shape.border.run.length } : null,
    });
  }

  /** What a shape shows now: its picture through its placement, and during a crossfade the picture it is leaving and how far it has gone. */
  private pictureOf(shape: Shape, show: PlayShow, now: number): { p: Pictures; content: ShapeDraw['content']; from: ShapeDraw['from']; mix: number; decorAlpha: number; oldBorder: { texture: Texture; alpha: number; run: { texture: Texture; shape: Shape } | null } | null } | null {
    const project = shape.sourceId ? this.projects.get(shape.sourceId) : undefined;
    const palette = project?.layers[0]?.palette ?? null;
    const p = this.picturesFor(shape, palette);
    if (p.box.w < 0.5 || p.box.h < 0.5 || !p.coverage) return null;
    const land = landing(shape, show), inv = inverseOf(land);
    const isLive = shape.sourceId === LIVE_SOURCE_ID, isVideo = isVideoId(shape.sourceId);
    const videoSlot = isVideo ? this.videoSlots.get(shape.sourceId!) : undefined;
    const slot = shape.sourceId && !isLive && !isVideo ? this.slots.get(shape.sourceId) : undefined;
    // A source that will not play (failing, over the limit, restarting, or with no composition) plays the shape's own fill.
    const cannotPlay = !isLive && !isVideo && shape.sourceId !== null && (!slot || !slot.renderer || (slot.failedProject !== null && slot.failedProject === project && slot.keptOver !== project) || !project);
    const fill = (): ShapeDraw['content'] => this.own(shape, p, land);
    let content: ShapeDraw['content'];
    if (shape.blocker) content = { kind: 'colour', rgba: [0, 0, 0, 1] };
    else if (shape.sourceId === null || cannotPlay) content = fill();
    // Live covers the place it lands and is cropped, never stretched; until it has a picture the shape plays its fill.
    // A video covers the place it lands, cropped, never stretched; until it plays (or when its file is missing) the fill.
    else if (isVideo) { const t = this.videoTextures.get(shape.sourceId!); content = t && videoSlot ? { kind: 'picture', texture: t, inv: multiply(coverCrop(landingAspect(land), videoSlot.aspect), inv) } : fill(); }
    else if (isLive) content = this.liveTexture ? { kind: 'picture', texture: this.liveTexture, inv: multiply(coverCrop(landingAspect(land), LIVE_ASPECT), inv) } : fill();
    else if (slot?.project && slot.texture) content = { kind: 'picture', texture: slot.texture, inv };
    else content = fill(); // a source not ready yet plays the shape's own fill, never black
    // Stagger: a shape later in its group shows its source a little while ago (until a second is kept, the oldest kept).
    const delay = this.delays.get(shape.id);
    if (delay && content.kind === 'picture' && shape.sourceId && !cannotPlay && !shape.blocker) {
      const live = isVideo ? this.videoTextures.get(shape.sourceId) : isLive ? this.liveTexture : slot?.texture;
      const past = content.texture === live ? this.histories.get(shape.sourceId)?.at(delay) : null;
      if (past) content = { ...content, texture: past };
    }
    // A fade waits for the composition the shape should now play, not one still drawing from before.
    // A fade into Live waits only while Live is starting; a camera that cannot play lets it finish to the fill.
    const ready = shape.blocker || shape.sourceId === null || cannotPlay || (isVideo ? !videoSlot || videoSlot.state !== 'loading' : isLive ? !this.live || this.live.readiness !== 'wait' : (slot?.project === project || (!!project && slot?.keptOver === project)) && !!slot?.texture);
    let from: ShapeDraw['from'] = null, mix = 1, decorAlpha = 1;
    let oldBorder: { texture: Texture; alpha: number; run: { texture: Texture; shape: Shape } | null } | null = null;
    const fade = this.fades.get(shape.id);
    if (fade && !shape.blocker) {
      if (ready && fade.start === null) fade.start = now;
      mix = fade.start === null ? 0 : fadeAlpha(fade.start, now, fade.duration);
      // The old picture sits where the shape's picture sits, unless it brought a place of its own (Perform).
      const place = (aspect?: number) => fade.fromInv ?? (aspect ? multiply(coverCrop(landingAspect(land), aspect), inv) : inv);
      from = typeof fade.from === 'string' ? { kind: 'colour', rgba: opaque(fade.from) } : { kind: 'picture', texture: fade.from, inv: place(fade.fromAspect) };
      // Perform: a look that is still playing keeps moving while the shape leaves it.
      const moving = fade.fromSource ? this.currentOf(fade.fromSource) : null;
      if (moving) from = { kind: 'picture', texture: moving.texture, inv: place(moving.aspect) };
      // Perform: the border comes and goes with the blend. Map's own crossfade leaves it as it is.
      const borders = this.borderAlphas(fade, now);
      decorAlpha = borders.to;
      if (borders.from > 0 && fade.border?.from) oldBorder = { texture: fade.border.from, alpha: borders.from, run: fade.border.run };
      if (mix >= 1) { this.endFade(shape.id); from = null; decorAlpha = 1; oldBorder = null; }
      // Perform's dip: the old picture goes to black by the halfway point, then the new one comes up from black.
      else if (fade.kind === 'dip') {
        const alphas = blendAlphas('dip', mix);
        if (alphas.from > 0 || alphas.to <= 0) { content = BLACK; mix = 1 - alphas.from; }
        else { from = BLACK; mix = alphas.to; }
      }
    }
    return { p, content, from, mix, decorAlpha, oldBorder };
  }
}
