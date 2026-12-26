import type { Command, Context } from './registry';
import { viewKeyBlocked } from './view-key-target';
import { isTextEntry } from '../map/keys';

/** What Studio's keys ask App to do. */
export interface StudioApi {
  save(asNew: boolean): void;
  open(): void;
  newProject(): void;
  undo(): void;
  redo(): void;
  togglePlaying(): void;
  toggleFocus(): void;
  toggleInspector(): void;
  toggleSidePanel(): void;
  /** Closes the variation settings, or leaves focus mode when not typing. True when it handled something. */
  escape(typing?: boolean): boolean;
}

// Studio's keys rest on the other screens and while the export dialog is open.
const studio = (c: Context) => c.workspace === 'studio' && !c.exportOpen;

export function studioCommands(api: StudioApi): Command[] {
  return [
    { id: 'file.save', title: 'Save', group: 'File', keys: ['Mod+S'], when: studio, inText: true, run: () => api.save(false) },
    { id: 'file.saveAs', title: 'Save as', group: 'File', keys: ['Shift+Mod+S'], when: studio, inText: true, run: () => api.save(true) },
    { id: 'file.open', title: 'Open', group: 'File', keys: ['Mod+O'], when: studio, inText: true, run: () => api.open() },
    { id: 'file.new', title: 'New', group: 'File', keys: ['Mod+N'], when: c => studio(c) && !c.exporting, inText: true, run: () => api.newProject() },
    // inText so a focused dropdown or slider still undoes the composition; in a text entry the field's own undo wins.
    { id: 'edit.undo', title: 'Undo', group: 'Edit', keys: ['Mod+Z'], when: studio, inText: true, repeat: true,
      run: (_c, _down, e) => { if (e && isTextEntry(e.target as HTMLElement | null)) return false; api.undo(); } },
    { id: 'edit.redo', title: 'Redo', group: 'Edit', keys: ['Shift+Mod+Z'], when: studio, inText: true, repeat: true,
      run: (_c, _down, e) => { if (e && isTextEntry(e.target as HTMLElement | null)) return false; api.redo(); } },
    { id: 'studio.play', title: 'Play', group: 'View', keys: ['Space'], when: c => studio(c) && c.focusTag !== 'BUTTON' && c.focusTag !== 'SUMMARY', inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target, true)) return false; api.togglePlaying(); } },
    { id: 'view.focus', title: 'Focus', group: 'View', keys: ['F'], when: studio, inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target)) return false; api.toggleFocus(); } },
    { id: 'view.inspector', title: 'Settings', group: 'View', keys: ['I'], aliases: ['Inspector', 'Rack', 'Devices'], when: c => studio(c) && !c.focusMode, inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target)) return false; api.toggleInspector(); } },
    { id: 'view.sidepanel', title: 'Side panel', group: 'View', keys: [], when: c => studio(c) && !c.focusMode, aliases: ['Rack', 'Inspector', 'Settings'], run: () => api.toggleSidePanel() },
    // In text too: Escape closes the variation settings while one of their controls has focus.
    // Hidden: a key, not something to look up or pick from the menu (from there it would close nothing on its own).
    { id: 'view.escape', title: 'Close', group: 'View', keys: ['Escape'], when: studio, inText: true, hidden: true, run: c => api.escape(c.typing) },
  ];
}
