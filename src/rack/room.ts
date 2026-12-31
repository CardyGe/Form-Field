/**
 * How the rack along the foot shares its width, on every screen. Every column in it is as wide as every other. The dials, the
 * rails and + always stay; then devices open with their first columns, the last asked for first; then effects' second columns;
 * then the instrument's picture; then, while there is room to spare, what waits behind All and the pictures of effects. What is
 * left widens the columns. Pure.
 */
import type { DeviceId } from './dials';
import { ROWS } from './rail';

export const RAIL = { /** The dials. */ box: 276, rail: 28, add: 40, gap: 4, height: 244, /** A setting, and what one more row adds. */ row: 34, /** Vary at the end, and with How much beside it. */ vary: 172, varyWide: 318, /** The narrowest a column gets. */ least: 132, /** And to bring in what can wait. */ easy: 140, /** And the widest: a slider's hand movement is 240 px. */ most: 300 } as const;
export interface RoomDevice {
  id: DeviceId; /** The columns it opens with: Main, an effect's first, or a panel's own. */ columns: number;
  /** An effect has a second. */ two?: boolean; /** And a picture. */ face?: boolean; /** How many wait behind All. */ waiting?: number; /** They come together or not at all. */ whole?: boolean;
}
export interface RoomFor {
  width: number; /** Clip editing in Perform has none. */ dials: boolean; add: boolean; /** What Vary takes at the end; 0 where there is none. */ vary?: number;
  /** The row, left to right. The instrument is `src`. */ devices: readonly RoomDevice[];
  /** What a hand has open, the last first. */ open: readonly DeviceId[];
  /** Something besides the instrument is always open: the effects scroll to make room for it. */ keep?: boolean;
}
export interface Room {
  /** Every column's width. */ column: number; open: ReadonlySet<DeviceId>; two: ReadonlySet<DeviceId>; /** Those whose picture shows. */ faces: ReadonlySet<DeviceId>;
  /** Waiting columns there is room for. Below 0: how many of a panel's own there is none for. */ extra: ReadonlyMap<DeviceId, number>; /** Room for what is no setting of the instrument: menus of its own, a seed. */ options: boolean;
  /** What all columns have together, and what none of them takes. */ across: number; free: number; /** Not even the rails fit: the effects scroll sideways. */ scrolls: boolean;
}

export function railRoom({ width, dials, add, vary = 0, devices, open: wanted, keep = false }: RoomFor): Room {
  const parts = devices.length + Number(dials) + Number(add) + Number(vary > 0), across = width - vary - (dials ? RAIL.box : 0) - (add ? RAIL.add : 0) - RAIL.rail * devices.length - RAIL.gap * (parts - 1);
  let units = 0; const room = (least: number, n = 1) => across / (units + n) >= least && !!(units += n);
  const open = new Set<DeviceId>(), two = new Set<DeviceId>(), faces = new Set<DeviceId>(), extra = new Map<DeviceId, number>();
  const line = [...new Set(wanted)].flatMap(id => devices.filter(d => d.id === id)), src = line.find(d => d.id === 'src'), others = line.filter(d => d !== src);
  // The first one always opens.
  for (const d of line) if (d.columns && (room(RAIL.least, d.columns) || !units && !!(units = d.columns))) open.add(d.id);
  // One panel with more columns than the whole rack holds shows those that fit; the rest wait behind its All.
  const most = Math.max(1, Math.floor(across / RAIL.least)), cut = units - most;
  if (cut > 0 && open.size === 1 && !keep) units = most;
  // The one a hand asked for last always opens: the effects scroll as it is, or start to.
  const forced = keep && others.length > 0 && !others.some(d => open.has(d.id));
  for (const d of others) if (open.has(d.id) && d.two && room(RAIL.least)) two.add(d.id);
  const wait = (d: RoomDevice) => { const all = d.waiting ?? 0, step = d.whole ? all : 1; let n = 0; while (n < all && room(RAIL.easy, step)) n += step; extra.set(d.id, n); };
  const main = src && open.has('src') ? src : null;
  if (main) { if (main.face && room(RAIL.least)) faces.add('src'); wait(main); }
  const options = !!main && extra.get('src') === (main.waiting ?? 0) && (!main.face || faces.has('src')) && room(RAIL.easy + 20);
  for (const d of others) if (d.face && open.has(d.id) && room(RAIL.easy)) faces.add(d.id);
  for (const d of others) if (open.has(d.id)) wait(d);
  if (forced) open.add(others[0].id);
  if (cut > 0 && units === most) for (const id of open) if (id !== 'src') extra.set(id, -cut);
  const column = units ? Math.min(RAIL.most, Math.max(RAIL.least, across / units)) : RAIL.least;
  return { column, open, two, faces, extra, options, across, free: Math.max(0, across - units * column), scrolls: forced || across < units * RAIL.least };
}
/** Where a carried device lands: its place among the ones that can move, by the middle of each. */
export const dropPlace = (middles: readonly number[], x: number): number => middles.filter(middle => middle < x).length;
/** The width of each column behind an open All: they share what there is with the panel and the picture, which take at least their `floors`. */
export function shareWidth(free: number, columns: number, floors: readonly number[] = []): number {
  let left = free, n = columns + floors.length;
  for (const floor of [...floors].sort((a, b) => b - a)) { if (floor <= left / n) break; left -= floor; n--; }
  return n ? Math.max(RAIL.least, Math.min(260, left / n)) : 0;
}
/** Play's rack with every setting of one device: from three rows, as high as its foot is closed, and lower ones. */
export const TIGHT = { rows: 3, head: 34, row: 30 } as const;
/** As low as it goes; Vary's box, once a hand has opened it, takes six rows, and the dials' box seven. */
export function tightRoom(most: number, dials: boolean, varyOpen: boolean, fits: (w: Whole) => boolean): Whole {
  const from = dials ? ROWS + 1 : varyOpen ? ROWS : TIGHT.rows, steps = Array.from({ length: most - from + 1 }, (_, i): Whole => ({ packed: false, way: true, dials, vary: true, alone: true, rows: from + i }));
  return steps.find(fits) ?? steps.at(-1)!;
}
/** The most rows the rack may have in a window this high: the picture over it keeps its part. */
export const mostRows = (high: number): number => Math.max(ROWS, Math.floor((high * .75 - 130) / RAIL.row));
/** How the rack makes room for all of one device. */
export interface Whole { /** Settings that wait go under the columns that are there. */ packed: boolean; /** The instrument folds. */ way: boolean; /** The dials stay. */ dials: boolean; /** Vary's box stays open. */ vary: boolean; /** It has the rack to itself. */ alone: boolean; rows: number }
/** Up to so many rows the dials stay beside it, and up to so many the other rails do. */
const EASY = 8, HIGH = 10;
/** What changes least comes first: as it is, packed, without the instrument, a little higher, with Vary folded, without the dials, then by itself and as high
 * as it takes. If nothing is enough, the last. `keep`: what is in use stays, the dials or Vary's limits. */
export function wholeRoom(most: number, has: { way: boolean; dials: boolean; vary: boolean }, keep: { dials: boolean; vary: boolean }, fits: (w: Whole) => boolean): Whole {
  const { way, dials, vary } = has, less = { dials: dials && keep.dials, vary: vary && keep.vary }, steps: Whole[] = [];
  const add = (step: Omit<Whole, 'rows'>, to = ROWS) => { for (let rows = ROWS; rows <= Math.min(to, most); rows++) steps.push({ ...step, rows }); };
  add({ packed: false, way: false, dials, vary, alone: false }); add({ packed: true, way: false, dials, vary, alone: false }); if (way) add({ packed: false, way: true, dials, vary, alone: false });
  add({ packed: true, way, dials, vary, alone: false }, EASY); add({ packed: true, way, dials, vary: less.vary, alone: false }, EASY);
  add({ packed: true, way, ...less, alone: false }, HIGH); add({ packed: true, way, ...less, alone: true }, most);
  return steps.find(fits) ?? steps.at(-1)!;
}
