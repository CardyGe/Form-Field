/** The mixer's rules, apart from any screen: what the fader, the blends and the master effects do to the picture. */
import { readParameterDefinitions } from '../core/project';
import { FINISH_EFFECTS, hasPower } from '../ui/finish-rack';
import type { Layer } from '../shared/types';

/** How deck 1 becomes deck 2. The number is what the shader calls it. */
export const BLENDS = { blend: { label: 'Blend', index: 0 }, melt: { label: 'Melt', index: 1 }, burn: { label: 'Burn', index: 2 }, light: { label: 'Light', index: 3 }, zoom: { label: 'Zoom', index: 4 }, cut: { label: 'Cut', index: 5 } } as const;
export type BlendStyle = keyof typeof BLENDS;
/** Which deck: 0 is the one on the left, shown as 1. */
export type Side = 0 | 1;
export const SIDES: readonly Side[] = [0, 1];
export const other = (side: Side): Side => side ? 0 : 1;
/** What a hand plays: a deck, or the effects over both. */
export type Part = Side | 'master';
export const PARTS: readonly Part[] = [0, 1, 'master'];

/** How long a timed move lasts, in beats. 0 is at once. */
export const LENGTHS = [0, 1, 2, 4, 8, 16, 32] as const;
/** The tempo a timed move goes by when nothing gives one. */
const USUAL_BPM = 120;

export type Eq = readonly [dark: number, mid: number, bright: number];
export const FLAT: Eq = [.5, .5, .5];
/** How much light a part keeps. Even to the eye on the way down; three times as much at the top. */
export const eqGain = (at: number): number => at <= .5 ? (at * 2) ** 2 : 1 + (at - .5) * 4;
/** What the hands are doing now. Never saved: a set opens on deck 1, clean. */
export interface Hands { /** 0 is deck 1 alone, 1 deck 2 alone. */ fader: number; levels: readonly [number, number]; /** Each deck's dark, middle and bright parts: half is as it is, 0 is without them. */ eq: readonly [Eq, Eq]; /** How hard the master effects hold the picture, all together. */ grip: number; /** How far in each effect of the bank is, by its id. */ pads: Readonly<Record<string, number>>;
  /** Play: what is held on each deck and on the master, in the order of PARTS, when anything is. */ board?: Boards }
export type Boards = readonly [Board, Board, Board];
/** One part's controls in Play, by device and number (see board.ts): -1 to 1, and 0 or missing is the look as made. */
export interface Board { /** The layer they are on. */ layer: string | null; to: Readonly<Record<string, number>>; /** The type a device is held on, where that is not the look's own. */ type: Readonly<Record<string, number>>; /** Hold buttons that are down. */ down: readonly string[];
  /** The deck's pace, -1 to 1: 0 is as made. */ speed: number; /** Goes up when the controls go somewhere at once, not gliding, because the look has changed to match. */ cut: number }
export const BOARD: Board = { layer: null, to: {}, type: {}, down: [], speed: 0, cut: 0 };
export const boardOf = ({ board }: Pick<Hands, 'board'>, part: Part): Board => board?.[part === 'master' ? 2 : part] ?? BOARD;
export const HANDS: Hands = { fader: 0, levels: [1, 1], eq: [FLAT, FLAT], grip: 0, pads: {} };
/** How many effects the master's bank holds: one for each Mute button of the MIDImix. */
export const BANK = 8;

/** The three pictures in one, side by side at one size, as they stand on the screen. Shares of the whole, from the top left. */
export const SHEET = { one: [0, 0, 1 / 3, 1], mix: [1 / 3, 0, 1 / 3, 1], two: [2 / 3, 0, 1 / 3, 1] } as const;

export const unit = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/** Whether any of a deck reaches the picture. */
export const onAir = ({ fader, levels }: Hands, side: Side, style: BlendStyle): boolean =>
  levels[side] > 0 && (style === 'cut' ? (side ? fader >= .5 : fader < .5) : side ? fader > 0 : fader < 1);
/** How much of a deck is in the picture. */
export const shareOf = ({ fader, levels }: Hands, side: Side, style: BlendStyle): number => levels[side] * (style === 'cut' ? Number(side ? fader >= .5 : fader < .5) : side ? fader : 1 - fader);
/** The deck a new look goes to: the one nobody sees, or the one being edited while both are seen. */
export function freeSide(hands: Hands, style: BlendStyle, editing: Side): Side {
  const [one, two] = SIDES.map(side => onAir(hands, side, style));
  return one === two ? editing : one ? 1 : 0;
}

/** With Follow on, the effects take hold as the decks cross and have let go again at both ends. */
export const gripNow = ({ fader, grip }: Pick<Hands, 'fader' | 'grip'>, follow: boolean): number => unit(follow ? grip * Math.min(1, 1.5 * Math.sin(Math.PI * unit(fader))) : grip);

const REST = new Map(readParameterDefinitions('image').map(d => [d.key, d.default]));
/** Which channel goes where, or which hue, is a choice, not a strength: it goes over half-way. */
const CHOICES = new Set(['splitOrder', 'gradeShadowColour', 'gradeHighlightColour']);
/** The master effects each held this hard: its amount in proportion, and nothing at all at zero, whatever sound was doing to it. */
export function gripLayer(layer: Layer, hold: (effect: string) => number): Layer {
  const params = { ...layer.params };
  for (const effect of FINISH_EFFECTS) { const grip = hold(effect.id); for (const key of hasPower(effect) ? Object.keys(effect.power) : effect.keys) {
    const rest = hasPower(effect) ? 0 : REST.get(key) ?? 0, value = params[key];
    if (value === undefined) continue;
    params[key] = grip <= 0 || CHOICES.has(key) && grip < .5 ? rest : CHOICES.has(key) ? value : rest + (value - rest) * Math.min(1, grip);
  } }
  // Its motion is already in the values.
  return { ...layer, params, modulations: {} };
}

/** A fader on its way by itself. */
export interface Glide { from: number; to: number; start: number; duration: number }
/** Starts now and lands on the bar (or the beat, for a short one) nearest to the length asked for. `beat`: where the clock is, if there is one. */
export function startGlide(from: number, to: number, beats: number, now: number, clock: { bpm?: number; beat?: number }): Glide {
  if (beats <= 0) return { from, to, start: now, duration: 0 };
  const bpm = clock.bpm && clock.bpm > 0 ? clock.bpm : USUAL_BPM, step = Math.min(4, beats);
  let lasts = beats;
  if (clock.beat !== undefined && Number.isFinite(clock.beat)) {
    lasts = Math.round((clock.beat + beats) / step) * step - clock.beat;
    if (lasts < beats / 2) lasts += step;
  }
  return { from, to, start: now, duration: lasts * 60000 / bpm };
}
/** Where it is now; it eases out of the start and into the end. */
export function glideAt(glide: Glide, now: number): { value: number; done: boolean } {
  const t = glide.duration > 0 ? unit((now - glide.start) / glide.duration) : 1;
  return t >= 1 ? { value: glide.to, done: true } : { value: glide.from + (glide.to - glide.from) * t * t * (3 - 2 * t), done: false };
}
