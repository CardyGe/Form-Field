import { useEffect, useMemo, useRef } from 'react';
import { MIDIMIX_BANK_LEFT, MIDIMIX_BANK_RIGHT, isMidimix } from '../react/midimix';
import { studioMidi } from '../react/engine';
import { isMorphogenCc } from '../map/midimix';
import { knobOfCc } from '../map/knob-layout';
import { rackEffects, rackKnobs, type RackKnob } from '../rack/knobs';
import { effectOf, readSetting, turnDial, type DeviceId } from '../rack/dials';
import { ScaledPickup } from '../rack/pickup';
import { visibleParameterDefinitions } from '../core/project';
import type { Layer } from '../shared/types';
import { performService } from '../perform/service';
import { getFollow, publishFollow } from './midi-follow-store';
import { morphogenModeOn } from './useMorphogenMidimix';
import { rackState, selectDevice, useRack } from './rack/rack-store';
import { useLearning } from './react-learn';

/** Turns closer together than this are one step of Undo. */
const ONE_TURN_MS = 400;

/**
 * The MIDImix plays Create's rack: the selected device's dials, its next settings and the effect amounts. Turns go in once a
 * frame as ordinary edits, and a knob never makes the picture jump (rack/pickup). The Bank buttons step through the devices.
 */
export function useCreateKnobs({ active, layer, taken, read, edit, onStart, onEnd }: {
  /** Create is on screen, with nothing over it that would be edited unseen. */ active: boolean;
  /** The controls a link or a trigger listens to: those are theirs. */ taken: ReadonlySet<number>;
  layer: Layer | undefined; /** The selected layer as it is this moment, ahead of the next render. */ read: () => Layer | undefined;
  edit: (change: (l: Layer) => Layer) => void; onStart: () => void; onEnd: () => void;
}): void {
  const { device, sets } = useRack(), learning = useLearning() !== null, on = active && !learning;
  const shown = useMemo(() => {
    if (!layer) return null;
    const effects = rackEffects(layer, visibleParameterDefinitions(layer), sets), ids: DeviceId[] = ['src', ...effects.map(e => e.id), 'layer'];
    const at = ids.includes(device) ? device : 'src';
    return { ids, at, knobs: rackKnobs(layer, at, effects, sets) };
  }, [layer, device, sets]);
  const latest = useRef({ on, taken, read, edit, onStart, onEnd, shown });
  latest.current = { on, taken, read, edit, onStart, onEnd, shown };

  useEffect(() => {
    if (!active) return;
    if (!layer || !shown) return publishFollow({ surface: 'create', title: '', note: 'Add a layer first', slots: Array(24).fill(null), kinds: Array(24).fill(null), values: [], turn: [], waiting: [], pinned: [], faders: [] });
    const usable = (k: RackKnob | null) => k && !k.state.moving && !taken.has(k.cc) && !(morphogenModeOn() && isMorphogenCc(k.cc)) ? k : null, knobs = shown.knobs.map(usable);
    const title = shown.at === 'src' ? layer.name : effectOf(shown.at)?.label ?? 'Layer';
    publishFollow({ surface: 'create', title, note: learning ? 'Knobs wait while a setting learns' : null, rows: [title, 'More', 'Effect amounts'],
      slots: knobs.map(k => { if (!k) return null; const d = k.state.targets[0].d; return { knob: k.knob, cc: k.cc, control: `Knob ${k.knob % 8 + 1} · ${['top', 'middle', 'bottom'][Math.floor(k.knob / 8)]}`, layer: 0, key: d.key, label: k.knob >= 16 ? effectOf(k.device)!.label : k.state.label, min: d.min, max: d.max, step: d.step }; }),
      kinds: Array(24).fill(null), values: knobs.map(k => k && readSetting(layer, k.state.targets[0].device, k.state.targets[0].d.key)), texts: knobs.map(k => k && k.state.read),
      turn: Array(24).fill(null), waiting: Array(24).fill(false), pinned: Array(24).fill(false), faders: [] });
  }, [active, layer, shown, learning, taken]);
  // Only what Create put there is cleared: Map and Perform publish their own.
  useEffect(() => active ? () => { if (getFollow()?.surface === 'create') publishFollow(null); } : undefined, [active]);

  useEffect(() => {
    if (!on) return;
    const midi = studioMidi(), release = midi.retain(), pickup = new ScaledPickup();
    const pending = new Map<number, { knob: RackKnob; at: number }>();
    let input: MIDIInput | undefined, frame = 0, held = false, rest: ReturnType<typeof setTimeout> | undefined;
    const knobsNow = () => {
      const now = latest.current.read(), { sets, device } = rackState();
      if (!now) return null;
      const effects = rackEffects(now, visibleParameterDefinitions(now), sets);
      return { layer: now, knobs: rackKnobs(now, ['src', 'layer'].includes(device) || effects.some(e => e.id === device) ? device : 'src', effects, sets) };
    };
    let known: ReturnType<typeof knobsNow> = null;
    const flush = () => {
      frame = 0;
      const turns = [...pending.values()]; pending.clear();
      latest.current.onStart();
      latest.current.edit(l => turns.reduce((to, { knob, at }) => turnDial(to, knob.state, at), l));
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
        const { shown: s } = latest.current;
        if (s && !morphogenModeOn() && !performService().running) selectDevice(s.ids[(s.ids.indexOf(s.at) + (bytes[1] === MIDIMIX_BANK_LEFT ? -1 : 1) + s.ids.length) % s.ids.length]);
        return;
      }
      if (bytes[0] !== 0xb0) return;
      const number = knobOfCc(bytes[1]);
      if (number === undefined) return;
      if (latest.current.taken.has(bytes[1])) { pickup.forget(bytes[1]); return; }
      if (morphogenModeOn() && isMorphogenCc(bytes[1])) { pickup.forget(bytes[1]); return; }
      // Read afresh once a frame: a second turn before the picture is drawn carries on from the first.
      if (!frame || !known) known = knobsNow();
      const knob = known?.knobs[number];
      if (!knob || knob.state.moving) { pickup.move(bytes[1], '', bytes[2] / 127, 0); return; }
      const waiting = pending.get(bytes[1]);
      const at = pickup.move(bytes[1], knob.id, bytes[2] / 127, waiting?.knob.id === knob.id ? waiting.at : knob.state.at, knob.state.step);
      if (at === undefined) return;
      pending.set(bytes[1], { knob, at });
      if (!frame) frame = requestAnimationFrame(flush);
    });
    return () => { cancelAnimationFrame(frame); if (rest !== undefined) { clearTimeout(rest); latest.current.onEnd(); } window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); unlisten(); unwatch(); release(); };
  }, [on]);
}
