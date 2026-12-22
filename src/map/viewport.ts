/** The operator's view of the stage: how far it is zoomed, and where. Only this screen's view; the projector never moves. */
import type { Box } from './gestures';
import { STAGE_SIZE } from './show';

/** x, y: how far the stage's top-left corner stands from where Fit puts it, in screen pixels. */
export interface View { scale: number; x: number; y: number }
/** Screen pixels: the stage as Fit shows it, in the area around it. */
export interface Fitted { left: number; top: number; width: number; height: number; areaWidth: number; areaHeight: number }

export const FIT: View = { scale: 1, x: 0, y: 0 };
export const ZOOM_MIN = 0.5, ZOOM_MAX = 16, ZOOM_STEP = 1.25;
/** Room kept around a selection zoomed to, for its handles. */
const MARGIN_PX = 64;

/** A stage no larger than Fit sits in the middle; a larger one always keeps some of itself at the middle of the area. */
function keep({ scale, x, y }: View, f: Fitted): View {
  const axis = (at: number, start: number, size: number, area: number) => scale <= 1 ? (size - size * scale) / 2 : Math.min(area / 2 - start, Math.max(area / 2 - start - size * scale, at));
  return { scale, x: axis(x, f.left, f.width, f.areaWidth), y: axis(y, f.top, f.height, f.areaHeight) };
}

export const panBy = (v: View, dx: number, dy: number, f: Fitted): View => keep({ ...v, x: v.x + dx, y: v.y + dy }, f);

/** Zoomed by `factor` with the point at `at` (screen pixels within the area) staying where it is. */
export function zoomAbout(v: View, factor: number, at: { x: number; y: number }, f: Fitted): View {
  const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.scale * factor)), k = scale / v.scale, px = at.x - f.left, py = at.y - f.top;
  return keep({ scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, f);
}

/** The view with this box (stage pixels) in the middle, as large as fits with its handles. */
export function zoomToBox(box: Box, f: Fitted): View {
  const k = f.width / STAGE_SIZE.width, room = (area: number, size: number) => Math.max(1, area - 2 * MARGIN_PX) / Math.max(1, size * k);
  const scale = Math.min(ZOOM_MAX, Math.max(1, Math.min(room(f.areaWidth, box.x1 - box.x0), room(f.areaHeight, box.y1 - box.y0))));
  return keep({ scale, x: f.areaWidth / 2 - f.left - (box.x0 + box.x1) / 2 * k * scale, y: f.areaHeight / 2 - f.top - (box.y0 + box.y1) / 2 * k * scale }, f);
}
