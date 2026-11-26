import type { Command } from './registry';

/** What the output keys ask App to do. */
export interface OutputKeyApi {
  /** Toggles Blackout on whichever projector is open, and says which; 'none' when no projector is open. */
  blackout(): 'map' | 'live' | 'both' | 'none';
}

/** Blackout is B, on every screen except while typing in a text field, and from the projector windows (which relay it here). */
export function outputCommands(api: OutputKeyApi): Command[] {
  return [
    { id: 'output.blackout', title: 'Blackout', group: 'Output', keys: ['B'], run: () => { api.blackout(); } },
  ];
}
