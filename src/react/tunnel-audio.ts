import { moves } from './links';
import type { Layer } from '../shared/types';
import type { Signals } from './signals';
import { SPECTRUM_BANDS } from './features';

/** The spectrum's signals, low to high. */
export const SPECTRUM_INPUTS = Array.from({ length: SPECTRUM_BANDS }, (_, i) => `audio.band.${i}`);
export const usesTunnelAudio = (layer: Layer): boolean => layer.visible && layer.kind === 'soundtunnel' && (layer.params.soundReact > 0 || moves(layer, 'soundReact'));

/** 12 s of history: the longest tunnel at the longest Sound delay. */
const RATE = 60, ROWS = RATE * 12, HEARD = .08, HOLD = 2;
const level = (v: number) => Math.max(0, Math.min(1, v || 0));

/** What was heard and when, so a sound can travel down the tunnel. Advanced once a drawn frame, however often a layer is drawn. */
export class TunnelAudio {
  /** 0 is the built-in rhythm, 1 live sound. Eases over, and goes back when the music stops. */
  mix = 0;
  private readonly rows = new Float32Array(ROWS * SPECTRUM_BANDS);
  private head = 0;
  private last: number | undefined;
  private rest = 0;
  private quiet = HOLD;

  advance(signals: Signals, now: number): this {
    // A window that was hidden or held must not write its gap as a burst.
    const dt = this.last === undefined ? 1 / RATE : Math.max(0, Math.min(.12, (now - this.last) / 1000));
    this.last = now;
    let peak = 0;
    for (const input of SPECTRUM_INPUTS) peak = Math.max(peak, level(signals[input]));
    this.quiet = peak > HEARD ? 0 : this.quiet + dt;
    const target = this.quiet < HOLD ? 1 : 0;
    this.mix += (target - this.mix) * (1 - Math.exp(-dt / (target ? .25 : .8)));
    for (this.rest += dt * RATE; this.rest >= 1; this.rest--) {
      const from = this.head * SPECTRUM_BANDS;
      this.head = (this.head + 1) % ROWS;
      const to = this.head * SPECTRUM_BANDS;
      // Rises at once and falls away softly, so the discs do not jitter.
      for (let b = 0; b < SPECTRUM_BANDS; b++) { const v = level(signals[SPECTRUM_INPUTS[b]]) ** 1.3, was = this.rows[from + b]; this.rows[to + b] = was + (v - was) * (v > was ? .6 : .13); }
    }
    return this;
  }

  at(secondsAgo: number, band: number): number {
    const x = Math.max(0, Math.min(ROWS - 2, secondsAgo * RATE + this.rest)), i = Math.floor(x), f = x - i;
    const row = (n: number) => this.rows[((this.head - n + ROWS) % ROWS) * SPECTRUM_BANDS + band];
    return row(i) * (1 - f) + row(i + 1) * f;
  }
}
