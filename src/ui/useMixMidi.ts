/**
 * The MIDImix as a mixer: its master fader crosses the decks, faders 1 and 2 are their levels and fader 8 is how hard the
 * effects hold. The Mute buttons switch the master effects, Rec Arm 1 mixes over and Rec Arm 8 takes hold or lets go.
 * The knobs play the rack, as everywhere. A fader never makes the picture jump (rack/pickup).
 */
import { useEffect, useRef } from 'react';
import { mixSession } from '../mix/session';
import { effectsDefinitions } from '../live/effects';
import { MIDIMIX_ARM_NOTES, MIDIMIX_MASTER_CC, MIDIMIX_MUTE_NOTES, MIDIMIX_STRIP_CCS, isMidimix } from '../react/midimix';
import { studioMidi } from '../react/engine';
import { ScaledPickup } from '../rack/pickup';
import { finishRackEffects, muteFinishEffect } from './finish-rack';
import type { Hands } from '../mix/mix';

const FADER = 3, faderOf = (strip: number) => MIDIMIX_STRIP_CCS[strip] + FADER;
const HANDLES: Readonly<Record<number, { id: string; read(h: Hands): number; set(at: number, h: Hands): Partial<Hands> }>> = {
  [MIDIMIX_MASTER_CC]: { id: 'fader', read: h => h.fader, set: fader => ({ fader }) },
  [faderOf(0)]: { id: 'one', read: h => h.levels[0], set: (at, h) => ({ levels: [at, h.levels[1]] }) },
  [faderOf(1)]: { id: 'two', read: h => h.levels[1], set: (at, h) => ({ levels: [h.levels[0], at] }) },
  [faderOf(7)]: { id: 'grip', read: h => h.grip, set: grip => ({ grip }) },
};
export const MIX_FADERS = ['Fader 1 · Deck 1', 'Fader 2 · Deck 2', 'Fader 8 · Hold', 'Master · Crossfader'].map(label => ({ label }));

export function useMixMidi(active: boolean, /** Controls a link listens to: those are theirs. */ taken: ReadonlySet<number>): void {
  const theirs = useRef(taken);
  theirs.current = taken;
  useEffect(() => {
    if (!active) return;
    const midi = studioMidi(), release = midi.retain(), pickup = new ScaledPickup();
    let input: MIDIInput | undefined;
    const unwatch = midi.watchPorts(() => { const ports = midi.inputs, next = input && ports.includes(input) ? input : ports.find(isMidimix); if (input !== next) { input = next; pickup.reset(); } });
    const unlisten = midi.listen((bytes, port) => {
      if (port !== input || bytes.length !== 3) return;
      const [status, number, value] = bytes;
      if (status === 0x90 && value > 0) {
        const effect = MIDIMIX_MUTE_NOTES.indexOf(number);
        if (effect >= 0) mixSession.editMaster(l => { const definitions = effectsDefinitions(l), item = finishRackEffects(l, definitions)[effect]; return item ? muteFinishEffect(l, item, definitions) : l; });
        else if (number === MIDIMIX_ARM_NOTES[0]) mixSession.mixOver();
        else if (number === MIDIMIX_ARM_NOTES[7]) mixSession.toggleHold();
        return;
      }
      const handle = status === 0xb0 ? HANDLES[number] : undefined;
      if (!handle) return;
      if (theirs.current.has(number)) { pickup.forget(number); return; }
      const hands = mixSession.hands(), at = pickup.move(number, handle.id, value / 127, handle.read(hands));
      if (at !== undefined) mixSession.setHands(handle.set(at, hands));
    });
    return () => { unlisten(); unwatch(); release(); };
  }, [active]);
}
