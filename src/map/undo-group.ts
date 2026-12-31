/**
 * Undo grouping for Map's Look tab: every change during one drag (or one held key) is one undo step; every change
 * outside a drag (a reset, a typed value, a choice) is a step of its own. Keys never repeat, even across panels.
 */
let next = 0;
const BURST_MS = 600;
/** The merge key of an Auto run's later changes: no step of Undo, and they leave Redo and the step a hand is making alone. Taking back the run's first change takes these back too. */
export const NO_STEP = '+no-step';
export class EditGrouper {
  private current: number | null = null;
  /** A drag, or a held key (whose repeats each begin again): one step until it ends. */
  begin(): void { this.current ??= ++next; }
  end(): void { this.current = null; }
  /** The merge key for an edit to `what` now. */
  key(what: string): string { return `${what}#${this.current ?? ++next}`; }
  private last = { what: '', at: -Infinity, step: 0 };
  /** The merge key for edits that come in bursts with no end to hear of (a held arrow key, a colour picker): one step until they rest for BURST_MS. */
  burst(what: string, now = performance.now()): string {
    this.last = { what, at: now, step: what === this.last.what && now - this.last.at <= BURST_MS ? this.last.step : ++next };
    return `${what}#${this.last.step}`;
  }
}
