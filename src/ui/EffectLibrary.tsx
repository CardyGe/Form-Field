/**
 * The library's Effects chip: every effect the layer can take, as pictures. A click adds one at 0%, ready to fade in, and
 * dragging right on a tile adds it and fades it in at once. Dragged down onto Create's rack, it goes in where it is let go. An effect's presets are folded under it. In Create, resting on a tile shows it on the picture.
 */
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createLayer, createProject, snapParameter, type FinishLook } from '../core/project';
import { libraryTarget, onLibraryTarget } from '../looks/target';
import { performService } from '../perform/service';
import { FINISH_GROUPS, addFinishEffect, applyEffectPreset, auditionFinishEffect, effectPresets, swapFinishEffect, finishAmount, finishEffectOn, finishEffectsFor, finishRackEffects, restoreFinishEffect, searchFinishEffects, type FinishEffect } from './finish-rack';
import { createEffects, rackEffects } from '../rack/knobs';
import { useRack } from './rack/rack-store';
import { accentOf } from './rack/device-look';
import type { Layer } from '../shared/types';
import { FINISH_THUMBS } from './finish-thumbs';
import { rackDrop, toggleFavourite, setSwapping, useEffectsTarget, useFavourites, useSwapping, type EffectsTarget, type Place } from './effects-store';
import { Icon } from './LayerControls';
import { LookPreviews } from './lookPreviews';
import { Fold, FoldButton, useOpened } from './shell/library-place';

const REST_MS = 250, DRAG_FROM = 5;

function EffectTile({ effect, target, inUse, favourite, swap, open, presets }: { /** Its presets are dropped down. */ open: boolean; /** How many it has. */ presets: number; effect: FinishEffect; target: EffectsTarget; inUse: boolean; favourite: boolean; /** The effect this one would take the place of. */ swap?: FinishEffect }) {
  const { layer, definitions, locked } = target;
  const amount = finishAmount(effect), d = amount && definitions.find(x => x.key === amount.key), value = d ? layer.params[d.key] ?? 0 : 0;
  const rest = useRef(0), drag = useRef<{ x: number; y: number; from: number; moved: false | 'fade' | 'carry'; before: Layer } | null>(null), dragged = useRef(false);
  const [carried, setCarried] = useState<{ x: number; y: number; lands: boolean } | null>(null);
  const latest = useRef(target);
  latest.current = target;
  const quiet = () => { window.clearTimeout(rest.current); latest.current.audition?.(null); };
  useEffect(() => quiet, []);
  const hover = () => {
    // A running show keeps the GPU for itself.
    if (!target.audition || locked || performService().running) return;
    rest.current = window.setTimeout(() => latest.current.audition?.(l => swap ? inUse ? l : swapFinishEffect(l, swap, effect, latest.current.definitions) : auditionFinishEffect(l, effect, latest.current.definitions)), REST_MS);
  };
  const add = () => {
    quiet();
    if (swap && inUse) return;
    if (!inUse) { target.onStart(); target.edit(l => swap ? swapFinishEffect(l, swap, effect, definitions) : addFinishEffect(l, effect, definitions)); target.onEnd(); }
    setSwapping(null);
    target.open(effect.id);
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const from = drag.current;
    if (!from) return;
    const rack = rackDrop(), across = Math.abs(e.clientX - from.x), down = Math.abs(e.clientY - from.y);
    if (!from.moved) {
      if (Math.max(d ? across : 0, rack ? down : 0) < DRAG_FROM) return;
      from.moved = rack && (down > across || !d) ? 'carry' : 'fade'; dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      quiet(); if (from.moved === 'fade') target.onStart();
    }
    const lands = !!rack?.over(effect, e.clientX, e.clientY);
    // A drag across that ends up over the rack was on its way there: the fade is taken back.
    if (lands && from.moved === 'fade') { const { before } = from; from.moved = 'carry'; target.edit(l => restoreFinishEffect(l, before, effect)); target.onEnd(); }
    if (from.moved === 'carry') { setCarried({ x: e.clientX, y: e.clientY, lands }); return; }
    if (!d) return;
    const n = snapParameter(d, from.from + (e.clientX - from.x) / e.currentTarget.clientWidth * d.max);
    target.edit(l => { const added = addFinishEffect(l, effect, definitions); return { ...added, params: { ...added.params, [d.key]: Math.max(0, n) } }; });
  };
  const up = (drop = true) => {
    const from = drag.current;
    drag.current = null;
    if (from?.moved === 'fade') target.onEnd();
    else if (from?.moved === 'carry') { setCarried(null); if (!drop || !carried?.lands) { rackDrop()?.leave(); return; } rackDrop()?.drop(effect); }
    if (from?.moved) target.open(effect.id);
  };
  useEffect(() => {
    if (!carried) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); up(false); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  });
  return <div className="fx-tile" style={inUse ? { '--dev': accentOf(layer, effect.id) } as CSSProperties : undefined} data-open={open || undefined} data-in-use={inUse || undefined} data-on={finishEffectOn(layer, effect, definitions) || undefined}>
    <button type="button" className="fx-add" disabled={locked || !!swap && inUse} aria-label={`${swap ? 'Swap to' : inUse ? 'Open' : 'Add'} ${effect.label}`} data-help={`${effect.label} · ${effect.description}${d ? ' Click to add at 0%, drag right to fade in.' : ''}${rackDrop() ? ' Drag down to a place in the rack.' : ''}`}
      onPointerEnter={hover} onPointerLeave={quiet}
      onPointerDown={e => { dragged.current = false; if (e.button === 0 && !swap) drag.current = { x: e.clientX, y: e.clientY, from: value, moved: false, before: layer }; }} onPointerMove={move} onPointerUp={() => up()} onPointerCancel={() => up(false)}
      onClick={() => { if (dragged.current) { dragged.current = false; return; } add(); }}>
      <span className="lib-art">{FINISH_THUMBS[effect.id] && <img src={FINISH_THUMBS[effect.id]} alt="" draggable={false} />}{d && value > 0 && <i style={{ width: `${value / d.max * 100}%` }} />}</span>
      <span className="lib-name">{effect.label}</span></button>
    <button type="button" className="fx-star" aria-label={`Favourite ${effect.label}`} aria-pressed={favourite} title={favourite ? 'Remove from favourites' : 'Keep at the top'} onClick={() => toggleFavourite(effect.id)}><Icon name="star" size={13} /></button>
    {presets > 0 && <FoldButton id={effect.id} name={effect.label} count={presets} />}
    {carried && <span className={`fx-carried${carried.lands ? ' lands' : ''}`} style={{ left: carried.x, top: carried.y }} aria-hidden="true">{effect.label}</span>}
  </div>;
}

/** The preset at full on the pattern the effects' own pictures are made with, so its picture is the same on every layer. */
function presetProject(preset: FinishLook) {
  const layer = createLayer('surface');
  Object.assign(layer.params, { seed: 1729 }, preset.params);
  return { ...createProject(), background: '#111114', transparent: false, layers: [layer] };
}

/** One preset of an effect. A click sets the effect to it, at the amount the effect has; a new one comes in at 0%. */
function EffectPresetTile({ effect, preset, target, inUse, previews }: { effect: FinishEffect; preset: FinishLook; target: EffectsTarget; inUse: boolean; previews: LookPreviews | null }) {
  const { layer, locked } = target, key = `finish:${preset.id}`;
  const [url, setUrl] = useState<string | null>(() => LookPreviews.held(key) ?? null), rest = useRef(0), latest = useRef(target);
  latest.current = target;
  const put = (l: Layer) => { const next = applyEffectPreset(l, effect, preset, latest.current.definitions); return latest.current.fit?.(next, effect) ?? next; };
  // It stands as this preset leaves it: choosing it would change nothing.
  const wanted = inUse ? put(layer).params : null, chosen = !!wanted && effect.keys.every(k => wanted[k] === layer.params[k]);
  useEffect(() => {
    let gone = false;
    if (!url && previews) void previews.stillOf(key, presetProject(preset)).then(made => { if (!gone && made) setUrl(made); });
    return () => { gone = true; };
  }, [previews, key, preset, url]);
  const quiet = () => { window.clearTimeout(rest.current); latest.current.audition?.(null); };
  useEffect(() => quiet, []);
  const hover = () => {
    // A running show keeps the GPU for itself.
    if (!target.audition || locked || performService().running) return;
    rest.current = window.setTimeout(() => latest.current.audition?.(l => auditionFinishEffect(put(l), effect, latest.current.definitions)), REST_MS);
  };
  return <button type="button" className="lib-item fx-preset" disabled={locked} aria-pressed={chosen} data-help={`${effect.label}: ${preset.name} · ${preset.description}`}
    onPointerEnter={hover} onPointerLeave={quiet} onClick={() => { quiet(); target.onStart(); target.edit(put); target.onEnd(); target.open(effect.id); }}>
    <span className="lib-art">{url && <img src={url} alt="" draggable={false} />}</span><span className="lib-name">{preset.name}</span></button>;
}

export function EffectLibrary({ place, query, previews }: { place: Place; query: string; previews: LookPreviews | null }) {
  const target = useEffectsTarget(place), favourites = useFavourites(), swapping = useSwapping(), { sets } = useRack(), opened = useOpened();
  const shape = useSyncExternalStore(onLibraryTarget, libraryTarget);
  if (!target) return place !== 'map' ? <p className="lib-empty">{place === 'mix' ? 'Put a look on this deck first.' : 'Add a layer first.'}</p>
    : !shape ? <p className="lib-empty">Select a shape first.</p>
    : <p className="lib-empty">Effects go on an instrument. Pick a look for this shape first.</p>;
  const { layer, definitions } = target, available = finishEffectsFor(layer, definitions), listed = searchFinishEffects(available, query), q = query.trim().toLowerCase();
  const swap = finishRackEffects(layer, definitions).find(e => e.id === swapping);
  const used = new Set((target.camera ? finishRackEffects(layer, definitions) : place === 'create' ? createEffects(layer, definitions) : rackEffects(layer, definitions, sets)).map(e => e.id));
  const presetTile = (effect: FinishEffect, preset: FinishLook) => <EffectPresetTile key={preset.id} effect={effect} preset={preset} target={target} inUse={used.has(effect.id)} previews={previews} />;
  // While one effect is being swapped for another, a preset has no place to go.
  const presetsOf = (effect: FinishEffect) => swap ? [] : effectPresets(effect);
  // A search finds a preset by its own name too, where its effect is not listed already.
  const found = q ? available.filter(e => !listed.includes(e)).flatMap(e => presetsOf(e).filter(p => p.name.toLowerCase().includes(q)).map(p => presetTile(e, p))) : [];
  const groups: [string, FinishEffect[]][] = [['Favourites', listed.filter(e => favourites.has(e.id))],
    ...FINISH_GROUPS.map((group): [string, FinishEffect[]] => [group, listed.filter(e => e.group === group && !favourites.has(e.id))])];
  return <>{swap && <p className="lib-swap">In place of <b>{swap.label}</b><button type="button" onClick={() => setSwapping(null)}>Cancel</button></p>}{target.locked && <p className="lib-empty">This shape is locked.</p>}
    {groups.map(([group, effects]) => effects.length > 0 && <section key={group} className="lib-group"><h3 className="preset-group">{group}</h3>
      {effects.map(effect => {
        const presets = presetsOf(effect), open = presets.length > 0 && opened === effect.id;
        return <Fragment key={effect.id}><EffectTile effect={effect} target={target} inUse={used.has(effect.id)} favourite={favourites.has(effect.id)} swap={swap} open={open} presets={presets.length} />
          {open && <Fold name={effect.label}>{presets.map(preset => presetTile(effect, preset))}</Fold>}</Fragment>;
      })}</section>)}
    {found.length > 0 && <section className="lib-group"><h3 className="preset-group">Presets</h3>{found}</section>}
    {!listed.length && !found.length && <p className="lib-empty">Nothing matches.</p>}</>;
}
