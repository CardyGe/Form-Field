/**
 * A layer's own links: sound, the beat or MIDI moving one of its settings while it plays. They belong to the layer, so they go
 * wherever the composition goes (a saved file, Map, Perform). The project is never changed, only what is drawn; an export draws
 * the set values. The target is a setting's key, or `opacity`, `transform.x`, `transform.y`, `transform.scale`, `transform.rotation`.
 */
import { StructureHold } from '../meridian/structure-hold';
import { evaluate, smooth, type Link, type Range } from '../react/links';
import type { Signals } from '../react/signals';
import type { Layer, Project } from '../shared/types';
import { PulseClock, clockTarget, isClockTarget, phaseShift, pulsesIn } from './clocks';
import { activeParameterLink, reactable } from './linkable';
import { readParameterDefinitions } from './project';

/** The layer's own settings that are not parameters. */
const PLACEMENT: Record<string, Range> = {
  opacity: { min: 0, max: 1 }, 'transform.x': { min: -2, max: 2 }, 'transform.y': { min: -2, max: 2 },
  'transform.scale': { min: .05, max: 8 }, 'transform.rotation': { min: -Math.PI * 2, max: Math.PI * 2 },
};

/** How far a full Amount moves the ones whose sliders run far past what a hit can use. */
export const LINK_REACH: Record<string, number> = { 'transform.x': 1, 'transform.y': 1, 'transform.scale': 1, 'transform.rotation': Math.PI };

/** The range a link moves within, or null where this setting cannot follow sound. */
export function layerLinkRange(layer: Layer, key: string): Range | null {
  if (PLACEMENT[key]) return PLACEMENT[key];
  const d = readParameterDefinitions(layer.kind).find(item => item.key === key);
  return d && d.max > d.min && !d.momentary && typeof layer.params[key] === 'number' && reactable(d).ok && activeParameterLink(layer, key) ? d : null;
}

/** Motion between two endpoints takes no notice of the set value, so there is nothing for a link to move. */
export const linkBlocked = (layer: Layer, key: string): boolean => !!layer.modulations[key]?.range;

export const layerLink = (layer: Layer, key: string): Link | undefined => layer.links?.find(l => l.target === key);

/** The layer with this link in place of any other on the same setting; `null` takes it away. */
export function setLayerLink(layer: Layer, key: string, link: Link | null): Layer {
  const { links = [], ...rest } = layer, others = links.filter(l => l.target !== key);
  const next = link ? [...others, link] : others;
  return next.length ? { ...rest, links: next } : rest;
}

/** The layer without its links on these settings. */
export const dropLayerLinks = (layer: Layer, keys: readonly string[]): Layer => keys.reduce((l, key) => setLayerLink(l, key, null), layer);

const live = (layer: Layer): Link[] => layer.visible ? layer.links?.filter(l => l.on) ?? [] : [];
/** Every signal a composition's own links listen to. */
export const layerLinkInputs = (project: Project): string[] => project.layers.flatMap(l => live(l).map(link => link.input));
export const hasLayerLinks = (project: Project): boolean => project.layers.some(l => live(l).length > 0);

/** The composition as its settings stand, with nothing listening. */
export function withoutLayerLinks(project: Project): Project {
  if (!project.layers.some(l => l.links)) return project;
  return { ...project, layers: project.layers.map(({ links: _links, ...layer }) => layer) };
}

const read = (layer: Layer, key: string): number =>
  key === 'opacity' ? layer.opacity : key.startsWith('transform.') ? layer.transform[key.slice(10) as keyof Layer['transform']] : layer.params[key];

/** Applies the links frame by frame, keeping each one's rise and fall between frames. */
export class LayerLinks {
  /** `hands`: what the sound on Play's controls does (`heardLayer` in mix/board.ts, which stands on this file). */
  constructor(private readonly hands: (layer: Layer, links: readonly Link[], heard: (link: Link) => number | null) => Layer = layer => layer) {}
  private readonly state = new Map<string, Map<string, number>>();
  private readonly structure = new StructureHold();
  /** What is drawn now, by layer and setting, for the marker on the slider. */
  private readonly values = new Map<string, Map<string, number>>();
  /** Where each device on a clock of its own is, by layer and target. */
  private readonly clocks = new Map<string, Map<string, PulseClock>>();
  private signals: Signals = {};
  private last: number | undefined;

  /** `hold`: playback is paused, so every link stays where it was. */
  apply(project: Project, signals: Signals | undefined, now: number, phase: number, hold = false): Project {
    if (!project.layers.some(l => l.links)) { this.state.clear(); this.values.clear(); this.clocks.clear(); this.last = undefined; return project; }
    // A window that was hidden, or held, must not jump the rise and fall by its gap.
    const dt = hold || this.last === undefined ? 0 : Math.max(0, Math.min(.25, (now - this.last) / 1000));
    this.last = now;
    if (!hold) this.signals = signals ?? {};
    for (const id of this.state.keys()) if (!project.layers.some(l => l.id === id && l.links)) { this.state.delete(id); this.values.delete(id); this.clocks.delete(id); }
    const layers = project.layers.map((original, index): Layer => {
      const { links: _links, ...set } = original, links = live(original);
      if (!links.length) { this.values.delete(set.id); return set; }
      const state = this.state.get(set.id) ?? new Map<string, number>(), values = new Map<string, number>();
      this.state.set(set.id, state); this.values.set(set.id, values);
      for (const id of state.keys()) if (!links.some(l => l.id === id)) state.delete(id);
      // Play's controls first: a setting with a link of its own moves from where they put it.
      const layer = this.hands(set, links, link => {
        const raw = this.signals[link.input];
        if (raw === undefined) { state.delete(link.id); return null; }
        const at = Math.min(1, Math.max(0, raw)), s = smooth(state.get(link.id) ?? at, at, dt, link.attackMs, link.releaseMs);
        state.set(link.id, s); return s;
      });
      const params = Object.entries(layer.params).flatMap(([key, value]) => value === set.params[key] || links.some(l => l.target === key) ? [] : [{ layer: index, key, value }]), next: Layer = { ...layer, transform: { ...layer.transform } };
      for (const key of new Set(links.map(l => l.target))) {
        const range = layerLinkRange(layer, key);
        if (!range || linkBlocked(layer, key)) continue;
        const base = read(layer, key), reach = LINK_REACH[key], mine = links.filter(l => l.target === key);
        const value = Math.min(range.max, Math.max(range.min, evaluate(base, reach ? { min: base - reach, max: base + reach } : range, mine, this.signals, state, dt)));
        if (key === 'opacity') next.opacity = value;
        else if (key.startsWith('transform.')) next.transform[key.slice(10) as keyof Layer['transform']] = value;
        else { params.push({ layer: index, key, value }); continue; }
        values.set(key, value);
      }
      const held = this.structure.apply(layer.id, project, params, phase) ?? [];
      for (const { key, value } of held) values.set(key, value);
      if (held.length) next.params = { ...layer.params, ...Object.fromEntries(held.map(o => [o.key, o.value])) };
      const clocks = this.clocks.get(layer.id) ?? new Map<string, PulseClock>(), shifts: Record<string, number> = {};
      this.clocks.set(layer.id, clocks);
      for (const { target, input } of links) if (isClockTarget(target)) {
        const device = target.slice(clockTarget('').length), clock = clocks.get(target) ?? new PulseClock(), { perLoop, params: more } = pulsesIn(next, device, input, project.duration);
        clocks.set(target, clock);
        const at = clock.step(input, this.signals, dt, device === 'src' ? perLoop / project.duration : 0);
        if (at === null) continue;
        shifts[device] = phaseShift(next, device, at, perLoop, phase);
        if (more) next.params = { ...next.params, ...more };
      }
      if (Object.keys(shifts).length) next.clocks = shifts;
      return next;
    });
    return { ...project, layers };
  }

  /** How strong a link's sound is now, with its rise and fall. */
  heard(layerId: string, link: Link): number | undefined { return this.state.get(layerId)?.get(link.id); }
  value(layerId: string, key: string): number | undefined { return this.values.get(layerId)?.get(key); }
}
