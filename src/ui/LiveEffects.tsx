/**
 * Camera's effects, on the Camera screen and on a shape playing Live in Map: what the rack needs to show them over
 * Camera's settings, and what the library adds to.
 */
import { type ReactNode } from 'react';
import type { EffectsTarget } from './effects-store';
import { ParamLinks, type ParamLinkApi } from './ParamLink';
import { linkFor } from './ReactControls';
import { newItemId } from './mapActions';
import { layerLink, setLayerLink } from '../core/layer-links';
import { reactable } from '../map/targets';
import { EFFECTS_ON, effectsDefinitions, effectsLayer, effectsPalette, keepEffects, type LiveEffects } from '../live/effects';
import type { LiveSettings } from '../live/settings';
import type { ReactivityEngine } from '../react/engine';
import type { Layer, ParameterDefinition } from '../shared/types';

interface RackOf {
  s: LiveSettings; update: (change: (value: LiveSettings) => LiveSettings) => void; locked?: boolean;
  engine: ReactivityEngine | null; onStart: () => ReactivityEngine | void; onError: (message: string) => void;
  /** Shows these effects on the operator's picture alone, while a tile of the library is rested on. Null goes back. */
  audition?: (effects: LiveEffects | null) => void;
}

export function useLiveRack({ s, update, locked = false, engine, onStart, onError, audition }: RackOf) {
  const layerOf = (v: LiveSettings) => effectsLayer(v.effects, effectsPalette(v)), layer = layerOf(s), definitions = effectsDefinitions(layer);
  const edit = (change: (l: Layer) => Layer) => {
    if (locked) return;
    if (!keepEffects(change(layer), s.effects.on)) { onError('Camera has as many effects as it can hold. Remove one to add another.'); return; }
    update(v => ({ ...v, effects: keepEffects(change(layerOf(v)), v.effects.on) ?? v.effects }));
  };
  const target: Omit<EffectsTarget, 'open' | 'onStart' | 'onEnd'> = { layer, definitions, locked, edit, camera: true,
    ...(audition ? { audition: change => audition(change && keepEffects(change(layer), s.effects.on)) } : {}) };
  const still = (d: ParameterDefinition) => !!layer.modulations[d.key];
  // An effect's amount is shown as a share: what can move it is told from the setting itself.
  const link = (shown: ParameterDefinition): ParamLinkApi | null => {
    const d = definitions.find(x => x.key === shown.key) ?? shown, own = layerLink(layer, d.key);
    if ((still(d) && !own) || !reactable(d).ok) return null;
    return { target: `camera.effect.${d.key}`, links: own ? [own] : [], engine, disabled: locked, bodies: true, onStart,
      onAdd: input => edit(l => setLayerLink(l, d.key, linkFor(newItemId('link'), input, d.key, ''))), onClear: () => edit(l => setLayerLink(l, d.key, null)) };
  };
  return { layer, definitions, edit, target, readOnly: (d: ParameterDefinition) => locked || still(d),
    extra: (d: ParameterDefinition) => still(d) ? <span className="map-animated" title="Animated in Create">animated</span> : null,
    wrap: (rack: ReactNode) => <ParamLinks.Provider value={link}>{rack}</ParamLinks.Provider> };
}

/** What Camera's effects are drawn on. */
export function EffectsOn({ s, update, disabled }: { s: LiveSettings; update: (change: (value: LiveSettings) => LiveSettings) => void; disabled?: boolean }) {
  return <label className="map-field">Effects on<select aria-label="Effects on" value={s.effects.on} disabled={disabled}
    onChange={e => update(v => ({ ...v, effects: { ...v.effects, on: e.target.value as LiveEffects['on'] } }))}>{Object.entries(EFFECTS_ON).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>;
}
