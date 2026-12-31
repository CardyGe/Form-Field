/** How large and how often each deck is drawn, so two instruments at once still make every frame. */
import type { Side } from './mix';

export interface Share { /** Of the picture's width and height. */ scale: number; /** One frame in this many. */ every: number }
/** A deck the room does not see is still worked on: as large as its window on the operator's screen, on every other frame. */
export const UNSEEN: Share = { scale: .5, every: 2 };
/** From the finest down. Past the last sizes the two decks take turns; the fader and the effects still move on every frame. */
const ALONE: readonly Share[] = [{ scale: 1, every: 1 }, { scale: .75, every: 1 }, { scale: .6, every: 1 }, { scale: .5, every: 1 }];
const TOGETHER: readonly Share[] = [{ scale: .75, every: 1 }, { scale: .6, every: 1 }, { scale: .6, every: 2 }, { scale: .5, every: 2 }];
/** Frames looked at together, and how many of them late means it is too much. */
const WINDOW = 20, LATE = 3;
/** How long a size that was too much is not tried again. The fader goes over and back many times in that. */
export const REMEMBERED_MS = 20000;

/** What is on screen now, and so what a late frame says something about. */
export interface Scene { seen: readonly [boolean, boolean]; /** Master effects are in. */ treated: boolean; /** A look is being got ready: frames may come late for that alone. */ loading: boolean }

/**
 * Steps down while frames come late. Every scene keeps its own size, so what the master effects cost never softens the deck they
 * leave behind, and coming back to a scene a while after it was too much tries one size finer: sizes change as the picture does,
 * never by themselves upwards.
 */
export class Pace {
  private readonly levels = new Map<string, number>(); private readonly lowered = new Map<string, number>(); private time = 0;
  private refresh = Infinity; private frames = 0; private late = 0; private now = '';

  private key(seen: readonly [boolean, boolean], treated: boolean): string { return `${seen[0] ? 0 : ''}${seen[1] ? 1 : ''}${treated ? ' treated' : ''}`; }
  /** A new look on a deck: what the last one cost says nothing about it. What is on screen now keeps its size. */
  fresh(side: Side): void { for (const key of this.levels.keys()) if (key !== this.now && key.includes(String(side))) { this.levels.delete(key); this.lowered.delete(key); } }
  /** This frame's shares. `ms` is the time since the frame before it. */
  shares({ seen, treated, loading }: Scene, ms: number): readonly [Share, Share] {
    const both = seen[0] && seen[1], sizes = both ? TOGETHER : ALONE, key = this.key(seen, treated);
    this.time += ms;
    if (key !== this.now) { this.now = key; this.frames = this.late = 0; this.levels.set(key, Math.max(0, (this.levels.get(key) ?? 0) - Number(this.time - (this.lowered.get(key) ?? -Infinity) > REMEMBERED_MS))); }
    // A picture stopped by a hidden window is not a slow one.
    else if (!loading && ms > 4 && ms < 200) {
      this.refresh = Math.min(this.refresh, Math.max(ms, 1000 / 60));
      this.late += Number(ms > this.refresh * 1.5);
      if (++this.frames >= WINDOW) {
        if (this.late >= LATE) { this.levels.set(key, Math.min(sizes.length - 1, this.levels.get(key)! + 1)); this.lowered.set(key, this.time); }
        this.frames = this.late = 0;
      }
    }
    const share = sizes[this.levels.get(key)!];
    return [seen[0] ? share : UNSEEN, seen[1] ? share : UNSEEN];
  }
}

/** The fastest screen on which every other frame is still smooth: slower than this, a screen shows every frame it can get. */
const HALVED_MS = 11;
/** Frames looked at together before the rhythm slows, how many late ones it takes, and how many it must have had time to spare in to quicken. */
const HEARD = 24, UNEVEN = 5, SPARE = 90;
/** It also tries again by itself, as a card with less to do runs slower and never seems to have time: after this long, and each time it was too soon, twice as long. */
const TRY_MS = 2000, TRY_MOST_MS = 32000;

/**
 * When to draw. The graphics card is never given more than it can hold (`room`): given more, it takes several frames at once and then
 * stops for all of them. And where a fast screen cannot be kept up with, it draws on every other refresh: an even 60 looks smoother
 * than 120 and 60 by turns.
 */
export class Rhythm {
  /** One picture in this many refreshes. */
  every = 1;
  private refresh = 1000 / 60; private readonly steps: number[] = []; private last = 0; private drawn = -Infinity; private frames = 0; private late = 0; private spare = 0;
  private since = 0; private wait = TRY_MS;

  /** Whether to draw on this refresh. `room`: the graphics card can take a frame; `idle`: it has finished all it was given. */
  due(now: number, room: boolean, idle: boolean): boolean {
    const step = now - this.last; this.last = now;
    if (step > 200) { this.frames = this.late = this.spare = 0; this.drawn = now; return room; }
    this.steps.push(step);
    if (this.steps.length > 30) { this.refresh = this.steps.sort((a, b) => a - b)[8]; this.steps.length = 0; }
    const gap = now - this.drawn;
    if (this.every > 1) {
      // Done before the next refresh: it could have drawn on that one too.
      if (gap < this.refresh * 1.5) { this.spare = idle ? this.spare + 1 : 0; if (this.spare < SPARE && now - this.since < this.wait) return false; this.every = 1; this.since = now; this.spare = this.frames = this.late = 0; }
    }
    if (!room) return false;
    this.late += Number(this.every === 1 && gap > this.refresh * 1.5);
    if (++this.frames >= HEARD) { if (this.late >= UNEVEN && this.refresh < HALVED_MS) { this.every = 2; this.spare = 0; this.wait = now - this.since < TRY_MS ? Math.min(TRY_MOST_MS, this.wait * 2) : TRY_MS; this.since = now; } this.frames = this.late = 0; }
    this.drawn = now;
    return true;
  }
}
