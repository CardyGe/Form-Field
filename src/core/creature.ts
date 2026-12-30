/**
 * Creature on the beat. Everything is worked out from the place in the loop, so any loop closes exactly and an export is the same
 * drawings. CreatureHold adds what only a live picture has: a new creature waits for the beat, and the old one bursts to make room.
 */
import { BODIES, GROWN, cl, mix, type Shape, type When } from './creature-bodies';

export const CREATURE_BODIES = ['Any', ...BODIES];
export const CREATURE_CROSSINGS = ['Sometimes', 'Never', ...BODIES];
type Params = Record<string, number>;
/** Which one it is, before the loop's own cast is counted in. */
export interface Who { body: number; cross: number; who: number; seed: number }
/** One drawing: who, and when. */
export interface CreatureFrame { id: number; body: number; t: number; when: When; shape: Shape; phase: number; drawing: string }

/** Moments of a life, an eighth of it apart: key poses land on the beat, and the skin bursts on the first beat of a bar. */
const LIFE = [0, .12, .264, .408, .552, .696, .78, .81], LOOSE = .68, BURST = .81;
export const loopBeats = (p: Params) => 4 * Math.max(1, Math.round(p.critBars));
const whoIs = (p: Params, extra = 0): Who => ({ body: Math.round(p.critBody), cross: Math.round(p.critCross), who: Math.round(p.critWho) + extra, seed: p.seed % 100_003 });
const same = (a: Who, b: Who) => a.body === b.body && a.cross === b.cross && a.who === b.who && a.seed === b.seed;
/** A creature's own number, and its body: Any walks through every body before one comes back. */
export function individual(w: Who, place: number): { id: number; body: number } {
  const n = w.who + place;
  return { id: (n * 7919 + w.seed) % 100_003, body: w.body > 0 ? w.body - 1 : (w.seed + n * 5) % BODIES.length };
}

interface Moment { place: number; t: number; te: number; m?: number }
/** How the beats of a loop are shared out. Each creature starts on a bar. */
function share(p: Params, beat: number) {
  const bars = loopBeats(p) / 4, cast = Math.min(Math.max(1, Math.round(p.critCast)), bars), start = (k: number) => 4 * Math.round(k * bars / cast);
  let place = 0; while (place < cast - 1 && beat >= start(place + 1)) place++;
  return { cast, place, since: beat - start(place), beats: start(place + 1) - start(place) };
}
const burstBeats = (p: Params, beats: number) => p.critLife >= .5 ? beats / 8 : Math.min(2, beats / 4);
function moment(p: Params, beat: number, L: number): Moment {
  const { cast, place, since, beats } = share(p, beat), burst = burstBeats(p, beats), before = (place + cast - 1) % cast;
  if (p.critLife >= .5) {
    if (since < burst) return { place: before, t: BURST, te: mix(BURST, 1, since / burst) };
    const a = Math.min(since / burst - 1, 7), i = Math.min(6, Math.floor(a)), t = mix(LIFE[i], LIFE[i + 1], a - i); return { place, t, te: t };
  }
  const m = beat / L % 1;
  if (cast < 2) return { place, t: GROWN, te: GROWN, m };
  if (since < burst) return { place: before, t: GROWN, te: mix(BURST, 1, since / burst), m };
  const t = GROWN * cl((since - burst) / Math.min(4, beats / 2)), lead = cl(since - beats + 1);
  return { place, t, te: lead > 0 ? mix(LOOSE, BURST, lead) : t, m };
}

/** One layer's live memory. */
export class CreatureHold {
  private now: Who | null = null; private asked: Who | null = null;
  private extra = 0; private pressed = false;
  /** Beats since the first picture, the beat last drawn, and how far the loop was moved so that a new creature starts at its beginning. */
  private at = 0; private last = 0; private beats = 0; private off = 0; private born = -99;
  private swap: { end: number } | null = null;

  frame(p: Params, beat: number, L: number, playing: boolean): { who: Who; moment: Moment } {
    const press = p.critNext >= .5; let step = this.beats === L ? (beat - this.last + L) % L : 0;
    // A clock that follows a heard beat may step back a little: that is standing still, not a jump.
    if (playing && step > L - 1) step = 0;
    // A loop of another length: it goes on at the same moment of its life.
    if (this.beats !== L) this.off = this.beats ? Math.round(this.off * L / this.beats) : 0;
    // Stopped where it was, it stays as it was; moved by hand it is the plain loop again. After a long stall the show goes on with whoever was next.
    if (this.now && (playing ? step > 2 : step !== 0)) this.reset(playing);
    if (playing && press && !this.pressed && this.now) this.extra++;
    this.pressed = press; this.at += step; this.last = beat; this.beats = L;
    const want = whoIs(p, this.extra);
    // Paused, a choice shows at once: there is no beat to wait for.
    if (!this.now || p.critSwap < .5 || !playing && !same(this.asked ?? want, want)) { this.swap = null; this.now = want; }
    this.asked = want;
    if (same(this.now, want)) { if (this.swap && this.at < this.swap.end) this.swap = null; }
    else if (!this.swap) { const grid = p.critSwap < 1.5 ? 1 : 4; this.swap = { end: this.at + grid - beat % grid }; }
    if (this.swap && this.at >= this.swap.end + 2) {
      const late = this.at - this.swap.end - 2, opening = burstBeats(p, share(p, 0).beats);
      this.now = want; this.swap = null; this.born = this.at - late;
      this.off = p.critLife >= .5 || share(p, 0).cast > 1 ? beat - late - opening : 0;
    }
    const seen = this.swap ? Math.min(this.at, this.swap.end) : this.at, now = moment(p, ((beat - this.off - (this.at - seen)) % L + L) % L, L);
    if (now.m !== undefined) now.m = beat / L % 1;
    if (this.swap) {
      const x = this.at - this.swap.end;
      if (x >= 0) now.te = mix(BURST, 1, cl(x / 2)); else if (x > -1 && now.te < BURST) now.te = Math.max(now.te, mix(LOOSE, BURST, x + 1));
    } else if (this.at - this.born < 4 && now.m !== undefined && now.te <= now.t) now.te = now.t = Math.min(now.t, GROWN * cl((this.at - this.born) / 4));
    return { who: this.now, moment: now };
  }
  private reset(keep: boolean): void { this.now = this.asked = this.swap = null; if (!keep) this.extra = 0; this.off = 0; this.born = -99; }
}

/** The drawing for a place in the loop (radians). seconds: how long the loop really lasts, so drawings keep their pace at any tempo. */
export function creatureFrame(p: Params, phase: number, seconds: number, hold?: CreatureHold, playing = false): CreatureFrame {
  const L = loopBeats(p), turns = p.motion > 0 ? phase / (Math.PI * 2) : 0, beat = (turns - Math.floor(turns)) * L, smooth = p.critHold < .02;
  // A whole, even number of drawings a beat: one always lands on the beat, and every loop is the same drawings.
  const per = 2 * Math.max(1, Math.round((smooth ? 15 : mix(24, 8, p.critHold)) * (seconds > 0 && Number.isFinite(seconds) ? seconds : 10) / L / 2)), n = Math.floor(beat * per + 1e-4) % (L * per), at = smooth ? beat : n / per;
  const { who, moment: now } = hold ? hold.frame(p, at, L, playing) : { who: whoIs(p), moment: moment(p, at, L) };
  const { id, body } = individual(who, now.place), kick = p.motion > 0 ? p.critPulse * .6 * (1 - at % 1) ** 3 : 0;
  return {
    id, body, t: now.t, phase: at / L, drawing: `${id} ${body} ${who.cross} ${smooth ? at : n}`,
    when: { n, k: smooth ? 0 : (.4 + .8 * p.critHold) * Math.min(1, p.motion * 2), move: p.motion, L, m: now.m, te: now.te },
    shape: { swell: Math.min(1.3, p.critSwell + kick), holes: p.critHoles, tear: p.critTear, strange: p.critStrange, cross: who.cross > 1 ? who.cross - 2 : who.cross > 0 ? -2 : -1 },
  };
}
