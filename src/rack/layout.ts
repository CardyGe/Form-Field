/** Which devices of the rack are open and which are folded to a strip, so that all of them fit side by side. Pure. */
import { type DeviceId } from './dials';

export const RACK = { box: 248, open: 240, /** One column, for an effect with few settings. */ narrow: 190, meridian: 460, strip: 52, add: 48, /** The dark ground between two devices, as rack.css has it. */ gap: 5, /** A column of settings, and how many rows fit under a display, under an effect's amount and in a whole device. */ column: 124, under: 4, effect: 7, beside: 8, face: 220 } as const;
/** `columns`: how many its settings need, 0 while that is not known. `faced`: it has a display to drag in. */
export const openWidth = (device: DeviceId, kind: string, columns = 0, faced = true): number => device === 'src' && kind === 'meridian' ? RACK.meridian
  : !faced && device !== 'src' && device !== 'layer' && columns === 1 ? RACK.narrow : RACK.open;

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
  // A narrow one folded on the way may fit after all.
  for (const id of new Set(open)) if (ids.includes(id) && !kept.includes(id)) { kept.push(id); if (total() > room) kept.pop(); }
  return kept;
}
export interface Shape { width: number; columns: number; /** Its display stands beside its settings, at full height. */ beside: boolean }
/**
 * The room left over, dealt out to the open devices until it is gone: columns first, where settings are still hidden, the
 * instrument's before the others', then what remains to all alike. `needs` says how many columns each fills at so many rows, 0 while that is not known.
 */
export function fillRoom(open: readonly DeviceId[], room: number, width: (id: DeviceId) => number, needs: (id: DeviceId, rows: number) => number, faced: (id: DeviceId) => boolean, fixed: DeviceId | null, meridian: boolean): Map<DeviceId, Shape> {
  const shapes = new Map(open.map(id => [id, { width: width(id), columns: width(id) === RACK.narrow ? 1 : 2, beside: id === 'src' && meridian } as Shape]));
  let left = room - open.reduce((sum, id) => sum + width(id) + RACK.gap, 0);
  const rowsOf = (id: DeviceId, shape: Shape) => shape.beside ? RACK.beside : id !== 'layer' && faced(id) ? RACK.under : id === 'src' ? RACK.beside : RACK.effect;
  const free = open.filter(id => id !== fixed);
  for (const id of free) {
    const shape = shapes.get(id)!, src = id === 'src';
    // An instrument's display moves beside its settings once that shows more of them than below it.
    if (src && !shape.beside && faced(id) && needs(id, RACK.under) > 2 && left >= RACK.face + 2 * RACK.column + 20 - shape.width) { left -= RACK.face + 2 * RACK.column + 20 - shape.width; shape.width = RACK.face + 2 * RACK.column + 20; shape.beside = true; }
    const rows = rowsOf(id, shape);
    while (left >= RACK.column && shape.columns < needs(id, rows)) { shape.columns++; shape.width += RACK.column; left -= RACK.column; }
  }
  // Never more columns than there is something for.
  for (const [id, shape] of shapes) shape.columns = Math.min(shape.columns, needs(id, rowsOf(id, shape)) || shape.columns);
  // The instrument takes a double share of the rest.
  const parts = free.reduce((n, id) => n + (id === 'src' ? 2 : 1), 0);
  let rest = Math.max(0, left);
  if (parts) free.forEach((id, i) => { const share = i === free.length - 1 ? rest : Math.floor(Math.max(0, left) / parts) * (id === 'src' ? 2 : 1); shapes.get(id)!.width += share; rest -= share; });
  return shapes;
}
/** Where a carried device lands: its place among the ones that can move, by the middle of each. */
export function dropPlace(middles: readonly number[], x: number): number { return middles.filter(middle => middle < x).length; }
