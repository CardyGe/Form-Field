import type { Command, Context } from './registry';
import { isTextEntry } from '../map/keys';
import { viewKeyBlocked } from './view-key-target';

/** What Mix's keys ask of the mixer. */
export interface MixKeyApi {
  mixOver(): void; toggleHold(): void;
  /** The effect in this place of the bank, from 0. */
  pad(at: number): void;
  edit(part: 0 | 1 | 'master'): void;
  undo(): void; redo(): void;
}

const mix = (c: Context) => c.workspace === 'mix';

export function mixCommands(api: MixKeyApi): Command[] {
  /** Not while a name is typed or a menu is chosen from. */
  const key = (id: string, title: string, keys: string[], run: () => void, more: Partial<Command> = {}): Command =>
    ({ id, title, group: 'Mix', keys, when: mix, inText: true, run: (_c, _down, e) => { if (e && viewKeyBlocked(e.target)) return false; if (!e?.repeat) run(); }, ...more });
  const edit = (id: string, title: string, keys: string[], run: () => void): Command =>
    ({ id, title, group: 'Edit', keys, when: mix, inText: true, repeat: true, run: (_c, _down, e) => { if (e && isTextEntry(e.target as HTMLElement | null)) return false; run(); } });
  return [
    // Always Mix over, on a focused button too, as Space is always Tap in Map: a look just clicked in the library would otherwise
    // load again. Held, so the key coming up does not press the button either; Enter presses it.
    key('mix.over', 'Mix over', ['Space'], () => api.mixOver(), { aliases: ['Crossfade', 'Transition'], hold: true,
      run: (_c, down, e) => {
        if (e && viewKeyBlocked(e.target)) return false;
        if (!down) { e?.preventDefault(); return; }
        api.mixOver();
        return true;
      } }),
    key('mix.hold', 'Take hold', ['H'], () => api.toggleHold(), { aliases: ['Let go', 'Master effects'] }),
    key('mix.one', 'Deck 1', ['Digit1'], () => api.edit(0)),
    key('mix.two', 'Deck 2', ['Digit2'], () => api.edit(1)),
    key('mix.master', 'Master effects', ['Digit3'], () => api.edit('master')),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => key(`mix.pad${n}`, `Effect ${n}`, [`Shift+Digit${n}`], () => api.pad(n - 1))),
    edit('mix.undo', 'Undo', ['Mod+Z'], () => api.undo()),
    edit('mix.redo', 'Redo', ['Shift+Mod+Z'], () => api.redo()),
  ];
}
