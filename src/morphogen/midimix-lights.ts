import { isMidimix, MIDIMIX_ARM_NOTES, MIDIMIX_MUTE_NOTES } from '../react/midimix';
import { MORPH_LOOKS } from './looks';
import type { MidimixStatus } from './midimix-mode';

/** The one status line both Live and Map show, so the performer can always see whether the MIDImix is playing Morphogen. */
export function midimixStatusText(status: MidimixStatus | null | undefined): string {
  if (!status?.active) return 'MIDImix: normal. Hold Solo and press Bank Right for Morphogen mode.';
  const playing = status.queued !== null ? ` · ${MORPH_LOOKS[status.queued]?.name} on the next beat`
    : status.look !== null ? ` · ${MORPH_LOOKS[status.look]?.name}` : '';
  return `MIDImix: Morphogen mode on${playing}${status.held && status.queued === null ? ' · Hold' : ''}`;
}

/** What the button lights show: the amber of the look playing, and Rec Arm 1 while Hold is on. */
export interface MidimixLightState { active: boolean; look: number | null; held: boolean }

const NOTES = [...MIDIMIX_MUTE_NOTES, ...MIDIMIX_ARM_NOTES];

/** Drives the MIDImix button lights for Morphogen mode, sending each light only when it changes. */
export class MidimixLights {
  private readonly lit = new Map<number, boolean>();
  private output: MIDIOutput | undefined;

  constructor(private readonly midi: { readonly outputs: MIDIOutput[] }) {}

  show(state: MidimixLightState | null): void {
    const on = state?.active ? state : null;
    this.set([...MIDIMIX_MUTE_NOTES.map((_, strip) => on?.look === strip), ...MIDIMIX_ARM_NOTES.map((_, strip) => strip === 0 && !!on?.held)]);
  }

  off(): void { this.set(NOTES.map(() => false)); }

  private set(desired: boolean[]): void {
    const output = this.midi.outputs.find(isMidimix);
    if (output !== this.output) { this.output = output; this.lit.clear(); }
    if (!output) return;
    for (const [index, note] of NOTES.entries()) {
      // A light not yet set is unknown (another screen may have lit it), so the first call sets every one.
      if (this.lit.get(note) === desired[index]) continue;
      try { output.send([0x90, note, desired[index] ? 127 : 0]); this.lit.set(note, desired[index]); }
      catch { break; } // The output can disappear before Web MIDI reports it.
    }
  }
}
