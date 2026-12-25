/**
 * The library's Effects chip: every effect the layer can take, as pictures. A click adds one at 0%, ready to fade in, and
 * dragging right on a tile adds it and fades it in at once. In Create, resting on a tile shows it on the picture.
 */
import { Fragment, useEffect, useRef, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import { snapParameter } from '../core/project';
import { libraryTarget, onLibraryTarget } from '../looks/target';
import { performService } from '../perform/service';
import { FINISH_GROUPS, addFinishEffect, auditionFinishEffect, finishAmount, finishEffectOn, finishEffectsFor, finishRackEffects, searchFinishEffects, type FinishEffect } from './finish-rack';
import { FINISH_THUMBS } from './finish-thumbs';
import { effectsShown, toggleFavourite, useEffectsTarget, useFavourites, type EffectsTarget } from './effects-store';
import { Icon } from './LayerControls';

const REST_MS = 250, DRAG_FROM = 5;

function EffectTile({ effect, target, inUse, favourite }: { effect: FinishEffect; target: EffectsTarget; inUse: boolean; favourite: boolean }) {
  const { layer, definitions, locked } = target;
  const amount = finishAmount(effect), d = amount && definitions.find(x => x.key === amount.key), value = d ? layer.params[d.key] ?? 0 : 0;
  const rest = useRef(0), drag = useRef<{ x: number; from: number; moved: boolean } | null>(null), dragged = useRef(false);
  const latest = useRef(target);
  latest.current = target;
  const quiet = () => { window.clearTimeout(rest.current); latest.current.audition?.(null); };
  useEffect(() => quiet, []);
  const hover = () => {
    // A running show keeps the GPU for itself.
    if (!target.audition || locked || performService().running) return;
    rest.current = window.setTimeout(() => latest.current.audition?.(l => auditionFinishEffect(l, effect, latest.current.definitions)), REST_MS);
  };
  const add = () => {
    quiet();
    if (!inUse) { target.onStart(); target.edit(l => addFinishEffect(l, effect, definitions)); target.onEnd(); }
    target.open(effect.id);
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    if (!from || !d) return;
    if (!from.moved) {
      if (Math.abs(e.clientX - from.x) < DRAG_FROM) return;
      from.moved = dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      quiet(); target.onStart();
    }
    const n = snapParameter(d, from.from + (e.clientX - from.x) / e.currentTarget.clientWidth * d.max);
    target.edit(l => { const added = addFinishEffect(l, effect, definitions); return { ...added, params: { ...added.params, [d.key]: Math.max(0, n) } }; });
  };
  const up = () => {
    const from = drag.current;
    drag.current = null;
    if (from?.moved) { target.onEnd(); target.open(effect.id); }
  };
  return <div className="fx-tile" data-in-use={inUse || undefined} data-on={finishEffectOn(layer, effect, definitions) || undefined}>
    <button type="button" className="fx-add" disabled={locked} aria-label={`${inUse ? 'Open' : 'Add'} ${effect.label}`} data-help={`${effect.label} · ${effect.description}${d ? ' Click to add at 0%, drag right to fade in.' : ''}`}
      onPointerEnter={hover} onPointerLeave={quiet}
      onPointerDown={e => { dragged.current = false; if (e.button === 0) drag.current = { x: e.clientX, from: value, moved: false }; }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={() => { if (dragged.current) { dragged.current = false; return; } add(); }}>
      <span className="lib-art">{FINISH_THUMBS[effect.id] && <img src={FINISH_THUMBS[effect.id]} alt="" draggable={false} />}{d && value > 0 && <i style={{ width: `${value / d.max * 100}%` }} />}</span>
      <span className="lib-name">{effect.label}</span></button>
    <button type="button" className="fx-star" aria-label={`Favourite ${effect.label}`} aria-pressed={favourite} title={favourite ? 'Remove from favourites' : 'Keep at the top'} onClick={() => toggleFavourite(effect.id)}><Icon name="star" size={13} /></button>
  </div>;
}

export function EffectLibrary({ place, query }: { place: 'create' | 'map'; query: string }) {
  const target = useEffectsTarget(place), favourites = useFavourites();
  const shape = useSyncExternalStore(onLibraryTarget, libraryTarget);
  if (!target) return place === 'create' ? <p className="lib-empty">Add a layer first.</p>
    : !shape ? <p className="lib-empty">Select a shape first.</p>
    : <><p className="lib-empty">Effects go on the instrument in the shape’s Look tab.</p><button type="button" className="lib-video" onClick={effectsShown}>Open Look</button></>;
  const { layer, definitions } = target, listed = searchFinishEffects(finishEffectsFor(layer, definitions), query);
  const used = new Set(finishRackEffects(layer, definitions).map(e => e.id));
  const groups: [string, FinishEffect[]][] = [['Favourites', listed.filter(e => favourites.has(e.id))],
    ...FINISH_GROUPS.map((group): [string, FinishEffect[]] => [group, listed.filter(e => e.group === group && !favourites.has(e.id))])];
  return <>{target.locked && <p className="lib-empty">This shape is locked.</p>}
    {groups.map(([group, effects]) => effects.length > 0 && <Fragment key={group}><h3 className="preset-group">{group}</h3>
      {effects.map(effect => <EffectTile key={effect.id} effect={effect} target={target} inUse={used.has(effect.id)} favourite={favourites.has(effect.id)} />)}</Fragment>)}
    {!listed.length && <p className="lib-empty">Nothing matches.</p>}</>;
}
