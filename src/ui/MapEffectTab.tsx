/**
 * Map's Look tab, below the instrument card: the effect's own settings, the ones Studio shows, with the same ranges,
 * groups and folding (Studio's own controls). Each can react to sound or MIDI where that can work.
 * A setting that only changes by restarting is greyed for ∿; one animated in Studio is shown, not moved here.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { accentOf } from './rack/device-look';
import type { useMap } from './useMap';
import { LayerShapeControls } from './LayerControls';
import { FinishSections } from './FinishControls';
import { setEffectsTarget, type EffectsTarget } from './effects-store';
import { visibleBelow } from '../rendering/warp';
import { EditGrouper } from '../map/undo-group';
import { visibleParameterDefinitions } from '../core/project';
import { linkFor } from './ReactControls';
import { ParamLinks, type ParamLinkApi } from './ParamLink';
import { KnobPinContext, type KnobPinApi } from './KnobPinMenu';
import { knobPinsFor } from '../map/knob-pins';
import { mapActions, newItemId } from './mapActions';
import { layerLink, setLayerLink } from '../core/layer-links';
import { reactable } from '../map/targets';
import { phaseLoopSeconds } from '../map/playout';
import type { Shape } from '../map/show';
import type { Layer, ParameterDefinition } from '../shared/types';

type Map = ReturnType<typeof useMap>;
const RESTARTS = 'Changing this restarts the effect, so it can’t follow sound';

export default function MapEffectTab({ map, shape, locked, linked, setNote, layerIndex, selectLayer, part, setPart }: {
  map: Map; shape: Shape; locked: boolean; linked: boolean; setNote: (text: string | null) => void;
  layerIndex: number; selectLayer: (id: string) => void;
  /** The two parts, as Studio splits them: the look's own settings, and the effects on it. */
  part: 'settings' | 'effects'; setPart: (part: 'settings' | 'effects') => void;
}) {
  const source = shape.sourceId ? map.show.sources.find(s => s.id === shape.sourceId) ?? null : null;
  const [oilFine, setOilFine] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // The library's Effects chip adds to the layer shown here.
  const rack = useRef<EffectsTarget | null>(null);
  useEffect(() => setEffectsTarget('map', rack.current));
  useEffect(() => () => setEffectsTarget('map', null), []);
  /** One drag is one undo step; a reset, a typed value or a choice is a step of its own. */
  const grouper = useRef(new EditGrouper());
  if (!source) return null;
  const layers = source.project.layers, index = Math.min(layerIndex, layers.length - 1), layer = layers[index];
  const sharers = map.show.shapes.filter(s => s.sourceId === source.id);

  /** The source to edit: with "Change all" off on a shared effect, this shape first gets its own copy (in the same undo step). */
  const target = (merge?: string): string | null => {
    if (sharers.length > 1 && !linked) {
      const made = mapActions(map).separate(shape.id, merge);
      if (made?.left) setNote(`${made.left} of the effect's reactions stayed with the other shapes: the show has as many reactions as it can hold`);
      return made?.id ?? null;
    }
    return source.id;
  };
  // Links made here live in the show, not on the layer. The rack sees them as the layer's own, so an effect whose amount
  // follows the beat reads as on, and its switch and Remove reach the link too.
  const prefix = `source.${source.id}.param.${index}.`;
  const wallLinks = map.show.links.filter(l => l.target.startsWith(prefix)).map(l => ({ ...l, target: l.target.slice(prefix.length) }));
  const racked: Layer = wallLinks.length ? { ...layer, links: [...layer.links ?? [], ...wallLinks] } : layer;
  const edit = (change: (l: Layer) => Layer) => {
    if (locked) return;
    const { links: all = [], ...rest } = change(racked), own = all.filter(l => !wallLinks.some(w => w.id === l.id));
    const next: Layer = own.length ? { ...rest, links: own } : rest;
    /** The show's links the change took away (null) or switched. */
    const relinked = wallLinks.map(w => ({ w, on: all.find(l => l.id === w.id)?.on ?? null })).filter(({ w, on }) => on !== w.on);
    const changed = Object.keys({ ...layer.params, ...next.params }).filter(k => layer.params[k] !== next.params[k]);
    const { params: _a, ...restBefore } = layer, { params: _b, ...restAfter } = next;
    const onlyNumbers = JSON.stringify(restBefore) === JSON.stringify(restAfter) && changed.every(k => typeof next.params[k] === 'number');
    if (onlyNumbers && !changed.length && !relinked.length) return;
    // One key for the whole change: the copy (if any) and the change are one undo step.
    // By the shape, as the copy has an id of its own.
    const merge = grouper.current.key(`effect-${shape.id}-${index}`);
    const id = target(merge);
    if (!id) return;
    // Found by what they are rather than by name: a copy of the effect has copies of its links.
    for (const { w, on } of relinked) for (const l of map.currentShow().links.filter(l => l.target === `source.${id}.param.${index}.${w.target}` && l.input === w.input))
      map.dispatch(on === null ? { type: 'removeLink', linkId: l.id } : { type: 'updateLink', linkId: l.id, change: { on } }, merge);
    if (onlyNumbers && !changed.length) return;
    if (onlyNumbers) {
      map.dispatch({ type: 'setSourceLayer', sourceId: id, layer: index, params: Object.fromEntries(changed.map(k => [k, next.params[k]])) }, merge);
    } else {
      const project = map.currentShow().sources.find(s => s.id === id)?.project ?? source.project;
      map.dispatch({ type: 'setSourceProject', sourceId: id, project: { ...project, layers: project.layers.map((l, n) => n === index ? next : l) } }, merge);
    }
  };
  const definitions = visibleParameterDefinitions(racked);
  rack.current = { layer: racked, definitions, locked, edit, onStart: () => grouper.current.begin(), onEnd: () => grouper.current.end(), open: id => { setPart('effects'); setOpen(id); } };
  const targetOf = (d: ParameterDefinition) => `source.${source.id}.param.${index}.${d.key}`;
  const extra = (d: ParameterDefinition) => {
    if (layer.modulations[d.key]) return <span className="map-animated" title="This setting is animated in Studio: Studio’s animation moves it">animated in Studio</span>;
    if (!reactable(d).ok) return <span className="react-to disabled" title={RESTARTS} aria-label={`${d.label}: ${RESTARTS}`}><span className="react-to-icon">∿</span></span>;
    return null; // the row's ~ (ParamLinkButton) is the one link control
  };
  /** The same links as the ∿, offered from the row's ~. Nothing for a setting that restarts the effect or is animated in Studio. */
  const rowLink = (d: ParameterDefinition): ParamLinkApi | null => {
    const own = layerLink(layer, d.key);
    if ((layer.modulations[d.key] && !own) || !reactable(d).ok) return null;
    const t = targetOf(d);
    // A link made in Create belongs to the effect: it shows here, and Clear takes it away too.
    return { target: t, links: [...map.show.links.filter(l => l.target === t), ...(own ? [own] : [])], engine: map.engine, disabled: locked, onStart: map.startEngine,
      onAdd: input => { const id = target(); if (id) map.dispatch({ type: 'addLink', link: linkFor(newItemId('link'), input, `source.${id}.param.${index}.${d.key}`, '') }); },
      onClear: () => { map.dispatch({ type: 'removeLinks', target: t }); if (own) edit(l => setLayerLink(l, d.key, null)); } };
  };
  const loopSeconds = phaseLoopSeconds(source.project, source.speed, source.tempoSync, 1, [map.engine?.signals['tempo.bpm']]);
  const picture = layer.kind === 'image' ? layer.image : undefined;
  const pinApi: KnobPinApi = { kind: layer.kind, pins: knobPinsFor(map.show, layer.kind), set: (knob, key) => { map.dispatch({ type: 'setKnobPin', kind: layer.kind, knob, key }); } };
  return <KnobPinContext.Provider value={pinApi}><ParamLinks.Provider value={rowLink}><div className="map-effect-settings" style={{ '--dev': accentOf(layer, 'src') } as CSSProperties}>
    {picture && <div className="map-image-panel">
      <label className="map-field">Fit<select aria-label="Picture fit" value={picture.fit} disabled={locked} onChange={e => edit(l => ({ ...l, image: { ...l.image!, fit: e.target.value === 'contain' ? 'contain' : 'cover' } }))}>
        <option value="cover">Cover: fills the shape, cropping the edges</option><option value="contain">Contain: the whole picture, with bars</option></select></label>
      <button className="text-button" disabled={locked} title="Choose another picture for this shape" onClick={() => mapActions(map).play(shape.id, 'image', linked)}>Replace…</button>
    </div>}
    {layers.length > 1 && <div className="map-layer-chips" role="group" aria-label="Layer">{layers.map((l, i) =>
      <button key={l.id} className={`look-chip ${i === index ? 'on' : ''}`} aria-pressed={i === index} onClick={() => selectLayer(l.id)}>{i + 1} · {l.name}</button>)}</div>}
    <div className="tab-switch map-effect-parts" role="group" aria-label="Effect settings">{(['settings', 'effects'] as const).map(t =>
      <button key={t} aria-pressed={part === t} className={part === t ? 'active' : ''} onClick={() => setPart(t)}>{t === 'settings' ? 'Settings' : 'Effects'}</button>)}</div>
    {part === 'settings'
      ? <LayerShapeControls locked={locked} layer={layer} edit={edit} onStart={() => grouper.current.begin()} onEnd={() => grouper.current.end()}
          seed={source.project.seed} duration={source.project.duration} loopSeconds={loopSeconds} width={source.project.width} height={source.project.height} notify={text => setNote(text)}
          oilFine={oilFine} setOilFine={change => setOilFine(change)} paramExtra={extra} readOnly={d => locked || !!layer.modulations[d.key]} />
      : <FinishSections open={open} onOpen={setOpen} loopSeconds={loopSeconds} hasLayerBelow={visibleBelow(layers, layer.id)} layer={racked} definitions={definitions} edit={edit} onStart={() => grouper.current.begin()} onEnd={() => grouper.current.end()}
          extra={extra} readOnly={d => locked || !!layer.modulations[d.key]} />}
  </div></ParamLinks.Provider></KnobPinContext.Provider>;
}
