/** The most pairs of facing planes a solid has. */
export const INFINITY_AXES = 16;
const G = (1 + Math.sqrt(5)) / 2, H = 1 / G;
const CUBE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], OCTA = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]];
const TWELVE = [[0, G, 1], [0, G, -1], [G, 1, 0], [G, -1, 0], [1, 0, G], [-1, 0, G]];
const TWENTY = [...OCTA, [0, H, G], [0, H, -G], [H, G, 0], [H, -G, 0], [G, 0, H], [G, 0, -H]];

/**
 * Infinity's solid as pairs of facing mirrors: the way each pair faces and how far out both stand, four numbers a pair.
 * Cut runs from one solid to its opposite, and every step between is a whole closed solid too.
 */
export function infinitySolid(form: number, cut: number): number[][] {
  const out: number[][] = [], c = Math.min(1, Math.max(0, cut)), add = (n: number[], o: number) => { const l = Math.hypot(...n); out.push([n[0] / l, n[1] / l, n[2] / l, o]); };
  if (form < 1.5) {
    // How much further out a solid's corners reach than its faces: past that the other set of planes no longer touches it.
    const [first, second, k, size] = form < .5 ? [CUBE, OCTA, Math.sqrt(3), .8] as const : [TWELVE, TWENTY, 1.2584086, .92] as const, r = k ** (1 - 2 * c);
    if (c < 1) for (const n of first) add(n, size / Math.sqrt(r));
    if (c > 0) for (const n of second) add(n, size * Math.sqrt(r));
    return out;
  }
  const wide = .46, tall = 1.12, tip = .92;
  for (let i = 0; i < 3; i++) add([Math.cos(Math.PI * i / 3), 0, Math.sin(Math.PI * i / 3)], wide);
  if (c < 1) add([0, 1, 0], tall);
  if (c > 0) for (let i = 0; i < 6; i++) add([Math.cos(Math.PI * i / 3) * Math.sin(tip), Math.cos(tip), Math.sin(Math.PI * i / 3) * Math.sin(tip)], tall * Math.cos(tip) + wide * Math.sin(tip) * (1 - c));
  return out;
}
