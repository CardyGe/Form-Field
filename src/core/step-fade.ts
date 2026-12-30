/**
 * A setting that goes in whole steps (bars, times per loop, a count, a choice) has nothing between one step and the next, so the
 * picture would jump. While it plays, the picture before a step fades into the one after it instead. This says which changes ask for that, and how
 * fast the old picture goes. The renderer blends (StudioRenderer.settled). Only what is played: exports and a paused picture change at once.
 */
import { DEGREES, RATES } from '../rack/units';
import { FINISH_EFFECTS, finishEffectOn } from '../ui/finish-rack';
import type { Layer, LayerKind, Project } from '../shared/types';
import { carries } from './carry';
import { readParameterDefinitions } from './project';

export const STEP_FADE_MS = 420;
/** More steps than this is a slider in all but name, already smooth under a hand. A rate jumps however fine it is, and what runs both ways in whole steps is one. */
const MOST_STEPS = 100;
/** These wait for the beat before they change anything, and the change is made to land on it. */
const WAITS = /^(crit|face|clay|stage|stroke|dance)(Who|Body|Cross)$/;

const EFFECT_OF = new Map(FINISH_EFFECTS.flatMap(effect => effect.keys.map(key => [key, effect] as const)));
const stepped = new Map<LayerKind, ReadonlySet<string>>();
export function steppedSettings(kind: LayerKind): ReadonlySet<string> {
  let keys = stepped.get(kind);
  if (!keys) stepped.set(kind, keys = new Set(readParameterDefinitions(kind)
    // Meridian plays its own settings in at the next phrase.
    .filter(d => d.step >= 1 && !d.group && !d.structural && !d.momentary && !DEGREES.has(d.key) && !/seed/i.test(d.key) && (RATES.has(d.key) || d.min < 0 || (d.max - d.min) / d.step <= MOST_STEPS))
    .map(d => d.key)));
  return keys;
}
function layerStepped(before: Layer, after: Layer): boolean {
  // Another look is a cut, made to land where it is pressed.
  if (before.params === after.params || before.kind !== after.kind || before.name !== after.name) return false;
  for (const key of steppedSettings(after.kind)) {
    const was = before.params[key], now = after.params[key];
    if (was === undefined || now === undefined || Math.round(was) === Math.round(now)) continue;
    if (key === 'cycles' && carries(after)) continue;
    const wait = WAITS.exec(key);
    if (wait && (after.params[wait[1] + 'Swap'] ?? 0) >= .5) continue;
    // An effect that is out shows nothing of its settings, as when one is added at 0%.
    const effect = EFFECT_OF.get(key), all = readParameterDefinitions(after.kind);
    if (!effect || finishEffectOn(before, effect, all) || finishEffectOn(after, effect, all)) return true;
  }
  return false;
}
/** Whether a setting that goes in steps was changed between these two moments of one composition. */
export const steppedBetween = (before: Project, after: Project): boolean =>
  before !== after && after.layers.some(layer => { const was = layer.visible && before.layers.find(l => l.id === layer.id); return !!was && was.visible && layerStepped(was, layer); });

/** How much of the old picture is left, `ms` after the step. Fastest at the start, so a knob turned through many steps keeps the picture moving. */
export const stepLeft = (ms: number): number => Math.max(0, 1 - ms / STEP_FADE_MS) ** 2;
