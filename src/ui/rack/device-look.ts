/** Each device's own colour: an effect's own, else its display's, else one from the layer's palette, light enough to read. */
import type { DeviceId } from '../../rack/dials';
import type { Layer } from '../../shared/types';
import { FACES, type Face } from './faces';

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const brightness = (rgb: number[]) => rgb.map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);

/** The palette's liveliest colour, mixed with white until text in it reads on the rack on its dark panel. */
export function paletteAccent(palette: readonly string[]): string {
  const colours = palette.filter(c => /^#[0-9a-f]{6}$/i.test(c)).map(channels);
  if (!colours.length) return '#f2efec';
  const lively = (c: number[]) => (Math.max(...c) - Math.min(...c)) * (.4 + Math.max(...c));
  let rgb = colours.reduce((best, c) => lively(c) > lively(best) ? c : best);
  for (let i = 0; i < 20 && brightness(rgb) < .4; i++) rgb = rgb.map(c => c + (1 - c) * .12);
  return `#${rgb.map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
}
/** Each effect's own colour, as a hue: those of one group, which stand together most, are far apart. */
const HUES: Record<string, number | undefined> = {
  colour: 350, tone: 75, balance: 150, gradient: 290, key: 215,
  laser: 20, rays: 56, spark: 92, glow: 128, scan: 164, arc: 200, aura: 236, vapour: 272, split: 308, neon: 344,
  shatter: 5, bokeh: 45, sink: 85, grate: 125, blob: 165, rain: 205, water: 245, defocus: 285, dome: 325,
  flight: 0, blocks: 30, fur: 60, silk: 90, raster: 120, terrain: 150, pop: 180, lake: 210, chamber: 240, cloud: 270, wrap: 300, extrude: 330,
  punch: 15, vault: 45, sort: 75, strata: 105, mirror: 135, smear: 165, liquid: 195, warp: 225, refold: 255, lumaWarp: 285, polar: 315, hyper: 345,
  print: 25, burn: 55, maze: 85, chrome: 115, led: 145, chars: 175, weave: 205, tiles: 235, track: 265, flat: 295, cutup: 325, brush: 355,
  time: 280, feedback: 320,
  mosh: 25, jolt: 58, jpeg: 90, meter: 123, crt: 156, aerial: 189, drop: 221, circuit: 254, vhs: 287, wobb: 320, databend: 352,
};
export const faceOf = (layer: Layer, device: DeviceId): Face | undefined => FACES[device === 'src' ? layer.kind : device];
/** None for the layer: only what makes or changes the picture has a colour. */
export function accentOf(layer: Layer, device: DeviceId): string | undefined {
  if (device === 'layer') return undefined;
  const hue = HUES[device];
  // Yellow and lime are only themselves when they are light.
  if (hue !== undefined) return `oklch(${hue >= 70 && hue <= 130 ? .87 : .8} .13 ${hue})`;
  return faceOf(layer, device)?.accent ?? paletteAccent(layer.palette);
}
