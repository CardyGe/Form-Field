/** A Camera look's dials: eight for the MIDImix's top row while the look is selected, and the next eight for the row under it. */
import { BENDER_CONTROLS, KALEIDOSCOPE_CONTROLS, MERIDIAN_LIVE_CONTROLS, PAINT_CONTROLS, RELIEF_CONTROLS, SIGNAL_CONTROLS, SMOKE_CONTROLS, STRATA_LIVE_CONTROLS, type LiveSettings } from '../live/settings';
import { isLibrary, libraryLook } from '../live/library';
import { MORPH_CONTROLS } from '../morphogen/params';
import { DIAL_COUNT } from '../rack/dials';
import type { PlainDial } from './rack/PanelDevice';

interface Control { key: string; label: string; min: number; max: number; step: number; default: number; group?: string; section?: string; options?: readonly string[]; unit?: string }
/** Best first where the list's own order is not that. Left out: what restarts the look or jumps. */
const FIRST: Partial<Record<LiveSettings['look'], string[]>> = {
  signal: ['poseEcho', 'poseSpacing', 'poseFill', 'poseBreak', 'poseGrow', 'ink', 'poseCount', 'halo'],
};
function controlsOf(s: LiveSettings): Control[] {
  const { look } = s;
  if (isLibrary(look)) return libraryLook(look).controls.filter(c => !c.options) as unknown as Control[];
  const lists: Partial<Record<LiveSettings['look'], readonly unknown[]>> = { paint: PAINT_CONTROLS, smoke: SMOKE_CONTROLS, signal: SIGNAL_CONTROLS, bender: BENDER_CONTROLS, relief: RELIEF_CONTROLS,
    strata: STRATA_LIVE_CONTROLS.filter(c => !(s.strata.shape ? ['angle'] : ['centreX', 'centreY']).includes(c.key)),
    kaleidoscope: KALEIDOSCOPE_CONTROLS.filter(c => ['spin', s.kaleidoscope.spiral ? 'zoom' : s.kaleidoscope.group === 0 ? 'sectors' : 'cell'].includes(c.key)),
    morphogen: MORPH_CONTROLS.filter(c => c.section === 'Macros'), meridian: MERIDIAN_LIVE_CONTROLS.filter(c => c.group === 'Macros' && c.key !== 'colourPalette') };
  return (lists[look] ?? []) as Control[];
}
export function lookDials(s: LiveSettings, update: (change: (value: LiveSettings) => LiveSettings) => void): PlainDial[] {
  const { look } = s, values = s[look as 'smoke'] as unknown as Record<string, number> | undefined, first = FIRST[look] ?? [];
  if (!values) return [];
  const place = (key: string) => { const at = first.indexOf(key); return at < 0 ? first.length : at; };
  const fixed = look === 'smoke' && s.smoke.forever ? 'lifeSeconds' : look === 'paint' ? 'ground' : '';
  return controlsOf(s).filter(c => c.key !== fixed && !['maskThreshold', 'maskSoftness', 'steady'].includes(c.key)).sort((a, b) => place(a.key) - place(b.key)).slice(0, DIAL_COUNT * 2).map(c => ({
    key: `${look}.${c.key}`, label: c.label, value: values[c.key], min: c.min, max: c.max, step: c.step, reset: c.default, unit: c.unit ?? (/Seconds$|^(settle|poseSpacing|liveWake)$/.test(c.key) ? ' s' : /angle$/i.test(c.key) ? '°' : undefined), moving: s.links.some(l => l.on && l.mode === 'control' && l.target === `live.${look}.${c.key}`),
    set: n => update(v => ({ ...v, [look]: { ...(v[look as 'smoke'] as object), [c.key]: n } })) }));
}
