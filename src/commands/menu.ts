import { isEnabled, type Command, type Context } from './registry';

/** `enabled` is set when the model is built for a context: false greys the item out where no command with its title runs. */
export interface MenuItem { id: string; title: string; accelerator?: string; enabled?: boolean }
export interface MenuGroup { label: string; items: MenuItem[] }

/** The groups the application menu shows, in its order. The rest (Map, Perform, Create, Meridian) live on their screens. */
const MENU_GROUPS: Command['group'][] = ['File', 'Edit', 'View', 'Output', 'Tempo'];

const NAMES: Record<string, string> = { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', '?': 'Shift+/' };

/** A command key as an Electron accelerator: 'Shift+Mod+S' → 'Shift+CmdOrCtrl+S', 'Mod+Digit1' → 'CmdOrCtrl+1', '?' → 'Shift+/'. */
export function accelerator(key: string): string {
  const parts = key.split('+');
  // '+' itself would split to empty parts; no command uses it.
  const name = parts.pop()!;
  const mods = parts.map(m => (m === 'Mod' ? 'CmdOrCtrl' : m === 'Meta' ? 'Super' : m));
  const last = NAMES[name] ?? name.replace(/^Digit(\d)$/, '$1');
  return [...mods, last].join('+');
}

/**
 * The application menu, from the command list. Hidden commands, and those marked `menu: false`, are left out; a command's first key is its accelerator
 * only when it carries ⌘ (⌘K, ⇧⌘S); every other key (B, ?, Space, F, Esc) shows in search and the sheet only.
 * The same title in one group is one item (Undo from Studio, Map and Perform): the renderer runs whichever is enabled.
 * With a context, each item says whether any command behind it is enabled there.
 */
export function menuModel(all: Command[], c?: Context): MenuGroup[] {
  const groups: MenuGroup[] = [];
  for (const label of MENU_GROUPS) {
    const items: MenuItem[] = [], seen = new Set<string>();
    for (const command of all) {
      if (command.group !== label || command.hidden || command.menu === false || seen.has(command.title)) continue;
      seen.add(command.title);
      // Only ⌘ keys: any other key in the native menu could stand between the operator and a text field.
      const first = command.keys?.find((key, i) => i === 0 && key.includes('Mod+'));
      const item: MenuItem = first ? { id: command.id, title: command.title, accelerator: accelerator(first) } : { id: command.id, title: command.title };
      if (c) item.enabled = all.some(other => other.group === label && other.title === command.title && isEnabled(other, c));
      items.push(item);
    }
    if (items.length) groups.push({ label, items });
  }
  return groups;
}
