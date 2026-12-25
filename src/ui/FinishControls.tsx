/**
 * A layer's effects rack: one row per effect with its amount and switch, opening in place to its settings. Create's Effects
 * tab and Map's Effects part both draw it; effects are added from the library's Effects chip (EffectLibrary).
 */
import { moves } from '../react/links';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { TOON_KEYS, FEEDBACK_KEYS, GLOW_KEYS, MOSH_KEYS, POP_KEYS, RASTER_KEYS, POINTS_KEYS, NEON_KEYS, RAY_KEYS } from '../core/finishing';
import { SLIT_MODES, SLIT_SHAPES, slitControlVisible } from '../rendering/slitscan';
import { KALEIDOSCOPE_INPUT } from '../core/project';
import { kaleidoscopeInput } from '../rendering/feedback';
import { withOrder } from '../core/effect-order';
import { canMove, canToggle, copyFinishEffects, finishAmount, finishEffectOn, finishRackEffects, finishSummary, moveFinishEffect, pasteFinishEffects, printControlShown, printDisabledOptions, removeFinishEffect, resetFinishEffect, setFinishEffectsOn, toggleFinishEffect, varyFinishEffect, type FinishEffect } from './finish-rack';
import { browseEffects, copiedEffects, setCopiedEffects } from './effects-store';
import MapMenu, { type MenuEntry } from './MapMenu';
import { Bars } from './SoundLink';
import type { Layer, ParameterDefinition } from '../shared/types';
import { ChoiceParameter, Icon, Parameter, Slider, SwatchPalette } from './LayerControls';
import { LiquidSection, LumaWarpSection, MirrorSection, PolarSection, WarpSection } from './WarpSections';
import { CharactersSection, LedSection, TilesSection } from './TileSections';
import { RETRO_PALETTES } from '../rendering/tiles';
import { SortSection } from './SortSection';
import { DepthSection } from './DepthSection';
import { FinishParts } from './FinishParts';
import { StrataSection } from './StrataSection';
import { CrtSection, DatabendSection, DropoutSection, JpegSection, VhsSection } from './SignalSections';
import { ColourSplitSection, GradientMapSection, ColourBalanceSection, KeySection } from './ColourSections';

const SLIT_MODE_HELP = ['Each part of the frame lags by its own delay, set by the delay map.', 'Every slice is layered on top, the newest strongest, so motion leaves fading echoes.', 'Median keeps the middle value of the slices, so moving things drop out and still things stay.', 'Keeps the darkest value of the slices, so dark shapes leave trails.', 'Keeps the brightest value of the slices, so bright shapes leave trails.'];

const PRINT_CHOICES: Record<string, string[]> = {
  printType: ['Dots', 'Lines', 'Dither', 'Blue noise'],
  printDot: ['Round', 'Classic', 'Diamond', 'Square'],
  printMatrix: ['2×2', '4×4', '8×8'],
  printColour: ['Layer colour', 'Palette ink', 'RGB light', 'CMYK ink', 'Retro palette'],
  printRetro: RETRO_PALETTES.map(p => p.name),
  printArea: ['Everywhere', 'Edges only', 'Away from edges'],
};
const PRINT_GROUPS: [string, string[]][] = [
  ['Screen', ['printType', 'printSize', 'printAngle', 'printWave', 'printDot', 'printMatrix', 'printScroll', 'printShimmer']],
  ['Tone', ['printFloor', 'printCeiling', 'printMax', 'printGain', 'printSoft', 'printInvert']],
  ['Colour', ['printColour', 'printInk', 'printRetro', 'printPaper']],
  ['Area', ['printArea', 'printEdgeWidth', 'printEdgeSense', 'printEdgeFeather']],
];
function PrintScreenSection({ layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: FinishProps) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !printControlShown(layer, key)) return null;
    // Retro palette draws the Classic dot as Round, so that choice is not offered with it.
    if (PRINT_CHOICES[key]) return <ChoiceParameter key={key} label={d.label} name={d.label} options={PRINT_CHOICES[key]} value={layer.params[key] ?? d.default} disabled={readOnly?.(d) ?? false} disabledOptions={printDisabledOptions(layer, key)} onChange={n => set(key, n)} />;
    return <Parameter key={key} definition={d} value={layer.params[key] ?? d.default} animated={!!layer.modulations[key]} readOnly={readOnly?.(d) ?? false} onChange={n => set(key, n)} onAnimate={animate && d.step !== 1 ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  return <FinishParts name="Print screen" parts={PRINT_GROUPS} row={row} />;
}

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

/** Feedback has the most settings, so they sit in four short parts under its amount. */
const FEEDBACK_PARTS: [string, string[]][] = [
  ['Move', ['echoZoom', 'echoRotate', 'echoDriftX', 'echoDriftY', 'echoCentreX', 'echoCentreY', 'echoTiltX', 'echoTiltY', 'echoLens']],
  ['Frame', ['echoFrame', 'echoWindow', 'echoRound', 'echoSquare', 'echoEdge']],
  ['Colour', ['echoHue', 'echoColourDrift', 'echoPunch', 'echoCrush', 'echoKeep', 'echoBlend']],
  ['Damage', ['echoMelt', 'echoStreak', 'echoStreakAxis', 'echoBlock', 'echoSlip', 'echoEvents', 'echoPixel']],
];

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
  const [feedbackPart, setFeedbackPart] = useState('Move');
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

  /** Every setting of the effect except its amount, which has a row of its own above them. */
  const settings = (item: FinishEffect): ReactNode => {
    const amount = finishAmount(item);
    // Settings that wait for the amount show at 0% too, so a look can be made ready before it is faded in.
    const shown = amount && !(layer.params[amount.key] ?? 0) && !moves(layer, amount.key) ? { ...layer, params: { ...layer.params, [amount.key]: amount.usual } } : layer;
    const defs = definitions.filter(d => d.key !== amount?.key), p = shown.params;
    /** One slider. Settings that choose among whole steps (step 1) have no wave. */
    const row = (d: ParameterDefinition, steps = false) => <Parameter key={d.key} definition={d} value={p[d.key] ?? d.default} animated={!!layer.modulations[d.key]} readOnly={readOnly?.(d) ?? false}
      onChange={n => set(d.key, n)} onAnimate={animate && !(steps && d.step === 1) ? () => animate(d.key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
    const choice = (label: string, options: string[], key: string) => { const d = defs.find(x => x.key === key); return <ChoiceParameter key={key} label={label} name={label} options={options} value={p[key] ?? 0} disabled={!!d && (readOnly?.(d) ?? false)} onChange={n => set(key, n)} />; };
    const own = (keys: string[], steps = false) => defs.filter(d => keys.includes(d.key)).map(d => row(d, steps));
    const sectionProps = { layer: shown, definitions: defs, edit, animate, onStart, onEnd, extra, readOnly, hasLayerBelow, loopSeconds };
    switch (item.id) {
      case 'colour': case 'tone': return own(item.keys);
      case 'balance': return <ColourBalanceSection {...sectionProps} />;
      case 'gradient': return <GradientMapSection {...sectionProps} />;
      case 'key': return <KeySection {...sectionProps} />;
      case 'split': return <ColourSplitSection {...sectionProps} />;
      case 'warp': return <WarpSection {...sectionProps} />;
      case 'liquid': return <LiquidSection {...sectionProps} />;
      case 'lumaWarp': return <LumaWarpSection {...sectionProps} />;
      case 'polar': return <PolarSection {...sectionProps} />;
      case 'mirror': return <MirrorSection {...sectionProps} />;
      case 'led': return <LedSection {...sectionProps} />;
      case 'chars': return <CharactersSection {...sectionProps} />;
      case 'tiles': return <TilesSection {...sectionProps} />;
      case 'print': return <PrintScreenSection {...sectionProps} />;
      case 'sort': return <SortSection {...sectionProps} />;
      case 'strata': return <StrataSection {...sectionProps} />;
      case 'pop': return <DepthSection {...sectionProps} keys={POP_KEYS} />;
      case 'raster': return <DepthSection {...sectionProps} keys={RASTER_KEYS} />;
      case 'cloud': return <DepthSection {...sectionProps} keys={POINTS_KEYS} />;
      case 'neon': return <DepthSection {...sectionProps} keys={NEON_KEYS} />;
      case 'rays': return <DepthSection {...sectionProps} keys={RAY_KEYS} />;
      case 'mosh': return own(MOSH_KEYS, true);
      case 'vhs': return <VhsSection {...sectionProps} />;
      case 'drop': return <DropoutSection {...sectionProps} />;
      case 'crt': return <CrtSection {...sectionProps} />;
      case 'jpeg': return <JpegSection {...sectionProps} />;
      case 'databend': return <DatabendSection {...sectionProps} />;
      case 'glow': { const streak = (p.glowStreak ?? 0) > 0 || moves(layer, 'glowStreak'); return <>{own(GLOW_KEYS.filter(key => key !== 'glowStreakShape' && (key !== 'glowStreakAngle' || streak)), true)}{streak && choice('Streak shape', ['Line', 'Cross'], 'glowStreakShape')}</>; }
      case 'flat': return own(TOON_KEYS.filter(key => key !== 'toonOutlineColor' || (p.toonOutline ?? 0) > 0), true);
      case 'time': {
        const slitChoice = (key: string, label: string, options: string[]) => slitControlVisible(shown, key) && choice(label, options, key);
        const slitRows = (keys: string[]) => own(keys.filter(key => slitControlVisible(shown, key)), true), mode = Math.round(p.slitMode ?? 0);
        return <>{slitRows(['slitSpan'])}
          {slitChoice('slitMode', 'Time mode', SLIT_MODES)}
          <p className="muted-text">{SLIT_MODE_HELP[mode] ?? SLIT_MODE_HELP[0]}</p>
          {slitChoice('slitDirection', 'Direction', ['Past', 'Future'])}
          {slitChoice('slitShape', 'Delay map', SLIT_SHAPES)}
          {slitRows(['slitSlices'])}
          {mode === 2 && <p className="muted-text">Median uses at most nine slices.</p>}
          {slitRows(['slitSmooth', 'slitBlocks', 'slitScroll', 'slitTwist', 'slitZoom', 'slitChroma', 'slitDecay', 'slitReach'])}</>;
      }
      case 'feedback': {
        const framed = (p.echoFrame ?? 0) > 0 || (p.echoWindow ?? 0) > 0, keys = FEEDBACK_PARTS.find(([name]) => name === feedbackPart)![1];
        const plain = keys.filter(key => FEEDBACK_KEYS.includes(key) && key !== 'echoBlend' && key !== 'echoStreakAxis' && (framed || !['echoRound', 'echoSquare', 'echoEdge'].includes(key)));
        return <><div className="finish-parts" role="group" aria-label="Feedback settings">{FEEDBACK_PARTS.map(([name]) => <button type="button" key={name} aria-pressed={feedbackPart === name} onClick={() => setFeedbackPart(name)}>{name}</button>)}</div>
          {own(plain)}
          {keys.includes('echoBlend') && choice('Echo blend', ['Mix', 'Behind source', 'Brighter'], 'echoBlend')}
          {keys.includes('echoStreakAxis') && (p.echoStreak ?? 0) > 0 && choice('Streak direction', ['Radial', 'Box'], 'echoStreakAxis')}</>;
      }
      default: return <DepthSection {...sectionProps} keys={item.keys} />;
    }
  };

  const effectRow = (item: FinishEffect) => {
    const on = isOn(item), opened = open === item.id, summary = finishSummary(layer, item, definitions);
    const amount = finishAmount(item), d = amount && definitions.find(x => x.key === amount.key), value = d ? layer.params[d.key] ?? d.default : 0;
    const animated = !!d && !!layer.modulations[d.key], linked = !!d && !animated && moves(layer, d.key);
    const tool = (icon: string, label: string, run: () => void) => <button type="button" className="icon-button" aria-label={`${label} the ${item.label} effect`} title={label} disabled={locked} onClick={run}><Icon name={icon} size={13} /></button>;
    return <div key={item.id} ref={node => { if (opened) openRow.current = node; if (node) rows.current.set(item.id, node); else rows.current.delete(item.id); }} className={`finish-row${on ? ' on' : ''}${opened ? ' open' : ''}${dragged === item.id ? ' dragged' : ''}`}>
      <div className="finish-row-head" onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, label: item.label, entries: rowMenu(item) }); }}>
        <button type="button" className="finish-row-open" aria-label={item.label + ' settings'} aria-expanded={opened} title={[item.label, summary, item.description, canMove(item) ? 'Drag to change the order' : 'Always works first'].filter(Boolean).join(' · ')} aria-keyshortcuts={canMove(item) ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          onPointerDown={e => grab(e, item)} onClick={() => setOpen(opened ? null : item.id)}
          onKeyDown={e => {
            const by = e.altKey && !e.metaKey && !e.ctrlKey ? e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : null : null;
            if (locked || by === null && e.key !== 'Delete' && e.key !== 'Backspace') return;
            e.preventDefault(); e.stopPropagation();
            if (by) nudge(item, by); else remove(item);
          }}>{canMove(item) ? <Grip /> : <span className="finish-grip" />}<Chevron /><span>{item.label}</span></button>
        {opened ? <span className="finish-tools">{tool('shuffle', 'Vary', () => vary(item))}{tool('reset', 'Reset', () => reset(item))}{tool('trash', 'Remove', () => remove(item))}</span>
          : amount && d ? <span className="finish-amount" onMouseDownCapture={e => { if (e.detail === 1) pressed.current = value; }}><Slider definition={d} value={value} label={`${item.label} amount`} disabled={readOnly?.(d) ?? false} title="Double-click for its usual amount, or for 0" onChange={n => set(d.key, n)} onDoubleClick={() => act(l => ({ ...l, params: { ...l.params, [d.key]: pressed.current ? 0 : amount.usual } }))} onStart={onStart} onEnd={onEnd} />
            <output title={animated ? 'Animated' : linked ? 'Follows sound' : undefined}>{animated ? <Icon name="wave" size={13} /> : linked ? <Bars /> : `${Math.round(value / d.max * 100)}%`}</output></span>
          : <small>{summary}</small>}
        <Switch on={on} label={item.label + ' on'} disabled={locked || !canToggle(layer, item, definitions)} title={(on ? 'Turn off, keeping the settings' : 'Turn on') + ' · ⌥ solo'} onClick={alt => alt ? solo(item) : toggle(item)} />
      </div>
      {opened && <div className="finish-row-body">
        {d && <Parameter definition={d} value={value} animated={animated} readOnly={readOnly?.(d) ?? false} onChange={n => set(d.key, n)} onAnimate={animate ? () => animate(d.key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />}
        {settings(item)}
      </div>}
    </div>;
  };
  const opacity: ParameterDefinition = { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: .01, default: 1, section: 'Material' };

  return <div className="finish-list" onKeyDown={e => { if (e.key === 'Escape' && open && !menu && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) { e.stopPropagation(); setOpen(null); } }}>
    {head ?? <section className="control-section finish-mix"><h3>Layer mix</h3>
      <Parameter definition={opacity} value={layer.opacity} animated={!!layer.modulations.opacity} readOnly={readOnly?.(opacity) ?? false} onChange={n => edit(l => ({ ...l, opacity: n }))} onAnimate={animate ? () => animate('opacity') : undefined} onStart={onStart} onEnd={onEnd} />
      <label className="finish-blend">Blending<select aria-label="Blending" value={layer.blend} disabled={locked} onChange={e => edit(l => ({ ...l, blend: e.target.value as Layer['blend'] }))}><option value="normal">Normal</option><option value="screen">Screen</option><option value="multiply">Multiply</option><option value="add">Light add</option><option value="source">Colour from below</option></select></label></section>}
    <div className="finish-effects-head"><h3>Effects{onNow.length > 0 && <small>{onNow.length} on</small>}</h3>
      <button type="button" className="finish-add" onClick={browseEffects}><span aria-hidden="true">+</span>Add effect</button>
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
