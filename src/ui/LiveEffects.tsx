/**
 * Camera's effects rack, on the Camera screen and on Map's Live card: Create's own rack and library, over Camera's settings.
 * `useLiveRack` keeps the library's Effects chip pointed at it, whichever part of the panel shows.
 */
import { useEffect, useRef, useState } from 'react';
import { FinishSections } from './FinishControls';
import { setEffectsTarget, type EffectsTarget, type Place } from './effects-store';
import { ParamLinks, type ParamLinkApi } from './ParamLink';
import { linkFor } from './ReactControls';
import { newItemId } from './mapActions';
import { finishEffectOn, finishRackEffects } from './finish-rack';
import { layerLink, setLayerLink } from '../core/layer-links';
import { reactable } from '../map/targets';
import { EFFECTS_LOOP, EFFECTS_ON, effectsDefinitions, effectsLayer, effectsPalette, keepEffects, type LiveEffects } from '../live/effects';
import type { LiveSettings } from '../live/settings';
import type { ReactivityEngine } from '../react/engine';
import type { Layer, ParameterDefinition } from '../shared/types';

interface RackOf {
  s: LiveSettings; update: (change: (value: LiveSettings) => LiveSettings) => void; locked?: boolean;
  engine: ReactivityEngine | null; onStart: () => ReactivityEngine | void; onError: (message: string) => void;
  /** Shows these effects on the operator's picture alone, while a tile of the library is rested on. Null goes back. */
  audition?: (effects: LiveEffects | null) => void;
}

export function useLiveRack(place: Place, { s, update, locked = false, engine, onStart, onError, audition }: RackOf, show: () => void) {
  const [open, setOpen] = useState<string | null>(null);
  const layer = effectsLayer(s.effects, effectsPalette(s)), definitions = effectsDefinitions(layer);
  const edit = (change: (l: Layer) => Layer) => {
    if (locked) return;
    if (!keepEffects(change(layer), s.effects.on)) { onError('Camera has as many effects as it can hold. Remove one to add another.'); return; }
    update(v => ({ ...v, effects: keepEffects(change(effectsLayer(v.effects, effectsPalette(v))), v.effects.on) ?? v.effects }));
  };
  const target = useRef<EffectsTarget | null>(null);
  target.current = { layer, definitions, locked, edit, onStart: () => {}, onEnd: () => {}, open: id => { show(); setOpen(id); },
    ...(audition ? { audition: change => audition(change && keepEffects(change(layer), s.effects.on)) } : {}) };
  useEffect(() => setEffectsTarget(place, target.current));
  useEffect(() => () => setEffectsTarget(place, null), []);
  const on = finishRackEffects(layer, definitions).filter(e => finishEffectOn(layer, e, definitions)).length;
  return { layer, definitions, edit, open, setOpen, on, s, update, locked, engine, onStart };
}

export function LiveEffectsRack({ rack: { layer, definitions, edit, open, setOpen, s, update, locked, engine, onStart } }: { rack: ReturnType<typeof useLiveRack> }) {
  const still = (d: ParameterDefinition) => !!layer.modulations[d.key];
  const link = (d: ParameterDefinition): ParamLinkApi | null => {
    const own = layerLink(layer, d.key);
    if ((still(d) && !own) || !reactable(d).ok) return null;
    return { target: `camera.effect.${d.key}`, links: own ? [own] : [], engine, disabled: locked, bodies: true, onStart,
      onAdd: input => edit(l => setLayerLink(l, d.key, linkFor(newItemId('link'), input, d.key, ''))), onClear: () => edit(l => setLayerLink(l, d.key, null)) };
  };
  return <ParamLinks.Provider value={link}><div className="map-effect-settings">
    <FinishSections layer={layer} definitions={definitions} edit={edit} onStart={() => {}} onEnd={() => {}} open={open} onOpen={setOpen} loopSeconds={EFFECTS_LOOP} hasLayerBelow={false}
      extra={d => still(d) ? <span className="map-animated" title="Animated in Create">animated</span> : null} readOnly={d => locked || still(d)}
      head={<section className="control-section finish-mix"><label className="finish-blend">On<select aria-label="Effects on" value={s.effects.on} disabled={locked}
        onChange={e => update(v => ({ ...v, effects: { ...v.effects, on: e.target.value as LiveEffects['on'] } }))}>{Object.entries(EFFECTS_ON).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></section>} />
  </div></ParamLinks.Provider>;
}
