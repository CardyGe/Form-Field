import type { Command, Context, Workspace } from './registry';

/** What the view keys ask the command views (search and the shortcut sheet) to do. */
export interface ViewApi {
  /** Opens the search, or closes it when it is open. */
  search(): void;
  /** Opens the shortcut sheet, or closes it when it is open. */
  shortcuts(): void;
}

/** What the workspace keys ask App to do: exactly what the header's Section buttons do. */
export interface WorkspaceApi {
  go(to: Workspace): void;
}

// Not over the export dialog: it is modal, and its keys are its own.
const notExporting = (c: Context) => !c.exportOpen;

export function viewCommands(api: ViewApi): Command[] {
  return [
    // inText: ⌘K opens the search from a text field too, and closes it from its own field.
    { id: 'view.search', title: 'Search', group: 'View', keys: ['Mod+K'], when: notExporting, inText: true, aliases: ['Commands'], run: () => api.search() },
    { id: 'view.shortcuts', title: 'Shortcuts', group: 'View', keys: ['?'], when: notExporting, aliases: ['Keys', 'Help'], run: () => api.shortcuts() },
  ];
}

/** ⌘1–⌘4, in the header's order. Live, Map and Perform wait while an export runs, as their buttons do; Studio never does. */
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
  ];
}
