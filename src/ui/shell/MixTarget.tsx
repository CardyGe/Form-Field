import { useSyncExternalStore } from 'react';
import { mixSession } from '../../mix/session';
import { onAir } from '../../mix/mix';
import { Icon } from '../LayerControls';

// A fader can move every frame. Only publish a new label when its destination or contribution changes.
function mixDestination() {
  const side = mixSession.free(), { set } = mixSession.get();
  if (onAir(mixSession.hands(), side, set.style)) return `Replace ${side + 1} · In mix`;
  return `Load → ${side + 1} · ${onAir(mixSession.hands(), side ? 0 : 1, set.style) ? 'Off air' : 'Silent'}`;
}

function followMix(update: () => void) {
  const stopHands = mixSession.onHands(update), stopEdit = mixSession.subscribe(update);
  return () => { stopHands(); stopEdit(); };
}

export function MixTarget({ effects }: { effects: boolean }) {
  const destination = useSyncExternalStore(followMix, effects ? effectDestination : mixDestination);
  return <div className="lib-target">{destination}</div>;
}

function effectDestination() {
  const { part } = mixSession.get();
  return part === 'master' ? 'Master effects' : `Deck ${part + 1} effects`;
}

export function SendToMix({ disabled, send }: { disabled: boolean; send(): void }) {
  const destination = useSyncExternalStore(followMix, mixDestination);
  return <button className="text-button" title={`Send to Mix · ${destination}`} aria-description={destination} disabled={disabled} onClick={send}>
    <Icon name="toMix" size={16} />To Mix
  </button>;
}
