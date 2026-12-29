import { viewKeyBlocked } from './view-key-target';
import { toggleOverlay } from '../ui/midi-follow-store';
import type { Command, Context, Workspace } from './registry';

/** What the view keys ask the command views (search and the shortcut sheet) to do. */
export interface ViewApi {
  /** Opens the search, or closes it when it is open. */
  search(): void;
  /** Opens the shortcut sheet, or closes it when it is open. */
  shortcuts(): void;
  /** Opens the app's colour schemes, or closes them. */
  colours(): void;
}

/** What the workspace keys ask App to do: exactly what the header's Section buttons do, and the library panel docked on all of them. */
export interface WorkspaceApi {
  go(to: Workspace): void;
  /** Shows the library panel, or collapses it to its strip. */
  toggleLibrary(): void;
  /** Shows the library's effects, for the layer or shape whose rack is up. */
  addEffect(): void;
}

// Not over the export dialog: it is modal, and its keys are its own.
const notExporting = (c: Context) => !c.exportOpen;

export function viewCommands(api: ViewApi): Command[] {
  return [
    // inText: ⌘K opens the search from a text field too, and closes it from its own field.
    { id: 'view.search', title: 'Search', group: 'View', keys: ['Mod+K'], when: notExporting, inText: true, aliases: ['Commands'], run: () => api.search() },
    { id: 'view.midimap', title: 'MIDI map', group: 'View', keys: ['Shift+Mod+M'], when: notExporting, aliases: ['MIDI', 'Controller', 'Knobs'], run: () => toggleOverlay() },
    // The top bar holds the menu, and Create's focus mode has no top bar.
    { id: 'view.colours', title: 'Colours', group: 'View', keys: [], when: c => notExporting(c) && !(c.workspace === 'studio' && c.focusMode), aliases: ['Colors', 'Theme', 'Scheme', 'Appearance', 'Dark'], run: () => api.colours() },
    { id: 'view.shortcuts', title: 'Shortcuts', group: 'View', keys: ['?'], when: notExporting, aliases: ['Keys', 'Help'], inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target)) return false; api.shortcuts(); } },
  ];
}

/** ⌘1–⌘5, in the header's order, then L for the library. All but Studio wait while an export runs, as their buttons do. */
export function workspaceCommands(api: WorkspaceApi): Command[] {
  const go = (to: Workspace, title: string, n: number, aliases: string[]): Command => ({
    id: `workspace.${to}`, title, group: 'View', keys: [`Mod+Digit${n}`], inText: true, aliases,
    ...(to === 'studio' ? {} : { when: (c: Context) => !c.exporting }),
    run: () => api.go(to),
  });
  return [
    go('studio', 'Create', 1, ['Studio']),
    go('live', 'Camera', 2, ['Live']),
    go('map', 'Map', 3, ['Mapping']),
    go('perform', 'Perform', 4, ['Show']),
    go('mix', 'Mix', 5, ['DJ', 'Decks', 'Crossfade']),
    { id: 'view.effects', title: 'Add effect', group: 'View', keys: [], aliases: ['Effects', 'Finish', 'FX'],
      when: c => notExporting(c) && (c.workspace === 'studio' ? !c.focusMode : c.workspace === 'map' || c.workspace === 'mix'), run: () => api.addEffect() },
    { id: 'view.library', title: 'Library', group: 'View', keys: ['L'], aliases: ['Looks'],
      // Only Create's focus mode hides the library.
      when: c => notExporting(c) && !(c.workspace === 'studio' && c.focusMode), inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target)) return false; api.toggleLibrary(); } },
  ];
}
