/**
 * An instrument or an effect in the rack: an upright rail with its name and buttons, then columns of settings. The instrument shows Main, a
 * page that stays as it is; an effect shows its amount and the settings that change it most. All opens everything else to the
 * right, and nothing that was there moves.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { CLOCKS } from '../../core/clocks';
import { MERIDIAN_CHOICES } from '../../meridian/panel';
import { asleep, deviceDefinitions, dialsOf, readSetting, type DeviceId, type DialSets } from '../../rack/dials';
import { keyOf } from '../../rack/groups';
import { carry, stretchOf } from '../../rack/moving';
import { rowName } from '../../rack/names';
import { ROOM, ROWS, keysIn, type Place, type Waiting } from '../../rack/rail';
import { RAIL, TIGHT, mostRows, shareWidth } from '../../rack/room';
import { unitsOf } from '../../rack/units';
import { isUsual, usualOf } from '../../rack/usual';
import { moves } from '../../react/links';
import type { Layer, ParameterDefinition } from '../../shared/types';
import { Icon, Parameter, RackCells, SleepingRows, Slider } from '../LayerControls';
import type { FinishEffect } from '../finish-rack';
import type { MenuEntry } from '../MapMenu';
import { accentOf } from './device-look';
import type { Face } from './faces';
import { FaceView } from './FaceView';
import { useLeaving, type Part } from './glide';
import { PALETTE, RackKnobAmount, RailChoice, Slot, type RailApi } from './RailRow';
import { pinInMain } from './rack-store';
import type { VaryCells } from './vary-store';

export interface DeviceTools { mute(): void; solo(): void; remove(): void; swap(): void; vary(): void; reset(): void }
/** One of a device's columns: settings by place, under a heading of its own. */
export type Column = { title: string; places: Place[]; palette?: boolean; amount?: boolean };
export interface RailDeviceProps {
  id: DeviceId; name: string; layer: Layer; sets: DialSets; effect?: FinishEffect;
  /** What stands here whatever is open, and what waits behind All, in columns. */ columns: readonly Column[]; waiting: readonly (readonly Waiting[])[]; /** And under those columns, one by one. */ under?: readonly (readonly Waiting[])[];
  /** How many of each show now: an effect may have room for its first column alone. */ shown: number; extra: number; face: boolean; picture?: Face; /** What it has besides sliders stands beside them already. */ besides?: boolean;
  /** What changes now slides. */ glide: boolean; open: boolean; all: boolean; /** The width of a column, and of the whole device. */ column: number; width: number; /** How many settings high the rack is, or will be once it has grown. */ high: number; /** Every setting in low rows, as Play has it, with the ones that stand in one place by their first. */ tight?: ReadonlyMap<string, Place>;
  selected: boolean; muted: boolean; soloed: boolean; dimmed: boolean; swapping: boolean; carried: number | null;
  /** What a screen puts before its columns, and how wide that is. */ lead?: { node: ReactNode; width: number };
  /** What it has besides sliders, drawn by its own panels. */ children: ReactNode; /** One of those is in use. */ optionsOn?: boolean;
  amount?: { d: ParameterDefinition; usual: number };
  pick?: { now: number; dialOf(key: string): number | null; choose(key: string): void }; /** What a hand has said to Vary about its settings. */ vary: VaryCells;
  tools?: DeviceTools; edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void; animate?(key: string): void; readOnly?(d: ParameterDefinition): boolean; /** What a screen says beside a setting, as Map does of one that is animated in Create. */ rowExtra?(d: ParameterDefinition): ReactNode; /** What Solo does here. */ soloTitle?: string;
  onSelect(): void; onName(): void; onAll(on: boolean): void; /** How wide its menus run in a rack of six rows, of seven, and so on. */ onWide(widths: number[]): void; onAssign(key: string): void; onGrab?(e: PointerEvent): void; onNudge?(by: -1 | 1): void; /** What it keeps time with, where that can be chosen. */ clock?: { input?: string; /** It waits for hits, and no sound input is chosen. */ waiting: boolean; choose(x: number, y: number): void }; onMenu(x: number, y: number): void;
}
const textual = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches('input:not([type=range], [type=checkbox], [type=color]), select, textarea') || t.isContentEditable);
/** The narrowest a picture gets with All open. */
export const FACE = RAIL.least;
const SOMETHING = 'input, button, select, textarea, p, img';

export function RailDevice(props: RailDeviceProps) {
  const { id, name, layer, sets, effect, columns, waiting, under = [], shown, extra, face, picture, besides = false, glide, open, all, column, width, high, tight, selected, muted, soloed, dimmed, swapping, carried, children, optionsOn = false, amount, pick, vary, tools, edit, onStart, onEnd, animate, readOnly, rowExtra, soloTitle = 'See it alone, on this screen only', onSelect, onName, onAll, onWide, onAssign, onGrab, onNudge, clock, lead, onMenu } = props, timed = CLOCKS.find(([input]) => input === clock?.input);
  const defs = deviceDefinitions(layer, id), byKey = useMemo(() => new Map(defs.map(d => [d.key, d])), [layer.kind, defs.map(d => d.key).join()]), meridian = id === 'src' && layer.kind === 'meridian', src = id === 'src';
  const slots = useRef(new Map<string, HTMLElement>()), [claimed, setClaimed] = useState<ReadonlySet<string>>(new Set());
  const slot = useCallback((key: string) => { let el = slots.current.get(key); if (!el) { el = document.createElement('div'); el.className = 'rl-slot'; slots.current.set(key, el); } return el; }, []);
  const claim = useCallback((key: string) => {
    setClaimed(now => new Set([...now, key]));
    return () => setClaimed(now => { const next = new Set(now); next.delete(key); return next; });
  }, []);

  const mine = new Set(keysIn(columns.map(c => c.places)));
  const rows = all ? waiting : waiting.slice(0, extra), here = columns.slice(0, all ? columns.length : shown);
  const titles = new Map([...rows, ...under].flatMap(c => c.reduce<[string, string][]>((list, g) => [...list, ...g.keys.map((key): [string, string] => [key, g.title])], [])));
  const own = useMemo(() => new Set([...byKey.keys(), ...src && !meridian ? [PALETTE] : []]), [byKey, src, meridian]);
  const dialled = useMemo(() => new Set(dialsOf(layer, id, sets).flat().map(t => t.key)), [layer.kind, layer.macros?.pins, id, sets]);
  const inMain = src && !tight ? mine : null, full = src && columns.reduce((sum, c) => sum + c.places.length, 0) >= ROOM.reduce((sum, n) => sum + n, 0);
  const menuOf = (key: string, choice = false): MenuEntry[] => {
    const main = inMain?.has(key), dial = dialsOf(layer, id, sets).findIndex(x => x.some(t => t.key === key));
    return [...!choice ? [{ kind: 'item' as const, label: dial < 0 ? 'Put on a dial' : `On dial ${dial + 1}`, onSelect: () => onAssign(key) }] : [],
      ...!inMain || meridian ? [] : [main ? { kind: 'item' as const, label: 'Take out of Main', disabled: dialled.has(key), title: dialled.has(key) ? 'It has a dial, so it stays' : undefined, onSelect: () => pinInMain(layer.kind, key, false) }
        : { kind: 'item' as const, label: full ? 'Main is full: take one out first' : 'Keep in Main', disabled: full, onSelect: () => pinInMain(layer.kind, key, true) }]];
  };
  const rail: RailApi = { own, slot, claim, menu: menuOf, keyOf: label => keyOf(label, defs), about: key => byKey.get(key), usual: key => own.has(key) ? usualOf(layer, key) : undefined, stretch: key => own.has(key) ? stretchOf(layer, key) : null,
    name: key => { const d = byKey.get(key); return d && rowName(d, id, titles.get(key)); } };
  const cells = { scope: `rl-${id}-`, only: null, pick, rail, vary };

  const setting = (key: string, more: { name?: string; sign?: string } = {}) => {
    const d = byKey.get(key);
    if (!d) return null;
    if (claimed.has(key)) return <Slot key={key} el={slot(key)} />;
    const value = readSetting(layer, id, key), options = meridian ? MERIDIAN_CHOICES[key] : undefined, set = (n: number) => edit(l => carry(l, id, key, n));
    return options ? <RailChoice key={key} placed k={key} label={d.label} name={d.label} options={[...options]} value={value} onChange={n => { onStart(); set(n); onEnd(); }} />
      : <Parameter key={key} placed {...more} definition={d} motionKey={key} value={value} animated={!!layer.modulations[key]} onChange={set} onAnimate={!animate || d.step === 1 || d.preparation || d.structural ? undefined : () => animate(key)} readOnly={readOnly?.(d) ?? false} extra={rowExtra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  const place = (p: Place) => {
    const [a, b] = p.keys, first = byKey.get(a);
    if (!b || !first) return setting(a, p.name ? { name: p.name } : {});
    // Across and up, or an amount and how often.
    const xy = (byKey.get(b)?.step ?? 1) < 1;
    return <div key={a} className={`rl-pair${xy ? ' even' : ''}`}>{setting(a, { name: p.name, sign: xy ? '↔' : undefined })}{setting(b, { sign: xy ? '↕' : ' ' })}</div>;
  };

  // What has no slider: whether there is any of it, and how wide it runs.
  const options = useRef<HTMLDivElement>(null), [has, setHas] = useState(false), [across, setAcross] = useState(200), tell = useRef(onWide);
  tell.current = onWide;
  useLayoutEffect(() => {
    setHas(!!options.current?.querySelector(SOMETHING));
  });
  useLayoutEffect(() => {
    const el = options.current;
    if (!el || !all && !besides) return;
    // As wide as one column, the rest run on past it, each as wide as the first: that is what there is to make room for.
    const fit = () => {
      const style = getComputedStyle(el), edge = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight), narrow = `${besides && !all ? column : parseFloat(style.columnWidth) + edge + 1}px`;
      const run = () => { el.style.width = narrow; return el.scrollWidth > el.clientWidth + 1 ? Math.ceil(el.scrollWidth + edge / 2) + 2 : el.offsetWidth; };
      let wide = 0;
      if (!all) wide = run();
      else { const widths: number[] = []; const from = tight ? TIGHT.rows : ROWS; for (let rows = from; rows <= mostRows(window.innerHeight); rows++) { el.style.height = `${tight ? TIGHT.head + rows * TIGHT.row : RAIL.height + (rows - ROWS) * RAIL.row}px`; widths.push(run()); } el.style.height = ''; wide = widths[high - from] ?? widths.at(-1)!; tell.current(el.querySelector(SOMETHING) ? widths : []); }
      el.style.width = `${besides && !all ? column : wide}px`; setAcross(now => Math.abs(now - wide) < 1 ? now : wide);
    };
    fit();
    const seen = new ResizeObserver(fit); for (const child of el.querySelectorAll('details, fieldset, img')) seen.observe(child);
    // What comes and goes in the panel, as Meridian's groups do. Not on every render: measuring then slows a drag.
    const grown = new MutationObserver(fit); grown.observe(el, { childList: true, subtree: true });
    return () => { seen.disconnect(); grown.disconnect(); };
  }, [all, besides, column, has, high, !!tight, layer.kind]);
  // What only All has, whether it is open or not. Meridian's panel has the rest of its settings.
  const hidden = open ? meridian ? defs.map(d => d.key).filter(key => !mine.has(key)) : [...columns.slice(shown).flatMap(c => c.places.flatMap(p => p.keys)), ...waiting.slice(extra).flatMap(c => c.flatMap(g => g.keys))] : [];
  const changed = optionsOn || hidden.some(key => moves(layer, key) || !isUsual(layer, key, readSetting(layer, id, key)));
  const beside = besides && !all, more = all || hidden.length > 0 || has && (!besides || across > column + 1) || !!picture && !face;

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
  const value = amount ? readSetting(layer, id, amount.d.key) : 0, moving = !!amount && moves(layer, amount.d.key), held = !!amount && (!!layer.modulations[amount.d.key]?.range || !!layer.links?.some(l => l.on && l.target === amount.d.key && l.mode === 'control'));
  const setAmount = (n: number) => edit(l => carry(l, id, amount!.d.key, n)), pressed = useRef(0);
  const sleeping = asleep(layer, id), cell = (key: string, node: ReactNode) => <RackCells.Provider key={key} value={cells}><SleepingRows layer={layer} keys={sleeping}>{node}</SleepingRows></RackCells.Provider>;
  const mains = here.map((c, i): Part => ({ key: `main${i}`, draw: out => cell(`main${i}`, <div className="rl-col" inert={out} style={{ width: column }}>{c.title && !c.amount && <h4 className={effect ? 'rl-own' : undefined}>{c.palette && claimed.has(PALETTE) && c.title === 'Colour' ? 'Palette' : c.title}{src && (vary.on || vary.partLocked(c.title)) && <button type="button" className="rl-lock" aria-pressed={vary.partLocked(c.title)} aria-label={`Lock ${c.title}`} title={vary.partLocked(c.title) ? `Vary leaves ${c.title} alone · Press to unlock` : `Vary leaves all of ${c.title} alone`} onClick={() => vary.togglePart(c.title)}><Icon name={vary.partLocked(c.title) ? 'lock' : 'unlock'} size={12} /></button>}</h4>}
      {c.palette && claimed.has(PALETTE) && <Slot el={slot(PALETTE)} />}
      {c.amount && amount && <RackKnobAmount d={amount.d} usual={amount.usual} value={value} name={name} held={held || (readOnly?.(amount.d) ?? false)} set={setAmount} animate={animate && (() => animate(amount.d.key))} onStart={onStart} onEnd={onEnd} />}
      {c.places.map(place)}
      {under[i]?.map(g => <div key={g.keys[0]} className="rl-under">{g.title && <h4>{g.title}</h4>}{g.keys.map(key => setting(key))}</div>)}</div>) }));
  const free = width - 28 - (lead?.width ?? 0) - here.length * column, each = all ? shareWidth(Math.max(0, free), rows.length, [...has ? [across] : [], ...picture ? [FACE] : []]) : column;
  const waits = rows.map((c, i): Part => ({ key: `wait${i}`, draw: out => cell(`wait${i}`, <div className="rl-col rl-wait" inert={out} style={{ width: each }}>{c.map((g, j) => <div key={g.keys[0]}>{(g.title || j === 0) && <h4>{g.title}</h4>}{g.keys.map(key => key === PALETTE ? claimed.has(key) && <Slot key={key} el={slot(key)} /> : tight?.has(key) ? place(tight.get(key)!) : setting(key, key === amount?.d.key ? { name: 'Amount' } : {}))}</div>)}</div>) }));
  const panelWidth = beside ? column : meridian ? across : Math.max(across, id === 'layer' ? 0 : each), panelShown = has && (all || beside);
  // Menus the panel lends to the columns live in it, so only one of it is ever drawn. It stays while the device folds; going from everything to less, only its place does.
  const nowOpen = useRef(open); nowOpen.current = open;
  const panel: Part = { key: 'options', draw: out => out && nowOpen.current ? panelShown ? <i key="options" className="rl-gap" style={{ width: panelWidth }} /> : null : <div key="options" ref={options} inert={out} className={`rl-options${meridian ? ' bars meridian' : ''}`} hidden={!panelShown} style={{ width: panelWidth }}><RackCells.Provider value={meridian ? { ...cells, scope: `rl-${id}-panel-`, rail: undefined } : cells}>{id !== 'layer' && !meridian && <h4>Options</h4>}{children}</RackCells.Provider></div> };
  const faceWidth = Math.floor(all ? Math.max(each, FACE) : column);
  const pictured: Part[] = picture && (all || face) ? [{ key: 'face', draw: out => <div key="face" className="rl-col rl-face" inert={out} style={{ width: faceWidth, '--glass': picture.glass } as CSSProperties}><FaceView face={picture} layer={layer} device={id} w={faceWidth} h={Math.round(Math.min(236, faceWidth * (picture.wide ? .5 : 1.15)))} edit={edit} onStart={onStart} onEnd={onEnd} /></div> }] : [];
  const accent = accentOf(layer, id), row = Math.max(0, free) < 132, inAll = [...row ? mains : [], ...waits, panel, ...pictured];
  const parts = useLeaving(!open ? [] : all ? [...row ? [] : mains, { key: 'all', draw: out => <Scroller key="all" leaving={out} width={row ? free + here.length * column : free}>{inAll.map(p => p.draw(out))}</Scroller> }] : [...mains, ...waits, panel, ...pictured], glide);

  return <section data-device={id} className={`rl ${open ? all ? 'wide' : 'open' : 'strip'}${selected ? ' picked' : ''}${muted ? ' muted' : ''}${dimmed ? ' dimmed' : ''}${swapping ? ' swapping' : ''}${carried === null ? '' : ' carried'}${src ? ' src' : ''}${pick ? ' mapping' : ''}${vary.on ? ' limiting' : ''}`} aria-label={name}
    style={{ width, '--dev': accent, transform: carried === null ? undefined : `translateX(${carried}px)` } as CSSProperties}
    onPointerDownCapture={onSelect} onFocusCapture={e => { if (e.target.matches(':focus-visible')) onSelect(); }} onKeyDown={keys}>
    <header onContextMenu={e => { e.preventDefault(); onSelect(); onMenu(e.clientX, e.clientY); }}>
      {tools && <button type="button" className="rl-light" aria-pressed={muted} aria-label={`Mute ${name}`} title={muted ? 'Turn on · M' : 'Turn off, keeping the settings · M'} onClick={tools.mute} />}
      <button type="button" className="rk-name" aria-expanded={open} title={[name, effect?.description, open ? 'Press to fold' : 'Press to open', onGrab ? 'Drag to change the order' : ''].filter(Boolean).join(' · ')} aria-keyshortcuts={onNudge ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined} onPointerDown={onGrab} onClick={onName}><span>{name}</span></button>
      {!open && amount && <><div className="rk-upright" onMouseDownCapture={e => { if (e.detail === 1) pressed.current = value; }}><Slider definition={amount.d} value={value} usual={amount.usual} read={unitsOf(amount.d).show(value)} label={`${name} amount`} disabled={held || readOnly?.(amount.d)} title={held ? 'Moving by itself now' : 'Drag up or down · double-click for its usual amount, or for 0'} onChange={setAmount} onDoubleClick={() => { onStart(); setAmount(pressed.current ? 0 : amount.usual); onEnd(); }} onStart={onStart} onEnd={onEnd} /></div>
        <output>{moving ? <Icon name="wave" size={12} /> : Math.round(value / amount.d.max * 100)}</output></>}
      {open && more && <button type="button" className={`rk-more${changed ? ' changed' : ''}`} aria-pressed={all} aria-label={all ? `Show ${name} small` : `Every setting of ${name}`} title={all ? 'Show less' : hidden.length ? `${hidden.length} more setting${hidden.length > 1 ? 's' : ''}${changed ? ', some of them changed' : ''}` : 'Show more'} onClick={() => onAll(!all)}><Icon name="expand" size={14} /></button>}
      {clock && <button type="button" className={`rl-clock${timed ? ' on' : ''}${clock.waiting ? ' waiting' : ''}`} aria-label={`${name} keeps time with: ${timed?.[1] ?? 'Loop'}`} aria-haspopup="menu" title={clock.waiting ? `Moves on: ${timed![1]}. Waiting for sound: choose an input in the top bar` : timed ? `Moves on: ${timed[1]}` : 'Moves with the loop. Press for the tempo or the sound'} onClick={e => { const box = e.currentTarget.getBoundingClientRect(); clock.choose(box.left, box.top - 4); }}>{timed ? timed[2] : <Icon name="clock" size={14} />}</button>}
      {open && <button type="button" className="rl-dots" aria-label={`${name}: more`} aria-haspopup="menu" title="More" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); onMenu(box.left, box.top - 4); }}><Icon name="more" size={14} /></button>}
      {tools && <button type="button" className="rl-solo" aria-pressed={soloed} aria-label={`Solo ${name}`} title={`${soloTitle} · S`} onClick={tools.solo}>S</button>}
    </header>
    {parts.length > 0 && <div className="rl-body">{lead?.node}{parts}</div>}
  </section>;
}

/** Columns that may run on past the edge: the wheel moves them, and the last one fades while more follow. */
export function Scroller({ width, leaving, children }: { width: number; leaving?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [ends, setEnds] = useState('');
  const look = () => { const el = box.current!; setEnds(`${el.scrollLeft > 2 ? ' past' : ''}${el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? ' on' : ''}`); };
  useLayoutEffect(look);
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return; e.preventDefault(); el.scrollLeft += e.deltaY; };
    el.addEventListener('wheel', wheel, { passive: false });
    const seen = new ResizeObserver(look); seen.observe(el); for (const child of el.children) seen.observe(child);
    return () => { el.removeEventListener('wheel', wheel); seen.disconnect(); };
  }, []);
  return <div ref={box} className={`rl-more${ends}`} inert={leaving} style={{ width }} onScroll={look}>{children}</div>;
}
