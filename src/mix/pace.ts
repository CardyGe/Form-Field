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

/** What is on screen now, and so what a late frame says something about. */
export interface Scene { seen: readonly [boolean, boolean]; /** Master effects are in. */ treated: boolean; /** A look is being got ready: frames may come late for that alone. */ loading: boolean }

/**
 * Steps down while frames come late. Every scene keeps its own size, so what the master effects cost never softens the deck they
 * leave behind, and coming back to a scene tries one size finer: sizes change as the picture does, never by themselves upwards.
 */
export class Pace {
  private readonly levels = new Map<string, number>();
  private refresh = Infinity; private frames = 0; private late = 0; private now = '';

  private key(seen: readonly [boolean, boolean], treated: boolean): string { return `${seen[0] ? 0 : ''}${seen[1] ? 1 : ''}${treated ? ' treated' : ''}`; }
  /** A new look on a deck: what the last one cost says nothing about it. What is on screen now keeps its size. */
  fresh(side: Side): void { for (const key of this.levels.keys()) if (key !== this.now && key.includes(String(side))) this.levels.delete(key); }
  /** This frame's shares. `ms` is the time since the frame before it. */
  shares({ seen, treated, loading }: Scene, ms: number): readonly [Share, Share] {
    const both = seen[0] && seen[1], sizes = both ? TOGETHER : ALONE, key = this.key(seen, treated);
    if (key !== this.now) { this.now = key; this.frames = this.late = 0; this.levels.set(key, Math.max(0, (this.levels.get(key) ?? 0) - 1)); }
    // A picture stopped by a hidden window is not a slow one.
    else if (!loading && ms > 4 && ms < 200) {
      this.refresh = Math.min(this.refresh, Math.max(ms, 1000 / 60));
      this.late += Number(ms > this.refresh * 1.5);
      if (++this.frames >= WINDOW) {
        if (this.late >= LATE) this.levels.set(key, Math.min(sizes.length - 1, this.levels.get(key)! + 1));
        this.frames = this.late = 0;
      }
    }
    const share = sizes[this.levels.get(key)!];
    return [seen[0] ? share : UNSEEN, seen[1] ? share : UNSEEN];
  }
}
