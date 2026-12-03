/**
 * Previews of looks (Library presets and the show's own compositions), made with one StudioRenderer: a still of each,
 * made the first time it is asked for and kept while the app is open (the newest 96), and a moving preview of one
 * look at a time (on hover).
 * The renderer, and its graphics context, is given back when the browser closes.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { performService } from '../perform/service';
import { StudioRenderer } from '../rendering/StudioRenderer';
import { presetComposition } from '../map/editor';
import { advancePhase, loopSeconds } from '../map/playout';
import { advanceOrbitalClock, hasOrbital, hasRings, type OrbitalClock } from '../core/orbital';
import type { Project } from '../shared/types';
import { remember } from '../looks/preview-keys';

const SIZE = { width: 192, height: 108 };
const stills = new Map<string, string>();
const PREVIEW_SEED = 4242;
const STILL_LIMIT = 96;
const stillListeners = new Set<() => void>();

export class LookPreviews {
  private canvas = document.createElement('canvas');
  private renderer: StudioRenderer | null = null;
  private queue: { key: string; project: Project; done: (url: string | null) => void }[] = [];
  private busy = false;
  private moving: { key: string; target: HTMLCanvasElement; project: Project | null; phase: number; last: number } | null = null;
  private raf = 0;
  private disposed = false;

  private get studio(): StudioRenderer | null {
    if (!this.renderer && !this.disposed) { try { this.renderer = new StudioRenderer(this.canvas); } catch { this.renderer = null; } }
    return this.renderer;
  }

  /** A still of the preset, as an image URL; from memory when it has been made before. */
  still(id: string): Promise<string | null> {
    const key = `preset:${id}`, held = stills.get(key);
    if (held) return Promise.resolve(held);
    const project = presetComposition(id, PREVIEW_SEED);
    return project ? this.stillOf(key, project) : Promise.resolve(null);
  }
  static known(id: string): string | undefined { return stills.get(`preset:${id}`); }
  static held(key: string): string | undefined { return stills.get(key); }

  /** A still of any composition, as an image URL, kept under `key`; from memory when it has been made before. */
  stillOf(key: string, project: Project): Promise<string | null> {
    const held = stills.get(key);
    if (held) return Promise.resolve(held);
    return new Promise(done => { this.queue.push({ key, project, done }); void this.next(); });
  }

  private async next(): Promise<void> {
    if (this.busy || this.moving) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    try {
      const project = job.project, studio = this.studio;
      // Morphogen grows from nothing, so its first frame is black: the browser shows the instrument's picture instead.
      if (!studio || this.disposed || project.layers.some(l => l.kind === 'morphogen')) { job.done(null); return; }
      await studio.prepare(project);
      if (this.disposed) { job.done(null); return; }
      // A little way into the loop, where most looks have something on screen.
      studio.render(project, Math.PI * 0.6, SIZE.width, SIZE.height);
      const copy = document.createElement('canvas'); copy.width = SIZE.width; copy.height = SIZE.height;
      copy.getContext('2d')!.drawImage(this.canvas, 0, 0, SIZE.width, SIZE.height);
      const url = copy.toDataURL('image/jpeg', 0.82);
      remember(stills, job.key, url, STILL_LIMIT);
      for (const listener of stillListeners) listener();
      job.done(url);
    } catch { job.done(null); }
    finally { this.busy = false; if (!this.disposed) void this.next(); }
  }

  /** Plays the preset into `target` until stop() (stills wait meanwhile). */
  play(id: string, target: HTMLCanvasElement): void {
    const project = presetComposition(id, PREVIEW_SEED);
    if (project) this.playProject(`preset:${id}`, project, target); else this.stop();
  }

  /** Plays any composition into `target` until stop() (stills wait meanwhile). */
  playProject(key: string, project: Project, target: HTMLCanvasElement): void {
    this.stop();
    const studio = this.studio;
    if (!studio) return;
    const moving = { key, target, project: null as Project | null, phase: Math.PI * 0.6, last: performance.now(), clock: { motion: 0, transition: 0 } as OrbitalClock };
    this.moving = moving;
    void studio.prepare(project).then(() => { if (this.moving === moving) moving.project = project; }).catch(() => {});
    const loop = (now: number) => {
      if (this.moving !== moving) return;
      this.raf = requestAnimationFrame(loop);
      if (!moving.project) return;
      moving.phase = advancePhase(moving.phase, (now - moving.last) / 1000, moving.project, 1);
      // Rings play live on their own clock (Endless keeps going, the cap sees the real loop); Orbital previews stay as they were.
      const clock = hasRings(moving.project) && !hasOrbital(moving.project) ? moving.clock : undefined;
      if (clock) { advanceOrbitalClock(clock, (now - moving.last) / 1000, 1); clock.loop = loopSeconds(moving.project); }
      moving.last = now;
      try {
        studio.render(moving.project, moving.phase, SIZE.width, SIZE.height, undefined, true, clock);
        target.getContext('2d')?.drawImage(this.canvas, 0, 0, target.width, target.height);
      } catch { /* a preview that cannot draw just stays still */ }
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    if (this.moving) { this.moving = null; void this.next(); }
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    for (const job of this.queue.splice(0)) job.done(null);
    this.renderer?.dispose();
    (this.canvas.getContext('webgl2') ?? this.canvas.getContext('webgl'))?.getExtension('WEBGL_lose_context')?.loseContext();
    this.renderer = null;
  }
}

// Perform's clip frames show a look small while the library may be closed: one shared renderer, made only on first need
// and given back when a show starts, so a running show keeps the GPU. During a show only stills already made are shown.
let thumbMaker: LookPreviews | null = null;
const subscribeStills = (listener: () => void) => { stillListeners.add(listener); return () => { stillListeners.delete(listener); }; };

/** The still held under `key`, made now when it is missing and `canMake` (never while a show runs). */
export function useStill(key: string | null, project: Project | undefined, canMake: boolean): string | null {
  const url = useSyncExternalStore(subscribeStills, () => (key ? stills.get(key) ?? null : null));
  useEffect(() => {
    if (!canMake && thumbMaker) { thumbMaker.dispose(); thumbMaker = null; }
    if (!key || !project || url || !canMake) return;
    thumbMaker ??= new LookPreviews();
    void thumbMaker.stillOf(key, project);
  }, [key, project, url, canMake]);
  return url;
}

/**
 * One preview renderer for a browser of looks, shared by all its cards: made when the browser shows (its graphics context
 * only on the first still), given back when it hides, and held back at once while a show runs. Null while a show runs.
 */
export function useBrowserPreviews(): LookPreviews | null {
  const running = useSyncExternalStore(fn => performService().subscribe(fn), () => performService().running);
  const [previews, setPreviews] = useState<LookPreviews | null>(null);
  useEffect(() => {
    if (running) return;
    const made = new LookPreviews();
    setPreviews(made);
    return () => { made.dispose(); setPreviews(null); };
  }, [running]);
  return previews;
}
