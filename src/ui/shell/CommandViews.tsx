import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useCommandContext, useCommands, useContextKeys, useRegistry } from '../../commands/CommandProvider';
import { isEnabled, type Command, type Context } from '../../commands/registry';
import { viewCommands, type ViewApi } from '../../commands/view-commands';
import { menuModel } from '../../commands/menu';
import { handContext } from '../../commands/search';
import { CommandSearch } from './CommandSearch';
import MidiOverlay from '../MidiOverlay';
import { KnobPinMenu } from '../KnobPinMenu';
import { toggleColours } from './ColourMenu';
import { ShortcutSheet } from './ShortcutSheet';

/** A command run by hand (search or the menu): pressed, and a held one let go at once. */
function runOnce(command: Command, c: Context) {
  command.run(c, true);
  if (command.hold) command.run(c, false);
}

/**
 * The views over the command list: ⌘K search, the ? shortcut sheet and the application menu. One dialog at a time;
 * closing it gives focus back to where it was opened from, before a chosen command runs.
 * `menuContext` names what the menu's greyed items follow (the workspace, an export): a change rebuilds the menu.
 */
export function CommandViews({ menuContext = '' }: { menuContext?: string }) {
  const registry = useRegistry(), contextOf = useCommandContext();
  const [open, setOpen] = useState<'search' | 'sheet' | null>(null);
  const openRef = useRef(open), opener = useRef<HTMLElement | null>(null);
  openRef.current = open;
  // Re-read the list while a dialog is open, so it follows the screen.
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => registry.subscribe(refresh), [registry]);
  useContextKeys({ commandDialog: open !== null });

  const toggle = (kind: 'search' | 'sheet') => {
    if (openRef.current === kind) { setOpen(null); return; }
    if (!openRef.current) opener.current = document.activeElement as HTMLElement | null;
    setOpen(kind);
  };
  const api = useRef({} as ViewApi).current;
  Object.assign(api, { search: () => toggle('search'), shortcuts: () => toggle('sheet'), colours: toggleColours } satisfies ViewApi);
  useCommands(viewCommands(api), [api]);

  useLayoutEffect(() => {
    if (open !== null || !opener.current) return;
    const element = opener.current;
    opener.current = null;
    if (element.isConnected) element.focus();
  }, [open]);

  /** What a command run by name sees: the screen it was run on, as handContext describes. */
  const context = (target: Element | null): Context => handContext(contextOf(target));

  const runFromSearch = (command: Command) => {
    const c = context(opener.current);
    flushSync(() => setOpen(null)); // focus is back at the opener before the command runs
    runOnce(command, c);
  };

  // The menu: rebuilt from the list, and for the screen it is used on, when either changes, at most every 100 ms.
  // Each item is greyed where no command behind it runs, as a click from the menu would find it.
  const sendMenu = useRef<() => void>(() => {});
  useEffect(() => {
    const menu = window.studio?.menu;
    if (!menu) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => { clearTimeout(timer); timer = setTimeout(() => menu.set(menuModel(registry.all(), context(document.activeElement))), 100); };
    sendMenu.current = send;
    send();
    const off = registry.subscribe(send);
    return () => { clearTimeout(timer); off(); sendMenu.current = () => {}; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry]);
  useEffect(() => sendMenu.current(), [menuContext]);
  // A menu item names one command; whichever command with its group and title is enabled here runs (Undo on any screen).
  useEffect(() => window.studio?.menu?.onCommand(id => {
    const all = registry.all(), named = all.find(command => command.id === id);
    if (!named) return;
    if (openRef.current) flushSync(() => setOpen(null));
    const c = context(document.activeElement);
    const enabled = all.filter(command => command.group === named.group && command.title === named.title && isEnabled(command, c));
    const command = enabled[enabled.length - 1]; // later registrations win, as for keys
    if (command) runOnce(command, c);
  }), [registry]);

  const c = open === 'search' ? context(opener.current) : null;
  const dialog = open === 'sheet' ? <ShortcutSheet commands={registry.all()} onClose={() => setOpen(null)} />
    : c ? <CommandSearch commands={registry.all().filter(command => !command.hidden && command.id !== 'view.search' && isEnabled(command, c))} onRun={runFromSearch} onClose={() => setOpen(null)} />
    : null;
  return <>{dialog}<MidiOverlay /><KnobPinMenu /></>;
}
