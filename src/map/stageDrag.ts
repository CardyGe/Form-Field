/**
 * What a drag on the operator stage asks for at each move. Pure, so the rules are tested; MapPanel turns pointer events
 * into these questions and shows the answers.
 */
import type { EditAction } from './editor';
import { clampToStage, rectangleFromDrag } from './geometry';
import { dragTo, transformFor, type Box, type BoxHandle } from './gestures';
import { ellipseRing, squareBox, triangleRing } from './outline';
import { joinedAnchors, snapMove, snapPoint, type SnapTarget } from './snap';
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
  | { kind: 'pen-handle' };

/** snap: how far it reaches in stage pixels, or null when it is off. */
export interface DragMods { shift: boolean; alt: boolean; snap: number | null }
export interface DragEdit { action: EditAction | null; snapped: SnapTarget | null }

const stagePx = (p: Point) => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });

/** The edit a drag asks for with the pointer at `at` (stage fractions), or null when it asks for none; and what it snapped to. */
export function dragEdit(show: ShowDocument, d: EditDrag, at: Point, mods: DragMods): DragEdit {
  let snapped: SnapTarget | null = null;
  const snap = (p: Point, exclude: string[]): Point => {
    if (mods.snap === null) return p;
    const r = snapPoint(p, show, { shapeIds: exclude }, mods.snap);
    snapped = r.target;
    return r.at;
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
      case 'box': return { type: 'transformShapes', shapeIds: d.shapeIds, matrix: transformFor(d.handle, d.start, stagePx(at), d.box, mods.shift, mods.alt) };
      case 'move': {
        let dx = at.x - d.start.x, dy = at.y - d.start.y;
        // Shift keeps to one direction: the one moved further on the wall.
        const across = Math.abs(dx) * STAGE_SIZE.width >= Math.abs(dy) * STAGE_SIZE.height;
        if (mods.shift) { if (across) dy = 0; else dx = 0; }
        if (mods.snap !== null) {
          const shapes = show.shapes.filter(s => d.shapeIds.includes(s.id));
          const r = snapMove(shapes.flatMap(s => [...s.points, ...s.holes.flat()]), dx, dy, show, { shapeIds: d.shapeIds }, mods.snap);
          dx = r.dx; dy = r.dy; snapped = r.target;
        }
        if (mods.shift) { if (across) dy = 0; else dx = 0; }
        if (d.copies) return { type: 'duplicateShapes', shapeIds: d.shapeIds, ids: d.copies.ids, sourceIds: d.copies.sourceIds, offset: { dx, dy } };
        return { type: 'moveShapes', shapeIds: d.shapeIds, dx, dy };
      }
    }
  })();
  return { action, snapped };
}
