import { useSyncExternalStore } from 'react';
import { mapStatus, onMapStatus, type MapStatus } from '../useMap';
import { liveOutputStatus, onLiveOutputStatus, type LiveOutputStatus } from '../useLive';
import { useCommandContext, useRegistry } from '../../commands/CommandProvider';
import { handContext } from '../../commands/search';

/** Blackout, Map's or Camera's: Map's is kept while its wall is closed (it opens dark), Camera's darkens its preview too. */
export const blackoutOn = (map: MapStatus, live: LiveOutputStatus): boolean => map.blackout || live.blackout;

/** Whether a projector is showing, from Map's wall or Live's artwork window, and Blackout for whichever is open. */
export function ProjectorStatus() {
  const map = useSyncExternalStore(onMapStatus, mapStatus);
  const live = useSyncExternalStore(onLiveOutputStatus, liveOutputStatus);
  const registry = useRegistry(), contextOf = useCommandContext();
  const on = map.wallOpen || live.open;
  const fps = map.wallOpen ? map.fps : live.open && live.fps ? live.fps : null;
  const dark = blackoutOn(map, live);
  // The same command as B, run by hand: it says so when no projector is open.
  const blackout = (target: Element) => registry.all().find(command => command.id === 'output.blackout')?.run(handContext(contextOf(target)), true);
  return <>
    <div className={`tb-out ${on ? 'on' : ''}`} title={on ? `${map.wallOpen ? 'Map' : 'Camera'} is on the projector` : 'Open the output in Camera, Map or Perform'}>
      <b>{on ? 'On projector' : 'No projector'}</b>{on && fps !== null && <span>{fps} fps</span>}
    </div>
    <button type="button" className="tb-blackout" aria-pressed={dark} title={dark ? 'The projector is blacked out: press to bring the picture back · B' : 'Black out the projector · B'}
      onClick={e => blackout(e.currentTarget)}>{dark ? 'Blackout on' : 'Blackout'}</button>
  </>;
}
