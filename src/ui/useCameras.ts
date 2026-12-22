import { useEffect, useState } from 'react';
import { listCameras } from '../live/source';

/** The cameras to choose from, kept up to date as they are connected. Read again when `again` changes: names need camera access. */
export function useCameras(again: unknown): { deviceId: string; label: string }[] {
  const [cameras, setCameras] = useState<{ deviceId: string; label: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    const read = () => void listCameras().then(found => { if (!cancelled) setCameras(found); }).catch(() => {});
    read();
    navigator.mediaDevices?.addEventListener('devicechange', read);
    return () => { cancelled = true; navigator.mediaDevices?.removeEventListener('devicechange', read); };
  }, [again]);
  return cameras;
}
