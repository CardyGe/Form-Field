import { useEffect, useRef, useState } from 'react';
import { MidimixLights } from '../morphogen/midimix-lights';
import type { MidimixStatus } from '../morphogen/midimix-mode';
import { studioMidi } from '../react/engine';

/**
 * While Morphogen is the Live look, the MIDImix plays it: its messages reach the signals even with the MIDI preference off,
 * and its button lights show the look playing and Hold. The lights go dark when Morphogen leaves.
 */
export function useMorphogenMidimix(on: boolean, read: () => MidimixStatus | null | undefined): MidimixStatus | null {
  const reader = useRef(read);
  reader.current = read;
  const [shown, setShown] = useState<MidimixStatus | null>(null);
  useEffect(() => {
    if (!on) return;
    const midi = studioMidi(), release = midi.feed(), lights = new MidimixLights(midi);
    let last = '';
    const timer = setInterval(() => {
      const status = reader.current() ?? null, key = JSON.stringify(status);
      modeOn = !!status?.active;
      lights.show(status);
      if (key !== last) { last = key; setShown(status); }
    }, 100);
    return () => { clearInterval(timer); modeOn = false; setShown(null); lights.off(); release(); };
  }, [on]);
  return shown;
}

let modeOn = false;
/** Whether Morphogen mode is playing from the MIDImix, so Map can leave Morphogen's knobs to it. */
export const morphogenModeOn = (): boolean => modeOn;
/** Perform has no lights of its own to drive, but its knobs still have to leave Morphogen's alone while the mode plays. */
export function useMorphogenModeFlag(active: boolean): void {
  useEffect(() => { modeOn = active; return () => { modeOn = false; }; }, [active]);
}
