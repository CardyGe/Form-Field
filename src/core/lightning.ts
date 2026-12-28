import { createRandom } from '../meridian/random';

/**
 * One bolt in its own space: it leaves (0,0,0) and strikes (0,1,0). Nine numbers a piece: from, to, how far along each end is, and its strength.
 * After the channel's own pieces come longer ones, strength below 0, that only carry its glow: a wide glow on every small kink would be drawn hundreds of times over.
 */
export interface Bolt { segments: Float32Array; count: number }
export const BOLT_STRIDE = 9;
/** The most pieces in one channel, and how many of them share a piece of glow. */
const MOST = 2600, GLOW = 8;

/**
 * Splits a line in half again and again, pushing each middle aside by a share of the length left, and lets thinner
 * branches leave at the kinks. The same numbers always grow the same bolt.
 */
export function growBolt(seed: number, jag: number, branch: number): Bolt {
  const random = createRandom(seed), out: number[] = [], glow: number[] = [];
  const push = () => (random() + random() - 1) * jag;
  const grow = (from: number[], to: number[], start: number, power: number, depth: number, levels: number) => {
    // The long bends stay modest, the small kinks sharp.
    const wide = (l: number) => .30 + .05 * l;
    let line = [from, to];
    for (let l = 0; l < levels; l++) {
      const next = [line[0]];
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        next.push([(a[0] + b[0]) / 2 + push() * long * wide(l), (a[1] + b[1]) / 2 + push() * long * .16, (a[2] + b[2]) / 2 + push() * long * wide(l)], b);
      }
      line = next;
    }
    const n = line.length - 1, long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    for (let i = 0; i < n; i++) {
      if (out.length / BOLT_STRIDE >= MOST) return;
      const a = line[i], b = line[i + 1], thin = (t: number) => depth ? power * (1 - t) ** .8 : power;
      out.push(...a, ...b, start + i / n * long, start + (i + 1) / n * long, (thin(i / n) + thin((i + 1) / n)) / 2);
    }
    for (let i = 0; i < n; i += GLOW) { const j = Math.min(n, i + GLOW); glow.push(...line[i], ...line[j], start + i / n * long, start + j / n * long, -(depth ? power * (1 - (i + j) / 2 / n) ** .8 : power)); }
    if (depth > 2) return;
    // Branches lean on the way the channel already runs, as real ones do.
    const chance = branch * (depth ? .09 : .085);
    for (let i = 2; i < n - 1; i++) {
      if (random() > chance) continue;
      const a = line[i], d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]].map(v => v / long), turn = random() * Math.PI * 2, open = .5 + random() * .65, reach = long * (.12 + .42 * random()) * (1 - .55 * i / n);
      const side = [Math.cos(turn), 0, Math.sin(turn) * .8], way = d.map((v, k) => v * Math.cos(open) + side[k] * Math.sin(open)), l = Math.hypot(...way);
      grow(a, a.map((v, k) => v + way[k] / l * reach), start + i / n * long, power * (.28 + .3 * random()), depth + 1, Math.max(3, levels - 2 + (reach > .3 ? 1 : 0)));
    }
  };
  grow([0, 0, 0], [0, 1, 0], 0, 1, 0, 8); out.push(...glow);
  return { segments: new Float32Array(out), count: out.length / BOLT_STRIDE };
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
const PICKS = 24;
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
      const turn = (b + r() * .8) / count * Math.PI * 2 + k * 2.4, up = (r() * 2 - 1) * .92, flat = Math.sqrt(1 - up * up), size = .44 * reach;
      from = [0, 0, 0]; to = [Math.cos(turn) * flat * size, up * size, Math.sin(turn) * flat * size]; bow = [(r() - .5) * .16, .03 + r() * .1, (r() - .5) * .16];
    } else if (form === 2) {
      const y = ((b + .5) / count - .5) * .8 * spread * (count > 1 ? 1 : 0), half = Math.min(wide * 1.08, wide * .95 * reach);
      from = [-half, y, 0]; to = [half, y + (r() - .5) * .1 * spread, 0]; bow = [0, (r() - .5) * .3 * spread, 0];
    } else {
      const turn = (b + (r() - .5) * .7) / count * Math.PI * 2 + k * 1.1, size = Math.hypot(wide, .5) * 1.05 * reach, x0 = (r() - .5) * .3 * spread, y0 = (r() - .5) * .2 * spread;
      from = [x0, y0, 0]; to = [x0 + Math.cos(turn) * size, y0 + Math.sin(turn) * size, (r() - .5) * .8];
    }
    out.push({ from, to, bow, age: x - Math.floor(x), own: hue, pick, around });
  }
  return out;
}

/** Where a strike lights the cloud, in the picture's own plane: at its root, or as high as the picture shows. */
export function cloudLamp({ from, to }: Strike): [number, number] {
  const flat = (p: Point): [number, number] => [p[0] * NEAR / (NEAR - p[2]), p[1] * NEAR / (NEAR - p[2])], a = flat(from), b = flat(to), f = a[1] > .4 && b[1] < .4 ? (a[1] - .4) / (a[1] - b[1]) : 0;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
