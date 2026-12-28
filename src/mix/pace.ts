/** How large and how often each deck is drawn, so two instruments at once still make every frame. */
import type { Side } from './mix';

export interface Share { /** Of the picture's width and height. */ scale: number; /** One frame in this many. */ every: number }
/** A deck nobody sees is only a small picture on the operator's screen. */
export const UNSEEN: Share = { scale: 1 / 3, every: 3 };
/** From the finest down. Past the last sizes the two decks take turns; the fader and the effects still move on every frame. */
const ALONE: readonly Share[] = [{ scale: 1, every: 1 }, { scale: .75, every: 1 }, { scale: .6, every: 1 }, { scale: .5, every: 1 }];
const TOGETHER: readonly Share[] = [{ scale: .75, every: 1 }, { scale: .6, every: 1 }, { scale: .6, every: 2 }, { scale: .5, every: 2 }];
/** Frames looked at together, and how many of them late means it is too much. */
const WINDOW = 20, LATE = 4;

/** Only ever steps down, and starts again with a new look: sizes that went up and down would show. */
export class Pace {
  private readonly alone: [number, number] = [0, 0];
  private together = 0;
  private refresh = Infinity; private frames = 0; private late = 0; private before = -1;

  /** A new look on a deck: what the last one cost says nothing about it. */
  fresh(side: Side): void { this.alone[side] = 0; if (this.before !== 3) this.together = 0; }
  /** This frame's shares. `ms` is the time since the frame before it. */
  shares(seen: readonly [boolean, boolean], ms: number): readonly [Share, Share] {
    const state = Number(seen[0]) + 2 * Number(seen[1]), both = state === 3;
    if (state !== this.before) { this.before = state; this.frames = this.late = 0; }
    // A picture stopped by a load or a hidden window is not a slow one.
    else if (ms > 4 && ms < 200) {
      this.refresh = Math.min(this.refresh, Math.max(ms, 1000 / 60));
      this.late += Number(ms > this.refresh * 1.5);
      if (++this.frames >= WINDOW) {
        if (this.late >= LATE) { if (both) this.together = Math.min(TOGETHER.length - 1, this.together + 1); else if (state) { const side = state - 1; this.alone[side] = Math.min(ALONE.length - 1, this.alone[side] + 1); } }
        this.frames = this.late = 0;
      }
    }
    return [0, 1].map(side => !seen[side] ? UNSEEN : both ? TOGETHER[this.together] : ALONE[this.alone[side]]) as [Share, Share];
  }
}
