import type { Command, Context, KeyLike } from './registry';
import { isTextEntry, type Shortcut } from '../map/keys';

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
// The top row and the number pad (its digits are keyed by the character) both pick scenes, as they always have.
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(n => [`Digit${n}`, `${n}`]);
// Run from the search or the menu there is no key: the commands that read one (scene, nudge) are hidden there.
const NO_KEY = { key: '', code: '', shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, repeat: false } as KeyboardEvent;

/** The scene a digit key picks, 1 to 9, read from the physical key so every layout (and Shift) picks the same scene. */
export function sceneNumber(e: Pick<KeyLike, 'code'>): number | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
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
    // Space is always Tap in Map, on a focused button too: it holds its key so the key-up is kept away and the button
    // never clicks. Only a text entry gets its space; inText so a focused slider, checkbox or dropdown still taps.
    cmd('map.tap', 'Tap', 'Tempo', withShift('Space'), 'tap', { inText: true, hold: true,
      run: (_c, down, e) => {
        if (e && isTextEntry(e.target as HTMLElement | null)) return false;
        if (!down) { e?.preventDefault(); return; }
        if (!e?.repeat) api.act('tap', e ?? NO_KEY);
        return true;
      } }),
    // Not inText: in a text field, the field's own undo wins. Holding them keeps undoing.
    cmd('map.undo', 'Undo', 'Edit', ['Mod+Z'], 'undo', { repeat: true }),
    cmd('map.redo', 'Redo', 'Edit', ['Shift+Mod+Z'], 'redo', { repeat: true }),
    cmd('map.duplicate', 'Duplicate', 'Edit', ['Mod+D'], 'duplicate'),
    // The Edit menu's own Select All (a native role) stands for it there, so the menu never lists it twice.
    cmd('map.selectAll', 'Select all', 'Edit', ['Mod+A'], 'select-all', { menu: false }),
    cmd('map.group', 'Group', 'Map', ['Mod+G'], 'group'),
    cmd('map.ungroup', 'Ungroup', 'Map', ['Shift+Mod+G'], 'ungroup'),
    cmd('map.deselect', 'Deselect', 'Map', withShift('Escape'), 'deselect'),
    cmd('map.snap', 'Snap', 'Map', ['Alt+S'], 'snap'),
    cmd('map.zoomIn', 'Zoom in', 'Map', ['Mod+=', 'Mod++'], 'zoom-in', { repeat: true }),
    cmd('map.zoomOut', 'Zoom out', 'Map', ['Mod+-'], 'zoom-out', { repeat: true }),
    cmd('map.zoomFit', 'Fit', 'Map', ['Mod+Digit0'], 'zoom-fit'),
    cmd('map.zoomSelection', 'Zoom selection', 'Map', ['Alt+Z'], 'zoom-selection'),
    cmd('map.close', 'Close outline', 'Map', withShift('Enter'), 'close', { when: stage }),
    cmd('map.delete', 'Delete', 'Edit', withShift('Delete', 'Backspace'), 'delete', { when: stage, repeat: true }),
    cmd('map.nextCorner', 'Next corner', 'Map', ['Tab'], 'next-corner', { when: stage, repeat: true }),
    cmd('map.previousCorner', 'Previous corner', 'Map', ['Shift+Tab'], 'previous-corner', { when: stage, repeat: true }),
    cmd('map.nextShape', 'Next shape', 'Map', ['Alt+Tab'], 'next-shape', { when: stage, repeat: true }),
    cmd('map.previousShape', 'Previous shape', 'Map', ['Shift+Alt+Tab'], 'previous-shape', { when: stage, repeat: true }),
    cmd('map.nudge', 'Nudge', 'Map', ARROWS, 'arrow', { repeat: true, hidden: true }),
  ];
}
