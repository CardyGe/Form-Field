// Picking a look by click: the library sits outside every workspace, so the screen on show says which cell or shape a
// click on a tile fills (Perform its selected cell, Map the shape its Looks button was pressed for), and takes the
// clicked value back through its own hand, the same path a drop takes. The library never edits the show for a pick.

export type LibraryTarget = { kind: 'cell'; row: number; zone: number; name: string } | { kind: 'shape'; id: string; name: string } | null;

/** What the status line says for a click with nothing to fill. */
export const NO_TARGET = 'Pick a cell or a shape first, or drag.';

let target: LibraryTarget = null;
let pick: ((value: string) => void) | null = null;
const listeners = new Set<() => void>();
const same = (a: LibraryTarget, b: LibraryTarget) => JSON.stringify(a) === JSON.stringify(b);

/** The screen on show names what a click fills, or null for nothing. */
export function setLibraryTarget(next: LibraryTarget): void {
  if (same(target, next)) return;
  target = next;
  for (const listener of [...listeners]) listener();
}
/** What a click on a tile fills now, or null. */
export function libraryTarget(): LibraryTarget { return target; }
/** Told whenever the target changes; the returned function lets go. */
export function onLibraryTarget(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** The mounted screen's hand for a clicked tile's value; null when it unmounts. */
export function onLibraryPick(handler: ((value: string) => void) | null): void { pick = handler; }

/** A tile clicked: handed to the screen on show when there is a target. Returns the sentence for the status line when there is none. */
export function pickFromLibrary(value: string): string | null {
  if (!target) return NO_TARGET;
  pick?.(value);
  return null;
}
