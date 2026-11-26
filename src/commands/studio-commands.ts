import type { Command, Context } from './registry';

/** What Studio's keys ask App to do. */
export interface StudioApi {
  save(asNew: boolean): void;
  open(): void;
  newProject(): void;
  undo(): void;
  redo(): void;
  togglePlaying(): void;
  toggleFocus(): void;
  toggleLibrary(): void;
  toggleInspector(): void;
  /** Closes an open popover, or leaves focus mode when not typing. True when it handled something. */
  escape(typing?: boolean): boolean;
}

// Studio's keys rest on the other screens and while the export dialog is open.
const studio = (c: Context) => c.workspace === 'studio' && !c.exportOpen;

export function studioCommands(api: StudioApi): Command[] {
  return [
    { id: 'file.save', title: 'Save', group: 'File', keys: ['Mod+S'], when: studio, inText: true, run: () => api.save(false) },
    { id: 'file.saveAs', title: 'Save As', group: 'File', keys: ['Shift+Mod+S'], when: studio, inText: true, run: () => api.save(true) },
    { id: 'file.open', title: 'Open', group: 'File', keys: ['Mod+O'], when: studio, inText: true, run: () => api.open() },
    { id: 'file.new', title: 'New', group: 'File', keys: ['Mod+N'], when: c => studio(c) && !c.exporting, inText: true, run: () => api.newProject() },
    // Not inText: in a text field, the field's own undo wins.
    { id: 'edit.undo', title: 'Undo', group: 'Edit', keys: ['Mod+Z'], when: studio, repeat: true, run: () => api.undo() },
    { id: 'edit.redo', title: 'Redo', group: 'Edit', keys: ['Shift+Mod+Z'], when: studio, repeat: true, run: () => api.redo() },
    { id: 'studio.play', title: 'Play', group: 'View', keys: ['Space'], when: c => studio(c) && c.focusTag !== 'BUTTON' && c.focusTag !== 'SUMMARY', run: () => api.togglePlaying() },
    { id: 'view.focus', title: 'Focus', group: 'View', keys: ['F'], when: studio, run: () => api.toggleFocus() },
    { id: 'view.library', title: 'Library', group: 'View', keys: ['L'], when: studio, run: () => api.toggleLibrary() },
    { id: 'view.inspector', title: 'Inspector', group: 'View', keys: ['I'], when: c => studio(c) && !c.focusMode, run: () => api.toggleInspector() },
    // In text too: Escape closes the library while its search box has focus.
    { id: 'view.escape', title: 'Close', group: 'View', keys: ['Escape'], when: studio, inText: true, run: c => api.escape(c.typing) },
  ];
}
