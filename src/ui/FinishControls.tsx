/**
 * A layer's effects rack: one row per effect with its amount and switch, opening in place to its settings. Create's Effects
 * tab and Map's Effects part both draw it; effects are added from the library's Effects chip (EffectLibrary).
 */
import { moves } from '../react/links';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { KALEIDOSCOPE_INPUT } from '../core/project';
import { kaleidoscopeInput } from '../rendering/feedback';
import { withOrder } from '../core/effect-order';
import { canMove, canToggle, copyFinishEffects, finishAmount, finishEffectOn, finishRackEffects, finishSummary, moveFinishEffect, pasteFinishEffects, removeFinishEffect, resetFinishEffect, setFinishEffectsOn, toggleFinishEffect, varyFinishEffect, type FinishEffect } from './finish-rack';
import { browseEffects, copiedEffects, setCopiedEffects, setSwapping, useSwapping } from './effects-store';
import MapMenu, { type MenuEntry } from './MapMenu';
import { Bars } from './SoundLink';
import type { Layer, ParameterDefinition } from '../shared/types';
import { Icon, Parameter, Slider, SwatchPalette } from './LayerControls';
import { EffectSettings } from './EffectSettings';
import { accentOf } from './rack/device-look';

export interface FinishProps {
  layer: Layer;
  definitions: ParameterDefinition[];
  edit: (change: (layer: Layer) => Layer) => void;
  /** Studio: jump to the Motion tab for this setting. Map leaves it out and shows its own control through `extra`. */
  animate?: (key: string) => void;
  onStart: () => void;
  onEnd: () => void;
  extra?: (d: ParameterDefinition) => ReactNode;
  readOnly?: (d: ParameterDefinition) => boolean;
  /** The loop's length, for settings counted per loop. */
  loopSeconds: number;
  /** Whether a visible layer sits under this one; Luma Warp says so when it is driven by a layer that is not there. */
  hasLayerBelow?: boolean;
  /** Create's layer settings (Transform, Mask, Output, Background), listed under the effects. */
  layerPanels?: FinishPanel[];
  /** In place of the layer's mix, for a rack that is not on a layer (Camera's). */
  head?: ReactNode;
  /** The open row, when the parent keeps it across tab changes. */
  open?: string | null;
  onOpen?: (id: string | null) => void;
}

export interface FinishPanel { id: string; label: string; summary?: string; on?: boolean; content: ReactNode }

/** The effects that were on before one switch turned them all off, or Alt left one alone, by layer. It outlives the panel. */
const wasOn = new Map<string, ReadonlySet<string>>();

const Grip = () => <svg className="finish-grip" width="8" height="12" viewBox="0 0 8 12" fill="currentColor" aria-hidden="true"><path d="M1 1h2v2H1zM5 1h2v2H5zM1 5h2v2H1zM5 5h2v2H5zM1 9h2v2H1zM5 9h2v2H5z" /></svg>;
const Chevron = () => <svg className="finish-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>;
const Switch = ({ on, label, title, disabled, onClick }: { on: boolean; label: string; title: string; disabled?: boolean; onClick: (alt: boolean) => void }) =>
  <button type="button" role="switch" aria-checked={on} aria-label={label} className="finish-switch" disabled={disabled} title={title} onClick={e => onClick(e.altKey)}><span /></button>;

function FinishSectionsBody({ layer, definitions, edit, animate, onStart, onEnd, extra, readOnly, hasLayerBelow, loopSeconds, layerPanels = [], head, open: openProp, onOpen }: FinishProps) {
  const [ownOpen, setOwnOpen] = useState<string | null>(null);
  const open = openProp === undefined ? ownOpen : openProp;
  const setOpen = (id: string | null) => { setOwnOpen(id); onOpen?.(id); };
  const [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null);
  const openRow = useRef<HTMLDivElement>(null);
  /** A row's amount as a double-click began: its first press has already moved the slider to the pointer. */
  const pressed = useRef(0);
  const effects = finishRackEffects(layer, definitions), isOn = (item: FinishEffect) => finishEffectOn(layer, item, definitions);
  const onNow = effects.filter(isOn);
  // An opened row that runs past the bottom comes up to the top; one that fits stays where it is.
  useEffect(() => {
    const row = openRow.current, panel = row?.closest<HTMLElement>('.map-inspector, .pf-side, .inspector-content') ?? row?.parentElement;
    if (row && panel && row.getBoundingClientRect().bottom > Math.min(panel.getBoundingClientRect().bottom, window.innerHeight)) row.scrollIntoView({ block: 'start' });
  }, [open, layer.id]);

  const locked = !!readOnly?.({ key: 'opacity', label: '', min: 0, max: 1, step: .01, default: 1, section: 'Material' });
  const act = (change: (l: Layer) => Layer) => { onStart(); edit(change); onEnd(); };
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const switchTo = (ids: ReadonlySet<string>) => act(l => setFinishEffectsOn(l, effects, definitions, ids));
  const switchAll = () => {
    if (onNow.length) { wasOn.set(layer.id, new Set(onNow.map(e => e.id))); switchTo(new Set()); return; }
    // After a restart nothing remembers which were on: every effect the switches turned off comes back.
    switchTo(wasOn.get(layer.id) ?? new Set(effects.filter(e => layer.rack?.[e.id]?.amounts).map(e => e.id)));
    wasOn.delete(layer.id);
  };
  const swapping = useSwapping();
  /** The library's next click takes this effect's place. */
  const swap = (item: FinishEffect) => { if (swapping === item.id) setSwapping(null); else { browseEffects(); setSwapping(item.id); } };
  useEffect(() => () => setSwapping(null), [layer.id]);
  const canRestore = wasOn.has(layer.id) || effects.some(e => layer.rack?.[e.id]?.amounts);
  /** Alt on a switch leaves that effect alone, and a second time brings the others back, as Alt on a layer's eye does. */
  const solo = (item: FinishEffect) => {
    const before = wasOn.get(layer.id), alone = onNow.length === 1 && onNow[0] === item;
    if (alone && before) { switchTo(before); wasOn.delete(layer.id); return; }
    if (!alone) wasOn.set(layer.id, new Set(onNow.map(e => e.id)));
    switchTo(new Set([item.id]));
  };
  const toggle = (item: FinishEffect) => { wasOn.delete(layer.id); act(l => toggleFinishEffect(l, item, definitions)); };
  const vary = (item: FinishEffect) => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); act(l => varyFinishEffect(l, item, definitions, seed, d => readOnly?.(d) ?? false)); };
  const reset = (item: FinishEffect) => act(l => resetFinishEffect(l, item, definitions));
  const remove = (item: FinishEffect) => { act(l => removeFinishEffect(l, item, definitions)); if (open === item.id) setOpen(null); };
  const copy = (items: FinishEffect[]) => setCopiedEffects(copyFinishEffects(layer, items));
  const paste: MenuEntry = { kind: 'item', label: 'Paste effects', disabled: locked || !copiedEffects().length, onSelect: () => act(l => pasteFinishEffects(l, copiedEffects(), definitions)) };
  /** One place up or down among the effects that can move. Undefined at either end, and for one that always comes first. */
  const beside = (item: FinishEffect, by: -1 | 1) => { const list = effects.filter(canMove), i = list.indexOf(item); return i < 0 ? undefined : list[i + by]; };
  const nudge = (item: FinishEffect, by: -1 | 1) => { const to = beside(item, by); if (to) act(l => moveFinishEffect(l, item.id, to.id, definitions)); };
  const [dragged, setDragged] = useState<string | null>(null);
  /** The rows as they stand on screen: a drag outlives the render it began in. */
  const drawn = useRef({ effects, edit, onStart, onEnd });
  useLayoutEffect(() => { drawn.current = { effects, edit, onStart, onEnd }; });
  const rows = useRef(new Map<string, HTMLElement>());
  const stopDrag = useRef<() => void>(undefined);
  useEffect(() => () => stopDrag.current?.(), [layer.id]);
  /** Dragging a row by its name carries it past the others; the picture follows as it goes, and the whole drag is one undo step. */
  const grab = (e: React.PointerEvent, item: FinishEffect) => {
    if (e.button !== 0 || locked || !beside(item, -1) && !beside(item, 1)) return;
    const from = e.clientY;
    let moving = false, moved = false;
    const move = (at: PointerEvent) => {
      if (!moving) {
        if (Math.abs(at.clientY - from) < 5) return;
        moving = true; setDragged(item.id);
      }
      const list = drawn.current.effects.filter(canMove), i = list.findIndex(x => x.id === item.id);
      const above = (x: FinishEffect) => { const head = rows.current.get(x.id)?.firstElementChild?.getBoundingClientRect(); return !!head && at.clientY > head.top + head.height / 2; };
      // As far as the pointer has gone: a quick flick passes several rows in one move.
      const to = list.slice(0, i).find(x => !above(x)) ?? list.slice(i + 1).filter(above).at(-1);
      if (!to) return;
      if (!moved) { moved = true; drawn.current.onStart(); }
      // The whole sequence, so a second pointer move before the rows are drawn again asks for the same thing.
      const ids = list.map(x => x.id); ids.splice(i, 1); ids.splice(list.indexOf(to), 0, item.id);
      drawn.current.edit(l => withOrder(l, ids));
    };
    const stop = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop);
      stopDrag.current = undefined;
      if (!moving) return;
      // The click that ends a drag does not also open the row.
      window.addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
      setDragged(null); if (moved) drawn.current.onEnd();
    };
    const swallow = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
    stopDrag.current = stop;
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop);
  };
  // A row carried past the edge of the panel brings the panel along.
  useEffect(() => { if (dragged) rows.current.get(dragged)?.scrollIntoView({ block: 'nearest' }); });
  const rowMenu = (item: FinishEffect): MenuEntry[] => [
    { kind: 'item', label: 'Solo', shortcut: '⌥ switch', disabled: locked || !canToggle(layer, item, definitions), onSelect: () => solo(item) },
    { kind: 'item', label: 'Vary', disabled: locked, onSelect: () => vary(item) },
    { kind: 'item', label: 'Reset', disabled: locked, onSelect: () => reset(item) },
    { kind: 'item', label: 'Swap', disabled: locked, onSelect: () => swap(item) },
    { kind: 'separator' },
    { kind: 'item', label: 'Move up', shortcut: '⌥↑', disabled: locked || !beside(item, -1), onSelect: () => nudge(item, -1) },
    { kind: 'item', label: 'Move down', shortcut: '⌥↓', disabled: locked || !beside(item, 1), onSelect: () => nudge(item, 1) },
    { kind: 'separator' },
    { kind: 'item', label: 'Copy', onSelect: () => copy([item]) }, paste,
    { kind: 'separator' },
    { kind: 'item', label: 'Remove', shortcut: '⌫', danger: true, disabled: locked, onSelect: () => remove(item) },
  ];
  const rackMenu = (): MenuEntry[] => [
    { kind: 'item', label: 'Copy all', disabled: !effects.length, onSelect: () => copy(effects) }, paste,
    { kind: 'item', label: 'Usual order', disabled: locked || !layer.order, onSelect: () => act(l => withOrder(l, [])) },
    { kind: 'separator' },
    { kind: 'item', label: 'Remove all', danger: true, disabled: locked || !effects.length, onSelect: () => { act(l => effects.reduce((to, item) => removeFinishEffect(to, item, definitions), l)); if (effects.some(e => e.id === open)) setOpen(null); } },
  ];

  const effectRow = (item: FinishEffect) => {
    const on = isOn(item), opened = open === item.id, summary = finishSummary(layer, item, definitions);
    const amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key), value = d ? layer.params[d.key] ?? d.default : 0;
    const animated = !!d && !!layer.modulations[d.key], linked = !!d && !animated && moves(layer, d.key);
    const tool = (icon: string, label: string, run: () => void) => <button type="button" className="icon-button" aria-label={`${label} the ${item.label} effect`} title={label} disabled={locked} onClick={run}><Icon name={icon} size={13} /></button>;
    return <div key={item.id} ref={node => { if (opened) openRow.current = node; if (node) rows.current.set(item.id, node); else rows.current.delete(item.id); }} className={`finish-row${on ? ' on' : ''}${opened ? ' open' : ''}${dragged === item.id ? ' dragged' : ''}`} style={{ '--dev': accentOf(layer, item.id) } as CSSProperties}>
      <div className="finish-row-head" onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, label: item.label, entries: rowMenu(item) }); }}>
        <button type="button" className="finish-row-open" aria-label={item.label + ' settings'} aria-expanded={opened} title={[item.label, summary, item.description, canMove(item) ? 'Drag to change the order' : 'Always works first'].filter(Boolean).join(' · ')} aria-keyshortcuts={canMove(item) ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          onPointerDown={e => grab(e, item)} onClick={() => setOpen(opened ? null : item.id)}
          onKeyDown={e => {
            const by = e.altKey && !e.metaKey && !e.ctrlKey ? e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : null : null;
            if (locked || by === null && e.key !== 'Delete' && e.key !== 'Backspace') return;
            e.preventDefault(); e.stopPropagation();
            if (by) nudge(item, by); else remove(item);
          }}>{canMove(item) ? <Grip /> : <span className="finish-grip" />}<Chevron /><span>{item.label}</span></button>
        {opened ? <span className="finish-tools">{tool('swap', 'Swap', () => swap(item))}{tool('shuffle', 'Vary', () => vary(item))}{tool('reset', 'Reset', () => reset(item))}{tool('trash', 'Remove', () => remove(item))}</span>
          : amount && d ? <span className="finish-amount" onMouseDownCapture={e => { if (e.detail === 1) pressed.current = value; }}><Slider definition={d} value={value} label={`${item.label} amount`} disabled={readOnly?.(d) ?? false} title="Double-click for its usual amount, or for 0" onChange={n => set(d.key, n)} onDoubleClick={() => act(l => ({ ...l, params: { ...l.params, [d.key]: pressed.current ? 0 : amount.usual } }))} onStart={onStart} onEnd={onEnd} />
            <output title={animated ? 'Animated' : linked ? 'Follows sound' : undefined}>{animated ? <Icon name="wave" size={13} /> : linked ? <Bars /> : `${Math.round(value / d.max * 100)}%`}</output></span>
          : <small>{summary}</small>}
        <button type="button" className="finish-solo" aria-label={`Solo ${item.label}`} aria-pressed={onNow.length === 1 && on && wasOn.has(layer.id)} title="Solo: turns the others off, on the projector too · again to bring them back" disabled={locked || !canToggle(layer, item, definitions)} onClick={() => solo(item)}>S</button>
        <Switch on={on} label={item.label + ' on'} disabled={locked || !canToggle(layer, item, definitions)} title={(on ? 'Turn off, keeping the settings' : 'Turn on') + ' · ⌥ solo'} onClick={alt => alt ? solo(item) : toggle(item)} />
      </div>
      {opened && <div className="finish-row-body">
        {d && <Parameter definition={d} value={value} animated={animated} readOnly={readOnly?.(d) ?? false} onChange={n => set(d.key, n)} onAnimate={animate ? () => animate(d.key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />}
        <EffectSettings key={item.id} {...{ item, layer, definitions, edit, animate, onStart, onEnd, extra, readOnly, hasLayerBelow, loopSeconds }} />
      </div>}
    </div>;
  };
  const opacity: ParameterDefinition = { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: .01, default: 1, section: 'Material' };

  return <div className="finish-list" onKeyDown={e => { if (e.key === 'Escape' && open && !menu && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) { e.stopPropagation(); setOpen(null); } }}>
    {head ?? <section className="control-section finish-mix"><h3>Layer mix</h3>
      <Parameter definition={opacity} value={layer.opacity} animated={!!layer.modulations.opacity} readOnly={readOnly?.(opacity) ?? false} onChange={n => edit(l => ({ ...l, opacity: n }))} onAnimate={animate ? () => animate('opacity') : undefined} onStart={onStart} onEnd={onEnd} />
      <label className="finish-blend">Blending<select aria-label="Blending" value={layer.blend} disabled={locked} onChange={e => edit(l => ({ ...l, blend: e.target.value as Layer['blend'] }))}><option value="normal">Normal</option><option value="screen">Screen</option><option value="multiply">Multiply</option><option value="add">Light add</option><option value="source">Colour from below</option></select></label></section>}
    <div className="finish-effects-head"><h3>Effects{onNow.length > 0 && <small>{onNow.length} on</small>}</h3>
      <button type="button" className="finish-add" onClick={() => { setSwapping(null); browseEffects(); }}><span aria-hidden="true">+</span>Add effect</button>
      <button type="button" className="icon-button" aria-label="Effects menu" title="Copy, paste, usual order, remove all" aria-haspopup="menu" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); setMenu({ x: box.left, y: box.bottom + 2, label: 'Effects', entries: rackMenu() }); }}><Icon name="more" size={14} /></button>
      <Switch on={onNow.length > 0} label="All effects on" disabled={locked || (!onNow.length && !canRestore)} title={onNow.length ? 'Turn every effect off, to compare' : 'Bring the effects back'} onClick={switchAll} /></div>
    {layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below && <p className="muted-text">{kaleidoscopeInput(layer.params) === KALEIDOSCOPE_INPUT.feedback ? 'This layer folds its own echo. Set Echo amount in the Shape tab.' : 'Echo does not apply to the layer below.'}</p>}
    {effects.length ? <section className="finish-group">{effects.map(effectRow)}</section> : <p className="finish-empty">No effects</p>}
    {layerPanels.length > 0 && <section className="finish-group"><h3>Layer</h3>{layerPanels.map(item => <div key={item.id} ref={open === item.id ? openRow : undefined} className={`finish-row${item.on ? ' on' : ''}${open === item.id ? ' open' : ''}`}>
      <div className="finish-row-head"><button type="button" className="finish-row-open" aria-label={item.label + ' settings'} aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}><Chevron /><span>{item.label}</span></button><small>{item.summary}</small></div>
      {open === item.id && <div className="finish-row-body">{item.content}</div>}</div>)}</section>}
    {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} />}
  </div>;
}

/** The palette goes to the controls under it, which draw palette-swatch choices as swatches. */
export function FinishSections(props: FinishProps) { return <SwatchPalette.Provider value={props.layer.palette}><FinishSectionsBody {...props} /></SwatchPalette.Provider>; }
