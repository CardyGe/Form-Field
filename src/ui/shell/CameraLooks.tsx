/** Camera's looks in the library, as Create has its instruments: a click plays one. The Camera screen, which has the settings, says which is on. */
import { useEffect, useSyncExternalStore } from 'react';
import { LOOK_LABELS, type LookKind } from '../../live/settings';
import { LOOK_THUMBS } from '../look-thumbs';

interface Choice { look: LookKind; choose(look: LookKind): void }
let now: Choice | null = null;
const listeners = new Set<() => void>();
const set = (next: Choice | null) => { now = next; listeners.forEach(tell => tell()); };
export function usePublishLooks(look: LookKind, choose: (look: LookKind) => void): void {
  useEffect(() => set({ look, choose }), [look]);
  useEffect(() => () => set(null), []);
}

export function CameraLooks({ query }: { query: string }) {
  const choice = useSyncExternalStore(tell => { listeners.add(tell); return () => { listeners.delete(tell); }; }, () => now), wanted = query.trim().toLowerCase();
  const looks = (Object.entries(LOOK_LABELS) as [LookKind, string][]).filter(([, label]) => label.toLowerCase().includes(wanted));
  return <div className="lib-grid cam-looks" role="group" aria-label="Looks">{looks.map(([look, label]) =>
    <button key={look} type="button" className="lib-item cam-tile" aria-pressed={choice?.look === look} onClick={() => choice?.choose(look)}><span className="lib-art"><img src={LOOK_THUMBS[look]} alt="" draggable={false} /></span><span className="lib-name">{label}</span></button>)}
    {!looks.length && <p className="lib-empty">Nothing matches.</p>}</div>;
}
