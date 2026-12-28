/** Looks on their way to the mixer's decks: from the library by click or drag, and from Create. */
import { parseLook } from '../looks/drag';
import { mixSession, presetDeck } from '../mix/session';
import type { Side } from '../mix/mix';
import { currentShow } from './useMap';
import { statusStore } from './shell/status-store';

/** Without a side it goes to the deck nobody sees. */
export function loadLook(value: string, side?: Side): void {
  const ref = parseLook(value);
  if (!ref) return;
  const project = ref.kind === 'preset' ? presetDeck(ref.presetId) : ref.kind === 'look' ? currentShow().sources.find(s => s.id === ref.sourceId)?.project ?? null : null;
  statusStore.warn('library', project ? null : ref.kind === 'live' || ref.kind === 'video' ? 'Decks play instruments. The camera and videos play in Map and Perform.' : 'That look is no longer in the show.');
  if (project) mixSession.load(project, side);
}
