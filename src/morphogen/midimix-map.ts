import {
  MIDIMIX_ARM_NOTES, MIDIMIX_BANK_RIGHT, MIDIMIX_MASTER_CC, MIDIMIX_MUTE_NOTES, MIDIMIX_SOLO, MIDIMIX_STRIP_CCS,
} from '../react/midimix';

/** Which signal each physical MIDImix control sends. */
export interface MidimixMap {
  /** True once every control has been read from the real device. */
  confirmed: boolean;
  /** Three rows of eight knobs, top row first. */
  knobs: string[][];
  faders: string[];
  master: string;
  amber: string[];
  red: string[];
  solo: string;
  /** Pressed while Solo is held, switches Morphogen mode on or off. */
  modeSwitch: string;
}

/** What Morphogen mode needs to hear. Faders are left out on purpose: they keep their brightness job. */
export const midimixInputs = (map: MidimixMap): string[] => [...map.knobs[0], map.knobs[1][0], ...map.amber, ...map.red, map.solo, map.modeSwitch, 'tempo.bpm', 'tempo.beat'];

const cc = (n: number) => `midi.cc.1.${n}`, note = (n: number) => `midi.note.1.${n}`;

/**
 * The factory layout, read from the real MIDImix on 29 November 2026. Solo + Bank Right switches the mode, because the real
 * Send All sends only the knob and fader positions, never a button message.
 */
export const MIDIMIX_MAP: MidimixMap = {
  confirmed: true,
  knobs: [0, 1, 2].map(row => MIDIMIX_STRIP_CCS.map(first => cc(first + row))),
  faders: MIDIMIX_STRIP_CCS.map(first => cc(first + 3)),
  master: cc(MIDIMIX_MASTER_CC),
  amber: MIDIMIX_MUTE_NOTES.map(note),
  red: MIDIMIX_ARM_NOTES.map(note),
  solo: note(MIDIMIX_SOLO),
  modeSwitch: note(MIDIMIX_BANK_RIGHT),
};
