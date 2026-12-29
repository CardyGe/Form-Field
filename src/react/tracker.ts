/**
 * Finds the beat in music: how fast it is, and when the next beats fall. From the onsets (onsets.ts) of the last seconds it asks
 * which steady pulse explains them best, four times a second, and carries what it believed on, so a fill or a breakdown does not
 * change its mind. It says how sure it is; the clock (tempo.ts) only follows while it is sure. Pure.
 */
import { HOP_SECONDS, type Hop } from './onsets';

/** `at`: the time of a beat, in the hops' own time. `sure`: 0 to 1. */
export interface BeatEstimate { bpm: number; at: number; sure: number; locked: boolean }

/** A rise is seen this many seconds after the hit it belongs to began. */
const LATE = .012;
const RATE = 1 / HOP_SECONDS, KEPT = 16 * RATE, EVERY = RATE / 4;
/** Tempos weighed against each other, evenly spaced by ear. Just over an octave, so there is one answer to most music. */
export const TRACKED = { min: 78, max: 178 };
const TEMPOS = 120, tempoAt = (i: number) => TRACKED.min * (TRACKED.max / TRACKED.min) ** (i / (TEMPOS - 1));
/** People tap most music near here. It settles half against double where the music leaves both open. */
const USUAL = 124, USUAL_WIDTH = .75;
const PRIOR = Float32Array.from({ length: TEMPOS }, (_, i) => Math.exp(-.5 * (Math.log2(tempoAt(i) / USUAL) / USUAL_WIDTH) ** 2));
/** Seconds listened to for the tempo, and for where the beat falls. */
const TEMPO_SPAN = 8, BEAT_SPAN = 8;
/** How much is believed on from one look to the next. */
const KEEP = .82;
/** Hits between slow beats this strong, against those on them, are beats themselves. */
const HALF = .4;
/** Looks another tempo, or the other half of the beat, must win in a row before it is taken. */
const NEW_TEMPO = 7, NEW_BEAT = 14;
/** A breakdown's rhythm is weaker than the beat before it, and has to last this many times longer: over 8 bars. A new track's kick is as strong. */
const WEAKER = .55, THINNER = .85, WAIT = 5;
/** How like itself music is from beat to beat, to be quite sure. Dance music is .4 to .8, talk and noise under .1. */
const STEADY = .35;
/** Sure enough to follow, and not sure enough to go on following. */
const LOCK = .42, LOSE = .25, LOCK_LOOKS = 4;

export class BeatTracker {
  private readonly pulse = new Float32Array(KEPT);
  private readonly kick = new Float32Array(KEPT);
  /** The same, laid out newest first for one look. */
  private readonly pulses = new Float32Array(KEPT);
  private readonly kicks = new Float32Array(KEPT);
  private n = 0; private t = 0;
  private meanAll = 0; private meanKick = 0;
  private readonly belief = new Float32Array(TEMPOS);
  private readonly fresh = new Float32Array(TEMPOS);
  private readonly like = new Float32Array(4 * RATE + 2);
  private sure = 0; private good = 0; private locked = false;
  private period = 0; private beat = 0;
  /** How much was going on at its fullest, and whether there is much less now: a breakdown. */
  private force = 0; private weak = false; private thin = false;
  private otherTempo = 0; private otherBeat = 0;

  /** One hop. Returns what it believes now, four times a second. */
  push(hop: Hop): BeatEstimate | null {
    const all = hop.low * 1.2 + hop.mid + hop.high * .45, i = this.n++ % KEPT;
    this.t = hop.t;
    this.meanAll += (all - this.meanAll) * .02; this.meanKick += (hop.low - this.meanKick) * .02;
    this.pulse[i] = Math.max(0, all - this.meanAll * 1.1);
    this.kick[i] = Math.max(0, hop.low - this.meanKick * 1.1);
    if (this.n % EVERY || this.n < 2.5 * RATE) return null;
    return this.look();
  }

  /** `ago` hops before the newest, between hops too. */
  private read(from: Float32Array, ago: number): number {
    if (ago < 0 || ago >= Math.min(this.n, KEPT) - 1) return 0;
    const k = Math.floor(ago), f = ago - k;
    return from[k] * (1 - f) + from[k + 1] * f;
  }

  private look(): BeatEstimate | null {
    const span = Math.min(this.n, TEMPO_SPAN * RATE), { like, belief, fresh, pulses } = this;
    for (let k = 0; k < KEPT; k++) { const at = (this.n - 1 - k + 2 * KEPT) % KEPT; pulses[k] = this.pulse[at]; this.kicks[k] = this.kick[at]; }
    // How like itself the sound is, this many hops later.
    let own = 1e-9, mean = 0;
    for (let k = 0; k < span; k++) { const v = pulses[k]; own += v * v; mean += v / span; }
    // Noise is a little like itself at every distance. That much is chance, and counts for nothing.
    const quiet = own < 1e-3 * span, chance = Math.min(.9, mean * mean * span / own);
    for (let lag = 20; lag < like.length; lag++) {
      let sum = 0;
      for (let k = 0; k + lag < span; k++) sum += pulses[k] * (pulses[k + lag] + .5 * (pulses[k + lag + 1] + pulses[k + lag - 1]));
      like[lag] = (sum / own * .5 * span / Math.max(1, span - lag) - chance) / (1 - chance);
    }
    const alike = (lag: number) => { const k = Math.floor(lag), f = lag - k; return k + 1 < like.length ? like[k] * (1 - f) + like[k + 1] * f : 0; };
    let best = 0;
    for (let i = 0; i < TEMPOS; i++) {
      const lag = 60 * RATE / tempoAt(i);
      fresh[i] = quiet ? 0 : Math.max(0, alike(lag) + .8 * alike(2 * lag) + .5 * alike(3 * lag) + .7 * alike(4 * lag)) / 3 * PRIOR[i];
    }
    for (let i = 0; i < TEMPOS; i++) {
      belief[i] = KEEP * belief[i] + (1 - KEEP) * fresh[i];
      if (belief[i] > belief[best]) best = i;
    }
    // How much is going on, over the last bar or two, against the fullest it has lately been.
    let now = 0; const recent = Math.min(span, 3 * RATE);
    for (let k = 0; k < recent; k++) now += pulses[k] ** 2 / recent;
    this.force = Math.max(now, this.force * .997);
    const thin = now < THINNER * this.force;
    // The music is back: what the breakdown's rhythm had won so far does not count.
    if (this.thin && !thin) this.otherBeat = this.otherTempo = 0;
    this.weak = now < WEAKER * this.force; this.thin = thin;
    if (quiet || belief[best] <= 0) { this.sure *= .8; return this.answer(); }

    let period = 60 * RATE / tempoAt(best);
    if (tempoAt(best) * 2 <= TRACKED.max && this.isHalf(period)) period /= 2;
    const near = this.period > 0 && Math.abs(period / this.period - 1) < .035;
    if (!this.period) this.take(period);
    else if (near) this.otherTempo = 0;
    else {
      // Another tempo: only once it has gone on winning. Half and double, and a breakdown, have to win for longer.
      const ratio = Math.abs(Math.log2(period / this.period)), sameMusic = Math.abs(ratio - 1) < .05;
      if (++this.otherTempo >= NEW_TEMPO * (sameMusic || this.weak ? WAIT : 1) || !this.locked && !this.weak) this.take(period);
    }
    const steady = (alike(this.period) + alike(2 * this.period) + alike(4 * this.period)) / 3;
    this.sure += (Math.max(0, Math.min(1, steady / STEADY)) - this.sure) * .15;
    this.good = this.sure > LOCK ? this.good + 1 : 0;
    this.locked = this.locked ? this.sure > LOSE : this.good >= LOCK_LOOKS;
    // With hardly a beat to hear, as in a breakdown, it counts on at the tempo it had.
    if (steady > STEADY * .35 || !this.weak) this.fit();
    return this.answer();
  }

  /** The gaps between these slow beats hold hits as strong as the beats do: the music goes twice as fast. */
  private isHalf(period: number): boolean {
    const beats = Math.max(4, Math.floor(Math.min(this.n, BEAT_SPAN * RATE) / period) - 1); let top = -1, ago = 0;
    for (let a = 0; a < period; a++) { const v = this.comb(period, a, beats); if (v > top) { top = v; ago = a; } }
    let between = 0;
    for (let d = -3; d <= 3; d++) between = Math.max(between, this.comb(period, (ago + period / 2 + d) % period, beats));
    return between > HALF * top;
  }

  private take(period: number): void { this.period = period; this.beat = -1; this.otherTempo = this.otherBeat = 0; this.good = 0; this.locked = false; }

  /** How much of the sound falls on a beat with this period, the last of them `ago` hops back. The kick counts most. */
  private comb(period: number, ago: number, beats: number): number {
    let sum = 0, weight = 0;
    for (let k = 0; k < beats; k++) {
      const at = ago + k * period, w = 1 - .5 * k / beats;
      sum += w * (this.read(this.pulses, at) + 1.4 * this.read(this.kicks, at) + .5 * (this.read(this.pulses, at - 1) + this.read(this.pulses, at + 1))); weight += w;
    }
    return sum / weight;
  }

  /** The exact period, and where the beat falls. */
  private fit(): void {
    const beats = Math.max(4, Math.min(Math.floor(Math.min(this.n, BEAT_SPAN * RATE) / this.period) - 1, 24));
    // The best phase at the period as it is, then both together, finely, around it.
    let top = -1, ago = 0; const steps = Math.floor(this.period), seen = new Float32Array(steps);
    for (let a = 0; a < steps; a++) { const v = seen[a] = this.comb(this.period, a, beats); if (v > top) { top = v; ago = a; } }
    if (this.beat >= 0) {
      // Where the beat was believed to be, as hops back from now. A stronger one elsewhere has to go on being stronger.
      const held = (((this.n - this.beat) % this.period) + this.period) % this.period;
      let own = 0, mine = held;
      for (let d = -5; d <= 5; d++) { const a = (held + d + this.period) % this.period, v = seen[Math.floor(a) % steps]; if (v > own) { own = v; mine = Math.floor(a) % steps; } }
      const away = Math.abs(((ago - held) / this.period + 1.5) % 1 - .5) * this.period > 6;
      if (away && (this.locked || this.weak) && (++this.otherBeat < NEW_BEAT * (this.thin ? WAIT : 1) || top < own * 1.15)) { ago = mine; if (this.thin) return; }
      else { this.otherBeat = 0; if (this.weak && Math.abs(ago - held) > 2) return; }
    }
    let found = { v: -1, p: this.period, a: ago };
    for (let p = -20; p <= 20; p++) {
      const period = this.period * (1 + p * .001 * (this.locked ? .35 : 1));
      for (let a = -3; a <= 3; a += .5) { const v = this.comb(period, ago + a < 0 ? ago + a + period : ago + a, beats); if (v > found.v) found = { v, p: period, a: ago + a }; }
    }
    // What is found is taken part of the way, so the tempo shown is steady.
    this.period += (found.p - this.period) * (this.locked ? .15 : .6);
    this.beat = this.n - found.a;
  }

  private answer(): BeatEstimate | null {
    if (this.sure <= LOSE) this.locked = false;
    if (!this.period || this.beat < 0) return null;
    return { bpm: 60 * RATE / this.period, at: this.t - (this.n - this.beat) * HOP_SECONDS - LATE, sure: this.sure, locked: this.locked };
  }
}
