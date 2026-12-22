/**
 * Sound features, from one analyser frame: the energy of the bass, mids and highs, and a level.
 * AutoGain turns each into 0..1 by following its own recent peak, so a quiet room and a loud club both use the full range.
 */
export interface Bands { bass: number; mids: number; highs: number }
export const BANDS = { bass: [20, 150], mids: [150, 2000], highs: [2000, 12000] } as const;

/** RMS of the bins' amplitudes in each band. `db`: the analyser's frequency data in decibels, fftSize / 2 bins. */
export function bandEnergies(db: Float32Array, sampleRate: number, fftSize: number): Bands {
  const width = sampleRate / fftSize;
  const band = ([lo, hi]: readonly [number, number]) => {
    const a = Math.max(1, Math.floor(lo / width)), b = Math.min(db.length - 1, Math.ceil(hi / width));
    let sum = 0, n = 0;
    for (let i = a; i <= b; i++) { const amp = Math.pow(10, db[i] / 20); if (Number.isFinite(amp)) sum += amp * amp; n++; }
    return n ? Math.sqrt(sum / n) : 0;
  };
  return { bass: band(BANDS.bass), mids: band(BANDS.mids), highs: band(BANDS.highs) };
}

/** The finer spectrum Sound Tunnel draws: this many bands, evenly spaced by pitch from 40 Hz to 12 kHz. */
export const SPECTRUM_BANDS = 16;
const SPECTRUM_LOW = 40, SPECTRUM_HIGH = 12000;

/** RMS amplitude in each spectrum band. Music is far weaker higher up, so higher bands are lifted to be seen at all. */
export function spectrumBands(db: Float32Array, sampleRate: number, fftSize: number): number[] {
  const width = sampleRate / fftSize, edge = (i: number) => SPECTRUM_LOW * (SPECTRUM_HIGH / SPECTRUM_LOW) ** (i / SPECTRUM_BANDS);
  return Array.from({ length: SPECTRUM_BANDS }, (_, i) => {
    const a = Math.max(1, Math.floor(edge(i) / width)), b = Math.min(db.length, Math.max(a + 1, Math.floor(edge(i + 1) / width)));
    let sum = 0;
    for (let k = a; k < b; k++) { const amp = Math.pow(10, db[k] / 20); if (Number.isFinite(amp)) sum += amp * amp; }
    return b > a ? Math.sqrt(sum / (b - a)) * (edge(i + .5) / 1000) ** .6 : 0;
  });
}

/** RMS of a frame of samples. */
export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const v of samples) sum += v * v;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** Follows a signal's recent peak (rising at once, falling over about 8 s) and gives the signal over it, 0..1. */
export class AutoGain {
  private peak = 0;
  constructor(private readonly fallSeconds = 8, private readonly floor = 2e-3) {}
  update(value: number, dt: number): number {
    const v = Number.isFinite(value) && value > 0 ? value : 0;
    this.peak = Math.max(v, this.peak * Math.exp(-Math.max(0, dt) / this.fallSeconds));
    return Math.min(1, v / Math.max(this.peak, this.floor));
  }
}

/**
 * Turns the spectrum into 0..1. Each band follows mostly its own recent peak, so hi-hats show beside a heavy kick, and partly the
 * loudest band's, so the music keeps its shape. A band far below the rest stays down, or its noise would be drawn as music.
 */
export class SpectrumGain {
  private readonly peaks = new Array<number>(SPECTRUM_BANDS).fill(0);
  constructor(private readonly fallSeconds = 8, private readonly floor = 2e-3) {}
  update(bands: number[], dt: number): number[] {
    const fall = Math.exp(-Math.max(0, dt) / this.fallSeconds), clean = bands.map(v => Number.isFinite(v) && v > 0 ? v : 0);
    clean.forEach((v, i) => { this.peaks[i] = Math.max(v, this.peaks[i] * fall); });
    const loudest = Math.max(this.floor, ...this.peaks);
    return clean.map((v, i) => Math.min(1, v / (Math.max(this.peaks[i], loudest * .015) ** .8 * loudest ** .2)));
  }
}
