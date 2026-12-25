/**
 * What the MIDImix's 24 knobs play while the rack is on screen. Top row: the selected device's eight dials. Middle row: its
 * next settings. Bottom row: the amounts of the first eight effects, whatever is selected. Pure.
 */
import { CHARACTER, KNOB_JUMPS, SHARED, knobCc } from '../map/knob-layout';
import { finishAmount, type FinishEffect } from '../ui/finish-rack';
import type { Layer } from '../shared/types';
import { DIAL_COUNT, canDial, deviceDefinitions, dialState, dialsOf, type DeviceId, type Dial, type DialSets, type DialState } from './dials';

export interface RackKnob { knob: number; cc: number; device: DeviceId; /** Names what the knob plays, so a change of job is noticed. */ id: string; dial: Dial; state: DialState }

/** Settings nearly every instrument has: they come after what is its own. */
const GENERAL = new Set(['scale', 'rotation', 'motion', 'cycles', 'phaseOffset', 'backgroundOpacity', 'stretch', 'warp', 'warpScale', 'twist', 'organic', 'saturation', 'hue', 'exposure']);

/** The settings of a device that are not on its dials, the most useful first. */
export function nextDials(layer: Layer, device: DeviceId, sets: DialSets): Dial[] {
  const used = new Set(dialsOf(layer, device, sets).flat().map(t => t.key));
  const own = deviceDefinitions(layer, device).filter(d => canDial(d) && (d.step !== 1 || d.max - d.min >= 90)).map(d => d.key);
  const first = device === 'src' ? [...layer.macros?.pins.slice(DIAL_COUNT) ?? [], ...CHARACTER[layer.kind], ...(layer.kind === 'meridian' ? SHARED : own.filter(key => !GENERAL.has(key))), ...SHARED] : [];
  const jumps = device === 'src' ? KNOB_JUMPS[layer.kind] ?? [] : [];
  return [...new Set([...first.filter(key => own.includes(key)), ...own])].filter(key => !used.has(key) && !jumps.includes(key)).slice(0, DIAL_COUNT).map(key => [{ key }]);
}

export function rackKnobs(layer: Layer, device: DeviceId, effects: readonly FinishEffect[], sets: DialSets): (RackKnob | null)[] {
  const put = (knob: number, on: DeviceId, dial: Dial | undefined): RackKnob | null => {
    const state = dialState(layer, on, dial);
    return state && dial ? { knob, cc: knobCc(knob), device: on, id: `${layer.id} ${on} ${JSON.stringify(dial)}`, dial, state } : null;
  };
  const top = dialsOf(layer, device, sets), next = device === 'layer' ? [] : nextDials(layer, device, sets);
  return Array.from({ length: DIAL_COUNT * 3 }, (_, knob) => {
    const strip = knob % DIAL_COUNT;
    if (knob < DIAL_COUNT) return put(knob, device, top[strip]);
    if (knob < DIAL_COUNT * 2) return put(knob, device, next[strip]);
    const effect = effects[strip], amount = effect && finishAmount(effect);
    return amount ? put(knob, effect.id, [{ key: amount.key }]) : null;
  });
}
