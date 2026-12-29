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
/** Each effect's own colour, as a hue: those of one group, and those used most, are far apart. Chrome is silver. */
const HUES: Record<string, number | undefined> = {
  colour: 68, tone: 109, balance: 234, gradient: 295, key: 347,
  glow: 95, split: 291, neon: 343, rays: 38, arc: 129, bokeh: 167, dome: 246,
  pop: 153, cloud: 269, raster: 122, blocks: 6,
  warp: 238, liquid: 185, lumaWarp: 349, polar: 317, mirror: 135, sort: 62, strata: 93, shatter: 106, punch: 19,
  print: 15, led: 211, chars: 144, tiles: 246, flat: 321, chrome: 250, maze: 51, rain: 134, cutup: 82, track: 281,
  time: 296, feedback: 42,
  mosh: 22, vhs: 265, drop: 204, crt: 160, jpeg: 73, databend: 337,
  aura: 224, laser: 10, spark: 193, vapour: 164, scan: 256, blob: 197, grate: 66, sink: 0, water: 327, defocus: 276,
  extrude: 241, wrap: 331, terrain: 212, chamber: 182, flight: 304, lake: 63, silk: 93, fur: 38,
  refold: 160, hyper: 262, smear: 212, vault: 286, brush: 112, weave: 349, burn: 175, jolt: 48, aerial: 308, circuit: 131, meter: 102, wobb: 227,
};
/** Hues that come near each other over the groups differ by how light and how full they are. */
const PALE = new Set(['key', 'arc', 'dome', 'punch', 'flat', 'cutup', 'time', 'drop', 'aura', 'vapour', 'defocus', 'lake', 'fur', 'meter']);
const DEEP = new Set(['colour', 'tone', 'balance', 'gradient', 'rays', 'lumaWarp', 'polar', 'strata', 'print', 'led', 'chars', 'tiles', 'maze', 'track', 'vhs', 'crt', 'databend', 'spark', 'rain', 'sink', 'water', 'burn']);
const SOFT = new Set(['laser', 'grate', 'extrude', 'wrap', 'chamber', 'flight', 'silk', 'refold', 'hyper', 'smear', 'vault', 'brush', 'weave', 'jolt', 'circuit']);
export const faceOf = (layer: Layer, device: DeviceId): Face | undefined => FACES[device === 'src' ? layer.kind : device];
/** None for the layer: only what makes or changes the picture has a colour. */
export function accentOf(layer: Layer, device: DeviceId): string | undefined {
  if (device === 'layer') return undefined;
  const hue = HUES[device];
  // Yellow and lime are only themselves when they are light.
  if (hue !== undefined) return `oklch(${device === 'chrome' ? '.86 .02' : PALE.has(device) ? '.88 .075' : DEEP.has(device) ? '.72 .15' : SOFT.has(device) ? '.76 .08' : hue >= 70 && hue <= 130 ? '.87 .13' : '.8 .13'} ${hue})`;
  return faceOf(layer, device)?.accent ?? paletteAccent(layer.palette);
}
