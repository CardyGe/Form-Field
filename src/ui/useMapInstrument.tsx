/**
 * What a shape's instrument gives the rack in Map: its settings, the ones Create shows, with the same ranges and groups. Each
 * can react to sound or MIDI where that can work. A setting that only changes by restarting is greyed for ∿; one animated in
 * Create is shown, not moved here.
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { useMap } from './useMap';
import { LayerShapeControls, Parameter } from './LayerControls';
import { Group } from './rack/PanelDevice';
import { visibleBelow } from '../rendering/warp';
import type { EditGrouper } from '../map/undo-group';
import { visibleParameterDefinitions } from '../core/project';
import { linkFor } from './ReactControls';
import { ParamLinks, type ParamLinkApi } from './ParamLink';
import { KnobPinContext, type KnobPinApi } from './KnobPinMenu';
import { knobPinsFor } from '../map/knob-pins';
import { knobLayout } from '../map/knob-layout';
import { mapActions, newItemId } from './mapActions';
import { layerLink, setLayerLink } from '../core/layer-links';
import { reactable } from '../map/targets';
import { phaseLoopSeconds } from '../map/playout';
import { useRack } from './rack/rack-store';
import { LAYER_SETTINGS, type DialSets } from '../rack/dials';
import type { Shape, ShowDocument } from '../map/show';
import type { Layer, ParameterDefinition } from '../shared/types';

type Map = ReturnType<typeof useMap>;
const OPACITY = LAYER_SETTINGS[0];
const RESTARTS = 'Changing this restarts the effect, so it can’t follow sound';

/** The instrument a shape plays in this show, one of its layers, and that layer with the show's links on it as its own: an effect whose amount follows the beat then reads as on, and its switch and Remove reach the link too. */
function playedBy(show: ShowDocument, shapeId: string, layerIndex: number) {
  const source = show.sources.find(s => s.id === show.shapes.find(x => x.id === shapeId)?.sourceId);
  if (!source) return null;
  const index = Math.min(layerIndex, source.project.layers.length - 1), layer = source.project.layers[index], prefix = `source.${source.id}.param.${index}.`;
  const wallLinks = show.links.filter(l => l.target.startsWith(prefix)).map(l => ({ ...l, target: l.target.slice(prefix.length) }));
  return { source, index, layer, wallLinks, racked: wallLinks.length ? { ...layer, links: [...layer.links ?? [], ...wallLinks] } : layer, shared: show.shapes.filter(s => s.sourceId === source.id).length > 1 };
}

export function useMapInstrument({ map, shape, locked, linked, setNote, layerIndex, selectLayer, grouper }: {
  map: Map; shape: Shape | null; locked: boolean; linked: boolean; setNote: (text: string | null) => void;
  layerIndex: number; selectLayer: (id: string) => void; /** One drag is one undo step; a reset, a typed value or a choice is a step of its own. */ grouper: EditGrouper;
}) {
  const { sets: kept } = useRack(), [oilFine, setOilFine] = useState(false);
  const played = shape && !shape.blocker ? playedBy(map.show, shape.id, layerIndex) : null;
  // The top row is the look's own dials with the show's pins, as Perform has it: a knob does the same on both.
  const pins = played && map.show.knobPins?.[played.layer.kind];
  const sets = useMemo((): DialSets => played ? { ...kept, [played.layer.kind]: knobLayout(played.racked, { layerIndex: played.index, pins: pins ?? {} }).slice(0, 8).map(slot => slot ? [{ key: slot.key }] : []) } : kept, [kept, played?.layer, pins]);
  if (!played || !shape) return null;
  const { source, index, layer, racked } = played, layers = source.project.layers;

  /** The source to edit: with "Change all" off on a shared effect, this shape first gets its own copy (in the same undo step). */
  const owned = (merge?: string): string | null => {
    const now = playedBy(map.currentShow(), shape.id, layerIndex);
    if (now?.shared && !linked) {
      const made = mapActions(map).separate(shape.id, merge);
      if (made?.left) setNote(`${made.left} of the effect's reactions stayed with the other shapes: the show has as many reactions as it can hold`);
      return made?.id ?? null;
    }
    return now?.source.id ?? null;
  };
  const edit = (change: (l: Layer) => Layer, step?: string) => {
    // From the show as it is now: two edits before the next picture must both land.
    const now = locked ? null : playedBy(map.currentShow(), shape.id, layerIndex);
    if (!now) return;
    const { layer, wallLinks } = now;
    const { links: all = [], ...rest } = change(now.racked), own = all.filter(l => !wallLinks.some(w => w.id === l.id));
    const next: Layer = own.length ? { ...rest, links: own } : rest;
    /** The show's links the change took away (null) or switched. */
    const relinked = wallLinks.map(w => ({ w, on: all.find(l => l.id === w.id)?.on ?? null })).filter(({ w, on }) => on !== w.on);
    const changed = Object.keys({ ...layer.params, ...next.params }).filter(k => layer.params[k] !== next.params[k]);
    const { params: _a, ...restBefore } = layer, { params: _b, ...restAfter } = next;
    const onlyNumbers = JSON.stringify(restBefore) === JSON.stringify(restAfter) && changed.every(k => typeof next.params[k] === 'number');
    if (onlyNumbers && !changed.length && !relinked.length) return;
    // One key for the whole change: the copy (if any) and the change are one undo step.
    // By the shape, as the copy has an id of its own.
    const merge = step ?? grouper.key(`effect-${shape.id}-${index}`);
    const id = owned(merge);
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
  const definitions = visibleParameterDefinitions(racked), onStart = () => grouper.begin(), onEnd = () => grouper.end();
  const targetOf = (d: ParameterDefinition) => `source.${source.id}.param.${index}.${d.key}`;
  const extra = (d: ParameterDefinition) => {
    if (layer.modulations[d.key]) return <span className="map-animated" title="This setting is animated in Create: that moves it">animated</span>;
    if (!reactable(d).ok) return <span className="react-to disabled" title={RESTARTS} aria-label={`${d.label}: ${RESTARTS}`}><span className="react-to-icon">∿</span></span>;
    return null; // the row's ~ (ParamLinkButton) is the one link control
  };
  /** The same links as the ∿, offered from the row's ~. Nothing for a setting that restarts the effect or is animated in Create. */
  const rowLink = (shown: ParameterDefinition): ParamLinkApi | null => {
    // An effect's amount is shown as a share: what can move it is told from the setting itself.
    const d = definitions.find(x => x.key === shown.key) ?? shown, own = layerLink(layer, d.key);
    if ((layer.modulations[d.key] && !own) || !reactable(d).ok) return null;
    const t = targetOf(d);
    // A link made in Create belongs to the effect: it shows here, and Clear takes it away too.
    return { target: t, links: [...map.show.links.filter(l => l.target === t), ...(own ? [own] : [])], engine: map.engine, disabled: locked, onStart: map.startEngine,
      onAdd: input => { const id = owned(); if (id) map.dispatch({ type: 'addLink', link: linkFor(newItemId('link'), input, `source.${id}.param.${index}.${d.key}`, '') }); },
      onClear: () => { map.dispatch({ type: 'removeLinks', target: t }); if (own) edit(l => setLayerLink(l, d.key, null)); } };
  };
  const loopSeconds = phaseLoopSeconds(source.project, source.speed, source.tempoSync, 1, [map.engine?.signals['tempo.bpm']]);
  const readOnly = (d: ParameterDefinition) => locked || !!layer.modulations[d.key];
  const pinKnob = (knob: number, key: string | null) => { map.dispatch({ type: 'setKnobPin', kind: layer.kind, knob, key }); };
  const pinApi: KnobPinApi = { kind: layer.kind, pins: knobPinsFor(map.show, layer.kind), set: pinKnob };
  return {
    layer: racked, definitions, edit, sets, extra, readOnly, loopSeconds, hasLayerBelow: visibleBelow(layers, layer.id),
    /** The layer as it is this moment, ahead of the next render. */ read: () => playedBy(map.currentShow(), shape.id, layerIndex)?.racked ?? null,
    pinKnob,
    layers: <Group title="Layer">{layers.length > 1 && <div className="map-layer-chips" role="group" aria-label="Layer">{layers.map((l, i) =>
      <button key={l.id} className={`look-chip ${i === index ? 'on' : ''}`} aria-pressed={i === index} onClick={() => selectLayer(l.id)}>{i + 1} · {l.name}</button>)}</div>}
      <Parameter definition={OPACITY} value={layer.opacity} animated={!!layer.modulations.opacity} readOnly={readOnly(OPACITY)} onChange={opacity => edit(l => ({ ...l, opacity }))} onStart={onStart} onEnd={onEnd} /></Group>,
    settings: <LayerShapeControls locked={locked} layer={layer} edit={edit} onStart={onStart} onEnd={onEnd}
      seed={source.project.seed} duration={source.project.duration} loopSeconds={loopSeconds} width={source.project.width} height={source.project.height} notify={text => setNote(text)}
      oilFine={oilFine} setOilFine={change => setOilFine(change)} paramExtra={extra} readOnly={readOnly} />,
    wrap: (rack: ReactNode) => <KnobPinContext.Provider value={pinApi}><ParamLinks.Provider value={rowLink}>{rack}</ParamLinks.Provider></KnobPinContext.Provider>,
  };
}
