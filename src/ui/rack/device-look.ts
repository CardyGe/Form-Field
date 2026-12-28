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
  glow: 95, split: 235, neon: 330, rays: 50, arc: 195, bokeh: 10, dome: 282,
  pop: 180, cloud: 270, raster: 125, blocks: 30,
  warp: 255, liquid: 215, lumaWarp: 295, polar: 335, mirror: 135, sort: 55, strata: 95, shatter: 175, punch: 15,
  print: 25, led: 133, chars: 169, tiles: 241, flat: 313, chrome: 97, maze: 61, rain: 205, cutup: 349, track: 277,
  time: 280, feedback: 320,
  mosh: 25, vhs: 265, drop: 205, crt: 140, jpeg: 85, databend: 345,
};
/** Hues that come near each other over the groups differ by how light and how full they are. */
const PALE = new Set(['chrome', 'led', 'shatter', 'print', 'flat', 'maze', 'rain', 'cutup', 'time']);
const DEEP = new Set(['tone', 'gradient', 'split', 'neon', 'rays', 'bokeh', 'liquid', 'strata', 'chars', 'track', 'mosh', 'vhs', 'drop', 'crt', 'databend']);
export const faceOf = (layer: Layer, device: DeviceId): Face | undefined => FACES[device === 'src' ? layer.kind : device];
/** None for the layer: only what makes or changes the picture has a colour. */
export function accentOf(layer: Layer, device: DeviceId): string | undefined {
  if (device === 'layer') return undefined;
  const hue = HUES[device];
  // Yellow and lime are only themselves when they are light.
  if (hue !== undefined) return `oklch(${PALE.has(device) ? '.88 .075' : DEEP.has(device) ? '.72 .15' : hue >= 70 && hue <= 130 ? '.87 .13' : '.8 .13'} ${hue})`;
  return faceOf(layer, device)?.accent ?? paletteAccent(layer.palette);
}
