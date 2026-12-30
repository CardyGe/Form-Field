/**
 * What the library's Effects chip works on: the layer whose rack the workspace shows. Create, Map, Camera and Mix each publish theirs,
 * so the library, which sits outside them, can add to it. Also the effects marked as favourites and the ones last copied.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Layer, ParameterDefinition } from '../shared/types';
import type { CopiedEffect, FinishEffect } from './finish-rack';

export interface EffectsTarget {
  layer: Layer;
  definitions: readonly ParameterDefinition[];
  /** The effects over a Camera look, with no instrument under them. */
  camera?: boolean;
  /** Nothing can be added now: the shape is locked. */
  locked: boolean;
  edit: (change: (layer: Layer) => Layer) => void;
  onStart: () => void;
  onEnd: () => void;
  /** Mix's Master only: what a preset may not change there. */
  fit?: (layer: Layer, effect: FinishEffect) => Layer;
  /** Shows the rack with this effect open. */
  open: (id: string) => void;
  /** Create only: draws the layer as changed, in the viewer alone. Null goes back. Map has none, because its picture is the wall. */
  audition?: (change: ((layer: Layer) => Layer) | null) => void;
}
export type Place = 'create' | 'map' | 'camera' | 'mix';

const listeners = new Set<() => void>();
const changed = () => listeners.forEach(tell => tell());
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

const targets: Record<Place, EffectsTarget | null> = { create: null, map: null, camera: null, mix: null };
export function setEffectsTarget(place: Place, target: EffectsTarget | null): void { if (targets[place] !== target) { targets[place] = target; changed(); } }
/** A screen keeps the library pointed at its rack for as long as it shows one. */
export function usePublishTarget(place: Place, target: EffectsTarget | null): void {
  useEffect(() => setEffectsTarget(place, target));
  useEffect(() => () => setEffectsTarget(place, null), []);
}
export const useEffectsTarget = (place: Place) => useSyncExternalStore(subscribe, () => targets[place]);

let show = () => {};
/** The shell says how its library is brought to the Effects chip. */
export function onBrowseEffects(open: () => void): void { show = open; }
/** Shows the library's effects, ready to type a name. */
export function browseEffects(): void {
  show();
  requestAnimationFrame(() => requestAnimationFrame(() => { const search = document.querySelector<HTMLInputElement>('.lib-search input'); search?.focus(); search?.select(); }));
}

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

/** The rack on screen: a tile of the library can be let go on a place in it. */
export interface RackDrop { /** Marks the place under the pointer. False away from the rack. */ over(effect: FinishEffect, x: number, y: number): boolean; drop(effect: FinishEffect): void; leave(): void }
let rack: RackDrop | null = null;
export const rackDrop = () => rack;
export function setRackDrop(next: RackDrop | null): void { rack = next; }

/** The effect of the rack that the next one picked in the library takes the place of. */
let swapping: string | null = null;
export function setSwapping(id: string | null): void { if (swapping !== id) { swapping = id; changed(); } }
export const useSwapping = () => useSyncExternalStore(subscribe, () => swapping);
