import type { Command, Context, KeyLike } from './registry';
import type { Shortcut } from '../map/keys';

/** What Map's keys ask MapPanel to do. The key event carries the scene digit, the arrow and Shift. */
export interface MapKeyApi {
  /** Acts on the shortcut as Map's key handler always has. True when it took the key (and kept its default away). */
  act(shortcut: Shortcut, e: KeyboardEvent): boolean;
}

// Map's keys rest on the other screens and while its menu or the look browser is open (they handle their own keys).
const map = (c: Context) => c.workspace === 'map' && !c.mapMenuOpen;
// Delete, Backspace, Tab and Enter act on shapes only while the stage has focus (or nothing does), never from a button.
// A key aimed at the body is on the stage even if focus went there without a focus event (its element was removed).
const stage = (c: Context) => map(c) && (!!c.mapOnStage || c.focusTag === 'BODY');
// Shift never changed what these keys ask for.
const withShift = (...keys: string[]) => keys.flatMap(key => [key, `Shift+${key}`]);
const ARROWS = withShift('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown');
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `Digit${n}`);
// Run from the search or the menu there is no key: the commands that read one (scene, nudge) are hidden there.
const NO_KEY = { key: '', code: '', shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, repeat: false } as KeyboardEvent;

/** The scene a digit key picks, 1 to 9, read from the physical key so every layout (and Shift) picks the same scene. */
export function sceneNumber(e: Pick<KeyLike, 'code'>): number | null {
  const m = /^Digit([1-9])$/.exec(e.code);
  return m ? Number(m[1]) : null;
}

export function mapCommands(api: MapKeyApi): Command[] {
  const cmd = (id: string, title: string, group: Command['group'], keys: string[], shortcut: Shortcut, more: Partial<Command> = {}): Command =>
    ({ id, title, group, keys, when: map, run: (_c, _down, e) => api.act(shortcut, e ?? NO_KEY), ...more });
  return [
    cmd('map.tool.select', 'Select', 'Map', withShift('V'), 'select'),
    cmd('map.tool.rectangle', 'Rectangle', 'Map', withShift('R'), 'rectangle'),
    cmd('map.tool.triangle', 'Triangle', 'Map', withShift('T'), 'triangle'),
    cmd('map.tool.ellipse', 'Ellipse', 'Map', withShift('E'), 'ellipse'),
    cmd('map.tool.pen', 'Pen', 'Map', withShift('P'), 'pen'),
    cmd('map.scene', 'Scene', 'Map', DIGITS, 'scene', { hidden: true }),
    // Space presses a focused button or opens a focused summary, so it taps only elsewhere.
    cmd('map.tap', 'Tap', 'Tempo', withShift('Space'), 'tap', { when: c => map(c) && c.focusTag !== 'BUTTON' && c.focusTag !== 'SUMMARY' }),
    // Not inText: in a text field, the field's own undo wins. Holding them keeps undoing.
    cmd('map.undo', 'Undo', 'Edit', ['Mod+Z'], 'undo', { repeat: true }),
    cmd('map.redo', 'Redo', 'Edit', ['Shift+Mod+Z'], 'redo', { repeat: true }),
    cmd('map.duplicate', 'Duplicate', 'Edit', ['Mod+D'], 'duplicate'),
    // The Edit menu's own Select All (a native role) stands for it there, so the menu never lists it twice.
    cmd('map.selectAll', 'Select all', 'Edit', ['Mod+A'], 'select-all', { menu: false }),
    cmd('map.group', 'Group', 'Map', ['Mod+G'], 'group'),
    cmd('map.ungroup', 'Ungroup', 'Map', ['Shift+Mod+G'], 'ungroup'),
    cmd('map.deselect', 'Deselect', 'Map', withShift('Escape'), 'deselect'),
    cmd('map.close', 'Close outline', 'Map', withShift('Enter'), 'close', { when: stage }),
    cmd('map.delete', 'Delete', 'Edit', withShift('Delete', 'Backspace'), 'delete', { when: stage, repeat: true }),
    cmd('map.nextCorner', 'Next corner', 'Map', ['Tab'], 'next-corner', { when: stage, repeat: true }),
    cmd('map.previousCorner', 'Previous corner', 'Map', ['Shift+Tab'], 'previous-corner', { when: stage, repeat: true }),
    cmd('map.nudge', 'Nudge', 'Map', ARROWS, 'arrow', { repeat: true, hidden: true }),
  ];
}
