/**
 * What an instrument or an effect keeps time with: the loop, the tempo, or the hits heard. All of them move from one phase that
 * goes round once a loop, and pulse so many times in it. On another clock that phase is moved along so that one pulse falls on
 * each beat, bar or hit. Kept as a link of the layer on `clock.<device>`, so it goes wherever the layer's links go. Exports keep the loop.
 */
import { loopBeats } from './creature';
import { finiteEvolving } from './playback';
import type { Link } from '../react/links';
import type { Signals } from '../react/signals';
import type { Layer } from '../shared/types';

const TAU = Math.PI * 2;
/** The setting that says how often an instrument pulses in a loop, by its kind. */
const INSTRUMENT_PULSE: Record<string, string> = {
  soundtunnel: 'soundBeats', dotlattice: 'dotPulse', chromablocks: 'barHits', fracture: 'shardBeats', iris: 'eyePulses', eventhorizon: 'holePulses', infinity: 'infPulses', ferro: 'ferroPulses', medusa: 'medusaPulses',
  lightning: 'boltStrikes', swarm: 'swarmBursts', corridor: 'hallPulses', voxels: 'voxBursts', rosettes: 'roseSwells', lantern: 'lampRise', strands: 'strandTwinkle', cathedral: 'naveRuns', solidlight: 'rayChases',
  blacklight: 'doodleRedraws', opfold: 'creaseMoves', afterimage: 'afterMoves', arabesque: 'laceGrows',
};
/** The same for an effect, by its id. */
const EFFECT_PULSE: Record<string, string> = {
  neon: 'neonPulses', arc: 'arcStrikes', aura: 'auraRuns', laser: 'laserSweeps', spark: 'sparkLives', scan: 'scanRuns', dome: 'domeHits', shatter: 'shatterHits', rain: 'rainFalls', lake: 'lakeDrops', sort: 'sortSwing',
  punch: 'punchHits', chars: 'charSwaps', cutup: 'cutupCuts', jolt: 'joltHits', circuit: 'circuitDeals',
};
/** The part of a pulse at which it is at its fullest, measured over the looks. The rest start on the pulse, or run on evenly. */
const FULLEST: Record<string, number> = { soundtunnel: 0.45, dotlattice: 0.44, strands: 0.42, medusa: 0.33, chars: 0.5 };
/** Beats, or hits, in one loop of a device that has no pulse of its own: two bars. */
const USUAL = 8;
/** These grow from one frame to the next or play a film, or their Safety setting caps their speed by the loop's real length: their time cannot be moved. */
const OWN_TIME = ['image', 'meridian', 'morphogen', 'orbital', 'super8', 'smokecloud', 'rings', 'fluted', 'moire', 'strata'];
/** Effects made of earlier frames of the loop. */
const OF_THE_PAST = ['time', 'feedback', 'mosh'];

export const CLOCKS = [
  ['tempo.every.2', 'Every ½ beat', '½'], ['tempo.every.4', 'Every beat', '1'], ['tempo.every.8', 'Every 2 beats', '2'], ['tempo.every.16', 'Every bar', '4'], ['tempo.every.32', 'Every 2 bars', '8'], ['tempo.every.64', 'Every 4 bars', '16'],
  ['kick.count', 'Kick', 'K'], ['snare.count', 'Snare', 'S'], ['hat.count', 'Hats', 'H'],
] as const;
/** `src` is the instrument, as in the rack; the rest are effects. */
export const clockTarget = (device: string): string => `clock.${device}`;
export const isClockTarget = (target: string): boolean => /^clock\.[a-zA-Z0-9]{1,24}$/.test(target);
export const clockOf = (layer: Layer, device: string): string | undefined => layer.links?.find(l => l.on && l.target === clockTarget(device))?.input;
export const clockLink = (id: string, device: string, input: string): Link => ({ id, input, target: clockTarget(device), mode: 'modulate', amount: 1, low: 0, high: 1, attackMs: 0, releaseMs: 0, on: true, name: '' });

/** Whether a device moves by itself and may be put on another clock. `keys`: its settings; `rates`: those counted in times per loop. One that stands still has nothing to time, unless it is on a clock already. */
export function canClock(layer: Layer, device: string, keys: readonly string[], rates: ReadonlySet<string>): boolean {
  if (device === 'src') return !OWN_TIME.includes(layer.kind) && !finiteEvolving(layer) && !(layer.kind === 'scope' && layer.params.scopeMode === 1);
  return !OF_THE_PAST.includes(device) && (!!clockOf(layer, device) || keys.some(key => rates.has(key) && key !== 'domeBuilds' && layer.params[key] !== 0) || device === 'vhs');
}
/** Pulses in one loop of a device, with these settings. */
export function pulsesIn(layer: Pick<Layer, 'kind' | 'params'>, device: string): number {
  const { params } = layer;
  if (device === 'src' && layer.kind === 'creature') return loopBeats(params) * Math.max(1, Math.round(params.cycles ?? 1));
  const key = device === 'src' ? INSTRUMENT_PULSE[layer.kind] : EFFECT_PULSE[device];
  return (Math.abs(Math.round(params[key] ?? 0)) || USUAL) * (device === 'src' ? Math.max(1, Math.round(params.cycles ?? 1)) : 1);
}

/** Seconds a device takes to reach the pulse of a hit. */
const REACH = 0.02;
/** Gaps between hits that say how fast they come. */
const PACE = [0.15, 2] as const;
/** Seconds without a hit before an instrument moves on at the loop's own pace. An effect waits. */
const QUIET = 2.5;
/** Where a device is, counted in its own pulses. */
export class PulseClock {
  private at = 0; private input = '';
  /** The pulse of the last hit, the count that brought it, how long ago, and how far apart the hits have been. */
  private goal = 0; private count: number | undefined; private since = 0; private gap = 0.5;

  /** `loose`: the loop's own pace in pulses a second, for when no hits come; 0 waits for one. Null: nothing is heard, so the loop goes on. */
  step(input: string, signals: Signals, dt: number, loose: number): number | null {
    if (input !== this.input) { this.input = input; this.count = undefined; }
    if (input.startsWith('tempo.every.')) {
      const beat = signals['tempo.beat'], phase = signals['tempo.phase'];
      return beat === undefined || phase === undefined ? null : this.at = (beat + phase) * 4 / Number(input.slice(12));
    }
    const count = signals[input];
    if (count === undefined) { this.count = undefined; return null; }
    this.since += dt;
    if (this.count === undefined) { this.goal = Math.floor(this.at); this.since = 0; }
    else if (count !== this.count) {
      if (this.since >= PACE[0] && this.since <= PACE[1]) this.gap += (this.since - this.gap) * 0.4;
      this.since = 0;
      this.goal = Math.max(this.goal, Math.floor(this.at)) + 1;
    }
    this.count = count;
    // On to the pulse of the last hit, then through it at the pace of the hits, waiting just short of the next.
    if (this.at < this.goal) this.at = Math.min(this.goal, this.at + Math.max(1, this.goal - this.at) * dt / REACH);
    else if (this.since > QUIET && loose > 0) this.at += loose * dt;
    else this.at = Math.max(this.at, Math.min(this.goal + 0.97, this.at + dt / this.gap));
    return this.at;
  }
}
/** How far a device's phase is moved from the loop's, given where it is in its pulses. */
export const phaseShift = (layer: Pick<Layer, 'kind'>, device: string, pulses: number, perLoop: number, phase: number): number =>
  ((pulses + (FULLEST[device === 'src' ? layer.kind : device] ?? 0)) / perLoop % 1) * TAU - phase;
