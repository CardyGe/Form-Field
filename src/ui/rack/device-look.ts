/** Each device's own colour: its display's, else its effect group's, else one from the layer's palette, light enough to read. */
import type { DeviceId } from '../../rack/dials';
import type { Layer } from '../../shared/types';
import { FINISH_EFFECTS, type FinishGroup } from '../finish-rack';
import { FACES, type Face } from './faces';

const GROUPS: Record<FinishGroup, string> = { Colour: '#ff8fc0', Light: '#ffd54a', Depth: '#63d6c6', Warp: '#7fb2ff', Surface: '#d9b48c', Time: '#c792ff', Signal: '#ff8a75' };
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
/** Each effect a shade of its own around its group's colour. */
const SHADES = new Map(FINISH_EFFECTS.map(effect => {
  const group = FINISH_EFFECTS.filter(e => e.group === effect.group), place = group.indexOf(effect) / Math.max(1, group.length - 1) - .5;
  return [effect.id, `oklch(from ${GROUPS[effect.group]} l c calc(h + ${Math.round(place * 50)}))`];
}));
export const faceOf = (layer: Layer, device: DeviceId): Face | undefined => FACES[device === 'src' ? layer.kind : device];
export function accentOf(layer: Layer, device: DeviceId): string {
  return faceOf(layer, device)?.accent ?? (SHADES.get(device) ?? (device === 'layer' ? '#c9c5c0' : paletteAccent(layer.palette)));
}
