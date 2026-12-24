/**
 * Live in Map: the one Live a show plays, on the projector (or on the operator screen while the output is closed).
 * It runs the Live screen's look with its own camera on its own canvas, at Live's own 16:9 size; the compositor
 * uploads that canvas once a frame and lays it on every shape that plays Live. Until it has a picture made with the
 * camera running, it gives none, and those shapes play their own fill: never black while the camera or people-finding
 * starts. A camera that cannot play (refused, missing, lost) also leaves the shapes on their fill.
 */
import { Stage } from '../live/Stage';
import { usesCamera, usesPeople, type LiveSettings } from '../live/settings';
import type { SourceState } from '../live/source';
import type { Signals } from '../react/signals';
import type { Gpu, Texture } from './gpu';
import type { MorphogenPlay } from '../morphogen/play';
import { liveReadiness, type LiveReadiness } from './liveReady';
import { LIMITER } from '../meridian/wall-limiter';
import type { MidimixStatus } from '../morphogen/midimix-mode';

/** Live draws at this shape whatever its quality. */
export const LIVE_ASPECT = 16 / 9;

export class LiveSlot {
  state: SourceState = { status: 'idle' };
  /** Its own graphics context was lost: the compositor makes a new Live. */
  broken = false;
  private readonly canvas = document.createElement('canvas');
  private readonly stage: Stage;
  private texture: Texture | null = null;
  private uploaded = -1;
  /** framesDrawn when the camera last came up: only frames drawn after it carry the camera's picture. */
  private runningSince = Number.POSITIVE_INFINITY;
  private frozen = false;
  private fileChosen = false;
  /** Whether the last frame() uploaded a new picture (the stage must be drawn again). */
  fresh = false;
  /** Until when the footer says Live's flash limiter is limiting, held briefly as the wall's own is. */
  private limitingUntil = 0;

  constructor(private readonly gpu: Gpu, settings: LiveSettings) {
    this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.broken = true; });
    this.stage = new Stage(this.canvas, { preserveDrawingBuffer: true });
    this.stage.onState = state => {
      if (state.status === 'running' && this.state.status !== 'running') this.runningSince = this.stage.renderer.framesDrawn;
      if (state.status !== 'running') this.runningSince = Number.POSITIVE_INFINITY;
      this.state = state;
    };
    this.setSettings(settings);
  }

  setSettings(settings: LiveSettings): void {
    // The Live screen's Blackout and setup views never reach Map's projector.
    this.stage.renderer.view = 'art';
    this.stage.renderer.blackout = false;
    // The wall guards the finished stage, so Live is not limited twice.
    this.stage.renderer.flashGuard = false;
    // A video file plays on the Live screen only. Here Live waits on the test pattern, unseen; its shapes play their fill.
    this.fileChosen = settings.source.kind === 'file';
    this.stage.apply(this.forMap(settings));
  }

  /** Map lays Live on shapes, so Camera's Reverse, which needs Live to be the whole wall, stays off here. */
  private forMap(settings: LiveSettings): LiveSettings {
    return { ...settings, reverse: { ...settings.reverse, on: false },
      source: settings.source.kind === 'file' ? { kind: 'test', deviceId: settings.source.deviceId } : settings.source };
  }

  /** Meridian's flash limiter follows the wall's guard: on while the show's played Meridian looks have theirs on. */
  setGuard(on: boolean): void { this.stage.renderer.meridianGuard = on; }
  setSignals(signals: Signals): void { if (!this.frozen) this.stage.renderer.signals = signals; }
  /** Freeze holds Live's picture where it is. */
  setFrozen(on: boolean): void {
    if (on === this.frozen) return;
    this.frozen = on;
    if (on) this.stage.renderer.stop(); else this.stage.renderer.start();
  }
  clear(): void { this.stage.renderer.clear(); }
  captureRoom(): void { this.stage.renderer.captureRoom(); }
  retry(settings: LiveSettings): void { this.stage.retry(this.forMap(settings)); }

  /** What is being performed, carried across a rebuilt Live. */
  get morphogenPlay(): MorphogenPlay { return this.stage.renderer.morphogenPlay; }
  set morphogenPlay(play: MorphogenPlay) { this.stage.renderer.morphogenPlay = play; }

  /** Morphogen mode on the MIDImix, for the operator's screen. */
  get midimix(): MidimixStatus | null { return this.stage.renderer.midimix; }

  get readiness(): LiveReadiness {
    const settings = this.stage.renderer.settings, people = this.stage.renderer.peopleDiagnostics();
    return liveReadiness(this.state, { file: this.fileChosen, needsCamera: usesCamera(settings), warming: !this.stage.renderer.lookReady, needsPeople: usesPeople(settings), peopleLoading: people.status === 'loading' || (people.status as { state?: string } | null)?.state === 'loading',
      drawnSinceRunning: this.stage.renderer.framesDrawn - this.runningSince, hasPicture: this.texture !== null });
  }

  /** The picture to draw this frame: uploaded when Live has drawn a new one, else the last; null until Live can play. */
  frame(): Texture | null {
    this.fresh = false;
    const readiness = this.broken ? 'cannot' : this.readiness;
    if (readiness === 'hold') return this.texture;
    if (readiness !== 'play') return null;
    const drawn = this.stage.renderer.framesDrawn;
    if (this.stage.renderer.limitedArea >= LIMITER.trigger) this.limitingUntil = performance.now() + 1500;
    if (drawn !== this.uploaded && this.canvas.width > 0) {
      this.texture = this.gpu.upload(this.canvas, this.texture);
      this.uploaded = drawn;
      this.fresh = true;
    }
    return this.texture;
  }
  /** Live's own flash limiter while it plays Meridian, for Map's footer: null for the other looks. */
  get limiter(): { limiting: boolean; error: string | null } | null {
    const renderer = this.stage.renderer;
    if (renderer.settings.look !== 'meridian') return null;
    return { limiting: performance.now() < this.limitingUntil, error: renderer.limiterError };
  }
  /** The picture on the wall now, for a fade away from Live. */
  get current(): Texture | null { const r = this.readiness; return r === 'play' || r === 'hold' ? this.texture : null; }

  dispose(): void {
    // Its canvas is never used again: the context goes back now, not when collected, so making Live again later never
    // pushes the projector's own context out.
    this.broken = true;
    this.stage.dispose();
    try { this.stage.renderer.loseContext(); } catch { /* already gone */ }
    if (this.texture) this.gpu.free(this.texture);
    this.texture = null;
  }
}
