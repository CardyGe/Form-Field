/**
 * Create's rack, along the foot of the window: the selected device's dials, then the instrument, its effects in the order
 * they work, and the layer. Every one of them fits side by side: what there is no room for folds to a strip that still has
 * its mute, its amount and its name.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { withOrder } from '../../core/effect-order';
import { LAYER_SETTINGS, deviceOfKey, dialsOf, effectOf, setName, type DeviceId } from '../../rack/dials';
import { rackEffects } from '../../rack/knobs';
import { flowGroups } from '../../rack/groups';
import { RACK, dropPlace, fillRoom, fitOpen, openWidth } from '../../rack/layout';
import type { Layer, ParameterDefinition } from '../../shared/types';
import { browseEffects, copiedEffects, setRackDrop, setCopiedEffects, setSwapping, useSwapping } from '../effects-store';
import { EffectSettings } from '../EffectSettings';
import { canMove, placeFinishEffect, copyFinishEffects, finishAmount, isMuted, moveFinishEffect, muteFinishEffect, pasteFinishEffects, removeFinishEffect, setFinishEffectsOn, resetFinishEffect, toggleFinishEffect, finishEffectOn, varyFinishEffect, type FinishEffect } from '../finish-rack';
import { faceOf } from './device-look';
import type { FinishPanel } from '../FinishControls';
import { Icon, Parameter, SwatchPalette } from '../LayerControls';
import MapMenu, { type MenuEntry } from '../MapMenu';
import { Device, type CellGroups, type DeviceTools } from './Device';
import { DialBox, DialMap } from './DialBox';
import { selectDevice, setDials, setSolo, useRack, withDial } from './rack-store';

export interface DeviceRackProps {
  layer: Layer; definitions: ParameterDefinition[]; loopSeconds: number; hasLayerBelow: boolean;
  edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void; animate(key: string): void;
  /** The instrument's own settings. */ source: ReactNode;
  /** Create's settings of the layer: what it moves, transform, mask, output, background. */ panels: FinishPanel[]; layerTools: ReactNode;
  /** The motion or sound link that is open, in a panel over its device. */ editor: { key: string; label: string; node: ReactNode } | null; onCloseEditor(): void;
  onCompare(on: boolean): void;
  /** Counts up when the library asks for an effect to be shown. */ show: { id: string; at: number } | null;
}

const OPACITY: ParameterDefinition = LAYER_SETTINGS[0];

/** Plain cells for settings, for an instrument whose own panel is too large to fold small. */
function SettingCells({ layer, definitions, edit, animate, onStart, onEnd }: Pick<DeviceRackProps, 'layer' | 'definitions' | 'edit' | 'animate' | 'onStart' | 'onEnd'>) {
  return <>{definitions.map(d => <Parameter key={d.key} definition={d} value={layer.params[d.key] ?? d.default} animated={!!layer.modulations[d.key]} onChange={n => edit(l => ({ ...l, params: { ...l.params, [d.key]: n } }))} onAnimate={() => animate(d.key)} onStart={onStart} onEnd={onEnd} />)}</>;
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

export function DeviceRack({ layer, definitions, loopSeconds, hasLayerBelow, edit, onStart, onEnd, animate, source, panels, layerTools, editor, onCloseEditor, onCompare, show }: DeviceRackProps) {
  const { device, solo, sets } = useRack(), swapping = useSwapping();
  const effects = useMemo(() => rackEffects(layer, definitions, sets), [layer, definitions, sets]);
  const ids: DeviceId[] = ['src', ...effects.map(e => e.id), 'layer'], at = ids.includes(device) ? device : 'src';
  const [recent, setRecent] = useState<DeviceId[]>(['src', 'layer']), [wide, setWide] = useState<DeviceId | null>(null), [needs, setNeeds] = useState({ width: 900, extra: 0, of: '' });
  const [mapping, setMapping] = useState<number | null>(null), [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null);
  const root = useRef<HTMLElement>(null), [width, setWidth] = useState(() => window.innerWidth);
  useLayoutEffect(() => { const el = root.current!, seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect(); }, []);

  /** The groups of settings each open device has to show. */
  const [cells, setCells] = useState<Record<DeviceId, CellGroups>>({}), columnsOf = (id: DeviceId, rows: number) => cells[id] ? flowGroups(cells[id].sizes, rows, cells[id].titled).columns : 0;

  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const openUp = (id: DeviceId) => setRecent(now => [id, ...now.filter(x => x !== id)]);
  const nameOf = (id: DeviceId) => id === 'src' ? layer.name : effectOf(id)?.label ?? 'Layer';
  // Another layer brings its own devices: nothing half done on the last one is carried over.
  useEffect(() => { setMapping(null); setWide(null); setSwapping(null); setRecent(['src', ...effects.map(e => e.id), 'layer']); setCells({}); }, [layer.id]);
  useEffect(() => { if (wide && !ids.includes(wide)) setWide(null); if (solo && (solo.layer !== layer.id || !ids.includes(solo.effect))) setSolo(null); if (swapping && !ids.includes(swapping)) setSwapping(null); });
  useEffect(() => { if (show) { openUp(show.id); selectDevice(show.id); setWide(null); } }, [show]);
  useEffect(() => { setMapping(now => now === null ? null : 0); }, [at]);
  useEffect(() => { root.current?.querySelector(`[data-device="${at}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [at]);

  // Mapping opens the device's every setting: any of them can go on the dial.
  const wideNow = mapping !== null ? at : wide, boxShown = !wideNow || mapping !== null || width >= 1300;
  const room = width - (boxShown ? RACK.box + RACK.gap : 0) - RACK.add;
  // A short window keeps its picture.
  const tallest = Math.max(0, Math.min(6, Math.floor((window.innerHeight - 640) / 40)));
  const others = (ids.length - 1) * (RACK.strip + RACK.gap), wideWidth = Math.max(RACK.open, Math.min(needs.width, room - others - RACK.gap)), wideRoom = room - others - RACK.gap;
  const faced = (id: DeviceId) => !!faceOf(layer, id);
  const widthOf = (id: DeviceId) => id === wideNow ? wideWidth : openWidth(id, layer.kind, columnsOf(id, RACK.effect), faced(id));
  const opened = new Set(fitOpen(ids, [...wideNow ? [wideNow] : [], ...recent], room, widthOf));

  const shapes = fillRoom(ids.filter(id => opened.has(id)), room - (ids.length - opened.size) * (RACK.strip + RACK.gap), widthOf, columnsOf, faced, opened.size > 1 ? wideNow : null, layer.kind === 'meridian');
  const widthOfNow = (id: DeviceId) => shapes.get(id)?.width ?? RACK.strip;

  const nudge = (item: FinishEffect, by: -1 | 1) => { const list = effects.filter(canMove), to = list[list.indexOf(item) + by]; if (to && canMove(item)) act(l => moveFinishEffect(l, item.id, to.id, definitions)); };
  const [carry, setCarry] = useState<{ id: DeviceId; by: number; slot: number } | null>(null), stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), [layer.id]);
  /** Carrying a device by its name past the others. Nothing moves until it is let go, and Esc lets go of it where it was. */
  const grab = (e: ReactPointerEvent, item: FinishEffect) => {
    if (e.button !== 0 || !canMove(item)) return;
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
        setIncoming((place < boxes.length ? boxes[place].left - RACK.gap / 2 : boxOf(effects.at(-1)?.id ?? 'src').right + RACK.gap / 2) - rack.left);
        return true;
    };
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
    mute: () => act(l => isMuted(l, item) || finishEffectOn(l, item, definitions) ? toggleFinishEffect(l, item, definitions) : muteFinishEffect(l, item, definitions)),
    solo: () => setSolo(solo?.effect === item.id ? null : { layer: layer.id, effect: item.id }),
    remove: () => { const next = ids[ids.indexOf(item.id) - 1]; if (root.current!.querySelector(`[data-device="${item.id}"]`)?.contains(document.activeElement)) refocus.current = next; act(l => removeFinishEffect(l, item, definitions)); if (at === item.id) selectDevice(next); },
    swap: () => { if (swapping === item.id) setSwapping(null); else { browseEffects(); setSwapping(item.id); } },
    vary: () => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); onStart(); mutedView(layer, item, edit).edit(l => varyFinishEffect(l, item, definitions, seed)); onEnd(); },
    reset: () => act(l => resetFinishEffect(l, item, definitions)),
  });
  const deviceMenu = (item: FinishEffect, x: number, y: number) => { const t = toolsOf(item), list = effects.filter(canMove), i = list.indexOf(item); setMenu({ x, y, label: item.label, entries: [
    { kind: 'item', label: 'Mute', shortcut: 'M', checked: isMuted(layer, item), onSelect: t.mute }, { kind: 'item', label: 'Solo', shortcut: 'S', checked: solo?.effect === item.id, onSelect: t.solo },
    { kind: 'separator' }, { kind: 'item', label: 'Vary', onSelect: t.vary }, { kind: 'item', label: 'Reset', onSelect: t.reset }, { kind: 'item', label: 'Swap', onSelect: t.swap },
    { kind: 'separator' }, { kind: 'item', label: 'Move left', shortcut: '⌥←', disabled: i < 1, onSelect: () => nudge(item, -1) }, { kind: 'item', label: 'Move right', shortcut: '⌥→', disabled: i < 0 || i > list.length - 2, onSelect: () => nudge(item, 1) },
    { kind: 'separator' }, { kind: 'item', label: 'Copy', onSelect: () => copy([item]) }, paste,
    { kind: 'separator' }, { kind: 'item', label: 'Remove', shortcut: '⌫', danger: true, onSelect: t.remove }] }); };
  const someOn = effects.some(e => finishEffectOn(layer, e, definitions)), muted = effects.filter(e => isMuted(layer, e));
  const rackMenu = (x: number, y: number) => setMenu({ x, y, label: 'Effects', entries: [
    { kind: 'item', label: 'Copy all', disabled: !effects.length, onSelect: () => copy(effects) }, paste,
    { kind: 'item', label: someOn ? 'Turn all off' : 'Turn all on', disabled: !someOn && !muted.length, onSelect: () => act(l => setFinishEffectsOn(l, someOn ? effects : muted, definitions, new Set(someOn ? [] : muted.map(e => e.id)))) },
    { kind: 'item', label: 'Usual order', disabled: !layer.order, onSelect: () => act(l => withOrder(l, [])) }, { kind: 'separator' },
    { kind: 'item', label: 'Remove all', danger: true, disabled: !effects.length, onSelect: () => act(l => effects.reduce((to, item) => removeFinishEffect(to, item, definitions), l)) }] });

  const compare = (on: boolean) => ({ onPointerDown: (e: ReactPointerEvent) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); onCompare(true); } }, onPointerUp: () => onCompare(false), onPointerCancel: () => onCompare(false), onLostPointerCapture: () => onCompare(false), onBlur: () => onCompare(false),
    onKeyDown: (e: React.KeyboardEvent) => { if (on && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); onCompare(true); } }, onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); onCompare(false); } } });

  useEffect(() => () => onCompare(false), []);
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

  const dials = dialsOf(layer, at, sets);
  const pick = mapping === null ? undefined : { now: mapping, dialOf: (key: string) => { const i = dials.findIndex(dial => dial.some(t => t.key === key)); return i < 0 ? null : i; },
    choose: (key: string) => { const now = dials[mapping] ?? []; setDials(setName(layer, at), withDial(dials, mapping, now.some(t => t.key === key) ? now.filter(t => t.key !== key) : [...now, { key }])); } };
  const common = (id: DeviceId) => ({ id, name: nameOf(id), sets, open: opened.has(id), wide: wideNow === id && opened.has(id), width: widthOfNow(id), columns: shapes.get(id)?.columns ?? 2, beside: !!shapes.get(id)?.beside, onCells: (groups: CellGroups) => setCells(now => JSON.stringify(now[id]) === JSON.stringify(groups) ? now : { ...now, [id]: groups }), selected: at === id, carried: carry?.id === id ? carry.by : null, pick: at === id ? pick : undefined, onStart, onEnd, animate,
    onSelect: () => selectDevice(id), onName: () => { if (opened.has(id)) { setRecent(now => now.filter(x => x !== id)); if (wide === id) setWide(null); } else openUp(id); },
    onWide: (on: boolean) => { setWide(on ? id : null); if (on) { setNeeds({ width: 900, extra: 0, of: '' }); openUp(id); } },
    // A device with more settings than fit across makes the rack taller, a row at a time, rather than scroll.
    // A wider device can need fewer columns, and so less width: for the same settings and room it only ever grows, or the two would chase each other for ever.
    onNeeds: (n: number, rows: number, shown: number) => setNeeds(now => { const extra = n > wideRoom + 2 && rows < 13 && now.extra < tallest ? now.extra + 1 : now.extra; const of = `${id} ${layer.kind} ${shown} ${room} ${extra}`; return of === now.of && n <= now.width + 2 ? now : { width: n, extra, of }; }) });

  // The open motion or sound link sits over its device, clear of the controls.
  const [editorAt, setEditorAt] = useState(12), editorFor = editor && deviceOfKey(layer, editor.key), editorOn = editorFor && (ids.includes(editorFor) ? editorFor : 'src');
  useLayoutEffect(() => {
    if (!editorOn) return;
    const rack = root.current!.getBoundingClientRect(), box = root.current!.querySelector(`[data-device="${editorOn}"]`)!.getBoundingClientRect();
    setEditorAt(Math.max(12, Math.min(box.left - rack.left, rack.width - 352)));
  }, [editorOn, opened.size, width, wideNow]);

  return <SwatchPalette.Provider value={layer.palette}><section ref={root} className="rk-rack" style={{ '--rk-more': `${wideNow ? needs.extra * 26 : 0}px` } as CSSProperties} aria-label="Devices" id="device-rack">
    {boxShown && <DialBox layer={layer} device={at} title={nameOf(at)} sets={sets} mapping={mapping} onMapping={setMapping} edit={edit} onStart={onStart} onEnd={onEnd} />}
    <div className="rk-row" style={{ scrollPaddingRight: RACK.add + widthOfNow('layer') + 2 * RACK.gap }}>
      <Device {...common('src')} layer={layer} edit={edit} muted={false} soloed={false} dimmed={false} swapping={false}>{layer.kind === 'meridian' && wideNow !== 'src' ? <SettingCells {...{ layer, definitions, edit, animate, onStart, onEnd }} /> : source}</Device>
      {effects.map(item => { const muted = isMuted(layer, item), view = muted ? mutedView(layer, item, edit) : { layer, edit }, amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key);
        return <Device key={item.id} {...common(item.id)} layer={layer} edit={edit} effect={item} muted={muted} soloed={solo?.effect === item.id} dimmed={!!solo && solo.effect !== item.id} swapping={swapping === item.id} amount={amount && d ? { d, usual: amount.usual } : undefined} tools={toolsOf(item)}
          onGrab={canMove(item) ? e => grab(e, item) : undefined} onNudge={canMove(item) ? by => nudge(item, by) : undefined} onMenu={(x, y) => { selectDevice(item.id); deviceMenu(item, x, y); }}>
          <EffectSettings item={item} {...view} definitions={definitions} animate={animate} onStart={onStart} onEnd={onEnd} hasLayerBelow={hasLayerBelow} loopSeconds={loopSeconds} /></Device>; })}
      <div className="rk-plus" style={{ width: RACK.add, right: widthOfNow('layer') + RACK.gap }}>
        <button type="button" className="rk-new" title="Pick an effect in the library" onClick={() => { setSwapping(null); browseEffects(); }}><span aria-hidden="true">+</span>Effect</button>
        <button type="button" className="rk-icon" aria-label="Hold to compare without effects" title="Hold to see it without effects" disabled={!effects.length} {...compare(true)}><Icon name="eye" size={15} /></button>
        <button type="button" className="rk-icon" aria-label="Effects menu" aria-haspopup="menu" title="Turn off, copy, paste, usual order, remove" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); rackMenu(box.left, box.top - 4); }}><Icon name="more" size={15} /></button>
      </div>
      <Device {...common('layer')} layer={layer} edit={edit} muted={false} soloed={false} dimmed={false} swapping={false} amount={{ d: OPACITY, usual: 1 }} more={opened.has('layer') ? layerTools : undefined}>{panels.map(panel => <div className="rk-group" key={panel.id}><h4 className="cell-head">{panel.label}</h4>{panel.content}</div>)}</Device>
    </div>
    {(carry || incoming !== null) && <i className="rk-slot-mark" style={{ left: carry?.slot ?? incoming! }} />}
    {mapping !== null && <DialMap layer={layer} device={at} title={nameOf(at)} sets={sets} dial={mapping} onDone={() => setMapping(null)} />}
    {editor && mapping === null && <section className="rk-panel rk-editor" style={{ left: editorAt } as CSSProperties} aria-label={editor.label}><header><strong>{editor.label}</strong><button type="button" className="rk-icon" aria-label="Close" title="Close" onClick={onCloseEditor}><Icon name="close" size={13} /></button></header>{editor.node}</section>}
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} />}
  </section></SwatchPalette.Provider>;
}
