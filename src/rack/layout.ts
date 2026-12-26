/** Which devices of the rack are open and which are folded to a strip, so that all of them fit side by side. Pure. */
import { type DeviceId } from './dials';

export const RACK = { box: 256, open: 244, meridian: 464, strip: 54, add: 54, gap: 6 } as const;
export const openWidth = (device: DeviceId, kind: string): number => device === 'src' && kind === 'meridian' ? RACK.meridian : RACK.open;

/**
 * Keeps as many devices open as there is room for. `open` has the one used last first; that one always stays. To make room
 * the ones to its right fold first, the longest unused of them first, and the instrument last of all: the device just opened
 * then stays under the pointer.
 */
export function fitOpen(ids: readonly DeviceId[], open: readonly DeviceId[], room: number, width: (id: DeviceId) => number): DeviceId[] {
  let kept = open.filter((id, i) => ids.includes(id) && open.indexOf(id) === i);
  const total = () => ids.reduce((sum, id) => sum + (kept.includes(id) ? width(id) : RACK.strip) + RACK.gap, 0);
  while (kept.length > 1 && total() > room) {
    const at = ids.indexOf(kept[0]), oldest = kept.slice(1).reverse();
    const out = oldest.find(id => id !== 'src' && ids.indexOf(id) > at) ?? oldest.find(id => id !== 'src') ?? 'src';
    kept = kept.filter(id => id !== out);
  }
  return kept;
}
/** Where a carried device lands: its place among the ones that can move, by the middle of each. */
export function dropPlace(middles: readonly number[], x: number): number { return middles.filter(middle => middle < x).length; }
