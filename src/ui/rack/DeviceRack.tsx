/**
 * The rack along the foot of the window, on Create, Camera, Map and Perform alike: the selected device's dials, then the
 * instrument, its effects in the order they work, and what they end in. Camera and Map add devices of their own at either end.
 * Every one of them fits side by side: what there is no room for folds to its rail, which still has its name, its light and its amount.
 */
import { CLOCKS, canClock, clockLink, clockOf, clockTarget } from '../../core/clocks';
import { handOf, isHandOf } from '../../core/hand-links';
import { dropLayerLinks, setLayerLink } from '../../core/layer-links';
import { handName } from '../../mix/board';
import { RATES } from '../../rack/units';
import { loadPrefs, reactivity } from '../../react/engine';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useContext, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { withOrder } from '../../core/effect-order';
import { LAYER_SETTINGS, asleep, deviceDefinitions, deviceOfKey, dialsOf, effectOf, setName, type DeviceId, type Dial, type DialSets } from '../../rack/dials';
import { createEffects, rackEffects } from '../../rack/knobs';
import { COLUMNS, NO_PINS, ROWS, effectColumns, flowWaiting, keysIn, mainPlaces, runOn, waitingGroups } from '../../rack/rail';
import { dropPlace, mostRows, RAIL, railRoom, TIGHT, tightRoom, wholeRoom, type RoomDevice, type Whole } from '../../rack/room';
import { usualOf } from '../../rack/usual';
import { carry as carried } from '../../rack/moving';
import type { Layer, ParameterDefinition } from '../../shared/types';
import { soloSwitch, soloedNow, wasOn } from '../effect-solo';
import { browseEffects, type Place, copiedEffects, setRackDrop, setCopiedEffects, setSwapping, useSwapping } from '../effects-store';
import { EffectSettings } from '../EffectSettings';
import { canMove, placeFinishEffect, copyFinishEffects, finishAmount, isMuted, moveFinishEffect, muteFinishEffect, finishRackEffects, pasteFinishEffects, removeFinishEffect, setFinishEffectsOn, resetFinishEffect, toggleFinishEffect, finishEffectOn, type FinishEffect } from '../finish-rack';
import { accentOf, faceOf } from './device-look';
import { useGlide } from './glide';
import { useEngineTicks } from '../shell/Clock';
import type { FinishPanel } from '../FinishControls';
import { Icon, MotionRows, SwatchPalette } from '../LayerControls';
import { SoundRows } from '../SoundLink';
import { useClickAway } from '../click-away';
import MapMenu, { type MenuEntry } from '../MapMenu';
import { DialBox } from './DialBox';
import { RailPanel, type PanelSize, type PanelSpec, type PlainDial } from './PanelDevice';
import { PALETTE } from './RailRow';
import { FACE, RailDevice, type Column, type DeviceTools } from './RailDevice';
import { VaryBox } from './VaryBox';
import { dialSubject, layerSubject, press, setVary, startAuto, stopAuto, useVary, varyCells, type Subject } from './vary-store';
import { selectDevice, setAssigning, setDials, setSolo, useRack, withDial } from './rack-store';

export interface DeviceRackProps {
  layer: Layer; definitions: ParameterDefinition[]; loopSeconds: number; hasLayerBelow: boolean;
  edit(change: (l: Layer) => Layer, /** Changes with the same one are one step of Undo. */ merge?: string): void;
  /** This same layer as it is at any later moment, with another one selected too. Null: it is gone, or locked. */ fresh?(): { layer: Layer; definitions: readonly ParameterDefinition[]; edit: DeviceRackProps['edit']; held?(d: ParameterDefinition): boolean } | null;
  onStart(): void; onEnd(): void; /** Create's motion for a setting. */ animate?(key: string): void;
  place: Place;
  /** What the rack is about: with another shape or layer, nothing half done is carried over. */ scope: string;
  /** The instrument's own settings; null where nothing of the kind is there. */ source: ReactNode;
  /** Whether effects can go on it. */ chain?: boolean;
  /** Create's settings of the layer: what it moves, transform, mask, output, background. Null: it ends in a device of the screen's own. */ panels: FinishPanel[] | null; /** Create: what can be done with the layer. */ layerMenu?: MenuEntry[];
  /** The screen's own devices, before the instrument and after the effects. */ before?: PanelSpec[]; after?: PanelSpec[];
  /** Which devices open first where there is no room for all of them; `effects` is every effect. */ opening?: DeviceId[];
  /** Dials that are not the app's own sets, and where a changed one is kept. */ sets?: DialSets; onDial?(kind: string, dial: number, to: Dial): boolean;
  /** The dials the MIDImix plays. Perform has its own for the zones. */ dialBox?: boolean;
  locked?: boolean; extra?(d: ParameterDefinition): ReactNode; readOnly?(d: ParameterDefinition): boolean;
  /** The motion or sound link that is open, in a panel over its device. */ editor?: { key: string; label: string; node: ReactNode } | null; onCloseEditor?(): void;
  /** Holding the eye shows the picture without its effects. */ onCompare?(on: boolean): void;
  /** One device with its every setting, and what a screen puts before them: Play in Mix, which has the others in its own way. `open` says which device a hand asks for next; null: none. */
  lead?: { id: DeviceId; node: ReactNode; width: number; open(id: DeviceId | null): void };
  /** Counts up when the library asks for an effect to be shown. */ show: { id: string; at: number } | null;
}

/** A muted effect's settings are read and set where they are kept, so it can be got ready while it is off. */
function mutedView(layer: Layer, effect: FinishEffect, edit: DeviceRackProps['edit']): Pick<DeviceRackProps, 'layer' | 'edit'> {
  const seen = (l: Layer): Layer => { const kept = l.rack?.[effect.id]?.amounts; return kept ? { ...l, params: { ...l.params, ...kept } } : l; };
  return { layer: seen(layer), edit: (change, merge) => edit(l => {
    const kept = l.rack?.[effect.id]?.amounts;
    if (!kept) return change(l);
    const next = change(seen(l)), keys = Object.keys(kept), entry = next.rack?.[effect.id] ?? l.rack![effect.id];
    return { ...next, params: { ...next.params, ...Object.fromEntries(keys.map(key => [key, l.params[key]])) }, rack: { ...next.rack, [effect.id]: { ...entry, amounts: Object.fromEntries(keys.map(key => [key, next.params[key]])) } } };
  }, merge) };
}

const NONE: PanelSpec[] = [];
/** The row, left to right. */
export const rackIds = (before: readonly PanelSpec[], src: boolean, effects: readonly DeviceId[], layer: boolean, after: readonly PanelSpec[]): DeviceId[] => [...before.map(p => p.id), ...src ? ['src'] : [], ...effects, ...after.map(p => p.id), ...layer ? ['layer'] : []];
/** The device the dials play until another is chosen: the instrument, or the look in its place. */
export const mainOf = (ids: readonly DeviceId[]): DeviceId => ids.includes('src') ? 'src' : ids.includes('look') ? 'look' : ids[0] ?? 'src';
/** Whose dials are in the box: the chosen device's, or where it has none, the main one's. Null: nothing here has dials. */
export function playedOf(ids: readonly DeviceId[], device: DeviceId, panels: readonly PanelSpec[]): DeviceId | null {
  const dials = (id: DeviceId) => { const own = panels.find(p => p.id === id); return !own || !!own.dials?.length; };
  return [ids.includes(device) ? device : mainOf(ids), mainOf(ids), ...ids].find(id => ids.includes(id) && dials(id)) ?? null;
}
/** A layer's effects in the rack. Camera's are over no instrument, so every one that is on is listed. */
export const effectsIn = (layer: Layer, definitions: readonly ParameterDefinition[], sets: DialSets, instrument: boolean, create = false): FinishEffect[] => create ? createEffects(layer, definitions) : instrument ? rackEffects(layer, definitions, sets) : finishRackEffects(layer, definitions);
/** Devices folded by hand stay so: in Camera and Map as other shapes and looks are picked, in Create for each layer until it plays another instrument. */
const foldedBy = new Map<string, Set<DeviceId>>();
const foldsOf = (name: string) => { const kept = foldedBy.get(name) ?? new Set<DeviceId>(); foldedBy.set(name, kept); return kept; };

export function DeviceRack({ place, scope, layer, definitions, loopSeconds, hasLayerBelow, edit, fresh, onStart, onEnd, animate, source: instrument, chain = true, panels, layerMenu = [], before = NONE, after = NONE, opening = ['src', 'effects', 'layer'], sets: ownSets, onDial, dialBox = true, locked = false, extra, readOnly, editor = null, onCloseEditor = () => {}, onCompare, lead, show }: DeviceRackProps) {
  const { device, solo: aloneHere, sets: kept, pins, assigning } = useRack(), swapping = useSwapping(), sets = ownSets ?? kept, create = place === 'create', solo = create ? aloneHere : null;
  const chained = useMemo(() => chain ? effectsIn(layer, definitions, sets, !!instrument, create) : [], [chain, !!instrument, layer, definitions, sets]);
  // Led by one device, it stands alone: its screen has the others at hand.
  const source = lead && lead.id !== 'src' ? null : instrument, effects = useMemo(() => lead ? chained.filter(e => e.id === lead.id) : chained, [chained, lead?.id]);
  const specs = useMemo(() => new Map([...before, ...after].map(p => [p.id, p])), [before, after]);
  const ids: DeviceId[] = rackIds(before, !!source, effects.map(e => e.id), !!panels, after), at = ids.includes(device) ? device : mainOf(ids), played = playedOf(ids, at, [...before, ...after]);
  const folded = foldsOf(create ? `${scope} ${layer.kind}` : place);
  const firstOpen = () => (create ? effects.map(e => e.id) : opening.flatMap(id => id === 'effects' ? effects.map(e => e.id) : [id])).filter(id => !folded.has(id));
  const [recent, setRecent] = useState<DeviceId[]>(firstOpen), [panelSizes, setPanelSizes] = useState<Record<DeviceId, PanelSize>>({}), [wide, setWide] = useState<DeviceId | null>(null), [menusWide, setMenusWide] = useState<Record<DeviceId, number[]>>({});
  const [mapping, setMapping] = useState<number | null>(null), [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null);
  const root = useRef<HTMLElement>(null), [width, setWidth] = useState(() => window.innerWidth), [high, setHigh] = useState(() => window.innerHeight);
  useLayoutEffect(() => { const el = root.current!, seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect(); }, []);
  useEffect(() => { const fit = () => setHigh(window.innerHeight); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit); }, []);

  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const openUp = (id: DeviceId) => { folded.delete(id); setRecent(now => [id, ...now.filter(x => x !== id)]); };
  const foldUp = (id: DeviceId) => { if (lead) { lead.open(null); return; } folded.add(id); setRecent(now => now.filter(x => x !== id)); if (wide === id) setWide(null); };
  const nameOf = (id: DeviceId) => specs.get(id)?.name ?? (id === 'src' ? layer.name : effectOf(id)?.label ?? 'Layer');
  // Another layer brings its own devices: nothing half done on the last one is carried over.
  useEffect(() => { setMapping(null); setWide(null); setSwapping(null); setRecent(firstOpen()); }, [scope]);
  useEffect(() => { if (wide && !ids.includes(wide)) setWide(null); if (aloneHere && (!create || aloneHere.layer !== layer.id || !ids.includes(aloneHere.effect))) setSolo(null); if (swapping && !ids.includes(swapping)) setSwapping(null); });
  useEffect(() => { if (show) { openUp(show.id); selectDevice(show.id); setWide(null); } }, [show]);
  /** A setting put on a dial from its own menu: once Assign is open, it goes on the dial chosen for it. */
  const assignNext = useRef<string | null>(null);
  useEffect(() => { if (!assignNext.current) setMapping(now => now === null ? null : 0); }, [played]);
  
  // Mapping opens the device's every setting: any of them can go on the dial. Main keeps still while dials are assigned, whatever is put on them.
  const wideNow = mapping !== null ? played : lead?.id ?? wide, heldSets = useRef<DialSets | null>(null);
  heldSets.current = mapping === null ? null : heldSets.current ?? sets;
  useEffect(() => { if (create) setAssigning(mapping !== null); return () => { if (create) setAssigning(false); }; }, [create, mapping !== null]);
  const meridian = layer.kind === 'meridian', mainSets = create ? assigning ?? sets : heldSets.current ?? sets;
  const mainNow = useMemo(() => source ? mainPlaces(layer, mainSets, pins[layer.kind] ?? NO_PINS) : [], [!!source, layer, mainSets, pins]);
  const main: Column[] = mainNow.flatMap((places, i) => { const palette = i === 3 && !meridian && layer.kind !== 'image'; return places.length || palette ? [{ title: COLUMNS[i], places, palette }] : []; });
  const pictureOf = (id: DeviceId) => { const face = faceOf(layer, id), has = new Set(face ? deviceDefinitions(layer, id).map(d => d.key) : []); return face && face.keys.filter(key => has.has(key)).length * 2 >= face.keys.length ? face : undefined; };
  const waiting = source && !meridian ? waitingGroups(layer, 'src', new Set(keysIn(mainNow))) : [], waits = flowWaiting(waiting);
  const parts = effects.map(item => {
    const { one, two } = effectColumns(layer, item.id), amount = finishAmount(item)?.key, places = (keys: string[]) => keys.map(key => ({ keys: [key] }));
    return { item, columns: [{ title: item.label, places: places(one), amount: !!amount }, ...two.length ? [{ title: '', places: places(two) }] : []] as Column[], groups: waitingGroups(layer, item.id, new Set([...one, ...two, ...amount ? [amount] : []])), face: pictureOf(item.id) };
  });
  const own = (spec: PanelSpec): RoomDevice => { const { first, all } = panelSizes[spec.id] ?? { first: 1, all: 1 }; return { id: spec.id, columns: first, waiting: all - first, whole: true }; };
  const srcOpen = !folded.has('src') || wideNow === 'src', line = [...wideNow && !create ? [wideNow] : [], ...recent, ...firstOpen().filter(id => !recent.includes(id))];
  // ---- Vary: at the end wherever something can be ----
  const { folded: shut } = useVary(), [limits, setLimits] = useState(false), [shares, setShares] = useState(false), /** In Play it is folded until a hand opens it. */ [varyUp, setVaryUp] = useState(false), varies = ids.some(id => id === 'src' || id === 'look' || !!effectOf(id)), varyShut = lead ? !varyUp : width < 1100 || (shut ?? width < 1250), sharesOn = shares && width >= 1250;
  const varyWidth = !varies ? 0 : varyShut ? RAIL.rail : sharesOn ? RAIL.varyWide : RAIL.vary, held = (d: ParameterDefinition) => readOnly?.(d) ?? false;
  const varyOf = (id: DeviceId) => { const item = effects.find(e => e.id === id), view = item && isMuted(layer, item) ? mutedView(layer, item, edit) : { layer, edit }; return layerSubject({ place, scope, device: id, held, ...view }); };
  const lookDials = useRef<readonly PlainDial[]>([]); lookDials.current = specs.get('look')?.dials ?? [];
  const subjectOf = (id: DeviceId) => locked || !varies ? null : id === 'look' ? lookDials.current.length ? dialSubject(place, scope, () => lookDials.current) : null : id === 'src' || effectOf(id) ? varyOf(id) : null;
  /** For Auto: one device of this layer as it is at any later moment, whatever is selected by then. Without `fresh`, only while this rack still has it. */
  const latest = useRef<(id: DeviceId) => Subject | null>(subjectOf);
  useEffect(() => { latest.current = subjectOf; });
  useEffect(() => () => { latest.current = () => null; }, []);
  const finder = (id: DeviceId) => (): Subject | null => {
    if (!fresh || id === 'look') return latest.current(id);
    const now = fresh(), item = now && effectsIn(now.layer, now.definitions, sets, !!instrument, create).find(e => e.id === id);
    return now && (id === 'src' || item) ? layerSubject({ place, scope, device: id, held: now.held, ...item && isMuted(now.layer, item) ? mutedView(now.layer, item, now.edit) : { layer: now.layer, edit: now.edit } }) : null;
  };
  const subject = useMemo(() => subjectOf(at), [locked, varies, at, layer, scope, specs, definitions]);
  const limiting = limits && !!subject?.rows && !varyShut && mapping === null, varyRows = (id: DeviceId) => varyCells(layer, id, limiting && at === id, held);
  // In Play the knobs stand among the settings already: their box comes only to assign one.
  const boxed = dialBox && played !== null && (!lead || mapping !== null);
  const fits = railRoom({ width, vary: varyWidth, dials: boxed, add: chain && !lead, keep: create, open: create ? [...source && srcOpen ? ['src'] : [], ...line.filter(id => id !== 'src')] : line,
    devices: [...before.map(own), ...source ? [{ id: 'src', columns: main.length, face: !!pictureOf('src'), waiting: waits.length }] : [], ...parts.map(p => ({ id: p.item.id, columns: 1, two: p.columns.length > 1, face: !!p.face, waiting: flowWaiting(p.groups).length })), ...after.map(own), ...panels ? [{ id: 'layer', columns: 1 }] : []] });
  const all = wideNow && ids.includes(wideNow) ? wideNow : null, mainWide = fits.open.has('src') ? main.length * fits.column : 0;
  // Every setting of a device on screen at once.
  const allPart = parts.find(p => p.item.id === all), taken = all === 'src' ? main.map(c => ({ title: c.title, used: 1 + c.places.length + Number(!!c.palette) })) : allPart ? allPart.columns.map(c => ({ title: '@', used: 1 + c.places.length + (c.amount ? 2 : 0) })) : [{ title: '@', used: 1 + LAYER_SETTINGS.length }];
  // In Play it all runs on in low columns: what is Main elsewhere, the amount and the palette are rows like the rest.
  const tight = !!lead && all === lead.id, pairs = new Map(tight && all === 'src' ? mainNow.flatMap(c => c.filter(p => p.keys.length > 1).map(p => [p.keys[0], p] as const)) : []);
  const tightGroups = !tight ? [] : allPart ? [{ title: allPart.item.label, keys: [...finishAmount(allPart.item) ? [finishAmount(allPart.item)!.key] : [], ...allPart.columns.flatMap(c => c.places.flatMap(p => p.keys))] }, ...allPart.groups] : [...main.map(c => ({ title: c.title, keys: [...c.palette ? [PALETTE] : [], ...c.places.map(p => p.keys[0])] })), ...waiting];
  const flowed = (w: Whole) => { if (tight) { const apart = flowWaiting(tightGroups, w.rows), on = runOn(tightGroups, w.rows); return { under: [], waiting: on.length < apart.length ? on : apart }; } const list = flowWaiting(all === 'src' ? waiting : allPart?.groups ?? [], w.rows, w.packed ? taken : []), n = w.packed ? taken.length : 0; return { under: list.slice(0, n), waiting: list.slice(n) }; };
  const allFace = all && !tight && all !== 'layer' && !specs.has(all) && pictureOf(all) ? FACE : 0, needs = (w: Whole) => {
    const at = <T,>(list: T[] = []) => list[w.rows - (tight ? TIGHT.rows : ROWS)] ?? list.at(-1);
    if (specs.has(all!)) return (at(panelSizes[all!]?.tall) ?? panelSizes[all!]?.all ?? 1) * RAIL.least;
    return (tight ? 0 : taken.length) * (w.alone ? RAIL.least : fits.column) + flowed(w).waiting.length * RAIL.least + (at(menusWide[all!]) ?? 0) + allFace;
  };
  const gives = !!all && all !== 'src' && mainWide > 0, varyOpen = varyWidth > RAIL.rail, leads = lead && all === lead.id ? lead.width : 0, roomOf = (w: Whole) => -leads + (w.alone ? width - RAIL.rail - (w.vary && varyWidth ? varyWidth + RAIL.gap : 0) - (boxed && w.dials ? RAIL.box + RAIL.gap : 0) - (gives && !w.way ? mainWide : 0) : fits.across - (gives && !w.way ? mainWide : 0) + (boxed && !w.dials ? RAIL.box + RAIL.gap : 0) + (varyOpen && !w.vary ? varyWidth - RAIL.rail : 0));
  const whole = tight ? tightRoom(mostRows(high), boxed, varyOpen, w => needs(w) <= roomOf(w)) : all ? wholeRoom(mostRows(high), { way: gives, dials: boxed, vary: varyOpen }, { dials: mapping !== null, vary: limiting }, w => needs(w) <= roomOf(w)) : null, rows = whole?.rows ?? ROWS, flow = whole && flowed(whole), noDials = !!whole && boxed && !whole.dials, varyAway = !!whole && varyOpen && !whole.vary, varyNow = varyAway ? RAIL.rail : varyWidth;
  const allWidth = RAIL.rail + leads + (whole ? Math.max(roomOf(whole), RAIL.least) : 0);
  const railOpen = (id: DeviceId) => all && (id !== 'src' || whole!.way) ? all === id : fits.open.has(id), extraOf = (id: DeviceId) => all ? 0 : fits.extra.get(id) ?? 0;
  const railWidth = (id: DeviceId) => all === id ? allWidth : !railOpen(id) ? RAIL.rail : RAIL.rail + fits.column * (id === 'src' ? main.length + (all ? 0 : extraOf(id) + Number(fits.faces.has(id)) + Number(fits.options))
    : specs.has(id) ? own(specs.get(id)!).columns + extraOf(id) : 1 + Number(fits.two.has(id)) + Number(fits.faces.has(id)) + extraOf(id));
  /** A folded device was pressed: one showing its every setting makes way. */
  const bringUp = (id: DeviceId) => { if (lead) { lead.open(id); return; } setWide(null); openUp(id); };
  const openNow = [...fits.open].join(), glide = useGlide(`${openNow} ${all} ${ids.join()} ${varyNow}`, `${scope} ${layer.id} ${layer.kind}`, width), [still, setStill] = useState(0);
  useEffect(() => { root.current?.querySelector(`[data-device="${at}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [at, openNow, still]);
  const [target, setTarget] = useState<string | null>(null), sound = useContext(SoundRows), motion = useContext(MotionRows);
  useEffect(() => setTarget(null), [mapping, played]);

  const nudge = (item: FinishEffect, by: -1 | 1) => { const list = chained.filter(canMove), to = list[list.indexOf(item) + by]; if (to && canMove(item)) act(l => moveFinishEffect(l, item.id, to.id, definitions)); };
  const [carry, setCarry] = useState<{ id: DeviceId; by: number; slot: number } | null>(null), stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), [scope]);
  /** Carrying a device by its name past the others. Nothing moves until it is let go, and Esc lets go of it where it was. */
  const grab = (e: ReactPointerEvent, item: FinishEffect) => {
    if (e.button !== 0 || locked || !canMove(item)) return;
    const list = effects.filter(canMove), boxes = list.map(x => root.current!.querySelector(`[data-device="${x.id}"]`)!.getBoundingClientRect()), left = root.current!.getBoundingClientRect().left, from = e.clientX, mine = list.indexOf(item);
    let place: number | null = null;
    const move = (to: PointerEvent) => {
      if (place === null && Math.abs(to.clientX - from) < 5) return;
      document.body.classList.add('rk-carrying');
      place = dropPlace(boxes.map(b => b.left + b.width / 2), to.clientX);
      const edge = place < boxes.length ? boxes[place].left - RAIL.gap / 2 : boxes.at(-1)!.right + RAIL.gap / 2;
      setCarry({ id: item.id, by: to.clientX - from, slot: edge - left });
    };
    const done = (drop: boolean) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', off); window.removeEventListener('keydown', esc, true);
      stop.current = undefined; document.body.classList.remove('rk-carrying'); setCarry(null);
      if (place === null) return;
      // The click that ends it does not also open or fold the device.
      const swallow = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
      const over = () => { window.removeEventListener('click', swallow, true); window.removeEventListener('pointerup', later, true); }, later = () => setTimeout(over);
      window.addEventListener('click', swallow, { capture: true, once: true });
      if (drop) setTimeout(over); else window.addEventListener('pointerup', later, true);
      if (!drop || place === mine || place === mine + 1) return;
      if (railOpen(item.id)) openUp(item.id); // in its new place it is not the one to fold
      act(l => moveFinishEffect(l, item.id, list[place! > mine ? place! - 1 : place!].id, definitions));
    };
    const up = () => done(true), off = () => done(false), esc = (key: KeyboardEvent) => { if (key.key === 'Escape') { key.preventDefault(); key.stopPropagation(); done(false); } };
    stop.current = off;
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', off); window.addEventListener('keydown', esc, true);
  };

  // A tile carried down from the library lands at a place in the row.
  const [incoming, setIncoming] = useState<number | null>(null), landing = useRef<{ before: string | null; x: number; y: number }>({ before: null, x: 0, y: 0 });
  useEffect(() => {
    const over = (effect: FinishEffect, x: number, y: number) => {
        const rack = root.current!.getBoundingClientRect();
        if (y < rack.top || x < rack.left || x > rack.right) { setIncoming(null); return false; }
        const boxOf = (id: DeviceId) => root.current!.querySelector(`[data-device="${id}"]`)!.getBoundingClientRect(), list = effects.filter(e => canMove(e) && e.id !== effect.id), boxes = list.map(e => boxOf(e.id)), place = dropPlace(boxes.map(b => b.left + b.width / 2), x);
        landing.current = { before: list[place]?.id ?? null, x, y };
        setIncoming((place < boxes.length ? boxes[place].left - RAIL.gap / 2 : boxOf(effects.at(-1)?.id ?? (ids.includes('src') ? 'src' : before.at(-1)!.id)).right + RAIL.gap / 2) - rack.left);
        return true;
    };
    if (!chain || locked || lead) return;
    setRackDrop({
      over,
      // Looked at once more: a fade just taken back has moved the devices along.
      drop: effect => { over(effect, landing.current.x, landing.current.y); setIncoming(null); act(l => placeFinishEffect(l, effect, landing.current.before, definitions)); },
      leave: () => setIncoming(null),
    });
    return () => setRackDrop(null);
  });

  // Taking a device out with a key leaves the keyboard on the one before it.
  const refocus = useRef<DeviceId | null>(null);
  useEffect(() => { if (refocus.current && !ids.includes(refocus.current)) refocus.current = null; if (refocus.current) { root.current!.querySelector<HTMLElement>(`[data-device="${refocus.current}"] .rk-name`)?.focus(); refocus.current = null; } }, [layer]);

  const copy = (items: FinishEffect[]) => setCopiedEffects(copyFinishEffects(layer, items));
  const paste: MenuEntry = { kind: 'item', label: 'Paste effects', disabled: !copiedEffects().length, onSelect: () => act(l => pasteFinishEffects(l, copiedEffects(), definitions)) };
  const toolsOf = (item: FinishEffect): DeviceTools => ({
    mute: () => { if (!create) wasOn.delete(layer.id); act(l => isMuted(l, item) || finishEffectOn(l, item, definitions) ? toggleFinishEffect(l, item, definitions) : muteFinishEffect(l, item, definitions)); },
    solo: () => {
      if (create) { setSolo(solo?.effect === item.id ? null : { layer: layer.id, effect: item.id }); return; }
      // Chosen before the edit: an edit may run twice, and soloSwitch forgets what was on as it gives it back.
      const on = soloSwitch(layer, chained, definitions, item);
      act(l => setFinishEffectsOn(l, chained, definitions, on));
    },
    remove: () => { const next = ids[ids.indexOf(item.id) - 1]; if (root.current!.querySelector(`[data-device="${item.id}"]`)?.contains(document.activeElement)) refocus.current = next; act(l => removeFinishEffect(l, item, definitions)); if (at === item.id) selectDevice(next); },
    swap: () => { if (swapping === item.id) setSwapping(null); else { browseEffects(); setSwapping(item.id); } },
    vary: () => { press(varyOf(item.id)); },
    reset: () => act(l => resetFinishEffect(l, item, definitions)),
  });
  const [noInput, setNoInput] = useState(() => loadPrefs().audioDevice === null);
  useEngineTicks(engine => setNoInput((engine?.prefs ?? loadPrefs()).audioDevice === null));
  /** What keeps an instrument or an effect in time. Every device: the ones that can take it. */
  const clockable = [...source ? ['src'] : [], ...effects.map(e => e.id)].filter(id => canClock(layer, id, id === 'src' ? [] : deviceDefinitions(layer, id).map(d => d.key).filter(key => !asleep(layer, id).has(key)), RATES));
  const timeOf = (id: DeviceId) => !clockable.includes(id) || locked ? undefined : { input: clockOf(layer, id), waiting: noInput && /^(kick|snare|hat)\./.test(clockOf(layer, id) ?? ''), choose: (x: number, y: number) => {
    const now = clockOf(layer, id), put = (ids: readonly DeviceId[], input?: string) => { if (input) reactivity(); act(l => ids.reduce((to, device) => setLayerLink(to, clockTarget(device), input ? clockLink(crypto.randomUUID(), device, input) : null), l)); };
    const item = ([input, label]: readonly [string, string, string]): MenuEntry => ({ kind: 'item', label, checked: now === input, onSelect: () => put([id], input) });
    setMenu({ x, y, label: `${nameOf(id)} keeps time with`, entries: [{ kind: 'item', label: 'Loop', checked: !now, onSelect: () => put([id]) }, { kind: 'separator' }, ...CLOCKS.filter(([input]) => input.startsWith('tempo.')).map(item), { kind: 'separator' }, ...CLOCKS.filter(([input]) => !input.startsWith('tempo.')).map(item),
      ...clockable.length > 1 ? [{ kind: 'separator' as const }, { kind: 'item' as const, label: 'Same for every device', disabled: clockable.every(other => clockOf(layer, other) === now), onSelect: () => put(clockable, now) }] : []] });
  } };
  /** Play's low rail has no room for the clock's button. */
  const timeEntry = (id: DeviceId, x: number, y: number): MenuEntry[] => { const time = lead && timeOf(id); return time ? [{ kind: 'item', label: 'Keep time with…', onSelect: () => { setTimeout(() => time.choose(x, y)); } }] : []; };
  /** The sound on its controls of Play, which have no rows here. */
  const soundEntry = (id: DeviceId): MenuEntry[] => { const on = (layer.links ?? []).map(l => l.target).filter(t => isHandOf(t, id)); return on.length ? [{ kind: 'item', label: `Take the sound off ${on.map(t => handName(layer, handOf(t))).join(', ')}`, disabled: locked, onSelect: () => act(l => dropLayerLinks(l, on)) }] : []; };
  const deviceMenu = (item: FinishEffect, x: number, y: number) => { const t = toolsOf(item), list = chained.filter(canMove), i = list.indexOf(item); setMenu({ x, y, label: item.label, entries: [
    { kind: 'item', label: 'Mute', shortcut: 'M', checked: isMuted(layer, item), onSelect: t.mute }, { kind: 'item', label: 'Solo', shortcut: 'S', checked: soloedOf(item), onSelect: t.solo }, ...timeEntry(item.id, x, y), ...soundEntry(item.id),
    { kind: 'separator' }, { kind: 'item', label: 'Vary', onSelect: t.vary }, { kind: 'item', label: 'Back to usual', onSelect: t.reset }, { kind: 'item', label: 'Swap', onSelect: t.swap },
    { kind: 'separator' }, { kind: 'item', label: 'Move left', shortcut: '⌥←', disabled: i < 1, onSelect: () => nudge(item, -1) }, { kind: 'item', label: 'Move right', shortcut: '⌥→', disabled: i < 0 || i > list.length - 2, onSelect: () => nudge(item, 1) },
    { kind: 'separator' }, { kind: 'item', label: 'Copy', onSelect: () => copy([item]) }, paste,
    { kind: 'separator' }, { kind: 'item', label: 'Remove', shortcut: '⌫', danger: true, onSelect: t.remove }] }); };
  const sourceMenu = (x: number, y: number) => setMenu({ x, y, label: layer.name, entries: [{ kind: 'item', label: 'Vary', disabled: locked, onSelect: () => { press(varyOf('src')); } }, ...timeEntry('src', x, y), ...soundEntry('src'),
    { kind: 'item', label: 'Back to usual', onSelect: () => act(l => deviceDefinitions(l, 'src').reduce((to, d) => carried(to, 'src', d.key, usualOf(l, d.key)), l)) }] });
  const someOn = effects.some(e => finishEffectOn(layer, e, definitions)), muted = effects.filter(e => isMuted(layer, e));
  const rackMenu = (x: number, y: number) => setMenu({ x, y, label: 'Effects', entries: [
    { kind: 'item', label: 'Copy all', disabled: !effects.length, onSelect: () => copy(effects) }, paste,
    { kind: 'item', label: someOn ? 'Turn all off' : 'Turn all on', disabled: !someOn && !muted.length, onSelect: () => act(l => setFinishEffectsOn(l, someOn ? effects : muted, definitions, new Set(someOn ? [] : muted.map(e => e.id)))) },
    { kind: 'item', label: 'Usual order', disabled: !layer.order, onSelect: () => act(l => withOrder(l, [])) }, { kind: 'separator' },
    { kind: 'item', label: 'Remove all', danger: true, disabled: !effects.length, onSelect: () => act(l => effects.reduce((to, item) => removeFinishEffect(to, item, definitions), l)) }] });

  const soloedOf = (item: FinishEffect) => create ? solo?.effect === item.id : soloedNow(layer, chained, definitions, item);
  const compare = (on: boolean, onCompare: (on: boolean) => void) => ({ onPointerDown: (e: ReactPointerEvent) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); onCompare(true); } }, onPointerUp: () => onCompare(false), onPointerCancel: () => onCompare(false), onLostPointerCapture: () => onCompare(false), onBlur: () => onCompare(false),
    onKeyDown: (e: React.KeyboardEvent) => { if (on && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); onCompare(true); } }, onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); onCompare(false); } } });

  useEffect(() => () => onCompare?.(false), []);
  // Its own setting can still be turned while the box is open.
  useClickAway(!!editor && mapping === null, `.rk-editor, [data-key="${editor?.key}"]`, () => onCloseEditor?.());
  // Esc closes what is open over the rack, one thing a press.
  useEffect(() => {
    const close = editor && mapping === null ? onCloseEditor : mapping !== null ? () => setMapping(null) : limiting ? () => setLimits(false) : swapping ? () => setSwapping(null) : lead ? () => lead.open(null) : wide ? () => setWide(null) : solo ? () => setSolo(null) : null;
    if (!close || menu || carry) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.mm-overlay, [aria-modal="true"], dialog[open], :popover-open') || e.target instanceof HTMLElement && e.target.matches('input:not([type=range], [type=checkbox]), select, textarea')) return;
      e.preventDefault(); close();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });

  useEffect(() => { if (assignNext.current && mapping !== null) { const key = assignNext.current; assignNext.current = null; pick?.choose(key); } }, [mapping]);
  const mapped = played ?? 'src', dials = dialsOf(layer, mapped, sets), ownDials = mapped === 'src' && !!onDial;
  const keepDial = (dial: number, to: Dial, all: Dial[]) => { if (!ownDials || !onDial!(layer.kind, dial, to)) setDials(setName(layer, mapped), all); };
  const pick = mapping === null ? undefined : { now: mapping, dialOf: (key: string) => { const i = dials.findIndex(dial => dial.some(t => t.key === key)); return i < 0 ? null : i; },
    choose: (key: string) => { const now = dials[mapping] ?? []; if (!ownDials) { setTarget(key); if (now.some(t => t.key === key)) return; } const to = now.some(t => t.key === key) ? now.filter(t => t.key !== key) : ownDials ? [{ key }] : [...now, { key }]; keepDial(mapping, to, withDial(dials, mapping, to)); } };
  // The open motion or sound link sits over its device, clear of the controls.
  const [editorAt, setEditorAt] = useState(12), editorFor = editor && deviceOfKey(layer, editor.key), editorOn = editorFor && (ids.includes(editorFor) ? editorFor : mainOf(ids));
  useLayoutEffect(() => {
    if (!editorOn) return;
    const rack = root.current!.getBoundingClientRect(), box = root.current!.querySelector(`[data-device="${editorOn}"]`)!.getBoundingClientRect();
    setEditorAt(Math.max(12, Math.min(box.left - rack.left, rack.width - 352)));
  }, [editorOn, openNow, width, wideNow, layer, still]);

  const panel = (spec: PanelSpec) => <RailPanel key={spec.id} glide={glide} spec={spec} open={railOpen(spec.id)} all={all === spec.id || extraOf(spec.id) > 0} pressed={all === spec.id} whole={all === spec.id ? needs(whole!) / RAIL.least : 1} size={panelSizes[spec.id]} column={fits.column} width={railWidth(spec.id)} selected={at === spec.id}
    onSize={size => setPanelSizes(now => now[spec.id]?.first === size.first && now[spec.id]?.all === size.all && now[spec.id]?.tall?.join() === size.tall?.join() ? now : { ...now, [spec.id]: size })} onSelect={() => selectDevice(spec.id)} onName={() => name(spec.id)} onAll={on => openAll(spec.id, on)} />;

  const name = (id: DeviceId) => { if (mapping !== null) setMapping(null); if (railOpen(id)) foldUp(id); else bringUp(id); };
  const openAll = (id: DeviceId, on: boolean) => { if (lead) { setMapping(null); lead.open(on ? id : null); return; } if (!on && mapping !== null) setMapping(null); setWide(on ? id : null); if (on) openUp(id); };
  const layover = <>{(carry || incoming !== null) && <i className="rk-slot-mark" style={{ left: carry?.slot ?? incoming! }} />}
    {editor && mapping === null && <section className="rk-panel rk-editor" style={{ left: editorAt } as CSSProperties} aria-label={editor.label}><header><strong>{editor.label}</strong><button type="button" className="rk-icon" aria-label="Close" title="Close" onClick={onCloseEditor}><Icon name="close" size={13} /></button></header>{editor.node}</section>}
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} />}</>;

    const railed = (id: DeviceId) => ({ id, glide, lead: lead?.id === id && all === id ? lead : undefined, name: nameOf(id), layer, sets, open: railOpen(id), all: all === id, column: whole?.alone ? RAIL.least : fits.column, width: railWidth(id), high: rows, tight: tight ? pairs : undefined, selected: at === id, carried: carry?.id === id ? carry.by : null, pick: mapped === id ? pick : undefined, vary: varyRows(id), edit, onStart, onEnd, animate, readOnly, rowExtra: extra, soloTitle: create ? undefined : 'See it alone, on the projector too · again to bring the others back',
      muted: false, soloed: false, dimmed: false, swapping: false, shown: 1, extra: extraOf(id), face: false,
      onSelect: () => selectDevice(id), onAll: (on: boolean) => openAll(id, on), onWide: (widths: number[]) => setMenusWide(now => now[id]?.join() === widths.join() ? now : { ...now, [id]: widths }), onName: () => name(id),
      onAssign: (key: string) => { const on = dialsOf(layer, id, sets), found = on.findIndex(dial => dial.some(t => t.key === key)), free = on.findIndex(dial => !dial.length), dial = found >= 0 ? found : mapped === id && mapping !== null ? mapping : free >= 0 ? free : 0; if (mapped === id && mapping === dial) { pick!.choose(key); return; } assignNext.current = key; selectDevice(id); setMapping(dial); } });
    // Room that no column takes is a place to drop effects.
    const add = <div className="rl-add" style={{ width: RAIL.add + (all ? 0 : Math.floor(fits.free)) }}>
        <button type="button" className="rk-new" disabled={locked} aria-label="Effect" title="Pick an effect in the library" onClick={() => { setSwapping(null); browseEffects(); }}><Icon name="plus" size={16} /></button>
        {onCompare && <button type="button" aria-label="Hold to compare without effects" title="Hold to see it without effects" disabled={!effects.length} {...compare(true, onCompare)}><Icon name="eye" size={15} /></button>}
        <button type="button" aria-label="Effects menu" aria-haspopup="menu" title="Turn off, copy, paste, usual order, remove" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); rackMenu(box.left, box.top - 4); }}><Icon name="more" size={15} /></button>
      </div>;
    const move = panels?.find(p => p.id === 'transform');
    return <SwatchPalette.Provider value={layer.palette}><section ref={root} className={`rl-rack${glide ? ' glide' : ''}${tight ? ' tight' : whole?.alone ? ' alone' : ''}`} aria-label="Devices" id="device-rack" style={{ height: tight ? 4 + TIGHT.head + rows * TIGHT.row : RAIL.height + 4 + (rows - ROWS) * RAIL.row }} onTransitionEnd={e => { if (e.propertyName === 'width' && (e.target as Element).matches('.rl')) setStill(n => n + 1); }}>
      {boxed && <DialBox away={noDials} layer={layer} device={mapped} plain={specs.get(mapped)} title={nameOf(mapped)} sets={sets} mapping={mapping} onMapping={setMapping} edit={edit} onStart={onStart} onEnd={onEnd} rail={{ target, own: ownDials, now: key => sound?.link(key)?.on ? sound.value(key) : motion?.value?.(key) }} />}
      {before.map(panel)}
      {source && <RailDevice {...railed('src')} columns={tight ? [] : main} waiting={all === 'src' ? flow!.waiting : waits} under={all === 'src' ? flow!.under : undefined} shown={main.length} besides={fits.options && !all} face={fits.faces.has('src') && !all} picture={tight ? undefined : pictureOf('src')} clock={timeOf('src')} onMenu={sourceMenu}>{source}</RailDevice>}
      {parts.length > 0 && <div className={`rl-effects${fits.scrolls ? ' scrolls' : ''}`}>{parts.map(({ item, columns, groups, face }) => { const muted = isMuted(layer, item), view = muted ? mutedView(layer, item, edit) : { layer, edit }, amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key);
        return <RailDevice key={item.id} {...railed(item.id)} effect={item} columns={tight ? [] : columns} waiting={all === item.id ? flow!.waiting : flowWaiting(groups)} under={all === item.id ? flow!.under : undefined} shown={1 + Number(fits.two.has(item.id))} face={fits.faces.has(item.id) && !all} picture={tight ? undefined : face} muted={muted} soloed={soloedOf(item)} dimmed={!!solo && solo.effect !== item.id} swapping={swapping === item.id} amount={amount && d ? { d, usual: amount.usual } : undefined} tools={toolsOf(item)} clock={timeOf(item.id)}
          onGrab={canMove(item) && !locked && !lead ? e => grab(e, item) : undefined} onNudge={canMove(item) && !locked ? by => nudge(item, by) : undefined} onMenu={(x, y) => { selectDevice(item.id); deviceMenu(item, x, y); }}>
          <EffectSettings item={item} {...view} definitions={definitions} extra={extra} readOnly={readOnly} animate={animate} onStart={onStart} onEnd={onEnd} hasLayerBelow={hasLayerBelow} loopSeconds={loopSeconds} /></RailDevice>; })}</div>}
      {chain && !lead && add}
      {after.map(panel)}
      {panels && <RailDevice {...railed('layer')} columns={[{ title: move?.label ?? 'Transform', places: LAYER_SETTINGS.map(d => ({ keys: [d.key] })) }]} waiting={[]} optionsOn={panels.some(p => p.on && p.id !== 'transform')} onMenu={(x, y) => setMenu({ x, y, label: 'Layer', entries: layerMenu })}>
        {panels.filter(p => p !== move).map(panel => <div className="rl-part" key={panel.id}><h4>{panel.label}</h4>{panel.content}</div>)}</RailDevice>}
      {varies && <VaryBox subject={subject} name={nameOf(at)} accent={at === 'look' ? specs.get('look')?.accent : accentOf(layer, at)} picture={instrument && subject ? { layer, device: at } : null} width={varyNow} folded={varyShut || varyAway} wide={sharesOn} limits={limiting}
        onAuto={bars => { if (subject) { if (bars) startAuto(subject, bars, finder(at)); else stopAuto(subject.key); } }} onFold={on => { setLimits(false); if (lead) { setVaryUp(!on); return; } if (varyAway) setWide(null); setVary({ folded: on }); }} onWide={setShares} onLimits={on => { setMapping(null); setLimits(on); }} />}
      {layover}
    </section></SwatchPalette.Provider>;
}
