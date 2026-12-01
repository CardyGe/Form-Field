// "Show where used" from the library, which sits outside every workspace: the screen on show picks the request up and
// selects what it can (Map the shapes, Perform the first cell). Create and Camera listen to nothing; the status line reports.
import type { Use } from './looks';

const listeners = new Set<(uses: Use[]) => void>();

/** Asks the screen on show to select these uses. Nothing happens where no screen listens. */
export function requestReveal(uses: Use[]): void { for (const listener of [...listeners]) listener(uses); }

/** A mounted screen's hand for reveal requests; the returned function lets go. */
export function onReveal(listener: (uses: Use[]) => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
