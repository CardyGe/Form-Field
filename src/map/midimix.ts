import { visibleParameterDefinitions } from '../core/project';
import { MIDIMIX_STRIP_CCS } from '../react/midimix';
import { MIDIMIX_MAP, midimixInputs } from '../morphogen/midimix-map';
import type { Layer } from '../shared/types';
import { BRIGHTNESS_MAX, SOFT_EDGE_MAX, type ShowDocument } from './show';
import { knobLayout } from './knob-layout';
import { knobPinsFor } from './knob-pins';

interface Binding {
  cc: number;
  control: string;
  label: string;
  min: number;
  max: number;
  step: number;
}
export type MapMidiBinding = Binding & ({ kind: 'shape'; key: 'brightness' | 'softEdge' } | { kind: 'param'; key: string });

/** The amounts that take row 3's first knob, in order of choice, with the effect each belongs to. */
const FINISH_AMOUNTS: [key: string, effect: string][] = [['printMix', 'print'], ['tileAmount', 'tiles'], ['charAmount', 'chars'], ['ledAmount', 'led'], ['toonMix', 'flat'], ['crtAmount', 'crt'], ['vhsAmount', 'vhs'], ['echo', 'feedback']];

export function activeMapMidiFinish(layer: Layer | undefined): string | undefined {
  if (!layer) return undefined;
  const free = FINISH_AMOUNTS.filter(([key]) => !layer.modulations[key]);
  // An effect waiting at 0% has its knob ready to fade it in.
  return (free.find(([key]) => layer.params[key] > 0) ?? free.find(([, effect]) => layer.rack?.[effect]))?.[0];
}

export function mapMidiLayer(layers: readonly Layer[], requested: string | undefined): number {
  const chosen = layers.findIndex(layer => layer.id === requested);
  return chosen >= 0 ? chosen : layers.reduce((front, layer, index) =>
    layer.visible && (layer.opacity > 0 || layer.modulations.opacity) ? index : front, 0);
}

type LinkedShow = Pick<ShowDocument, 'links' | 'triggers'>;
/** The inputs a link or trigger listens to (their knob is theirs), and the targets a control link drives. Shared by Map and Perform. */
function linkedInputs(show: LinkedShow) {
  return {
    reserved: new Set([...show.links, ...show.triggers].filter(link => link.on).map(link => link.input)),
    controlled: new Set(show.links.filter(link => link.on && link.mode === 'control').map(link => link.target)),
  };
}
/** Settings of this layer a link or an animation drives now: their knob stays, empty. */
export function drivenSettings(show: LinkedShow, sourceId: string | null, index: number, layer: Layer): Set<string> {
  const { controlled } = linkedInputs(show);
  return new Set(visibleParameterDefinitions(layer).map(d => d.key).filter(key => layer.modulations[key] || controlled.has(`source.${sourceId}.param.${index}.${key}`)));
}
/** Whether a link or trigger already listens to this CC on the MIDImix. */
export const ccListenedTo = (show: LinkedShow, cc: number): boolean => linkedInputs(show).reserved.has(`midi.cc.1.${cc}`);

export function mapMidiBindings(show: Pick<ShowDocument, 'links' | 'triggers' | 'knobPins'>, shapeId: string, sourceId: string | null, index: number, layer?: Layer, finish?: string): MapMidiBinding[] {
  const { reserved, controlled } = linkedInputs(show);
  const available = (cc: number) => !reserved.has(`midi.cc.1.${cc}`);
  const [first, second] = MIDIMIX_STRIP_CCS;
  const bindings: MapMidiBinding[] = [
    { cc: first + 3, control: 'Fader 1', label: 'Brightness', kind: 'shape', key: 'brightness', min: 0, max: BRIGHTNESS_MAX, step: .01 },
    { cc: second + 3, control: 'Fader 2', label: 'Soft edge', kind: 'shape', key: 'softEdge', min: 0, max: SOFT_EDGE_MAX, step: 1 },
  ];
  if (controlled.has(`shape.${shapeId}.brightness`)) bindings.shift();
  if (!layer?.visible || (layer.opacity === 0 && !layer.modulations.opacity)) return bindings.filter(binding => available(binding.cc));
  // A setting a link or animation drives leaves its knob empty where it is; nothing slides.
  const unavailable = drivenSettings(show, sourceId, index, layer);
  for (const slot of knobLayout(layer, { layerIndex: index, finish, unavailable, pins: knobPinsFor(show, layer.kind) })) {
    if (slot) bindings.push({ cc: slot.cc, control: slot.control, kind: 'param', key: slot.key, min: slot.min, max: slot.max, step: slot.step, label: slot.label });
  }
  return bindings.filter(binding => available(binding.cc));
}

const MORPHOGEN_CCS = new Set(midimixInputs(MIDIMIX_MAP).filter(name => name.startsWith('midi.cc.1.')).map(name => Number(name.slice(10))));

export const isMorphogenCc = (cc: number): boolean => MORPHOGEN_CCS.has(cc);

/** Why the knobs play nothing right now, for the overlay; null while they play. */
export function knobsIdleNote(state: { running: boolean; screenOpen: boolean; preview: boolean; learning: boolean }): string | null {
  if (state.running || state.screenOpen) return 'Knobs follow the clip in Perform';
  if (state.preview) return 'Knobs are off while previewing';
  return state.learning ? 'Knobs wait while a setting learns' : null;
}

/** While Morphogen mode plays, the knobs it uses are its alone, so one turn never moves two pictures. Faders stay Map's. */
export function withoutMorphogen(bindings: MapMidiBinding[], playing: boolean): MapMidiBinding[] {
  return playing ? bindings.filter(binding => !MORPHOGEN_CCS.has(binding.cc)) : bindings;
}

interface Pickup {
  position: number;
  value: number;
  caught: boolean;
}

/** Absolute knobs and faders take over when they reach the displayed setting. */
export class MapMidiPickup {
  private readonly states = new Map<number, Pickup>();

  reset(): void { this.states.clear(); }

  /** Drops one CC's state, so it has to be caught again (a knob another mode played meanwhile). */
  forget(cc: number): void { this.states.delete(cc); }

  /** Whether this CC's knob has reached its setting; undefined until it has moved. */
  caught(cc: number): boolean | undefined { return this.states.get(cc)?.caught; }

  /** Which way to turn a knob that has not caught its setting yet; undefined once caught or before it has moved. */
  direction(binding: Pick<MapMidiBinding, 'cc' | 'min' | 'max'>, current: number): 'up' | 'down' | undefined {
    const state = this.states.get(binding.cc);
    if (!state || state.caught) return;
    return state.position < (current - binding.min) / (binding.max - binding.min) ? 'up' : 'down';
  }

  move(binding: MapMidiBinding, position: number, current: number): number | undefined {
    const last = this.states.get(binding.cc);
    const previous = last?.value === current ? last : undefined;
    const target = (current - binding.min) / (binding.max - binding.min);
    const crossed = previous && previous.position !== position && (previous.position - target) * (position - target) <= 0;
    if ((!previous?.caught && !crossed) || previous?.position === position) {
      const caught = !!previous?.caught || Math.abs(position - target) <= 1 / 127;
      this.states.set(binding.cc, { position, value: current, caught });
      return;
    }
    const raw = Math.max(binding.min, Math.min(binding.max, binding.min + position * (binding.max - binding.min)));
    const rounded = binding.min + Math.round((raw - binding.min) / binding.step) * binding.step;
    const value = position === 0 || position === 1 ? raw : Math.max(binding.min, Math.min(binding.max, rounded));
    this.states.set(binding.cc, { position, value, caught: true });
    return value === current ? undefined : value;
  }
}
