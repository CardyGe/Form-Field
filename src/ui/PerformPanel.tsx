/** The Perform screen: status, the clip grid and the on-screen MIDImix. It plays the set; it never changes Map's shapes or scenes. */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './perform.css';
import { Icon } from './LayerControls';
import { reactivity, reactivityIfStarted } from '../react/engine';
import { PRESETS } from '../core/project';
import { LIVE_SOURCE_ID, isVideoId, usesLive, type ShowDocument } from '../map/show';
import { mapGuardStatus, underOutputGuard } from '../meridian/wall-guard';
import { showGuardPolicy } from '../map/messages';
import { useFlashGuardStatus } from './shell/StatusLine';
import { statusStore } from './shell/status-store';
import { presetComposition, type EditAction } from '../map/editor';
import { zoneShapes } from '../perform/resolve';
import { checkSet } from '../perform/check-set';
import { videoMissing, videoUrl } from '../map/videoUrl';
import { wallFaults } from '../perform/faults';
import { importMapScenes } from '../perform/import-scenes';
import { addRow, assignZone, changeClip, changeRow, clipsInUse, nextEmptyCell, placeClip, removeRow, setCell, uniqueCopy, zonesInOrder, zonesSharingSource } from '../perform/grid-edit';
import { liveTarget } from '../perform/live-dials';
import { MIDIMIX_PERFORM_INPUTS } from '../perform/midimix';
import type { PerformView } from '../perform/service';
import { plannedFollow } from '../perform/sequence';
import { beatAt } from '../perform/timing';
import { MAX_PERFORM_SCENES, type Clip, type PerformanceSet, type Quantize } from '../perform/types';
import ControllerSurface from './ControllerSurface';
import LiveDials from './LiveDials';
import { liveAccent } from './LiveLookControls';
import { accentOf } from './rack/device-look';
import { useClickAway } from './click-away';
import MapMenu, { type MenuEntry } from './MapMenu';
import { findVideo, newSourceId, randomSeed } from './mapActions';
import PerformGrid, { type GridActions } from './PerformGrid';
import { dropRefusal, parseLook, sayDrop } from '../looks/drag';
import { onLibraryPick, setLibraryTarget } from '../looks/target';
import { currentShow, sourceBusy, startPerformShow, useMap, type ClipCopy } from './useMap';
import { onReveal } from '../looks/reveal';
import { usePerform } from './usePerform';
import { usePerformKnobs } from './usePerformKnobs';
import { useMorphogenModeFlag } from './useMorphogenMidimix';
import { useCommands } from '../commands/CommandProvider';
import { performCommands, type PerformKeyApi } from '../commands/perform-commands';

const QUANTIZE: { value: Quantize; label: string }[] = [{ value: '1/4', label: '1 beat' }, { value: '1/2', label: '2 beats' }, { value: '1bar', label: '1 bar' }, { value: '2bar', label: '2 bars' }, { value: '4bar', label: '4 bars' }];
const FULL = 'The set is full. It can hold 64 looks, so clear one you no longer use.';
const REFUSALS: Record<string, string> = { 'too-many-sources': FULL, 'too-many-videos': 'The set is full. It can hold 16 videos, so clear one you no longer use.', 'not-a-video': 'That file is not a video this app can play.', locked: 'That look plays on a locked shape. Unlock it in Map to change it.' };
const stamp = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const newClip = (name: string, sourceId: string): Clip => ({ id: `clip-${stamp()}`, name: name.slice(0, 40), sourceId, hueOffset: 0, blend: null, audioBand: 'level' });

/** The next thing to do or the next thing coming, in one line that can be read from a metre away. */
function nextLine(view: PerformView, set: PerformanceSet, canStart: boolean, outputOpen: boolean): { text: string; urgent: boolean } {
  if (!view.running) return { text: canStart ? outputOpen ? 'Ready to launch' : 'Ready to rehearse' : set.scenes.length ? 'Choose a look' : 'Add a scene', urgent: false };
  if (!view.controls.ready) return { text: 'Press SEND ALL to read the controls', urgent: true };
  const { queue, sceneIndex } = view.launcher, now = beatAt(view.clock, performance.timeOrigin + performance.now());
  const beatsTo = (beat: number) => { const n = Math.max(0, Math.ceil(beat - now)); return `${n} beat${n === 1 ? '' : 's'}`; };
  const scene = queue.find(l => l.sceneIndex !== null);
  if (scene) return { text: `NEXT: ${set.scenes[scene.sceneIndex!]?.name ?? 'Scene'} in ${beatsTo(scene.beat)}`, urgent: false };
  if (queue[0]) return { text: `NEXT: ${set.zones[queue[0].changes[0]?.zone]?.name ?? 'Zone'} in ${beatsTo(queue[0].beat)}`, urgent: false };
  if (sceneIndex < 0) return { text: 'Click a scene, or press BANK ▶', urgent: true };
  if (view.controls.master === 0) return { text: 'Raise Master: the room is black', urgent: true };
  const lit = view.launcher.playing.flatMap((clip, zone) => clip === null ? [] : [view.controls.faders[zone]]);
  if (lit.length && lit.every(level => level === 0)) return { text: 'Raise a fader: the room is black', urgent: true };
  const { followAtBeat } = view.launcher, on = followAtBeat === null ? null : set.scenes[plannedFollow(view.launcher, set) ?? -1];
  if (on) return { text: `Up next: ${on.name} in ${beatsTo(followAtBeat!)}`, urgent: false };
  const up = set.scenes[sceneIndex + 1];
  return { text: up ? `Up next: ${up.name}` : 'Last scene', urgent: false };
}


export default function PerformPanel({ onError, onEditClip, onCopyClip, draftName, onOpenDraft, onShowLibrary, editing = false, sidebar, lookHistory }: { /** A clip's look is open: its own settings stand in for the zone's. */ editing?: boolean; onError: (message: string) => void; /** The look's inspector, shown beside the grid while a clip's look is edited. */ sidebar?: ReactNode; lookHistory?: { undo(): void; redo(): void }; onEditClip: (sourceId: string, name: string) => void; onCopyClip: (copy: ClipCopy) => void; /** A clip draft left open in Studio. */ draftName: string | null; onOpenDraft: () => void; /** Shows the library panel if it is collapsed. */ onShowLibrary: () => void }) {
  const map = useMap(onError);
  const perform = usePerform();
  const { view, service } = perform;
  const set = map.show.performance;
  // The status line's flash guard, for the show's Meridian layers (and a Live playing Meridian): on while a guard runs, off when none does or Map's footer would warn.
  const guardPolicy = useMemo(() => underOutputGuard(showGuardPolicy(map.show), map.flashGuard), [map.show, map.flashGuard]);
  const liveMeridian = usesLive(map.show) && map.live?.look === 'meridian';
  const guardOn = mapGuardStatus(guardPolicy, liveMeridian, { limiting: false, failed: !!map.wallState?.flashGuard?.failed }, map.wallState?.live?.limiter ?? null).on;
  useFlashGuardStatus(guardPolicy.present || liveMeridian ? guardOn : null);
  // Perform's everyday status in the status line: whether the show runs, and how many scenes it has.
  const scenes = set.scenes.length;
  const showNote = `${view.running ? 'Show running' : 'Show stopped'} · ${scenes} scene${scenes === 1 ? '' : 's'}`;
  useEffect(() => { statusStore.setNote(showNote); return () => statusStore.setNote(null); }, [showNote]);
  const [selected, setSelected] = useState<{ row: number; zone: number } | null>(null);
  // The zone the live dials play during a show: a strip head picks it; until then, the first zone playing.
  const [focusZone, setFocusZone] = useState<number | null>(null);
  const dialTarget = liveTarget(map.show, view.running, view.launcher, focusZone, selected);
  useMorphogenModeFlag(usesLive(map.show) && map.live?.look === 'morphogen' && !!map.wallState?.live?.midimix?.active);
  /** What a zone plays, in its look's own colour: the strip that works it wears it. */
  const accentOfZone = (zone: number) => {
    const id = map.show.performance.clips.find(c => c.id === view.launcher.playing[zone])?.sourceId, layer = map.show.sources.find(s => s.id === id)?.project.layers[0];
    return layer ? accentOf(layer, 'src') : id === LIVE_SOURCE_ID && map.live ? liveAccent(map.live) : null;
  };
  usePerformKnobs(map, dialTarget, !!dialTarget && sourceBusy(dialTarget.sourceId));
  // Show where used, from the library: the first cell holding a clip of the look is selected.
  useEffect(() => onReveal(uses => {
    const clipIds = new Set(uses.filter(u => u.kind === 'clip').map(u => u.id)), scenes = currentShow().performance.scenes;
    for (let row = 0; row < scenes.length; row++) {
      const zone = scenes[row].cells.findIndex(c => c !== null && clipIds.has(c));
      if (zone >= 0) { setSelected({ row, zone }); return; }
    }
  }), []);
  const [zoneMenu, setZoneMenu] = useState<{ x: number; y: number; zone: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  useClickAway(confirming, '.pf-confirm > div', () => setConfirming(false));
  const [checkOpen, setCheckOpen] = useState(false);
  useClickAway(checkOpen, '.pf-check, .pf-check-button', () => setCheckOpen(false));
  const [launchMenu, setLaunchMenu] = useState<{ x: number; y: number } | null>(null);
  const closeLaunchMenu = useCallback(() => setLaunchMenu(null), []);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((text: string) => { setNote(text); if (noteTimer.current) clearTimeout(noteTimer.current); noteTimer.current = setTimeout(() => setNote(null), 6000); }, []);
  useEffect(() => () => { if (noteTimer.current) clearTimeout(noteTimer.current); }, []);
  // Rehearsal lives in the engine, so it is still there after a trip to another section.
  const [, soundChanged] = useReducer((n: number) => n + 1, 0);
  const soundEngine = map.engine ?? reactivityIfStarted();
  useEffect(() => soundEngine ? soundEngine.onChange(soundChanged) : undefined, [soundEngine]);
  const rehearsal = soundEngine?.audio.rehearsal ?? null;
  const mixPicker = useRef<HTMLInputElement>(null);
  const loadingMix = soundEngine?.audio.fileLoading ?? false;
  /** The file stays where it is on disk and is read locally as it plays. It is handed over at once, so a later Stop or pick always wins. */
  const playMix = (file: File) => {
    map.startEngine().rehearse(file).catch(() => say('That file could not be played. Try WAV, MP3 or similar. The sound input is unchanged.'));
  };
  const inputGone = () => !!soundEngine && ['lost', 'missing', 'failed', 'refused'].includes(soundEngine.audio.status.state);
  const stopRehearsal = async () => {
    if (!soundEngine) return;
    await soundEngine.rehearse(null);
    if (inputGone()) say(`Your sound input is not available. ${service.running ? 'The show keeps running on the held tempo.' : 'Check it is plugged in, or choose another.'}`);
  };
  const mixFault = soundEngine?.rehearsalFault ?? false;
  useEffect(() => {
    if (!mixFault || !soundEngine) return;
    soundEngine.rehearsalFault = false;
    say(`The mix could not be read any more, so rehearsal stopped.${inputGone() ? ' Your sound input is not available.' : ''}${service.running ? ' The show keeps running.' : ''}`);
  }, [mixFault, soundEngine]);
  useEffect(() => { window.__studioTest = { ...window.__studioTest, performSet: () => map.currentShow().performance }; }, [map.currentShow]);
  // Grid edits undo here, as Map's do there. A step the running show cannot take says why.
  useEffect(() => { if (map.lastRefusal && /^(That undo|Map scenes|End the Perform)/.test(map.lastRefusal)) say(map.lastRefusal); }, [map.lastRefusal, say]);
  // The controller keys, Space, F and ⌘Z run through the command list. One object, refreshed every render, so they reach the latest state.
  const performKeys = useRef({} as PerformKeyApi).current;
  Object.assign(performKeys, {
    running: () => service.running, press: perform.press, release: perform.release, drop: perform.drop,
    tap: () => { if (service.running) service.action({ type: 'tap' }); else reactivity().tap(); }, follow: () => service.action({ type: 'follow' }), undo: lookHistory?.undo ?? map.undo, redo: lookHistory?.redo ?? map.redo,
  } satisfies PerformKeyApi);
  useCommands(performCommands(performKeys), [performKeys]);

  /** What the running show still needs, so an edit can never pull a clip out from under it. */
  const inUse = () => clipsInUse(service.view().launcher);
  type Tell = (reason: string) => void;
  const sayRefusal: Tell = reason => say(REFUSALS[reason] ?? 'That change could not be made.');
  const apply = (action: EditAction, tell = sayRefusal) => {
    const ok = map.dispatch(action);
    if (!ok) tell(map.currentRefusal() ?? '');
    return ok;
  };
  const edit = (next: PerformanceSet, tell = sayRefusal) => apply({ type: 'setPerformance', performance: next }, tell);
  const current = () => map.currentShow().performance;

  /** True when the cell took the look. The show's own looks and videos are placed by reference: no copy, no new source. */
  const fillCell = (row: number, zone: number, look: string, tell = sayRefusal): boolean => {
    const base = current(), ref = parseLook(look);
    if (look === 'live') return edit(placeClip(base, row, zone, newClip('Live', LIVE_SOURCE_ID), inUse()), tell);
    if (look === 'video') {
      void window.studio?.map?.chooseVideo().then(file => {
        if (!file) return;
        const videoId = `video-${stamp()}`;
        apply({ type: 'addClipVideo', videoId, path: file.path, name: file.name, performance: placeClip(current(), row, zone, newClip(file.name, videoId), inUse()) }, tell);
      });
      return false;
    }
    if (ref?.kind === 'look' || ref?.kind === 'video') {
      const show = map.currentShow(), id = ref.kind === 'look' ? ref.sourceId : ref.videoId;
      const name = ref.kind === 'look' ? show.sources.find(s => s.id === id)?.project.name : show.videos.find(v => v.id === id)?.name;
      if (name === undefined) { tell('not-found'); return false; }
      return edit(placeClip(base, row, zone, newClip(name, id), inUse()), tell);
    }
    const preset = PRESETS.find(p => `preset:${p.id}` === look);
    const project = preset && presetComposition(preset.id, randomSeed());
    if (!preset || !project) return false;
    const sourceId = newSourceId();
    return apply({ type: 'addClipSource', sourceId, project, performance: placeClip(base, row, zone, newClip(preset.name, sourceId), inUse()) }, tell);
  };
  /** A look dragged onto a cell, or clicked in the library for the selected one: a refusal goes to the status line, and a look that lands clears it. */
  const dropLook = (row: number, zone: number, look: string) => { const took = fillCell(row, zone, look, reason => sayDrop(dropRefusal(reason))); if (took) sayDrop(null); return took; };
  // The selected cell is what a click in the library fills, and the library's header names it. Its Video button sends 'video', which asks for a file.
  // During a show only an empty cell can be filled from the library, so a stray click never replaces what a scene plays.
  const targetName = selected && set.scenes[selected.row] && !(view.running && set.scenes[selected.row].cells[selected.zone])
    ? `${set.scenes[selected.row].name} · ${set.zones[selected.zone]?.name ?? 'Zone'}` : null;
  useEffect(() => { setLibraryTarget(selected && targetName !== null ? { kind: 'cell', row: selected.row, zone: selected.zone, name: targetName } : null); }, [selected?.row, selected?.zone, targetName]);
  useEffect(() => () => setLibraryTarget(null), []);
  const pickedRef = useRef((_value: string) => {});
  pickedRef.current = value => {
    if (!selected || targetName === null) return;
    if (service.running && current().scenes[selected.row]?.cells[selected.zone]) { sayDrop('Pick an empty cell during a show.'); return; }
    const { row, zone } = selected, wasEmpty = !current().scenes[row]?.cells[zone];
    // Filling an empty cell moves on to the next one, so a set is filled by clicking looks. A look clicked over another stays, to try more.
    if (dropLook(row, zone, value) && wasEmpty && !service.running) setSelected(nextEmptyCell(current(), row, zone) ?? selected);
  };
  useEffect(() => { onLibraryPick(value => pickedRef.current(value)); return () => onLibraryPick(null); }, []);
  /** A cell chosen to fill: the library shows, if it was collapsed, when the cell is empty. */
  const chooseCell = (row: number, zone: number) => {
    setSelected({ row, zone });
    if (!current().scenes[row]?.cells[zone]) onShowLibrary();
  };
  /** One draft at a time, so a second edit can never replace one that has not been applied. */
  const draftInTheWay = () => { if (draftName !== null) say(`Apply or discard the draft of ${draftName} first.`); return draftName !== null; };
  const editClip = (row: number, zone: number) => {
    const base = current(), clip = base.clips.find(c => c.id === base.scenes[row]?.cells[zone]);
    if (!clip || clip.sourceId === LIVE_SOURCE_ID || isVideoId(clip.sourceId) || draftInTheWay()) return;
    onEditClip(clip.sourceId, clip.name);
  };
  const duplicate = (row: number, zone: number) => {
    const base = current(), clipId = base.scenes[row]?.cells[zone], clip = base.clips.find(c => c.id === clipId), show = map.currentShow();
    if (!clip || clip.sourceId === LIVE_SOURCE_ID) return;
    if (!isVideoId(clip.sourceId) && draftInTheWay()) return;
    const name = `${clip.name.slice(0, 35)} copy`;
    if (isVideoId(clip.sourceId)) {
      const video = show.videos.find(v => v.id === clip.sourceId);
      if (!video) return;
      const videoId = `video-${stamp()}`, copy = { ...newClip(name, videoId), hueOffset: clip.hueOffset, blend: clip.blend, audioBand: clip.audioBand };
      apply({ type: 'addClipVideo', videoId, path: video.path, name: video.name, speed: video.speed, tempoSync: video.tempoSync, performance: placeClip(base, row, zone, copy, inUse()) });
      return;
    }
    const source = show.sources.find(s => s.id === clip.sourceId);
    if (!source) return;
    const sourceId = newSourceId(), copy = { ...newClip(name, sourceId), hueOffset: clip.hueOffset, blend: clip.blend, audioBand: clip.audioBand };
    // During a show the copy is made at Apply, so a Discard leaves the show exactly as it was.
    if (service.running) { onCopyClip({ fromSourceId: source.id, sourceId, clip: copy, row, zone }); return; }
    if (!apply({ type: 'addClipSource', sourceId, project: structuredClone(source.project), speed: source.speed, tempoSync: source.tempoSync, performance: placeClip(base, row, zone, copy, inUse()) })) return;
    onEditClip(sourceId, name);
  };

  /** Make unique: this clip gets its own copy of the look, in the same cell, and Create stays shut. Not during a show. */
  const makeUnique = (row: number, zone: number) => {
    if (service.running) return;
    const action = uniqueCopy(map.currentShow(), row, zone, { sourceId: newSourceId(), clipId: `clip-${stamp()}` }, inUse());
    const tell: Tell = reason => statusStore.warn('library', reason === 'too-many-sources' ? 'The show is full. It can hold 64 looks.' : 'That clip could not be made unique.');
    if (action && apply(action, tell)) statusStore.warn('library', null);
  };

  const actions: GridActions = {
    dropLook,
    makeUnique,
    linkClip: (row, zone, clipId) => { edit(setCell(current(), row, zone, clipId, inUse())); },
    clear: (row, zone) => { edit(setCell(current(), row, zone, null, inUse())); },
    duplicate,
    findFile: videoId => { const video = map.currentShow().videos.find(v => v.id === videoId); if (video) void findVideo(video, action => apply(action)); },
    editClip,
    setBlend: (clipId, blend) => { edit(changeClip(current(), clipId, { blend })); },
    setBand: (clipId, audioBand) => { edit(changeClip(current(), clipId, { audioBand })); },
    setTiming: (sourceId, beats) => { apply({ type: 'setTempoSync', sourceId, beats }); },
    addScene: () => { if (service.running) say('End the show to add a scene.'); else if (edit(addRow(current(), `pscene-${stamp()}`))) setSelected({ row: current().scenes.length - 1, zone: Math.max(0, current().zones.findIndex(z => z.target)) }); },
    removeScene: row => { if (service.running) say('End the show before deleting a scene.'); else { edit(removeRow(current(), row)); setSelected(cell => !cell || cell.row === row ? null : cell.row > row ? { ...cell, row: cell.row - 1 } : cell); } },
    renameScene: (row, name) => { edit(changeRow(current(), row, { name })); },
    setIncludeCeiling: (row, includeProtected) => { edit(changeRow(current(), row, { includeProtected })); },
    setMoveOn: (row, follow) => { edit(changeRow(current(), row, { follow })); },
    chooseZone: (zone, x, y) => { if (service.running) say('Zones stay as they are during a show. End the show to change them.'); else setZoneMenu({ x, y, zone }); },
    clickCell: (row, zone) => {
      if (!service.running) { chooseCell(row, zone); return; }
      if (!current().scenes[row]?.cells[zone]) return;
      if (!service.view().controls.ready) { say('Press Send All first.'); return; }
      service.action({ type: 'launchCell', row, zone });
      // The dials move to this zone, and show the new look once it lands.
      setFocusZone(zone);
    },
    clickScene: row => {
      if (!service.running) return;
      if (service.view().controls.ready) service.action({ type: 'launchScene', row }); else say('Press Send All first.');
    },
    fillCell: chooseCell,
  };
  const zoneEntries = (zone: number): MenuEntry[] => {
    const show: ShowDocument = map.show, target = set.zones[zone].target;
    // A place belongs to one zone: a second zone on it would stay dark.
    const takenBy = (kind: 'group' | 'shape', id: string) => set.zones.findIndex((z, i) => i !== zone && z.target?.kind === kind && z.target.id === id);
    const named = (name: string, other: number) => other >= 0 ? `${name} (zone ${other + 1})` : name;
    const groups = show.groups.map((g): MenuEntry => ({ kind: 'item', label: named(g.name, takenBy('group', g.id)), disabled: takenBy('group', g.id) >= 0, checked: target?.kind === 'group' && target.id === g.id, onSelect: () => { edit(assignZone(current(), zone, { kind: 'group', id: g.id }, g.name)); } }));
    const loose = show.shapes.filter(s => !s.blocker && s.groupId === null);
    const shapes = loose.map((s): MenuEntry => ({ kind: 'item', label: named(s.name, takenBy('shape', s.id)), disabled: takenBy('shape', s.id) >= 0, onSelect: () => { edit(assignZone(current(), zone, { kind: 'shape', id: s.id }, s.name)); } }));
    return [
      ...groups, ...(groups.length && shapes.length ? [{ kind: 'separator' } as MenuEntry] : []), ...shapes,
      ...(groups.length + shapes.length === 0 ? [{ kind: 'item', label: 'Draw shapes in Map first', disabled: true, onSelect: () => {} } as MenuEntry] : []),
      { kind: 'separator' },
      { kind: 'item', label: 'Use Map groups in order', disabled: !show.groups.length, onSelect: () => { edit(zonesInOrder(current(), 'group', show.groups)); } },
      { kind: 'item', label: 'Use Map shapes in order', disabled: !loose.length, onSelect: () => { edit(zonesInOrder(current(), 'shape', loose)); } },
      { kind: 'item', label: 'No place', disabled: !target, onSelect: () => { edit(assignZone(current(), zone, null)); } },
    ];
  };

  /** A show never inherits Map's Test grid or Freeze unseen. The chosen cell is let go, so the library fills nothing until an empty cell is chosen. */
  const startShow = () => {
    const cleared = [map.testGrid ? 'Test grid' : '', map.freeze ? 'Freeze' : ''].filter(Boolean);
    if (map.testGrid) map.setTestGrid(false);
    if (map.freeze) map.setFreeze(false);
    setSelected(null);
    setLibraryTarget(null);
    startPerformShow();
    if (cleared.length) say(`${cleared.join(' and ')} turned off for the show.`);
  };
  /** A one-time copy of Map's scenes into new rows. Map stays as it is, and it is one undo step. */
  const importScenes = () => {
    if (service.running) { say('End the show to import Map scenes.'); return; }
    const show = map.currentShow(), before = show.performance, mapScenes = show.scenes.length;
    if (mapScenes === 0) { say('Map has no scenes to import.'); return; }
    if (!before.zones.some(z => z.target)) { say('Give a zone a place first, so there is something to copy.'); return; }
    const next = importMapScenes(show, () => `p${stamp()}`);
    const added = next.scenes.length - before.scenes.length;
    if (added <= 0) { say(`The set already has ${MAX_PERFORM_SCENES} scenes, so none were imported.`); return; }
    if (!edit(next)) return;
    const skipped = mapScenes - added;
    const fresh = next.scenes.slice(before.scenes.length), ceilingClip = fresh.some(sc => sc.cells.some((c, z) => c !== null && next.zones[z].protected));
    say(`Imported ${added} Map scene${added === 1 ? '' : 's'}${skipped > 0 ? `; ${skipped} skipped because the set holds ${MAX_PERFORM_SCENES}` : ''}.${ceilingClip ? ' Imported scenes leave the ceiling alone until you switch it on for the scene.' : ''}`);
  };
  const timed = useMemo(() => Object.fromEntries(set.clips.filter(c => view.prepareMs[c.sourceId] !== undefined).map(c => [c.id, view.prepareMs[c.sourceId]])), [set.clips, view.prepareMs]);
  const canStart = map.loaded && set.scenes.some(s => s.cells.some(c => c !== null));
  const faults = useMemo(() => wallFaults(map.wallState), [map.wallState]);
  // Check Set looks for the files itself, so it can say so before the projector is open.
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const videoFiles = map.show.videos.map(v => `${v.id} ${v.path}`).join('\n');
  useEffect(() => {
    if (!checkOpen || !map.desktop) return;
    let current = true;
    void Promise.all(map.currentShow().videos.map(async v => await videoMissing(videoUrl(v.path)) ? [v.id] : [])).then(ids => { if (current) setMissing(new Set(ids.flat())); });
    return () => { current = false; };
  }, [checkOpen, videoFiles, map.desktop]);
  const heavy = view.stuck.filter(id => !faults.has(id));
  const line = nextLine(view, set, canStart, map.outputOpen);
  // Share Check Set's ownership rules. A rehearsal can start without a wall route.
  const unplaced = useMemo(() => {
    if (view.running || !canStart) return -1;
    return zoneShapes(set.zones, map.show.shapes).findIndex((ids, zone) =>
      !ids.length && set.scenes.some(scene => scene.cells[zone] != null));
  }, [view.running, canStart, set.zones, set.scenes, map.show.shapes]);

  const stateKey = rehearsal ? 'rehearsing' : view.running ? 'running' : 'stopped';
  return <section className="live-shell pf-shell" role="region" aria-label="Perform" data-side={sidebar ? '' : undefined} data-editing={editing && !sidebar ? '' : undefined}>
    <div className="ws-toolbar">
      <div className="pf-health">
        <div className="pf-group">
          <button type="button" className="pf-head-btn pf-check-button" aria-expanded={checkOpen} title="List anything likely to go wrong. Changes nothing." onClick={() => setCheckOpen(o => !o)}>Check Set</button>
          <button type="button" className="pf-head-btn" disabled={view.running} title={view.running ? 'End the show to import Map scenes' : "Copy Map's scenes into new rows. Map stays as it is."} onClick={importScenes}>Import Map scenes</button>
          <button type="button" className="icon-button" aria-label="Undo" disabled={!map.canUndo} title="Undo a grid edit · ⌘Z" onClick={map.undo}><Icon name="undo" /></button>
          <button type="button" className="icon-button" aria-label="Redo" disabled={!map.canRedo} title="Redo · ⇧⌘Z" onClick={map.redo}><Icon name="redo" /></button>
        </div>
        {map.outputOpen
          ? <button type="button" className="pf-head-btn pf-projector on" onClick={map.closeOutput}>Close output</button>
          : <button type="button" className="pf-head-btn pf-projector" disabled={!map.desktop || map.display === null} onClick={() => void map.openOutput()}>Open output</button>}
      </div>
    </div>
    <div className="pf-status">
      <div className="pf-left">
        <span className={`pf-state ${stateKey}`} title="Whether the show is running"><i />{stateKey === 'rehearsing' ? 'Rehearsing' : stateKey === 'running' ? 'Running' : 'Stopped'}</span>
        {view.running
          ? <button type="button" className="pf-key end" onClick={() => setConfirming(true)}>End show</button>
          : <button type="button" className="pf-key start" disabled={!canStart} title={canStart ? view.midi === 'connected' ? 'Start the show. The room stays black until Send All and the first scene.' : 'Start the show. The room stays black until the first scene.' : 'Add a scene with a clip first'} onClick={startShow}>Start show</button>}
      </div>
      <div className="pf-mid">
        {/* Not a native select: one would keep the keyboard after closing, and the controller keys would silently stop. */}
        <div className="pf-launch">Launch<button type="button" aria-label="Launch timing" aria-haspopup="menu" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setLaunchMenu({ x: r.left, y: r.bottom + 4 }); }}>{QUANTIZE.find(q => q.value === set.launchQuantize)?.label}</button></div>
        {unplaced >= 0
          ? <button className="pf-next pf-route" title={`Choose a place for ${set.zones[unplaced].name}`} onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect();
              actions.chooseZone(unplaced, rect.left, rect.bottom);
            }}>Zone {unplaced + 1} needs a place</button>
          : <div className={`pf-next ${line.urgent ? 'urgent' : ''}`} role="status">{line.text}</div>}
        {(map.freeze || map.testGrid) && <div className="pf-flags">
          {map.freeze && <button type="button" aria-label="Frozen: turn off" onClick={() => map.setFreeze(false)}>FROZEN ✕</button>}
          {map.testGrid && <button type="button" aria-label="Test grid: turn off" onClick={() => map.setTestGrid(false)}>TEST GRID ✕</button>}
        </div>}
        {/* A note appears here and never moves the grid: the bar has one height. */}
        <div className="pf-notices" role="status" title={[note, ...view.notices].filter(Boolean).join('\n')}>
          {draftName !== null && <span>Draft of {draftName} is open <button type="button" className="pf-head-btn" onClick={onOpenDraft}>Back to draft</button></span>}
          {note && <span>{note}</span>}
          {heavy.length > 0 && <span className="bad"><i className="pf-dot-red" />{heavy.length === 1 ? 'A look is' : `${heavy.length} looks are`} too heavy to get ready. The zone keeps its current look.</span>}
          {view.notices.map(n => <span key={n} className="bad">{n}</span>)}
        </div>
      </div>
      <div className="pf-right">
        {/* Tap, Resync and Blackout live in the top bar, on every screen: not a second set here. */}
        <button type="button" className={`pf-key ${view.running && view.clock.state === 'manual' ? 'attention' : ''}`} disabled={!view.running} title="F · go back to following the music" onClick={() => service.action({ type: 'follow' })}>Follow</button>
        <div className="pf-rehearse" role="group" aria-label="Rehearsal">
          <input ref={mixPicker} type="file" hidden accept=".wav,.mp3,.m4a,.aac,.flac,.ogg,.opus" aria-label="Rehearsal file"
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) playMix(file); }} />
          {rehearsal
            ? <>
              <button type="button" className="pf-head-btn" aria-label={rehearsal === 'paused' ? 'Play rehearsal' : 'Pause rehearsal'} onClick={e => { e.currentTarget.blur(); soundEngine?.audio.pauseFile(rehearsal === 'playing'); }}>{rehearsal === 'paused' ? 'Play' : 'Pause'}</button>
              <button type="button" className="pf-head-btn" aria-label="Stop rehearsal" title="Stop and go back to the chosen sound input" onClick={e => { e.currentTarget.blur(); void stopRehearsal(); }}>Stop</button>
              <button type="button" className="pf-head-btn" disabled={loadingMix} title="Play a different recorded mix" onClick={e => { e.currentTarget.blur(); mixPicker.current?.click(); }}>{loadingMix ? 'Loading mix' : 'Change mix'}</button>
            </>
            : <button type="button" className="pf-head-btn" disabled={loadingMix} title="Practise with a recorded mix. It plays to the speakers and is never saved." onClick={e => { e.currentTarget.blur(); mixPicker.current?.click(); }}>{loadingMix ? 'Loading mix' : 'Rehearse'}</button>}
        </div>
      </div>
    </div>
    <div className="pf-main">
      <div className="pf-grid-area" style={{ '--rows': Math.max(1, set.scenes.length) } as CSSProperties}>
        <PerformGrid set={set} show={map.show} view={view} faults={faults} selected={selected} actions={actions} />
      </div>
      <LiveDials knobPins={map.show.knobPins} target={dialTarget} running={view.running} shared={dialTarget ? zonesSharingSource(set, dialTarget.sourceId) : []} busy={!!dialTarget && sourceBusy(dialTarget.sourceId)}
        dispatch={(action, merge) => { const ok = map.dispatch(action, merge); if (!ok) sayRefusal(map.currentRefusal() ?? ''); return ok; }} />
      <ControllerSurface view={view} set={set} focus={view.running ? dialTarget?.zone ?? focusZone : null} onFocus={setFocusZone} held={perform.held} press={perform.press} release={perform.release} control={e => service.control(e)} sendAll={perform.sendAll} accentOfZone={accentOfZone} />
    </div>
    {launchMenu && <MapMenu x={launchMenu.x} y={launchMenu.y} label="Launch timing" onClose={closeLaunchMenu} entries={QUANTIZE.map((q): MenuEntry => ({ kind: 'item', label: q.label, checked: set.launchQuantize === q.value, onSelect: () => { edit({ ...current(), launchQuantize: q.value }); } }))} />}
    {checkOpen && <aside className="pf-sound pf-check" aria-label="Check Set" data-controller-keys>
      <div className="pf-aside-head"><strong>Check Set</strong><button type="button" className="pf-head-btn" aria-label="Close Check Set" onClick={() => setCheckOpen(false)}>Close</button></div>
      <ul>{checkSet(map.show, { bpm: view.running ? view.clock.bpm : undefined, prepareMs: timed, missing, midiInputs: MIDIMIX_PERFORM_INPUTS }).sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error')).map((r, i) => <li key={i} className={r.level}><b>{r.level === 'error' ? 'Problem' : 'Check'}</b> {r.message}</li>)}</ul>
    </aside>}
    {zoneMenu && <MapMenu x={zoneMenu.x} y={zoneMenu.y} label={`Place for zone ${zoneMenu.zone + 1}`} entries={zoneEntries(zoneMenu.zone)} onClose={() => setZoneMenu(null)} />}
    {confirming && <div className="pf-confirm" role="dialog" aria-modal="true" aria-label="End the show?">
      <div><h2>End the show?</h2><p>The projector stays on and goes back to Map's picture.</p>
        <div className="pf-confirm-keys"><button type="button" autoFocus className="pf-key" onClick={() => setConfirming(false)}>Keep playing</button>
          <button type="button" className="pf-key end" onClick={() => { perform.endShow(); setConfirming(false); }}>End show now</button></div></div>
    </div>}
  {sidebar}
  </section>;
}
