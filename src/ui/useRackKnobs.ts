import { useEffect, useRef } from 'react';
import { MIDIMIX_BANK_LEFT, MIDIMIX_BANK_RIGHT, isMidimix } from '../react/midimix';
import { studioMidi } from '../react/engine';
import { isMorphogenCc } from '../map/midimix';
import { knobCc, knobOfCc } from '../map/knob-layout';
import { ScaledPickup } from '../rack/pickup';
import { dialState, effectOf, readSetting, turnDial, type DeviceId, type DialSets } from '../rack/dials';
import { rackKnobs, type RackKnob } from '../rack/knobs';
import type { FinishEffect } from './finish-rack';
import type { Layer } from '../shared/types';
import { performService } from '../perform/service';
import { morphogenModeOn } from './useMorphogenMidimix';
import { selectDevice } from './rack/rack-store';
import { snapPlain } from './rack/DialBox';
import type { PanelSpec, PlainDial } from './rack/PanelDevice';
import type { KnobSlot } from '../map/knob-layout';

/** Turns closer together than this are one step of Undo. */
const ONE_TURN_MS = 400;
/** One knob as it is this moment: what it plays, where that stands (0 to 1), and how to move it. */
export interface PlayedKnob { cc: number; /** Names what it plays, so a change of job is noticed. */ id: string; at: number; step: number; moving: boolean; turn(at: number): void;
  /** For the MIDI map. */ slot: Omit<KnobSlot, 'knob' | 'cc' | 'control' | 'layer'>; value: number; read: string }

export const layerKnob = (layer: Layer, k: RackKnob, edit: (change: (l: Layer) => Layer) => void, label = k.state.label): PlayedKnob => { const { d, device } = k.state.targets[0];
  return { cc: k.cc, id: k.id, at: k.state.at, step: k.state.step, moving: k.state.moving, turn: at => edit(l => { const now = dialState(l, k.device, k.dial); return now ? turnDial(l, now, at) : l; }),
    slot: { key: d.key, label, min: d.min, max: d.max, step: d.step }, value: readSetting(layer, device, d.key), read: k.state.read }; };
/** A device's own dials, on the top row. */
export const plainKnobs = (scope: string, dials: readonly PlainDial[], rows = 1): (PlayedKnob | null)[] => Array.from({ length: rows * 8 }, (_, i) => { const d = dials[i], reach = d ? d.max - d.min : 1;
  return d ? { cc: knobCc(i), id: `${scope} ${d.key}`, at: (d.value - d.min) / reach, step: d.step / reach, moving: !!d.moving, turn: at => d.set(snapPlain(d, at)), slot: { key: d.key, label: d.label, min: d.min, max: d.max, step: d.step }, value: d.value, read: String(Number(d.value.toFixed(2))) } : null; });
/** What the knobs play over the chosen device: an effect as in Create; a panel's own dials, and over no instrument its next ones and the effect amounts too. */
export function chainKnobs({ layer, played, panels, effects, sets, edit, scope, instrument }: { layer: Layer; played: DeviceId; panels: readonly PanelSpec[]; effects: readonly FinishEffect[]; sets: DialSets; edit: (change: (l: Layer) => Layer) => void; scope: string; instrument: boolean }): (PlayedKnob | null)[] {
  const own = panels.find(p => p.id === played), of = (device: DeviceId) => rackKnobs(layer, device, effects, sets).map(k => k && layerKnob(layer, k, edit, k.knob >= 16 ? effectOf(k.device)!.label : undefined));
  if (!own) return of(played);
  if (instrument) return plainKnobs(`${scope} ${own.id}`, own.dials ?? []);
  return [...plainKnobs(`${scope} ${own.id}`, own.dials ?? [], 2), ...effects.length ? of(effects[0].id).slice(16) : Array(8).fill(null)];
}
/** A knob nobody else has: no link listens to it, nothing moves its setting, and Morphogen is not playing it. */
export const usableKnob = (k: PlayedKnob | null, taken: ReadonlySet<number>): PlayedKnob | null => k && !k.moving && !taken.has(k.cc) && !(morphogenModeOn() && isMorphogenCc(k.cc)) ? k : null;
export const knobSlot = (k: PlayedKnob | null): KnobSlot | null => { if (!k) return null; const knob = knobOfCc(k.cc)!; return { knob, cc: k.cc, control: `Knob ${knob % 8 + 1} · ${['top', 'middle', 'bottom'][Math.floor(knob / 8)]}`, layer: 0, ...k.slot }; };

/**
 * The MIDImix plays a rack. Turns go in once a frame as ordinary edits, and a knob never makes the picture jump
 * (rack/pickup). The Bank buttons step through the devices.
 */
export function useRackKnobs({ active: on, taken, read, ids, at, onStart, onEnd }: {
  active: boolean; /** The controls a link or a trigger listens to: those are theirs. */ taken: ReadonlySet<number>;
  /** The 24 knobs as they stand this moment, ahead of the next render. */ read: () => readonly (PlayedKnob | null)[];
  /** The devices in their order, and the chosen one. */ ids: readonly DeviceId[]; at: DeviceId; onStart: () => void; onEnd: () => void;
}): void {
  const latest = useRef({ taken, read, onStart, onEnd, ids, at });
  latest.current = { taken, read, onStart, onEnd, ids, at };

  useEffect(() => {
    if (!on) return;
    const midi = studioMidi(), release = midi.retain(), pickup = new ScaledPickup();
    const pending = new Map<number, { knob: PlayedKnob; at: number }>();
    let input: MIDIInput | undefined, frame = 0, held = false, rest: ReturnType<typeof setTimeout> | undefined;
    let known: readonly (PlayedKnob | null)[] = [];
    const flush = () => {
      frame = 0;
      const turns = [...pending.values()]; pending.clear();
      latest.current.onStart();
      for (const { knob, at } of turns) knob.turn(at);
      settle();
    };
    // A drag on screen that is still going keeps its own step of Undo.
    const settle = () => { clearTimeout(rest); rest = setTimeout(() => { if (held) settle(); else { rest = undefined; latest.current.onEnd(); } }, ONE_TURN_MS); };
    const down = () => { held = true; }, up = () => { held = false; };
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    const unwatch = midi.watchPorts(() => {
      const ports = midi.inputs, next = input && ports.includes(input) ? input : ports.find(isMidimix);
      if (input !== next) { input = next; pickup.reset(); }
    });
    const unlisten = midi.listen((bytes, port) => {
      if (port !== input || bytes.length !== 3) return;
      if (bytes[0] === 0x90 && bytes[2] > 0 && (bytes[1] === MIDIMIX_BANK_LEFT || bytes[1] === MIDIMIX_BANK_RIGHT)) {
        // Morphogen's own mode uses Bank right, and a running show has both.
        const { ids, at } = latest.current;
        if (ids.length && !morphogenModeOn() && !performService().running) selectDevice(ids[(ids.indexOf(at) + (bytes[1] === MIDIMIX_BANK_LEFT ? -1 : 1) + ids.length) % ids.length]);
        return;
      }
      if (bytes[0] !== 0xb0) return;
      const number = knobOfCc(bytes[1]);
      if (number === undefined) return;
      if (latest.current.taken.has(bytes[1])) { pickup.forget(bytes[1]); return; }
      if (morphogenModeOn() && isMorphogenCc(bytes[1])) { pickup.forget(bytes[1]); return; }
      // Read afresh once a frame: a second turn before the picture is drawn carries on from the first.
      if (!frame) known = latest.current.read();
      const knob = known[number];
      if (!knob || knob.moving) { pickup.move(bytes[1], '', bytes[2] / 127, 0); return; }
      const waiting = pending.get(bytes[1]);
      const at = pickup.move(bytes[1], knob.id, bytes[2] / 127, waiting?.knob.id === knob.id ? waiting.at : knob.at, knob.step);
      if (at === undefined) return;
      pending.set(bytes[1], { knob, at });
      if (!frame) frame = requestAnimationFrame(flush);
    });
    return () => { cancelAnimationFrame(frame); if (rest !== undefined) { clearTimeout(rest); latest.current.onEnd(); } window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); unlisten(); unwatch(); release(); };
  }, [on]);
}
