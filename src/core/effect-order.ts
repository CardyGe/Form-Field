/**
 * The order a layer's effects work in: each one gets the picture the one before it made.
 * `CHAIN` is the order the renderer draws in on its own. A layer that was rearranged keeps its own sequence in
 * `layer.order`; without one it draws exactly as it always has.
 */
import type { Layer } from '../shared/types';

/** These replay the layer's own source over time, so they always come first and cannot be moved. */
export const FIRST_EFFECTS: readonly string[] = ['time', 'feedback', 'mosh'];
/** Every effect that can be moved, in the order they work when nobody moved them. */
export const CHAIN: readonly string[] = ['lumaWarp', 'liquid', 'warp', 'polar', 'mirror', 'strata', 'split', 'gradient', 'balance', 'key', 'sort', 'pop', 'raster', 'cloud', 'neon', 'rays',
  'maze', 'chrome', 'blocks', 'arc', 'bokeh', 'refold', 'hyper', 'smear', 'vault', 'extrude', 'wrap', 'terrain', 'chamber', 'flight', 'silk', 'fur', 'brush', 'weave', 'aura', 'spark', 'vapour', 'laser', 'led', 'chars', 'tiles', 'cutup', 'shatter', 'rain', 'dome', 'track', 'punch', 'burn', 'blob', 'sink', 'water', 'lake', 'grate', 'defocus', 'scan', 'wobb', 'circuit', 'meter', 'jolt', 'aerial', 'databend', 'jpeg', 'vhs', 'drop', 'crt', 'flat', 'print', 'colour', 'tone', 'glow'];
export const chainPlace = (id: string): number => CHAIN.indexOf(id);

/** Every movable effect in this layer's order. One the layer has not placed goes where it disturbs the fewest usual neighbours. */
export function chainOrder(layer: Pick<Layer, 'order'>): readonly string[] {
  if (!layer.order) return CHAIN;
  const chain = [...layer.order];
  for (const id of CHAIN) {
    if (chain.includes(id)) continue;
    const place = chainPlace(id);
    // Moving the slot right past an earlier effect puts one pair right; past a later one, one pair wrong.
    let best = 0, wrong = 0, least = 0;
    chain.forEach((other, i) => { wrong += chainPlace(other) < place ? -1 : 1; if (wrong <= least) { least = wrong; best = i + 1; } });
    chain.splice(best, 0, id);
  }
  return chain;
}

/** What is worth keeping of a sequence: nothing when it is the usual one. */
export function keptOrder(ids: readonly string[]): string[] | undefined {
  const known = [...new Set(ids)].filter(id => chainPlace(id) >= 0);
  return known.some((id, i) => i > 0 && chainPlace(id) < chainPlace(known[i - 1])) ? known : undefined;
}

export function withOrder(layer: Layer, ids: readonly string[]): Layer {
  const { order: _old, ...rest } = layer, order = keptOrder(ids);
  return order ? { ...rest, order } : rest;
}
