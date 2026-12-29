/**
 * Signals: what the sound, the beat, the tempo clock and MIDI are doing this frame, as numbers by name:
 * audio.level, audio.bass, audio.mids, audio.highs (0..1); audio.band.0 to audio.band.15, low to high (0..1); kick, snare and hat .pulse (0..1) and .count (hits heard); beat.pulse and beat.count (the kicks, or every beat of the tempo, as chosen); tempo.every.<n> (1 on each division, fading), n in quarters of a beat; tempo.phase (0..1), tempo.beat (count), tempo.start (the beat of 0..3 bars are counted from),
 * tempo.bpm; body.<name> (0..1), what people in front of Camera do, made where Camera is drawn; midi.cc.<channel>.<number> (0..1); midi.note.<channel>.<number> (velocity 0..1, 0 when off).
 */
export type Signals = Record<string, number>;
/** An output that has heard nothing for this long lets go of the last signals: the operator page may have crashed mid-beat. */
export const STALE_SIGNALS_MS = 500;
export const MAX_SIGNALS = 600;
const NAME = /^[a-z]+(\.[a-z0-9]+){1,3}$/;

/** A signals message the windows may pass on: plain names and finite numbers, bounded. */
export function acceptSignals(value: unknown): value is Signals {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  if (entries.length > MAX_SIGNALS) return false;
  return entries.every(([k, v]) => k.length <= 32 && NAME.test(k) && typeof v === 'number' && Number.isFinite(v));
}

/** Names of the sound and tempo signals, for menus. */
export const SOUND_SIGNALS = [
  ['audio.bass', 'Bass'], ['audio.mids', 'Mids'], ['audio.highs', 'Highs'], ['audio.level', 'Level'],
  ['beat.pulse', 'Beat'], ['kick.pulse', 'Kick'], ['snare.pulse', 'Snare'], ['hat.pulse', 'Hats'],
  ['tempo.every.2', 'Every ½ beat'], ['tempo.every.4', 'Every beat'], ['tempo.every.8', 'Every 2 beats'], ['tempo.every.16', 'Every bar'], ['tempo.every.32', 'Every 2 bars'], ['tempo.every.64', 'Every 4 bars'],
  ['tempo.phase', 'Rise over each beat'],
] as const;
/** The tempo's pulses, and how many quarters of a beat apart they are. */
export const TEMPO_PULSES: readonly [string, number][] = SOUND_SIGNALS.flatMap(([id]) => id.startsWith('tempo.every.') ? [[id, Number(id.slice(12))] as [string, number]] : []);
/** What people in front of the camera do. Only Camera has these. */
export const BODY_SIGNALS = [
  ['body.move', 'Movement'], ['body.up', 'Reach up'], ['body.wide', 'Arms out'], ['body.side', 'Side to side'], ['body.near', 'Closeness'],
] as const;
/** One that jumps up at each hit or beat and fades, rather than a level. */
export const isPulse = (id: string): boolean => /^(beat|kick|snare|hat)\.pulse$|^tempo\.every\./.test(id);
export const isBodySignal = (id: string): boolean => id.startsWith('body.');
export function signalLabel(id: string): string {
  const sound = [...SOUND_SIGNALS, ...BODY_SIGNALS].find(([k]) => k === id);
  if (sound) return sound[1];
  const m = id.match(/^midi\.(cc|note)\.(\d+)\.(\d+)$/);
  if (m) return m[1] === 'cc' ? `MIDI control ${m[3]} (ch ${m[2]})` : `MIDI note ${m[3]} (ch ${m[2]})`;
  return id;
}
