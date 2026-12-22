/**
 * What a press on the operator stage grabs, and what dragging a box handle does. Pure, so the rules are tested;
 * MapPanel turns pointer events into these questions and the answers into edits.
 */
import { STAGE_SIZE, isShapeLocked, isShapeShown, type Group, type Point, type Shape } from './show';
import { flatten, hitShape, nearestSide, ringBounds, rotateAbout, scaleAbout, type Matrix } from './outline';
import { shownOnWall } from './draw';
import { ownCornersPinnable } from './placement';

type Shapes = { shapes: Shape[]; groups: Group[] };
/** The selected shapes; ring and index name the chosen point of the first one (ring -1 is its outline). */
export interface Selection { ids: string[]; ring: number; index: number | null }
export type BoxHandle = 'nw' | 'ne' | 'se' | 'sw' | 'turn';
export type Picked =
  | { kind: 'handle'; shapeId: string; ring: number; index: number; which: 'in' | 'out' }
  | { kind: 'point'; shapeId: string; ring: number; index: number }
  | { kind: 'pin'; shapeId: string; index: number }
  | { kind: 'box'; handle: BoxHandle }
  | { kind: 'side'; shapeId: string; ring: number; index: number; t: number }
  | { kind: 'shape'; shapeId: string }
  | { kind: 'empty' };
/** Distances in stage pixels: how close counts as on a point, how far the box handles sit outside the box, how far above it the turn handle is. */
export interface Reach { reachPx: number; outsetPx: number; turnPx: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Screen pixels (MapPanel scales them to the stage): how close counts as on a point, how far box handles sit outside the box and the turn handle above it. */
export const GRAB_PX = 14, BOX_OUTSET_PX = 20, TURN_PX = 26;
/** Screen pixels the pointer must travel before a press becomes a drag. */
export const DRAG_START_PX = 4;

/** Where a pressed point sits relative to the pointer (stage fractions): the drag keeps it, so the point never jumps under the pointer. */
export const grabOffset = (target: Point, pointer: Point): Point => ({ x: target.x - pointer.x, y: target.y - pointer.y });
export const dragTo = (pointer: Point, offset: Point): Point => ({ x: pointer.x + offset.x, y: pointer.y + offset.y });

export function crossedThreshold(from: Point, to: Point, px = DRAG_START_PX): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) >= px;
}

/** Same thing picked, including how far along a side (the hover dot follows the pointer). */
export function samePick(a: Picked | null, b: Picked | null): boolean {
  if (!a || !b) return a === b;
  return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
}

const toPx = (p: Point): Point => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const rings = (shape: Shape) => [shape.points, ...shape.holes];

/** The box around the selected shapes' outlines, in stage pixels; null when none is selected. */
export function selectionBox(show: Shapes, ids: string[]): Box | null {
  const shapes = show.shapes.filter(s => ids.includes(s.id));
  if (!shapes.length) return null;
  const b = ringBounds(shapes.map(s => s.points));
  return { x0: b.x0 * STAGE_SIZE.width, y0: b.y0 * STAGE_SIZE.height, x1: b.x1 * STAGE_SIZE.width, y1: b.y1 * STAGE_SIZE.height };
}

/** Where the box's handles are drawn and grabbed, in stage pixels. */
export function boxHandles(box: Box, reach: Pick<Reach, 'outsetPx' | 'turnPx'>): Record<BoxHandle, Point> {
  const o = reach.outsetPx;
  return {
    nw: { x: box.x0 - o, y: box.y0 - o }, ne: { x: box.x1 + o, y: box.y0 - o },
    se: { x: box.x1 + o, y: box.y1 + o }, sw: { x: box.x0 - o, y: box.y1 + o },
    turn: { x: (box.x0 + box.x1) / 2, y: box.y0 - o - reach.turnPx },
  };
}

/** A shape a press can reach: shown on the stage, where a selected shape counts as shown even when Solo hides it (its outline and handles are drawn). */
export const pickable = (show: Shapes, s: Shape, soloed: string[], selectedIds: string[]): boolean => shownOnWall(show, s, soloed) || (selectedIds.includes(s.id) && isShapeShown(show, s));

/**
 * What a press at `at` (stage fractions) grabs: the chosen point's handles, points, box handles, sides, a shape, or nothing.
 * `mods`: Shift adds to the selection and Alt copies, so under either an unselected shape's corner is not grabbed in one press.
 * `soloed`: the shape ids Solo leaves on the stage; any other shape is not shown, so it is neither lit, grabbed nor blocking.
 */
export function pick(at: Point, show: Shapes, selection: Selection, reach: Reach, mods: { shift?: boolean; alt?: boolean } = {}, soloed: string[] = []): Picked {
  const p = toPx(at);
  const shownHere = (s: Shape) => pickable(show, s, soloed, selection.ids);
  const selected = show.shapes.filter(s => selection.ids.includes(s.id) && isShapeShown(show, s));
  const editable = selected.length === selection.ids.length && selected.length > 0 && !selected.some(s => isShapeLocked(show, s));
  const single = editable && selected.length === 1 ? selected[0] : null;

  if (single && selection.index !== null) {
    const point = rings(single)[selection.ring + 1]?.[selection.index];
    if (point) for (const which of ['out', 'in'] as const) {
      const h = point[which];
      if (h && dist(p, toPx({ x: point.x + h.x, y: point.y + h.y })) <= reach.reachPx) return { kind: 'handle', shapeId: single.id, ring: selection.ring, index: selection.index, which };
    }
  }
  // A pinned shape that does not pin by its own corners has four handles of its own; they come before its points,
  // since they start on its box's corners, where points often are.
  if (single && single.placement.kind === 'pin' && single.placement.pin && !ownCornersPinnable(single)) {
    const i = single.placement.pin.findIndex(q => dist(p, toPx(q)) <= reach.reachPx);
    if (i >= 0) return { kind: 'pin', shapeId: single.id, index: i };
  }
  if (single) {
    let best: { ring: number; index: number; d: number } | null = null;
    rings(single).forEach((ring, r) => ring.forEach((point, index) => {
      const d = dist(p, toPx(point));
      if (d <= reach.reachPx && (!best || d < best.d)) best = { ring: r - 1, index, d };
    }));
    if (best) { const b = best as { ring: number; index: number }; return { kind: 'point', shapeId: single.id, ring: b.ring, index: b.index }; }
  }
  if (editable) {
    const box = selectionBox(show, selected.map(s => s.id))!;
    const handles = boxHandles(box, reach);
    for (const handle of ['turn', 'nw', 'ne', 'se', 'sw'] as const) if (dist(p, handles[handle]) <= reach.reachPx) return { kind: 'box', handle };
  }
  if (single) {
    let best: { ring: number; index: number; t: number; distance: number } | null = null;
    rings(single).forEach((ring, r) => {
      const near = nearestSide(at, ring);
      if (near.distance <= reach.reachPx && (!best || near.distance < best.distance)) best = { ring: r - 1, ...near };
    });
    if (best) { const b = best as { ring: number; index: number; t: number }; return { kind: 'side', shapeId: single.id, ring: b.ring, index: b.index, t: b.t }; }
  }
  // One-gesture grab: the topmost shown shape under or near the pointer offers its corners without being selected first,
  // but only if it is free and unselected; otherwise it blocks the shapes below (never reach through it).
  const top = [...show.shapes].reverse().find(s => shownHere(s)
    && (hitShape(at, s.points, s.holes) || rings(s).some(ring => ring.some(q => dist(p, toPx(q)) <= reach.reachPx))));
  if (top && !mods.shift && !mods.alt && !selection.ids.includes(top.id) && !isShapeLocked(show, top)) {
    let best: { ring: number; index: number; d: number } | null = null;
    rings(top).forEach((ring, r) => ring.forEach((point, index) => {
      const d = dist(p, toPx(point));
      if (d <= reach.reachPx && (!best || d < best.d)) best = { ring: r - 1, index, d };
    }));
    if (best) { const b = best as { ring: number; index: number }; return { kind: 'point', shapeId: top.id, ring: b.ring, index: b.index }; }
  }
  // The last shape in the list is drawn on top, so it is the one picked.
  const hit = [...show.shapes].reverse().find(s => shownHere(s) && hitShape(at, s.points, s.holes));
  return hit ? { kind: 'shape', shapeId: hit.id } : { kind: 'empty' };
}

/**
 * The transform a box handle asks for, in stage pixels. A corner scales from the opposite corner (Shift keeps the
 * proportions, Alt scales about the centre); the turn handle turns about the box's centre (Shift in 15 degree steps).
 */
export function transformFor(handle: BoxHandle, start: Point, now: Point, box: Box, shift: boolean, alt = false): Matrix {
  const c = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  if (handle === 'turn') {
    let angle = Math.atan2(now.y - c.y, now.x - c.x) - Math.atan2(start.y - c.y, start.x - c.x);
    if (shift) { const step = Math.PI / 12; angle = Math.round(angle / step) * step; }
    return rotateAbout(c, angle);
  }
  const pivot = alt ? c : { x: handle === 'nw' || handle === 'sw' ? box.x1 : box.x0, y: handle === 'nw' || handle === 'ne' ? box.y1 : box.y0 };
  const factor = (n: number, s: number, p: number) => {
    const f = Math.abs(s - p) < 1e-9 ? 1 : (n - p) / (s - p);
    return Math.abs(f) < 0.01 ? Math.sign(f || 1) * 0.01 : f;
  };
  let sx = factor(now.x, start.x, pivot.x), sy = factor(now.y, start.y, pivot.y);
  if (shift) { const s = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx) * s; sy = Math.sign(sy) * s; }
  return scaleAbout(pivot, sx, sy);
}

/** Whether the line from p to q comes into the box: what is left of it after each side of the box has cut it. */
function crosses(p: Point, q: Point, { x0, y0, x1, y1 }: Box): boolean {
  let from = 0, to = 1;
  for (const [d, start, end] of [[q.x - p.x, x0 - p.x, x1 - p.x], [q.y - p.y, y0 - p.y, y1 - p.y]]) {
    if (d === 0) { if (start > 0 || end < 0) return false; continue; }
    from = Math.max(from, Math.min(start / d, end / d)); to = Math.min(to, Math.max(start / d, end / d));
  }
  return from <= to;
}

/** The shapes shown (Solo counts) that the box from `a` to `b` touches (stage fractions), in list order; `whole`: only those wholly inside it. */
export function marqueeSelect(show: Shapes, a: Point, b: Point, soloed: string[] = [], whole = false): string[] {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const inside = (s: Shape) => flatten(s.points).every(p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1);
  // Touched: a side comes into the box, or the box lies within the shape (in a hole it touches nothing).
  const touched = (s: Shape) => hitShape({ x: x0, y: y0 }, s.points, s.holes) || rings(s).some(ring => { const flat = flatten(ring); return flat.some((p, i) => crosses(p, flat[(i + 1) % flat.length], { x0, y0, x1, y1 })); });
  return show.shapes.filter(s => shownOnWall(show, s, soloed) && (whole ? inside(s) : touched(s))).map(s => s.id);
}
