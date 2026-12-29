import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { Workspace } from '../../commands/registry';
import { mapStatus, onMapStatus } from '../useMap';
import { liveOutputStatus, onLiveOutputStatus } from '../useLive';
import { helpFor, statusStore } from './status-store';
import { blackoutOn } from './ProjectorStatus';
import { mixSession } from '../../mix/session';
import { master } from './master-store';

/**
 * Meridian's flash guard for the status line, from whichever workspace is showing: on or off where what it shows has
 * Meridian, null where it has none. `undefined` leaves the line alone (Create while another workspace is showing).
 */
export function useFlashGuardStatus(guard: boolean | null | undefined): void {
  useEffect(() => {
    if (guard === undefined) return;
    statusStore.setFlashGuard(guard);
    return () => statusStore.setFlashGuard(null);
  }, [guard]);
}

/** The projector as the top bar sees it, Map's wall, Camera's window or Mix's, how it keeps up, and Blackout. An open output clears "No projector open". */
function useProjectorFeed(): void {
  useEffect(() => {
    const feed = () => {
      const map = mapStatus(), live = liveOutputStatus(), mix = mixSession.get();
      // Blackout stays in the line, in amber, until it is off again: the room is dark on purpose.
      statusStore.warn('blackout', blackoutOn(map, live, mix) ? 'Blackout on' : null);
      if (!map.wallOpen && !live.open && !mix.open) { statusStore.setProjector(null); statusStore.setProjectorDetail(null); statusStore.warn('limiter', null); return; }
      statusStore.warn('projector', null);
      const open = map.wallOpen ? map : live.open ? live : { fps: mix.fps, ...mix.health };
      statusStore.setProjector({ fps: open.fps ?? 0, dropped: open.dropped });
      statusStore.setProjectorDetail(open.quality);
      statusStore.warn('limiter', open.dimmed ? 'Flash limiter dimming' : null);
    };
    feed();
    const offs = [onMapStatus(feed), onLiveOutputStatus(feed), mixSession.subscribe(feed)];
    return () => { for (const off of offs) off(); };
  }, []);
}

/** A Master left below 100% stays in the line, so a dimmed room is never a surprise. */
function useMasterWarning(): void {
  useEffect(() => {
    const feed = () => { const level = master.get(); statusStore.warn('master', level < 1 ? `Master ${Math.round(level * 100)}%` : null); };
    feed();
    return master.subscribe(feed);
  }, []);
}

/** Help for whatever the pointer is over: one listener for the whole page, cleared when the pointer leaves the window. */
function useHoverHelp(): void {
  useEffect(() => {
    const over = (e: PointerEvent) => statusStore.setHelp(e.target instanceof Element ? helpFor(e.target) : null);
    const leave = () => statusStore.setHelp(null);
    // Tabbing to a control says what it does, as resting the pointer on it does.
    const focus = (e: FocusEvent) => statusStore.setHelp(e.target instanceof Element && e.target.matches(':focus-visible') ? helpFor(e.target) : null);
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', leave);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => { document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', leave); document.documentElement.removeEventListener('pointerleave', leave); };
  }, []);
}

/**
 * The line at the foot of every workspace: help on the left, then warnings, the Meridian flash guard and the projector.
 * `idle` (else the workspace's note) is shown where there is no help; `extra` is the workspace's own quiet notes, before the projector.
 */
export function StatusLine({ mode, idle, extra }: { mode: Workspace; idle?: ReactNode; extra?: ReactNode }) {
  useHoverHelp();
  useProjectorFeed();
  useMasterWarning();
  const { help, note, warnings, flashGuard, projector, projectorDetail } = useSyncExternalStore(statusStore.subscribe, statusStore.get);
  return <footer className="status-line" data-workspace={mode}>
    <span className="sl-help">{help ?? idle ?? note}</span>
    <span className="sl-warnings" role="status">{warnings.map(w => <span key={w.id} className="sl-warn">{w.text}</span>)}</span>
    {flashGuard !== null && <span className={`sl-guard ${flashGuard ? '' : 'off'}`}>Meridian flash guard {flashGuard ? 'on' : 'off'}</span>}
    {extra}
    {projector && <span className="sl-projector">Projector {projector.fps ? `${projector.fps} fps` : 'open'}{(projector.dropped > 0 || projectorDetail) && <span className="sl-warn">{projector.dropped > 0 && ` · ${projector.dropped} dropped`}{projectorDetail && ` · ${projectorDetail}`}</span>}</span>}
  </footer>;
}
