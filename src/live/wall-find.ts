/**
 * Finds the projected picture in the camera's view, for Reverse: the wall goes dark, then white, and what brightened is the
 * picture. Each side is a line fitted to the edge of the bright patch, so somebody standing in the way of part of a side, or
 * a chair, does not move it.
 */
import { isWall, type WallCorners } from './wall';

export const FIND_SIZE = [320, 180] as const;
export type WallResult = { corners: WallCorners } | { failed: 'dim' | 'cut' | 'shape' };
/** The least the wall must brighten, out of 255. */
const LEAST = 10;

/** `dark` and `lit` are the camera's brightness, 0..255, row 0 at the top. */
export function findWall(dark: Float32Array, lit: Float32Array, width: number, height: number): WallResult {
  const rise = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    let sum = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (y + j) * width + x + i; sum += lit[k] - dark[k]; }
    rise[y * width + x] = sum / 9;
  }
  const sorted = Float32Array.from(rise).sort(), bright = sorted[Math.floor(sorted.length * .985)];
  if (bright < LEAST) return { failed: 'dim' };
  // The room brightens too, from light coming back off the wall; half way up is well clear of it.
  const patch = largest(rise, bright * .45, width, height);
  if (patch.length < width * height * .03) return { failed: 'dim' };

  // The first guess at the corners is the patch's furthest points along the diagonals.
  const at = (k: number): [number, number] => [k % width, Math.floor(k / width)];
  const furthest = (score: (x: number, y: number) => number) => at(patch.reduce((best, k) => score(...at(k)) > score(...at(best)) ? k : best, patch[0]));
  const quad = [furthest((x, y) => -x - y), furthest((x, y) => x - y), furthest((x, y) => x + y), furthest((x, y) => y - x)];
  const inside = new Uint8Array(width * height);
  for (const k of patch) inside[k] = 1;

  const sides: Line[] = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4], across = i % 2 === 0, from = i === 0 || i === 3 ? 1 : -1;
    const low = across ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), high = across ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]), trim = (high - low) * .08;
    const points: [number, number][] = [];
    let cut = 0;
    for (let s = Math.ceil(low + trim); s <= high - trim; s++) {
      const limit = across ? height : width;
      for (let n = 0; n < limit; n++) {
        const d = from > 0 ? n : limit - 1 - n;
        if (!inside[across ? d * width + s : s * width + d]) continue;
        if (n <= 1) cut++;
        points.push([s, d]);
        break;
      }
    }
    if (points.length < 6) return { failed: 'shape' };
    // A side lying along the edge of the view is where the camera stops seeing, not where the picture ends.
    if (cut > points.length * .5) return { failed: 'cut' };
    sides.push({ across, ...fit(points) });
  }
  const corners = [meet(sides[0], sides[3]), meet(sides[0], sides[1]), meet(sides[2], sides[1]), meet(sides[2], sides[3])]
    .map(([x, y]) => [(x + .5) / width, (y + .5) / height] as [number, number]);
  const area = Math.abs(corners.reduce((sum, [x, y], i) => { const [u, v] = corners[(i + 1) % 4]; return sum + x * v - u * y; }, 0)) / 2 * width * height;
  return isWall(corners) && patch.length > area * .6 && patch.length < area * 1.25 ? { corners } : { failed: 'shape' };
}

/** A side as d = slope · s + offset: s runs along it, x for the top and bottom, y for the left and right. */
interface Line { across: boolean; slope: number; offset: number }

/** Least squares, three times, leaving out what lies far off the line each time. */
function fit(points: [number, number][]): { slope: number; offset: number } {
  // Starts from the median slope of far-apart pairs, so even a third of the side being covered cannot tilt it.
  const half = points.length >> 1, slopes = points.slice(0, half).map(([s, d], i) => (points[i + half][1] - d) / (points[i + half][0] - s)).sort((a, b) => a - b);
  let slope = slopes[slopes.length >> 1];
  const offsets = points.map(([s, d]) => d - slope * s).sort((a, b) => a - b);
  let offset = offsets[offsets.length >> 1];
  for (const reach of [6, 3, 2]) {
    const kept = points.filter(([s, d]) => Math.abs(d - slope * s - offset) <= reach);
    if (kept.length < 6) break;
    const ms = kept.reduce((t, p) => t + p[0], 0) / kept.length, md = kept.reduce((t, p) => t + p[1], 0) / kept.length;
    let top = 0, bottom = 0;
    for (const [s, d] of kept) { top += (s - ms) * (d - md); bottom += (s - ms) ** 2; }
    slope = top / bottom; offset = md - slope * ms;
  }
  return { slope, offset };
}

function meet(level: Line, upright: Line): [number, number] {
  const x = (upright.slope * level.offset + upright.offset) / (1 - upright.slope * level.slope);
  return [x, level.slope * x + level.offset];
}

/** The biggest connected patch above the threshold, as indices. */
function largest(values: Float32Array, threshold: number, width: number, height: number): number[] {
  const seen = new Uint8Array(values.length);
  let best: number[] = [];
  for (let start = 0; start < values.length; start++) {
    if (seen[start] || values[start] < threshold) continue;
    const patch = [start]; seen[start] = 1;
    for (let i = 0; i < patch.length; i++) {
      const k = patch[i], x = k % width, y = (k - x) / width;
      for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const n = v * width + u;
        if (u >= 0 && v >= 0 && u < width && v < height && !seen[n] && values[n] >= threshold) { seen[n] = 1; patch.push(n); }
      }
    }
    if (patch.length > best.length) best = patch;
  }
  return best;
}
