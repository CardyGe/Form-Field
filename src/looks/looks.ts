// The library's list: this show's looks and videos, the camera and the presets, with where each is used.
import { LIVE_SOURCE_ID, type ShowDocument } from '../map/show';
import { PRESETS } from '../core/project';
import { KIND_LABELS } from '../core/library';
import { startingLooks } from './layers';

export type LibraryChip = 'all' | 'show' | 'presets' | 'media' | 'camera';
/** value is the drag payload: 'look:<sourceId>' | 'video:<videoId>' | 'preset:<presetId>' | 'live'. */
export interface LibraryEntry { value: string; name: string; group: string; chip: Exclude<LibraryChip, 'all'>; uses: number; revision?: number }
export interface Use { kind: 'shape' | 'clip'; id: string; name: string }

const SHOW_GROUP = 'This show';

/** Every shape that plays the source, live or in a stored scene (once each), then every clip placed in a scene cell (once each). */
export function whereUsed(show: ShowDocument, id: string): Use[] {
  const uses: Use[] = [];
  for (const shape of show.shapes) {
    if (shape.sourceId === id || show.scenes.some(sc => sc.shapes[shape.id]?.sourceId === id)) uses.push({ kind: 'shape', id: shape.id, name: shape.name });
  }
  const placed = new Set(show.performance.scenes.flatMap(sc => sc.cells));
  for (const clip of show.performance.clips) {
    if (clip.sourceId === id && placed.has(clip.id)) uses.push({ kind: 'clip', id: clip.id, name: clip.name });
  }
  return uses;
}

/** The looks then the videos this show holds, in show order. */
export function showEntries(show: ShowDocument): LibraryEntry[] {
  return [
    ...show.sources.map((s): LibraryEntry => ({ value: `look:${s.id}`, name: s.project.name, group: SHOW_GROUP, chip: 'show', uses: whereUsed(show, s.id).length, revision: s.revision })),
    ...show.videos.map((v): LibraryEntry => ({ value: `video:${v.id}`, name: v.name, group: SHOW_GROUP, chip: 'show', uses: whereUsed(show, v.id).length })),
  ];
}

/** The show's entries, then the camera, then every preset grouped by its kind. */
export function libraryEntries(show: ShowDocument): LibraryEntry[] {
  return [
    ...showEntries(show),
    { value: 'live', name: 'Camera', group: 'Camera', chip: 'camera', uses: whereUsed(show, LIVE_SOURCE_ID).length },
    ...PRESETS.map((p): LibraryEntry => ({ value: `preset:${p.id}`, name: p.name, group: KIND_LABELS[p.kind] ?? p.kind, chip: 'presets', uses: 0 })),
  ];
}

/** Whether an entry shows under a chip: All keeps every one; Media is the show's videos, which also stay under This show. */
const onChip = (e: LibraryEntry, chip: LibraryChip) => chip === 'all' || e.chip === chip || (chip === 'media' && e.value.startsWith('video:'));

/** Entries on the chip whose name or group contains the query, ignoring case. */
export function filterEntries(entries: LibraryEntry[], chip: LibraryChip, query: string): LibraryEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter(e => onChip(e, chip) && (q === '' || e.name.toLowerCase().includes(q) || e.group.toLowerCase().includes(q)));
}

/** One instrument of the list: `start` is the look it plays when it is picked itself. */
export interface InstrumentEntry { kind: string; start: LibraryEntry; presets: LibraryEntry[]; /** Only its presets have the searched name: they show at once. */ found: boolean }
/** The presets among the listed entries, folded under their instruments, in the list's order. */
export function instrumentEntries(listed: LibraryEntry[], query: string): InstrumentEntry[] {
  const q = query.trim().toLowerCase(), kindOf = new Map(PRESETS.map(p => [`preset:${p.id}`, p.kind])), kinds = new Map<string, LibraryEntry[]>();
  for (const e of listed) { const kind = kindOf.get(e.value); if (kind) kinds.set(kind, [...kinds.get(kind) ?? [], e]); }
  return [...kinds].map(([kind, presets]) => {
    const name = presets[0].group, id = startingLooks[kind as keyof typeof startingLooks];
    return { kind, presets, found: q !== '' && !name.toLowerCase().includes(q), start: { ...presets[0], value: id ? `preset:${id}` : presets[0].value, name } };
  });
}

/** A tile's second line: how often the show uses its own looks and videos ("1 use", "3 uses", "Not used"); a preset's or the camera's group. */
export function entryNote(entry: LibraryEntry): string {
  return entry.chip === 'show' ? usesNote(entry.uses) : entry.group;
}

/** How often the show uses a look or video: "Not used", "1 use", "3 uses". */
export const usesNote = (uses: number): string => uses === 0 ? 'Not used' : uses === 1 ? '1 use' : `${uses} uses`;

/** "Not used." or "Used by A, B, C and D", with "and N more" past four: Show where used, in the status line. */
export function usedByText(uses: Use[]): string {
  return uses.length ? `Used by ${listNames(uses, 4)}` : 'Not used.';
}

/** Why Delete did nothing: the first two uses, then how many more. */
export const deleteRefusal = (uses: Use[]): string => `Used by ${listNames(uses, 2)}. Clear those first.`;

/**
 * "A", "A and B", "A, B and C"; a name used more than once is said once with its count, "A (2)". Past `most` names the
 * rest is "and N more".
 */
function listNames(uses: Use[], most: number): string {
  const counts = new Map<string, number>();
  for (const u of uses) counts.set(u.name, (counts.get(u.name) ?? 0) + 1);
  const all = [...counts].map(([name, n]) => n > 1 ? `${name} (${n})` : name);
  const names = all.slice(0, most), more = all.length - names.length;
  if (more > 0) return `${names.join(', ')} and ${more} more`;
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Whether anything besides this clip plays the source: another clip in a scene cell, or any shape. */
export const sharedBeyond = (show: ShowDocument, sourceId: string, clipId: string): boolean =>
  whereUsed(show, sourceId).some(u => u.kind === 'shape' || u.id !== clipId);
