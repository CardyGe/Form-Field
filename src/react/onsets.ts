/**
 * What starts in the sound, 100 times a second: how much rises in the lows (kick), the middle (snare, clap) and the highs (hats).
 * Runs on every sample, in the audio thread, so a slow picture never costs it a beat. Pure: give it samples, take its hops.
 */
export interface Hop { /** Seconds of sound heard so far, at the end of this hop. */ t: number; low: number; mid: number; high: number; /** RMS. */ level: number }
const SIZE = 1024, BANDS = 30, FROM = 35, TO = 16000;
/** Bands below the first are the kick's, from the second up the hats'. In Hz. */
const KICK_TO = 160, HATS_FROM = 6000;
/** Sound this quiet is silence, whatever the gain would make of it. */
const FLOOR = 4e-4;
export const HOP_SECONDS = .01;

export class OnsetAnalyser {
  private readonly hop: number;
  private readonly ring = new Float32Array(SIZE);
  private at = 0; private since = 0; private heard = 0;
  private readonly window = Float32Array.from({ length: SIZE }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / SIZE));
  private readonly re = new Float32Array(SIZE); private readonly im = new Float32Array(SIZE);
  private readonly cos = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos(2 * Math.PI * i / SIZE));
  private readonly sin = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.sin(2 * Math.PI * i / SIZE));
  private readonly flip = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 1, v = i; b < SIZE; b <<= 1, v >>= 1) r = r << 1 | v & 1; return r; });
  /** First bin of each band, and one past the last. */
  private readonly edges: Uint16Array;
  private readonly parts: Uint8Array;
  private readonly old = [new Float32Array(BANDS), new Float32Array(BANDS)];
  private readonly counts = [0, 0, 0];
  private loud = 0;

  constructor(private readonly rate: number) {
    this.hop = Math.round(rate * HOP_SECONDS);
    const width = rate / SIZE, edges = [Math.max(1, Math.round(FROM / width))];
    // Even in pitch, but never narrower than one bin.
    for (let i = 1; i <= BANDS; i++) edges.push(Math.min(SIZE / 2, Math.max(edges[i - 1] + 1, Math.round(FROM * (TO / FROM) ** (i / BANDS) / width))));
    this.edges = Uint16Array.from(edges);
    this.parts = Uint8Array.from({ length: BANDS }, (_, b) => edges[b] * width < KICK_TO ? 0 : edges[b] * width < HATS_FROM ? 1 : 2);
    for (const part of this.parts) this.counts[part]++;
  }

  push(samples: Float32Array, out: (hop: Hop) => void): void {
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.at] = samples[i]; this.at = (this.at + 1) % SIZE;
      if (++this.since === this.hop) { this.since = 0; this.heard += this.hop; out(this.analyse()); }
    }
  }

  private analyse(): Hop {
    const { re, im, ring, window, flip } = this;
    let power = 0;
    for (let i = 0; i < SIZE; i++) { const v = ring[(this.at + flip[i]) % SIZE]; power += v * v; re[i] = v * window[flip[i]]; im[i] = 0; }
    for (let size = 2; size <= SIZE; size <<= 1) {
      const half = size >> 1, step = SIZE / size;
      for (let from = 0; from < SIZE; from += size) for (let k = 0; k < half; k++) {
        const c = this.cos[k * step], s = this.sin[k * step], a = from + k, b = a + half, r = re[b] * c + im[b] * s, j = im[b] * c - re[b] * s;
        re[b] = re[a] - r; im[b] = im[a] - j; re[a] += r; im[a] += j;
      }
    }
    // A quiet room and a loud club read the same: everything is measured against how loud it has lately been.
    const level = Math.sqrt(power / SIZE);
    this.loud = Math.max(level, this.loud * .9985);
    const gain = 12 / (SIZE / 4 * Math.max(FLOOR, this.loud)), sums = [0, 0, 0], [before, last] = this.old;
    for (let b = 0; b < BANDS; b++) {
      let peak = 0;
      for (let k = this.edges[b]; k < this.edges[b + 1]; k++) peak += re[k] * re[k] + im[k] * im[k];
      const now = Math.log1p(gain * Math.sqrt(peak)), rise = now - before[b];
      if (rise > 0) sums[this.parts[b]] += rise;
      before[b] = now;
    }
    // Against two hops back: a hit's rise lasts longer than one.
    this.old[0] = last; this.old[1] = before;
    const quiet = level < FLOOR;
    return { t: this.heard / this.rate, low: quiet ? 0 : sums[0] / this.counts[0], mid: quiet ? 0 : sums[1] / this.counts[1], high: quiet ? 0 : sums[2] / this.counts[2], level };
  }
}
