import { useSyncExternalStore } from 'react';
import { mapStatus, onMapStatus, type MapStatus } from '../useMap';
import { liveOutputStatus, onLiveOutputStatus, type LiveOutputStatus } from '../useLive';
import { mixSession, type MixState } from '../../mix/session';
import { useCommandContext, useRegistry } from '../../commands/CommandProvider';
import { handContext } from '../../commands/search';
import { ProjectorMonitor } from './ProjectorMonitor';
import { MasterFader } from './MasterFader';

/** Blackout, Map's, Camera's or Mix's: Map's is kept while its wall is closed (it opens dark), Camera's and Mix's darken their preview too. */
export const blackoutOn = (map: MapStatus, live: LiveOutputStatus, mix: MixState): boolean => map.blackout || live.blackout || mix.blackout;

/** Whether a projector is showing, from Map's wall, Camera's window or Mix's, and Blackout for whichever is open. */
export function ProjectorStatus() {
  const map = useSyncExternalStore(onMapStatus, mapStatus);
  const live = useSyncExternalStore(onLiveOutputStatus, liveOutputStatus);
  const mix = useSyncExternalStore(mixSession.subscribe, mixSession.get);
  const registry = useRegistry(), contextOf = useCommandContext();
  const on = map.wallOpen || live.open || mix.open;
  const fps = map.wallOpen ? map.fps : live.open && live.fps ? live.fps : mix.open && mix.fps ? mix.fps : null;
  const dark = blackoutOn(map, live, mix);
  // The same command as B, run by hand: it says so when no projector is open.
  const blackout = (target: Element) => registry.all().find(command => command.id === 'output.blackout')?.run(handContext(contextOf(target)), true);
  return <>
    <ProjectorMonitor on={on} from={map.wallOpen ? 'map' : mix.open ? 'mix' : 'live'} fps={fps} />
    <MasterFader />
    <button type="button" className="tb-blackout" aria-pressed={dark} title={dark ? 'The projector is blacked out: press to bring the picture back · B' : 'Black out the projector · B'}
      onClick={e => blackout(e.currentTarget)}>{dark ? 'Blackout on' : 'Blackout'}</button>
  </>;
}
