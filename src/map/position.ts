/** A shape's (or a selection's) place and size as numbers: read from its box, and set by moving, scaling or turning it. */
import type { EditAction } from './editor';
import { selectionBox } from './gestures';
import { isCurved, rotateAbout, scaleAbout } from './outline';
import { STAGE_SIZE, type Point, type Shape, type ShowDocument } from './show';

/** Stage pixels; turn in degrees, or null where a shape has no angle of its own. */
export interface Position { x: number; y: number; w: number; h: number; turn: number | null }
export type PositionField = keyof Position;

const toPx = (p: Point): Point => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });

/** The angle of a four-cornered shape: that of its first side. Others keep none (the show stores points, not angles). */
function angleOf(shape: Shape): number | null {
  if (shape.points.length !== 4 || shape.points.some(isCurved)) return null;
  const [a, b, c] = shape.points.map(toPx), angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  // A flipped shape runs the other way round, so its first side may point back: that is not half a turn.
  const flipped = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < 0;
  return flipped ? angle > 90 ? angle - 180 : angle <= -90 ? angle + 180 : angle : angle;
}

export function positionOf(show: ShowDocument, ids: string[]): Position | null {
  const box = selectionBox(show, ids), one = ids.length === 1 ? show.shapes.find(s => s.id === ids[0]) : undefined;
  return box && { x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0, turn: one ? angleOf(one) : null };
}

/** The edit that sets one field; for `turn` without an angle of its own, `value` is how far to turn. Null when there is nothing to do. */
export function positionEdit(show: ShowDocument, ids: string[], field: PositionField, value: number): EditAction | null {
  const now = positionOf(show, ids);
  if (!now || !Number.isFinite(value) || Math.abs(value - (now[field] ?? 0)) < 1e-6) return null;
  if (field === 'x') return { type: 'moveShapes', shapeIds: ids, dx: (value - now.x) / STAGE_SIZE.width, dy: 0 };
  if (field === 'y') return { type: 'moveShapes', shapeIds: ids, dx: 0, dy: (value - now.y) / STAGE_SIZE.height };
  if (field === 'turn') {
    // About the middle of the corners, which stays put however often it turns; a box's middle does not.
    const corners = show.shapes.filter(s => ids.includes(s.id)).flatMap(s => s.points).map(toPx), mean = (k: 'x' | 'y') => corners.reduce((n, p) => n + p[k], 0) / corners.length;
    return { type: 'transformShapes', shapeIds: ids, matrix: rotateAbout({ x: mean('x'), y: mean('y') }, (value - (now.turn ?? 0)) * Math.PI / 180) };
  }
  // Scaled from its top-left corner, never thinner than a pixel.
  const by = Math.max(1, value) / Math.max(now[field], 1e-6);
  return { type: 'transformShapes', shapeIds: ids, matrix: scaleAbout({ x: now.x, y: now.y }, field === 'w' ? by : 1, field === 'h' ? by : 1) };
}
