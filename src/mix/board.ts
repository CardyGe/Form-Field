/**
 * Play: the few controls each instrument and effect has under the hands, and what they do to a look. The controls are chosen by
 * hand, one list a device (board-lists.json). A control goes from -1 to 1 and 0 is the look as it was made; it may move several
 * settings. Nothing here changes the look itself: with every control at rest the very same object comes back.
 */
import { readParameterDefinitions } from '../core/project';
import { isEvolving } from '../core/playback';
import { handOf, handTarget, isHandTarget } from '../core/hand-links';
import { canLinkParameter, reactable } from '../core/linkable';
import type { Link } from '../react/links';
import type { Layer, ParameterDefinition, Project } from '../shared/types';
import { FINISH_EFFECTS, finishAmount, isMuted, muteFinishEffect, type FinishEffect } from '../ui/finish-rack';
import { writeSetting } from '../rack/dials';
import LISTS from './board-lists.json';
import { unit, type Board } from './mix';

/** A setting, and where it stands with its control all the way left and all the way right. Null: that side leaves it alone. */
export type Target = readonly [key: string, low: number | null, high: number | null];
export type Control = readonly [name: string, ...targets: Target[]];
export interface BoardList {
  /** The setting that turns it into something else, and its names. */ type: readonly [string, readonly string[]] | null;
  controls: readonly Control[]; /** Two controls under one finger: a name, across, up. */ pads: readonly (readonly [string, number, number])[];
  /** Held down: the settings it goes to. */ hits: readonly (readonly [string, ...(readonly [string, number])[]])[];
  /** Controls that do something else, or nothing, in some types. */ swap?: Readonly<Record<string, Readonly<Record<string, Control | null>>>>;
}
/** 'src' for the instrument, else an effect's id. A control, a hold or a pad is a device and its number: `src.0`, `chrome.2`. */
export type Device = string;
const NONE: BoardList = { type: null, controls: [], pads: [], hits: [] };
export const boardList = (kind: Layer['kind'], device: Device): BoardList | null => (LISTS as unknown as Record<string, BoardList>)[device === 'src' ? `src:${kind}` : device] ?? null;
const listOf = (layer: Layer, device: Device) => boardList(layer.kind, device) ?? NONE;
export const effectById = (id: string): FinishEffect | undefined => FINISH_EFFECTS.find(e => e.id === id);
export const partsOf = (id: string): [device: Device, n: number] => { const [device, n] = id.split('.'); return [device, Number(n)]; };

const known = new Map<string, Map<string, ParameterDefinition>>();
export const settingsOf = (layer: Pick<Layer, 'kind'>): Map<string, ParameterDefinition> => {
  let all = known.get(layer.kind);
  if (!all) known.set(layer.kind, all = new Map(readParameterDefinitions(layer.kind).map(d => [d.key, d])));
  return all;
};
const now = (layer: Layer, key: string): number | undefined => layer.params[key] ?? settingsOf(layer).get(key)?.default;

export function typeOf(layer: Layer, device: Device, type: Board['type'] = {}): number {
  const list = listOf(layer, device);
  return list.type ? Math.round(type[device] ?? now(layer, list.type[0]) ?? 0) : 0;
}
/** A device's control as it is in this type; null where that type has no use for it. */
export function controlOf(layer: Layer, id: string, type: Board['type'] = {}): Control | null {
  const [device, n] = partsOf(id), list = listOf(layer, device), swap = list.swap?.[n], at = String(typeOf(layer, device, type));
  return swap && at in swap ? swap[at] : list.controls[n] ?? null;
}
/** Where a setting ends up on one side: nothing where the control leaves it alone, or when the look is already past it. */
function endOf([, low, high]: Target, left: boolean, value: number): number | null {
  const end = left ? low : high, other = left ? high : low;
  return end === null || other !== null && (end > other ? value > end : value < end) ? null : end;
}
/** How far a control goes on this look. A side that would change nothing is not there. */
export function reachOf(layer: Layer, control: Control | null): readonly [number, number] {
  if (!control) return [-1, 1];
  const all = settingsOf(layer), does = (left: boolean) => (control.slice(1) as unknown as Target[]).some(t => {
    const d = all.get(t[0]), value = now(layer, t[0]), end = value === undefined ? null : endOf(t, left, value);
    return !!d && end !== null && Math.abs(end - value!) > (d.max - d.min) * .004;
  }), left = does(true), right = does(false);
  return left || right ? [left ? -1 : 0, right ? 1 : 0] : [-1, 1];
}

/** The types held, in the look. */
function typed(layer: Layer, type: Board['type']): Layer {
  const params = Object.fromEntries(Object.entries(type).flatMap(([device, n]) => { const key = listOf(layer, device).type?.[0]; return key ? [[key, n]] : []; }));
  return Object.keys(params).length ? { ...layer, params: { ...layer.params, ...params } } : layer;
}
/** The look with these controls where the hands have them, without the hold buttons. `live`: only what may move on every frame. */
export function boardLayer(look: Layer, { to, type }: Pick<Board, 'to' | 'type'>, live = false): Layer {
  const layer = typed(look, type), all = settingsOf(layer), add: Record<string, number> = {};
  for (const [id, n] of Object.entries(to)) {
    const control = n ? controlOf(look, id, type) : null;
    if (!control) continue;
    for (const target of control.slice(1) as unknown as Target[]) {
      const value = now(layer, target[0]), end = value === undefined || live && !reactable(all.get(target[0])!).ok ? null : endOf(target, n < 0, value);
      if (end !== null) add[target[0]] = (add[target[0]] ?? 0) + (end - value!) * Math.abs(n);
    }
  }
  if (!Object.keys(add).length) return layer;
  const params = { ...layer.params };
  for (const [key, by] of Object.entries(add)) {
    const d = all.get(key)!, value = Math.min(d.max, Math.max(d.min, now(layer, key)! + by));
    params[key] = d.step >= 1 && !reactable(d).ok ? Math.round(value) : value;
  }
  return { ...layer, params };
}

/** Amounts that keep an effect from swallowing the others. */
const SHARES: Readonly<Record<string, number>> = { chrome: .6, neon: .6 };
/** An effect's amount setting; none for the three colour ones, which are always in. */
export function amountOf(layer: Layer, id: string): { d: ParameterDefinition; usual: number } | null {
  const effect = effectById(id), amount = effect && finishAmount(effect), d = amount && settingsOf(layer).get(amount.key);
  return d ? { d, usual: id in SHARES ? SHARES[id] * d.max : amount.usual } : null;
}
/** How far in an effect is, 0 to 1, whichever way it goes: nothing while it is switched off. */
export function shareIn(layer: Layer, id: string): number {
  const amount = amountOf(layer, id);
  return amount ? unit(Math.abs(layer.params[amount.d.key] ?? 0) / amount.d.max) : 1;
}
/** Where an effect comes in when it is asked for. */
export const usualShare = (layer: Layer, id: string): number => { const amount = amountOf(layer, id); return amount ? unit(amount.usual / amount.d.max) : 1; };
/** An effect this far in. One that is switched off comes on for it. */
export function withShare(layer: Layer, id: string, share: number): Layer {
  const amount = amountOf(layer, id), effect = effectById(id);
  if (!amount || !effect) return layer;
  const on = isMuted(layer, effect) ? muteFinishEffect(layer, effect, [...settingsOf(layer).values()]) : layer;
  return writeSetting(on, id, amount.d.key, unit(share) * amount.d.max);
}

/** Out, keeping its amount; or in again, at that amount or its usual one. */
export function flipShare(layer: Layer, id: string): Layer {
  const effect = effectById(id);
  if (!effect || !amountOf(layer, id)) return layer;
  if (shareIn(layer, id)) return muteFinishEffect(layer, effect, [...settingsOf(layer).values()]);
  const back = isMuted(layer, effect) ? muteFinishEffect(layer, effect, [...settingsOf(layer).values()]) : layer;
  return shareIn(back, id) ? back : withShare(back, id, usualShare(layer, id));
}

/** The hold buttons on top: smooth settings run there and glide back, the others are there while it is down. An effect that is out comes in with it. */
function held(layer: Layer, hits: Readonly<Record<string, number>>, down: readonly string[]): Layer {
  const on = Object.entries(hits).filter(([, h]) => h > 0);
  if (!on.length) return layer;
  const params = { ...layer.params }, all = settingsOf(layer);
  for (const [id, h] of on) {
    const [device, n] = partsOf(id), hit = listOf(layer, device).hits[n], amount = device === 'src' ? null : amountOf(layer, device);
    if (!hit) continue;
    if (amount && !params[amount.d.key]) params[amount.d.key] = amount.usual * h;
    for (const [key, to] of hit.slice(1) as unknown as [string, number][]) {
      const d = all.get(key), value = params[key] ?? d?.default;
      if (d && value !== undefined) if (reactable(d).ok) params[key] = value + (to - value) * h; else if (down.includes(id)) params[key] = to;
    }
  }
  return { ...layer, params };
}

/** A control's link to the sound, if it has one. */
export const heardBy = (layer: Layer, id: string): Link | undefined => layer.links?.find(l => l.target === handTarget(id));
/** What a link on an effect's `in` leaves of its amount: at full Amount it is there only with the sound; below 0 the sound takes it away. */
export const openBy = (amount: number, heard: number): number => amount < 0 ? 1 + amount * heard : 1 - amount + amount * heard;
/** A hold button as a link knows it, `chrome.hit0`, and back to its place; null for anything else. */
export const hitId = (device: Device, n: number): string => `${device}.hit${n}`;
export const isHit = (id: string): boolean => /\.hit\d$/.test(id);
const placeOf = (id: string): string => id.replace('.hit', '.');
const hitAt = (layer: Layer, id: string) => { const [device, n] = partsOf(placeOf(id)); return listOf(layer, device).hits[n]; };
/** How far down a link has its hold button: with the sound, or below 0 until the sound. */
export const pressBy = (amount: number, heard: number): number => amount < 0 ? -amount * (1 - heard) : amount * heard;
/** How far down the sound has an effect's hold buttons: on the master that lets the effect in, as a finger does. */
export const pressedBy = (links: readonly Link[], device: Device, heard: (link: Link) => number | undefined): number => Math.max(0, ...links.filter(l => l.on && isHandTarget(l.target) && isHit(handOf(l.target)) && partsOf(handOf(l.target))[0] === device).map(l => pressBy(l.amount, heard(l) ?? (l.amount < 0 ? 1 : 0))));
/** What a hand calls it. */
export const handName = (layer: Layer, id: string): string => id.endsWith('.in') ? 'How much' : isHit(id) ? hitAt(layer, id)?.[0] ?? '' : controlOf(layer, id)?.[0] ?? '';
/** Whether the sound can move any of a control: some only change by starting again. */
export const canHear = (layer: Layer, id: string): boolean => isHit(id) ? !!hitAt(layer, id) : id.endsWith('.in') ? !!amountOf(layer, partsOf(id)[0])
  : ((controlOf(layer, id)?.slice(1) ?? []) as unknown as Target[]).some(([key]) => { const d = settingsOf(layer).get(key); return !!d && reactable(d).ok && canLinkParameter(layer, key); });
/** The layer with the sound on its controls. `heard`: how strong a link is now, or null where nothing gives that sound: then the control is as the hand has it. */
export function heardLayer(layer: Layer, links: readonly Link[], heard: (link: Link) => number | null): Layer {
  const to: Record<string, number> = {}, open: [string, number][] = [], hits: Record<string, number> = {};
  for (const link of links) {
    const id = handOf(link.target), at = isHandTarget(link.target) ? heard(link) : null;
    if (at === null) continue;
    if (isHit(id)) { hits[placeOf(id)] = pressBy(link.amount, at); continue; }
    if (!id.endsWith('.in')) { to[id] = Math.min(1, Math.max(-1, link.amount * at)); continue; }
    const key = amountOf(layer, partsOf(id)[0])?.d.key; if (key) open.push([key, openBy(link.amount, at)]);
  }
  const next = boardLayer(layer, { to, type: {} }, true), opened = open.length ? { ...next, params: { ...next.params, ...Object.fromEntries(open.map(([key, by]) => [key, (next.params[key] ?? 0) * by])) } } : next;
  // Half-way down is down, for what cannot go there smoothly.
  return held(opened, hits, Object.keys(hits).filter(id => hits[id] > .5));
}

/** A deck's pace for a place of its Speed: the middle is as made, half-way left stands still, all the way left runs backwards, right is up to four times. */
export const pace = (speed: number): number => speed < 0 ? 1 + 2 * speed : 4 ** speed;

/** How fast each reaches the hand, in seconds: a control, a hold going in, the same let go, and the pace. */
const MOVE = .07, HIT = .03, LEAVE = .11, RATE = .09;
/** One deck's controls on their way to where the hands have them, worked out just before each frame. */
export class BoardHand {
  private board: Board; private at: Record<string, number>; private readonly hits: Record<string, number> = {};
  rate: number;
  constructor(board: Board) { this.board = board; this.at = { ...board.to }; this.rate = pace(board.speed); for (const id of board.down) this.hits[id] = 1; }
  /** Moves on by this long. True when the look has changed with it. */
  follow(next: Board, seconds: number): boolean {
    const { board, hits } = this, near = (from: number, to: number, time: number) => Math.abs(to - from) < .002 ? to : to + (from - to) * Math.exp(-seconds / time);
    this.rate = near(this.rate, pace(next.speed), RATE);
    // Another look is in hand, or this one has changed to match: the controls are where they are at once.
    if (board.layer && next.layer !== board.layer || next.cut !== board.cut) {
      this.at = { ...next.to }; for (const id of Object.keys(hits)) if (!next.down.includes(id)) delete hits[id];
    }
    this.board = next;
    let changed = next.type !== board.type || next.layer !== board.layer || next.cut !== board.cut;
    for (const id of new Set([...Object.keys(this.at), ...Object.keys(next.to)])) {
      const from = this.at[id] ?? 0, to = next.to[id] ?? 0;
      if (from === to) continue;
      changed = true; const value = near(from, to, MOVE); if (value) this.at[id] = value; else delete this.at[id];
    }
    for (const id of new Set([...Object.keys(hits), ...next.down])) {
      const to = Number(next.down.includes(id)), from = hits[id] ?? 0;
      if (from === to) continue;
      changed = true; const value = near(from, to, to ? HIT : LEAVE); if (value) hits[id] = value; else delete hits[id];
    }
    return changed;
  }
  /** The project as the hands have it now: the same object while nothing is held. */
  wear(project: Project): Project {
    const { board: { layer: id, type, down }, at, hits } = this, look = project.layers.find(l => l.id === id);
    const worn = look && held(boardLayer(look, { to: at, type }), hits, down);
    return worn && worn !== look ? { ...project, layers: project.layers.map(l => l === look ? worn : l) } : project;
  }
  /** How far down a device's hold buttons are: 1 while one is held, then on its way to nothing. */
  hitOf(device: Device): number { return Math.max(0, ...Object.entries(this.hits).map(([id, h]) => partsOf(id)[0] === device ? h : 0)); }
  /** Looks that grow to an end never run backwards. */
  paceOf(project: Project): number { return isEvolving(project) ? Math.max(0, this.rate) : this.rate; }
}
export const atRest = ({ to, type, speed }: Board): boolean => !speed && !Object.keys(type).length && !Object.values(to).some(Boolean);
/** The settings a control or a held type moves. */
export function touched(layer: Layer, board: Board, id: string): string[] {
  if (!id.includes('.')) { const key = listOf(layer, id).type?.[0]; return key ? [key] : []; }
  return ((controlOf(layer, id, board.type)?.slice(1) ?? []) as unknown as Target[]).map(t => t[0]);
}
/** What some of the controls and types do becomes the look's own, and they go home, so the picture stays as it is. */
export function settled(layer: Layer, board: Board, only: (id: string) => boolean = () => true): { layer: Layer; board: Board } {
  const split = <T,>(all: Readonly<Record<string, T>>, mine: boolean) => Object.fromEntries(Object.entries(all).filter(([id]) => only(id) === mine)) as Record<string, T>;
  const next = boardLayer(layer, { to: split(board.to, true), type: split(board.type, true) });
  return { layer: next, board: { ...board, to: split(board.to, false), type: split(board.type, false), cut: board.cut + 1 } };
}
