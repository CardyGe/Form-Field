import { toggleOverlay } from '../ui/midi-follow-store';
import { unlessTyping, type Command, type Context, type Workspace } from './registry';

/** What the view keys ask the command views (search and the shortcut sheet) to do. */
export interface ViewApi {
  /** Opens the search, or closes it when it is open. */
  search(): void;
  /** Opens the shortcut sheet, or closes it when it is open. */
  shortcuts(): void;
}

/** What the workspace keys ask App to do: exactly what the header's Section buttons do, and the library panel docked on all four. */
export interface WorkspaceApi {
  go(to: Workspace): void;
  /** Shows the library panel, or collapses it to its strip. */
  toggleLibrary(): void;
}

// Not over the export dialog: it is modal, and its keys are its own.
const notExporting = (c: Context) => !c.exportOpen;

export function viewCommands(api: ViewApi): Command[] {
  return [
    // inText: ⌘K opens the search from a text field too, and closes it from its own field.
    { id: 'view.search', title: 'Search', group: 'View', keys: ['Mod+K'], when: notExporting, inText: true, aliases: ['Commands'], run: () => api.search() },
    { id: 'view.midimap', title: 'MIDI map', group: 'View', keys: ['Shift+Mod+M'], when: notExporting, aliases: ['MIDI', 'Controller', 'Knobs'], run: () => toggleOverlay() },
    { id: 'view.shortcuts', title: 'Shortcuts', group: 'View', keys: ['?'], when: notExporting, aliases: ['Keys', 'Help'], inText: true, run: unlessTyping(() => api.shortcuts()) },
  ];
}

/** ⌘1–⌘4, in the header's order, then L for the library. Live, Map and Perform wait while an export runs, as their buttons do; Studio never does. */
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
    { id: 'view.library', title: 'Library', group: 'View', keys: ['L'], aliases: ['Looks'], inText: true,
      // Focus mode in Create has no library to show.
      when: c => notExporting(c) && !(c.workspace === 'studio' && c.focusMode), run: unlessTyping(() => api.toggleLibrary()) },
  ];
}
