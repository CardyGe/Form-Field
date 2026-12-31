/**
 * A setting in Create's rack: its name and number on one line, a thin line with a handle under them, all of it one slider.
 * LayerControls' Parameter and ChoiceParameter draw these in a rail, so every panel's settings look the same here.
 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fineStep, snapParameter } from '../../core/project';
import { unitsOf } from '../../rack/units';
import type { Stretch } from '../../rack/moving';
import type { ParameterDefinition } from '../../shared/types';
import { canKnob } from '../../map/knob-layout';
import { KnobPinContext, askSettingWith } from '../KnobPinMenu';
import { ParamLinkButton, ParamLinks, type ParamLinkApi } from '../ParamLink';
import { Asleep, Icon, MotionRows, RackCells, Slider, SwatchPalette, isSwatchControl, type ParameterProps } from '../LayerControls';
import type { MenuEntry } from '../MapMenu';
import { Bars, SoundRows } from '../SoundLink';
import { RackDial } from './RackDial';

/** What the settings inside a device of the rail ask of it. */
export interface RailApi {
  /** The settings the device places itself. A slider drawn for one inside its panels steps aside; a menu goes to that place. */
  own: ReadonlySet<string>;
  /** The setting a menu's label stands for. */ keyOf(label: string): string | undefined;
  about(key: string): ParameterDefinition | undefined; name(key: string): string | undefined;
  usual(key: string): number | undefined; stretch(key: string): Stretch | null;
  /** Where a menu is put, the same element wherever the device moves it to. */ slot(key: string): HTMLElement; claim(key: string): () => void;
  /** Dials and Main, for the right-click menu. */ menu(key: string, choice?: boolean): MenuEntry[];
}
export const useRail = (): RailApi | null => useContext(RackCells)?.rail ?? null;

// Every moving mark is drawn in one frame loop, outside React.
const marks = new Map<HTMLElement, () => number | undefined>();
let frame = 0;
const draw = () => { for (const [el, read] of marks) { const at = read(); if (at === undefined) continue; const n = Math.min(1, Math.max(0, at)); el.style.setProperty('--at', `${n * 100}%`); el.style.setProperty('--turn', String(n)); } frame = marks.size ? requestAnimationFrame(draw) : 0; };
/** Moves `--at` of the element to where the setting stands in the picture now, while `on`. */
export function useLive(el: React.RefObject<HTMLElement | null>, on: boolean, read: () => number | undefined) {
  const latest = useRef(read); latest.current = read;
  useEffect(() => {
    const node = el.current;
    if (!on || !node) return;
    marks.set(node, () => latest.current()); frame ||= requestAnimationFrame(draw);
    return () => { marks.delete(node); node.style.removeProperty('--at'); node.style.removeProperty('--turn'); };
  }, [on]);
}

/** A number typed as it is shown. Esc drops it. */
function Typed({ d, value, disabled, onChange }: { d: ParameterDefinition; value: number; disabled: boolean; onChange(n: number): void }) {
  const units = useMemo(() => unitsOf(d), [d.key, d.min, d.max, d.step]), shown = units.show(value), [draft, setDraft] = useState<string | null>(null), dropped = useRef(false);
  const done = () => { const n = draft === null || dropped.current ? null : units.parse(draft); dropped.current = false; setDraft(null); if (n !== null && units.show(n) !== shown) onChange(n); };
  return <input type="text" inputMode="decimal" className="rl-num" aria-label={`${d.label} value`} disabled={disabled} value={draft ?? shown} size={Math.max(2, (draft ?? shown).length)}
    onFocus={e => e.currentTarget.select()} onChange={e => setDraft(e.target.value)} onBlur={done}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); dropped.current = true; e.currentTarget.blur(); } else if (e.key === 'Enter' || (e.metaKey || e.ctrlKey) && ['s', 'o'].includes(e.key.toLowerCase())) e.currentTarget.blur(); }} />;
}

export function RailBar({ definition: d, value, animated, onChange, onAnimate, onStart, onEnd, extra, readOnly = false, motionKey = d.key, name, sign }: ParameterProps) {
  const cells = useContext(RackCells)!, rail = cells.rail!, motion = useContext(MotionRows), sound = useContext(SoundRows), palette = useContext(SwatchPalette), sleeping = useContext(Asleep).has(d.key);
  const waves = !!onAnimate && (!motion || motion.can(motionKey)), linkable = !!sound && waves && (sound.can(motionKey) || !!sound.link(motionKey)), link = linkable ? sound!.link(motionKey) : undefined;
  const usual = rail.usual(motionKey) ?? d.default, stretch = rail.stretch(motionKey), two = d.min < 0 && d.max > 0, units = unitsOf(d), row = useRef<HTMLDivElement>(null), id = `${cells.scope}parameter-${motionKey}`;
  const share = (n: number) => Math.min(1, Math.max(0, (n - d.min) / (d.max - d.min))), at = share(value), middle = two ? share(0) : 0;
  useLive(row, !!stretch, () => { if (!stretch) return undefined; const now = stretch.by === 'link' ? sound?.value(motionKey) : motion?.value?.(motionKey); return now === undefined ? undefined : share(now); });
  const paramLink = useContext(ParamLinks)?.(d) ?? null, pins = useContext(KnobPinContext);
  const act = (n: number) => { onStart(); onChange(n); onEnd(); }, back = () => { if (value !== usual) act(usual); };
  const label = name ?? rail.name(motionKey) ?? d.label, chip = palette && palette.length >= 6 && isSwatchControl(d) ? Math.round(value) : null, dial = cells.pick?.dialOf(motionKey) ?? null;
  const from = stretch ? share(Math.min(stretch.from, stretch.to)) : Math.min(at, middle), to = stretch ? share(Math.max(stretch.from, stretch.to)) : Math.max(at, middle);
  const menu = (e: MouseEvent) => askSettingWith(e, d, [
    { kind: 'item', label: 'Back to usual', disabled: readOnly || Math.abs(value - usual) < 1e-9, onSelect: back },
    ...(waves ? [{ kind: 'item' as const, label: 'Animate', checked: animated, onSelect: () => onAnimate!(), onUntick: motion ? () => motion.off(motionKey) : undefined }] : []),
    ...(linkable ? [{ kind: 'item' as const, label: 'Link to sound', checked: !!link?.on, disabled: sound!.blocked(motionKey) && !link, title: sound!.blocked(motionKey) ? 'Its motion runs between two endpoints, so sound cannot move it' : undefined, onSelect: () => sound!.toggle(motionKey), onUntick: () => sound!.off(motionKey) }] : []),
    ...linkEntry(paramLink, () => row.current),
    ...(rail.own.has(motionKey) ? rail.menu(motionKey) : [])], pins && canKnob(d) ? pins : null);
  return <div ref={row} data-key={motionKey} className={`rl-row${two ? ' two' : ''}${stretch ? ' moving' : ''}${sleeping ? ' asleep' : ''}${cells.pick ? ' picking' : ''}${sign && !name ? ' second' : ''}`} onContextMenu={menu}
    style={{ '--set': `${at * 100}%`, '--from': `${from * 100}%`, '--to': `${to * 100}%`, '--usual': `${share(usual) * 100}%` } as CSSProperties}>
    <label htmlFor={id}>{sign && !name ? '' : label}</label>{extra}
    {(animated || link) && <span className="rl-marks">
      {animated && <button type="button" className="mod-button active" title={`Animate ${d.label}`} aria-pressed aria-expanded={motion ? motion.open === motionKey : undefined} onClick={onAnimate}><Icon name="wave" size={13} /></button>}
      {link && <button type="button" className={`sound-button${link.on ? ' active' : ''}`} aria-label={`Link ${d.label} to sound`} title={`${d.label} follows sound`} aria-pressed aria-expanded={sound!.open === motionKey} onClick={() => sound!.toggle(motionKey)}><Bars /></button>}</span>}
    {paramLink && <ParamLinkButton label={d.label} api={paramLink} />}
    {sign && <span className="rl-sign" aria-hidden="true">{sign}</span>}
    {chip !== null && <i className={`rl-chip${chip ? '' : ' none'}`} style={chip ? { background: palette![chip - 1] } : undefined} />}
    <Typed d={d} value={value} disabled={readOnly} onChange={act} /><Lock k={motionKey} label={d.label} />
    <span className="rl-track" aria-hidden="true"><i className="fill" /><i className="tick" /><i className="edge" /></span>
    <Slider id={id} label={d.label} definition={d} value={value} usual={usual} read={units.show(value)} disabled={readOnly} title={`${d.label}${d.description ? `: ${d.description}` : ''}`} onChange={onChange} onDoubleClick={back} onStart={onStart} onEnd={onEnd} />
    <Limit d={d} k={motionKey} />
    {cells.pick && <button type="button" className={`cell-pick${dial === null ? '' : dial === cells.pick.now ? ' on here' : ' on'}`} aria-pressed={dial !== null} title={dial === null ? `Put ${d.label} on this dial` : `On dial ${dial + 1}`} aria-label={`Map ${d.label}`} onClick={() => cells.pick!.choose(motionKey)}>{dial === null ? '' : dial + 1}</button>}
  </div>;
}

/** Vary leaves this setting alone. Pressed, it is free again. */
function Lock({ k, label }: { k: string; label: string }) {
  const vary = useContext(RackCells)?.vary;
  return vary?.locked(k) ? <button type="button" className="rl-lock" aria-label={`Unlock ${label}`} title="Vary leaves it alone · Press to unlock" onClick={e => { e.preventDefault(); vary.toggle(k); }}><Icon name="lock" size={12} /></button> : null;
}
/** Where Vary may put a setting: two brackets on its line. While Limits is on this lies over the row: a drag moves the nearer end, a press locks, a double-click frees. */
function Limit({ k, d, label = d?.label ?? '' }: { k: string; d?: ParameterDefinition; label?: string }) {
  const vary = useContext(RackCells)?.vary, held = useRef<{ x: number; width: number; end: 0 | 1; from: [number, number]; moved: boolean } | null>(null), drag = useRef(false);
  if (!vary) return null;
  const kept = vary.limits(k), [low, high] = kept ?? [d?.min ?? 0, d?.max ?? 1], range = d ? d.max - d.min : 1, locked = vary.locked(k), share = (n: number) => `${(n - (d?.min ?? 0)) / range * 100}%`, can = vary.on && vary.can(k), step = d?.step === 1 ? 1 : range / 50;
  const put = (end: 0 | 1, from: readonly [number, number], by: number) => {
    if (!d) return;
    const whole = d.step === 1, gap = whole ? 0 : range * .03, to: [number, number] = [...from], at = whole ? Math.round(from[end] + by) : from[end] + by;
    to[end] = end ? Math.min(d.max, Math.max(from[0] + gap, at)) : Math.max(d.min, Math.min(from[1] - gap, at));
    vary.limit(k, to[0] <= d.min && to[1] >= d.max ? null : to);
  };
  return <>{d && !locked && (kept || can) && <span className="rl-limits" aria-hidden="true"><i style={{ left: share(low) }} /><i style={{ left: share(high) }} /></span>}
    {vary.on && <button type="button" className="rl-limit" disabled={!can} aria-pressed={locked} aria-label={`Lock ${label}`} title={!can ? 'Vary never changes this' : d ? 'Drag an end · Press to lock · Double-click to free' : 'Press to lock'}
      onPointerDown={e => { drag.current = false; if (!d || locked || e.button) return; const box = e.currentTarget.getBoundingClientRect(), at = d.min + (e.clientX - box.left) / box.width * range; e.currentTarget.setPointerCapture(e.pointerId); held.current = { x: e.clientX, width: box.width, end: Math.abs(at - low) < Math.abs(at - high) ? 0 : 1, from: [low, high], moved: false }; }}
      onPointerMove={e => { const on = held.current; if (!on || !on.moved && Math.abs(e.clientX - on.x) < 4) return; on.moved = drag.current = true; put(on.end, on.from, (e.clientX - on.x) / on.width * range); }}
      onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}
      onKeyDown={e => { const by = { ArrowLeft: -step, ArrowRight: step }[e.key]; if (by && !locked) { e.preventDefault(); put(e.shiftKey ? 0 : 1, [low, high], by); } }}
      onClick={e => { e.preventDefault(); if (!drag.current) vary.toggle(k); }} onDoubleClick={() => vary.free(k)} />}</>;
}

/** Puts a menu or a switch in the place its device has for it; one the device has no place for stays where it is. */
function Placed({ k, children }: { k: string | undefined; children: ReactNode }) {
  const rail = useRail()!, own = k !== undefined && rail.own.has(k);
  useLayoutEffect(() => own ? rail.claim(k) : undefined, [own, k]);
  return own ? createPortal(children, rail.slot(k)) : <>{children}</>;
}
export interface RailChoiceProps { k?: string; label: string; name: string; options: string[]; value: number; onChange(n: number): void; disabled?: boolean; disabledOptions?: number[]; /** Drawn by the device itself, in its place already. */ placed?: boolean }
export function RailChoice({ k, label, name, options, value, onChange, disabled, disabledOptions, placed }: RailChoiceProps) {
  const rail = useRail()!, sleeping = useContext(Asleep).has(label), key = k ?? rail.keyOf(label), d = key === undefined ? undefined : rail.about(key), now = Math.round(value), usual = key === undefined ? undefined : rail.usual(key);
  const menu = key === undefined || !rail.own.has(key) ? undefined : (e: MouseEvent) => askSettingWith(e, { key, label }, [{ kind: 'item', label: 'Back to usual', disabled: disabled || usual === undefined || now === Math.round(usual), onSelect: () => onChange(Math.round(usual!)) }, ...rail.menu(key, true)]);
  const row = <label className={`rl-row rl-choice${sleeping ? ' asleep' : ''}`} data-key={key} title={`${label}: ${options[now] ?? ''}${d?.description ? `\n${d.description}` : ''}`} onContextMenu={menu}><span>{(key && rail.name(key)) ?? label}</span><output>{options[now] ?? ''}</output>
    <select aria-label={name} disabled={disabled} value={now} onChange={e => onChange(Number(e.target.value))}>{options.map((option, index) => <option key={index} value={index} disabled={disabledOptions?.includes(index)}>{option}</option>)}</select>{key && <><Lock k={key} label={label} /><Limit k={key} label={label} /></>}</label>;
  return placed ? row : <Placed k={key}>{row}</Placed>;
}
/** A tick box for a setting. Outside the rail it is drawn as `children` have it. */
export function SwitchParameter({ k, label, on, disabled, onChange, children }: { k: string; label: string; on: boolean; disabled?: boolean; onChange(on: boolean): void; children: ReactNode }) {
  const rail = useRail(), d = rail?.about(k);
  return !rail ? <>{children}</> : <Placed k={k}><label className="rl-row rl-switch" data-key={k} title={`${label}${d?.description ? `: ${d.description}` : ''}`}><span>{rail.name(k) ?? label}</span><input type="checkbox" role="switch" aria-label={label} checked={on} disabled={disabled} onChange={e => onChange(e.target.checked)} /><Lock k={k} label={label} /><Limit k={k} label={label} /></label></Placed>;
}
/** The palette stands first in Colour. */
export const PALETTE = '@palette';
export const PlacedPalette = ({ children }: { children: ReactNode }) => <Placed k={PALETTE}>{children}<Lock k={PALETTE} label="Palette" /><Limit k={PALETTE} label="Palette" /></Placed>;

/** The place of a menu that a panel draws. */
export function Slot({ el }: { el: HTMLElement }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (el.parentNode !== host.current) host.current!.append(el); });
  return <div ref={host} className="rl-slot" />;
}

/** Map's and Camera's link of a setting to sound, the beat, MIDI or people: chosen from the menu, shown on the row once it is there. One that sound can never move keeps its place in the menu, greyed, with the reason. */
const linkEntry = (link: ParamLinkApi | null, row: () => HTMLElement | null): MenuEntry[] => {
  const never = link ? null : row()?.querySelector('.react-to.disabled');
  return link ? [{ kind: 'item', label: 'Link to sound, beat or MIDI…', checked: link.links.some(l => l.on), disabled: link.disabled, onSelect: () => { const button = row()?.querySelector<HTMLElement>('.param-link-button'); button?.focus(); button?.click(); }, onUntick: link.onClear }] : never ? [{ kind: 'item', label: 'Link to sound, beat or MIDI…', checked: false, disabled: true, title: never.getAttribute('title') ?? undefined, onSelect: () => {} }] : [];
};

/** An effect's amount, large, under the effect's own name. */
export function RackKnobAmount({ d, usual, value, name, held, set, animate, onStart, onEnd }: { d: ParameterDefinition; usual: number; value: number; name: string; held: boolean; set(n: number): void; animate?(): void; onStart(): void; onEnd(): void }) {
  const cells = useContext(RackCells)!, rail = cells.rail!, sound = useContext(SoundRows), motion = useContext(MotionRows), stretch = rail.stretch(d.key), share = (n: number) => (n - d.min) / (d.max - d.min), link = sound?.link(d.key), dial = cells.pick?.dialOf(d.key) ?? null, paramLink = useContext(ParamLinks)?.(d) ?? null, box = useRef<HTMLDivElement>(null);
  const act = (n: number) => { onStart(); set(n); onEnd(); }, can = !!sound?.can(d.key) || !!link;
  return <div ref={box} className={`rl-amount${stretch ? ' moving' : ''}`} data-key={d.key} onContextMenu={e => askSettingWith(e, { key: d.key, label: 'Amount' }, [
    { kind: 'item', label: 'Usual amount', disabled: value === usual, onSelect: () => act(usual) },
    ...(animate ? [{ kind: 'item' as const, label: 'Animate', checked: !!stretch && stretch.by === 'motion', onSelect: animate, onUntick: motion ? () => motion.off(d.key) : undefined }] : []),
    ...(can ? [{ kind: 'item' as const, label: 'Link to sound', checked: !!link?.on, disabled: sound!.blocked(d.key) && !link, onSelect: () => sound!.toggle(d.key), onUntick: () => sound!.off(d.key) }] : []), ...linkEntry(paramLink, () => box.current), ...rail.menu(d.key)])}>
    {paramLink && <ParamLinkButton label="Amount" api={paramLink} />}
    <RackDial label={`${name} amount`} read={unitsOf(d).show(value)} at={share(value)} step={d.step / (d.max - d.min)} moving={held} title={held && !stretch ? `${name} amount` : undefined} onStart={onStart} onEnd={onEnd} onReset={() => act(value ? 0 : usual)}
      onTurn={(at, fine) => set(at === share(usual) ? usual : snapParameter(d, d.min + at * (d.max - d.min), fine ? fineStep(d) : d.step))}
      knob={{ name, usual: share(usual), zero: 0, stretch: stretch ? { from: share(Math.min(stretch.from, stretch.to)), to: share(Math.max(stretch.from, stretch.to)), now: () => { const now = stretch.by === 'link' ? sound?.value(d.key) : motion?.value?.(d.key); return now === undefined ? undefined : share(now); } } : undefined }} />
    {stretch && <span className="rl-marks">{stretch.by === 'motion' ? <button type="button" className="mod-button active" title="Animate Amount" aria-pressed onClick={animate}><Icon name="wave" size={13} /></button> : <button type="button" className="sound-button active" aria-label="Link Amount to sound" aria-pressed onClick={() => sound!.toggle(d.key)}><Bars /></button>}</span>}
    {cells.pick && <button type="button" className={`cell-pick${dial === null ? '' : dial === cells.pick.now ? ' on here' : ' on'}`} aria-pressed={dial !== null} aria-label="Map Amount" onClick={() => cells.pick!.choose(d.key)}>{dial === null ? '' : dial + 1}</button>}
  </div>;
}
