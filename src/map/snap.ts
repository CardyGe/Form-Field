/**
 * Snap: while drawing or dragging, a point jumps to another shape's corner, then to its sides, then to the stage's
 * edges and centre lines and the other shapes' edges and centres, when within reach (in projector pixels; the caller
 * converts its screen reach).
 * Joined corners: corners of different shapes on the same spot, which move together.
 */
import { STAGE_SIZE, isShapeShown, type Group, type Point, type Shape } from './show';
import { flatten } from './outline';
import type { Box } from './gestures';

export type SnapTarget = { kind: 'point' | 'side' | 'edge' | 'centre'; at: Point };
/** A line to draw where something lined up, in stage fractions: across ('x') it stands at x = at, from y to y; down ('y') the other way. */
export interface Guide { axis: 'x' | 'y'; at: number; from: number; to: number }
/** held: what this snap holds on to, given back at the next move so that it lets go later than it took hold. */
export interface Snapped { target: SnapTarget | null; guides: Guide[]; held: string[] }
export interface SnapResult extends Snapped { at: Point }
/** Pixels on screen: a snap takes hold within SNAP_PX and lets go past RELEASE_PX, so it never flickers at the edge. */
export const SNAP_PX = 8, RELEASE_PX = 12;
/** The same in stage pixels, with what is held already; a plain number holds nothing. */
export type SnapReach = number | { pull: number; release: number; held: string[] };
type Shapes = { shapes: Shape[]; groups: Group[] };

/** Corners within this many projector pixels are on the same spot. */
export const JOIN_PX = 0.5;

const toPx = (p: Point): Point => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });
const fromPx = (p: Point): Point => ({ x: p.x / STAGE_SIZE.width, y: p.y / STAGE_SIZE.height });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const within = (reach: SnapReach, key: string, d: number) => d <= (typeof reach === 'number' ? reach : reach.held.includes(key) ? reach.release : reach.pull);

/** The shapes that can be snapped to (shown, and not excluded), in projector pixels. */
const targets = (show: Shapes, exclude: { shapeIds: string[] }) => show.shapes.filter(s => isShapeShown(show, s) && !exclude.shapeIds.includes(s.id)).map(s => ({
  id: s.id, box: boxOf(flatten(s.points).map(toPx)), rings: [s.points, ...s.holes].map(ring => ({ corners: ring.map(toPx), sides: flatten(ring).map(toPx) })),
}));
type Target = ReturnType<typeof targets>[number];
const boxOf = (points: Point[]): Box => {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};

/** along: the direction a snap to an upright or level side leaves free. */
interface Hit { kind: 'point' | 'side'; at: Point; d: number; key: string; along: 'x' | 'y' | null }
/** The nearest corner in reach of `p`, or failing that the nearest side in reach. `name`: which moving point `p` is. */
function nearestOnShapes(p: Point, name: string, shapes: Target[], reach: SnapReach): Hit | null {
  let point: Hit | null = null, side: Hit | null = null;
  for (const shape of shapes) shape.rings.forEach(({ corners, sides }, r) => {
    corners.forEach((q, i) => {
      const d = dist(p, q), key = `${name}>${shape.id}.${r}.${i}`;
      if ((!point || d < point.d) && within(reach, key, d)) point = { kind: 'point', at: q, d, key, along: null };
    });
    sides.forEach((a, i) => {
      const b = sides[(i + 1) % sides.length], dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
      const u = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      const q = { x: a.x + dx * u, y: a.y + dy * u }, d = dist(p, q), key = `${name}>${shape.id}.${r}.side`;
      if ((!side || d < side.d) && within(reach, key, d)) side = { kind: 'side', at: q, d, key, along: Math.abs(dx) < 1e-6 ? 'y' : Math.abs(dy) < 1e-6 ? 'x' : null };
    });
  });
  return point ?? side;
}

/** Something that can line up in one direction: a moving corner (stage lines only), or a moving box's edge or centre. */
interface Feature { name: string; value: number; stageOnly: boolean }
interface Line { c: number; to: number; kind: 'edge' | 'centre'; key: string; guide: Guide }
/** In one direction: the line nearest to any feature and within its reach, among the stage's edges and centre and the other shapes'. */
function nearestLine(axis: 'x' | 'y', features: Feature[], moving: Box, shapes: Target[], reach: SnapReach): Line | null {
  const size = axis === 'x' ? STAGE_SIZE.width : STAGE_SIZE.height, across = axis === 'x' ? STAGE_SIZE.height : STAGE_SIZE.width;
  const span = (b: Box): [number, number] => axis === 'x' ? [b.y0, b.y1] : [b.x0, b.x1];
  const ends = (b: Box): [number, number] => axis === 'x' ? [b.x0, b.x1] : [b.y0, b.y1];
  const lines: { to: number; kind: 'edge' | 'centre'; name: string; span: [number, number]; stage: boolean }[] =
    ([[0, 'edge'], [size / 2, 'centre'], [size, 'edge']] as const).map(([to, kind], i) => ({ to, kind, name: `stage${i}`, span: [0, across], stage: true }));
  for (const s of shapes) { const [a, b] = ends(s.box); ([[a, 'edge'], [(a + b) / 2, 'centre'], [b, 'edge']] as const).forEach(([to, kind], i) => lines.push({ to, kind, name: `${s.id}${i}`, span: span(s.box), stage: false })); }
  let best: { c: number; line: typeof lines[number]; key: string } | null = null;
  for (const f of features) for (const line of lines) {
    if (f.stageOnly && !line.stage) continue;
    const c = line.to - f.value, key = `${axis}${f.name}>${line.name}`;
    if ((!best || Math.abs(c) < Math.abs(best.c) - 1e-6) && within(reach, key, Math.abs(c))) best = { c, line, key };
  }
  if (!best) return null;
  // The guide runs past everything that stands on the same line, the moving thing included.
  const { line } = best, on = lines.filter(l => Math.abs(l.to - line.to) < JOIN_PX).map(l => l.span).concat([span(moving)]);
  return { c: best.c, to: line.to, kind: line.kind, key: best.key, guide: { axis, at: line.to / size, from: Math.min(...on.map(s => s[0])) / across, to: Math.max(...on.map(s => s[1])) / across } };
}
const lineKind = (x: Line | null, y: Line | null) => x?.kind === 'edge' || y?.kind === 'edge' ? 'edge' as const : 'centre' as const;
const heldBy = (...hits: ({ key: string } | null)[]) => hits.flatMap(h => h ? [h.key] : []);
const guidesOf = (...lines: (Line | null)[]) => lines.flatMap(l => l ? [l.guide] : []);

/** linesOnly: corners and sides are left alone, only lining up counts. */
export function snapPoint(at: Point, show: Shapes, exclude: { shapeIds: string[] }, reach: SnapReach, linesOnly = false): SnapResult {
  const p = toPx(at), others = targets(show, exclude), moving = boxOf([p]);
  const hit = linesOnly ? null : nearestOnShapes(p, 'p', others, reach);
  if (hit) return { at: fromPx(hit.at), target: { kind: hit.kind, at: fromPx(hit.at) }, guides: [], held: [hit.key] };
  const x = nearestLine('x', [{ name: 'p', value: p.x, stageOnly: false }], moving, others, reach), y = nearestLine('y', [{ name: 'p', value: p.y, stageOnly: false }], moving, others, reach);
  if (!x && !y) return { at, target: null, guides: [], held: [] };
  const snapped = fromPx({ x: x?.to ?? p.x, y: y?.to ?? p.y });
  return { at: snapped, target: { kind: lineKind(x, y), at: snapped }, guides: guidesOf(x, y), held: heldBy(x, y) };
}

/**
 * A whole shape (or selection) moved by (dx, dy): the move is adjusted so the corner that comes closest to a target
 * lands on it. Corners and sides first; failing those (or along a side that leaves a direction free), each direction
 * lines up on its own: corners with the stage's lines, the box's edges and centre with the other shapes' too.
 */
export function snapMove(points: Point[], dx: number, dy: number, show: Shapes, exclude: { shapeIds: string[] }, reach: SnapReach): Snapped & { dx: number; dy: number } {
  const others = targets(show, exclude), moved = points.map(p => toPx({ x: p.x + dx, y: p.y + dy }));
  let best: (Hit & { from: Point }) | null = null;
  moved.forEach((p, i) => {
    const hit = nearestOnShapes(p, `p${i}`, others, reach);
    // A corner within reach beats any side.
    if (hit && (!best || (hit.kind === 'point' && best.kind === 'side') || (hit.kind === best.kind && hit.d < best.d))) best = { ...hit, from: p };
  });
  const hit = best as (Hit & { from: Point }) | null;
  let cx = hit ? hit.at.x - hit.from.x : 0, cy = hit ? hit.at.y - hit.from.y : 0;
  const box = boxOf(moved);
  const features = (axis: 'x' | 'y', a: number, b: number): Feature[] => [{ name: 'a', value: a, stageOnly: false }, { name: 'c', value: (a + b) / 2, stageOnly: false }, { name: 'b', value: b, stageOnly: false },
    ...moved.map((p, i) => ({ name: `p${i}`, value: p[axis], stageOnly: true }))];
  const x = !hit || hit.along === 'x' ? nearestLine('x', features('x', box.x0, box.x1), box, others, reach) : null;
  const y = !hit || hit.along === 'y' ? nearestLine('y', features('y', box.y0, box.y1), box, others, reach) : null;
  if (x) cx = x.c;
  if (y) cy = y.c;
  if (!hit && !x && !y) return { dx, dy, target: null, guides: [], held: [] };
  // The target is where the snapped corner lands; lined up only, the guides say it all but the kind.
  const at = hit ? fromPx({ x: hit.from.x + cx, y: hit.from.y + cy }) : fromPx({ x: x?.to ?? box.x0, y: y?.to ?? box.y0 });
  return { dx: dx + cx / STAGE_SIZE.width, dy: dy + cy / STAGE_SIZE.height, target: { kind: hit?.kind ?? lineKind(x, y), at }, guides: guidesOf(x, y), held: heldBy(hit, x, y) };
}

/** Other shapes' corners on the same spot as `at` (within JOIN_PX). ring -1 is a shape's outline; 0 and up its holes. */
export function joinedAnchors(show: { shapes: Shape[] }, shapeId: string, at: Point): { shapeId: string; ring: number; index: number }[] {
  const p = toPx(at);
  const out: { shapeId: string; ring: number; index: number }[] = [];
  for (const shape of show.shapes) {
    if (shape.id === shapeId) continue;
    [shape.points, ...shape.holes].forEach((ring, r) => ring.forEach((a, index) => {
      if (dist(toPx(a), p) <= JOIN_PX) out.push({ shapeId: shape.id, ring: r - 1, index });
    }));
  }
  return out;
}
