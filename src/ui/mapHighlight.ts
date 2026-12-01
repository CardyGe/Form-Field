// Which shapes the layer list is pointing at, so the stage can light them. Same shape as src/looks/reveal.ts.
let current: string[] = [];
const listeners = new Set<(ids: string[]) => void>();

/** Sets the shapes to light; listeners hear of it only when the ids change. */
export function setHighlight(ids: string[]): void {
  if (ids.length === current.length && ids.every((id, i) => id === current[i])) return;
  current = ids;
  for (const listener of [...listeners]) listener(ids);
}

/** A mounted stage's hand for highlight changes; the returned function lets go. */
export function onHighlight(listener: (ids: string[]) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
