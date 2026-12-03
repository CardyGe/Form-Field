import { KALEIDOSCOPE_INPUT, visibleParameterDefinitions } from '../core/project';
import { MIDIMIX_STRIP_CCS } from '../react/midimix';
import { MIDIMIX_MAP, midimixInputs } from '../morphogen/midimix-map';
import { kaleidoscopeInput, supportsFeedback } from '../rendering/feedback';
import type { Layer, LayerKind } from '../shared/types';
import { BRIGHTNESS_MAX, SOFT_EDGE_MAX, type ShowDocument } from './show';
import { activeParameterLink, reactable } from './targets';

interface Binding {
  cc: number;
  control: string;
  label: string;
  min: number;
  max: number;
  step: number;
}
export type MapMidiBinding = Binding & ({ kind: 'shape'; key: 'brightness' | 'softEdge' } | { kind: 'param'; key: string });

/** Each pair starts with the instrument's most visible shape and movement controls. */
const CHARACTER: Record<LayerKind, readonly [string, string]> = {
  surface: ['scale', 'warp'],
  sculpture: ['opening', 'twist'],
  fractal: ['scale', 'twist'],
  oil: ['cellSize', 'iridescence'],
  liquid: ['scale', 'warp'],
  scope: ['radius', 'sway'],
  super8: ['erosion', 'travel'],
  graphic: ['size', 'amplitude'],
  orbital: ['orbitTwist', 'orbitRate'],
  image: ['saturation', 'exposure'],
  smokecloud: ['cloudCore', 'cloudTurbulence'],
  meridian: ['macroDensity', 'macroSpeed'],
  morphogen: ['growth', 'chaos'],
  kaleidoscope: ['cell', 'twist'],
  livingink: ['relief', 'flow'],
  relief: ['opening', 'motion'],
  resonance: ['bandWidth', 'modalBlend'],
  texturecuts: ['scale', 'motion'],
  glitchtunnel: ['boxSize', 'tunnelZoom'],
  rings: ['ringsHigh', 'ringBreath'],
  fluted: ['fluteWidth', 'paneBreath'],
};
const FINISH_AMOUNTS = ['printMix', 'tileAmount', 'charAmount', 'ledAmount', 'toonMix', 'crtAmount', 'vhsAmount', 'echo'];

export function activeMapMidiFinish(layer: Layer | undefined): string | undefined {
  return layer && FINISH_AMOUNTS.find(key => layer.params[key] > 0 && !layer.modulations[key]);
}

export function mapMidiLayer(layers: readonly Layer[], requested: string | undefined): number {
  const chosen = layers.findIndex(layer => layer.id === requested);
  return chosen >= 0 ? chosen : layers.reduce((front, layer, index) =>
    layer.visible && (layer.opacity > 0 || layer.modulations.opacity) ? index : front, 0);
}

export function mapMidiBindings(show: Pick<ShowDocument, 'links' | 'triggers'>, shapeId: string, sourceId: string | null, index: number, layer?: Layer, finish?: string): MapMidiBinding[] {
  const reserved = new Set([...show.links, ...show.triggers].filter(link => link.on).map(link => link.input));
  const controlled = new Set(show.links.filter(link => link.on && link.mode === 'control').map(link => link.target));
  const available = (cc: number) => !reserved.has(`midi.cc.1.${cc}`);
  const [first, second] = MIDIMIX_STRIP_CCS;
  const bindings: MapMidiBinding[] = [
    { cc: first + 3, control: 'Fader 1', label: 'Brightness', kind: 'shape', key: 'brightness', min: 0, max: BRIGHTNESS_MAX, step: .01 },
    { cc: second + 3, control: 'Fader 2', label: 'Soft edge', kind: 'shape', key: 'softEdge', min: 0, max: SOFT_EDGE_MAX, step: 1 },
  ];
  if (controlled.has(`shape.${shapeId}.brightness`)) bindings.shift();
  if (!layer?.visible || (layer.opacity === 0 && !layer.modulations.opacity)) return bindings.filter(binding => available(binding.cc));
  const definitions = visibleParameterDefinitions(layer).filter(d => d.max > d.min && reactable(d).ok &&
    !d.structural && !d.momentary && !layer.modulations[d.key] && activeParameterLink(layer, d.key) &&
    !controlled.has(`source.${sourceId}.param.${index}.${d.key}`));
  const defs = new Map(definitions.map(d => [d.key, d]));
  if (!supportsFeedback(layer) || (layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below)) defs.delete('echo');
  const assigned = new Set<string>();
  const [character, motion] = CHARACTER[layer.kind];
  const knobs: [number, string, string[]][] = [
    [first, 'Strip 1 · top', [character, 'emberOpening', 'opening', 'scale', 'saturation']],
    [first + 1, 'Strip 1 · middle', [motion, 'motion', 'flow', 'emberTurbulence', 'detail', 'exposure']],
    [first + 2, 'Strip 1 · bottom', ['hue', 'colourHueDrift', 'saturation']],
    [second, 'Strip 2 · top', ['lightBloomAmount', 'glowMix', 'bloom', 'exposure']],
    [second + 1, 'Strip 2 · middle', ['bendAmount', 'warpIn', 'toneContrast']],
    [second + 2, 'Strip 2 · bottom', [...(finish ? [finish] : []), 'lightAfterglow', 'afterglow', 'echo', 'printMix', 'toneContrast']],
  ];
  for (const [cc, control, candidates] of knobs) {
    if (!available(cc)) continue;
    const key = candidates.find(candidate => defs.has(candidate) && !assigned.has(candidate));
    if (!key) continue;
    assigned.add(key);
    const { min, max, step, label } = defs.get(key)!;
    bindings.push({ cc, control, kind: 'param', key, min, max, step, label });
  }
  return bindings.filter(binding => available(binding.cc));
}

const MORPHOGEN_CCS = new Set(midimixInputs(MIDIMIX_MAP).filter(name => name.startsWith('midi.cc.1.')).map(name => Number(name.slice(10))));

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
    const raw = binding.min + position * (binding.max - binding.min);
    const rounded = binding.min + Math.round((raw - binding.min) / binding.step) * binding.step;
    const value = position === 0 || position === 1 ? raw : Math.max(binding.min, Math.min(binding.max, rounded));
    this.states.set(binding.cc, { position, value, caught: true });
    return value === current ? undefined : value;
  }
}
