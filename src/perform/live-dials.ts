/** Perform's live dials: which clip they play, and which of its pinned settings can move while it plays. Pure. */
import type { Layer, ParameterDefinition } from '../shared/types';
import { steadyDefinitions } from '../core/steady';
import { pinsOf } from '../core/macros';
import { reactable } from '../map/targets';
import { MERIDIAN_SAFETY } from '../meridian/parameters';
import { isVideoId, LIVE_SOURCE_ID, type ShowDocument } from '../map/show';
import type { LauncherState } from './launcher';
import type { Clip } from './types';

/**
 * The pinned settings a live dial may move: shown for the layer as it is now, and changed in place on the wall. Settings
 * that restart the effect and Meridian's safety settings stay in Create.
 */
export function liveDefinitions(layer: Layer): ParameterDefinition[] {
  const visible = steadyDefinitions(layer); // a dial that waits for another keeps its place
  return pinsOf(layer).map(key => visible.find(d => d.key === key)).filter((d): d is ParameterDefinition =>
    !!d && !d.momentary && reactable(d).ok && !MERIDIAN_SAFETY.includes(d.key));
}

/**
 * The clip the dials play: during a show, the focused zone's (or the first playing zone's when none is focused);
 * otherwise the selected cell's. Null for an empty zone, Live or a video: they have no settings to dial.
 */
export function liveTarget(show: Pick<ShowDocument, 'sources' | 'performance'>, running: boolean, launcher: Pick<LauncherState, 'playing'>,
  focus: number | null, selected: { row: number; zone: number } | null): { zone: number; clip: Clip; sourceId: string; layers: Layer[] } | null {
  const set = show.performance;
  const zone = running ? focus ?? launcher.playing.findIndex(id => id !== null) : selected?.zone ?? -1;
  const clipId = running ? launcher.playing[zone] : selected ? set.scenes[selected.row]?.cells[zone] : null;
  const clip = set.clips.find(c => c.id === clipId);
  if (!clip || clip.sourceId === LIVE_SOURCE_ID || isVideoId(clip.sourceId)) return null;
  const source = show.sources.find(s => s.id === clip.sourceId);
  return source ? { zone, clip, sourceId: source.id, layers: source.project.layers } : null;
}
