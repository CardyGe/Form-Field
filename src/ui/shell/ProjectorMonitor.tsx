import { useEffect, useRef, useSyncExternalStore } from 'react';
import { masterGain } from '../../shared/master';
import { SHEET } from '../../mix/mix';
import { master } from './master-store';

type Feed = 'map' | 'live' | 'mix';
const NAMES: Record<Feed, string> = { map: 'Map', live: 'Camera', mix: 'Mix' };

/**
 * A small live picture of the projector, with its source and the guard switch. Frame rate stays in the status line. Display only: it listens to the same
 * previews Map, Camera and Mix draw for themselves, so nothing is asked of the output window.
 */
export function ProjectorMonitor({ on, from, guard }: { on: boolean; from: Feed; guard: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), now = useRef({ on, from });
  now.current = { on, from };
  // Drawn, not an <img> of a blob URL: Chromium kept every picture's resource for minutes, a native climb of ~7 MB a minute
  // in a long show (the Perform soak). A bitmap drawn and closed leaves nothing behind.
  useEffect(() => {
    const studio = window.studio;
    const draw = (which: Feed) => (bytes: ArrayBuffer) => {
      if (!now.current.on || now.current.from !== which) return;
      void createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })).then(bitmap => {
        const c = canvas.current;
        if (c && now.current.on) c.getContext('2d')?.drawImage(bitmap, 0, 0, bitmap.width, which === 'mix' ? bitmap.height * SHEET.mix[3] : bitmap.height, 0, 0, c.width, c.height);
        bitmap.close();
      }).catch(() => {});
    };
    const offs = [studio?.map?.onPreview(draw('map')), studio?.live?.onPreview(draw('live')), studio?.mix?.onPreview(draw('mix'))];
    return () => { for (const off of offs) off?.(); };
  }, []);
  // The last picture of a closed window is stale; the next one replaces it.
  useEffect(() => { if (!on) { const c = canvas.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); } }, [on]);
  // The thumbnail is read before Master, so it dims here to match the room: a forgotten Master shows.
  const gain = masterGain(useSyncExternalStore(master.subscribe, master.get));
  return <div className={`tb-out ${on ? 'on' : ''}`} title={on ? `${NAMES[from]} is on the projector` : 'Open the output in Camera, Map, Perform or Mix'}>
    <i className="tb-screen" aria-hidden="true"><canvas ref={canvas} width={144} height={80} style={gain < 1 ? { opacity: gain } : undefined} /></i>
    <div className="tb-out-text"><b>{on ? 'On projector' : 'No projector'}</b>{on && <small>{NAMES[from]} · Guard {guard ? 'on' : 'off'}</small>}</div>
  </div>;
}
