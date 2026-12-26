/**
 * What the library's Effects chip works on: the layer whose rack the workspace shows. Create and Map each publish theirs,
 * so the library, which sits outside both, can add to it. Also the effects marked as favourites and the ones last copied.
 */
import { useSyncExternalStore } from 'react';
import type { Layer, ParameterDefinition } from '../shared/types';
import type { CopiedEffect, FinishEffect } from './finish-rack';

export interface EffectsTarget {
  layer: Layer;
  definitions: readonly ParameterDefinition[];
  /** Nothing can be added now: the shape is locked. */
  locked: boolean;
  edit: (change: (layer: Layer) => Layer) => void;
  onStart: () => void;
  onEnd: () => void;
  /** Shows the rack with this effect open. */
  open: (id: string) => void;
  /** Create only: draws the layer as changed, in the viewer alone. Null goes back. Map has none, because its picture is the wall. */
  audition?: (change: ((layer: Layer) => Layer) | null) => void;
}
export type Place = 'create' | 'map' | 'camera';

const listeners = new Set<() => void>();
const changed = () => listeners.forEach(tell => tell());
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

const targets: Record<Place, EffectsTarget | null> = { create: null, map: null, camera: null };
export function setEffectsTarget(place: Place, target: EffectsTarget | null): void { if (targets[place] !== target) { targets[place] = target; changed(); } }
export const useEffectsTarget = (place: Place) => useSyncExternalStore(subscribe, () => targets[place]);

let show = () => {};
/** The shell says how its library is brought to the Effects chip. */
export function onBrowseEffects(open: () => void): void { show = open; }
/** Shows the library's effects, ready to type a name. */
export function browseEffects(): void {
  show();
  requestAnimationFrame(() => requestAnimationFrame(() => { const search = document.querySelector<HTMLInputElement>('.lib-search input'); search?.focus(); search?.select(); }));
}

const shown = new Set<() => void>();
/** Told when the Effects chip is chosen, so Map can bring up the rack it adds to. */
export function onEffectsShown(tell: () => void): () => void { shown.add(tell); return () => { shown.delete(tell); }; }
export const effectsShown = () => shown.forEach(tell => tell());

const FAVOURITES = 'formfield-effect-favourites';
let favourites: ReadonlySet<string> = new Set();
try { const saved: unknown = JSON.parse(localStorage.getItem(FAVOURITES) ?? '[]'); if (Array.isArray(saved)) favourites = new Set(saved.filter(id => typeof id === 'string')); } catch { /* None yet. */ }
export const useFavourites = () => useSyncExternalStore(subscribe, () => favourites);
export function toggleFavourite(id: string): void {
  const next = new Set(favourites);
  if (!next.delete(id)) next.add(id);
  favourites = next;
  try { localStorage.setItem(FAVOURITES, JSON.stringify([...next])); } catch { /* Kept until the app closes. */ }
  changed();
}

let copied: CopiedEffect[] = [];
export const copiedEffects = () => copied;
export const setCopiedEffects = (effects: CopiedEffect[]) => { copied = effects; };

/** Create's rack while it is on screen: a tile of the library can be let go on a place in it. */
export interface RackDrop { /** Marks the place under the pointer. False away from the rack. */ over(effect: FinishEffect, x: number, y: number): boolean; drop(effect: FinishEffect): void; leave(): void }
let rack: RackDrop | null = null;
export const rackDrop = () => rack;
export function setRackDrop(next: RackDrop | null): void { rack = next; }

/** The effect of Create's rack that the next one picked in the library takes the place of. */
let swapping: string | null = null;
export function setSwapping(id: string | null): void { if (swapping !== id) { swapping = id; changed(); } }
export const useSwapping = () => useSyncExternalStore(subscribe, () => swapping);
