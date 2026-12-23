/** Fracture's wall, cut into pieces: seeded, and the same for the same numbers. */
export interface Shard { x: number; y: number; points: [number, number][]; rand: number }

const MOST = 1400;
const hash = (n: number, seed: number) => { const v = Math.sin(n * 127.1 + seed * .0137 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** The points the pieces grow from, over a wall that reaches `halfW` and `halfH` from the middle. */
function sites(cut: number, count: number, halfW: number, halfH: number, strikeX: number, strikeY: number, seed: number): [number, number][] {
  const out: [number, number][] = [], reach = Math.hypot(halfW + Math.abs(strikeX), halfH + Math.abs(strikeY));
  if (cut === 0) {
    // A blow: small pieces where it lands, in rings that widen outwards.
    let r = .55 / count, n = 0;
    out.push([strikeX, strikeY]);
    while (r < reach && out.length < MOST) {
      const wide = Math.max(.5 / count, r * .3), around = Math.max(6, Math.round(Math.PI * 2 * r / (wide * 1.15))), turn = hash(n, seed) * 6.283;
      for (let i = 0; i < around; i++) {
        const id = n * 191 + i, a = turn + (i + .75 * (hash(id, seed + 3) - .5)) / around * Math.PI * 2, d = r + wide * .62 * (hash(id, seed + 7) - .5);
        out.push([strikeX + Math.cos(a) * d, strikeY + Math.sin(a) * d]);
      }
      r += wide; n++;
    }
    return out;
  }
  // Splinters stand tall, blocks lie in courses like masonry.
  let sx = 1 / count, sy = 1 / count;
  if (cut === 2) { sx *= .55; sy *= 3.2; } else if (cut === 3) { sx *= 1.5; sy *= .75; }
  const grow = Math.max(1, Math.sqrt((2 * halfW / sx + 2) * (2 * halfH / sy + 2) / MOST)); sx *= grow; sy *= grow;
  const jitter = cut === 3 ? .16 : .85, nx = Math.ceil(halfW / sx), ny = Math.ceil(halfH / sy);
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const id = (j + 500) * 1009 + i + 500;
    out.push([(i + (cut === 3 && j & 1 ? .5 : 0) + jitter * (hash(id, seed) - .5)) * sx, (j + jitter * (hash(id, seed + 5) - .5)) * sy]);
  }
  return out;
}

/** Cuts the wall so that every point belongs to the piece whose site is nearest: the pieces fill it with no gap and no overlap. */
export function shatter(cut: number, count: number, halfW: number, halfH: number, strikeX: number, strikeY: number, seed: number): Shard[] {
  const all = sites(cut, count, halfW, halfH, strikeX, strikeY, seed).filter(([x, y]) => Math.abs(x) <= halfW && Math.abs(y) <= halfH);
  const size = Math.max(2 / count, .02), bins = new Map<string, number[]>(), key = (i: number, j: number) => `${i},${j}`;
  all.forEach(([x, y], i) => { const k = key(Math.floor(x / size), Math.floor(y / size)); const bin = bins.get(k); if (bin) bin.push(i); else bins.set(k, [i]); });
  const far = Math.ceil(2 * Math.max(halfW, halfH) / size) + 1, out: Shard[] = [];
  all.forEach(([x, y], own) => {
    let poly: [number, number][] = [[-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]];
    const bx = Math.floor(x / size), by = Math.floor(y / size);
    for (let ring = 0; ring <= far; ring++) {
      // Nothing past twice the farthest corner can cut this piece.
      const most = Math.max(...poly.map(q => Math.hypot(q[0] - x, q[1] - y)));
      if ((ring - 1) * size > 2 * most) break;
      for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        for (const other of bins.get(key(bx + i, by + j)) ?? []) {
          if (other === own) continue;
          const [ox, oy] = all[other], nx = ox - x, ny = oy - y, mid = (ox * ox + oy * oy - x * x - y * y) / 2, next: [number, number][] = [];
          for (let k = 0; k < poly.length; k++) {
            const a = poly[k], b = poly[(k + 1) % poly.length], da = a[0] * nx + a[1] * ny - mid, db = b[0] * nx + b[1] * ny - mid;
            if (da <= 0) next.push(a);
            if (da < 0 !== db < 0 && da !== db) { const t = da / (da - db); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
          }
          poly = next;
          if (poly.length < 3) return;
        }
      }
    }
    let area = 0, cx = 0, cy = 0;
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], c = a[0] * b[1] - b[0] * a[1]; area += c; cx += (a[0] + b[0]) * c; cy += (a[1] + b[1]) * c; }
    if (Math.abs(area) < 1e-7) return;
    out.push({ x: cx / (3 * area), y: cy / (3 * area), points: poly, rand: hash(own, seed + 23) });
  });
  return out;
}
