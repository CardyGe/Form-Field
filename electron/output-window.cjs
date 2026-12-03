'use strict';

// The artwork window, shared by Live and Map: frameless, full-display, no navigation or new windows, and the display
// is kept awake while it is open. Escape alone never closes it: the studio's Close output does, and Cmd/Ctrl+Escape is the
// way out when the studio has hung. B on it is Blackout (the page relays it).

/** A 960 × 540 window centred in the display's work area (the screen less the menu bar and Dock). */
function centred(display) {
  const area = display.workArea || display.bounds, width = 960, height = 540;
  return { width, height, x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2) };
}

/**
 * A crash budget: `allow(now)` says whether one more reload may happen at `now` (ms), and counts it. At most `limit` reloads
 * in any `windowMs`; a page that keeps crashing past that is given up on.
 */
function reloadBudget(limit = 3, windowMs = 60000) {
  const times = [];
  return now => {
    while (times.length && now - times[0] >= windowMs) times.shift();
    if (times.length >= limit) return false;
    times.push(now);
    return true;
  };
}

/** Whether a display that was added is the one an output was lost from: the same id, or (should macOS give it a new id) the same bounds. */
function sameDisplay(lost, display) {
  if (!lost || !display) return false;
  const a = lost.bounds, b = display.bounds;
  return display.id === lost.id || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
}

/**
 * Creates the artwork window for a display. The caller decides the window `title` and the kind of window:
 * `framed` is an ordinary movable, resizable window, for when the chosen display is the one the controls are on,
 * so full screen would hide them; `windowed` is a small fixed window for scripted checks; otherwise the window
 * fills the display, full screen. Returns the window and `release()`, which stops the power blocker if it is running.
 */
function createOutputWindow({ BrowserWindow, powerSaveBlocker, display, preload, title, windowed, framed, now = Date.now }) {
  const kind = framed
    ? { ...centred(display), frame: true, resizable: true, movable: true, minimizable: true, fullscreenable: false, skipTaskbar: false }
    : { ...(windowed ? { width: 960, height: 540 } : display.bounds), frame: false, resizable: false, movable: false, minimizable: false, fullscreenable: true, skipTaskbar: true };
  const window = new BrowserWindow({
    ...kind, show: false, backgroundColor: '#000000', title, autoHideMenuBar: true,
    webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false, spellcheck: false, additionalArguments: windowed ? ['--form-field-checks'] : [] },
  });
  window.displayId = display.id;
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.webContents.on('will-navigate', event => event.preventDefault());
  // Handled here in the main process, so it works when no page is responding.
  window.webContents.on('before-input-event', (event, input) => { if (input.type === 'keyDown' && input.key === 'Escape' && (input.meta || input.control)) { event.preventDefault(); window.close(); } });
  // A crashed page is reloaded in the same window, so the room never sees the desktop; it says ready again and the studio resends.
  const mayReload = reloadBudget();
  window.webContents.on('render-process-gone', (_event, details) => {
    if (window.isDestroyed()) return;
    if (details?.reason !== 'clean-exit' && mayReload(now())) window.webContents.reload(); else window.close();
  });
  window.once('ready-to-show', () => { if (window.isDestroyed()) return; window.show(); if (windowed || framed) return; if (process.platform === 'darwin') window.setSimpleFullScreen(true); else window.setFullScreen(true); });
  // A projector gets no keyboard or mouse input, so without this macOS would dim or sleep it mid-show.
  const awake = powerSaveBlocker?.start('prevent-display-sleep');
  const release = () => { if (awake !== undefined && powerSaveBlocker.isStarted(awake)) powerSaveBlocker.stop(awake); };
  return { window, release };
}

/**
 * The operator window's page crashing: it reloads in place up to three times a minute (`beforeReload` first), and `reloaded`
 * is told once the reloaded page has finished loading. Past that, `giveUp`: the app must be restarted. One load listener, so
 * loads that fail and never finish leave nothing waiting.
 */
function watchStudioCrash({ webContents, isDestroyed, quitting, beforeReload, reloaded, giveUp, now = Date.now }) {
  const mayReload = reloadBudget();
  let reloading = false;
  webContents.on('did-finish-load', () => { if (reloading) { reloading = false; reloaded(); } });
  webContents.on('render-process-gone', (_event, details) => {
    if (quitting() || isDestroyed() || details?.reason === 'clean-exit') return;
    if (!mayReload(now())) { giveUp(); return; }
    beforeReload();
    reloading = true;
    webContents.reload();
  });
}

module.exports = { createOutputWindow, reloadBudget, sameDisplay, watchStudioCrash };
