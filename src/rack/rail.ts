/**
 * What stands where in a device of Create's rack. Main is a fixed page for each instrument; only a hand (keep, take out, a dial)
 * or a menu that switches the instrument to another mode changes it, never a slider. Pure: the rack and the MIDImix both read it.
 */
import type { Layer, LayerKind, ParameterDefinition } from '../shared/types';
import { createLayer } from '../core/project';
import { DIAL_COUNT, canDial, deviceDefinitions, dialsOf, effectOf, type DeviceId, type Dial, type DialSets } from './dials';
import { groupsOf } from './groups';
import { EFFECT_LISTS, MAIN_LISTS, STRONGEST } from './main-lists';
import { finishAmount } from '../ui/finish-rack';

/** One place in a column: one setting, or a pair that says one thing (across and up, an amount and its count). */
export interface Place { name?: string; keys: string[] }
/** What a hand has kept in an instrument's Main, or taken out of it. */
export interface Pins { kept: readonly string[]; out: readonly string[] }
export interface Waiting { title: string; keys: string[] }

export const COLUMNS = ['Shape', 'Motion', 'Light & detail', 'Colour'] as const;
/** Six rows; the palette has the first one of Colour. */
export const ROWS = 6, ROOM: readonly number[] = [6, 6, 6, 5];
export const NO_PINS: Pins = { kept: [], out: [] };

const MOVES = /^(Motion|Walk|Flight|Drift|Move|Breath|Wobble|Pulse|Beat|Swim|Dance|Turn|Shutter|Gate|Press|Sound|Fade|Performance|Score)$/, LIT = /^(Light|Look|Glow|Dots|Lines|Line|Film|Texture|Sand|Smoke|Dashes|Traces|Morph|Surface|Background|Hero|Output)$/, TINT = /^(Colour|Prism|Ink)$/;
const columnOf = (group: string): number => MOVES.test(group) ? 1 : LIT.test(group) ? 2 : TINT.test(group) ? 3 : 0;
/** What nearly every instrument has. It moves everything on any of them, so it would crowd out what is an instrument's own. */
const GENERAL = new Set('scale rotation stretch twist warp warpScale backgroundOpacity motion phaseOffset flowDirection organic eddyScale saturation exposure'.split(' '));

const parse = (text: string): Place[][] => text.split('|').map(column => column.trim().split(' ').filter(Boolean).map(place => { const [name, pair] = place.split('='); return pair ? { name, keys: pair.split('+') } : { keys: [name] }; }));
const LISTS = new Map(Object.entries(MAIN_LISTS).map(([id, text]) => [id, parse(text)]));
/** An instrument's list, or the one its mode has for itself. */
const listFor = (layer: Layer): Place[][] => {
  for (const [id, list] of LISTS) { const [kind, rule] = id.split('@'); if (kind !== layer.kind || !rule) continue; const [key, value] = rule.split('='); if (layer.params[key] === Number(value)) return list; }
  return LISTS.get(layer.kind) ?? [[], [], [], []];
};
const RANKS = new Map<LayerKind, Map<string, number>>();
const rankOf = (kind: LayerKind): Map<string, number> => { let ranks = RANKS.get(kind); if (!ranks) RANKS.set(kind, ranks = new Map((STRONGEST[kind] ?? '').split(' ').map((key, i) => [key, i]))); return ranks; };
const strength = (kind: LayerKind, key: string): number => rankOf(kind).get(key) ?? 999;
/** What an instrument has as it starts: anything else belongs to a mode. */
const STARTS = new Map<LayerKind, ReadonlySet<string>>();
const startsWith = (kind: LayerKind): ReadonlySet<string> => { let keys = STARTS.get(kind); if (!keys) STARTS.set(kind, keys = new Set(deviceDefinitions(createLayer(kind), 'src').map(d => d.key))); return keys; };

function place(layer: Layer, defs: readonly ParameterDefinition[], dials: ReadonlySet<string>, pins: Pins): Place[][] {
  const has = new Set(defs.map(d => d.key)), out = new Set(pins.out.filter(key => !dials.has(key))), kept = new Set(pins.kept), list = listFor(layer), kind = layer.kind;
  const columns = list.map(column => column.map(p => ({ ...p, keys: p.keys.filter(key => has.has(key) && !out.has(key)) })).filter(p => p.keys.length));
  const groups = groupsOf(layer, 'src', defs), home = (key: string) => columnOf(groups.find(g => g.keys.includes(key))?.title ?? '');
  const here = (key: string) => columns.some(c => c.some(p => p.keys.includes(key))), wanted = (key: string) => has.has(key) && !here(key) && !out.has(key);
  const bound = (p: Place) => p.keys.some(key => dials.has(key) || kept.has(key));
  const put = (key: string, how: 'dial' | 'kept' | 'fill') => {
    const own = home(key), at = (how === 'kept' ? [own, 0, 1, 2, 3] : own === 0 ? [0, 2] : [own]).find(c => columns[c].length < ROOM[c]);
    if (at !== undefined) { columns[at].push({ keys: [key] }); return; }
    if (how !== 'dial') return;
    // A dial's setting always has a place: the last one in its column that is on no dial.
    const c = [own, 0, 1, 2, 3].find(c => columns[c].some(p => !bound(p)));
    if (c !== undefined) columns[c][columns[c].map(bound).lastIndexOf(false)] = { keys: [key] };
  };
  for (const { key } of defs) if (dials.has(key) && wanted(key)) put(key, 'dial');
  for (const { key } of defs) if (kept.has(key) && wanted(key)) put(key, 'kept');
  const strongest = defs.map(d => d.key).sort((a, b) => strength(kind, a) - strength(kind, b)), usual = startsWith(kind);
  for (const key of strongest) if (!usual.has(key) && wanted(key)) put(key, 'fill');
  // Only where this mode leaves some of the list empty: a list that is short is short on purpose.
  if (list.some(c => c.some(p => p.keys.some(key => !has.has(key))))) for (const key of strongest) if (wanted(key)) put(key, 'fill');
  return columns;
}

const MADE = new Map<string, Place[][]>();
/** The instrument's Main, a column for each of COLUMNS; one with nothing in it stays empty. The same object while nothing in it changes. */
export function mainPlaces(layer: Layer, sets: DialSets = {}, pins: Pins = NO_PINS): Place[][] {
  const defs = deviceDefinitions(layer, 'src'), dials = dialsOf(layer, 'src', sets).flat().map(t => t.key), rule = [...LISTS.keys()].find(id => { const [kind, r] = id.split('@'); return kind === layer.kind && r && layer.params[r.split('=')[0]] === Number(r.split('=')[1]); }) ?? '';
  const id = [layer.kind, rule, defs.map(d => d.key), dials, pins.kept, pins.out].join('|');
  let made = MADE.get(id);
  if (!made) { if (MADE.size > 300) MADE.clear(); MADE.set(id, made = place(layer, defs, new Set(dials), pins)); }
  return made;
}
/** The column a setting belongs to, wherever a hand has put it: its place in Main as shipped, or its group's. */
export function columnOfKey(layer: Layer, key: string): number {
  const at = listFor(layer).findIndex(column => column.some(p => p.keys.includes(key)));
  return at >= 0 ? at : columnOf(homes(layer).get(key) ?? '');
}
const HOMES = new WeakMap<Layer, Map<string, string>>();
const homes = (layer: Layer): Map<string, string> => { let map = HOMES.get(layer); if (!map) HOMES.set(layer, map = new Map(groupsOf(layer, 'src', deviceDefinitions(layer, 'src')).flatMap(g => g.keys.map((key): [string, string] => [key, g.title])))); return map; };
export const keysIn = (places: readonly (readonly Place[])[]): string[] => places.flat().flatMap(p => p.keys);

/** What waits behind All, in its groups: the group with the strongest setting first, what most instruments share last. */
export function waitingGroups(layer: Layer, device: DeviceId, shown: ReadonlySet<string>): Waiting[] {
  const defs = deviceDefinitions(layer, device).filter(d => !shown.has(d.key)), src = device === 'src';
  const groups: Waiting[] = groupsOf(layer, device, defs).map(g => ({ ...g, keys: src ? g.keys.filter(key => !GENERAL.has(key)) : g.keys })), general = src ? defs.map(d => d.key).filter(key => GENERAL.has(key)) : [];
  if (src) { const best = (g: Waiting) => Math.min(...g.keys.map(key => strength(layer.kind, key))); groups.sort((a, b) => (best(a) - best(b)) || 0); }
  if (general.length) groups.push({ title: 'General', keys: general });
  return groups.filter(g => g.keys.length);
}

/** Groups in columns, a heading and `rows` settings high: each in the first column with room for it, a long one over several. An empty title carries on the one before.
 * `taken`: columns that stand there already, by name and by how much of them is in use. They come first, with only what goes under them: at once what has
 * the same name, then the rest, and of a group too long for any gap three settings or more, under its name again. */
export function flowWaiting(groups: readonly Waiting[], rows = ROWS, taken: readonly { title: string; used: number }[] = []): Waiting[][] {
  const columns: Waiting[][] = taken.map(() => []), left = (i: number) => rows + 1 - columns[i].reduce((n, g) => n + Number(!!g.title || i >= taken.length) + g.keys.length, taken[i]?.used ?? 0);
  const rest = groups.map(g => {
    const i = taken.findIndex(t => t.title === g.title), n = i < 0 ? 0 : Math.max(0, left(i));
    if (n) columns[i].push({ title: '', keys: g.keys.slice(0, n) });
    return n ? { ...g, keys: g.keys.slice(n) } : g;
  });
  for (const { title, keys: list } of rest) {
    let keys = list;
    const whole = () => columns.findIndex((_, i) => left(i) > keys.length);
    if (whole() < 0) for (let i = 0; i < taken.length && keys.length; i++) if (left(i) > 3) { const n = left(i) - 1; columns[i].push({ title, keys: keys.slice(0, n) }); keys = keys.slice(n); }
    if (!keys.length) continue;
    if (whole() >= 0) columns[whole()].push({ title, keys });
    else for (let i = 0; i < keys.length; i += rows) columns.push([{ title: i ? '' : title, keys: keys.slice(i, i + rows) }]);
  }
  return columns;
}

/** Groups one after another, on into the next column where one is full: fewer columns than whole groups take when the rack is low. No group begins with a single setting at the foot of a column. */
export function runOn(groups: readonly Waiting[], rows: number): Waiting[][] {
  const columns: Waiting[][] = [];
  let left = 0;
  for (const { title, keys } of groups) for (let from = 0; from < keys.length;) {
    // The first heading in a column has a line of its own; one further down takes a setting's.
    const room = left - 1, much = keys.length - from;
    if (from || room < Math.min(2, much)) { columns.push([]); left = rows; } else left = room;
    const n = Math.min(left, much);
    columns.at(-1)!.push({ title: from ? '' : title, keys: keys.slice(from, from + n) }); from += n; left -= n;
  }
  return columns;
}

const EFFECTS = new Map(Object.entries(EFFECT_LISTS).map(([id, text]) => [id, text.split('|').map(part => part.trim().split(' ').filter(Boolean))]));
/** An effect's two columns: the settings that change its picture most, then the next six. A place its mode leaves empty goes to the strongest that waits. */
export function effectColumns(layer: Layer, id: DeviceId): { one: string[]; two: string[] } {
  const effect = effectOf(id)!, amount = finishAmount(effect)?.key, has = new Set(deviceDefinitions(layer, id).map(d => d.key)), [one = [], two = [], rest = []] = (EFFECTS.get(id) ?? []).map(keys => keys.filter(key => has.has(key) && key !== amount));
  const listed = new Set([...one, ...two, ...rest]), left = [...rest, ...[...has].filter(key => key !== amount && !listed.has(key))];
  const first = [...one], second = [...two], most = amount ? 4 : ROWS;
  while (first.length < most && (second.length || left.length)) first.push((second.shift() ?? left.shift())!);
  while (second.length < ROWS && left.length) second.push(left.shift()!);
  return { one: first, two: second };
}

/** The settings on screen after the dials' own, in reading order, for the MIDImix's middle row. Menus and counts of a few steps are not for a knob. */
export function nextShown(layer: Layer, device: DeviceId, sets: DialSets, pins: Pins): Dial[] {
  if (device === 'layer') return [];
  const dialled = new Set(dialsOf(layer, device, sets).flat().map(t => t.key)), defs = new Map(deviceDefinitions(layer, device).map(d => [d.key, d])), columns = device === 'src' ? null : effectColumns(layer, device);
  return (columns ? [...columns.one, ...columns.two] : keysIn(mainPlaces(layer, sets, pins))).filter(key => { const d = defs.get(key); return !!d && !dialled.has(key) && canDial(d) && (d.step !== 1 || d.max - d.min >= 90); }).slice(0, DIAL_COUNT).map(key => [{ key }]);
}
