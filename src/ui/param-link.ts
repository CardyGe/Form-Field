/** What a parameter row's link button shows, from the links that drive it. Pure. */
import type { Link } from '../react/links';

export type LinkKind = 'sound' | 'beat' | 'midi';
export const LINK_KIND_NAME: Record<LinkKind, string> = { sound: 'sound', beat: 'the beat', midi: 'MIDI' };
export const LINK_KIND_LETTER: Record<LinkKind, string> = { sound: 'S', beat: 'B', midi: 'M' };

export const linkKindOf = (input: string): LinkKind => input.startsWith('midi.') ? 'midi' : input === 'beat.pulse' || input.startsWith('tempo.') ? 'beat' : 'sound';

/** The first link that is on sets the kind; links that are all switched off leave the row unlinked in colour but still clearable. */
export function linkState(links: readonly Link[]): { kind: LinkKind | null; count: number } {
  const live = links.find(l => l.on);
  return { kind: live ? linkKindOf(live.input) : null, count: links.length };
}
