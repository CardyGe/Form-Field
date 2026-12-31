/**
 * What Vary goes by, on every screen: how far and how slowly (kept on this computer), and by instrument or effect what a hand has
 * locked or limited and every look that was tried (kept until the app closes). Every Vary in the app goes through `press`.
 */
import { useSyncExternalStore } from 'react';
import { GLIDE_MAX_MS, glideAt, glidedLayer, startGlide } from '../../core/glide';
import { setName, type DeviceId } from '../../rack/dials';
import { loadPrefs, reactivityIfStarted } from '../../react/engine';
import { NO_STEP } from '../../map/undo-group';
import { NO_HOLD, glideBetween, lookOf, partOf, partsOf, sameLook, varied, varyDevice, varyDials, wearLook, type Hold, type Look } from '../../rack/vary';
import type { Layer, ParameterDefinition } from '../../shared/types';
import type { PlainDial } from './PanelDevice';

const KEY = 'formfield-vary-v1', KEPT = 50;
export interface VaryState {
  /** 5 to 100. */ amount: number; /** Seconds. */ glide: number;
  /** Null until a hand has folded or opened it: then it is folded where the rack is narrow. */ folded: boolean | null;
  holds: Readonly<Record<string, Hold>>; tried: Readonly<Record<string, Tried>>;
  /** Auto, in bars, by the key of what it varies. */ autos: Readonly<Record<string, number>>; /** What a press just now found nothing to change in, by its key. */ refused: string | null;
}
/** `worn`: the look as it was put on, so what a hand did since is told from it. */
export interface Tried { at: number; list: readonly Look[]; worn: Look }

export function readVary(raw: unknown): Pick<VaryState, 'amount' | 'glide' | 'folded'> {
  const v = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}, number = (n: unknown, min: number, max: number, usual: number) => typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : usual;
  return { amount: number(v.amount, 5, 100, 45), glide: number(v.glide, 0, GLIDE_MAX_MS / 1000, 2), folded: typeof v.folded === 'boolean' ? v.folded : null };
}
const stored = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
let state: VaryState = { ...readVary(typeof localStorage === 'undefined' ? null : stored()), holds: {}, tried: {}, autos: {}, refused: null };
const listeners = new Set<() => void>();
const set = (next: Partial<VaryState>) => { state = { ...state, ...next }; listeners.forEach(tell => tell()); };
export const varyState = (): VaryState => state;
export const useVary = (): VaryState => useSyncExternalStore(tell => { listeners.add(tell); return () => { listeners.delete(tell); }; }, varyState);
export function setVary(next: Partial<Pick<VaryState, 'amount' | 'glide' | 'folded'>>): void {
  set(next);
  try { localStorage.setItem(KEY, JSON.stringify({ amount: state.amount, glide: state.glide, folded: state.folded })); } catch { /* Kept until the app closes. */ }
}

export const holdOf = (name: string): Hold => state.holds[name] ?? NO_HOLD;
const setHold = (name: string, change: Partial<Hold>) => set({ holds: { ...state.holds, [name]: { ...holdOf(name), ...change } } });
export const setShare = (name: string, part: string, share: number) => setHold(name, { shares: { ...holdOf(name).shares, [part]: share } });

/** What Limits asks of a device's rows. */
export interface VaryCells {
  /** Its rows are being limited or locked now. */ on: boolean; /** Vary may ever change it. */ can(key: string): boolean;
  locked(key: string): boolean; partLocked(part: string): boolean; limits(key: string): readonly [number, number] | undefined;
  toggle(key: string): void; togglePart(part: string): void; limit(key: string, to: readonly [number, number] | null): void; free(key: string): void;
}
export function varyCells(layer: Layer, device: DeviceId, on: boolean, held: (d: ParameterDefinition) => boolean): VaryCells {
  const name = setName(layer, device), hold = holdOf(name), part = (key: string) => partOf(layer, device, key), may = on ? new Set([...varied(layer, device, held).map(d => d.key), '@palette']) : null;
  const lock = (change: (locks: Set<string>) => void) => { const locks = new Set(holdOf(name).locks); change(locks); setHold(name, { locks }); };
  const limit = (key: string, to: readonly [number, number] | null) => { const { [key]: _, ...others } = holdOf(name).limits; setHold(name, { limits: to ? { ...others, [key]: to } : others }); };
  return { on, can: key => !!may?.has(key), limits: key => hold.limits[key], limit,
    locked: key => hold.locks.has(key) || device === 'src' && hold.locks.has(part(key)), partLocked: title => hold.locks.has(title),
    // One freed from a locked part leaves the others of it locked.
    toggle: key => lock(locks => { const of = part(key); if (device === 'src' && locks.delete(of)) { for (const other of may ?? []) if (other !== key && part(other) === of) locks.add(other); locks.delete(key); } else if (!locks.delete(key)) locks.add(key); }),
    togglePart: title => lock(locks => { if (!locks.delete(title)) { for (const key of [...locks]) if (part(key) === title) locks.delete(key); locks.add(title); } }),
    free: key => { lock(locks => locks.delete(key)); limit(key, null); } };
}

/** What a hand did since a look was put on belongs to that look. Undo, or a look that was tried before, is a step to it; one from elsewhere has a place of its own. Pure. */
export function settled(tried: Tried | undefined, now: Look): Tried {
  if (!tried) return { at: 0, list: [now], worn: now };
  const { at, list, worn } = tried;
  if (sameLook(worn, now)) return tried;
  const near = list.map((_, i) => i).filter(i => sameLook(list[i], now)).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
  if (near !== undefined) return { at: near, list, worn: now };
  const changed = Object.keys(now.params).filter(key => now.params[key] !== worn.params[key]).length;
  return changed > 3 ? added(tried, now) : { at, list: list.map((l, i) => i === at ? now : l), worn: now };
}
const added = ({ list }: Tried, look: Look): Tried => { const next = [...list, look].slice(-KEPT); return { at: next.length - 1, list: next, worn: look }; };

/** What Vary changes: a device of a layer, or a Camera look by its dials. */
export interface Subject {
  /** Its history. */ key: string; /** Its locks, limits and shares. */ name: string; look: Look; /** Its rows can be limited and locked. */ rows: boolean;
  parts(): { id: string; label: string }[]; /** The look it now heads for; null where all is held. */ vary(merge?: string): Look | null; wear(look: Look, ms: number): Look; /** How far on its way, 0 to 1. */ progress(): number | null;
}
export interface VaryLayer { place: string; scope: string; layer: Layer; device: DeviceId; /** Changes with the same `merge` are one step of Undo. */ edit(change: (l: Layer) => Layer, merge?: string): void; held?(d: ParameterDefinition): boolean }
const seedNow = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function layerSubject({ place, scope, layer, device, edit, held }: VaryLayer): Subject {
  const name = setName(layer, device), palette = (l: Layer) => l.palette.join();
  const go = (next: Layer, ms: number, merge?: string) => {
    const glide = glideBetween(glidedLayer(layer, performance.now(), true), next, device, ms);
    // Ahead of the look itself, here and in the projector's windows; the main process drops it where none is open.
    if (glide) { startGlide(glide); const message = { type: 'glide', glide } as const; window.studio?.map?.send(message); window.studio?.mix?.send(message); window.studio?.live?.send(message); }
    const params = Object.fromEntries(Object.entries(next.params).filter(([key, value]) => layer.params[key] !== value)), colours = palette(next) !== palette(layer);
    edit(l => ({ ...l, params: { ...l.params, ...params }, ...colours ? { palette: next.palette } : {} }), merge);
    return lookOf(next, device);
  };
  return { key: `${place} ${scope} ${layer.kind} ${device}`, name, rows: true, look: lookOf(layer, device), parts: () => partsOf(layer, device, held), progress: () => glideAt(layer.id, device),
    vary: merge => { const ms = state.glide * 1000, next = varyDevice(layer, device, state.amount / 100, holdOf(name), seedNow(), !ms, held); return sameLook(lookOf(next, device), lookOf(layer, device)) ? null : go(next, ms, merge); },
    wear: (look, ms) => go(wearLook(layer, device, look, holdOf(name)), ms) };
}

/** A Camera look has no step of Undo and no glide of its own: its dials are moved, as a hand would. One a hand or a knob takes is let go of. */
let moving: { frame: number; start: number; ms: number } | null = null;
function moveDials(read: () => readonly PlainDial[], to: Record<string, number>, ms: number): void {
  if (moving) cancelAnimationFrame(moving.frame);
  const run = moving = { frame: 0, start: performance.now(), ms }, ways = new Map(read().filter(d => to[d.key] !== undefined && to[d.key] !== d.value).map(d => [d.key, { from: d.value, put: [d.value, d.value] }]));
  const step = () => {
    const p = ms ? Math.min(1, (performance.now() - run.start) / ms) : 1, eased = p * p * (3 - 2 * p);
    for (const d of read()) {
      const way = ways.get(d.key);
      if (!way) continue;
      if (d.moving || !way.put.some(n => Math.abs(n - d.value) <= d.step)) { ways.delete(d.key); continue; }
      const n = p >= 1 ? to[d.key] : way.from + (to[d.key] - way.from) * eased, whole = d.step >= 1 ? Math.round(n) : n;
      if (whole !== way.put[1]) d.set(whole);
      way.put = [way.put[1], whole];
    }
    if (p < 1 && ways.size) run.frame = requestAnimationFrame(step); else moving = null;
  };
  step();
}
export const stopDials = () => { if (moving) cancelAnimationFrame(moving.frame); moving = null; };
export function dialSubject(place: string, scope: string, read: () => readonly PlainDial[]): Subject {
  const dials = read(), name = `look.${dials[0]?.key.split('.')[0]}`, look: Look = { params: Object.fromEntries(dials.map(d => [d.key, d.value])) };
  const go = (to: Record<string, number>, ms: number) => { moveDials(read, to, ms); return { params: { ...look.params, ...to } }; };
  return { key: `${place} ${scope} ${name}`, name, rows: false, look, parts: () => dials.filter(d => !d.moving && !d.asleep).map(d => ({ id: d.key, label: d.label })), progress: () => moving && Math.min(1, (performance.now() - moving.start) / moving.ms),
    vary: () => { const to = varyDials(dials, state.amount / 100, holdOf(name), seedNow()); return Object.keys(to).length ? go(to, state.glide * 1000) : null; },
    wear: (to, ms) => go(Object.fromEntries(dials.filter(d => !d.moving && to.params[d.key] !== undefined).map(d => [d.key, to.params[d.key]])), ms) };
}

let refusing: ReturnType<typeof setTimeout> | undefined;
/** A new look for it. False: everything in it is locked or moves by itself. */
export function press(subject: Subject, merge?: string): boolean {
  const from = settled(state.tried[subject.key], subject.look), look = subject.vary(merge);
  if (!look) { set({ refused: subject.key }); clearTimeout(refusing); refusing = setTimeout(() => set({ refused: null }), 1600); return false; }
  set({ refused: null, tried: { ...state.tried, [subject.key]: added(from, look) } });
  return true;
}
/** One of the looks tried, soon there whatever Glide says. */
export function pickLook(subject: Subject, at: number): void {
  const from = settled(state.tried[subject.key], subject.look), look = from.list[at];
  if (!look) return;
  set({ tried: { ...state.tried, [subject.key]: { at, list: from.list, worn: subject.wear(look, Math.min(state.glide, .5) * 1000) } } });
}

/** An Auto run goes on while anything else on the screen is selected: until it is turned off or taken back, its device goes, or the screen is left. */
interface Auto { bars: number; last: number; before: Look; fired: boolean; clock(): number; /** What it varies, as it is now. */ find(): Subject | null }
const autos = new Map<string, Auto>(); let ticking = 0;
const tellAutos = () => set({ autos: Object.fromEntries([...autos].map(([key, a]) => [key, a.bars])) });
/** Bars since something, by the app's clock where it runs, else by the tempo last set. */
function barClock(): () => number { const { bpm } = loadPrefs(); return () => { const now = performance.now(), clock = reactivityIfStarted()?.tempo.snapshot(now / 1000); return clock ? (clock.beats - clock.barOffset) / 4 : now / 240000 * bpm; }; }
export function startAuto(subject: Subject, bars: number, find: Auto['find']): void {
  const was = autos.get(subject.key), clock = was?.clock ?? barClock();
  autos.set(subject.key, { bars, last: Math.floor(clock()), before: was?.before ?? subject.look, fired: was?.fired ?? false, clock, find });
  tellAutos(); ticking ||= requestAnimationFrame(tick);
}
/** One run, or every one of them. */
export function stopAuto(key?: string): void {
  if (key === undefined ? !autos.size : !autos.has(key)) return;
  if (key === undefined) autos.clear(); else autos.delete(key);
  tellAutos();
}
/** The whole run is one step of Undo: taken back, it does not start over by itself. */
const takenBack = (key: string, look: Look) => { const run = autos.get(key); return !!run?.fired && sameLook(look, run.before); };
export const heedUndo = ({ key, look }: Subject) => { if (takenBack(key, look)) stopAuto(key); };
/** How far it is to the next look, 0 to 1. */
export const autoAt = (key: string): number | null => { const run = autos.get(key); return run ? Math.min(1, Math.max(0, (run.clock() - run.last) / run.bars)) : null; };
function tick(): void {
  ticking = 0;
  for (const [key, run] of autos) {
    const at = run.clock(); if (at < run.last || at - run.last > run.bars + 1) run.last = Math.floor(at);
    if (at - run.last < run.bars) continue;
    run.last = Math.floor(at); const subject = run.find();
    if (subject?.key !== key || takenBack(key, subject.look)) { stopAuto(key); continue; }
    if (press(subject, run.fired ? NO_STEP : undefined)) run.fired = true;
  }
  if (autos.size) ticking ||= requestAnimationFrame(tick);
}
