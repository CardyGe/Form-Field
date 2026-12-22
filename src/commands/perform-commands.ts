import type { Command, Context } from './registry';
import type { ControlEvent } from '../perform/controls';
import { keyboardControl, keysBelongElsewhere } from '../ui/usePerform';
import { isTextEntry } from '../map/keys';

/** What Perform's keys ask the Perform screen to do. */
export interface PerformKeyApi {
  /** False while the show is stopped: then every Perform key but Space (tap) and undo lets the key through. */
  running(): boolean;
  press(c: ControlEvent): void;
  /** Ends a held control by its id ('amber-0', 'red-7', 'bankNext', 'solo', 'sendAll'); a control not held is left alone. */
  release(id: string): void;
  /** Lets go of a held control without ending it: a Send All cut off by Cmd or a lost focus never reads the controls. */
  drop(id: string): void;
  /** The show's tap during a show, else the shared tempo's. */
  tap(): void;
  follow(): void;
  undo(): void;
  redo(): void;
}

const perform = (c: Context) => c.workspace === 'perform';
/** Space (Tap) and ⌘Z work on a focused button, slider or dropdown too; only a text entry, or an open menu or dialog (where Space picks), keeps them. */
function keptByTextOrDialog(target: EventTarget | null): boolean {
  const el = target as (HTMLElement & { type?: string }) | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return isTextEntry(el) || !!el.closest?.('[role="menu"], [role="dialog"], dialog');
}
// Shift is Solo, and the controller never read Shift: every key means the same with it held.
const withShift = (key: string) => [key, `Shift+${key}`];
const RED = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I'];

/**
 * The keyboard as the MIDImix, plus Space (tap, always), F (Follow) and ⌘Z. The controller keys are hold commands: the key-up
 * ends the control, and the command list lets go of every held key on Cmd and on a lost focus.
 * They are `inText` because a focused slider or checkbox keeps the controller live; `keysBelongElsewhere` (a text field,
 * a menu or a dialog) then lets the key through, exactly as before.
 */
export function performCommands(api: PerformKeyApi): Command[] {
  /** A controller key. keyboardControl stays the one mapping from key to control. */
  const control = (id: string, title: string, key: string, held: ControlEvent): Command => {
    const releaseId = 'strip' in held ? `${held.kind}-${held.strip}` : held.kind === 'sendAllStart' ? 'sendAll' : held.kind;
    return {
      id, title, group: 'Perform', keys: key === 'Shift' ? ['Shift'] : withShift(key), when: perform, inText: true, hold: true, hidden: true,
      run: (_c, down, e) => {
        if (down) {
          if (!api.running() || !e) return false;
          const event = keyboardControl(e);
          if (!event) return false;
          api.press(event);
          return true;
        }
        // Let go by Cmd or a lost focus (no key event): a Send All cut off part-way does not finish.
        if (!e) { if (releaseId === 'sendAll') api.drop(releaseId); else api.release(releaseId); return; }
        if (api.running()) api.release(releaseId);
      },
    };
  };
  /**
   * Space and F act once per press. They hold their key so its key-up is kept away too: held on a focused button, Space must not also click it.
   * Space taps with the show stopped too (the shared tempo, as the top bar's Tap does); F follows only during a show.
   */
  const action = (id: string, title: string, key: string, act: () => void, always = false): Command => ({
    id, title, group: 'Tempo', keys: withShift(key), when: perform, inText: true, hold: true,
    run: (_c, down, e) => {
      if ((!always && !api.running()) || (e && (always ? keptByTextOrDialog(e.target) : keysBelongElsewhere(e.target)))) return false;
      if (down) { if (!e?.repeat) act(); } else e?.preventDefault();
    },
  });
  // Not run from a text field, a menu or a dialog: there the field's own undo wins.
  const edit = (id: string, title: string, key: string, act: () => void): Command => ({
    id, title, group: 'Edit', keys: [key], when: perform, inText: true, repeat: true,
    run: (_c, _down, e) => { if (e && keptByTextOrDialog(e.target)) return false; act(); },
  });
  return [
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => control(`perform.amber.${n}`, `Amber ${n}`, `Digit${n}`, { kind: 'amber', strip: n - 1, down: true })),
    ...RED.map((letter, i) => control(`perform.red.${i + 1}`, `Red ${i + 1}`, letter, { kind: 'red', strip: i, down: true })),
    control('perform.bankBack', 'Bank back', '[', { kind: 'bankBack', down: true }),
    control('perform.bankNext', 'Bank next', ']', { kind: 'bankNext', down: true }),
    control('perform.solo', 'Solo', 'Shift', { kind: 'solo', down: true }),
    control('perform.sendAll', 'Send all', '\\', { kind: 'sendAllStart' }),
    action('perform.tap', 'Tap', 'Space', () => api.tap(), true),
    action('perform.follow', 'Follow', 'F', () => api.follow()),
    edit('perform.undo', 'Undo', 'Mod+Z', () => api.undo()),
    edit('perform.redo', 'Redo', 'Shift+Mod+Z', () => api.redo()),
  ];
}
