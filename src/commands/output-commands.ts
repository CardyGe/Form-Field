import type { Command } from './registry';
import { isTextEntry } from '../map/keys';

/** What the output keys ask App to do. */
export interface OutputKeyApi {
  /** Toggles Blackout on whichever projector is open, and says which; 'none' when no projector is open. */
  blackout(): 'map' | 'live' | 'both' | 'none';
}

/**
 * Blackout is B, on every screen except while typing in a text field, and from the projector windows (which relay it here).
 * `inText` so a focused slider, checkbox or dropdown never silences it; only a real text entry lets the b through to the field.
 */
export function outputCommands(api: OutputKeyApi): Command[] {
  return [
    { id: 'output.blackout', title: 'Blackout', group: 'Output', keys: ['B'], inText: true,
      run: (_c, _down, e) => { if (e && isTextEntry(e.target as HTMLElement | null)) return false; api.blackout(); } },
  ];
}
