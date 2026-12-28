/**
 * How Create's rack shares its width. Every column in it is as wide as every other. The dials, the rails, + and Main always stay;
 * then come effects with one column, the last opened first; then their second columns; then the instrument's picture; then, while
 * there is room to spare, what waits behind All and the pictures of effects. What is left widens the columns. Pure.
 */
import type { DeviceId } from './dials';

export const RAIL = { /** The dials. */ box: 276, rail: 28, add: 40, gap: 4, height: 244, /** The narrowest a column gets. */ least: 132, /** And to bring in what can wait. */ easy: 140 } as const;
export interface RoomFor {
  width: number; /** Clip editing in Perform has none. */ dials: boolean; /** Main's columns. */ main: number;
  effects: readonly { id: DeviceId; /** It has a second column. */ two: boolean; /** And a picture. */ face: boolean }[];
  /** What a hand has open, the last first; `layer` is one of them. */ open: readonly DeviceId[];
  /** The instrument's picture, and how many columns wait behind All. */ face: boolean; waiting: number;
}
export interface Room { /** Every column's width. */ column: number; open: ReadonlySet<DeviceId>; two: ReadonlySet<DeviceId>; face: boolean; /** Waiting columns there is room for. */ extra: number; /** And for what is no setting: menus of its own, a seed. */ options: boolean; faces: ReadonlySet<DeviceId>;
  /** What all columns have together. */ across: number; /** Not even the rails fit: the effects scroll sideways. */ scrolls: boolean }

export function railRoom({ width, dials, main, effects, open: wanted, face: hasFace, waiting }: RoomFor): Room {
  const parts = effects.length + 3 + Number(dials), across = width - (dials ? RAIL.box : 0) - RAIL.add - RAIL.rail * (effects.length + 2) - RAIL.gap * (parts - 1);
  let units = main; const room = (least: number) => across / (units + 1) >= least && !!++units;
  const open = new Set<DeviceId>(), two = new Set<DeviceId>(), faces = new Set<DeviceId>(), of = (id: DeviceId) => effects.find(e => e.id === id), line = wanted.filter(id => id === 'layer' || of(id));
  for (const id of line) if (room(RAIL.least)) open.add(id);
  for (const id of line) if (open.has(id) && of(id)?.two && room(RAIL.least)) two.add(id);
  const face = hasFace && room(RAIL.least);
  let extra = 0; while (extra < waiting && room(RAIL.easy)) extra++;
  const options = extra === waiting && (!hasFace || face) && room(RAIL.easy + 20);
  for (const e of effects) if (e.face && open.has(e.id) && room(RAIL.easy)) faces.add(e.id);
  // The one a hand asked for last always opens: the effects scroll as it is, or start to.
  const forced = !open.size && line.length > 0; if (forced) open.add(line[0]);
  const scrolls = forced || across / units < RAIL.least;
  return { column: Math.max(RAIL.least, across / units), open, two, face, extra, options, faces, across, scrolls };
}
/** The columns behind an open All, side by side in the room there is. Where they don't all fit the last one in view is cut through, so it is plain there are more. */
export function waitingWidth(columns: number, free: number, width: number): number {
  if (!columns) return 0;
  const cue = width < 1400 ? .15 : .3, each = columns * RAIL.least <= free ? free / columns : free / (Math.max(1, Math.floor(free / RAIL.least - cue)) + cue);
  return Math.min(260, each);
}
