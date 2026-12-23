/**
 * Where the projected picture is in the camera's view, for Reverse: four corners, and the transform that lines the camera
 * up with the picture. Right for a flat wall; a person standing in front of it lands where their shadow does only when the
 * camera is near the projector.
 */
import { isPinnable, squareToQuad, type H3 } from '../map/homography';

/** Top left, top right, bottom right, bottom left, in the camera's 16:9 view: 0..1 from its top left. */
export type WallCorners = [number, number][];
/** homography.ts judges quads in projector pixels; the camera's view is measured as if it were this many across. */
const VIEW = 1000;
const points = (corners: WallCorners) => corners.map(([x, y]) => ({ x: x * VIEW, y: y * VIEW }));

/** Four corners that can carry a picture. They may lie a little outside the view, where the camera cuts the picture off. */
export function isWall(value: unknown): value is WallCorners {
  return Array.isArray(value) && value.length === 4
    && value.every(p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number' && Number.isFinite(n) && n >= -.5 && n <= 1.5))
    && isPinnable(points(value as WallCorners)).ok;
}

/** From a point in the picture to the same point in the camera, both 0..1 with the origin bottom left. Null: the picture fills the view. */
export function pictureToCamera(corners: WallCorners | null): H3 | null {
  if (!corners || !isWall(corners)) return null;
  const [tl, tr, br, bl] = corners.map(([x, y]) => ({ x: x * VIEW, y: (1 - y) * VIEW }));
  const h = squareToQuad([bl, br, tr, tl]);
  return h && h.map((v, i) => i < 6 ? v / VIEW : v) as H3;
}
