/** Camera's output window as the whole app sees it, Live screen or not. */

/** The artwork window as the top bar shows it: open or not, and the frame rate its previews report. */
export interface LiveOutputStatus { open: boolean; fps: number; /** Camera's Blackout (its preview goes dark too). */ blackout: boolean }
let liveOutputNow: LiveOutputStatus = { open: false, fps: 0, blackout: false };
const liveOutputListeners = new Set<() => void>();
export const liveOutputStatus = (): LiveOutputStatus => liveOutputNow;
export function onLiveOutputStatus(listener: () => void): () => void { liveOutputListeners.add(listener); return () => { liveOutputListeners.delete(listener); }; }
export function setLiveOutput(next: LiveOutputStatus): void {
  if (next.open === liveOutputNow.open && next.fps === liveOutputNow.fps && next.blackout === liveOutputNow.blackout) return;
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
    // Without `held` the window is new or reloaded itself, so it has neither until the Live screen sends them.
    liveKept.open = open; liveKept.blackout = open && held?.blackout === true; liveKept.flashGuard = open && held?.flashGuard === true;
    setLiveOutput({ open, fps: open ? liveOutputNow.fps : 0, blackout: liveKept.blackout });
  });
  void bridge.loadSettings().catch(() => {});
}
