/** Right-click a setting: animate it, link it, reset it, or in Map pin a knob to it (Map MIDI, move a knob). One menu and one prompt for the whole app. */
import { createContext, useEffect, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { canKnob, knobFromMessage } from '../map/knob-layout';
import { pinnedKnobOf } from '../map/knob-pins';
import { studioMidi } from '../react/engine';
import { isMidimix } from '../react/midimix';
import type { LayerKind, ParameterDefinition } from '../shared/types';
import MapMenu, { type MenuEntry } from './MapMenu';
import { holdLearning, stopLearning, useLearning } from './react-learn';

/** What a settings row needs to pin a knob: the instrument kind, its pins now, and a way to change one. */
export interface KnobPinApi { kind: LayerKind; pins: Readonly<Record<string, string>>; set(knob: number, key: string | null): void }
export const KnobPinContext = createContext<KnobPinApi | null>(null);

interface Asked { x: number; y: number; label: string; key: string; api: KnobPinApi | null; /** What the setting's own buttons do. */ own: MenuEntry[] }
let asked: Asked | null = null;
const listeners = new Set<() => void>();
const change = (next: Asked | null) => { asked = next; for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const LEARN = 'knob-pin';

/** The row's onContextMenu: opens the menu for a setting a knob can play, and leaves the browser's menu alone otherwise. */
export function knobPinMenu(api: KnobPinApi | null, d: ParameterDefinition): ((e: MouseEvent) => void) | undefined {
  if (!api || !canKnob(d)) return undefined;
  return e => askKnobPin(e, api, d);
}
/** Opens the menu for a setting already known to suit a knob. */
export function askKnobPin(e: MouseEvent, api: KnobPinApi, { key, label }: { key: string; label: string }): void {
  e.preventDefault();
  change({ x: e.clientX, y: e.clientY, label, key, api, own: [] });
}
/** A setting's bar: its buttons are not drawn over it, where they would be in the way of a drag, so the menu presses them. */
export function askSetting(e: MouseEvent<HTMLElement>, d: { key: string; label: string }, api: KnobPinApi | null = null, /** What takes each of them off. */ off: { motion?(): void; sound?(): void; link?(): void } = {}): void {
  const bar = e.currentTarget, own: MenuEntry[] = [];
  const add = (label: string, selector: string, on: string, onUntick?: () => void) => {
    const button = bar.querySelector<HTMLElement>(selector);
    if (button) own.push({ kind: 'item', label, checked: button.matches(on), disabled: button.matches(':disabled, .disabled'), title: button.title, onSelect: () => { button.focus(); button.click(); }, onUntick }); // focused, so Escape closes what it opened
  };
  add('Animate', '.mod-button', '.active', off.motion);
  add('Link to sound', '.sound-button', '.active', off.sound);
  add('Link to sound, beat or MIDI…', '.param-link-button, .react-to > summary, .react-to.disabled', '.on, .on > *', off.link);
  const reset = bar.querySelector<HTMLButtonElement>('.parameter-reset'), line = bar.querySelector<HTMLInputElement>('input[type="range"]');
  if (reset || line) own.push({ kind: 'item', label: 'Reset', disabled: reset?.disabled || line?.disabled, onSelect: () => reset ? reset.click() : line!.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true })) });
  if (!own.length && !api) return;
  e.preventDefault(); e.stopPropagation();
  change({ x: e.clientX, y: e.clientY, ...d, api, own });
}

/** The rack's rows say themselves what can be done with them. */
export function askSettingWith(e: MouseEvent, d: { key: string; label: string }, own: MenuEntry[], api: KnobPinApi | null = null): void {
  e.preventDefault(); e.stopPropagation();
  change({ x: e.clientX, y: e.clientY, key: d.key, label: d.label, api, own });
}

export function KnobPinMenu() {
  const open = useSyncExternalStore(subscribe, () => asked), learning = useLearning() === LEARN;
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!learning) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') stopLearning(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [learning]);

  const learn = (a: Asked) => {
    setLabel(a.label);
    // Only the MIDImix's knobs count, and the MIDI preference stays as it is; anything else that moves keeps waiting.
    const midi = studioMidi(), release = midi.retain();
    const unlisten = midi.listen((bytes, port) => {
      const knob = knobFromMessage(bytes, isMidimix(port));
      if (knob === undefined) return;
      a.api!.set(knob, a.key);
      stopLearning();
    });
    holdLearning(LEARN, () => { unlisten(); release(); });
  };
  const pinned = open?.api ? pinnedKnobOf(open.api.pins, open.key) : undefined;
  return <>
    {open && <MapMenu className="lib-menu mm-menu" x={open.x} y={open.y} label={open.label} onClose={() => change(null)} entries={[
      ...open.own,
      ...(open.api ? [{ kind: 'item' as const, label: 'Map MIDI', onSelect: () => learn(open) }] : []),
      ...(pinned !== undefined ? [{ kind: 'item' as const, label: `Clear MIDI · knob ${pinned % 8 + 1}, row ${Math.floor(pinned / 8) + 1}`, onSelect: () => open.api!.set(pinned, null) }] : []),
    ]} />}
    {learning && <div className="mm-prompt" role="status">Move a knob for {label} · Esc cancels</div>}
  </>;
}
