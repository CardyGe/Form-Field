/** Perform: why the wall cannot play a source, in the words the clip's cell shows. */
import type { CompositorStats } from '../map/compositor';

/** By source id. A look over the instrument limit, or one whose graphics are restarting, is not at fault: it can still play. */
export function wallFaults(wall: Pick<CompositorStats, 'failing' | 'videos'> | null): Map<string, string> {
  const faults = new Map<string, string>();
  for (const f of wall?.failing ?? []) if (f.failed) faults.set(f.id, 'Can’t play');
  for (const [id, video] of Object.entries(wall?.videos ?? {})) {
    if (video.state === 'missing') faults.set(id, 'File missing');
    if (video.state === 'unplayable') faults.set(id, 'Can’t play');
  }
  return faults;
}
