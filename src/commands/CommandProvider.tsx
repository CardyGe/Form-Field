import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRegistry, keyOf, type Command, type Context, type Registry, type Workspace } from './registry';
import { isTypingTarget, keepsLetters } from '../map/keys';

type ContextValue = string | number | boolean | null;
type BaseContext = { workspace: Workspace; [key: string]: ContextValue };
type Target = { tagName?: string; type?: string; isContentEditable?: boolean } | null;

/** The window's key handling: one keydown, one keyup and one blur, all through the registry. */
export function createDispatcher(registry: Registry, base: () => BaseContext) {
  const held = new Map<string, Command>(); // event.code → the hold command it pressed
  const context = (target: Target): Context => ({
    ...base(), typing: isTypingTarget(target), focusTag: (target?.tagName ?? '').toUpperCase() || null,
  });
  // macOS does not deliver a letter's keyup while Cmd is down, so Cmd and blur let go of every held key.
  const releaseAll = () => {
    if (!held.size) return;
    const c = context(typeof document === 'undefined' ? null : document.activeElement as Target);
    const commands = [...held.values()];
    held.clear();
    for (const command of commands) command.run(c, false);
  };
  return {
    keydown(e: KeyboardEvent) {
      if (e.key === 'Meta') { releaseAll(); return; }
      if (held.has(e.code)) { e.preventDefault(); return; } // a held key repeating
      const c = context(e.target as Target);
      // While the search or the shortcut sheet is open, its field has the keys: B and Space type there; ⌘K still closes it.
      if (c.commandDialog && !keyOf(e).includes('Mod+')) return;
      const command = registry.resolve(e, c);
      if (!command) return;
      // A repeat of a key whose command does not repeat is still that command's key: keep the default away.
      // Not from a field being typed in: a plain key held there is the field's.
      if (e.repeat && !command.hold && !command.repeat) { if (keyOf(e).includes('Mod+') || !keepsLetters(e.target as Target)) e.preventDefault(); return; }
      if (command.run(c, true, e) === false) return;
      e.preventDefault();
      if (command.hold) held.set(e.code, command);
    },
    keyup(e: KeyboardEvent) {
      if (e.key === 'Meta') { releaseAll(); return; }
      const command = held.get(e.code);
      if (!command) return;
      held.delete(e.code);
      command.run(context(e.target as Target), false, e);
    },
    blur: releaseAll,
    /** The context a key aimed at `target` would see. */
    context,
  };
}

interface Shell { registry: Registry; context(target: Target): Context; setKeys(id: string, keys: Record<string, ContextValue> | null): void }
const CommandContext = createContext<Shell | null>(null);

function useShell(): Shell {
  const shell = useContext(CommandContext);
  if (!shell) throw new Error('useCommands, useContextKeys and useRegistry need a <CommandProvider> above them.');
  return shell;
}

export function CommandProvider({ workspace, children }: { workspace: Workspace; children?: ReactNode }) {
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const [shell] = useState(() => {
    const registry = createRegistry(), published = new Map<string, Record<string, ContextValue>>();
    const base = (): BaseContext => Object.assign({}, ...published.values(), { workspace: workspaceRef.current });
    const dispatcher = createDispatcher(registry, base);
    return { registry, dispatcher, context: dispatcher.context,
      setKeys: (id: string, keys: Record<string, ContextValue> | null) => { if (keys) published.set(id, keys); else published.delete(id); } };
  });
  useEffect(() => {
    const { keydown, keyup, blur } = shell.dispatcher;
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', blur);
    return () => { blur(); window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur); };
  }, [shell]);
  return <CommandContext.Provider value={shell}>{children}</CommandContext.Provider>;
}

/** Registers the commands while the component is mounted, again whenever `deps` change. */
export function useCommands(commands: Command[], deps: unknown[]) {
  const { registry } = useShell();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => registry.register(commands), [registry, ...deps]);
}

/** Merges these keys into the context every command's `when` reads, as of this component's latest render. */
export function useContextKeys(keys: Record<string, ContextValue>) {
  const { setKeys } = useShell(), id = useId();
  useLayoutEffect(() => setKeys(id, keys));
  useLayoutEffect(() => () => setKeys(id, null), [setKeys, id]);
}

export function useRegistry(): Registry {
  return useShell().registry;
}

/** The current context, as a key aimed at `target` would see it: what search and the menu check `when` against. */
export function useCommandContext(): (target: Element | null) => Context {
  return useShell().context;
}
