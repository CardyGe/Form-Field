/**
 * Live's links: sound, the beat, tempo and MIDI driving the sliders of Live's looks (and sensitivity), applied to a copy
 * of the settings for one frame. The settings themselves stay as the operator set them.
/**
 * Live's links: sound, the beat, tempo and MIDI driving the sliders of Live's looks (and sensitivity), applied to a copy
 * of the settings for one frame. The settings themselves stay as the operator set them.
 *   live.paint.<key> | live.smoke.<key> | live.relief.<key> | live.signal.<key> | live.morphogen.<key> | live.meridian.<key> | live.strata.<key> |
 *   live.kaleidoscope.<key> | live.bender.<key> | live.<library look>.<key> | live.sensitivity
 */
import { evaluate, readLinkWith, type Link } from '../react/links';
import type { Signals } from '../react/signals';
import { MORPH_CONTROLS } from '../morphogen/params';
import { BENDER_CONTROLS, KALEIDOSCOPE_CONTROLS, LOOK_LABELS, MERIDIAN_LIVE_CONTROLS, PAINT_CONTROLS, RELIEF_CONTROLS, SENSITIVITY, SIGNAL_CONTROLS, SMOKE_CONTROLS, STRATA_LIVE_CONTROLS, type LiveControl, type LiveSettings, type LookKind } from './settings';
import { LIBRARY_KINDS, isLibrary, libraryLook, type LibraryKind } from './library';

export const MAX_LIVE_LINKS = 64;
// A function, not a table: settings.ts imports this file, so its controls are only ready once both have loaded.
const controls = (look: LookKind): readonly LiveControl<string>[] => isLibrary(look) ? libraryLook(look).controls.filter(c => !c.options) : ({ paint: PAINT_CONTROLS, smoke: SMOKE_CONTROLS, relief: RELIEF_CONTROLS, signal: SIGNAL_CONTROLS, morphogen: MORPH_CONTROLS.filter(c => c.step < 1), meridian: MERIDIAN_LIVE_CONTROLS, kaleidoscope: KALEIDOSCOPE_CONTROLS, strata: STRATA_LIVE_CONTROLS, bender: BENDER_CONTROLS } satisfies Record<Exclude<LookKind, LibraryKind>, unknown>)[look];

export function liveTargetRange(target: string): { min: number; max: number; label: string } | null {
  if (target === 'live.sensitivity') return { min: SENSITIVITY.min, max: SENSITIVITY.max, label: 'Sensitivity' };
  const m = /^live\.([a-z]{1,40})\.([A-Za-z0-9]{1,40})$/.exec(target);
  if (!m || !Object.hasOwn(LOOK_LABELS, m[1])) return null;
  const look = m[1] as LookKind, c = controls(look).find(x => x.key === m[2]);
  return c ? { min: c.min, max: c.max, label: `${LOOK_LABELS[look]} · ${c.label}` } : null;
}
export const readLiveLink = (raw: unknown): Link | null => readLinkWith(raw, t => !!liveTargetRange(t));

export class LiveModulator {
  private readonly state = new Map<string, number>();
  /** The settings to draw this frame: a copy with the links applied, or the settings themselves when none apply. */
  apply(settings: LiveSettings, signals: Signals, dt: number): LiveSettings {
    const links = settings.links.filter(l => l.on);
    if (!links.length) return settings;
    const out: LiveSettings = { ...settings, paint: { ...settings.paint }, smoke: { ...settings.smoke }, relief: { ...settings.relief }, signal: { ...settings.signal }, morphogen: { ...settings.morphogen }, meridian: { ...settings.meridian }, kaleidoscope: { ...settings.kaleidoscope }, strata: { ...settings.strata }, bender: { ...settings.bender },
      ...Object.fromEntries(LIBRARY_KINDS.map(kind => [kind, { ...settings[kind] }])) };
    for (const target of new Set(links.map(l => l.target))) {
      const range = liveTargetRange(target);
      if (!range) continue;
      const group = links.filter(l => l.target === target);
      if (target === 'live.sensitivity') { out.sensitivity = evaluate(settings.sensitivity, range, group, signals, this.state, dt); continue; }
      const [, section, key] = target.split('.') as [string, LookKind, string];
      const values = out[section] as unknown as Record<string, number>;
      if (typeof values[key] === 'number') values[key] = evaluate(values[key], range, group, signals, this.state, dt);
    }
    for (const id of [...this.state.keys()]) if (!settings.links.some(l => l.id === id)) this.state.delete(id);
    return out;
  }
}

/** Ready-made reactions for the look on screen. Each adds an ordinary link. Kaleidoscope's both turn it: Zoom and Repeat size only show in some of its modes. */
export const LIVE_REACTIONS = {
  'movement-bass': { label: 'Movement on the bass', input: 'audio.bass', amount: 0.35, attackMs: 20, releaseMs: 250, keys: { paint: 'response', smoke: 'response', relief: 'reach', signal: 'response', morphogen: 'drive', meridian: 'macroTension', kaleidoscope: 'spin', strata: 'push', bender: 'throw' } },
  'glow-beat': { label: 'Glow on the beat', input: 'beat.pulse', amount: 0.4, attackMs: 0, releaseMs: 160, keys: { paint: 'spread', smoke: 'emit', relief: 'edgeLight', signal: 'halo', morphogen: 'bloom', meridian: 'macroHeat', kaleidoscope: 'spin', strata: 'glow', bender: 'glow' } },
} as const satisfies Record<string, { keys: Record<Exclude<LookKind, LibraryKind>, string>; [k: string]: unknown }>;
export type LiveReaction = keyof typeof LIVE_REACTIONS;
/** The slider a ready-made reaction moves on this look. */
export const reactionKey = (look: LookKind, reaction: LiveReaction): string =>
  isLibrary(look) ? libraryLook(look)[reaction === 'movement-bass' ? 'bass' : 'beat'] : LIVE_REACTIONS[reaction].keys[look];

export function liveReactionLinks(settings: LiveSettings, reaction: LiveReaction, ids: string[]): Link[] {
  const r = LIVE_REACTIONS[reaction], section = settings.look;
  const preferred = `live.${section}.${reactionKey(section, reaction)}`;
  const target = liveTargetRange(preferred) ? preferred : `live.${section}.${controls(section)[0].key}`;
  return [{ id: ids[0], input: r.input, target, mode: 'modulate', amount: r.amount, low: 0, high: 1, attackMs: r.attackMs, releaseMs: r.releaseMs, on: true, name: r.label }];
}

/** The targets for the links list: the look on screen's sliders, then sensitivity. */
export function liveTargetOptions(look: LiveSettings['look']): { target: string; label: string }[] {
  return [...controls(look).map(c => ({ target: `live.${look}.${c.key}`, label: `${LOOK_LABELS[look]} · ${c.label}` })), { target: 'live.sensitivity', label: 'Sensitivity' }];
}
