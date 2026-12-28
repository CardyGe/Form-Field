import type { Command, Context } from './registry';

/**
 * The context for a command run by name (search or the menu): not typing, no dialog in the way, and no focused element.
 * Rules that leave a key to a focused button (Space on a button) are about the key, not the command.
 */
export const handContext = (c: Context): Context => ({ ...c, typing: false, commandDialog: false, focusTag: 'BODY' });

/** The groups in the order the shortcut sheet shows them. */
export const GROUP_ORDER: Command['group'][] = ['File', 'Edit', 'View', 'Output', 'Tempo', 'Create', 'Meridian', 'Map', 'Perform', 'Mix'];

const NAMED: Record<string, string> = {
  Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Enter: '↩', Backspace: '⌫', Delete: '⌦', Tab: 'Tab', Shift: '⇧',
};
// Mac order: Control, Option, Shift, Command.
const MODS: [string, string][] = [['Ctrl', '⌃'], ['Alt', '⌥'], ['Shift', '⇧'], ['Mod', '⌘'], ['Meta', '⌘']];

function glyph(key: string): string {
  const parts = key.split(/\+(?=.)/), name = parts.pop()!; // '+' may be the key itself
  const mods = MODS.filter(([m]) => parts.includes(m)).map(([, g]) => g).join('');
  return mods + (NAMED[name] ?? name.replace(/^Digit(\d)$/, '$1'));
}

/**
 * A command's keys in mac glyphs, '⇧⌘S'. A key that also works with Shift reads once ('Space', not 'Space ⇧Space'),
 * and two keys that read the same (the top-row 1 and the keypad 1) read once.
 */
export function keyGlyphs(keys: string[]): string {
  const set = new Set(keys);
  const shown = keys.filter(key => !(key.startsWith('Shift+') && set.has(key.slice(6))));
  return [...new Set(shown.map(glyph))].join(' ');
}

/** Lower is better; null is no match. Title first, then aliases and group; letters in order count last. */
function score(command: Command, q: string): number | null {
  const title = command.title.toLowerCase(), others = [...(command.aliases ?? []), command.group].map(s => s.toLowerCase());
  if (title.startsWith(q)) return 0;
  if (title.split(/\s+/).some(word => word.startsWith(q))) return 1;
  if (title.includes(q)) return 2;
  if (others.some(s => s.startsWith(q))) return 3;
  if (others.some(s => s.includes(q))) return 4;
  const inOrder = (s: string) => { let i = 0; for (const ch of s) if (ch === q[i]) i++; return i === q.length; };
  if (inOrder(title)) return 5;
  if (others.some(inOrder)) return 6;
  return null;
}

/** The best matches for the query, at most `limit`, in list order among equals. */
export function searchCommands(list: Command[], query: string, limit = 12): Command[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return list.slice(0, limit);
  return list.map((command, index) => ({ command, index, score: score(command, q) }))
    .filter((hit): hit is { command: Command; index: number; score: number } => hit.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit).map(hit => hit.command);
}
