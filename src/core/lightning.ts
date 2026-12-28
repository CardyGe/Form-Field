import { createRandom } from '../meridian/random';

/**
 * One bolt in its own space: it leaves (0,0,0) and strikes (0,1,0). Nine numbers a piece: from, to, how far along each end is, and its strength.
 * After the channel's own pieces come longer ones, strength below 0, that only carry its glow: a wide glow on every small kink would be drawn hundreds of times over.
 */
export interface Bolt { segments: Float32Array; count: number }
export const BOLT_STRIDE = 9;
/** Pieces of channel that share a piece of glow. */
const GLOW = 4;
/** The field a bolt grows through: cells across, cells along, and how many there are to one bolt's length. */
const WIDE = 145, TALL = 118, FINE = 110;
/** Every branch a bolt could have. Fewer are used from the front, so turning the branches up only ever adds. */
const TIPS = { bolt: 70, fan: 170 };

/** A bolt's own field, already solved: from every place, the way back to the root that costs the least. */
export interface BoltTree { x: Float32Array; y: Float32Array; z: Float32Array; back: Int32Array; far: Float32Array; foot: number; tips: number[]; root: number }

/**
 * Lightning takes the easiest way through air that is easier in some places than others. So the air is a field of uneven
 * cells, and every channel is the cheapest route back to the root: routes meet and share a trunk, as real channels do.
 * A `fan` fills a wedge with branches, as current does when it spreads through glass.
 */
export function growTree(seed: number, fan = false): BoltTree {
  const random = createRandom(seed), n = WIDE * TALL, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), cost = new Float32Array(n);
  // Wide regions of easier air make the long bends, single cells the kinks.
  const coarse = (step: number) => { const w = Math.ceil(WIDE / step) + 2, g = Float32Array.from({ length: w * (Math.ceil(TALL / step) + 2) }, random); return (i: number, j: number) => {
    const u = i / step, v = j / step, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, k = a + b * w; return (g[k] * (1 - p) + g[k + 1] * p) * (1 - q) + (g[k + w] * (1 - p) + g[k + w + 1] * p) * q;
  }; };
  const big = coarse(22), mid = coarse(7), deep = coarse(16), deeper = coarse(5);
  for (let j = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++) {
    const k = i + j * WIDE; x[k] = (i - (WIDE - 1) / 2 + (random() - .5) * .9) / FINE; y[k] = (j - 4 + (random() - .5) * .9) / FINE; z[k] = (deep(i, j) - .5) * .42 + (deeper(i, j) - .5) * .12;
    cost[k] = .12 + 1.5 * big(i, j) ** 2 + 1.1 * mid(i, j) ** 2 + 2.6 * random() ** 4;
  }
  const root = (WIDE - 1) / 2 + 4 * WIDE, x0 = x[root], y0 = y[root], z0 = z[root];
  for (let k = 0; k < n; k++) { x[k] -= x0; y[k] -= y0; z[k] -= z0; }
  // Dijkstra, with a plain binary heap.
  const dear = new Float32Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), far = new Float32Array(n), heap: number[] = [], key: number[] = [];
  const put = (node: number, d: number) => { let i = heap.length; heap.push(node); key.push(d); while (i) { const up = (i - 1) >> 1; if (key[up] <= d) break; heap[i] = heap[up]; key[i] = key[up]; i = up; } heap[i] = node; key[i] = d; };
  const take = () => { const top = heap[0], node = heap.pop()!, d = key.pop()!; const m = heap.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && key[c + 1] < key[c]) c++; if (key[c] >= d) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = node; key[i] = d; } return top; };
  const done = new Uint8Array(n);
  const solve = (until: number) => { while (heap.length) {
    const k = take(); if (done[k]) continue; done[k] = 1; if (k === until) return; const i = k % WIDE, j = (k - i) / WIDE;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj; if (!(di || dj) || a < 0 || b < 0 || a >= WIDE || b >= TALL) continue;
      const m = a + b * WIDE; if (done[m]) continue; const dx = x[m] - x[k], dy = y[m] - y[k], long = Math.hypot(dx, dy), out = Math.hypot(x[k], y[k]);
      // Turning back towards the root is hard work, so branches lean outwards.
      const lean = out > .02 ? (dx * x[k] + dy * y[k]) / (long * out) : dy / long, d = dear[k] + long * cost[m] * (1 + 1.1 * (1 - lean));
      if (d < dear[m]) { dear[m] = d; back[m] = k; far[m] = far[k] + long; put(m, d); }
    }
  } };
  const near = (u: number, v: number) => Math.min(WIDE - 2, Math.max(1, Math.round(u * FINE + (WIDE - 1) / 2))) + Math.min(TALL - 2, Math.max(1, Math.round(v * FINE + 4))) * WIDE;
  // First the channel itself. Once it is open it is the easy road, so the branches leave it along its way and not all at the root.
  const foot = near(0, 1); dear[root] = 0; put(root, 0); solve(foot);
  const way: number[] = []; for (let k = foot; k >= 0; k = back[k]) way.push(k);
  heap.length = key.length = 0; done.fill(0); const was = way.map(k => dear[k]); dear.fill(Infinity); way.forEach((k, i) => { dear[k] = was[i] * (fan ? .75 : .5); put(k, dear[k]); });
  solve(-1);
  const tips: number[] = [];
  if (fan) for (let i = 0; i < TIPS.fan; i++) { const a = (random() + random() - 1) * .62, r = .25 + .8 * Math.sqrt(random()); tips.push(near(Math.sin(a) * r, Math.cos(a) * r)); }
  else for (let i = 0; i < TIPS.bolt; i++) { const v = .12 + .86 * random(), side = random() < .5 ? -1 : 1; tips.push(near(side * (.04 + .34 * random() * random() ** .5 * (.5 + v)), v)); }
  return { x, y, z, back, far, foot, tips, root };
}

/** The pieces of one bolt: its own channel first, from root to foot, then the branches. Quick enough to run while Jagged is dragged, so it works on plain arrays. */
export function growBolt(seed: number, jag: number, branch: number, tree = growTree(seed), fan = false): Bolt {
  const { back, far, foot, tips, root } = tree, n = back.length, way = [foot]; for (let k = foot; k !== root; k = back[k]) way.push(back[k]); way.reverse();
  // Per place: tips that hang below it (-1: not used), how much channel is left below it, its longest child, steps from the root.
  const used = [...way], load = new Int32Array(n).fill(-1), left = new Float32Array(n), next = new Int32Array(n).fill(-1), depth = new Int32Array(n), main = new Uint8Array(n), wanted = Math.round(tips.length * branch);
  for (const k of way) { load[k] = 0; main[k] = 1; }
  for (let i = 0; i < wanted; i++) { const at = used.length; let k = tips[i]; for (; load[k] < 0; k = back[k]) { load[k] = 0; used.push(k); } for (let p = at, q = used.length - 1; p < q; p++, q--) { const t = used[p]; used[p] = used[q]; used[q] = t; } for (k = tips[i]; k >= 0; k = k === root ? -1 : back[k]) load[k]++; }
  // A branch thins towards its own tip.
  for (let i = used.length - 1; i > 0; i--) { const k = used[i], b = back[k]; left[b] = Math.max(left[b], left[k] + far[k] - far[b]); }
  for (let i = used.length - 1; i > 0; i--) { const k = used[i], b = back[k], m = next[b]; if (m < 0 || left[k] >= left[m]) next[b] = k; }
  for (let i = 1; i < way.length; i++) next[way[i - 1]] = way[i];
  // Kinks are how far each place sits from its neighbours' middle: jag 0 irons them out, over 1 sharpens them.
  const smooth = (raw: Float32Array) => { const flat = raw.slice(); for (let pass = 0; pass < 5; pass++) for (const k of used) { const m = next[k]; if (k !== root && k !== foot && m >= 0) flat[k] = flat[k] * .4 + (flat[back[k]] + flat[m]) * .3; } for (const k of used) flat[k] += (raw[k] - flat[k]) * jag * 1.15; return flat; };
  const x = smooth(tree.x), y = smooth(tree.y), z = smooth(tree.z), ex = tree.x[foot], ey = tree.y[foot], ez = tree.z[foot];
  for (const k of used) { const t = y[k] / ey; x[k] -= ex * t; z[k] -= ez * t; y[k] = t; }
  x[root] = y[root] = z[root] = x[foot] = z[foot] = 0; y[foot] = 1;
  const whole = far[foot], most = Math.max(1, wanted), random = createRandom(seed + 5), power = (k: number) => main[k] ? (fan ? 1 - .6 * far[k] / whole : 1) : Math.min(.62, (.10 + .75 * Math.sqrt(load[k] / most)) * Math.min(1, .35 + left[k] * 9));
  for (const k of used) if (k !== root) depth[k] = depth[back[k]] + 1;
  // The glow follows every few steps: a wide glow on each small kink would be drawn hundreds of times over.
  const glow = used.filter(k => k !== root && (depth[k] % GLOW === 0 || next[k] < 0)), count = (used.length - 1) * 2 + glow.length, out = new Float32Array(count * BOLT_STRIDE); let o = 0;
  const put = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, s: number, e: number, p: number) => { out[o++] = ax; out[o++] = ay; out[o++] = az; out[o++] = bx; out[o++] = by; out[o++] = bz; out[o++] = s; out[o++] = e; out[o++] = p; };
  for (const k of used) {
    if (k === root) continue; const b = back[k], long = Math.hypot(x[k] - x[b], y[k] - y[b], z[k] - z[b]), s = far[b] / whole, e = far[k] / whole, h = (s + e) / 2, p = power(k), q = main[k] || main[b] ? p : power(b);
    // One more kink inside every step hides the field's own size.
    const push = () => (random() - .5) * long * .42 * jag, mx = (x[b] + x[k]) / 2 + push(), my = (y[b] + y[k]) / 2 + push(), mz = (z[b] + z[k]) / 2 + push();
    put(x[b], y[b], z[b], mx, my, mz, s, h, (q * 3 + p) / 4); put(mx, my, mz, x[k], y[k], z[k], h, e, (q + p * 3) / 4);
  }
  for (const k of glow) { let b = back[k]; while (b !== root && depth[b] % GLOW) b = back[b]; put(x[b], y[b], z[b], x[k], y[k], z[k], far[b] / whole, far[k] / whole, -power(k)); }
  return { segments: out, count };
}

/** Where a strike is in its life, from when it starts (0) to when the next one may (1): how far it has grown, and how bright it is. */
export function strikeLight(age: number, linger: number): { grown: number; light: number } {
  if (!(age >= 0 && age < 1)) return { grown: 0, light: 0 };
  const leader = .1, grown = Math.min(1, age / leader), left = (age - leader) / (1 - leader);
  if (age < leader) return { grown, light: .22 + .1 * grown };
  // The flash, one softer return stroke that never goes dark in between, and a slow afterglow that is out by the end.
  const quick = Math.exp(-left * 9) + .3 * Math.exp(-(((left - .2) / .07) ** 2)), slow = Math.min(1, left * 12) * (1 - left) ** .5 * .8 + .25 * Math.exp(-left * 9);
  return { grown, light: (quick + (slow - quick) * linger) * Math.min(1, (1 - left) * 8) };
}

type Point = [number, number, number];
export interface Strike { from: Point; to: Point; bow: Point; age: number; /** 0 to 1, its own colour and shape. */ own: number; pick: number; around: number }
/** Different bolts a loop can use. */
export const PICKS = 24;
/** How far the eye stands off, in frame heights. */
const NEAR = 2.2;

/**
 * Every bolt that is alight at a moment. `time` is in loops, and undefined holds one still picture. A strike's number
 * wraps with the loop, so the last one leads back into the first.
 */
export function strikesOf(p: Record<string, number>, time: number | undefined, aspect: number): Strike[] {
  const each = Math.max(1, Math.round(p.boltStrikes)), count = Math.max(1, Math.round(p.boltCount)), out: Strike[] = [], wide = aspect / 2;
  const form = Math.round(p.boltForm), reach = p.boltReach, spread = p.boltSpread;
  for (let b = 0; b < count; b++) {
    const own = createRandom(b * 131 + 17 + (p.seed % 9973)), first = own();
    // Quick bolts land together; lingering ones take turns, so some are always alight.
    const x = time === undefined ? .16 + b * .013 : time * each + .13 + b / count * p.boltLinger + first * .07 * (1 - p.boltLinger), k = ((Math.floor(x) % each) + each) % each;
    const r = createRandom((k + 1) * 7919 + b * 104729 + (p.seed % 99991)), pick = Math.floor(r() * PICKS), around = r() * Math.PI * 2, hue = r();
    let from: Point, to: Point, bow: Point = [0, 0, 0];
    if (form === 0) {
      const z = -r() * r() * 3.2 * spread, far = (NEAR - z) / NEAR, side = ((b + .5) / count * 2 - 1) * .55 + (r() - .5) * .9, start = side * wide * spread * far;
      const foot = p.boltSea > 0 ? -.27 : -.56;
      from = [start, .62 * far, z]; to = [start + (r() - .5) * .5 * far, (.62 + (foot - .62) * Math.min(1, reach)) * far, z];
    } else if (form === 1) {
      // Each keeps its own sector, so they never all fire to one side.
      const turn = (b + r() * .8) / count * Math.PI * 2, up = (((b * .618 + r() * .25) % 1) * 2 - 1) * .92, flat = Math.sqrt(1 - up * up), size = .44 * reach;
      from = [0, 0, 0]; to = [Math.cos(turn) * flat * size, up * size, Math.sin(turn) * flat * size]; bow = [(r() - .5) * .16, .03 + r() * .1, (r() - .5) * .16];
    } else if (form === 2) {
      const y = ((b + .5) / count - .5) * .8 * spread * (count > 1 ? 1 : 0), half = Math.min(wide * 1.08, wide * .95 * reach);
      from = [-half, y, 0]; to = [half, y + (r() - .5) * .1 * spread, 0]; bow = [0, (r() - .5) * .3 * spread, 0];
    } else {
      const turn = (b + (r() - .5) * .7) / count * Math.PI * 2 + .4, size = Math.hypot(wide, .5) * 1.05 * reach, x0 = (r() - .5) * .3 * spread, y0 = (r() - .5) * .2 * spread;
      from = [x0, y0, 0]; to = [x0 + Math.cos(turn) * size, y0 + Math.sin(turn) * size, (r() - .5) * .8];
    }
    out.push({ from, to, bow, age: x - Math.floor(x), own: hue, pick, around });
  }
  return out;
}

/** Where a strike's light stands in the cloud: at its root, or as high as the picture shows. */
export function cloudLamp({ from, to }: Strike, form: number): Point {
  const high = .40 * (NEAR - from[2]) / NEAR, f = form ? (form === 2 ? .5 : .15) : from[1] > high && to[1] < high ? (from[1] - high) / (from[1] - to[1]) : 0;
  return [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f - .06];
}
