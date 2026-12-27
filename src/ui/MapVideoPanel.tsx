/**
 * Stage 6: what a shape playing a video shows in its Plays device: the file and whether it is playing, Speed (with ∿,
 * greyed while the loop follows the tempo), Loop with the tempo and what it plays as, Find… and Try again.
 */
import type { ReactNode } from 'react';
import type { useMap } from './useMap';
import { findVideo } from './mapActions';
import { Group } from './rack/PanelDevice';
import { TEMPO_SYNC_BEATS, type Shape, type VideoSource as Video } from '../map/show';

type Map = ReturnType<typeof useMap>;
const STATES: Record<string, string> = {
  loading: 'Loading…',
  playing: 'Playing',
  missing: 'This file can’t be found. It may have been moved or renamed: use Find… to point at it.',
  unplayable: 'This file can’t be played here. Save it as an MP4 (H.264) and use Find… to point at it.',
};

export default function MapVideoPanel({ map, shape, locked, status, speed }: { map: Map; shape: Shape; locked: boolean; status: { state: string; playsAs: number | null } | null; /** Its speed, as a bar. */ speed(video: Video): ReactNode }) {
  const video = map.show.videos.find(v => v.id === shape.sourceId);
  if (!video) return null;
  const synced = video.tempoSync !== null;
  const bad = status?.state === 'missing' || status?.state === 'unplayable';
  return <Group title="Video">
    {status && <p className={`react-status ${bad ? 'warn' : ''}`} role="status">{STATES[status.state] ?? status.state}</p>}
    {speed(video)}
    <label className="map-field">Loop<select aria-label="Video loop with the tempo" value={video.tempoSync ?? ''} disabled={locked}
      title="Off: the video plays at its own speed. A number: it is stretched or squeezed to last that many beats, and starts again on the beat."
      onChange={e => { map.startEngine(); map.dispatch({ type: 'setTempoSync', sourceId: video.id, beats: e.target.value ? Number(e.target.value) : null }); }}>
      <option value="">Off</option>{TEMPO_SYNC_BEATS.map(n => <option key={n} value={n}>Every {n} {n === 1 ? 'beat' : 'beats'}</option>)}</select></label>
    {synced && status?.playsAs && status.playsAs !== video.tempoSync && <p className="react-status warn">Plays as {status.playsAs} beats: the clip is too {status.playsAs > video.tempoSync! ? 'long' : 'short'} for {video.tempoSync}</p>}
    <div className="map-toggles">
      <button className="text-button" disabled={locked} title="Point at the file in its new place: every shape and scene playing it follows" onClick={() => void findVideo(video, map.dispatch)}>Find…</button>
      {bad && <button className="text-button" onClick={map.retryVideos}>Try again</button>}
    </div>
  </Group>;
}
