/**
 * Where the hand was in each of the library's lists: how far down, and which instrument or effect has its presets open.
 * Kept while the app is open, so going to another chip or screen, or hiding the library, loses neither.
 */
import { createContext, useContext, useLayoutEffect, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '../LayerControls';

/** Which list is on screen: its workspace and its chip. */
export const LibraryList = createContext('');

const tops = new Map<string, number>(), opened = new Map<string, string>(), listeners = new Set<() => void>();
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** The one entry of this list with its presets open. */
export function useOpened(): string | null {
  const list = useContext(LibraryList);
  return useSyncExternalStore(subscribe, () => opened.get(list) ?? null);
}

/** Scrolls the list to where it was left. `ready`: all of it is there. A search is another list, and never moves the place. */
export function useKeptPlace(panel: RefObject<HTMLElement | null>, list: string, ready: boolean): void {
  useLayoutEffect(() => {
    const grid = ready ? panel.current?.querySelector('.lib-grid') : null;
    if (!grid) return;
    grid.scrollTop = tops.get(list) ?? 0;
    const keep = () => { tops.set(list, grid.scrollTop); };
    grid.addEventListener('scroll', keep, { passive: true });
    return () => grid.removeEventListener('scroll', keep);
  }, [panel, list, ready]);
}

/** Opens the presets of one entry and closes the last one's. The button stays under the hand, unless its presets would be out of sight. */
function toggle(list: string, id: string, button: HTMLElement): void {
  const grid = button.closest('.lib-grid'), top = () => button.getBoundingClientRect().top, was = top();
  flushSync(() => { if (opened.get(list) === id) opened.delete(list); else opened.set(list, id); listeners.forEach(tell => tell()); });
  if (!grid) return;
  grid.scrollTop += top() - was;
  const fold = grid.querySelector('.lib-fold'), entry = button.parentElement;
  if (!fold || !entry) return;
  const under = fold.getBoundingClientRect().bottom - grid.getBoundingClientRect().bottom, room = entry.getBoundingClientRect().top - grid.getBoundingClientRect().top - 32;
  if (under > 0) grid.scrollTop += Math.max(0, Math.min(under + 8, room));
}

/** The small button on an instrument or effect: how many presets it has, and a press drops them down. */
export function FoldButton({ id, name, count }: { id: string; name: string; count: number }) {
  const list = useContext(LibraryList), open = useOpened() === id;
  return <button type="button" className="lib-more" aria-expanded={open} aria-label={`${name} presets`} title={`${count} ${count === 1 ? 'preset' : 'presets'}`}
    onClick={e => toggle(list, id, e.currentTarget)}><span>{count}</span><Icon name="down" size={12} /></button>;
}
/** The presets, under the row their instrument or effect stands in. */
export const Fold = ({ name, children }: { name: string; children: ReactNode }) => <div className="lib-fold" role="group" aria-label={`Presets of ${name}`}>{children}</div>;
/** An instrument with its presets folded away. `found`: a search is after its presets, so they show and there is nothing to fold. */
export function FoldEntry({ id, name, count, found = false, className = '', head, children }: { id: string; name: string; count: number; found?: boolean; className?: string; head: ReactNode; children(): ReactNode }) {
  const open = useOpened() === id || found;
  return <><div className={`lib-entry ${className}`.trim()} data-entry={id} data-open={open || undefined}>{head}{!found && count > 0 && <FoldButton id={id} name={name} count={count} />}</div>
    {open && count > 0 && <Fold name={name}>{children()}</Fold>}</>;
}
/** A heading of Create's long preset lists with its looks folded away. */
export function FoldHeading({ name, count, found, children }: { name: string; count: number; found: boolean; children(): ReactNode }) {
  const open = useOpened() === name || found;
  return <><h3 className="preset-group" data-open={open || undefined}>{name}{found ? <span>{count}</span> : <FoldButton id={name} name={name} count={count} />}</h3>{open && <Fold name={name}>{children()}</Fold>}</>;
}
