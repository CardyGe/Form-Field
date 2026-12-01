import { useEffect, useState, useSyncExternalStore } from 'react';
import { masterGain } from '../../shared/master';
import { master } from './master-store';

/**
 * A small live picture of the projector, with where it is and its frame rate. Display only: it listens to the same
 * previews Map and Camera draw for themselves, so nothing is asked of the output window.
 */
export function ProjectorMonitor({ on, from, fps }: { on: boolean; from: 'map' | 'live'; fps: number | null }) {
  const [pictures, setPictures] = useState<{ map: string | null; live: string | null }>({ map: null, live: null });
  useEffect(() => {
    const studio = window.studio;
    const urls = { map: null as string | null, live: null as string | null };
    const take = (which: 'map' | 'live') => (bytes: ArrayBuffer) => {
      const old = urls[which];
      urls[which] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
      setPictures(now => ({ ...now, [which]: urls[which] }));
      if (old) URL.revokeObjectURL(old);
    };
    const offs = [studio?.map?.onPreview(take('map')), studio?.live?.onPreview(take('live'))];
    return () => { for (const off of offs) off?.(); for (const url of Object.values(urls)) if (url) URL.revokeObjectURL(url); };
  }, []);
  // The last picture of a closed window is stale; the next one replaces it.
  useEffect(() => { if (!on) setPictures({ map: null, live: null }); }, [on]);
  const picture = on ? pictures[from] : null;
  // The thumbnail is read before Master, so it dims here to match the room: a forgotten Master shows.
  const gain = masterGain(useSyncExternalStore(master.subscribe, master.get));
  return <div className={`tb-out ${on ? 'on' : ''}`} title={on ? `${from === 'map' ? 'Map' : 'Camera'} is on the projector` : 'Open the output in Camera, Map or Perform'}>
    <i className="tb-screen" aria-hidden="true">{picture && <img src={picture} alt="" draggable={false} style={gain < 1 ? { opacity: gain } : undefined} />}</i>
    <div className="tb-out-text"><b>{on ? 'On projector' : 'No projector'}</b>{on && fps !== null && <small>{fps} fps</small>}</div>
  </div>;
}
