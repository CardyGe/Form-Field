import { keepsLetters } from '../map/keys';

export type Workspace = 'studio' | 'live' | 'map' | 'perform';
export interface Context { workspace: Workspace; typing: boolean; [key: string]: string | number | boolean | null }
export type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

export interface Command {
  id: string;                       // 'output.blackout', 'workspace.map', 'map.tool.rectangle'
  title: string;                    // shown in ⌘K, the menu and the sheet: one or two words
  group: 'File' | 'Edit' | 'View' | 'Output' | 'Tempo' | 'Map' | 'Perform' | 'Create' | 'Meridian';
  keys?: string[];                  // 'B', 'Mod+K', 'Shift+Mod+S', 'Space', 'Digit1', 'Escape', 'ArrowLeft'
  when?: (c: Context) => boolean;   // absent = always
  inText?: boolean;                 // fires while typing (only output.blackout, file and undo commands)
  hold?: boolean;                   // receives key-up as run(ctx, false)
  repeat?: boolean;                 // runs on auto-repeat too (holding ⌘Z keeps undoing)
  aliases?: string[];
  hidden?: boolean;                 // a held key only (Perform strips, Meridian moves): the sheet lists it, search and the menu skip it
  menu?: false;                     // left out of the application menu only, where a native item already does it (⌘A); search and the sheet keep it
  run: (c: Context, down: boolean, e?: KeyboardEvent) => void | boolean; // false = not handled, let the key through
}

/**
 * For a plain-key command that is `inText`, so it works with a slider or a checkbox focused: a text entry and a dropdown
 * still keep their letters. The key goes through to them.
 */
export const unlessTyping = (act: () => void): Command['run'] => (_c, _down, e) => { if (e && keepsLetters(e.target as HTMLElement | null)) return false; act(); };

export interface Registry {
  register(commands: Command[]): () => void;   // throws on duplicate id
  resolve(key: KeyLike, c: Context): Command | null;
  conflicts(c: Context): [string, string, string][]; // [key, idA, idB] where both are enabled in c
  all(): Command[];
  subscribe(fn: () => void): () => void;
}

const NAMED: Record<string, string> = {
  Space: 'Space', Escape: 'Escape', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
  ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\',
};

/** The page's platform first; Node's only where there is no navigator. */
export function isMac(): boolean {
  if (typeof navigator !== 'undefined') {
    const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || '';
    return /mac/i.test(platform);
  }
  return typeof process !== 'undefined' && process.platform === 'darwin';
}

/** Canonical key name: 'B', 'Shift+Mod+S', 'Space', 'Digit1', '?'. Letters and digits come from `code`.
 *  Modifier order: Shift+ Alt+ Ctrl+ (Mac) or Meta+ (elsewhere) Mod+. */
export function keyOf(e: KeyLike, opts: { mac?: boolean } = {}): string {
  const mac = opts.mac ?? isMac();
  const mod = mac ? e.metaKey : e.ctrlKey;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return 'Shift';
  let name: string;
  let shiftable = true;
  if (/^Key[A-Z]$/.test(e.code)) name = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) name = e.code;
  else if (NAMED[e.code]) name = NAMED[e.code];
  else { name = e.key; shiftable = false; } // punctuation: Shift is already in the produced character
  // The modifier that is not Mod still counts, so Ctrl+B on a Mac never fires a bare-B command.
  const other = mac ? (e.ctrlKey ? 'Ctrl+' : '') : (e.metaKey ? 'Meta+' : '');
  return (shiftable && e.shiftKey ? 'Shift+' : '') + (e.altKey ? 'Alt+' : '') + other + (mod ? 'Mod+' : '') + name;
}

/** Whether the command's `when` allows it in this context (typing aside). */
export const isEnabled = (cmd: Command, c: Context): boolean => !cmd.when || cmd.when(c);

export function createRegistry(): Registry {
  let commands: Command[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(fn => fn());

  const enabled = (key: string, c: Context): Command[] =>
    commands.filter(cmd => cmd.keys?.includes(key) && isEnabled(cmd, c) && (!c.typing || cmd.inText));

  return {
    register(added) {
      const seen = new Set(commands.map(cmd => cmd.id));
      for (const cmd of added) {
        if (seen.has(cmd.id)) throw new Error(`Duplicate command id: ${cmd.id}`);
        seen.add(cmd.id);
      }
      commands = [...commands, ...added];
      notify();
      return () => {
        const drop = new Set(added);
        commands = commands.filter(cmd => !drop.has(cmd));
        notify();
      };
    },
    resolve(key, c) {
      const hits = enabled(keyOf(key), c);
      return hits.length ? hits[hits.length - 1] : null; // later registrations win
    },
    conflicts(c) {
      const keys = new Set(commands.flatMap(cmd => cmd.keys ?? []));
      const out: [string, string, string][] = [];
      for (const key of keys) {
        const hits = enabled(key, c);
        for (let i = 1; i < hits.length; i++) out.push([key, hits[i - 1].id, hits[i].id]);
      }
      return out;
    },
    all: () => commands.slice(),
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}
