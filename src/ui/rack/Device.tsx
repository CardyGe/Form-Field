import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { definitionOf, deviceDefinitions, deviceOfKey, dialsOf, readSetting, readyDials, shortName, writeSetting, type DeviceId, type DialSets } from '../../rack/dials';
import { nextDials } from '../../rack/knobs';
import { aliasName, flowGroups, groupsOf, keyOf, nameIn, type Spot } from '../../rack/groups';
import { RACK } from '../../rack/layout';
import { tuckedAway } from '../../rack/main-settings';
import { moves } from '../../react/links';
import { readParameterDefinitions } from '../../core/project';
import type { Layer, ParameterDefinition } from '../../shared/types';
import { finishAmount, type FinishEffect } from '../finish-rack';
import { usualOf } from '../../rack/usual';
import { Icon, Parameter, RackCells, Slider, Usual, choiceKeys } from '../LayerControls';
import { accentOf, faceOf } from './device-look';
import { FaceView } from './FaceView';

export interface CellGroups { titled: boolean; sizes: number[][] }
export interface DeviceTools { mute(): void; solo(): void; remove(): void; swap(): void; vary(): void; reset(): void }
export interface DeviceProps {
  id: DeviceId; name: string; layer: Layer; sets: DialSets; effect?: FinishEffect;
  open: boolean; wide: boolean; width: number; /** Columns its settings run in, and whether its display stands beside them. */ columns: number; beside: boolean; /** Its groups, each as the rows its settings take. */ onCells(groups: CellGroups): void; selected: boolean; muted: boolean; soloed: boolean; dimmed: boolean; swapping: boolean;
  /** How far it is being carried, or null. */ carried: number | null;
  /** Its settings as Create draws them, laid out here as cells. */ children: ReactNode;
  /** The amount at the top: an effect's own, or the layer's opacity. */ amount?: { d: ParameterDefinition; usual: number };
  pick?: { now: number; dialOf(key: string): number | null; choose(key: string): void };
  tools?: DeviceTools; more?: ReactNode;
  edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void; animate?(key: string): void; /** What Solo does here. */ soloTitle?: string; readOnly?(d: ParameterDefinition): boolean;
  onSelect(): void; onName(): void; onWide(wide: boolean): void; /** How wide every setting would run in the rows there are now. */ onNeeds(width: number, rows: number, shown: number): void;
  onGrab?(e: PointerEvent): void; onNudge?(by: -1 | 1): void; onMenu?(x: number, y: number): void;
}

const definitionsOf = (kind: Layer['kind'], effect?: FinishEffect) => effect ? readParameterDefinitions(kind).filter(d => effect.keys.includes(d.key) && finishAmount(effect)?.key !== d.key) : [];
const CELLS = '.parameter, .stacked-label, .checkbox-row, .sort-switch, .background-color';
/** The group of the notes, which has no name to show. */
const NOTES = ' ';
/** A row of settings and the gap under it, as rack.css has them. */
const ROW = 26, GAP = 2, /** A column when every setting shows, with the gap beside it. */ COLUMN = 152;
/** What stands in the grid: the wrappers around the settings are not there as boxes, and the groups' names are placed on their own. */
const itemsOf = (box: HTMLElement): HTMLElement[] => [...box.children].flatMap(child => { const display = child instanceof HTMLElement && !child.matches('.rk-head') ? getComputedStyle(child).display : 'none'; return display === 'none' ? [] : display === 'contents' ? itemsOf(child as HTMLElement) : [child as HTMLElement]; });
const textual = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches('input:not([type=range], [type=checkbox], [type=color]), select, textarea') || t.isContentEditable);

export function Device(props: DeviceProps) {
  const { id, name, layer, sets, effect, open, wide, width, columns, beside, onCells, selected, muted, soloed, dimmed, swapping, carried, children, amount, pick, tools, more, edit, onStart, onEnd, animate, soloTitle = 'See it alone, on this screen only', readOnly, onSelect, onName, onWide, onNeeds, onGrab, onNudge, onMenu } = props;
  const body = useRef<HTMLDivElement>(null), laid = useRef<unknown[]>([]), [hidden, setHidden] = useState(0), [heads, setHeads] = useState<{ /** Columns in use. */ across: number; list: (Spot & { title: string; span: number })[] }>({ across: 2, list: [] }), [all, setAll] = useState(false);
  // Another instrument opens on its main settings.
  useEffect(() => setAll(false), [layer.id, layer.kind]);
  const face = faceOf(layer, id), wasSelected = useRef(false);
  const every = deviceDefinitions(layer, id).filter(d => d.key !== amount?.d.key);
  /** Meridian's own panel is too large to fold: small, it shows what is on the dials, then what the MIDImix's middle row has. */
  const dialled = useMemo(() => new Set([...dialsOf(layer, id, sets), ...nextDials(layer, id, sets)].flat().map(t => t.key)), [layer.kind, layer.macros?.pins, id, sets]);
  /** What the device's dials are as shipped leads its group, and its group the rest. Not what they are now: nothing moves while a dial is being mapped. */
  const order = useMemo(() => {
    const own = new Set(face?.keys), first = readyDials({ ...layer, macros: undefined }, id).flat().map(t => t.key);
    return new Map(first.sort((a, b) => Number(own.has(a)) - Number(own.has(b))).map((key, i) => [key, i]));
  }, [layer.kind, id, face]);
  const tucked = useMemo(() => id === 'src' && layer.kind !== 'meridian' ? tuckedAway(layer.kind) : null, [id, layer.kind]);
  const before = useRef<{ layer: Layer; keys: ReadonlySet<string> } | null>(null);
  const main = useMemo(() => {
    if (!tucked?.size) return null;
    const last = before.current, dialled = new Set([...dialsOf(layer, id, sets), ...nextDials(layer, id, sets)].flat().map(t => t.key));
    // One setting changed is a hand on it: what is here stays, so dragging one back to its usual value does not take it away.
    const held = last?.layer.id === layer.id && last.layer.kind === layer.kind && every.filter(d => last.layer.params[d.key] !== layer.params[d.key]).length < 2 ? last.keys : null;
    return new Set(every.filter(d => held?.has(d.key) || !tucked.has(d.key) || dialled.has(d.key) || moves(layer, d.key) || (layer.params[d.key] ?? d.default) !== d.default).map(d => d.key));
  }, [layer, tucked, sets]);
  useEffect(() => { before.current = main && { layer, keys: main }; }, [layer, main]);
  /** Every setting it can have, so a choice that brings some up has its place too. */
  const listed = useMemo(() => id === 'src' ? readParameterDefinitions(layer.kind).filter(d => deviceOfKey(layer, d.key) === 'src') : definitionsOf(layer.kind, effect), [layer.kind, id, effect]), keyFor = (label: string) => keyOf(label, every) ?? keyOf(label, listed);
  const lead = useMemo(() => groupsOf(layer, id, listed)[0]?.title ?? '', [layer.kind, id, listed]);
  /** The menu that says what is drawn stands first in its group; after it what the dials have. */
  const groups = useMemo(() => {
    const place = (keys: string[]) => Math.min(...keys.map(key => order.get(key) ?? 90));
    return groupsOf(layer, id, listed).map(g => { const lead = choiceKeys.includes(g.keys[0]) ? g.keys[0] : ''; return { ...g, keys: [...g.keys].sort((a, b) => Number(b === lead) - Number(a === lead) || place([a]) - place([b])) }; }).sort((a, b) => place(a.keys) - place(b.keys));
  }, [layer.kind, id, listed, order]);
  /** Meridian unfolded is its own panel, set in columns by rack.css. */
  const meridian = id === 'src' && layer.kind === 'meridian', ownPanel = wide && meridian;
  const usual = (key: string) => definitionOf(layer, key) && usualOf(layer, key);
  const cells = useMemo(() => ({ scope: `rk-${id}-`, only: !wide ? layer.kind === 'meridian' && id === 'src' ? dialled : main : all || pick ? null : main, pick, name: (label: string, key = keyFor(label)) => {
    const group = !ownPanel && groups.find(g => g.keys.includes(key!));
    return group ? aliasName(label) ?? nameIn(group.title, label, id) : shortName(label, id);
  } }), [id, layer.kind, wide, all, main, dialled, pick, groups]);

  // What does not fit is out of the way of Tab too, and counted on the + button.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !open) return;
    const fit = () => {
      const grid = el.querySelector<HTMLElement>('.rk-cells')!, box = grid.getBoundingClientRect();
      if (ownPanel) {
        let right = 0;
        const list = grid.querySelectorAll<HTMLElement>(CELLS);
        for (const cell of list) { cell.inert = false; right = Math.max(right, cell.getBoundingClientRect().right); }
        // Columns stretch to fill a wider device, so count them and ask for each at its least width and the gap of 12, as rack.css has them.
        const least = 180, pitch = (box.width - 4) / Math.max(1, Math.floor((box.width - 4) / least)), columns = Math.max(1, Math.ceil((right - box.left + grid.scrollLeft - 8) / pitch - .05));
        onNeeds(columns * least + 5, Math.max(1, Math.floor(box.height / ROW)), list.length);
        return;
      }
      // A drag draws the device many times a second: it is laid out again only when what is in it, or the room, has changed.
      const inside = [...grid.querySelectorAll<HTMLElement>('*:not(option, .rk-head)')], now = [groups, id, wide, columns, heads.across, box.width, box.height, every.length, [...grid.querySelectorAll('p')].map(p => p.textContent).join(), ...inside];
      if (now.length === laid.current.length && now.every((x, i) => x === laid.current[i])) return;
      laid.current = now;
      // Each thing in its group, each group in its place. What is no setting, a note or a button, goes with the setting before it.
      for (const cell of grid.querySelectorAll('[data-away]')) cell.removeAttribute('data-away');
      const sorted = new Map<string, { cell: HTMLElement; rank: number; rows: number }[]>(groups.map(g => [g.title, []])), rank = new Map(groups.flatMap(g => g.keys).map((key, i) => [key, i]));
      let last = { title: lead, rank: -1 };
      const items = itemsOf(grid);
      for (const cell of items) {
        const label = cell.dataset.label ?? [...cell.childNodes].find(n => n.textContent?.trim())?.textContent?.trim() ?? '', key = cell.dataset.key ?? keyFor(label);
        // A note comes and goes with a slider, so it stands after everything and pushes nothing along.
        const note = cell.matches('p');
        const panel = id === 'layer' ? cell.closest('.rk-group')?.querySelector('h4')?.textContent ?? '' : null;
        if (panel !== null) last = { title: panel, rank: 0 };
        else if (cell.matches('.palette-editor, .palette-choice')) last = { title: 'Colour', rank: -1 };
        else if (cell.matches('.seed-row')) last = { title: lead, rank: 999 };
        else if (key && rank.has(key)) last = { title: groups.find(g => g.keys.includes(key))!.title, rank: rank.get(key)! };
        const title = note ? NOTES : last.title;
        sorted.set(title, [...sorted.get(title) ?? [], { cell, rank: last.rank, rows: Math.max(1, Math.ceil((cell.getBoundingClientRect().height + GAP) / ROW - .05)) }]);
      }
      const filled = [...sorted].filter(([, list]) => list.length).sort(([a], [b]) => Number(a === NOTES) - Number(b === NOTES)), titled = filled.some(([title]) => title && title !== NOTES), rows = Math.max(1, Math.floor((box.height + GAP) / ROW));
      for (const [, list] of filled) list.sort((a, b) => a.rank - b.rank);
      const sizes = filled.map(([, list]) => list.map(item => item.rows)), flow = flowGroups(sizes, rows, titled), across = wide ? flow.columns : columns;
      let shown = 0, away = 0;
      filled.forEach(([, list], g) => list.forEach(({ cell, rows }, i) => {
        const { col, row } = flow.spots[g][i], out = col >= across;
        cell.style.gridArea = `${row + 1} / ${col + 1} / span ${rows}`; cell.toggleAttribute('data-away', out); cell.inert = out;
        if (out) away++; else if (cell.matches(CELLS)) shown++;
      }));
      const next = { across, list: titled ? filled.map(([title], g) => ({ title, ...flow.heads[g] })).filter(h => h.col < across).map(h => ({ ...h, span: Math.min(h.span, across - h.col) })) : [] };
      setHeads(now => JSON.stringify(now) === JSON.stringify(next) ? now : next);
      if (wide) { onNeeds(across * COLUMN + 10, rows, items.length); return; }
      onCells({ titled, sizes: sizes.filter((_, g) => filled[g][0] !== NOTES) });
      setHidden(id === 'layer' ? away : Math.max(0, every.length - shown));
    };
    fit();
    const seen = new ResizeObserver(fit); seen.observe(el);
    return () => seen.disconnect();
  });

  const keys = (e: KeyboardEvent) => {
    if (!tools || textual(e.target) || e.metaKey || e.ctrlKey) return;
    // Delete only from the device's name: on a slider it is too easy to mean something else. Meridian plays on the letters.
    const named = e.target instanceof HTMLElement && e.target.matches('.rk-name'), lettersFree = layer.kind !== 'meridian';
    const by = e.altKey ? ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : 0 : 0;
    const run = by ? () => onNudge?.(by as -1 | 1) : e.altKey ? null : ['Delete', 'Backspace'].includes(e.key) ? named ? tools.remove : null : lettersFree && e.key === 'm' ? tools.mute : lettersFree && e.key === 's' ? tools.solo : null;
    if (!run) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat || by) run();
  };
  const accent = accentOf(layer, id), value = amount ? readSetting(layer, id, amount.d.key) : 0, moving = !!amount && moves(layer, amount.d.key),
    // A link that adds to the amount leaves it the operator's to set; a movement, or a link that is the amount, does not.
    held = !!amount && (!!layer.modulations[amount.d.key] || !!layer.links?.some(l => l.on && l.target === amount.d.key && l.mode === 'control'));
  // The amount reads as a share, as its strip and its dial do; a linked one keeps its own units, which the link's mark is drawn in.
  const share = !!amount && !moving && amount.d.max !== 100 ? { ...amount.d, min: amount.d.min / amount.d.max * 100, max: 100, step: 1, default: amount.d.default / amount.d.max * 100 } : null;
  const setAmount = (n: number) => edit(l => writeSetting(l, id, amount!.d.key, n));
  const pressed = useRef(0);
  const switches = tools && <span className="rk-ms"><button type="button" aria-pressed={muted} aria-label={`Mute ${name}`} title="Mute, keeping the settings · M" onClick={tools.mute}>M</button><button type="button" className="solo" aria-pressed={soloed} aria-label={`Solo ${name}`} title={`${soloTitle} · S`} onClick={tools.solo}>S</button></span>;
  const label = <button type="button" className="rk-name" aria-expanded={open} title={[name, effect?.description, onGrab ? 'Drag to change the order' : ''].filter(Boolean).join(' · ')} aria-keyshortcuts={onNudge ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
    onPointerDown={onGrab} onClick={e => { if (!open || e.detail === 0 || wasSelected.current) onName(); }}><span>{name}</span></button>;
  const root = { 'data-device': id, className: `rk ${open ? wide ? 'wide' : 'open' : 'strip'}${selected ? ' picked' : ''}${muted ? ' muted' : ''}${dimmed ? ' dimmed' : ''}${swapping ? ' swapping' : ''}${carried === null ? '' : ' carried'}${id === 'src' ? ' src' : ''}${pick ? ' mapping' : ''}`,
    style: { width, '--dev': accent, transform: carried === null ? undefined : `translateX(${carried}px)` } as CSSProperties,
    // Pressing anywhere on it hands the MIDImix to it. A press on the name folds it only when it was the chosen one already.
    onPointerDownCapture: () => { wasSelected.current = selected; onSelect(); }, onFocusCapture: (e: React.FocusEvent) => { if (e.target.matches(':focus-visible')) onSelect(); },
    onKeyDown: keys, // A choice's list opens from its name too.
    onClick: (e: React.MouseEvent) => { const label = !e.defaultPrevented && e.target instanceof HTMLElement && !e.target.matches('select, input') && e.target.closest<HTMLElement>('.stacked-label'), list = label && label.querySelector('select'); if (list && !list.disabled) { e.preventDefault(); list.showPicker(); } },
    onContextMenu: (e: React.MouseEvent) => { if (onMenu && !textual(e.target)) { e.preventDefault(); onMenu(e.clientX, e.clientY); } } };

  if (!open) return <section {...root} aria-label={name}>
    {switches}
    {amount && <div className="rk-upright" onMouseDownCapture={e => { if (e.detail === 1) pressed.current = value; }}><Slider definition={amount.d} value={value} label={`${name} amount`} disabled={held || readOnly?.(amount.d)} title={held ? 'Moving by itself now' : 'Drag up or down · double-click for its usual amount, or for 0'} onChange={setAmount} onDoubleClick={() => { onStart(); setAmount(pressed.current ? 0 : amount.usual); onEnd(); }} onStart={onStart} onEnd={onEnd} /></div>}
    {amount && <output>{moving ? <Icon name="wave" size={12} /> : `${Math.round(value / amount.d.max * 100)}%`}</output>}
    {label}
    {tools && <button type="button" className="rk-icon" aria-label={`Remove ${name}`} title="Remove · ⌫" onClick={tools.remove}><Icon name="close" size={12} /></button>}
  </section>;
  const faceWidth = beside ? Math.round(Math.max(RACK.face, Math.min(360, width - 20 - columns * 150))) : width - 8;
  return <section {...root} aria-label={name}>
    <header>{switches}{label}
      {wide && !!tucked?.size && <span className="rk-seg" role="group" aria-label="Settings shown"><button type="button" aria-pressed={!all} onClick={() => setAll(false)}>Main</button><button type="button" aria-pressed={all} onClick={() => setAll(true)}>All</button></span>}
      {more}
      {wide && tools && <><button type="button" className="rk-word" onClick={tools.vary}>Vary</button><button type="button" className="rk-word" onClick={tools.reset}>Reset</button></>}
      {tools && !wide && <button type="button" className="rk-icon" aria-pressed={swapping} aria-label={`Swap ${name}`} title="Swap for another effect" onClick={tools.swap}><Icon name="swap" size={14} /></button>}
      <button type="button" className="rk-more" aria-label={wide ? `Show ${name} small` : `Every setting of ${name}`} title={wide ? 'Smaller' : 'Every setting'} onClick={() => onWide(!wide)}>{wide ? 'Less' : hidden ? `+${hidden}` : 'All'}</button>
      {tools && <button type="button" className="rk-icon" aria-label={`Remove ${name}`} title="Remove · ⌫" onClick={tools.remove}><Icon name="close" size={13} /></button>}</header>
    <RackCells.Provider value={{ scope: `rk-${id}-`, only: null, pick }}>{amount && <div className="rk-amount"><Parameter definition={{ ...(share ?? amount.d), label: id === 'layer' ? 'Opacity' : 'Amount' }} value={share ? value / amount.d.max * 100 : value} animated={!!layer.modulations[amount.d.key]} readOnly={held || (readOnly?.(amount.d) ?? false)} onChange={n => setAmount(share ? n / 100 * amount.d.max : n)} onAnimate={animate && (() => animate(amount.d.key))} onStart={onStart} onEnd={onEnd} /></div>}</RackCells.Provider>
    <div className={`rk-body${face && !wide ? ' faced' : ''}${meridian ? ' meridian' : ''}${!wide && beside ? ' beside' : ''}`} style={{ '--columns': columns } as CSSProperties} ref={body}>
      {!wide && face && <FaceView face={face} layer={layer} device={id} w={faceWidth} h={beside ? 204 : id === 'src' ? 100 : 80} edit={edit} onStart={onStart} onEnd={onEnd} />}
      <RackCells.Provider value={cells}><div className={`rk-cells${ownPanel ? '' : ' grouped'}`} style={wide ? { '--columns': heads.across } as CSSProperties : undefined}>{!ownPanel && heads.list.map(h => <h4 key={h.title} className="rk-head" style={{ gridArea: `${h.row + 1} / ${h.col + 1} / auto / span ${h.span}` }}>{h.title}</h4>)}<Usual.Provider value={usual}>{children}</Usual.Provider></div></RackCells.Provider>
    </div>
  </section>;
}
