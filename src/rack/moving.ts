/** What a setting that moves by itself does: the stretch it covers, where it is now, and a hand carrying the whole stretch along. Pure. */
import { hashSeed } from '../core/project';
import { LINK_REACH, layerLink, layerLinkRange } from '../core/layer-links';
import { sampleModulation } from '../core/timeline';
import { motionIgnored } from '../meridian/parameters';
import type { Layer } from '../shared/types';
import { definitionOf, readSetting, writeSetting, type DeviceId } from './dials';

export interface Stretch { by: 'motion' | 'link'; from: number; to: number }
const within = (n: number, d: { min: number; max: number }) => Math.min(d.max, Math.max(d.min, n));

/** Null while nothing moves it. A link has the last word over a movement, as in the picture. */
export function stretchOf(layer: Layer, key: string): Stretch | null {
  const d = definitionOf(layer, key), link = layerLink(layer, key), mod = layer.modulations[key];
  if (!d) return null;
  const at = readSetting(layer, 'src', key), range = link?.on ? layerLinkRange(layer, key) : null, span = range ? range.max - range.min : 0, reach = LINK_REACH[key] ?? span;
  if (link && range) return link.mode === 'control' ? { by: 'link', from: within(range.min + span * link.low, d), to: within(range.min + span * link.high, d) } : { by: 'link', from: at, to: within(at + link.amount * reach, d) };
  if (!mod || motionIgnored(layer, key)) return null;
  if (mod.range) return { by: 'motion', from: within(mod.range.min, d), to: within(mod.range.max, d) };
  // The layer's own rotation moves over two turns, twice what its slider has.
  const by = Math.abs(mod.amount) * (key === 'transform.rotation' ? 2 : 1) * (d.max - d.min) / 2;
  return { by: 'motion', from: within(at - by, d), to: within(at + by, d) };
}
/** Where a movement has it at this moment of the loop. */
export function motionNow(layer: Layer, key: string, phase: number): number | undefined {
  const mod = layer.modulations[key], stretch = stretchOf(layer, key), d = definitionOf(layer, key);
  if (!mod || !d || stretch?.by !== 'motion') return undefined;
  const signal = sampleModulation(mod, phase, hashSeed(`${layer.params.seed ?? hashSeed(layer.id)}:${key}`));
  if (mod.range) return mod.range.min + (mod.range.max - mod.range.min) * (.5 + signal * .5);
  return within(readSetting(layer, 'src', key) + signal * mod.amount * (key === 'transform.rotation' ? 2 : 1) * (d.max - d.min) / 2, d);
}
/** Sets a setting by hand. A movement between two endpoints goes along with it, as far as there is room for both. */
export function carry(layer: Layer, device: DeviceId, key: string, value: number): Layer {
  const range = layer.modulations[key]?.range, d = definitionOf(layer, key), next = writeSetting(layer, device, key, value);
  if (!range || !d) return next;
  const by = Math.min(d.max - Math.max(range.min, range.max), Math.max(d.min - Math.min(range.min, range.max), readSetting(next, device, key) - readSetting(layer, device, key)));
  return by ? { ...next, modulations: { ...next.modulations, [key]: { ...next.modulations[key], range: { min: range.min + by, max: range.max + by } } } } : next;
}
