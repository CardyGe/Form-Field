/** The factory MIDImix layout, read from the real device. Each strip sends its top, middle and bottom knob, then its fader. */
export const MIDIMIX_STRIP_CCS = [16, 20, 24, 28, 46, 50, 54, 58] as const;
export const MIDIMIX_MASTER_CC = 62;
/** Mute is the top button of each strip, Rec Arm the bottom. Holding Solo makes Mute send the next note up. */
export const MIDIMIX_MUTE_NOTES = MIDIMIX_STRIP_CCS.map((_, strip) => 1 + strip * 3);
export const MIDIMIX_SOLO_MUTE_NOTES = MIDIMIX_MUTE_NOTES.map(note => note + 1);
export const MIDIMIX_ARM_NOTES = MIDIMIX_MUTE_NOTES.map(note => note + 2);
export const MIDIMIX_BANK_LEFT = 25, MIDIMIX_BANK_RIGHT = 26, MIDIMIX_SOLO = 27;

export function isMidimix(port: Pick<MIDIPort, 'name'>): boolean {
  return /^(?:akai)?midimix$/.test((port.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));
}
