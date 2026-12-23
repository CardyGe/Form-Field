/** Editing the Perform grid. Pure: each function returns a new set, and a clip still playing or queued is never dropped. */
import { inShow, type ShowDocument } from '../map/show';
import type { EditAction } from '../map/editor';
import type { LauncherState } from './launcher';
import { MAX_PERFORM_SCENES, ZONE_COUNT, type Clip, type PerformanceSet, type Scene, type Zone } from './types';

/**
 * The show as a file must hold it: without clips kept only because a running show was still playing them, or their
 * sources. The same show comes back when there are none.
 */
export function savedShow(show: ShowDocument): ShowDocument {
  const performance = dropUnusedClips(show.performance);
  if (performance.clips.length === show.performance.clips.length) return show;
  const next = { ...show, performance };
  return { ...next, sources: next.sources.filter(s => inShow(next, s.id)), videos: next.videos.filter(v => inShow(next, v.id)) };
}

/** The clips a running show still needs: playing, queued, or what Solo + Amber would go back to. */
export function clipsInUse(launcher: Pick<LauncherState, 'playing' | 'previous' | 'queue'>): string[] {
  const ids = [...launcher.playing, ...launcher.previous, ...launcher.queue.flatMap(l => l.changes.map(c => c.clipId))];
  return [...new Set(ids.filter((id): id is string => id !== null))];
}

/** Every zone with a cell that plays this source: they share one look, so a change to it reaches them all. */
export function zonesSharingSource(set: PerformanceSet, sourceId: string): number[] {
  const clips = new Set(set.clips.filter(c => c.sourceId === sourceId).map(c => c.id));
  return Array.from({ length: ZONE_COUNT }, (_, zone) => zone).filter(zone => set.scenes.some(s => { const id = s.cells[zone]; return id !== null && clips.has(id); }));
}

export type HistoryBlock = 'scenes' | 'layout' | 'picture' | 'playing';
const sceneBar = (s: ShowDocument) => JSON.stringify([s.sceneId, s.sceneFade, s.autoAdvance ?? null, s.scenes.map(sc => [sc.id, sc.name, sc.fadeSeconds])]);
const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether a running show must refuse an undo or redo from `now` to `target`. Only a change to the Perform set may pass:
 * anything else would reach the wall. Sources and videos may come and go only with clips the show is not using.
 */
export function historyBlock(now: ShowDocument, target: ShowDocument, inUse: readonly string[]): HistoryBlock | null {
  if (sceneBar(now) !== sceneBar(target)) return 'scenes';
  const keys = new Set([...Object.keys(now), ...Object.keys(target)] as (keyof ShowDocument)[]);
  for (const key of ['performance', 'sources', 'videos'] as const) keys.delete(key);
  for (const key of keys) if (!sameValue(now[key], target[key])) return 'picture';
  for (const s of now.sources) {
    const t = target.sources.find(x => x.id === s.id);
    // The whole source, so a field added later cannot slip past this guard.
    if (t && !sameValue(t, s)) return 'picture';
  }
  for (const v of now.videos) {
    const t = target.videos.find(x => x.id === v.id);
    if (t && !sameValue(t, v)) return 'picture';
  }
  // The launcher counts rows by position, and the wall was told each zone's shapes.
  const layout = (s: ShowDocument) => JSON.stringify([s.performance.zones, s.performance.scenes.map(sc => sc.id)]);
  if (layout(now) !== layout(target)) return 'layout';
  const source = (s: ShowDocument, id: string) => s.performance.clips.find(c => c.id === id)?.sourceId;
  return inUse.some(id => source(target, id) !== source(now, id)) ? 'playing' : null;
}

/** Clips no cell names are dropped, unless the running show still needs them. */
export function dropUnusedClips(set: PerformanceSet, keep: readonly string[] = []): PerformanceSet {
  const used = new Set([...keep, ...set.scenes.flatMap(s => s.cells).filter((c): c is string => c !== null)]);
  return { ...set, clips: set.clips.filter(c => used.has(c.id)) };
}

export function addRow(set: PerformanceSet, id: string): PerformanceSet {
  if (set.scenes.length >= MAX_PERFORM_SCENES) return set;
  return { ...set, scenes: [...set.scenes, { id, name: `Scene ${set.scenes.length + 1}`, cells: Array(ZONE_COUNT).fill(null), includeProtected: false, follow: null }] };
}

export function removeRow(set: PerformanceSet, row: number, keep: readonly string[] = []): PerformanceSet {
  const gone = set.scenes[row]?.id;
  // A scene that followed the removed row has nowhere to go.
  const scenes = set.scenes.filter((_, i) => i !== row).map(s => s.follow?.to === gone ? { ...s, follow: null } : s);
  return dropUnusedClips({ ...set, scenes }, keep);
}

export function changeRow(set: PerformanceSet, row: number, change: Partial<Pick<Scene, 'name' | 'includeProtected' | 'follow'>>): PerformanceSet {
  return { ...set, scenes: set.scenes.map((s, i) => i === row ? { ...s, ...change } : s) };
}

/** Puts a clip already in the set into a cell (a link), or empties the cell with null. */
export function setCell(set: PerformanceSet, row: number, zone: number, clipId: string | null, keep: readonly string[] = []): PerformanceSet {
  const scenes = set.scenes.map((s, i) => i === row ? { ...s, cells: s.cells.map((c, z) => z === zone ? clipId : c) } : s);
  return dropUnusedClips({ ...set, scenes }, keep);
}

/** A new clip, placed in a cell. */
export function placeClip(set: PerformanceSet, row: number, zone: number, clip: Clip, keep: readonly string[] = []): PerformanceSet {
  return setCell({ ...set, clips: [...set.clips, clip] }, row, zone, clip.id, keep);
}

/**
 * Make unique: the clip in this cell gets its own copy of its look, named "<look> copy", in the same cell and with the
 * same settings. Other clips and shapes keep the look they had. Null when the cell holds no clip of one of the show's looks.
 */
export function uniqueCopy(show: ShowDocument, row: number, zone: number, ids: { sourceId: string; clipId: string }, keep: readonly string[] = []): EditAction | null {
  const set = show.performance, clip = set.clips.find(c => c.id === set.scenes[row]?.cells[zone]);
  const source = clip && show.sources.find(s => s.id === clip.sourceId);
  if (!clip || !source) return null;
  const project = { ...structuredClone(source.project), name: `${source.project.name.slice(0, 75)} copy` };
  const copy: Clip = { ...clip, id: ids.clipId, sourceId: ids.sourceId };
  return { type: 'addClipSource', sourceId: ids.sourceId, project, speed: source.speed, tempoSync: source.tempoSync, performance: placeClip(set, row, zone, copy, keep) };
}

export function changeClip(set: PerformanceSet, clipId: string, change: Partial<Pick<Clip, 'blend' | 'audioBand' | 'name'>>): PerformanceSet {
  return { ...set, clips: set.clips.map(c => c.id === clipId ? { ...c, ...change } : c) };
}

export function assignZone(set: PerformanceSet, zone: number, target: Zone['target'], name?: string): PerformanceSet {
  return { ...set, zones: set.zones.map((z, i) => i === zone ? { ...z, target, name: name ?? z.name } : z) };
}

/** Where filling a set by clicks goes after this cell: the next empty one along its row, then down. Zones with no place are passed over once any has one. Null at the end. */
export function nextEmptyCell(set: PerformanceSet, row: number, zone: number): { row: number; zone: number } | null {
  const placed = set.zones.some(z => z.target);
  for (let at = row * ZONE_COUNT + zone + 1; at < set.scenes.length * ZONE_COUNT; at++) {
    const r = Math.floor(at / ZONE_COUNT), z = at % ZONE_COUNT;
    if (set.scenes[r].cells[z] === null && (!placed || set.zones[z].target)) return { row: r, zone: z };
  }
  return null;
}

/** Zones offered from Map's groups or shapes in order, one each. One called Ceiling goes to the last strip. */
export function zonesInOrder(set: PerformanceSet, kind: 'group' | 'shape', groups: readonly { id: string; name: string }[]): PerformanceSet {
  const isCeiling = (g: { name: string }) => g.name.trim().toLowerCase() === 'ceiling';
  const ceiling = groups.find(isCeiling), room = groups.filter(g => !isCeiling(g)).slice(0, ZONE_COUNT - 1);
  const zones = set.zones.map((z, i) => {
    const g = i === ZONE_COUNT - 1 ? ceiling : room[i];
    if (g) return { ...z, name: g.name, target: { kind, id: g.id } };
    // A place belongs to one zone.
    return z.target?.kind === kind && (z.target.id === ceiling?.id || room.some(r => r.id === z.target!.id)) ? { ...z, target: null } : z;
  });
  return { ...set, zones };
}
