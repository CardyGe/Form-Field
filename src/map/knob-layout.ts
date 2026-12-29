/**
 * The MIDImix's 24 knobs for one layer: row 1 is the layer's pins, rows 2 and 3 the most useful remaining settings.
 * Pure. Knob n is strip n % 8, row floor(n / 8). A setting that is only temporarily unavailable leaves its knob empty,
 * so a knob never changes job while you play.
 */
import { KALEIDOSCOPE_INPUT, readParameterDefinitions, visibleParameterDefinitions } from '../core/project';
import { pinsOf } from '../core/macros';
import { MERIDIAN_SAFETY } from '../meridian/parameters';
import { kaleidoscopeInput, supportsFeedback } from '../rendering/feedback';
import { MIDIMIX_STRIP_CCS } from '../react/midimix';
import type { Layer, LayerKind, ParameterDefinition } from '../shared/types';
import { KNOB_COUNT } from './knob-pins';
import { activeParameterLink, reactable } from './targets';

export { KNOB_COUNT };
const STRIPS = MIDIMIX_STRIP_CCS.length, PIN_ROW = STRIPS, FINISH_KNOB = STRIPS * 2;
const ROWS = ['top', 'middle', 'bottom'];

export const knobCc = (knob: number): number => MIDIMIX_STRIP_CCS[knob % STRIPS] + Math.floor(knob / STRIPS);
export const knobOfCc = (cc: number): number | undefined => {
  const knob = Array.from({ length: KNOB_COUNT }, (_, n) => n).find(n => knobCc(n) === cc);
  return knob;
};
/** `midi.cc.1.<cc>` from MIDI learn, as a knob number; anything that is not a MIDImix knob gives undefined. */
export const knobFromSignal = (signal: string): number | undefined => {
  const m = /^midi\.cc\.1\.(\d{1,3})$/.exec(signal);
  return m ? knobOfCc(Number(m[1])) : undefined;
};

/** The knob a raw MIDI message turns, when it is a channel 1 CC from the MIDImix. */
export const knobFromMessage = (bytes: ArrayLike<number>, fromMidimix: boolean): number | undefined =>
  fromMidimix && bytes.length === 3 && bytes[0] === 0xb0 ? knobOfCc(bytes[1]) : undefined;

export interface KnobSlot { knob: number; cc: number; control: string; layer: number; key: string; label: string; min: number; max: number; step: number }
export interface KnobLayoutOptions {
  /** Stamped onto every slot: which layer of the look the knob edits. */
  layerIndex: number;
  /** The layer's active finish amount, placed first in row 3. */
  finish?: string;
  /** Hand pins: knob number (as text) to setting key. */
  pins?: Readonly<Record<string, string>>;
  /** Settings a link or animation drives now: their knob stays, empty. */
  unavailable?: ReadonlySet<string>;
  /** Perform also keeps Meridian's safety settings off the knobs. */
  perform?: boolean;
}

/** Character, motion, colour, light, then the rest in the instrument's own order. */
export const CHARACTER: Record<LayerKind, readonly [string, string]> = {
  surface: ['scale', 'warp'], sculpture: ['opening', 'twist'], fractal: ['scale', 'twist'], oil: ['cellSize', 'iridescence'], liquid: ['scale', 'warp'],
  scope: ['radius', 'sway'], super8: ['erosion', 'travel'], graphic: ['size', 'amplitude'], orbital: ['orbitTwist', 'orbitRate'], image: ['saturation', 'exposure'],
  smokecloud: ['cloudCore', 'cloudTurbulence'], meridian: ['macroDensity', 'macroSpeed'], morphogen: ['growth', 'chaos'], kaleidoscope: ['cell', 'twist'],
  livingink: ['relief', 'flow'], relief: ['opening', 'motion'], resonance: ['bandWidth', 'modalBlend'], texturecuts: ['scale', 'motion'],
  glitchtunnel: ['boxSize', 'tunnelZoom'], rings: ['ringsHigh', 'ringBreath'], fluted: ['fluteWidth', 'paneBreath'], soundtunnel: ['soundRipple', 'soundView'],
  louvre: ['totemSize', 'slatLens'], strands: ['strandBend', 'strandSpark'],
  lantern: ['lampHeat', 'rodPower'], agate: ['agateWobble', 'agateRings'],
  dotlattice: ['dotFold', 'dotSize'], chromablocks: ['barMelt', 'barRows'], strata: ['strataDensity', 'strataPush'], moire: ['moireDetune', 'moireOffset'],
  solidlight: ['raySpread', 'rayTurn'], cathedral: ['naveBend', 'naveHigh'], fracture: ['shardAmount', 'shardLight'], iris: ['eyePupil', 'eyeSlit'], eventhorizon: ['holeTilt', 'holeNear'],
  infinity: ['infCut', 'infNear'], ferro: ['ferroField', 'ferroReach'], medusa: ['medusaPulse', 'medusaSway'], lightning: ['boltLight', 'boltWidth'], swarm: ['swarmFlow', 'swarmBurst'], corridor: ['hallMove', 'hallSpeed'], voxels: ['voxMove', 'voxBurst'], afterimage: ['afterGrow', 'afterBreak'], creature: ['critSwell', 'critTear'], masks: ['faceKick', 'faceStrange'], clay: ['clayKick', 'clayEyes'], paperstage: ['stageKick', 'stageStrange'], brush: ['strokeKick', 'strokeWidth'], dancers: ['danceKick', 'danceLag'],
  arabesque: ['laceAmount', 'laceSize'], blacklight: ['doodleWave', 'doodleSize'], rosettes: ['roseRings', 'roseSwell'], opfold: ['creaseTravel', 'creaseStripes'],
};
export const SHARED = ['emberOpening', 'opening', 'scale', 'motion', 'flow', 'emberTurbulence', 'detail', 'exposure', 'hue', 'saturation', 'colourHueDrift',
  'lightBloomAmount', 'glowMix', 'bloom', 'bendAmount', 'warpIn', 'toneContrast', 'lightAfterglow', 'afterglow', 'echo', 'printMix'];

/** Settings whose last step jumps the picture: they reach a knob only when pinned by hand. */
export const KNOB_JUMPS: Partial<Record<LayerKind, readonly string[]>> = { louvre: ['motion'], dotlattice: ['motion'], moire: ['motion'], chromablocks: ['motion', 'barWidth'],
  agate: ['motion'], lantern: ['motion'], rings: ['motion'],
  solidlight: ['motion'], cathedral: ['motion'], fracture: ['motion'], iris: ['motion'], eventhorizon: ['motion'],
  infinity: ['motion'], ferro: ['motion'], medusa: ['motion'], lightning: ['motion'], swarm: ['motion'], corridor: ['motion'], voxels: ['motion'], afterimage: ['motion'], creature: ['motion'], masks: ['motion'], clay: ['motion'], paperstage: ['motion'], brush: ['motion'], dancers: ['motion'],
  arabesque: ['motion'], blacklight: ['motion'], rosettes: ['motion'], opfold: ['motion'] };

/** Whether a setting can sit on a knob at all: a range, nothing that restarts the effect, nothing structural or momentary. */
export const canKnob = (d: ParameterDefinition): boolean => d.max > d.min && reactable(d).ok && !d.structural && !d.momentary;

export function knobLayout(layer: Layer, options: KnobLayoutOptions): (KnobSlot | null)[] {
  // Settings the current mode hides are placed too and emptied at the end, so every other knob keeps its job.
  const byKey = (defs: readonly ParameterDefinition[]) => new Map(defs.filter(canKnob).map(d => [d.key, d]));
  const shown = byKey(visibleParameterDefinitions(layer)), adjustable = byKey(readParameterDefinitions(layer.kind)), idle = byKey(visibleParameterDefinitions(layer, true));
  const safe = (key: string) => !(options.perform && MERIDIAN_SAFETY.includes(key));
  const auto = (key: string) => adjustable.has(key) && safe(key);
  const slots: (ParameterDefinition | null)[] = Array(KNOB_COUNT).fill(null);
  const used = new Set<string>();
  const place = (knob: number, key: string) => { slots[knob] = adjustable.get(key)!; used.add(key); };

  const pins = pinsOf(layer).filter((key, i, all) => auto(key) && all.indexOf(key) === i).slice(0, STRIPS);
  pins.forEach((key, i) => place(i, key));
  if (options.finish && auto(options.finish) && !used.has(options.finish)) place(FINISH_KNOB, options.finish);
  const rest = [...CHARACTER[layer.kind], ...SHARED, ...idle.keys()].filter((key, i, all) => idle.has(key) && auto(key) && !KNOB_JUMPS[layer.kind]?.includes(key) && all.indexOf(key) === i && !used.has(key));
  let next = 0;
  for (let knob = PIN_ROW; knob < KNOB_COUNT && next < rest.length; knob++) if (!slots[knob]) place(knob, rest[next++]);

  const pinned = Object.entries(options.pins ?? {}).map(([knob, key]) => [Number(knob), key] as const)
    .filter(([knob, key]) => Number.isInteger(knob) && knob >= 0 && knob < KNOB_COUNT && adjustable.has(key)).sort((a, b) => a[0] - b[0]);
  const reserved = new Set(pinned.map(([knob]) => knob)), seen = new Set<string>();
  for (const [knob, key] of pinned) {
    if (seen.has(key)) continue;
    seen.add(key);
    const displaced = slots[knob], from = slots.findIndex(slot => slot?.key === key);
    if (from === knob) continue;
    slots[knob] = adjustable.get(key)!;
    const keep = displaced && !seen.has(displaced.key) ? displaced : null;
    if (from >= 0) slots[from] = keep;
    else if (keep) { const free = slots.findIndex((slot, i) => !slot && !reserved.has(i)); if (free >= 0) slots[free] = keep; }
  }

  const noEcho = !supportsFeedback(layer) || (layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below);
  return slots.map((slot, knob) => {
    const d = slot && shown.get(slot.key);
    if (!d || !safe(d.key) || options.unavailable?.has(d.key) || !activeParameterLink(layer, d.key) || (d.key === 'echo' && noEcho)) return null;
    return { knob, cc: knobCc(knob), control: `Knob ${knob % STRIPS + 1} · ${ROWS[Math.floor(knob / STRIPS)]}`, layer: options.layerIndex,
      key: d.key, label: d.label, min: d.min, max: d.max, step: d.step };
  });
}
