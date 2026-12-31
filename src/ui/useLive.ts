import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage } from '../live/Stage';
import type { LiveView } from '../live/LiveRenderer';
import { isWall } from '../live/wall';
import { chooseDisplay, defaultLiveSettings, readSavedLive, validateLiveSettings, type LiveSettings } from '../live/settings';
import type { SourceState } from '../live/source';
import type { PeopleStatus } from '../live/MaskProvider';
import { reactivity, type ReactivityEngine } from '../react/engine';
import { MIDIMIX_MAP, midimixInputs } from '../morphogen/midimix-map';
import { useMorphogenMidimix } from './useMorphogenMidimix';
import { MeterStore } from '../react/meter';
import { isBodySignal } from '../react/signals';
import { performService } from '../perform/service';
import { heardSignals, onlySignals } from '../live/heard';
import { libraryHears } from '../live/library';
import { installationMessage, logFault, saveInstallation, useInstallation } from './installation';
import { installationDisplay } from './installation-display';
import { HEALTHY, outputHealth, type OutputHealth } from './shell/status-store';
import { keptToggle, liveKept, liveOutputControl, setLiveOutput } from './live-output';
import { panelFailed } from './PanelBoundary';
import { useCameras } from './useCameras';

export interface Display { id: number; label: string; primary: boolean }
/** What Meridian Live tells the operator: words and counts, never a picture. */
export interface MeridianReadout { status: string; bodies: number; limiterOn: boolean; limiterError: string | null; qualityReduced: boolean }
/** What Meridian hears when it follows the music: the same signals Map and the Studio give it. */
const MERIDIAN_SIGNALS = ['audio.level', 'audio.bass', 'audio.mids', 'audio.highs', 'beat.pulse', 'tempo.beat', 'tempo.phase', 'tempo.bpm', 'tempo.external'];
const followsMusic = (s: LiveSettings | null): boolean => s?.look === 'meridian' && s.meridian.liveMusic >= .5;

export { liveOutputControl, liveOutputStatus, onLiveOutputStatus, type LiveOutputStatus } from './live-output';

/**
 * Everything the Live screen does. While the artwork window is closed the
 * picture is drawn here, on `canvas`. While it is open the artwork window
 * draws it and owns the camera; this side only sends settings and shows the
 * small preview that comes back.
 */
export function useLive(onError: (message: string) => void) {
  const bridge = window.studio?.live;
  const [settings, setSettings] = useState<LiveSettings | null>(null);
  const [access, setAccess] = useState<'granted' | 'refused' | null>(null);
  const [sourceState, setSourceState] = useState<SourceState>({ status: 'idle' });
  const cameras = useCameras(access !== null && sourceState.status === 'running');
  const [displays, setDisplays] = useState<Display[]>([]);
  // Open already only when this page reloaded under an open output: then it has what the app said the output has.
  const [outputOpen, setOutputOpen] = useState(liveKept.open);
  const [blackout, setBlackoutState] = useState(liveKept.open && liveKept.blackout);
  // Not saved: every launch starts with the guard off.
  const [flashGuard, setFlashGuardState] = useState(liveKept.open && liveKept.flashGuard);
  const [view, setView] = useState<LiveView>('art');
  const [people, setPeople] = useState<{ status: PeopleStatus | null; roomCaptured: boolean }>({ status: null, roomCaptured: false });
  /** Reverse: the search for the wall, and why the last one failed. */
  const [wallSearch, setWallSearch] = useState<'searching' | 'dim' | 'cut' | 'shape' | null>(null);
  const [meridian, setMeridian] = useState<MeridianReadout | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fps, setFps] = useState(0);
  const [health, setHealth] = useState<OutputHealth>(HEALTHY);
  const [preview, setPreview] = useState<string | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const stage = useRef<Stage | null>(null);
  const unsaved = useRef<LiveSettings | null>(null);
  const closeSettings = useRef(settings);
  closeSettings.current = settings;
  // Native close waits for the main process's serialized settings write, including a pending debounce.
  useEffect(() => window.studio?.onBeforeClose(async () => {
    if (closeSettings.current && bridge) await bridge.saveSettings(closeSettings.current);
  }), []);
  const latest = useRef({ settings, blackout, file, flashGuard });
  latest.current = { settings, blackout, file, flashGuard };

  // Saved settings, camera access and the list of displays, once.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [saved, granted, found] = await Promise.all([
        bridge?.loadSettings().catch(() => null) ?? null,
        bridge?.cameraAccess().catch(() => 'refused' as const) ?? 'granted' as const,
        bridge?.displays().catch(() => []) ?? [],
      ]);
      if (cancelled) return;
      const next = readSavedLive(saved);
      next.display = chooseDisplay(found, next.display);
      setAccess(granted); setDisplays(found); setSettings(next);
    })();
    return () => { cancelled = true; };
  }, []);

  // Refresh available displays without replacing the saved projector choice.
  const refreshDisplays = async () => {
    const found = await bridge?.displays().catch(() => []) ?? [];
    setDisplays(found);
    setSettings(value => value && value.display !== chooseDisplay(found, value.display) ? { ...value, display: chooseDisplay(found, value.display) } : value);
  };

  /** It crosses a process boundary, so it is checked. A search that fails keeps the wall it had. */
  const wallFound = (result: unknown) => {
    const { corners, failed } = result as { corners?: unknown; failed?: unknown };
    if (isWall(corners)) { setWallSearch(null); setSettings(value => value && { ...value, reverse: { ...value.reverse, wall: corners } }); }
    else setWallSearch(failed === 'cut' || failed === 'shape' ? failed : 'dim');
  };

  // The artwork window opening and closing, and its preview.
  useEffect(() => {
    if (!bridge) return;
    const offOutput = bridge.onOutputChanged(open => {
      setOutputOpen(open);
      if (open) {
        setView('art');
        const now = latest.current;
        if (now.settings) bridge.send({ type: 'settings', settings: now.settings });
        bridge.send({ type: 'blackout', on: now.blackout });
        bridge.send(installationMessage());
        bridge.send({ type: 'flashGuard', on: now.flashGuard });
      }
    });
    const offState = bridge.onState(({ people: status, roomCaptured, meridian: readout, dropped, dimmed, wall, ...state }) => { if (wall) wallFound(wall); setHealth(outputHealth({ dropped, dimmed, meridianReduced: readout?.qualityReduced })); setSourceState(state as SourceState); setPeople({ status: status ?? null, roomCaptured: roomCaptured === true }); setMeridian(readMeridian(readout)); });
    const offDisplays = bridge.onDisplaysChanged(() => void refreshDisplays());
    let url: string | null = null;
    const offPreview = bridge.onPreview((jpeg, rate) => {
      const next = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }));
      setPreview(next); setFps(rate);
      if (url) URL.revokeObjectURL(url);
      url = next;
    });
    return () => { offOutput(); offState(); offDisplays(); offPreview(); if (url) URL.revokeObjectURL(url);
      // A screen that failed leaves the output playing, and hands over what it has, as a page that reloads does.
      if (panelFailed.now && liveKept.open) { liveKept.blackout = latest.current.blackout; liveKept.flashGuard = latest.current.flashGuard; }
      else void bridge.closeOutput().catch(() => {}); };
  }, []);
  useEffect(() => { if (!outputOpen) { setWallSearch(null); setPreview(null); setHealth(HEALTHY); } }, [outputOpen]);

  // Installation mode: on launch the saved Live settings go straight to the output, and Meridian's autopilot runs there.
  // Only on the saved projector (or, with none saved, a display that is not the main screen), trying again whenever the displays
  // change, so a projector switched on after the Mac is found. Closing the output by hand is respected until the displays change.
  const installation = useInstallation(), triedDisplays = useRef<Display[] | null>(null);
  const [installationWaiting, setInstallationWaiting] = useState<string | null>(null);
  useEffect(() => { if (outputOpen) bridge?.send(installationMessage()); }, [installation]);
  // A running Perform show holds the projector: the installation waits for End show, as Live's own Open output does.
  const [performing, setPerforming] = useState(() => performService().running);
  useEffect(() => { setPerforming(performService().running); return performService().subscribe(v => setPerforming(v.running)); }, []);
  useEffect(() => {
    const active = !!bridge && !!settings && !!installation?.on && installation.surface === 'live';
    if (!active || outputOpen) { setInstallationWaiting(null); return; }
    if (settings!.source.kind === 'file') { setInstallationWaiting('Installation cannot open the output while a video file is the source.'); return; }
    if (performing) { setInstallationWaiting('A Perform show is using the projector. Live\'s output opens when the show ends.'); return; }
    const choice = installationDisplay(installation!.display, displays);
    setInstallationWaiting(choice.waiting);
    if (choice.id === null || triedDisplays.current === displays) return;
    triedDisplays.current = displays;
    const id = choice.id;
    void bridge!.openOutput(id).then(() => { if (installation!.display !== id) void saveInstallation({ display: id }).catch(() => {}); })
      .catch(error => { triedDisplays.current = null; logFault(`Installation could not open the Live output: ${(error as Error).message}`); });
  }, [settings, outputOpen, displays, installation, performing]);
  useEffect(() => {
    if (meridian?.limiterError) logFault(`Live: flash limiter not running: ${meridian.limiterError}`);
    if (meridian?.status.startsWith('Camera lost')) logFault(`Live: ${meridian.status}`);
  }, [meridian]);

  // The local renderer: only while the artwork window is closed.
  const ready = !!settings && access !== null;
  useEffect(() => {
    if (!canvas || !ready || outputOpen) return;
    let made: Stage;
    try { made = new Stage(canvas); } catch (error) { onError((error as Error).message); return; }
    stage.current = made;
    made.onState = setSourceState;
    const now = latest.current;
    made.renderer.blackout = now.blackout;
    made.renderer.flashGuard = now.flashGuard;
    if (now.settings) made.apply(now.settings, now.file);
    const timer = setInterval(() => setFps(made.renderer.stats().fps), 1000);
    const peopleTimer = setInterval(() => { const r = made.peopleReport(); setPeople({ status: r.people, roomCaptured: r.roomCaptured }); setMeridian(made.meridianReadout()); }, 500);
    return () => { clearInterval(timer); clearInterval(peopleTimer); stage.current = null; made.dispose(); setSourceState({ status: 'idle' }); setMeridian(null); };
  }, [canvas, ready, outputOpen]);

  // Every change goes to whichever side is drawing, and is saved shortly after.
  useEffect(() => {
    if (!settings) return;
    stage.current?.apply(settings, file);
    if (outputOpen) bridge?.send({ type: 'settings', settings });
    unsaved.current = settings;
    const timer = setTimeout(() => { unsaved.current = null; void bridge?.saveSettings(settings).catch(() => {}); }, 500);
    return () => clearTimeout(timer);
  }, [settings, file]);
  // Leaving Live within that half second must not lose the last change.
  useEffect(() => () => { if (unsaved.current) void bridge?.saveSettings(unsaved.current).catch(() => {}); }, []);
  useEffect(() => { if (stage.current) stage.current.renderer.view = view; }, [view, outputOpen, canvas, ready]);

  // Sound, the beat, tempo and MIDI: heard only while a link needs them or the operator has the sound panel open.
  const links = settings?.links ?? [];
  // Morphogen is played from the MIDImix, so it listens even with no links set up.
  const morphogen = settings?.look === 'morphogen';
  const midimix = useMorphogenMidimix(morphogen, () => stage.current?.renderer.midimix);
  const music = followsMusic(settings), hears = libraryHears(settings);
  const reacts = links.some(l => l.on && !isBodySignal(l.input)) || morphogen || music || hears.length > 0;
  const [panelOpen, setPanelOpen] = useState(false);
  const [engine, setEngine] = useState<ReactivityEngine | null>(null);
  const meter = useMemo(() => new MeterStore(), []);
  useEffect(() => { if ((reacts || panelOpen) && !engine) setEngine(reactivity()); }, [reacts, panelOpen, engine]);
  // A device on the tempo reads the beat itself.
  const usedInputs = [...new Set([...links.map(l => l.input), ...([...links.map(l => l.input), ...hears].some(i => i.startsWith('tempo.every.')) ? ['tempo.beat', 'tempo.phase', 'tempo.start'] : []), ...(morphogen ? midimixInputs(MIDIMIX_MAP) : []), ...(music ? MERIDIAN_SIGNALS : []), ...hears])].sort().join(' ');
  // Read as they are now, so opening the panel or the output, or a new link, never interrupts the links on screen.
  const listening = useRef({ panelOpen, outputOpen, reacts, usedInputs });
  listening.current = { panelOpen, outputOpen, reacts, usedInputs };
  const active = !!engine && (reacts || panelOpen);
  useEffect(() => {
    if (!engine || !active) return;
    let shown = 0, usedKey = '', used = new Set<string>();
    const off = engine.subscribe(now => {
      const { panelOpen, outputOpen, reacts, usedInputs } = listening.current;
      if (usedInputs !== usedKey) { usedKey = usedInputs; used = new Set(usedInputs.split(' ').filter(Boolean)); }
      // Whether the tempo stands on its own (MIDI, tap, a fixed number) travels with the signals, as in Map.
      const only = onlySignals(heardSignals(now, engine.prefs.tempo), used);
      if (stage.current) stage.current.renderer.signals = only;
      if (outputOpen && reacts) bridge?.send({ type: 'signals', signals: only });
      const t = performance.now();
      if (panelOpen && t - shown > 100) { shown = t; meter.set(now); }
    });
    // With nothing driving them, the looks go back to their sliders as set.
    return () => { off(); if (stage.current) stage.current.renderer.signals = {}; if (listening.current.outputOpen) bridge?.send({ type: 'signals', signals: {} }); };
  }, [engine, active]);

  const update = useCallback((change: (value: LiveSettings) => LiveSettings) => setSettings(value => value && validateLiveSettings(change(value))), []);
  const setBlackout = (on: boolean) => { setBlackoutState(on); if (stage.current) stage.current.renderer.blackout = on; if (outputOpen) bridge?.send({ type: 'blackout', on }); };
  // Refreshed every render, so B always toggles from the latest state; withdrawn when the Live screen goes.
  useEffect(() => { liveOutputControl.toggleBlackout = arm => { if (!outputOpen && !arm) return false; setBlackout(!latest.current.blackout); return true; }; });
  useEffect(() => () => { liveOutputControl.toggleBlackout = keptToggle; }, []);
  // Whether the artwork window is open, its frame rate and how it keeps up, for the top bar and the status line; closed once the Live screen goes.
  const shownFps = outputOpen ? Math.round(fps) : 0;
  useEffect(() => setLiveOutput({ open: outputOpen, fps: shownFps, blackout, guard: flashGuard, ...health }), [outputOpen, shownFps, blackout, flashGuard, health]);
  useEffect(() => () => setLiveOutput(panelFailed.now && liveKept.open ? { open: true, fps: 0, blackout: liveKept.blackout, guard: liveKept.flashGuard, ...HEALTHY } : { open: false, fps: 0, blackout: false, guard: false, ...HEALTHY }), []);
  const setFlashGuard = (on: boolean) => { setFlashGuardState(on); if (stage.current) stage.current.renderer.flashGuard = on; if (outputOpen) bridge?.send({ type: 'flashGuard', on }); };
  const clear = () => { stage.current?.renderer.clear(); if (outputOpen) bridge?.send({ type: 'clear' }); };
  const openOutput = async () => {
    if (!settings || settings.display === null) return;
    // Live's output would take over the projector from a running show.
    if (performService().running) { onError('A Perform show is using the projector. End the show before opening Live\'s output.'); return; }
    try {
      await bridge?.openOutput(settings.display);
      if (installation?.on && installation.surface === 'live' && installation.display !== settings.display) void saveInstallation({ display: settings.display }).catch(() => {});
    }
    catch (error) { onError((error as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); await refreshDisplays(); }
  };
  const closeOutput = () => { void bridge?.closeOutput(); };
  const findWall = () => { if (!outputOpen) return; setWallSearch('searching'); bridge?.send({ type: 'findWall' }); };
  /** Effects shown on this screen's picture alone, until null. */
  const audition = (effects: LiveSettings['effects'] | null) => { if (settings) stage.current?.apply(effects ? { ...settings, effects } : settings, file); };
  const captureRoom = () => {
    if (outputOpen) bridge?.send({ type: 'captureRoom' });
    else { stage.current?.renderer.captureRoom(); setTimeout(() => { const r = stage.current?.peopleReport(); if (r) setPeople({ status: r.people, roomCaptured: r.roomCaptured }); }, 200); }
  };
  const retry = () => { if (settings) stage.current?.retry(settings, file); if (outputOpen) bridge?.send({ type: 'retry' }); };
  const chooseFile = (chosen: File) => { setFile(chosen); update(s => ({ ...s, source: { kind: 'file', deviceId: s.source.deviceId } })); };

  return { settings: settings ?? defaultLiveSettings(), midimix, ready, access, update, sourceState, cameras, displays, outputOpen, blackout, setBlackout, flashGuard, setFlashGuard, clear,
    openOutput, closeOutput, view, setView, people, meridian, installationWaiting, findWall, wallSearch, clearWallSearch: () => setWallSearch(null), captureRoom, audition, fps, preview, setCanvas, file, chooseFile, retry, desktop: !!bridge,
    engine, startEngine: (): ReactivityEngine => { const e = engine ?? reactivity(); if (!engine) setEngine(e); return e; }, signals: meter, reactivityPanel: panelOpen, setReactivityPanel: setPanelOpen };
}

/** A readout from the artwork window, checked: it crosses a process boundary. */
function readMeridian(value: unknown): MeridianReadout | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  return typeof v.status === 'string' && typeof v.bodies === 'number' ? { status: v.status.slice(0, 80), bodies: v.bodies, limiterOn: v.limiterOn === true, limiterError: typeof v.limiterError === 'string' ? v.limiterError.slice(0, 200) : null, qualityReduced: v.qualityReduced === true } : null;
}
