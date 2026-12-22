/** Right-click a setting, Map MIDI, move a knob: the knob is pinned to it. One menu and one prompt for the whole app. */
import { createContext, useEffect, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { canKnob, knobFromMessage } from '../map/knob-layout';
import { pinnedKnobOf } from '../map/knob-pins';
import { studioMidi } from '../react/engine';
import { isMidimix } from '../react/midimix';
import type { LayerKind, ParameterDefinition } from '../shared/types';
import MapMenu from './MapMenu';
import { holdLearning, stopLearning, useLearning } from './react-learn';

/** What a settings row needs to pin a knob: the instrument kind, its pins now, and a way to change one. */
export interface KnobPinApi { kind: LayerKind; pins: Readonly<Record<string, string>>; set(knob: number, key: string | null): void }
export const KnobPinContext = createContext<KnobPinApi | null>(null);

interface Asked { x: number; y: number; label: string; key: string; api: KnobPinApi }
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
  change({ x: e.clientX, y: e.clientY, label, key, api });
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
      a.api.set(knob, a.key);
      stopLearning();
    });
    holdLearning(LEARN, () => { unlisten(); release(); });
  };
  const pinned = open ? pinnedKnobOf(open.api.pins, open.key) : undefined;
  return <>
    {open && <MapMenu className="mm-menu" x={open.x} y={open.y} label={`Map ${open.label}`} onClose={() => change(null)} entries={[
      { kind: 'item', label: 'Map MIDI', onSelect: () => learn(open) },
      ...(pinned !== undefined ? [{ kind: 'item' as const, label: `Clear MIDI · knob ${pinned % 8 + 1}, row ${Math.floor(pinned / 8) + 1}`, onSelect: () => open.api.set(pinned, null) }] : []),
    ]} />}
    {learning && <div className="mm-prompt" role="status">Move a knob for {label} · Esc cancels</div>}
  </>;
}
