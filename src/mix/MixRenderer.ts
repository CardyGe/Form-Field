/**
 * Two instruments, a blend and the master effects in one graphics context, so nothing leaves the graphics card on the way:
 * deck 1, deck 2 → blend → master effects → picture. Used by the Mix screen and, for the projector, by its own window.
 */
import { glided } from '../core/glide';
import * as THREE from 'three';
import { advanceOrbitalClock, needsClock, type OrbitalClock } from '../core/orbital';
import { isEvolving } from '../core/playback';
import { EFFECTS_LOOP } from '../live/effects';
import { Passes } from '../live/passes';
import { FlashLimiter } from '../map/flash-limiter';
import { advancePhase, loopSeconds, needsPrepare } from '../map/playout';
import type { Signals } from '../react/signals';
import { StudioRenderer } from '../rendering/StudioRenderer';
import type { Project } from '../shared/types';
import { BoardHand } from './board';
import { BLENDS, BOARD, FLAT, SHEET, SIDES, eqGain, gripLayer, gripNow, onAir, type BlendStyle, type Board, type Eq, type Hands, type Side } from './mix';
import { Pace, Rhythm, UNSEEN } from './pace';
import { mixFragment, showFragment } from './shaders';

const TAU = Math.PI * 2;
/** What a frame is made with. */
export interface MixFrame { hands: Hands; style: BlendStyle; follow: boolean; signals: Signals; /** The tempo comes from tap, MIDI or a number, not from the sound. */ externalTempo: boolean }

interface Deck {
  studio: StudioRenderer;
  /** The look it was given. What follows is that look as the hands of Play have it: the same one while they hold nothing. */
  look: Project | null; hand: BoardHand | null;
  /** The look being drawn; the one being got ready; and newer settings of that one, which came meanwhile. */
  project: Project | null; pending: Project | null; latest: Project | null;
  failed: string | null;
  phase: number; clock: OrbitalClock; playing: string | null;
  picture: THREE.Texture | null;
  /** Time since it last drew, for Meridian. */
  since: number;
}
const GUARD_SIZE = [64, 36] as const;
/** How many frames the graphics card may have in hand: with fewer it waits for the page, with more they pile up. */
const IN_HAND = 3;

export class MixRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly passes: Passes;
  private readonly decks: readonly [Deck, Deck];
  private readonly effects: StudioRenderer;
  private master: Project | null = null;
  private readonly mix: THREE.ShaderMaterial;
  private readonly show: THREE.ShaderMaterial;
  private readonly black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private readonly mixed: THREE.WebGLRenderTarget;
  private sheet: THREE.WebGLRenderTarget | null = null;
  /** The finished picture, before the guard and Blackout. */
  private picture: THREE.Texture;
  private time = 0;
  private last: number | null = null;
  private frames = 0;
  /** How large and how often each deck is drawn now. */
  shares = [UNSEEN, UNSEEN] as ReturnType<Pace['shares']>;
  private disposed = false;
  private lost = false;
  blackout = false;
  private eq: readonly [Eq, Eq] = [FLAT, FLAT];
  private readonly pace = new Pace();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly changed: () => void = () => {}) {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    // As StudioRenderer sets up a context of its own: the decks must look here as they do in Create.
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.info.autoReset = false;
    renderer.setClearColor(0, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.passes = new Passes(renderer);
    this.black.needsUpdate = true;
    const deck = (): Deck => ({ studio: new StudioRenderer(canvas, renderer), look: null, hand: null, project: null, pending: null, latest: null, failed: null, phase: 0, clock: { motion: 0, transition: 0 }, playing: null, picture: null, since: 0 });
    this.decks = [deck(), deck()];
    this.effects = new StudioRenderer(canvas, renderer);
    for (const { studio } of this.decks) { studio.buildAfter = this.effects; studio.ensureEnvironment(); }
    this.mix = this.passes.material(mixFragment, { uOne: { value: this.black }, uTwo: { value: this.black }, uFader: { value: 0 }, uAspect: { value: 16 / 9 }, uTime: { value: 0 }, uLevel: { value: new THREE.Vector2(1, 1) }, uEqOne: { value: new THREE.Vector3(1, 1, 1) }, uEqTwo: { value: new THREE.Vector3(1, 1, 1) }, uStyle: { value: 0 } });
    this.show = this.passes.material(showFragment, { uImage: { value: this.black }, uEq: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: 1 }, uRedScale: { value: 1 }, uDark: { value: 0 }, uFlip: { value: 0 } });
    this.mixed = this.passes.target(16, 9);
    this.picture = this.black;
    canvas.addEventListener('webglcontextlost', this.onLost);
    // Listens after the decks do: what they get ready again must not be cleared by them.
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  private readonly onLost = () => { this.lost = true; };
  private readonly onRestored = () => {
    this.lost = false; this.limiter = new FlashLimiter(); this.pendingReads = 0;
    for (const deck of this.decks) { const again = deck.latest ?? deck.pending ?? deck.project; deck.project = deck.pending = deck.latest = deck.picture = null; if (again) this.prepare(deck, again); }
  };

  /** Puts a look on a deck. The one before it plays on until the new one can be drawn; a setting that moves takes effect at once. */
  setDeck(side: Side, project: Project | null, board: Board = BOARD): void {
    const deck = this.decks[side], hand = deck.hand ??= new BoardHand(board);
    deck.look = project; hand.follow(board, 0);
    if (!project) { deck.project = deck.pending = deck.latest = deck.picture = null; deck.failed = null; return; }
    this.take(deck, hand.wear(project));
  }
  private readonly looks = new WeakMap<Project, Project>();
  private take(deck: Deck, project: Project): void {
    this.looks.set(project, deck.look!);
    const heading = deck.latest ?? deck.pending ?? deck.project;
    if (project === heading) return;
    if (deck.pending) { if (!needsPrepare(deck.pending, project)) deck.latest = project; else this.prepare(deck, project); }
    else if (deck.project && !needsPrepare(deck.project, project)) deck.project = project;
    else this.prepare(deck, project);
  }
  private prepare(deck: Deck, project: Project): void {
    deck.pending = project; deck.latest = null;
    if (this.lost) return;
    deck.studio.holdFirstDraw();
    deck.studio.prepare(project).then(() => {
      if (this.disposed || deck.pending !== project) return;
      deck.project = deck.latest ?? project; deck.pending = deck.latest = null; deck.failed = null;
      if (deck.playing !== project.id) {
        deck.playing = project.id; this.pace.fresh(this.decks[0] === deck ? 0 : 1); deck.studio.resetOrbitalPlayback();
        if (isEvolving(project)) deck.phase = 0;
        deck.clock.motion = deck.clock.transition = deck.phase / TAU * loopSeconds(project);
      }
      this.changed();
    }, error => {
      if (this.disposed || deck.pending !== project || this.lost) return;
      deck.pending = deck.latest = null; deck.failed = String((error as Error)?.message ?? error);
      this.changed();
    });
  }
  /** Why a deck could not take the last look it was given. */
  failure(side: Side): string | null { return this.decks[side].failed; }
  /** A deck still getting its look ready. */
  waiting(side: Side): boolean { const { pending, studio } = this.decks[side]; return !!pending || studio.holding; }
  setMaster(project: Project | null): void { this.master = project; }
  /** Every effect that can be raised, on the looks and in the bank, is built. */
  get built(): boolean { return [...this.decks.filter(d => d.project).map(d => d.studio), this.effects].every(studio => studio.allBuilt); }

  /** Where each deck is in its loop, for the projector to carry on from. */
  get phases(): [number, number] { const at = ({ phase, studio, project }: Deck) => (phase + studio.carry.first(project) + TAU) % TAU; return [at(this.decks[0]), at(this.decks[1])]; }
  set phases([one, two]: [number, number]) { this.decks[0].phase = one; this.decks[1].phase = two; }

  private drawDeck(side: Side, frame: MixFrame, now: number, seconds: number, width: number, height: number): void {
    const deck = this.decks[side], board = frame.hands.board?.[side] ?? BOARD, hand = deck.hand ??= new BoardHand(board);
    if (hand.follow(board, seconds) && deck.look) this.take(deck, hand.wear(deck.look));
    const project = deck.project;
    if (!project) return;
    const rate = hand.paceOf(project);
    deck.phase = advancePhase(deck.phase, seconds, project, rate);
    const clocked = needsClock(project), meridian = project.layers.some(l => l.visible && l.kind === 'meridian');
    // How long a loop really lasts at this pace.
    const loop = loopSeconds(project) / Math.max(.05, Math.abs(rate));
    if (clocked) { deck.clock.loop = loop; advanceOrbitalClock(deck.clock, seconds, rate); }
    deck.since += seconds * Math.max(0, rate);
    const { scale, every } = this.shares[side];
    if (deck.picture && (this.frames + side) % every) return;
    width = Math.round(width * scale / 2) * 2; height = Math.round(height * scale / 2) * 2;
    try {
      if (meridian) deck.studio.setPerformanceSignals({ ...frame.signals, 'tempo.external': Number(frame.externalTempo) }, deck.since, this.guard);
      const look = this.looks.get(project) ?? project, gliding = glided(look, now);
      // Told its length, Feedback goes on through a pace that runs backwards or leaps.
      deck.picture = deck.studio.picture(gliding === look ? project : hand.wear(gliding), deck.phase, width, height, { signals: frame.signals, now, externalTempo: frame.externalTempo, ...(rate === 1 ? {} : { loop }) }, true, clocked ? deck.clock : undefined);
      deck.since = 0; deck.studio.warmFinishes(project);
    } catch (error) {
      // Its shaders are still being linked: its last picture stays, and it is tried again on the next frame.
      if (!deck.studio.holding && !this.lost) { deck.failed = String((error as Error)?.message ?? error); this.changed(); }
    }
  }

  /** Frames the graphics card has been given and not finished. */
  private readonly sent: WebGLSync[] = [];
  private readonly rhythm = new Rhythm();
  /** Ask on every refresh, before `draw`: false leaves the picture as it is this time. */
  due(now: number): boolean {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    while (this.sent.length && (this.lost || gl.getSyncParameter(this.sent[0], gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(this.sent.shift()!);
    return this.rhythm.due(now, this.sent.length < IN_HAND, !this.sent.length);
  }
  private send(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.sent.push(sync);
    gl.flush();
  }

  /** Draws the next frame at this size and leaves it on the graphics card for `toCanvas` and the previews. */
  draw(frame: MixFrame, now: number, width: number, height: number): void {
    if (this.lost || this.disposed) return;
    const seconds = this.last === null ? 0 : Math.max(0, (now - this.last) / 1000), step = Math.min(.1, seconds);
    this.last = now; this.time += step; this.frames++;
    this.renderer.info.reset();
    if (this.mixed.width !== width || this.mixed.height !== height) this.mixed.setSize(width, height);
    const seen = SIDES.map(side => !!this.decks[side].project && onAir(frame.hands, side, frame.style)) as [boolean, boolean];
    this.shares = this.pace.shares({ seen, treated: this.picture !== this.mixed.texture && this.picture !== this.black, loading: this.waiting(0) || this.waiting(1) }, seconds * 1000);
    for (const side of SIDES) this.drawDeck(side, frame, now, seconds, width, height);
    const u = this.mix.uniforms;
    u.uOne.value = this.decks[0].picture ?? this.black; u.uTwo.value = this.decks[1].picture ?? this.black;
    u.uFader.value = frame.hands.fader; u.uAspect.value = width / height; u.uTime.value = this.time; u.uStyle.value = BLENDS[frame.style].index;
    (u.uLevel.value as THREE.Vector2).fromArray(frame.hands.levels);
    this.eq = frame.hands.eq;
    (u.uEqOne.value as THREE.Vector3).fromArray(this.eq[0].map(eqGain)); (u.uEqTwo.value as THREE.Vector3).fromArray(this.eq[1].map(eqGain));
    this.passes.draw(this.mix, this.mixed);
    this.picture = this.mixed.texture;
    if (this.master) {
      const grip = gripNow(frame.hands, frame.follow), { pads, thrown } = frame.hands;
      try { this.picture = this.effects.treat(glided(this.master, now), this.mixed.texture, this.time % EFFECTS_LOOP / EFFECTS_LOOP * TAU, width, height, { signals: frame.signals, now }, layer => gripLayer(layer, id => id === thrown ? 1 : grip * (pads[id] ?? 0))) ?? this.picture; }
      catch (error) { console.warn('The master effects could not be drawn.', error); this.master = null; }
    }
    this.limit();
  }

  /** Shows the picture on the canvas, as the room gets it. */
  toCanvas(width: number, height: number): void {
    if (this.lost) return;
    this.size(width, height);
    this.final(this.picture, null, true);
    this.send();
  }
  /** Shows the mix and both decks on the canvas, each this large, laid out as SHEET says. */
  sheetToCanvas(width: number, height: number): void {
    if (this.lost) return;
    this.size(width * 3, height);
    this.drawSheet(null, width * 3, height, false);
    this.send();
  }
  /** The same three pictures as bytes from the top left, for the window that has the controls. */
  async sheetPixels(width: number, height: number): Promise<Uint8ClampedArray<ArrayBuffer> | null> {
    if (this.lost) return null;
    const wide = width * 3;
    if (!this.sheet) { this.sheet = new THREE.WebGLRenderTarget(wide, height, { depthBuffer: false }); this.sheet.texture.colorSpace = THREE.NoColorSpace; }
    this.drawSheet(this.sheet, wide, height, true);
    const pixels = new Uint8Array(wide * height * 4);
    await this.renderer.readRenderTargetPixelsAsync(this.sheet, 0, 0, wide, height, pixels);
    return new Uint8ClampedArray(pixels.buffer);
  }
  private size(width: number, height: number): void {
    const now = this.renderer.getSize(new THREE.Vector2());
    if (now.x !== width || now.y !== height) this.renderer.setSize(width, height, false);
  }
  private drawSheet(to: THREE.WebGLRenderTarget | null, width: number, height: number, flip: boolean): void {
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.show.uniforms.uFlip.value = Number(flip);
    // A deck as it would sound in headphones: its EQ, not its level.
    for (const [part, picture, eq] of [[SHEET.mix, this.picture, FLAT], [SHEET.one, this.decks[0].picture, this.eq[0]], [SHEET.two, this.decks[1].picture, this.eq[1]]] as const) {
      const [x, y, w, h] = part, place = [x * width, (flip ? y : 1 - y - h) * height, w * width, h * height].map(Math.round) as [number, number, number, number];
      if (to) to.viewport.set(...place); else this.renderer.setViewport(...place);
      this.final(picture ?? this.black, to, picture === this.picture, eq);
    }
    this.show.uniforms.uFlip.value = 0;
    if (!to) this.renderer.setViewport(0, 0, width, height);
    this.renderer.autoClear = auto;
  }
  private final(image: THREE.Texture, to: THREE.WebGLRenderTarget | null, room: boolean, eq: Eq = FLAT): void {
    const u = this.show.uniforms;
    (u.uEq.value as THREE.Vector3).fromArray(eq.map(eqGain));
    u.uImage.value = image; u.uGain.value = room ? this.gain : 1; u.uRedScale.value = room ? this.redScale : 1; u.uDark.value = Number(room && this.blackout);
    this.passes.draw(this.show, to);
  }

  // ---- The Output guard, as on Camera: off unless switched on, and nothing else ever holds the light back ----
  private guard = false; private limiter = new FlashLimiter(); private gain = 1; private redScale = 1; private pendingReads = 0; private read = -1;
  private small: THREE.WebGLRenderTarget | null = null;
  set flashGuard(on: boolean) { if (on === this.guard) return; this.guard = on; this.limiter = new FlashLimiter(); this.gain = this.redScale = 1; this.read = -1; }
  /** How much light the guard lets through now: 1 while it holds nothing back. */
  get light(): number { return Math.min(this.gain, this.redScale); }
  private limit(): void {
    if (!this.guard || this.pendingReads >= 6) return;
    if (!this.small) { this.small = new THREE.WebGLRenderTarget(...GUARD_SIZE, { depthBuffer: false }); this.small.texture.colorSpace = THREE.NoColorSpace; }
    const taken = this.time, limiter = this.limiter, pixels = new Uint8Array(GUARD_SIZE[0] * GUARD_SIZE[1] * 4);
    this.final(this.picture, this.small, false);
    this.pendingReads++;
    this.renderer.readRenderTargetPixelsAsync(this.small, 0, 0, ...GUARD_SIZE, pixels).then(() => {
      if (this.disposed || limiter !== this.limiter || taken < this.read) return;
      this.read = taken;
      const held = limiter.push(pixels, ...GUARD_SIZE, taken);
      this.gain = held.gain; this.redScale = held.redScale;
    }).catch(() => {}).finally(() => { this.pendingReads = Math.max(0, this.pendingReads - 1); });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    for (const studio of [this.decks[0].studio, this.decks[1].studio, this.effects]) studio.dispose();
    for (const thing of [this.mixed, this.sheet, this.small, this.mix, this.show, this.black, this.passes, this.renderer]) thing?.dispose();
  }
}
