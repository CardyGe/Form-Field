/** Camera's output window as the whole app sees it, Live screen or not. */
import { MERIDIAN_LIVE_MOVES, validateLiveSettings } from '../live/settings';
import { HEALTHY, type OutputHealth } from './shell/status-store';

/** The artwork window as the top bar and the status line show it: open or not, the frame rate its previews report, and how it keeps up. */
export interface LiveOutputStatus extends OutputHealth { open: boolean; fps: number; /** Camera's Blackout (its preview goes dark too). */ blackout: boolean }
let liveOutputNow: LiveOutputStatus = { open: false, fps: 0, blackout: false, ...HEALTHY };
const liveOutputListeners = new Set<() => void>();
export const liveOutputStatus = (): LiveOutputStatus => liveOutputNow;
export function onLiveOutputStatus(listener: () => void): () => void { liveOutputListeners.add(listener); return () => { liveOutputListeners.delete(listener); }; }
export function setLiveOutput(next: LiveOutputStatus): void {
  if ((Object.keys(next) as (keyof LiveOutputStatus)[]).every(k => next[k] === liveOutputNow[k])) return;
  liveOutputNow = next;
  for (const listener of liveOutputListeners) listener();
}

/**
 * The output as this page last heard of it, for the window's life. The Live screen closes the output when it goes, so the
 * output is open with no Live screen only after this page reloaded (a crash): then the app says what the output still has.
 */
export const liveKept = { open: false, blackout: false, flashGuard: false };

/** B with no Live screen: an output this page reloaded under is toggled; nothing is armed, since Create has no Camera output. */
export const keptToggle = (): boolean => {
  const bridge = window.studio?.live;
  if (!liveKept.open || !bridge) return false;
  liveKept.blackout = !liveKept.blackout;
  bridge.send({ type: 'blackout', on: liveKept.blackout });
  setLiveOutput({ ...liveOutputNow, open: true, blackout: liveKept.blackout });
  return true;
};

/**
 * Live's Blackout for the B key, which App handles on every screen. useLive lends its own switch while the Live screen is
 * mounted, and gives this one back when it goes. toggleBlackout returns false, and changes nothing, when the artwork window
 * is not open, unless `arm` on the Live screen: then the next window opens dark.
 */
export const liveOutputControl: { toggleBlackout: ((arm?: boolean) => boolean) | null } = { toggleBlackout: keptToggle };

let following = false;
/** Followed from App's start: asking for Live's settings is what tells the app this page listens, so an open output is told then. */
export function followLiveOutput(): void {
  const bridge = window.studio?.live;
  if (following || !bridge) return;
  following = true;
  bridge.onOutputChanged((open, held) => {
    // No Live screen to resend them: an output that reloaded itself (or came back after a replug) is given back what it had.
    if (open && !held && liveOutputControl.toggleBlackout === keptToggle) {
      liveKept.open = true;
      bridge.send({ type: 'blackout', on: liveKept.blackout });
      bridge.send({ type: 'flashGuard', on: liveKept.flashGuard });
      void bridge.loadSettings().then(saved => {
        if (!liveKept.open) return;
        const settings = validateLiveSettings(saved);
        for (const key of MERIDIAN_LIVE_MOVES) settings.meridian[key] = 0;
        bridge.send({ type: 'settings', settings });
      }).catch(() => {});
      return;
    }
    liveKept.open = open;
    // A mounted Live screen owns the top bar and resends what the output needs: two writers would disagree.
    if (liveOutputControl.toggleBlackout !== keptToggle) return;
    // Without `held` the window is new or reloaded itself, so it has neither until the Live screen sends them.
    // Closed, the last state is kept: a replugged output with no Live screen gets it back.
    if (open) { liveKept.blackout = held?.blackout === true; liveKept.flashGuard = held?.flashGuard === true; }
    setLiveOutput({ ...(open ? liveOutputNow : { fps: 0, ...HEALTHY }), open, blackout: open && liveKept.blackout });
  });
  void bridge.loadSettings().catch(() => {});
}
