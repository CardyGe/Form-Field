/**
 * Single hits: a kick, a snare or a hi-hat, each from the rise in its own part of the sound (onsets.ts), the moment it starts.
 * A hit is a rise above that part's own recent spread and a real share of its recent strongest, so a hum or a quiet hiss is none.
 */
export const PULSE_DECAY = 0.15;
const SPREAD = 0.01, STRONGEST = 0.996;

export class HitDetector {
  private mean = 0; private square = 0; private top = 0; private heard = 0;
  private last = -Infinity;
  count = 0;
  /** `gap`: the fewest seconds from one hit to the next. `share`: how strong it must be, against the strongest lately. */
  constructor(private readonly gap: number, private readonly share = 0.4) {}

  /** One hop's rise at time t (seconds). True when a hit starts. */
  update(rise: number, t: number): boolean {
    const spread = Math.sqrt(Math.max(0, this.square - this.mean ** 2));
    const hit = ++this.heard > 15 && rise > 0.12 && rise > this.mean + 1.5 * spread && rise > this.share * this.top && t - this.last >= this.gap;
    this.mean += (rise - this.mean) * SPREAD; this.square += (rise * rise - this.square) * SPREAD;
    this.top = Math.max(rise, this.top * STRONGEST);
    if (hit) { this.last = t; this.count++; }
    return hit;
  }
  /** 1 at a hit, fading over 0.15 s. */
  pulse(t: number): number { return Math.exp(-Math.max(0, t - this.last) / PULSE_DECAY); }
}
