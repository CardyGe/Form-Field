/**
 * The rack along the foot of the window, on Create, Camera and Map alike: the selected device's dials, then the instrument, its
 * effects in the order they work, and what they end in. Camera and Map add devices of their own at either end. Every one of
 * them fits side by side: what there is no room for folds to a strip that still has its mute, its amount and its name.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useContext, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { withOrder } from '../../core/effect-order';
import { LAYER_SETTINGS, deviceDefinitions, deviceOfKey, dialsOf, effectOf, setName, type DeviceId, type Dial, type DialSets } from '../../rack/dials';
import { createEffects, rackEffects } from '../../rack/knobs';
import { COLUMNS, NO_PINS, effectColumns, flowWaiting, keysIn, mainPlaces, waitingGroups } from '../../rack/rail';
import { RAIL, railRoom } from '../../rack/room';
import { usualOf } from '../../rack/usual';
import { carry as carried } from '../../rack/moving';
import { flowGroups } from '../../rack/groups';
import { RACK, dropPlace, fillRoom, fitOpen, openWidth } from '../../rack/layout';
import type { Layer, ParameterDefinition } from '../../shared/types';
import { soloSwitch, soloedNow, wasOn } from '../effect-solo';
import { browseEffects, copiedEffects, setRackDrop, setCopiedEffects, setSwapping, useSwapping } from '../effects-store';
import { EffectSettings } from '../EffectSettings';
import { canMove, placeFinishEffect, copyFinishEffects, finishAmount, isMuted, moveFinishEffect, muteFinishEffect, finishRackEffects, pasteFinishEffects, removeFinishEffect, setFinishEffectsOn, resetFinishEffect, toggleFinishEffect, finishEffectOn, varyFinishEffect, type FinishEffect } from '../finish-rack';
import { faceOf } from './device-look';
import type { FinishPanel } from '../FinishControls';
import { Icon, MotionRows, Parameter, SwatchPalette } from '../LayerControls';
import { SoundRows } from '../SoundLink';
import MapMenu, { type MenuEntry } from '../MapMenu';
import { Device, type CellGroups, type DeviceTools } from './Device';
import { DialBox, DialMap } from './DialBox';
import { PanelDevice, panelWidth, type PanelSpec } from './PanelDevice';
import { RailDevice, type Column } from './RailDevice';
import { selectDevice, setAssigning, setDials, setSolo, useRack, withDial } from './rack-store';

export interface DeviceRackProps {
  layer: Layer; definitions: ParameterDefinition[]; loopSeconds: number; hasLayerBelow: boolean;
  edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void; /** Create's motion for a setting. */ animate?(key: string): void;
  place: 'create' | 'map' | 'camera';
  /** What the rack is about: with another shape or layer, nothing half done is carried over. */ scope: string;
  /** The instrument's own settings; null where nothing of the kind is there. */ source: ReactNode;
  /** Whether effects can go on it. */ chain?: boolean;
  /** Create's settings of the layer: what it moves, transform, mask, output, background. Null: it ends in a device of the screen's own. */ panels: FinishPanel[] | null; /** Create: what can be done with the layer, and Vary for the instrument. */ layerMenu?: MenuEntry[]; onVary?(): void;
  /** The screen's own devices, before the instrument and after the effects. */ before?: PanelSpec[]; after?: PanelSpec[];
  /** Which devices open first where there is no room for all of them. */ opening?: DeviceId[];
  /** Dials that are not the app's own sets, and where a changed one is kept. */ sets?: DialSets; onDial?(kind: string, dial: number, to: Dial): boolean;
  /** The dials the MIDImix plays. Perform has its own for the zones. */ dialBox?: boolean;
  locked?: boolean; extra?(d: ParameterDefinition): ReactNode; readOnly?(d: ParameterDefinition): boolean;
  /** The motion or sound link that is open, in a panel over its device. */ editor?: { key: string; label: string; node: ReactNode } | null; onCloseEditor?(): void;
  /** Holding the eye shows the picture without its effects. */ onCompare?(on: boolean): void;
  /** Counts up when the library asks for an effect to be shown. */ show: { id: string; at: number } | null;
}

/** Plain cells for settings, for an instrument whose own panel is too large to fold small. */
function SettingCells({ layer, definitions, edit, animate, onStart, onEnd }: Pick<DeviceRackProps, 'layer' | 'definitions' | 'edit' | 'animate' | 'onStart' | 'onEnd'>) {
  return <>{definitions.map(d => <Parameter key={d.key} definition={d} value={layer.params[d.key] ?? d.default} animated={!!layer.modulations[d.key]} onChange={n => edit(l => ({ ...l, params: { ...l.params, [d.key]: n } }))} onAnimate={animate && (() => animate(d.key))} onStart={onStart} onEnd={onEnd} />)}</>;
}

/** A muted effect's settings are read and set where they are kept, so it can be got ready while it is off. */
function mutedView(layer: Layer, effect: FinishEffect, edit: DeviceRackProps['edit']): Pick<DeviceRackProps, 'layer' | 'edit'> {
  const seen = (l: Layer): Layer => { const kept = l.rack?.[effect.id]?.amounts; return kept ? { ...l, params: { ...l.params, ...kept } } : l; };
  return { layer: seen(layer), edit: change => edit(l => {
    const kept = l.rack?.[effect.id]?.amounts;
    if (!kept) return change(l);
    const next = change(seen(l)), keys = Object.keys(kept), entry = next.rack?.[effect.id] ?? l.rack![effect.id];
    return { ...next, params: { ...next.params, ...Object.fromEntries(keys.map(key => [key, l.params[key]])) }, rack: { ...next.rack, [effect.id]: { ...entry, amounts: Object.fromEntries(keys.map(key => [key, next.params[key]])) } } };
  }) };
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
/** Devices folded by hand in Camera and Map stay so as other shapes and looks are picked. */
const foldedBy = { map: new Set<DeviceId>(), camera: new Set<DeviceId>() };

export function DeviceRack({ place, scope, layer, definitions, loopSeconds, hasLayerBelow, edit, onStart, onEnd, animate, source, chain = true, panels, layerMenu = [], onVary, before = NONE, after = NONE, opening = ['src', 'layer'], sets: ownSets, onDial, dialBox = true, locked = false, extra, readOnly, editor = null, onCloseEditor = () => {}, onCompare, show }: DeviceRackProps) {
  const { device, solo: aloneHere, sets: kept, pins, assigning } = useRack(), swapping = useSwapping(), sets = ownSets ?? kept, create = place === 'create', solo = create ? aloneHere : null;
  const effects = useMemo(() => chain ? effectsIn(layer, definitions, sets, !!source, create) : [], [chain, !!source, layer, definitions, sets]);
  const specs = useMemo(() => new Map([...before, ...after].map(p => [p.id, p])), [before, after]);
  const ids: DeviceId[] = rackIds(before, !!source, effects.map(e => e.id), !!panels, after), at = ids.includes(device) ? device : mainOf(ids), played = playedOf(ids, at, [...before, ...after]);
  const folded = useRef(place === 'create' ? new Set<DeviceId>() : foldedBy[place]);
  const firstOpen = () => (create ? effects.map(e => e.id) : [...opening.slice(0, 1), ...effects.map(e => e.id), ...opening.slice(1)]).filter(id => !folded.current.has(id));
  const [recent, setRecent] = useState<DeviceId[]>(firstOpen), [panelColumns, setPanelColumns] = useState<Record<DeviceId, number>>({}), [wide, setWide] = useState<DeviceId | null>(null), [needs, setNeeds] = useState({ width: 900, extra: 0, of: '' });
  const [mapping, setMapping] = useState<number | null>(null), [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null);
  const root = useRef<HTMLElement>(null), [width, setWidth] = useState(() => window.innerWidth);
  useLayoutEffect(() => { const el = root.current!, seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect(); }, []);

  /** The groups of settings each open device has to show. */
  const [cells, setCells] = useState<Record<DeviceId, CellGroups>>({}), columnsOf = (id: DeviceId, rows: number) => cells[id] ? flowGroups(cells[id].sizes, rows, cells[id].titled).columns : 0;

  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const openUp = (id: DeviceId) => { folded.current.delete(id); setRecent(now => [id, ...now.filter(x => x !== id)]); };
  const foldUp = (id: DeviceId) => { folded.current.add(id); setRecent(now => now.filter(x => x !== id)); if (wide === id) setWide(null); };
  const nameOf = (id: DeviceId) => specs.get(id)?.name ?? (id === 'src' ? layer.name : effectOf(id)?.label ?? 'Layer');
  // Another layer brings its own devices: nothing half done on the last one is carried over.
  useEffect(() => { setMapping(null); setWide(null); setSwapping(null); if (create) folded.current.clear(); setRecent(firstOpen()); }, [scope]);
  useEffect(() => { if (wide && !ids.includes(wide)) setWide(null); if (aloneHere && (!create || aloneHere.layer !== layer.id || !ids.includes(aloneHere.effect))) setSolo(null); if (swapping && !ids.includes(swapping)) setSwapping(null); });
  useEffect(() => { if (show) { openUp(show.id); selectDevice(show.id); setWide(null); } }, [show]);
  /** A setting put on a dial from its own menu: once Assign is open, it goes on the dial chosen for it. */
  const assignNext = useRef<string | null>(null);
  useEffect(() => { if (!assignNext.current) setMapping(now => now === null ? null : 0); }, [played]);
  useEffect(() => { root.current?.querySelector(`[data-device="${at}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [at]);

  // Mapping opens the device's every setting: any of them can go on the dial.
  const wideNow = mapping !== null ? played : wide, boxShown = dialBox && played !== null && (!wideNow || mapping !== null || width >= 1300);
  const room = width - (boxShown ? RACK.box + RACK.gap : 0) - (chain ? RACK.add : 0);
  // A short window keeps its picture.
  const tallest = Math.max(0, Math.min(6, Math.floor((window.innerHeight - 640) / 40)));
  const others = (ids.length - 1) * (RACK.strip + RACK.gap), wideWidth = Math.max(RACK.open, Math.min(needs.width, room - others - RACK.gap)), wideRoom = room - others - RACK.gap;
  const faced = (id: DeviceId) => !!faceOf(layer, id);
  const widthOf = (id: DeviceId) => specs.has(id) ? panelWidth(panelColumns[id] ?? 1) : id === wideNow ? wideWidth : openWidth(id, layer.kind, columnsOf(id, RACK.effect), faced(id));
  const opened = new Set(fitOpen(ids, [...wideNow ? [wideNow] : [], ...recent], room, widthOf));

  /** A folded device was pressed: one showing its every setting makes way if both do not fit. */
  const bringUp = (id: DeviceId) => { if (create) setWide(null); else if (wide && !fitOpen(ids, [wide, id, ...recent], room, widthOf).includes(id)) setWide(null); openUp(id); };
  // The screen's own devices are as wide as what is in them; the others share out the rest.
  const panelsOpen = ids.filter(id => specs.has(id) && opened.has(id)), spoken = panelsOpen.reduce((sum, id) => sum + widthOf(id) + RACK.gap, 0);
  const shapes = fillRoom(ids.filter(id => opened.has(id) && !specs.has(id)), room - spoken - (ids.length - opened.size) * (RACK.strip + RACK.gap), widthOf, columnsOf, faced, opened.size > 1 ? wideNow : null, layer.kind === 'meridian');
  // With no other device open the screen's own share the rest, every column alike.
  const across = panelsOpen.reduce((sum, id) => sum + (panelColumns[id] ?? 1), 0), stretch = shapes.size || !across ? 0 : Math.max(0, Math.min(110, Math.floor((room - spoken - (ids.length - opened.size) * (RACK.strip + RACK.gap)) / across)));
  const widthOfNow = (id: DeviceId) => shapes.get(id)?.width ?? (specs.has(id) && opened.has(id) ? widthOf(id) + stretch * (panelColumns[id] ?? 1) : RACK.strip);

  // Create's rack: every device keeps its columns, all of them alike.
  const mainNow = useMemo(() => create ? mainPlaces(layer, assigning ?? sets, pins[layer.kind] ?? NO_PINS) : [], [create, layer, assigning, sets, pins]), meridian = layer.kind === 'meridian';
  const main: Column[] = mainNow.flatMap((places, i) => { const palette = i === 3 && !meridian && layer.kind !== 'image'; return places.length || palette ? [{ title: COLUMNS[i], places, palette }] : []; });
  const pictureOf = (id: DeviceId) => { const face = create ? faceOf(layer, id) : undefined, has = new Set(face ? deviceDefinitions(layer, id).map(d => d.key) : []); return face && face.keys.filter(key => has.has(key)).length * 2 >= face.keys.length ? face : undefined; };
  const waits = create && !meridian ? flowWaiting(waitingGroups(layer, 'src', new Set(keysIn(mainNow)))) : [];
  const parts = create ? effects.map(item => {
    const { one, two } = effectColumns(layer, item.id), amount = finishAmount(item)?.key, places = (keys: string[]) => keys.map(key => ({ keys: [key] }));
    return { item, columns: [{ title: '', places: places(one), amount: !!amount }, ...two.length ? [{ title: '', places: places(two) }] : []] as Column[], waiting: flowWaiting(waitingGroups(layer, item.id, new Set([...one, ...two, ...amount ? [amount] : []]))), face: pictureOf(item.id) };
  }) : [];
  const fits = railRoom({ width, dials: dialBox, main: main.length, effects: parts.map(p => ({ id: p.item.id, two: p.columns.length > 1, face: !!p.face })), open: [...recent, ...effects.map(e => e.id).filter(id => !recent.includes(id) && !folded.current.has(id))], face: !!pictureOf('src'), waiting: waits.length });
  const all = create && wideNow && ids.includes(wideNow) ? wideNow : null, mainWidth = RAIL.rail + main.length * fits.column;
  const allWidth = all === 'src' ? Math.max(RAIL.rail + fits.across, mainWidth + 170) : Math.max(RAIL.rail + fits.across - main.length * fits.column, RAIL.rail + RAIL.least);
  const railOpen = (id: DeviceId) => id === 'src' || (all ? all === id : fits.open.has(id));
  const railWidth = (id: DeviceId) => all === id ? allWidth : id === 'src' ? mainWidth + (all ? 0 : (fits.extra + Number(fits.face) + Number(fits.options)) * fits.column) : railOpen(id) ? RAIL.rail + (1 + Number(fits.two.has(id)) + Number(fits.faces.has(id))) * fits.column : RAIL.rail;
  const openNow = create ? [...fits.open].join() : '';
  useEffect(() => { if (openNow) root.current?.querySelector(`[data-device="${at}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [openNow]);
  // Main keeps still while dials are assigned, whatever is put on them.
  useEffect(() => { if (create) setAssigning(mapping !== null); return () => { if (create) setAssigning(false); }; }, [create, mapping !== null]);
  const [target, setTarget] = useState<string | null>(null), sound = useContext(SoundRows), motion = useContext(MotionRows);
  useEffect(() => setTarget(null), [mapping, played]);

  const nudge = (item: FinishEffect, by: -1 | 1) => { const list = effects.filter(canMove), to = list[list.indexOf(item) + by]; if (to && canMove(item)) act(l => moveFinishEffect(l, item.id, to.id, definitions)); };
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
      const edge = place < boxes.length ? boxes[place].left - RACK.gap / 2 : boxes.at(-1)!.right + RACK.gap / 2;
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
      if (create ? railOpen(item.id) : opened.has(item.id)) openUp(item.id); // in its new place it is not the one to fold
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
        setIncoming((place < boxes.length ? boxes[place].left - RACK.gap / 2 : boxOf(effects.at(-1)?.id ?? (ids.includes('src') ? 'src' : before.at(-1)!.id)).right + RACK.gap / 2) - rack.left);
        return true;
    };
    if (!chain || locked) return;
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
      const on = soloSwitch(layer, effects, definitions, item);
      act(l => setFinishEffectsOn(l, effects, definitions, on));
    },
    remove: () => { const next = ids[ids.indexOf(item.id) - 1]; if (root.current!.querySelector(`[data-device="${item.id}"]`)?.contains(document.activeElement)) refocus.current = next; act(l => removeFinishEffect(l, item, definitions)); if (at === item.id) selectDevice(next); },
    swap: () => { if (swapping === item.id) setSwapping(null); else { browseEffects(); setSwapping(item.id); } },
    vary: () => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); onStart(); mutedView(layer, item, edit).edit(l => varyFinishEffect(l, item, definitions, seed, d => readOnly?.(d) ?? false)); onEnd(); },
    reset: () => act(l => resetFinishEffect(l, item, definitions)),
  });
  const deviceMenu = (item: FinishEffect, x: number, y: number) => { const t = toolsOf(item), list = effects.filter(canMove), i = list.indexOf(item); setMenu({ x, y, label: item.label, entries: [
    { kind: 'item', label: 'Mute', shortcut: 'M', checked: isMuted(layer, item), onSelect: t.mute }, { kind: 'item', label: 'Solo', shortcut: 'S', checked: soloedOf(item), onSelect: t.solo },
    { kind: 'separator' }, { kind: 'item', label: 'Vary', onSelect: t.vary }, { kind: 'item', label: create ? 'Back to usual' : 'Reset', onSelect: t.reset }, { kind: 'item', label: 'Swap', onSelect: t.swap },
    { kind: 'separator' }, { kind: 'item', label: 'Move left', shortcut: '⌥←', disabled: i < 1, onSelect: () => nudge(item, -1) }, { kind: 'item', label: 'Move right', shortcut: '⌥→', disabled: i < 0 || i > list.length - 2, onSelect: () => nudge(item, 1) },
    { kind: 'separator' }, { kind: 'item', label: 'Copy', onSelect: () => copy([item]) }, paste,
    { kind: 'separator' }, { kind: 'item', label: 'Remove', shortcut: '⌫', danger: true, onSelect: t.remove }] }); };
  const sourceMenu = (x: number, y: number) => setMenu({ x, y, label: layer.name, entries: [{ kind: 'item', label: 'Vary', disabled: !onVary, onSelect: () => onVary?.() },
    { kind: 'item', label: 'Back to usual', onSelect: () => act(l => deviceDefinitions(l, 'src').reduce((to, d) => carried(to, 'src', d.key, usualOf(l, d.key)), l)) }] });
  const someOn = effects.some(e => finishEffectOn(layer, e, definitions)), muted = effects.filter(e => isMuted(layer, e));
  const rackMenu = (x: number, y: number) => setMenu({ x, y, label: 'Effects', entries: [
    { kind: 'item', label: 'Copy all', disabled: !effects.length, onSelect: () => copy(effects) }, paste,
    { kind: 'item', label: someOn ? 'Turn all off' : 'Turn all on', disabled: !someOn && !muted.length, onSelect: () => act(l => setFinishEffectsOn(l, someOn ? effects : muted, definitions, new Set(someOn ? [] : muted.map(e => e.id)))) },
    { kind: 'item', label: 'Usual order', disabled: !layer.order, onSelect: () => act(l => withOrder(l, [])) }, { kind: 'separator' },
    { kind: 'item', label: 'Remove all', danger: true, disabled: !effects.length, onSelect: () => act(l => effects.reduce((to, item) => removeFinishEffect(to, item, definitions), l)) }] });

  const soloedOf = (item: FinishEffect) => create ? solo?.effect === item.id : soloedNow(layer, effects, definitions, item);
  const compare = (on: boolean, onCompare: (on: boolean) => void) => ({ onPointerDown: (e: ReactPointerEvent) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); onCompare(true); } }, onPointerUp: () => onCompare(false), onPointerCancel: () => onCompare(false), onLostPointerCapture: () => onCompare(false), onBlur: () => onCompare(false),
    onKeyDown: (e: React.KeyboardEvent) => { if (on && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); onCompare(true); } }, onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); onCompare(false); } } });

  useEffect(() => () => onCompare?.(false), []);
  // Esc closes what is open over the rack, one thing a press.
  useEffect(() => {
    const close = editor && mapping === null ? onCloseEditor : mapping !== null ? () => setMapping(null) : swapping ? () => setSwapping(null) : wide ? () => setWide(null) : solo ? () => setSolo(null) : null;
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
    choose: (key: string) => { const now = dials[mapping] ?? []; if (create) { setTarget(key); if (now.some(t => t.key === key)) return; } const to = now.some(t => t.key === key) ? now.filter(t => t.key !== key) : ownDials ? [{ key }] : [...now, { key }]; keepDial(mapping, to, withDial(dials, mapping, to)); } };
  const common = (id: DeviceId) => ({ id, name: nameOf(id), sets, open: opened.has(id), wide: wideNow === id && opened.has(id), width: widthOfNow(id), columns: shapes.get(id)?.columns ?? 2, beside: !!shapes.get(id)?.beside, onCells: (groups: CellGroups) => setCells(now => JSON.stringify(now[id]) === JSON.stringify(groups) ? now : { ...now, [id]: groups }), selected: at === id, carried: carry?.id === id ? carry.by : null, pick: mapped === id ? pick : undefined, onStart, onEnd, animate, readOnly,
    onSelect: () => selectDevice(id), onName: () => { if (opened.has(id)) foldUp(id); else bringUp(id); },
    onWide: (on: boolean) => { setWide(on ? id : null); if (on) { setNeeds({ width: 900, extra: 0, of: '' }); openUp(id); } },
    // A device with more settings than fit across makes the rack taller, a row at a time, rather than scroll.
    // A wider device can need fewer columns, and so less width: for the same settings and room it only ever grows, or the two would chase each other for ever.
    onNeeds: (n: number, rows: number, shown: number) => setNeeds(now => { const extra = n > wideRoom + 2 && rows < 13 && now.extra < tallest ? now.extra + 1 : now.extra; const of = `${id} ${layer.kind} ${shown} ${room} ${extra}`; return of === now.of && n <= now.width + 2 ? now : { width: n, extra, of }; }) });

  // The open motion or sound link sits over its device, clear of the controls.
  const [editorAt, setEditorAt] = useState(12), editorFor = editor && deviceOfKey(layer, editor.key), editorOn = editorFor && (ids.includes(editorFor) ? editorFor : mainOf(ids));
  useLayoutEffect(() => {
    if (!editorOn) return;
    const rack = root.current!.getBoundingClientRect(), box = root.current!.querySelector(`[data-device="${editorOn}"]`)!.getBoundingClientRect();
    setEditorAt(Math.max(12, Math.min(box.left - rack.left, rack.width - 352)));
  }, [editorOn, opened.size, width, wideNow, create && layer]);

  const panel = (spec: PanelSpec) => <PanelDevice key={spec.id} spec={spec} open={opened.has(spec.id)} selected={at === spec.id} width={widthOfNow(spec.id)} columns={panelColumns[spec.id] ?? 1}
    onColumns={n => setPanelColumns(now => now[spec.id] === n ? now : { ...now, [spec.id]: n })} onSelect={() => selectDevice(spec.id)} onName={open => open ? foldUp(spec.id) : bringUp(spec.id)} />;

  const layover = <>{(carry || incoming !== null) && <i className="rk-slot-mark" style={{ left: carry?.slot ?? incoming! }} />}
    {editor && mapping === null && <section className="rk-panel rk-editor" style={{ left: editorAt } as CSSProperties} aria-label={editor.label}><header><strong>{editor.label}</strong><button type="button" className="rk-icon" aria-label="Close" title="Close" onClick={onCloseEditor}><Icon name="close" size={13} /></button></header>{editor.node}</section>}
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} />}</>;

  if (create) {
    const railed = (id: DeviceId) => ({ id, name: nameOf(id), layer, sets, open: railOpen(id), all: all === id, column: fits.column, width: railWidth(id), screen: width, selected: at === id, carried: carry?.id === id ? carry.by : null, pick: mapped === id ? pick : undefined, edit, onStart, onEnd, animate, readOnly,
      muted: false, soloed: false, dimmed: false, swapping: false, shown: 1, extra: 0, face: false,
      onSelect: () => selectDevice(id), onAll: (on: boolean) => { if (!on && mapping !== null) setMapping(null); setWide(on ? id : null); if (on && id !== 'src') openUp(id); }, onName: () => { if (id === 'src') { setWide(null); return; } if (railOpen(id)) foldUp(id); else bringUp(id); },
      onAssign: (key: string) => { const on = dialsOf(layer, id, sets), found = on.findIndex(dial => dial.some(t => t.key === key)), free = on.findIndex(dial => !dial.length), dial = found >= 0 ? found : mapped === id && mapping !== null ? mapping : free >= 0 ? free : 0; if (mapped === id && mapping === dial) { pick!.choose(key); return; } assignNext.current = key; selectDevice(id); setMapping(dial); } });
    const place = panels?.find(p => p.id === 'transform');
    return <SwatchPalette.Provider value={layer.palette}><section ref={root} className="rl-rack" aria-label="Devices" id="device-rack">
      {dialBox && played && <DialBox layer={layer} device={mapped} title={nameOf(mapped)} sets={sets} mapping={mapping} onMapping={setMapping} edit={edit} onStart={onStart} onEnd={onEnd} rail={{ target, now: key => sound?.link(key)?.on ? sound.value(key) : motion?.value?.(key) }} />}
      {source && <RailDevice {...railed('src')} columns={main} waiting={waits} shown={main.length} extra={fits.extra} besides={fits.options && !all} face={fits.face && !all} picture={pictureOf('src')} onMenu={sourceMenu}>{source}</RailDevice>}
      {parts.length > 0 && <div className={`rl-effects${fits.scrolls ? ' scrolls' : ''}`}>{parts.map(({ item, columns, waiting, face }) => { const muted = isMuted(layer, item), view = muted ? mutedView(layer, item, edit) : { layer, edit }, amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key);
        return <RailDevice key={item.id} {...railed(item.id)} effect={item} columns={columns} waiting={waiting} shown={1 + Number(fits.two.has(item.id))} face={fits.faces.has(item.id) && !all} picture={face} muted={muted} soloed={soloedOf(item)} dimmed={!!solo && solo.effect !== item.id} swapping={swapping === item.id} amount={amount && d ? { d, usual: amount.usual } : undefined} tools={toolsOf(item)}
          onGrab={canMove(item) && !locked ? e => grab(e, item) : undefined} onNudge={canMove(item) && !locked ? by => nudge(item, by) : undefined} onMenu={(x, y) => { selectDevice(item.id); deviceMenu(item, x, y); }}>
          <EffectSettings item={item} {...view} definitions={definitions} extra={extra} readOnly={readOnly} animate={animate} onStart={onStart} onEnd={onEnd} hasLayerBelow={hasLayerBelow} loopSeconds={loopSeconds} /></RailDevice>; })}</div>}
      {chain && <div className="rl-add">
        <button type="button" className="rk-new" disabled={locked} aria-label="Effect" title="Pick an effect in the library" onClick={() => { setSwapping(null); browseEffects(); }}><Icon name="plus" size={16} /></button>
        {onCompare && <button type="button" aria-label="Hold to compare without effects" title="Hold to see it without effects" disabled={!effects.length} {...compare(true, onCompare)}><Icon name="eye" size={15} /></button>}
        <button type="button" aria-label="Effects menu" aria-haspopup="menu" title="Turn off, copy, paste, usual order, remove" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); rackMenu(box.left, box.top - 4); }}><Icon name="more" size={15} /></button>
      </div>}
      {panels && <RailDevice {...railed('layer')} columns={[{ title: place?.label ?? 'Transform', places: LAYER_SETTINGS.map(d => ({ keys: [d.key] })) }]} waiting={[]} optionsOn={panels.some(p => p.on && p.id !== 'transform')} onMenu={(x, y) => setMenu({ x, y, label: 'Layer', entries: layerMenu })}>
        {panels.filter(p => p !== place).map(panel => <div className="rl-part" key={panel.id}><h4>{panel.label}</h4>{panel.content}</div>)}</RailDevice>}
      {layover}
    </section></SwatchPalette.Provider>;
  }

  return <SwatchPalette.Provider value={layer.palette}><section ref={root} className="rk-rack" style={{ '--rk-more': `${wideNow ? needs.extra * 26 : 0}px` } as CSSProperties} aria-label="Devices" id="device-rack">
    {boxShown && <DialBox layer={layer} device={mapped} plain={specs.get(mapped)} title={nameOf(mapped)} sets={sets} mapping={mapping} onMapping={setMapping} edit={edit} onStart={onStart} onEnd={onEnd} />}
    <div className="rk-row" style={{ scrollPaddingRight: RACK.add + (panels ? widthOfNow('layer') : 0) + 2 * RACK.gap }}>
      {before.map(panel)}
      {source && <Device {...common('src')} layer={layer} edit={edit} muted={false} soloed={false} dimmed={false} swapping={false}>{layer.kind === 'meridian' && wideNow !== 'src' ? <SettingCells {...{ layer, definitions, edit, animate, onStart, onEnd }} /> : source}</Device>}
      {effects.map(item => { const muted = isMuted(layer, item), view = muted ? mutedView(layer, item, edit) : { layer, edit }, amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key);
        return <Device key={item.id} {...common(item.id)} layer={layer} edit={edit} effect={item} muted={muted} soloed={soloedOf(item)} soloTitle={create ? undefined : 'See it alone, on the projector too · again to bring the others back'} dimmed={!!solo && solo.effect !== item.id} swapping={swapping === item.id} amount={amount && d ? { d, usual: amount.usual } : undefined} tools={toolsOf(item)}
          onGrab={canMove(item) && !locked ? e => grab(e, item) : undefined} onNudge={canMove(item) && !locked ? by => nudge(item, by) : undefined} onMenu={(x, y) => { selectDevice(item.id); deviceMenu(item, x, y); }}>
          <EffectSettings item={item} {...view} definitions={definitions} extra={extra} readOnly={readOnly} animate={animate} onStart={onStart} onEnd={onEnd} hasLayerBelow={hasLayerBelow} loopSeconds={loopSeconds} /></Device>; })}
      {chain && <div className="rk-plus" style={{ width: RACK.add, right: panels ? widthOfNow('layer') + RACK.gap : 0 }}>
        <button type="button" className="rk-new" disabled={locked} title="Pick an effect in the library" onClick={() => { setSwapping(null); browseEffects(); }}><span aria-hidden="true">+</span>Effect</button>
        {onCompare && <button type="button" className="rk-icon" aria-label="Hold to compare without effects" title="Hold to see it without effects" disabled={!effects.length} {...compare(true, onCompare)}><Icon name="eye" size={15} /></button>}
        <button type="button" className="rk-icon" aria-label="Effects menu" aria-haspopup="menu" title="Turn off, copy, paste, usual order, remove" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); rackMenu(box.left, box.top - 4); }}><Icon name="more" size={15} /></button>
      </div>}
      {after.map(panel)}
          </div>
    {mapping !== null && !ownDials && <DialMap layer={layer} device={mapped} title={nameOf(mapped)} sets={sets} dial={mapping} onDone={() => setMapping(null)} />}
    {layover}
  </section></SwatchPalette.Provider>;
}
