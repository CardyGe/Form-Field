import { useSyncExternalStore } from 'react';
import { mapStatus, onMapStatus } from '../useMap';
import { liveOutputStatus, onLiveOutputStatus } from '../useLive';
import { useCommandContext, useRegistry } from '../../commands/CommandProvider';
import { handContext } from '../../commands/search';

/** Whether a projector is showing, from Map's wall or Live's artwork window, and Blackout for whichever is open. */
export function ProjectorStatus() {
  const map = useSyncExternalStore(onMapStatus, mapStatus);
  const live = useSyncExternalStore(onLiveOutputStatus, liveOutputStatus);
  const registry = useRegistry(), contextOf = useCommandContext();
  const on = map.wallOpen || live.open;
  const fps = map.wallOpen ? map.fps : live.open && live.fps ? live.fps : null;
  // The same command as B, run by hand: it says so when no projector is open.
  const blackout = (target: Element) => registry.all().find(command => command.id === 'output.blackout')?.run(handContext(contextOf(target)), true);
  return <>
    <div className={`tb-out ${on ? 'on' : ''}`} title={on ? `${map.wallOpen ? 'Map' : 'Camera'} is on the projector` : 'Open the output in Camera, Map or Perform'}>
      <b>{on ? 'On projector' : 'No projector'}</b>{on && fps !== null && <span>{fps} fps</span>}
    </div>
    <button type="button" className="tb-blackout" title="Black out the projector · B" onClick={e => blackout(e.currentTarget)}>Blackout</button>
  </>;
}
