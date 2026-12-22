/**
 * What a drag on the operator stage asks for at each move. Pure, so the rules are tested; MapPanel turns pointer events
 * into these questions and shows the answers.
 */
import type { EditAction } from './editor';
import { clampToStage, rectangleFromDrag } from './geometry';
import { dragTo, selectionBox, transformFor, type Box, type BoxHandle } from './gestures';
import { ellipseRing, ringBounds, squareBox, triangleRing } from './outline';
import { joinedAnchors, snapMove, snapPoint, type Snapped, type SnapReach } from './snap';
import { STAGE_SIZE, type Point, type ShowDocument } from './show';

/** A drawn box smaller than this (projector pixels) creates nothing. */
export const MIN_DRAG_PX = 4;

/** Where a press landed (client pixels) and whether it has moved far enough to be a drag yet. `grab`, where a drag has one: the grabbed point's offset from the pointer, kept while dragging. */
type Press = { down: { x: number; y: number }; armed: boolean };
export type EditDrag =
  | { kind: 'draw'; tool: 'rectangle' | 'triangle' | 'ellipse'; start: Point; id: string; hole: string | null; colour: string }
  | ({ kind: 'move'; /** The shape pressed: a click without a drag leaves it alone selected. */ pressed: string; shapeIds: string[]; start: Point; copies: { ids: string[]; sourceIds: string[] } | null } & Press)
  | ({ kind: 'point'; shapeId: string; ring: number; index: number; start: Point; alt: boolean; grab: Point } & Press)
  | ({ kind: 'handle'; shapeId: string; ring: number; index: number; which: 'in' | 'out'; grab: Point } & Press)
  | ({ kind: 'box'; handle: BoxHandle; start: Point; box: Box; shapeIds: string[] } & Press)
  | ({ kind: 'pin'; shapeId: string; index: number; start: Point; grab: Point } & Press)
  | ({ kind: 'corner'; index: number; start: Point; grab: Point } & Press);
export type Drag = EditDrag
  | { kind: 'marquee'; start: Point; now: Point; additive: boolean }
  | { kind: 'pen-handle' }
  | { kind: 'pan'; x: number; y: number };

/** snap: how far it reaches in stage pixels, or null when it is off. unseen: shapes not on the stage (Solo hides them), which nothing snaps to. */
export interface DragMods { shift: boolean; alt: boolean; snap: SnapReach | null; unseen?: string[] }
export interface DragEdit { action: EditAction | null; snapped: Snapped }
export const UNSNAPPED: Snapped = { target: null, guides: [], held: [] };

const stagePx = (p: Point) => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });
const stageOf = (p: Point) => ({ x: p.x / STAGE_SIZE.width, y: p.y / STAGE_SIZE.height });

/** The edit a drag asks for with the pointer at `at` (stage fractions), or null when it asks for none; and what it snapped to. */
export function dragEdit(show: ShowDocument, d: EditDrag, at: Point, mods: DragMods): DragEdit {
  let snapped = UNSNAPPED;
  const unseen = mods.unseen ?? [];
  const snap = (p: Point, exclude: string[]): Point => {
    if (mods.snap === null) return p;
    const { at, ...rest } = snapPoint(p, show, { shapeIds: [...exclude, ...unseen] }, mods.snap);
    snapped = rest;
    return at;
  };
  const action = ((): EditAction | null => {
    switch (d.kind) {
      case 'draw': {
        let to = snap(at, []);
        if (mods.shift) to = squareBox(d.start, to);
        if (Math.abs(to.x - d.start.x) * STAGE_SIZE.width < MIN_DRAG_PX || Math.abs(to.y - d.start.y) * STAGE_SIZE.height < MIN_DRAG_PX) return null;
        const points = d.tool === 'ellipse' ? ellipseRing(d.start, to) : d.tool === 'triangle' ? triangleRing(d.start, to) : rectangleFromDrag(d.start, to);
        return d.hole ? { type: 'addHole', shapeId: d.hole, points } : { type: 'addShape', id: d.id, points, colour: d.colour };
      }
      case 'point': {
        const joined = mods.snap !== null, shape = show.shapes.find(s => s.id === d.shapeId);
        const from = (d.ring < 0 ? shape?.points : shape?.holes[d.ring])?.[d.index];
        const exclude = [d.shapeId, ...(joined && from ? joinedAnchors(show, d.shapeId, from).map(j => j.shapeId) : [])];
        return { type: 'movePoint', shapeId: d.shapeId, ring: d.ring, index: d.index, to: snap(clampToStage(dragTo(at, d.grab)), exclude), joined };
      }
      case 'pin': return { type: 'movePin', shapeId: d.shapeId, index: d.index, to: snap(dragTo(at, d.grab), [d.shapeId]) };
      case 'corner': return { type: 'moveStageCorner', index: d.index, to: dragTo(at, d.grab) };
      case 'handle': return { type: 'moveHandle', shapeId: d.shapeId, ring: d.ring, index: d.index, which: d.which, to: dragTo(at, d.grab), mirror: !mods.alt };
      case 'box': {
        const now = stagePx(at), { box } = d;
        if (d.handle === 'turn') return { type: 'transformShapes', shapeIds: d.shapeIds, matrix: transformFor('turn', d.start, now, box, mods.shift) };
        // The box's own corner follows the pointer, not the handle drawn outside it, so it is the corner that snaps.
        const west = d.handle === 'nw' || d.handle === 'sw', north = d.handle === 'nw' || d.handle === 'ne';
        const corner = { x: west ? box.x0 : box.x1, y: north ? box.y0 : box.y1 };
        let to = { x: corner.x + now.x - d.start.x, y: corner.y + now.y - d.start.y };
        const scaled = () => transformFor(d.handle, corner, to, box, mods.shift, mods.alt);
        if (mods.snap !== null) {
          // Keeping proportions, the corner runs along its diagonal: it stops where that meets a line.
          const m = scaled(), on = mods.shift ? { x: corner.x * m[0] + m[4], y: corner.y * m[3] + m[5] } : to;
          const { at: q, ...rest } = snapPoint(stageOf(on), show, { shapeIds: [...d.shapeIds, ...unseen] }, mods.snap, mods.shift);
          snapped = rest;
          if (!mods.shift) to = stagePx(q);
          else if (rest.guides.length) {
            const { axis } = rest.guides[0], size = stagePx(q)[axis], pivot = { x: mods.alt ? (box.x0 + box.x1) / 2 : west ? box.x1 : box.x0, y: mods.alt ? (box.y0 + box.y1) / 2 : north ? box.y1 : box.y0 };
            const by = Math.abs((size - pivot[axis]) / (corner[axis] - pivot[axis]));
            to = { x: pivot.x + (corner.x - pivot.x) * Math.sign(m[0]) * by, y: pivot.y + (corner.y - pivot.y) * Math.sign(m[3]) * by };
            snapped = { ...rest, guides: rest.guides.slice(0, 1) };
          }
        }
        return { type: 'transformShapes', shapeIds: d.shapeIds, matrix: scaled() };
      }
      case 'move': {
        let dx = at.x - d.start.x, dy = at.y - d.start.y;
        // Shift keeps to one direction: the one moved further on the wall.
        const across = Math.abs(dx) * STAGE_SIZE.width >= Math.abs(dy) * STAGE_SIZE.height;
        if (mods.shift) { if (across) dy = 0; else dx = 0; }
        if (mods.snap !== null) {
          const shapes = show.shapes.filter(s => d.shapeIds.includes(s.id));
          const r = snapMove(shapes.flatMap(s => [...s.points, ...s.holes.flat()]), dx, dy, show, { shapeIds: [...d.shapeIds, ...unseen] }, mods.snap);
          ({ dx, dy } = r); snapped = { target: r.target, guides: r.guides, held: r.held };
        }
        if (mods.shift) { if (across) dy = 0; else dx = 0; snapped = { ...snapped, guides: snapped.guides.filter(g => g.axis === (across ? 'x' : 'y')) }; }
        if (d.copies) return { type: 'duplicateShapes', shapeIds: d.shapeIds, ids: d.copies.ids, sourceIds: d.copies.sourceIds, offset: { dx, dy } };
        return { type: 'moveShapes', shapeIds: d.shapeIds, dx, dy };
      }
    }
  })();
  return { action, snapped };
}

/** The numbers beside the pointer during a drag: where the thing dragged now is, how large, or how far turned. `after` is the show it leaves. */
export function dragReadout(d: EditDrag, action: EditAction, after: ShowDocument): string {
  const place = (p: Point) => `X ${Math.round(p.x * STAGE_SIZE.width)}  Y ${Math.round(p.y * STAGE_SIZE.height)}`;
  const box = (ids: string[]) => selectionBox(after, ids), size = (b: Box) => `W ${Math.round(b.x1 - b.x0)}  H ${Math.round(b.y1 - b.y0)}`;
  switch (action.type) {
    case 'movePoint': case 'movePin': case 'moveStageCorner': case 'moveHandle': return place(action.to);
    case 'addShape': return size(box([action.id])!);
    case 'addHole': { const b = ringBounds([action.points]); return size({ x0: b.x0 * STAGE_SIZE.width, y0: b.y0 * STAGE_SIZE.height, x1: b.x1 * STAGE_SIZE.width, y1: b.y1 * STAGE_SIZE.height }); }
    case 'moveShapes': case 'duplicateShapes': { const b = box(action.type === 'moveShapes' ? action.shapeIds : action.ids)!; return place(stageOf({ x: b.x0, y: b.y0 })); }
    case 'transformShapes': return d.kind === 'box' && d.handle === 'turn' ? `${Math.round(Math.atan2(action.matrix[1], action.matrix[0]) * 1800 / Math.PI) / 10 + 0}°` : size(box(action.shapeIds)!);
    default: return '';
  }
}
