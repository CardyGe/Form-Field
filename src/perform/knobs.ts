/** Perform's knobs: which settings they play for the selected clip, and which incoming CC may move one. Pure. */
import { knobLayout, KNOB_COUNT, type KnobSlot } from '../map/knob-layout';
import { knobPinsFor, type KnobPins } from '../map/knob-pins';
import { ccListenedTo, drivenSettings, mapMidiLayer, withoutMorphogen, type MapMidiBinding } from '../map/midimix';
import type { ShowDocument } from '../map/show';
import type { liveTarget } from './live-dials';

type Target = NonNullable<ReturnType<typeof liveTarget>>;

/** The front visible layer of the clip's look, with Perform's filter. 24 empty knobs when there is nothing to play. */
export function performKnobSlots(target: Target | null, show?: Pick<ShowDocument, 'links' | 'triggers' | 'knobPins'>): (KnobSlot | null)[] {
  if (!target) return Array(KNOB_COUNT).fill(null);
  const layerIndex = mapMidiLayer(target.layers, undefined), layer = target.layers[layerIndex];
  if (!layer?.visible || (layer.opacity === 0 && !layer.modulations.opacity)) return Array(KNOB_COUNT).fill(null);
  const slots = knobLayout(layer, { layerIndex, perform: true, pins: show ? knobPinsFor(show, layer.kind) : undefined,
    unavailable: show ? drivenSettings(show, target.sourceId, layerIndex, layer) : undefined });
  return show ? slots.map(slot => slot && ccListenedTo(show, slot.cc) ? null : slot) : slots;
}

/** The slot a CC from this port plays, or undefined: another controller, a fader, an empty knob, or one Morphogen mode owns. */
export function routeKnob(fromMidimix: boolean, cc: number, slots: readonly (KnobSlot | null)[], morphogenOn: boolean): KnobSlot | undefined {
  if (!fromMidimix) return;
  const slot = slots.find(item => item?.cc === cc);
  if (!slot) return;
  return withoutMorphogen([{ cc } as MapMidiBinding], morphogenOn).length ? slot : undefined;
}
