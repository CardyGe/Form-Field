import { sameProjectData } from '../core/project-equality';
import { KALEIDOSCOPE_MOTIFS, KALEIDOSCOPE_SYMMETRIES, kaleidoscopeRouteHidden } from './kaleidoscope-controls';
import { INSTRUMENTS, isInstrument, PROJECTION_LOOK_IDS } from '../core/instruments';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent as ReactDragEvent, type CSSProperties, type RefObject, type ReactNode } from 'react';
import type { ExportFormat, Supersample, ExportJob, ExportProgress, Layer, LayerKind, Modulation, Project, StudioStatus } from '../shared/types';
import { KALEIDOSCOPE_INPUT, MACRO_PINS_MAX, macroDefinitions, assertImportableImage, createLayer, MAX_IMPORT_SIDE, createProject, parameterDefinitions, PRESETS, validateProject, visibleParameterDefinitions, SUPER8_MODES, FLAT_LOOK_IDS, FRACTAL_FAMILIES, FRACTAL_VARIANTS, FRACTAL_PROJECTION_LOOK_IDS, FINISH_LOOKS, applyFinish, finishSupported, hashSeed, SURFACE_VARIANTS } from '../core/project';
import { frameCount, phaseAtFrame } from '../core/timeline';
import { isEvolving } from '../core/playback';
import { SurfaceEditor } from './SurfaceEditor';
import { ColourInput, NumberBox, LayerShapeControls, Parameter, ChoiceParameter, Icon, MacroPins, MotionRows, patterns, mirrorModes, sculptureForms } from './LayerControls';
import { MacroBar } from './MacroBar';
import { pinMacro, pinsOf, unpinMacro } from '../core/macros';
import { layerSubject, press, stopAuto } from './rack/vary-store';
import { FinishSections, type FinishPanel } from './FinishControls';
import { DeviceRack } from './rack/DeviceRack';
import { motionNow } from '../rack/moving';
import { FootSlot } from './rack/Foot';
import { accentOf } from './rack/device-look';
import { BLENDS, LayerList } from './LayerList';
import { useClickAway } from './click-away';
import { selectDevice, setSolo, useRack } from './rack/rack-store';
import { bareView, soloView } from '../rack/knobs';
import { deviceOfKey, effectOf, keptBy, settingName } from '../rack/dials';
import { useCreateKnobs } from './useCreateKnobs';
import { finishEffectOn, finishRackEffects, toggleFinishEffect } from './finish-rack';
import { browseEffects, onBrowseEffects, setEffectsTarget } from './effects-store';
import { visibleBelow } from '../rendering/warp';
import { GRAPHIC_FAMILIES, GRAPHIC_VARIANTS } from '../core/graphics';
import graphicThumb from './assets/graphics.png';
import surfaceThumb from './assets/surface.png';
import sculptureThumb from './assets/sculpture.png';
import fractalThumb from './assets/fractal.png';
import kaleidoscopeThumb from './assets/kaleidoscope.png';
import oilThumb from './assets/oil.png';
import liquidThumb from './assets/liquid.png';
import smokeCloudThumb from './assets/smokecloud.png';
import scopeThumb from './assets/scope.png';
import meridianThumb from './assets/meridian.png';
import super8Thumb from './assets/super8.png';
import { StudioRenderer } from '../rendering/StudioRenderer';
import { Preview } from './Preview';
import { ReactDevices, linkFor } from './ReactControls';
import { reactivity, type ReactivityEngine } from '../react/engine';
import { usesTunnelAudio } from '../react/tunnel-audio';
import { usesTileLightAudio } from '../react/tile-light';
import { MeterStore } from '../react/meter';
import { reconcileTile, tileBlockers } from '../core/tile-edges';
import { useWorkspace } from './useWorkspace';
import LivePanel from './LivePanel';
import MixPanel from './MixPanel';
import { mixSession } from '../mix/session';
import { loadLook } from './mix-load';
import { KIND_LABELS } from '../core/library';
import { flushDraftShow, restorePrivateDraft, privateDraftMetadata, currentShow, editShow, lookOnWall, mapStatus, onMapStatus, onShowChange, toggleMapBlackout, applyClipDraft, beginClipCopyDraft, beginClipEdit, beginLookEdit, beginStudioEdit, clipApplyStarting, clipDraftIsCopy, clipDraftOnWall, clipDraftZones, discardClipDraft, endStudioEdit, onClipApplySettled, onClipDraftFailed, onStudioWallWarning, reopenFailedDraft, studioEdit, wallStaysOpen, type ClipCopy } from './useMap';
import { performService } from '../perform/service';
import { LookPreviews, useBrowserPreviews } from './lookPreviews';
import { recoveredDraftStash, readDraftRecovery, type DraftRecovery, addToShowRefusal, lookEditBar, projectForStudioSave, stashStudio, type ShapeEdit, type StudioStash } from './studio-edit';
import { carriesLook, LOOK_DRAG, parseLook, useLookDrag } from '../looks/drag';
import { isTextEntry } from '../map/keys';
import { NO_STEP } from '../map/undo-group';
import { newSourceId } from './mapActions';
import MapPanel from './MapPanel';
import PerformPanel from './PerformPanel';
import { PanelBoundary } from './PanelBoundary';
import { MeridianControls, useMeridianPerformance, type MeridianPerformance } from './MeridianControls';
import { listensToMusic, motionParameters } from '../meridian/panel';
import { MERIDIAN_DEFAULTS, motionIgnored } from '../meridian/parameters';
import { sameCanvasValues } from '../core/canvas-interaction';
import { loadInstallation } from './installation';
import { CommandProvider, useCommands, useContextKeys, useRegistry } from '../commands/CommandProvider';
import { studioCommands, type StudioApi } from '../commands/studio-commands';
import { meridianCommands, type MeridianKeyApi } from '../commands/meridian-commands';
import { outputCommands, type OutputKeyApi } from '../commands/output-commands';
import { workspaceCommands, type WorkspaceApi } from '../commands/view-commands';
import { CommandViews } from './shell/CommandViews';
import { TopBar } from './shell/TopBar';
import { MotionEditor, MotionStrip, defaultMod } from './MotionEditor';
import { Bars, SoundRows, SoundStrip, newLayerLink, type SoundRowsApi } from './SoundLink';
import { isClockTarget } from '../core/clocks';
import { handOf, isHandTarget } from '../core/hand-links';
import { handName } from '../mix/board';
import { hasLayerLinks, layerLink, layerLinkRange, linkBlocked, setLayerLink } from '../core/layer-links';
import { linksNeedSound, type Link } from '../react/links';
import { signalLabel } from '../react/signals';
import { StatusLine, useFlashGuardStatus } from './shell/StatusLine';
import { Library } from './shell/Library';
import { SendToMix } from './shell/MixTarget';
import { FoldEntry, FoldHeading } from './shell/library-place';
import { setOpenLook } from '../looks/open-look';
import { statusStore } from './shell/status-store';
import type { Workspace } from '../commands/registry';
import { liveOutputControl } from './useLive';
import { followLiveOutput } from './live-output';
import { showEntries } from '../looks/looks';
import { SINGLE_PRESET_KINDS, duplicateLayer, pickPreset, placeLayer, selectionAfter, soloLayer, startingLayer, startingLooks, type Solo } from '../looks/layers';

const TAU = Math.PI * 2;
const uid = () => crypto.randomUUID();
const resolutions = ['3840x2160', '4096x2160', '3840x2400', '2160x3840', '2160x2160', '1920x1200', '1920x1080', '960x540'];
const rates = ['24/1', '25/1', '30/1', '50/1', '60/1', '30000/1001', '60000/1001'];
const actualDuration = (p: Project) => frameCount(p) * p.fps.den / p.fps.num;
const kindLabels = KIND_LABELS;

/** The Layer presets browser's one preview renderer, held while it is shown and not while a show runs. */
function PreviewHost({ children }: { children(previews: LookPreviews | null): ReactNode }) { return <>{children(useBrowserPreviews())}</>; }

/** The selected layer with one finish on it, alone on a fresh composition, for a card's picture. */
function finishProject(layer: Layer, finishId: string): Project | null {
  try { const p = createProject(); p.layers = [{ ...applyFinish(layer, finishId), visible: true, opacity: 1, blend: 'normal' }]; return validateProject(p); } catch { return null; }
}
const finishKey = (layer: Layer, finishId: string) => `finish:${finishId}:${layer.id}:${hashSeed(JSON.stringify([layer.params, layer.palette, layer.image?.name]))}`;

/**
 * A card of the Layer presets browser: a 16:9 picture made when it scrolls into view (a bundled one where there is one),
 * a moving preview after resting on it, then the name and caption as children.
 */
function LookCard({ previews, stillKey, delay = 0, fixed, applied, help, className = '', disabled, make, play, onClick, children }: {
  previews: LookPreviews | null; stillKey: string; delay?: number; fixed?: string; applied?: boolean; help?: string; className?: string; disabled?: boolean;
  make(previews: LookPreviews): Promise<string | null>; play(previews: LookPreviews, target: HTMLCanvasElement): void; onClick(): void; children: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(() => LookPreviews.held(stillKey) ?? null);
  const [playing, setPlaying] = useState(false);
  const card = useRef<HTMLButtonElement>(null), canvas = useRef<HTMLCanvasElement>(null), rest = useRef(0), latest = useRef({ make, play });
  latest.current = { make, play };
  useEffect(() => {
    if (!previews || fixed || disabled || !card.current) return;
    let cancelled = false, wait = 0;
    const seen = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      seen.disconnect();
      // A changed key (a finish on an edited layer) settles first, so dragging a slider does not render every card.
      wait = window.setTimeout(() => { void latest.current.make(previews).then(made => { if (!cancelled && made) setUrl(made); }); }, LookPreviews.held(stillKey) ? 0 : delay);
    });
    seen.observe(card.current);
    return () => { cancelled = true; window.clearTimeout(wait); seen.disconnect(); };
  }, [previews, stillKey, fixed, disabled, delay]);
  const running = playing && !!previews;
  useEffect(() => {
    if (!running || !previews || !canvas.current) return;
    latest.current.play(previews, canvas.current);
    return () => previews.stop();
  }, [running, previews]);
  useEffect(() => () => window.clearTimeout(rest.current), []);
  const restart = () => { window.clearTimeout(rest.current); if (!playing && previews && !disabled) rest.current = window.setTimeout(() => setPlaying(true), 250); };
  const leave = () => { window.clearTimeout(rest.current); setPlaying(false); };
  return <button ref={card} type="button" className={`preset-card ${className}`.trim()} disabled={disabled} data-applied={applied || undefined} data-help={help} aria-current={applied || undefined}
    onPointerEnter={restart} onPointerMove={restart} onPointerLeave={leave} onClick={onClick}>
    <span className="lib-art">
      {fixed ? <img className="signature-thumbnail" src={fixed} alt="" loading="lazy" /> : url && <img src={url} alt="" draggable={false} />}
      {running && <canvas ref={canvas} className="playing" width={192} height={108} aria-hidden="true" />}
    </span>
    {children}
  </button>;
}

function lookCaption(preset: typeof PRESETS[number]): string {
  const style = Math.round(preset.params.style ?? 0), variant = Math.round(preset.params.variant ?? 0);
  if (isInstrument(preset.kind)) return preset.description;
  if (preset.kind === 'surface') return `${patterns.surface![style]} · ${SURFACE_VARIANTS[style][variant]}`;
  if (preset.kind === 'super8') return SUPER8_MODES[Math.round(preset.params.mode)];
  if (preset.kind === 'orbital' || preset.kind === 'morphogen') return preset.description;
  if (preset.kind === 'graphic') return `${GRAPHIC_FAMILIES[style]} · ${GRAPHIC_VARIANTS[style][variant] ?? 'Custom'}`;
  if (preset.kind === 'oil') return 'Paint · glass · cellular ink';
  if (preset.kind === 'liquid') return 'Oil droplets · dye · projector';
  if (preset.kind === 'smokecloud') return 'Fluid smoke · fine points · ring';
  if (preset.kind === 'scope') return preset.params.scopeMode === 1 ? 'Filaments · rolling smoke' : 'Glowing line · signal · beam';
  if (preset.kind === 'fractal') return FRACTAL_PROJECTION_LOOK_IDS.includes(preset.id)
    ? preset.description : `${FRACTAL_FAMILIES[style]} · ${FRACTAL_VARIANTS[style][variant]}`;
  if (preset.kind === 'kaleidoscope') return `${KALEIDOSCOPE_MOTIFS[Math.round(preset.params.motif ?? 0)]} · ${preset.params.spiral ? 'Spiral' : KALEIDOSCOPE_SYMMETRIES[Math.round(preset.params.group ?? 0)]}`;
  return `${sculptureForms[Math.round(preset.params.form ?? 0)]} · Sculpture`;
}

/** Studio's keys, registered inside the command provider App renders. `api` is one object App keeps current. */
function StudioKeys({ api, keys }: { api: StudioApi; keys: Record<string, boolean> }) {
  useContextKeys(keys);
  useCommands(studioCommands(api), [api]);
  return null;
}

/** ⌘1–⌘4: the top bar's workspace tabs, from the keyboard and the menu. */
function WorkspaceKeys({ api }: { api: WorkspaceApi }) {
  useCommands(workspaceCommands(api), [api]);
  return null;
}

/**
 * The bar over Create while a look of the show, opened from the library, is edited in place: its name and how often the
 * show uses it, "On projector" while the open wall shows it, and Done, back to Create's own composition.
 */
function LookEditBar({ sourceId, onDone }: { sourceId: string; onDone: () => void }) {
  const show = useSyncExternalStore(onShowChange, currentShow);
  const wallOpen = useSyncExternalStore(onMapStatus, mapStatus).wallOpen;
  // Read again when the show's playing clips change; React skips the render when the answer is the same.
  const [onWall, setOnWall] = useState(() => lookOnWall(sourceId));
  useEffect(() => { const seen = () => setOnWall(lookOnWall(sourceId)); seen(); return performService().subscribe(seen); }, [sourceId, show, wallOpen]);
  const bar = lookEditBar(show, sourceId);
  if (!bar) return null;
  return <div className="look-edit-bar" role="status">
    <span className="look-edit-name"><strong>{bar.name}</strong> · {bar.note}</span>
    {wallOpen && onWall && <span className="look-edit-live">On projector</span>}
    <button type="button" className="look-edit-done" title="Close this look and go back to your own composition" onClick={onDone}>Done</button>
  </div>;
}

/** Meridian's move keys, while a Meridian layer is selected in Studio. The performance lives in App, above the provider. */
function MeridianKeys({ performance }: { performance: MeridianPerformance }) {
  useContextKeys({ meridianSelected: performance.active });
  const api = useRef({} as MeridianKeyApi).current;
  Object.assign(api, { press: performance.press, release: performance.release } satisfies MeridianKeyApi);
  useCommands(meridianCommands(api), [api]);
  return null;
}

/** Blackout on B, and B pressed on a projector window, which that window relays here: both run `output.blackout`. */
function OutputKeys({ api, workspace }: { api: OutputKeyApi; workspace: Workspace }) {
  useCommands(outputCommands(api), [api]);
  const registry = useRegistry(), workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  useEffect(() => {
    const fromProjector = (message: unknown) => {
      if ((message as { type?: unknown } | null)?.type !== 'blackout-toggle') return;
      registry.all().find(c => c.id === 'output.blackout')?.run({ workspace: workspaceRef.current, typing: false }, true);
    };
    const offs = [window.studio?.map?.onOutputMessage(fromProjector), window.studio?.live?.onOutputMessage(fromProjector), window.studio?.mix?.onOutputMessage(fromProjector)];
    return () => { for (const off of offs) off?.(); };
  }, [registry]);
  return null;
}

function EditableName({ value, label, maxLength, onCommit }: { value: string; label: string; maxLength: number; onCommit: (s: string) => void }) {
  const [draft, setDraft] = useState(value), cancelled = useRef(false);
  useEffect(() => setDraft(value), [value]);
  return <input aria-label={label} value={draft} maxLength={maxLength} onChange={e => setDraft(e.target.value)} onBlur={() => { if (cancelled.current) { cancelled.current = false; setDraft(value); return; } const next = draft.trim() || value; setDraft(next); if (next !== value) onCommit(next); }} onKeyDown={e => { if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); } else if (e.key === 'Enter' || ((e.metaKey || e.ctrlKey) && ['s', 'o'].includes(e.key.toLowerCase()))) e.currentTarget.blur(); }} />;
}


function ExportDialog({ busy, onClose, children }: { busy: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    const opener = document.activeElement as HTMLElement | null;
    element.showModal();
    return () => { element.close(); if (opener?.isConnected) opener.focus(); };
  }, []);
  return <dialog ref={dialog} className="modal-backdrop" aria-labelledby="export-heading" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }} onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>{children}</dialog>;
}

function Notices({ message, error, onDismiss }: { message: string; error: string; onDismiss: () => void }) {
  return <>
    {message && <div className="toast" role="status"><Icon name="check" size={16} />{message}</div>}
    {error && <div className="error-toast" role="alert"><Icon name="info" size={18} /><div><strong>Error</strong><p>{error}</p></div><button className="icon-button" onClick={onDismiss} aria-label="Dismiss error"><Icon name="close" size={16} /></button></div>}
  </>;
}


function Transport({ project, phase, playing, onPlaying, onDuration, children }: { project: Project; phase: RefObject<number>; playing: boolean; onPlaying: () => void; onDuration: (n: number) => void; children?: ReactNode }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const timer = setInterval(() => setShown(phase.current / TAU), 80); return () => clearInterval(timer); }, [phase]);
  return <div className="transport">
    <div className="transport-controls"><button className="play-button" onClick={onPlaying} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} /></button><button className="icon-button" title="Return to start" onClick={() => { phase.current = 0; setShown(0); }}><Icon name="reset" size={16} /></button><span className="time-readout">{(shown * actualDuration(project)).toFixed(2)}<span> / {actualDuration(project).toFixed(2)} s</span></span></div>
    <div className="scrub-wrap"><div className="scrub-ticks">{[0, .25, .5, .75, 1].map(t => <span key={t}>{(t * actualDuration(project)).toFixed(1)}</span>)}</div><input aria-label="Timeline position" className="timeline-scrub" type="range" min="0" max=".999999" step=".0001" value={shown} onChange={e => { phase.current = Number(e.target.value) * TAU; setShown(Number(e.target.value)); }} /><div className="loop-label"><span>{isEvolving(project) ? 'Evolving clip' : project.layers.some(layer => layer.visible && layer.kind === 'orbital' && layer.params.orbitPlayback === 0) ? 'Endless motion' : 'Loop'}</span><span>{frameCount(project)} frames</span></div></div>
    <label className="duration-control">Duration <span><NumberBox label={isEvolving(project)?'Clip duration':'Loop duration'} min={1} max={60} step={1} value={project.duration} onCommit={onDuration} />s</span></label>{children}
  </div>;
}


const instrumentThumbnails = import.meta.glob<string>('./assets/instruments/*.png', { eager: true, query: '?url', import: 'default' });
const projectionThumbnails = import.meta.glob<string>('./assets/projection/*.png', { eager: true, query: '?url', import: 'default' });
const instrumentCatalogue = [
  { kind: 'surface', name: 'Surface', caption: '4 patterns · 12 variants', image: surfaceThumb, label: 'Add surface' },
  { kind: 'sculpture', name: 'Sculpture', caption: 'Shell · bloom · ribbon · knot · foil', image: sculptureThumb, label: 'Add sculpture' },
  { kind: 'fractal', name: 'Fractals', caption: 'Folded Lace · Julia · Mandelbox · Portal', image: fractalThumb, label: 'Add fractal' },
  { kind: 'kaleidoscope', name: 'Kaleidoscope', caption: 'Mirrors · tiles · spirals', image: kaleidoscopeThumb, label: 'Add Kaleidoscope' },
  { kind: 'super8', name: 'Super 8 Paint', caption: 'Paint · moving film · projector', image: super8Thumb, label: 'Add Super 8 Paint' },
  { kind: 'oil', name: 'Oil Slides', caption: 'Paint · glass · cellular ink', image: oilThumb, label: 'Add oil slides' },
  { kind: 'liquid', name: 'Liquid Light', caption: 'Oil droplets · dye · projector', image: liquidThumb, label: 'Add liquid light' },
  { kind: 'scope', name: 'Oscilloscope', caption: 'Glowing line · signal · beam', image: scopeThumb, label: 'Add oscilloscope' },
  { kind: 'smokecloud', name: 'Smoke Cloud', caption: 'Fluid smoke · fine points · ring', image: smokeCloudThumb, label: 'Add smoke cloud' },
  { kind: 'meridian', name: 'Meridian', caption: 'Rings · spokes · living light', image: meridianThumb, label: 'Add Meridian' },
  { kind: 'morphogen', name: 'Morphogen', caption: 'Growing stripes · oil-film relief', image: instrumentThumbnails['./assets/instruments/morphogen.png'] ?? graphicThumb, label: 'Add Morphogen' },
  { kind: 'orbital', name: 'Orbital Chroma', caption: 'Kinetic sculpture · animated print', image: instrumentThumbnails['./assets/instruments/orbital.png'] ?? graphicThumb, label: 'Add Orbital Chroma' },
  { kind: 'graphic', name: 'Graphic Patterns', caption: 'Waves · circles · tiles · paths', image: graphicThumb, label: 'Add graphic patterns' },
  ...INSTRUMENTS.map(info => ({ kind: info.kind, name: info.name, caption: info.description, image: projectionThumbnails[`./assets/projection/${startingLooks[info.kind]}.png`]??instrumentThumbnails[`./assets/instruments/${info.kind}.png`], label: `Add ${info.name}` })),
] satisfies {kind: LayerKind; name: string; caption: string; image: string; label: string}[];


export default function App() {
  const [mode, setMode] = useState<Workspace>('studio');
  const workspace = useWorkspace(mode);
  const [librarySearch, setLibrarySearch] = useState('');
  const libraryQuery = librarySearch.trim().toLowerCase();
  const [project, setProject] = useState<Project>(createProject);
  const startupTask = useRef<Promise<void>>(Promise.resolve()), autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const projectRef = useRef(project), history = useRef<Project[]>([]), future = useRef<Project[]>([]), gesture = useRef(false), gestureChanged = useRef(false);
  const projectFiles = useRef(new WeakMap<Project, string>()), projectPath = useRef('');
  const [tiledView, setTiledView] = useState(false), [historyRevision, setHistoryRevision] = useState(0), [selectedId, setSelectedId] = useState(project.layers[0]?.id ?? '');
  const [finishOpen, setFinishOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<'Shape' | 'Motion' | 'Effects'>('Shape');
  /** An effect being tried from the library: drawn in the viewer, never part of the project. */
  const [audition, setAudition] = useState<((l: Layer) => Layer) | null>(null);
  /** The rack: which effect the library asks it to show, and Compare held down. */
  const [rackShow, setRackShow] = useState<{ id: string; at: number } | null>(null), [comparing, setComparing] = useState(false);
  const [presetFilter, setPresetFilter] = useState('selected');
  const [oilFine, setOilFine] = useState(false);
  /** Vary where no box of it stands: a click on the picture, the layer list, the side panel. It goes by the box's settings all the same. */
  const vary = (id: string) => {
    const layer = projectRef.current.layers.find(l => l.id === id);
    if (!layer) return;
    setSelectedId(id);
    if (!press(layerSubject({ place: 'create', scope: id, layer, device: 'src', edit: (change, merge) => editLayer(change, id, merge) }))) notify('Everything here is locked or moves by itself, so Vary has nothing to change.');
  };
  const [playing, setPlaying] = useState(true), phase = useRef(0), rendererRef = useRef<StudioRenderer | null>(null);
  // Installation mode: launched with it on, the app goes straight to the show it ran last (Map or Live), which opens its output.
  useEffect(() => { void loadInstallation().then(settings => { if (settings?.on) setMode(settings.surface); }); }, []);
  const [emberSound, setEmberSound] = useState<ReactivityEngine | null>(null);
  const emberMeters = useMemo(() => new MeterStore(), []);
  const hasEmber = project.layers.some(l => l.visible && l.kind === 'scope' && l.params.scopeMode === 1);
  const hasMeridian = project.layers.some(listensToMusic);
  const hasTileAudio = project.layers.some(usesTileLightAudio);
  const hasTunnel = project.layers.some(usesTunnelAudio);
  const hasLinks = hasLayerLinks(project);
  // A linked setting listens from the moment its composition opens.
  useEffect(() => { if (hasLinks) setEmberSound(engine => engine ?? reactivity()); }, [hasLinks]);
  const flashGuardOn = project.layers.some(l => l.visible && l.kind === 'meridian' && (l.params.safetyFlashGuard ?? MERIDIAN_DEFAULTS.safetyFlashGuard) >= .5);
  // The status line's flash guard while Create shows; Camera, Map and Perform set their own.
  useFlashGuardStatus(mode !== 'studio' ? undefined : project.layers.some(l => l.visible && l.kind === 'meridian') ? flashGuardOn : null);
  useEffect(() => {
    if (!emberSound || mode !== 'studio' || !(hasEmber || hasMeridian || hasTileAudio || hasTunnel || hasLinks)) return;
    let shown = 0;
    return emberSound.subscribe(signals => {
      const now = performance.now();
      if (now - shown > 100) { shown = now; emberMeters.set(signals); }
    });
  }, [emberSound, emberMeters, mode, hasEmber, hasMeridian, hasTileAudio, hasTunnel, hasLinks]);
  /** A Map shape's composition being edited here. Studio's own project is set aside meanwhile, and saved, not this one. */
  const [shapeEdit, setShapeEdit] = useState<ShapeEdit | null>(null);
  const shapeEditRef = useRef<ShapeEdit | null>(null);
  const recoveryBlocked = useRef(false);
  const recoveryCleanup = useRef<Promise<void>>(Promise.resolve());
  const recoverySnapshot = (): DraftRecovery | null => {
    const edit = shapeEditRef.current, metadata = privateDraftMetadata();
    return edit?.draft && metadata ? { version: 1, sourceId: edit.sourceId, shapeName: edit.shapeName, from: edit.from ?? 'perform', ...metadata, project: validateProject(projectRef.current), studio: validateProject(edit.stash.project) } : null;
  };
  const persistDraft = async () => {
    if (!recoveryBlocked.current) await window.studio?.saveDraftRecovery(recoverySnapshot());
  };
  const [checker, setChecker] = useState(true), [message, setMessage] = useState(''), [error, setError] = useState(''), [saved, setSaved] = useState('Ready'), [savedAt, setSavedAt] = useState<Date | null>(null);
  const [ready, setReady] = useState(false), [status, setStatus] = useState<StudioStatus | null>(null);
  const [modKey, setModKey] = useState('warp'), [openMotion, setOpenMotion] = useState<{ layer: string; key: string } | null>(null), [openSound, setOpenSound] = useState<{ layer: string; key: string } | null>(null), [exportOpen, setExportOpen] = useState(false), [jobs, setJobs] = useState<ExportJob[]>([]);
  const [format, setFormat] = useState<ExportFormat>('prores4444'), [outputDir, setOutputDir] = useState(''), [resolution, setResolution] = useState('3840x2160'), [exportRate, setExportRate] = useState('30/1'), [exportAlpha, setExportAlpha] = useState(true), [supersample, setSupersample] = useState<Supersample>(1);
  const [progress, setProgress] = useState<ExportProgress | null>(null), [exporting, setExporting] = useState(false), [stillBusy, setStillBusy] = useState(false);
  const cancel = useRef(false), activeJob = useRef<string | null>(null), imageInput = useRef<HTMLInputElement>(null), kaleidoscopeInputRef = useRef<HTMLInputElement>(null), maskInput = useRef<HTMLInputElement>(null);
  // ProRes 4444 and PNG carry optional alpha; HAP Alpha always does; ProRes 422, HAP and HAP Q never do.
  const alphaOptional = format === 'prores4444' || format === 'png';
  const exportTransparent = format === 'hapalpha' || (alphaOptional && exportAlpha);
  const selected = project.layers.find(l => l.id === selectedId) ?? project.layers[0];
  const allDefinitions = selected ? parameterDefinitions(selected.kind) : [];
  const definitions = selected ? visibleParameterDefinitions(selected) : [];
  // A Kaleidoscope offers motion only for controls that act right now; saved routes wait for their control to return.
  const routeHidden = selected?.kind === 'kaleidoscope' ? kaleidoscopeRouteHidden(selected.params) : null;
  const routeDefinitions = motionParameters(definitions).filter(d => d.step !== 1 && !d.preparation && !d.structural && !(selected && motionIgnored(selected, d.key)) && !routeHidden?.has(d.key));
  const selectedModKey = routeHidden?.has(modKey) ? routeDefinitions[0]?.key ?? 'opacity' : modKey === 'opacity' || modKey.startsWith('transform.') || motionParameters(definitions).some(d => d.key === modKey && d.step !== 1 && !d.preparation && !d.structural) || (selected?.modulations[modKey] && allDefinitions.some(d => d.key === modKey && d.step !== 1 && !d.preparation)) ? modKey : motionParameters(definitions).find(d => d.step !== 1 && !d.preparation && !d.structural)?.key ?? 'opacity';
  const modulation = selected?.modulations[selectedModKey];
  // An opaque Kaleidoscope above hides this layer completely, so its controls would appear to do nothing.
  const coveredBy = selected ? project.layers.slice(project.layers.findIndex(l => l.id === selected.id) + 1).find(l => l.kind === 'kaleidoscope' && l.visible && l.opacity >= 1 && l.blend === 'normal' && l.mask.kind === 'none' && Math.round(l.params.input ?? 0) !== KALEIDOSCOPE_INPUT.feedback) : undefined;
  const effectivePresetFilter = presetFilter === 'selected' ? selected?.kind === 'surface' || selected?.kind === 'fractal' || selected?.kind === 'graphic' ? `${selected.kind}-${Math.round(selected.params.style ?? 0)}` : selected?.kind === 'sculpture' ? `sculpture-${Math.round(selected.params.form ?? 0)}` : selected && selected.kind !== 'image' ? selected.kind : 'all' : presetFilter;
  const visiblePresets = PRESETS.filter(preset => effectivePresetFilter === 'projection' && PROJECTION_LOOK_IDS.includes(preset.id) || effectivePresetFilter === 'fractal-projection' && FRACTAL_PROJECTION_LOOK_IDS.includes(preset.id) || effectivePresetFilter === 'flat' && FLAT_LOOK_IDS.includes(preset.id) || effectivePresetFilter === 'all' || preset.kind === effectivePresetFilter || `${preset.kind}-${preset.kind === 'sculpture' ? preset.params.form : preset.params.style}` === effectivePresetFilter);
  const finishing = presetFilter === 'finish' || presetFilter === 'examples';
  const searchedFinishes = FINISH_LOOKS.filter(f => !!f.effect === (presetFilter === 'examples') && `${f.effect ?? ''} ${f.name} ${f.description}`.toLowerCase().includes(libraryQuery) && !(selected?.kind === 'kaleidoscope' && 'echo' in f.params && !finishSupported(selected, f.id)));
  const searchedPresets = visiblePresets.filter(p => `${p.name} ${p.description} ${kindLabels[p.kind]}`.toLowerCase().includes(libraryQuery));
  // Named itself, an instrument has all its presets folded under it; found by a preset's name, it shows those.
  const searchedInstruments = instrumentCatalogue.flatMap(info => {
    const named = `${info.name} ${info.caption}`.toLowerCase().includes(libraryQuery), presets = PRESETS.filter(p => p.kind === info.kind && (named || p.name.toLowerCase().includes(libraryQuery)));
    return named || presets.length ? [{ info, presets, found: !named }] : [];
  });
  const [exportNum, exportDen] = exportRate.split('/').map(Number);
  const exportFrames = frameCount({ duration: project.duration, fps: { num: exportNum, den: exportDen } });
  const exportSeconds = exportFrames * exportDen / exportNum;
  void historyRevision;

  const reportError = useCallback((s: string) => setError(s.replace(/^Error: /, '')), []);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((s: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setMessage(s); noticeTimer.current = setTimeout(() => setMessage(''), 4500);
  }, []);
  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // During a show a preview that cannot play never leaves a lasting error over the controller. In Studio it is a short note.
  const previewError = useCallback((s: string) => {
    if (!shapeEditRef.current?.draft && !performService().running) { reportError(s); return; }
    if (modeRef.current === 'studio') notify(`This look cannot play: ${s.replace(/^Error: /, '')}`);
  }, [notify, reportError]);
  /** Edits one after the other with the same `merge` are one step of Undo. */
  const merged = useRef<string>(undefined);
  const replace = useCallback((requested: Project, record = true, merge?: string) => {
    const { project: next, message } = reconcileTile(requested);
    if (message) notify(message);
    if (sameProjectData(next, projectRef.current)) return;
    if (record) { projectFiles.current.set(projectRef.current, projectPath.current); projectFiles.current.set(next, projectPath.current); }
    const joins = merge === NO_STEP, again = joins || record && !!merge && merge === merged.current; if (!joins) merged.current = merge;
    if (record && !again && (!gesture.current || !gestureChanged.current)) { history.current.push(projectRef.current); history.current = history.current.slice(-80); future.current = []; }
    if (gesture.current && !again) gestureChanged.current = true;
    projectRef.current = next; setProject(next); setHistoryRevision(n => n + 1);
    // Editing a Map shape: every change goes to the shape (and the wall) at once.
    if (shapeEditRef.current) { const refused = studioEdit(next); if (refused) notify(`Map could not take that change: ${refused}.`); }
  }, [notify]);
  const edit = (fn: (p: Project) => Project, merge?: string) => replace(fn(projectRef.current), true, merge);
  const editLayer = (fn: (l: Layer) => Layer, id = selected?.id, merge?: string) => { if (id) edit(p => { const layers=p.layers.map(l=>{if(l.id!==id)return l;const next=fn(l);if(next.surface?.source==='mask'&&next.mask.kind!=='image')delete next.surface;return next;}); return {...p,schemaVersion:layers.some(l=>l.surface||Object.values(l.modulations).some(m=>m.range))?2:p.schemaVersion,layers}; }, merge); };
  const meridianPerformance = useMeridianPerformance({ layer: selected, enabled: mode === 'studio' && !exportOpen, edit: (change, id) => editLayer(change, id), notify });
  const beginGesture = () => { if (!gesture.current) { gesture.current = true; gestureChanged.current = false; } };
  const endGesture = () => { if (!gesture.current) return; gesture.current = false; if (gestureChanged.current) setHistoryRevision(n => n + 1); gestureChanged.current = false; };
  // Esc in the middle of a drag takes the whole gesture back, and leaves no step of Undo behind.
  useEffect(() => {
    const back = (e: Event) => {
      if (!gesture.current) return;
      e.preventDefault();
      const was = gestureChanged.current ? history.current.pop() : undefined;
      gesture.current = gestureChanged.current = false;
      if (was) replace(was, false);
    };
    window.addEventListener('canceldrag', back);
    return () => window.removeEventListener('canceldrag', back);
  }, [replace]);
  // The file a composition came from, noted when Open, New, Undo or Redo leaves it, so stepping back across an Open shows
  // (and ⌘S saves to) that composition's own file, never the one opened after it.
  const fileOf = projectFiles.current;
  const step = (to: Project) => { fileOf.set(projectRef.current, filePath); setSelectedId(selectionAfter(projectRef.current.layers, to.layers, selected?.id)); replace(to, false); const file = fileOf.get(to); if (file !== undefined) setFilePath(file); };
  const undo = () => { endGesture(); const prev = history.current.pop(); if (prev) { future.current.push(projectRef.current); step(prev); } };
  const redo = () => { endGesture(); const next = future.current.pop(); if (next) { history.current.push(projectRef.current); step(next); } };
  const [filePath, setFilePath] = useState('');
  projectPath.current = filePath;
  const fileName = filePath.split('/').pop() ?? '';
  const save = async (saveAs = false) => { try {
    const snapshot = validateProject(projectRef.current);
    if (window.studio) { const result = await window.studio.saveProject(snapshot, saveAs, filePath); if (!result.canceled) { for (const entry of [...history.current, ...future.current]) { if (entry.id === snapshot.id && fileOf.get(entry) === filePath) fileOf.set(entry, result.path ?? ''); } setFilePath(result.path ?? ''); setSavedAt(new Date()); setSaved('Saved'); } }
    else { download(new TextEncoder().encode(JSON.stringify(projectRef.current, null, 2)), `${projectRef.current.name}.formfield`, 'application/json'); notify('Project downloaded.'); }
  } catch (e) { reportError(String(e)); } };
  // Recorded like any edit, so Undo brings the previous composition back.
  const newProject = async () => { try {
    const next = createProject();
    fileOf.set(projectRef.current, filePath);
    rendererRef.current?.resetMeridianPerformance(); replace(next); setSelectedId(next.layers[0]?.id ?? ''); phase.current = 0; setFilePath('');
    await window.studio?.forgetProjectPath();
    notify('New composition. Undo brings the previous one back.');
  } catch (e) { reportError(String(e)); } };
  const open = async () => { try {
    if (window.studio) { const result = await window.studio.openProject(); if (result.project) { const next = validateProject(result.project); fileOf.set(projectRef.current, filePath); rendererRef.current?.resetMeridianPerformance(); replace(next); setSelectedId(next.layers[0]?.id ?? ''); phase.current = 0; setFilePath(result.path ?? ''); await window.studio.adoptProjectPath(next.id); } }
    else { const input = document.createElement('input'); input.type = 'file'; input.accept = '.formfield,.json'; input.onchange = async () => { try { const file = input.files?.[0]; if (file) { const next = validateProject(JSON.parse(await file.text())); rendererRef.current?.resetMeridianPerformance(); replace(next); setSelectedId(next.layers[0]?.id ?? ''); phase.current = 0; } } catch (e) { reportError(String(e)); } }; input.click(); }
  } catch (e) { reportError(String(e)); } };

  useEffect(() => { let alive = true; startupTask.current = (async () => {
    try {
      if (window.studio) {
        const [info, restored, existing] = await Promise.allSettled([window.studio.getStatus(), window.studio.loadAutosave(), window.studio.listJobs()]);
        if (!alive) return;
        const issues: string[] = [];
        let restoredStudio: Project | null = null;
        if (info.status === 'fulfilled') { setStatus(info.value); setOutputDir(info.value.defaultExportDir); } else issues.push(`Export engine: ${String(info.reason)}`);
        if (existing.status === 'fulfilled') setJobs(existing.value); else issues.push(`Export recovery: ${String(existing.reason)}`);
        if (restored.status === 'fulfilled') {
          // Not while a Map shape is being edited: the restored project is Studio's own, not the shape's.
          if (restored.value && history.current.length === 0 && !shapeEditRef.current) {
            try { const next = validateProject(restored.value); restoredStudio = next; rendererRef.current?.resetMeridianPerformance(); replace(next, false); setSelectedId(next.layers[0]?.id ?? ''); }
            catch (error) { issues.push(`Project recovery: ${String(error)}. The previous autosave is retained in the application recovery folder.`); }
          }
        } else issues.push(`Project recovery: ${String(restored.reason)}. The previous autosave is retained in the application recovery folder.`);
        try {
          const draft = readDraftRecovery(await window.studio.loadDraftRecovery());
          if (!alive) return;
          if (draft && !shapeEditRef.current) {
            restorePrivateDraft(draft);
            const stash = recoveredDraftStash(draft, restoredStudio);
            setAsideStudio(stash.project, { sourceId: draft.sourceId, shapeName: draft.shapeName, from: draft.from, draft: true }, draft.project, stash);
            notify('Recovered private draft. Apply or discard when ready.');
          }
        } catch (error) { recoveryBlocked.current = true; issues.push(`Draft recovery: ${String(error)}. Recovery file retained; draft recovery saving is disabled this session.`); }
        if (issues.length) reportError(issues.join('\n'));
      } else {
        const text = localStorage.getItem('formfield-autosave');
        if (text && history.current.length === 0) { const next = validateProject(JSON.parse(text)); if (alive) { rendererRef.current?.resetMeridianPerformance(); replace(next, false); setSelectedId(next.layers[0]?.id ?? ''); } }
      }
    } catch (e) { if (alive) reportError(`Recovery: ${String(e)}`); }
    finally { if (alive) setReady(true); }
  })(); return () => { alive = false; }; }, [replace, reportError]);
  useEffect(() => {
    if (!ready || !shapeEditRef.current?.draft) return;
    const timer = setTimeout(() => { void persistDraft().catch(error => reportError(`Draft recovery save failed: ${String(error)}`)); }, 700);
    return () => clearTimeout(timer);
  }, [project, ready, shapeEdit]);
  useEffect(() => {
    // While a Map shape is edited, Studio's own project is set aside and unchanged: nothing to autosave.
    if (!ready || shapeEditRef.current) return; setSaved('Saving…');
    const timer = setTimeout(() => {
      const task = Promise.resolve().then(() => { const snapshot = validateProject(project); return window.studio ? window.studio.saveAutosave(snapshot) : localStorage.setItem('formfield-autosave', JSON.stringify(snapshot)); });
      // An autosave that was already waiting when the file was written leaves "Saved" up; the next edit replaces it.
      void task.then(() => setSaved(s => (s === 'Saved' ? s : 'Autosaved'))).catch(() => setSaved('Save to keep changes'));
    }, 700);
    autosaveTimer.current = timer;
    return () => { clearTimeout(timer); if (autosaveTimer.current === timer) autosaveTimer.current = null; };
  }, [project, ready]);
  useEffect(() => {
    const release = () => endGesture(); window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
    return () => { window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
  }, []);
  // Blackout toggles whichever projector is open, from any screen: Map's wall is followed by the Map session for the
  // window's life; Live's window is open only while the Live screen is (useLive lends its switch), or after this page reloaded under it.
  const outputApi = useRef({} as OutputKeyApi).current;
  outputApi.blackout = () => {
    if (mixSession.toggleBlackout()) return 'mix';
    const map = toggleMapBlackout(), live = liveOutputControl.toggleBlackout?.() ?? false;
    const which = map && live ? 'both' : map ? 'map' : live ? 'live' : 'none';
    if (which !== 'none') return which;
    // No projector open: Blackout is armed for this screen, so the output opens dark. Create has no output to arm.
    if (mode === 'mix') { mixSession.toggleBlackout(true); return 'mix'; }
    if (mode === 'live' ? liveOutputControl.toggleBlackout?.(true) : mode !== 'studio' && toggleMapBlackout(true)) return mode === 'live' ? 'live' : 'map';
    statusStore.warn('projector', 'No projector open');
    return which;
  };
  // Studio's keys run through the command list. One object, refreshed every render, so the commands always reach the latest state.
  const studioApi = useRef({} as StudioApi).current;
  const shapeEditNotice = () => { const edit = shapeEditRef.current; if (!edit) return false; notify(edit.draft ? 'Apply or discard this draft first: it is not a Studio project.' : edit.from === 'library' ? 'Choose Done first: this composition is a look in the show.' : edit.from === 'perform' ? 'Go back to Perform first: this composition belongs to a clip.' : 'Go back to Map first: this composition belongs to a shape.'); return true; };
  Object.assign(studioApi, {
    // Leaving the box commits a number still being typed.
    save: asNew => { if (shapeEditNotice()) return; const box = document.activeElement as HTMLElement | null; if (isTextEntry(box)) box?.blur(); void save(asNew); },
    open: () => { if (!shapeEditNotice()) void open(); },
    newProject: () => { if (!shapeEditNotice()) void newProject(); },
    undo, redo,
    togglePlaying: () => setPlaying(v => !v),
    toggleFocus: workspace.toggleFocus,
    toggleInspector: workspace.toggleInspector,
    toggleSidePanel: workspace.toggleSidePanel,
    escape: typing => {
      if (!typing && workspace.focusMode) { workspace.setFocusMode(false); workspace.focusButton.current?.focus(); return true; }
      return false;
    },
  } satisfies StudioApi);
  // The top bar's tabs and ⌘1–⌘5 take this one path.
  const workspaceApi = useRef({} as WorkspaceApi).current;
  workspaceApi.toggleLibrary = workspace.toggleLibrary;
  workspaceApi.addEffect = browseEffects;
  /** Perform and Map open the library when a cell or a shape is chosen to fill from it. */
  const showLibrary = () => { if (!workspace.libraryShown) workspace.toggleLibrary(); };
  // Each screen comes back on the chip it was left on.
  const [onEffects, setOnEffects] = useState<Partial<Record<Workspace, boolean>>>({}), effectsChip = !!onEffects[mode];
  // Auto goes on as other things on a screen are selected, but not behind another screen.
  useEffect(() => () => stopAuto(), [mode]);
  const setEffectsChip = (on: boolean) => setOnEffects(now => ({ ...now, [mode]: on }));
  /** The library's effects beside the rack they go to. */
  const showEffects = () => { setEffectsChip(true); if (mode !== 'map' && mode !== 'live' && mode !== 'mix') setTab('Effects'); };
  /** Map's Looks button: the library, its search ready for a name. */
  const searchLibrary = () => {
    showLibrary();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('aside.lib input[type="search"]')?.focus());
  };
  /** The layer rail's +: the same on Create's Instruments chip. It asks for another layer, so the next one clicked goes on top. */
  const showInstruments = () => { stackOn.current = selected?.id; setEffectsChip(false); workspace.setLibraryChip('instruments', true); searchLibrary(); };
  workspaceApi.go = to => { if (to === 'studio') { setMode('studio'); return; } setExportOpen(false); finishShapeEdit(to); };
  useEffect(() => { setResolution(`${project.width}x${project.height}`); setExportRate(`${project.fps.num}/${project.fps.den}`); }, [project.width, project.height, project.fps.num, project.fps.den]);
  useEffect(() => window.studio?.onBeforeClose(async () => {
    await startupTask.current;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    (document.activeElement as HTMLElement | null)?.blur();
    await recoveryCleanup.current.catch(() => flushDraftShow());
    await persistDraft();
    await window.studio!.saveAutosave(validateProject(projectForStudioSave(projectRef.current, shapeEditRef.current)));
  }), []);

  useEffect(() => { onStudioWallWarning(text => notify(`Map: ${text}.`)); return () => onStudioWallWarning(null); }, [notify]);
  // For the scripted checks: what Studio holds, and an edit made the way the controls make one.
  // How many looks and videos the show holds, read the way the library reads them, from any workspace.
  // Camera's and Mix's outputs are followed from the start, so a page that reloads under it (a crash) still has Blackout on B.
  useEffect(() => { followLiveOutput(); void mixSession.start(); }, []);
  useEffect(() => { window.__studioTest = { ...window.__studioTest, showLooks: () => showEntries(currentShow()).length, show: () => currentShow(), mix: mixSession }; }, []);
  useEffect(() => { window.__studioTest = { ...window.__studioTest, studioDraft: { get: () => projectRef.current, edit: (fn: (p: Project) => Project) => replace(fn(projectRef.current)) } }; }, [replace]);
  /**
   * Opens a look of the show in Studio: a Map shape's, a Perform clip's, or one from the library. Studio's own project,
   * history and file are set aside meanwhile. During a show it is a draft, and only one draft is open at a time.
   */
  const openInStudio = (sourceId: string, about: { from: 'map'; shapeId: string } | { from: 'perform'; name: string; copy?: ClipCopy } | { from: 'library' }) => {
    const library = about.from === 'library';
    // The library's refusals go to the status line, as its drops' do.
    const say = library ? (text: string) => statusStore.warn('library', text) : notify;
    const open = shapeEditRef.current;
    // One edit at a time: an open draft is never replaced by another.
    if (open?.draft) { say('Apply or discard the open draft first.'); if (!(open.from === 'perform' && modeRef.current === 'perform')) setMode('studio'); return; }
    // A look from the library takes the place of one edited live, whose changes are already in the show.
    if (open && !library && !(about.from === 'perform' && open.from === 'perform')) return;
    if (open && open.from === 'library' && open.sourceId === sourceId) { setMode('studio'); return; }
    // Studio must have restored its own project first, or the restore could land on the shape's composition.
    if (!ready) { say('Studio is still opening. Try again in a moment.'); return; }
    if (library && !currentShow().sources.some(x => x.id === sourceId)) { say('That look is no longer in the show.'); return; }
    // During a show every edit is a draft, also one opened from Map: the source may be on the wall.
    const draft = (about.from === 'perform' && !!about.copy) || performService().running;
    // Studio's own state is already aside while another look is open: it stays there, as it was.
    const own = open ? open.stash.project : validateProject(projectRef.current);
    if (open) endStudioEdit();
    const begun = about.from === 'perform' ? (about.copy ? beginClipCopyDraft(about.copy) : beginClipEdit(sourceId, draft))
      : about.from === 'map' ? beginStudioEdit(sourceId, about.shapeId, undefined, draft) : beginLookEdit(sourceId, draft);
    if (!begun) return;
    if (library) statusStore.warn('library', null);
    setAsideStudio(own, { sourceId, shapeName: about.from === 'perform' ? about.name : begun.shapeName, from: about.from, draft }, begun.project, open?.stash);
    setExportOpen(false);
    // A clip's look is edited in Perform's own sidebar; every other edit opens in Create.
    if (about.from !== 'perform') setMode('studio');
  };
  /** A look of the show, opened from the library: edited in place, or as a draft during a show. */
  const editLook = (sourceId: string) => openInStudio(sourceId, { from: 'library' });
  /** Puts a composition in the show as a new look, then opens that look. */
  const addAndEditLook = (project: Project) => {
    const say = (text: string) => statusStore.warn('library', text);
    if (shapeEditRef.current?.draft) { say('Apply or discard the open draft first.'); return; }
    if (!ready) { say('Studio is still opening. Try again in a moment.'); return; }
    const sourceId = newSourceId(), refused = editShow({ type: 'addLook', sourceId, project });
    if (refused) { say(addToShowRefusal(refused)); return; }
    editLook(sourceId);
  };
  /** Add to show: a copy of Create's own composition, made now. Create keeps its own file and undo, and returns to them after. */
  const addToShow = () => { if (!projectRef.current.layers.length) notify('Add an instrument first.'); else if (!shapeEditRef.current) addAndEditLook(structuredClone(validateProject(projectRef.current))); };
  /** One of the show's tiles, clicked or dropped on the viewer, in Create. */
  const openFromLibrary = (value: string) => {
    const ref = parseLook(value);
    if (!ref) return;
    if (ref.kind === 'look') editLook(ref.sourceId); else statusStore.warn('library', 'A video plays in Map or Perform.');
  };
  // The look being edited went from the show (an undo in Map, Delete in the library): the edit closes, and Create's own composition returns.
  useEffect(() => {
    if (shapeEdit?.from !== 'library' || shapeEdit.draft) return;
    const { sourceId } = shapeEdit;
    const gone = () => {
      if (shapeEditRef.current?.sourceId !== sourceId || currentShow().sources.some(x => x.id === sourceId)) return;
      statusStore.warn('library', 'That look is no longer in the show.');
      closeShapeEdit(modeRef.current);
    };
    gone();
    return onShowChange(gone);
  }, [shapeEdit]);
  /** Studio's own project, history and file go aside, saved, and the edit's composition takes their place. An edit that replaces another keeps the stash it had. */
  const setAsideStudio = (own: Project, about: Pick<ShapeEdit, 'sourceId' | 'shapeName' | 'from' | 'draft'>, shown: Project, kept?: StudioStash) => {
    // Studio's own latest change is saved before it is set aside.
    if (!kept) {
      if (autosaveTimer.current) { clearTimeout(autosaveTimer.current); autosaveTimer.current = null; }
      void (window.studio ? window.studio.saveAutosave(own) : Promise.resolve(localStorage.setItem('formfield-autosave', JSON.stringify(own))))
        .then(() => setSaved('Autosaved')).catch(() => setSaved('Save to keep changes'));
    }
    const edit: ShapeEdit = { ...about, stash: kept ?? stashStudio({ project: projectRef.current, history: history.current, future: future.current, filePath, selectedId, phase: phase.current }) };
    shapeEditRef.current = edit; setShapeEdit(edit); setOpenLook(edit.sourceId);
    history.current = []; future.current = [];
    // Shown without being recorded: opening the composition is not an edit to it.
    projectRef.current = shown; setProject(shown); setHistoryRevision(n => n + 1);
    setSelectedId(shown.layers[0]?.id ?? ''); phase.current = 0; setFilePath('');
  };
  /** Back from editing a Map shape: Studio's own project, history and file return as they were. */
  const finishShapeEdit = (to: Workspace) => {
    // A draft stays open while the operator moves about, so going to play the show never loses it.
    if (shapeEditRef.current?.draft) setMode(to); else closeShapeEdit(to);
  };
  const applyDraft = () => {
    const edit = shapeEditRef.current;
    if (!edit) return;
    const refused = applyClipDraft();
    if (refused) { notify(`That draft could not be applied: ${refused}. It is still open.`); return; }
    closeShapeEdit(edit.from === 'library' ? 'studio' : edit.from ?? 'perform', true);
  };
  const discardDraft = () => {
    const edit = shapeEditRef.current;
    if (!edit) return;
    discardClipDraft();
    closeShapeEdit(edit.from === 'library' ? 'studio' : edit.from ?? 'perform');
  };
  const closeShapeEdit = (to: Workspace, applied = false) => {
    const edit = shapeEditRef.current;
    if (!edit) { setMode(to); return; }
    endStudioEdit();
    shapeEditRef.current = null; setShapeEdit(null); setOpenLook(null);
    if (edit.draft) {
      recoveryCleanup.current = (applied ? flushDraftShow() : Promise.resolve()).then(() => persistDraft());
      void recoveryCleanup.current.catch(error => reportError(`Draft recovery cleanup failed: ${String(error)}`));
    }
    history.current = edit.stash.history; future.current = edit.stash.future;
    projectRef.current = edit.stash.project; setProject(edit.stash.project); setHistoryRevision(n => n + 1);
    setSelectedId(edit.stash.selectedId); phase.current = edit.stash.phase; setFilePath(edit.stash.filePath);
    // Going to Live instead of Map: the Map wall that stayed open for the edit closes, as leaving Map does.
    // A running show keeps it, wherever the operator goes. A look opened from the library never opened the wall, and leaves it as it is.
    if (edit.from !== 'library' && to !== 'map' && to !== 'perform' && !wallStaysOpen()) void window.studio?.map?.closeOutput().catch(() => {});
    setMode(to);
  };
  // The draft's bar says plainly when the show it was opened in has ended.
  // Read as it is at each render, so the bar never shows a wrong word for a frame; the subscription only asks for that render.
  const [, setShowSeen] = useState('');
  const draftShowRunning = !!shapeEdit?.draft && performService().running;
  useEffect(() => {
    if (!shapeEdit?.draft) return;
    const service = performService(), seen = () => setShowSeen(`${service.running}:${clipDraftOnWall()}`);
    seen();
    return service.subscribe(seen);
  }, [shapeEdit]);
  const draftZones = shapeEdit?.draft ? clipDraftZones() : [];
  const draftStatus = !shapeEdit?.draft ? '' : !draftShowRunning ? 'The show has ended. This draft is kept'
    : clipDraftIsCopy() ? 'this copy joins the set when you apply' : clipDraftOnWall() ? 'the projector keeps playing until you apply' : 'this look is not on the projector now';
  // A look the wall could not start comes back as an open draft, without taking the operator away from the show.
  const [failedDrafts, setFailedDrafts] = useState(0);
  useEffect(() => {
    onClipDraftFailed(() => { notify('The new look could not start. The old one is still playing.'); setFailedDrafts(n => n + 1); });
    return () => onClipDraftFailed(null);
  }, [notify]);
  // Apply says Starting… until the wall has answered for this look's last Apply.
  const [, setApplySettled] = useState(0);
  useEffect(() => {
    onClipApplySettled(note => { if (note) notify(note); setApplySettled(n => n + 1); });
    return () => onClipApplySettled(null);
  }, [notify]);
  const draftStarting = !!shapeEdit?.draft && clipApplyStarting();
  useEffect(() => {
    if (!ready || shapeEditRef.current) return;
    const failed = reopenFailedDraft();
    if (failed) setAsideStudio(validateProject(projectRef.current), { sourceId: failed.sourceId, shapeName: failed.shapeName, from: failed.from, draft: true }, failed.project);
  }, [failedDrafts, shapeEdit, ready]);
  useEffect(() => window.studio?.onExportProgress(p => { if (p.jobId === activeJob.current) setProgress(p); }), []);

  // The layer that was selected when the layer rail's + was pressed: the next look clicked goes on top, not in its place.
  const stackOn = useRef<string | undefined>(undefined);
  const stacking = () => !!stackOn.current && stackOn.current === selected?.id;
  /** An instrument in the place of the selected layer, or on a layer of its own. */
  const addLayer = (kind: LayerKind, stack = true) => {
    const over = stack || stacking() ? undefined : selected;
    if (!over && projectRef.current.layers.length >= 4) { notify('This composition already has four layers.'); return; }
    if (kind === 'image') { imageInput.current?.click(); return; }
    const layer = startingLayer(kind);
    edit(p => ({ ...p, layers: placeLayer(p.layers, over, layer) ?? p.layers })); stackOn.current = undefined; setSelectedId(layer.id); setTab('Shape');
  };
  const solo = useRef<Solo | null>(null);
  /** A layer's eye. Alt-click shows it alone, and again brings the others back. */
  const toggleEye = (id: string, alone: boolean) => {
    if (!alone) { editLayer(l => ({ ...l, visible: !l.visible }), id); return; }
    const next = soloLayer(projectRef.current.layers, id, solo.current);
    solo.current = next.solo; edit(p => ({ ...p, layers: next.layers }));
  };
  const eyeTitle = (layer: Layer) => `${layer.visible ? 'Hide layer' : 'Show layer'} · ⌥-click to solo`;
  const moveLayer = (index: number, direction: number) => edit(p => {
    const to = index + direction; if (to < 0 || to >= p.layers.length) return p;
    const layers = [...p.layers]; [layers[index], layers[to]] = [layers[to], layers[index]]; return { ...p, layers };
  });
  const importImage = async (file: File | undefined, asMask = false, kaleidoscopeId?: string) => {
    if (!file) return;
    try {
      assertImportableImage(file);
      const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Image could not be read.')); reader.readAsDataURL(file); });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('Image could not be decoded.')); image.src = dataUrl; });
      if (image.naturalWidth > MAX_IMPORT_SIDE || image.naturalHeight > MAX_IMPORT_SIDE) throw new Error('Images must be no larger than 8192 pixels on either side.');
      if (kaleidoscopeId) { const found = { name: file.name.slice(0, 240), dataUrl, width: image.naturalWidth, height: image.naturalHeight, fit: 'cover' as const }; replace(validateProject({ ...projectRef.current, layers: projectRef.current.layers.map(l => l.id === kaleidoscopeId && l.kind === 'kaleidoscope' ? { ...l, image: found } : l) })); }
      else if (asMask) { const next = { ...projectRef.current, layers: projectRef.current.layers.map(l => l.id === selected?.id ? { ...l, mask: { ...l.mask, kind: 'image' as const, dataUrl } } : l) }; replace(validateProject(next)); }
      else { if (projectRef.current.layers.length >= 4) throw new Error('Remove a layer before importing another image.'); const layer = createLayer('image'); layer.name = (file.name.replace(/\.[^.]+$/, '') || 'Imported image').slice(0, 60); layer.image = { name: file.name.slice(0, 240), dataUrl, width: image.naturalWidth, height: image.naturalHeight, fit: 'contain' }; replace(validateProject({ ...projectRef.current, layers: [...projectRef.current.layers, layer] })); setSelectedId(layer.id); }
    } catch (e) { reportError(String(e)); }
  };
  const changeMod = (key: string, mod: Modulation | undefined) => editLayer(l => { const modulations = { ...l.modulations }; if (mod) modulations[key] = mod; else delete modulations[key]; return { ...l, modulations }; });
  /** The setting whose motion is open under its row, while it has one. */
  const stripKey = selected && openMotion?.layer === selected.id && selected.modulations[openMotion.key] ? openMotion.key : null;
  /** A muted effect's level is kept while it is off; making it move needs it back first. */
  const woken = (l: Layer, key: string) => { const muted = keptBy(l, deviceOfKey(l, key), key); return muted ? toggleFinishEffect(l, muted, visibleParameterDefinitions(l)) : l; };
  /** A setting's wave: starts its motion and opens it under the row; on a moving setting it only opens or closes it. */
  const animate = (key: string) => {
    if (!selected) return;
    if (!selected.modulations[key]) editLayer(l => { const on = woken(l, key); return { ...on, modulations: { ...on.modulations, [key]: defaultMod('sine') } }; });
    setModKey(key); setOpenMotion(stripKey === key ? null : { layer: selected.id, key }); setOpenSound(null);
  };
  /** The setting whose sound link is open under its row, while it has one. */
  const soundKey = selected && openSound?.layer === selected.id && layerLink(selected, openSound.key) ? openSound.key : null;
  const makeLink = (key: string, input: string, on = selected!) => isHandTarget(key) ? { ...linkFor(uid(), input, key, ''), amount: layerLink(on, key)?.amount ?? .6 } : newLayerLink(uid(), input, key, key === 'opacity' ? on.opacity : on.params[key] ?? 0, layerLinkRange(on, key)!);
  const changeLink = (key: string, link: Link | null) => editLayer(l => setLayerLink(l, key, link));
  /** A setting's level bars: follows the bass at once and opens the link under the row; on a linked setting it only opens or closes it. */
  const linkSound = (key: string) => {
    if (!selected) return;
    setEmberSound(engine => engine ?? reactivity());
    if (!layerLink(selected, key)) { const link = makeLink(key, 'audio.bass', woken(selected, key)); editLayer(l => setLayerLink(woken(l, key), key, link)); }
    setOpenSound(soundKey === key ? null : { layer: selected.id, key }); setOpenMotion(null);
  };
  const still = async () => {
    setStillBusy(true);
    let engine: StudioRenderer | undefined;
    try {
      engine = new StudioRenderer(document.createElement('canvas'));
      const [width, height] = resolution.split('x').map(Number);
      const snapshot = validateProject(structuredClone(projectRef.current));
      snapshot.width = width; snapshot.height = height; snapshot.transparent = exportTransparent;
      const bytes = await engine.exportPNG(snapshot, phase.current, width, height, supersample);
      const name = `${slug(snapshot.name)}-${width}x${height}.png`;
      if (window.studio) { const result = await window.studio.saveStill(bytes, name); if (!result.canceled) notify('PNG saved.'); }
      else download(bytes, name, 'image/png');
    } catch (e) { reportError(String(e)); } finally { engine?.dispose(); setStillBusy(false); }
  };
  const runJob = async (job: ExportJob) => {
    if (!window.studio) return;
    const bridge = window.studio, exportCanvas = document.createElement('canvas');
    let engine: StudioRenderer | undefined;
    cancel.current = false; activeJob.current = job.id; setExporting(true);
    const completed = new Set(job.completedFrames);
    setProgress({ jobId: job.id, status: 'rendering', rendered: completed.size, total: job.totalFrames, message: 'Preparing artwork…' });
    try {
      engine = new StudioRenderer(exportCanvas);
      const snapshot = structuredClone(job.request.project); snapshot.transparent = true;
      await engine.prepare(snapshot);
      for (let i = 0; i < job.totalFrames; i++) {
        if (cancel.current) break;
        if (completed.has(i)) continue;
        const bytes = await engine.exportEXR(snapshot, phaseAtFrame(i, job.totalFrames), job.request.width, job.request.height, job.request.supersample ?? 1);
        if (cancel.current) break;
        await bridge.writeFrame(job.id, i, bytes); completed.add(i);
        setProgress({ jobId: job.id, status: 'rendering', rendered: completed.size, total: job.totalFrames, message: `Rendering frame ${i + 1} of ${job.totalFrames}` });
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (!cancel.current) {
        setProgress({ jobId: job.id, status: 'encoding', rendered: job.totalFrames, total: job.totalFrames, message: 'Encoding high-precision frames…' });
        const result = await bridge.finishExport(job.id);
        setProgress({ jobId: job.id, status: result.status, rendered: job.totalFrames, total: job.totalFrames, outputPath: result.outputPath, seam: result.seam, edges: result.edges, message: 'Export verified and ready.' });
      }
    } catch (e) {
      if (!cancel.current) {
        try { await bridge.cancelExport(job.id); } catch { /* Retain the original render failure. */ }
        reportError(String(e)); setProgress(p => p ? { ...p, status: 'failed', message: String(e), error: String(e) } : null);
      }
    } finally {
      if (cancel.current) setProgress(p => p ? { ...p, status: 'cancelled', message: 'Export stopped. Completed frames are saved.' } : null);
      engine?.dispose(); activeJob.current = null; setExporting(false);
      try { setJobs(await bridge.listJobs()); } catch { /* Export result remains visible. */ }
    }
  };
  const startExport = async () => {
    if (!window.studio) { reportError('Open the desktop app to render a movie or image sequence. PNG stills also work in this browser preview.'); return; }
    try {
      const [width, height] = resolution.split('x').map(Number), [num, den] = exportRate.split('/').map(Number);
      const snapshot = validateProject(structuredClone(projectRef.current)); snapshot.width = width; snapshot.height = height; snapshot.fps = { num, den };
      const total = frameCount(snapshot);
      const job = await window.studio.beginExport({ project: snapshot, format, outputDir: outputDir || undefined, width, height, fps: { num, den }, frameCount: total, transparent: exportTransparent, supersample, background: project.background });
      await runJob(job);
    } catch (e) { reportError(String(e)); }
  };

  // The viewer takes a look from the library: lit while one is on its way, more firmly under the pointer.
  const lookDragging = useLookDrag();
  const [viewerOver, setViewerOver] = useState(false);
  useEffect(() => { if (!lookDragging) setViewerOver(false); }, [lookDragging]);
  const lookOver = (e: ReactDragEvent<HTMLDivElement>) => { if (!carriesLook(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setViewerOver(true); };
  // Focus mode in Create gives the picture the library's room too.
  const libraryHidden = workspace.focusMode && mode === 'studio';
  // Create's two chips of the library panel: instruments added as layers, and presets and finishes for the selected layer.
  /** One preset, for the instrument it is folded under and for the Presets chip. */
  const presetCard = (preset: typeof PRESETS[number], previews: LookPreviews | null) => <LookCard key={preset.id} previews={previews} stillKey={`preset:${preset.id}`} applied={!!selected && selected.kind === preset.kind && selected.name === preset.name}
        fixed={PROJECTION_LOOK_IDS.includes(preset.id) ? projectionThumbnails[`./assets/projection/${preset.id}.png`] : undefined} make={p => p.still(preset.id)} play={(p, c) => p.play(preset.id, c)} onClick={() => {
        if(preset.params.inkMode===2&&project.duration>60){notify('Shorten the clip to 60 seconds before selecting evolving chemistry.');return;}
        const picked = pickPreset(projectRef.current, projectRef.current.layers.find(l => l.id === selected?.id), preset.id, stacking());
        if (!picked) { notify('This composition already has four layers.'); return; }
        stackOn.current = undefined;
        if (picked.project.highlights !== projectRef.current.highlights) notify('Exact colour turned on for flat palette colour. Change it under Output.');
        replace(picked.project); setSelectedId(picked.layerId);
      }}><strong>{preset.name}</strong><span>{lookCaption(preset)}</span></LookCard>;
  const libraryInstruments = <PreviewHost>{previews => <div className="instrument-list">{searchedInstruments.map(({ info, presets, found }) => <FoldEntry key={info.kind} id={info.kind} name={info.name} count={presets.length} found={found} className="instrument-card" head={<><button className="instrument-try" aria-label={`Try ${info.name}`} title={`${info.name} · swaps the selected layer`} onClick={() => addLayer(info.kind, false)}><img className="instrument-art" src={info.image} alt="" /><span className="instrument-info"><strong>{info.name}</strong><small>{info.caption}</small></span></button><button className="instrument-add" aria-label={info.label} title={`${info.label} as a new layer`} onClick={() => addLayer(info.kind)}><Icon name="plus" size={14} /></button></>}>{() => presets.map(preset => presetCard(preset, previews))}</FoldEntry>)}{!searchedInstruments.length && <p className="empty-note">No instruments match “{librarySearch}”.</p>}<button className="import-button" onClick={() => addLayer('image')}><Icon name="image" size={16} /><span>Import image<small>PNG / JPEG</small></span></button></div>}</PreviewHost>;
  const presetCount = finishing ? searchedFinishes.length : searchedPresets.length;
  // All presets and the effect examples are folded, a heading for each kind; every other filter is a single list.
  const presetGroups = effectivePresetFilter === 'all' ? [...searchedPresets.reduce((map, p) => map.set(kindLabels[p.kind], [...map.get(kindLabels[p.kind]) ?? [], p]), new Map<string, typeof searchedPresets>())].map(([label, items]) => ({ label, items })) : [{ label: '', items: searchedPresets }];
  const finishGroups = [...searchedFinishes.reduce((map, f) => map.set(f.effect ?? '', [...map.get(f.effect ?? '') ?? [], f]), new Map<string, typeof searchedFinishes>())];
  const finishCard = (finish: typeof FINISH_LOOKS[number], previews: LookPreviews | null) => { const ok = !!selected && finishSupported(selected, finish.id); return <LookCard key={finish.id} className="finish-card" applied={!!finish.effect && !!selected && Object.entries(finish.params).every(([key, value]) => selected.params[key] === value)} help={`${finish.name} · ${finish.description}`} previews={previews} disabled={!ok} stillKey={selected ? finishKey(selected, finish.id) : finish.id} delay={400}
        make={p => selected && ok ? p.stillOf(finishKey(selected, finish.id), finishProject(selected, finish.id)!) : Promise.resolve(null)} play={(p, c) => selected && ok && p.playProject(finishKey(selected, finish.id), finishProject(selected, finish.id)!, c)}
        onClick={() => { if (selected && ok) editLayer(l => applyFinish(l, finish.id)); }}><strong>{finish.name}</strong><span>{finish.description}</span></LookCard>; };
  const libraryPresets = <PreviewHost>{previews => <><div className="preset-filter"><select aria-label="Preset library filter" value={presetFilter} onChange={e => { setPresetFilter(e.target.value); e.currentTarget.closest('.lib-grid')?.scrollTo(0, 0); }}><option value="selected">Current selection</option><option value="all">All presets</option><option value="projection">Projection motion · {PROJECTION_LOOK_IDS.length} studies</option><option value="flat">Flat colour &amp; outlines · {FLAT_LOOK_IDS.length} looks</option><option value="finish">Finishes for any layer · {FINISH_LOOKS.filter(f => !f.effect).length - 1} looks</option><option value="examples">Effect examples · {FINISH_LOOKS.filter(f => f.effect).length} looks</option><optgroup label="Surfaces"><option value="surface">All surfaces</option>{patterns.surface!.map((label, index) => <option key={index} value={`surface-${index}`}>{label}</option>)}</optgroup><optgroup label="Sculptures"><option value="sculpture">All sculptures</option>{sculptureForms.map((label, index) => <option key={index} value={`sculpture-${index}`}>{label}</option>)}</optgroup><optgroup label="Fractals"><option value="fractal">All fractals</option><option value="fractal-0">Folded lace</option><option value="fractal-1">Julia blooms</option><option value="fractal-2">Mandelbox worlds</option><option value="fractal-3">Portals</option><option value="fractal-projection">Fractals for projection</option></optgroup><optgroup label="Graphic Patterns"><option value="graphic">All graphic patterns</option>{GRAPHIC_FAMILIES.map((label, index) => <option key={index} value={`graphic-${index}`}>{label}</option>)}</optgroup><optgroup label="Light, material & space">{INSTRUMENTS.map(i=><option key={i.kind} value={i.kind}>{i.name}</option>)}</optgroup>{SINGLE_PRESET_KINDS.map(kind => <option key={kind} value={kind}>{kindLabels[kind]}</option>)}</select><span className="preset-count">{presetCount}</span></div><div className="preset-list">{finishing ? finishGroups.map(([effect, items]) => effect ? <FoldHeading key={effect} name={effect} count={items.length} found={!!libraryQuery}>{() => items.map(f => finishCard(f, previews))}</FoldHeading> : items.map(f => finishCard(f, previews))) : presetGroups.map(group => group.label ? <FoldHeading key={group.label} name={group.label} count={group.items.length} found={!!libraryQuery}>{() => group.items.map(preset => presetCard(preset, previews))}</FoldHeading> : group.items.map(preset => presetCard(preset, previews)))}</div>{finishing && !selected && <p className="library-empty">Finishes apply to the selected layer.</p>}{(finishing ? !searchedFinishes.length : !searchedPresets.length) && <p className="library-empty">No looks match.</p>}</>}</PreviewHost>;
  const studioDoc = <><EditableName label="Project name" value={project.name} maxLength={80} onCommit={name => edit(p => ({ ...p, name }))} /><span className="tb-doc-line">{fileName && <span className="project-file" title={filePath}>{fileName}</span>}<span role="status" className={saved === 'Save to keep changes' ? 'save-failed' : ''} title={saved === 'Saved' && savedAt ? `Saved${fileName ? ` to ${fileName}` : ''} at ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : undefined}>{saved}</span></span></>;
  // Perform edits a clip's look on its own screen: in the rack along the foot as Create does, with the picture beside it, or in the side panel.
  const sideMode = mode === 'perform' && shapeEdit?.from === 'perform';
  const sideRendererRef = useRef<StudioRenderer | null>(null);
  const effectsPlace = mode === 'studio' || sideMode ? 'create' : mode === 'map' ? 'map' : mode === 'live' ? 'camera' : mode === 'mix' ? 'mix' : undefined;
  const effectsOn = selected ? finishRackEffects(selected, definitions).filter(e => finishEffectOn(selected, e, definitions)).length : 0;
  // What the library's Effects chip adds to: the selected layer, as it is now.
  useEffect(() => { setEffectsTarget('create', selected ? { layer: selected, definitions, locked: false, edit: editLayer, onStart: beginGesture, onEnd: endGesture,
    open: id => { setTab('Effects'); setFinishOpen(id); setRackShow(now => ({ id, at: (now?.at ?? 0) + 1 })); if (!workspace.inspectorOpen) workspace.toggleInspector(); },
    audition: change => setAudition(() => change) } : null); });
  useEffect(() => { onBrowseEffects(() => { showLibrary(); showEffects(); }); });
  // Steady between renders, so the viewer prepares it once.
  const rackOn = mode === 'studio' && !workspace.sidePanel, clipRack = sideMode && !workspace.sidePanel, rackShown = clipRack || rackOn && workspace.inspectorOpen && !workspace.focusMode, { solo: soloed } = useRack(), alone = (rackOn || clipRack) && soloed?.layer === selected?.id ? soloed : null;
  const viewed = useMemo(() => {
    const change = audition ?? (comparing ? (l: Layer) => bareView(l, visibleParameterDefinitions(l)) : alone ? (l: Layer) => soloView(l, alone.effect, visibleParameterDefinitions(l)) : null);
    return change ? { ...project, layers: project.layers.map(l => l.id === selected?.id ? change(l) : l) } : project;
  }, [audition, comparing, alone, project, selected?.id]);
  // Over the picture the layer list is a box that opened; beside the side panel it has a place of its own.
  useClickAway(rackOn && workspace.layersExpanded && !workspace.focusMode, '#layer-panel, [aria-controls="layer-panel"]', workspace.closeLayers);
  // Another layer hands its instrument to the dials and the MIDImix at once.
  useEffect(() => selectDevice('src'), [selected?.id]);
  // As text, so a change to the show that leaves its links alone draws nothing again.
  const listenedIn = useSyncExternalStore(onShowChange, () => [...currentShow().links, ...currentShow().triggers].filter(l => l.on).map(l => l.input).join());
  const taken = useMemo(() => new Set([...listenedIn.split(','), ...project.layers.flatMap(l => l.links ?? []).filter(l => l.on).map(l => l.input)].flatMap(input => input.startsWith('midi.cc.1.') ? [Number(input.slice(10))] : [])), [project.layers, listenedIn]);
  useEffect(() => { document.querySelector('.layer-row.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [selected?.id, project.layers.length, workspace.layersExpanded]);
  useCreateKnobs({ taken, active: rackOn && ready && !exporting && !exportOpen, layer: selected, read: () => projectRef.current.layers.find(l => l.id === selected?.id) ?? projectRef.current.layers[0], edit: editLayer, onStart: beginGesture, onEnd: endGesture });
  const sideActions = sideMode && shapeEdit ? <>
    <button className="icon-button" title="Undo · ⌘Z" aria-label="Undo look edit" disabled={!history.current.length} onClick={undo}><Icon name="undo" /></button>
    <button className="icon-button" title="Redo · ⇧⌘Z" aria-label="Redo look edit" disabled={!future.current.length} onClick={redo}><Icon name="redo" /></button>
    {shapeEdit.draft
      ? <><button className="primary-button" disabled={draftStarting} title={draftStarting ? 'The last change to this look is still starting. Your draft is kept.' : draftStatus} onClick={applyDraft}>{draftStarting ? 'Starting…' : draftShowRunning ? 'Apply to show' : 'Apply to clip'}</button><button className="secondary-button" onClick={discardDraft}>Discard</button></>
      : <button className="primary-button" onClick={() => finishShapeEdit('perform')}>Done</button>}
  </> : null;
  const sideHead = sideMode && shapeEdit ? <div className={clipRack ? 'clip-head' : 'side-head'}>
    {clipRack ? <div className="clip-top"><strong title={shapeEdit.shapeName}>{shapeEdit.shapeName}</strong>{sideActions}</div>
      : <><div className="side-title"><span className="eyebrow">{shapeEdit.draft ? 'Draft of clip' : 'Editing clip'}</span><strong title={shapeEdit.shapeName}>{shapeEdit.shapeName}</strong></div><div className="side-actions">{sideActions}</div></>}
    {shapeEdit.draft && <p className="side-status" role="status">{draftStatus}{draftZones.length > 1 && ` · Apply changes zones ${draftZones.map(z => z + 1).join(', ')}: they share this look`}</p>}
    <div className="side-preview"><Preview tiled={false} project={viewed} playing={playing && !exporting} phase={phase} rendererRef={sideRendererRef} smokeSound={emberSound} onError={previewError} onEnded={() => setPlaying(false)} checker={false} layer={selected} blocked onChange={() => {}} onVary={vary} onNotice={notify} /></div>
    <div className="side-layers" role="group" aria-label="Layers">{[...project.layers].reverse().map(layer => <div key={layer.id} className={`side-layer${layer.id === selected?.id ? ' on' : ''}${layer.visible ? '' : ' off'}`}>
      <button type="button" className="icon-button" title={eyeTitle(layer)} aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`} onClick={e => toggleEye(layer.id, e.altKey)}><Icon name={layer.visible ? 'eye' : 'eyeOff'} size={14} /></button>
      <button type="button" className="side-layer-name" aria-pressed={layer.id === selected?.id} onClick={() => setSelectedId(layer.id)}>{layer.name}</button></div>)}</div>
  </div> : null;
  const macroPins = selected ? { pinned: new Set(pinsOf(selected)), pinnable: new Set(macroDefinitions(selected.kind).map(d => d.key)), max: MACRO_PINS_MAX,
    toggle: (key: string) => editLayer(l => pinsOf(l).includes(key) ? unpinMacro(l, key) : pinMacro(l, key)) } : null;
  const stripDefinition = allDefinitions.find(d => d.key === stripKey), stripMod = stripKey ? selected?.modulations[stripKey] : undefined;
  const motionLabel = (key: string) => isHandTarget(key) && selected ? handName(selected, handOf(key)) : allDefinitions.find(d => d.key === key)?.label ?? { opacity: 'Opacity', 'transform.x': 'Horizontal', 'transform.y': 'Vertical', 'transform.scale': 'Size', 'transform.rotation': 'Rotation' }[key] ?? key;
  const openLink = soundKey ? layerLink(selected!, soundKey) : undefined;
  const soundRows: SoundRowsApi | null = selected ? {
    open: soundKey, can: key => layerLinkRange(selected, key) !== null, blocked: key => linkBlocked(selected, key), link: key => layerLink(selected, key), toggle: linkSound, off: key => changeLink(key, null),
    value: key => (sideMode ? sideRendererRef : rendererRef).current?.linkedValue(selected.id, key),
    strip: soundKey && openLink && <SoundStrip key={`${selected.id} ${soundKey}`} label={motionLabel(soundKey)} link={openLink} engine={emberSound} meter={emberMeters}
      onEngine={() => { const engine = reactivity(); setEmberSound(engine); return engine; }} make={input => ({ ...makeLink(soundKey, input), id: openLink.id })} onStart={beginGesture} onEnd={endGesture} onChange={link => {
        // Off takes the strip away, so the keyboard goes back to the setting's level bars.
        if (!link) document.querySelector<HTMLElement>('.sound-button[aria-expanded="true"]')?.focus();
        changeLink(soundKey, link);
      }} />,
  } : null;
  const motionRows = {
    value: (key: string) => selected && motionNow(selected, key, phase.current),
    open: stripKey, off: (key: string) => changeMod(key, undefined),
    // A route for anything else would make the project unreadable; one already saved can still be opened and removed.
    can: (key: string) => key === 'opacity' || key.startsWith('transform.') || !!selected?.modulations[key] || routeDefinitions.some(d => d.key === key),
    editor: stripKey && stripMod && <MotionStrip key={`${selected?.id} ${stripKey}`} label={motionLabel(stripKey)} size={`${stripMod.kind} ${!!stripMod.range}`}>
      <MotionEditor motionKey={stripKey} definition={stripDefinition} mod={stripMod} onStart={beginGesture} onEnd={endGesture} onChange={mod => {
        // Off takes the strip away, so the keyboard goes back to the setting's wave.
        if (!mod) document.querySelector<HTMLElement>('.mod-button[aria-expanded="true"]')?.focus();
        changeMod(stripKey, mod);
      }} /></MotionStrip>,
  };
  const shapeControls = selected && (
        <LayerShapeControls layer={selected} isBottomLayer={project.layers[0]?.id === selected.id} onChooseKaleidoscopeImage={() => kaleidoscopeInputRef.current?.click()} edit={editLayer} onAnimateKey={animate} onStart={beginGesture} onEnd={endGesture} seed={project.seed} duration={project.duration} width={project.width} height={project.height} notify={notify} oilFine={oilFine} setOilFine={setOilFine}
          graphicAudioSlot={<>
            <ReactDevices audioOnly engine={emberSound} meter={emberMeters} onStart={() => setEmberSound(reactivity())} />
            <p className="muted-text">Sound lifts highlights in playback; export keeps loop timing.</p>
          </>}
          tunnelAudioSlot={<details className="control-section" open><summary>Sound input</summary>
            <ReactDevices audioOnly engine={emberSound} meter={emberMeters} onStart={() => setEmberSound(reactivity())} />
            <p className="muted-text">Drives playback; exports use the built-in rhythm.</p>
          </details>}
          scopeAudioSlot={<details className="control-section"><summary>Smoke audio input</summary>
            <ReactDevices audioOnly engine={emberSound} meter={emberMeters} onStart={() => setEmberSound(reactivity())} />
            <p className="muted-text">Drives playback; exports use the looping phrase.</p>
          </details>}
          parametersSlot={selected.kind === 'meridian' ? <MeridianControls soundSlot={<ReactDevices audioOnly engine={emberSound} meter={emberMeters} onStart={() => setEmberSound(reactivity())} />} layer={selected} edit={editLayer} performance={meridianPerformance} notify={notify} onAnimateKey={animate} onStart={beginGesture} onEnd={endGesture} /> : undefined}
          imageSlot={<>{selected.kind === 'image' && <div className="image-settings">{selected.image ? <img src={selected.image.dataUrl} alt={selected.image.name} /> : <p>Import a PNG or JPEG to begin.</p>}<label className="stacked-label">Image fit<select aria-label="Image fit" value={selected.image?.fit ?? 'contain'} onChange={e => editLayer(l => ({ ...l, image: l.image ? { ...l.image, fit: e.target.value as 'contain' | 'cover' } : undefined }))}><option value="contain">Contain</option><option value="cover">Cover</option></select></label><ChoiceParameter label="Mirror" name="Image mirror" options={mirrorModes} value={selected.params.mirror} onChange={mirror => editLayer(l => ({ ...l, params: { ...l.params, mirror } }))} /></div>}</>} surfaceSlot={<>{isInstrument(selected.kind)&&<SurfaceEditor layer={selected} onChange={surface=>editLayer(l=>{const next={...l};if(surface)next.surface=surface;else delete next.surface;return next;})} onStart={beginGesture} onEnd={endGesture}/>}</>} />
  );
  const layerPanels: FinishPanel[] = !selected ? [] : [
      { id: 'transform', label: 'Transform', summary: selected.transform.x || selected.transform.y || selected.transform.rotation || selected.transform.scale !== 1 ? 'Moved' : '', on: !!(selected.transform.x || selected.transform.y || selected.transform.rotation || selected.transform.scale !== 1), content: <MacroPins.Provider value={null}>{([{ key: 'x', label: 'Horizontal', min: -2, max: 2, step: .01, default: 0 }, { key: 'y', label: 'Vertical', min: -2, max: 2, step: .01, default: 0 }, { key: 'scale', label: 'Size', min: .05, max: 8, step: .01, default: 1 }, { key: 'rotation', label: 'Rotation', min: -Math.PI, max: Math.PI, step: .01, default: 0 }] as const).map(d => <Parameter key={d.key} definition={{ ...d, section: 'Shape' }} value={selected.transform[d.key]} animated={!!selected.modulations[`transform.${d.key}`]} onChange={n => editLayer(l => ({ ...l, transform: { ...l.transform, [d.key]: n } }))} motionKey={`transform.${d.key}`} onAnimate={() => animate(`transform.${d.key}`)} onStart={beginGesture} onEnd={endGesture} />)}</MacroPins.Provider> },
      { id: 'mask', label: 'Mask', summary: selected.mask.kind === 'none' ? '' : selected.mask.kind === 'image' ? 'Image' : selected.mask.kind === 'circle' ? 'Circle' : 'Rectangle', on: selected.mask.kind !== 'none', content: <MacroPins.Provider value={null}><label className="stacked-label">Mask shape<select value={selected.mask.kind} onChange={e => { const kind = e.target.value as Layer['mask']['kind']; if (kind === 'image' && !selected.mask.dataUrl) maskInput.current?.click(); else editLayer(l => ({ ...l, mask: { kind, softness: l.mask.softness, invert: l.mask.invert, size: l.mask.size, ...(kind === 'image' ? { dataUrl: l.mask.dataUrl } : {}) } })); }}><option value="none">None</option><option value="circle">Circle</option><option value="rectangle">Rectangle</option><option value="image">Imported image</option></select></label>{selected.mask.kind !== 'none' && <><Parameter plain definition={{ key: 'size', label: 'Mask size', min: .05, max: 2, step: .01, default: 1, section: 'Shape' }} value={selected.mask.size} animated={false} onChange={n => editLayer(l => ({ ...l, mask: { ...l.mask, size: n } }))} onStart={beginGesture} onEnd={endGesture} /><Parameter plain definition={{ key: 'softness', label: 'Feather', min: 0, max: 1, step: .01, default: .1, section: 'Shape' }} value={selected.mask.softness} animated={false} onChange={n => editLayer(l => ({ ...l, mask: { ...l.mask, softness: n } }))} onStart={beginGesture} onEnd={endGesture} /><label className="checkbox-row"><input type="checkbox" checked={selected.mask.invert} onChange={e => editLayer(l => ({ ...l, mask: { ...l.mask, invert: e.target.checked } }))} />Invert mask</label>{selected.mask.kind === 'image' && <button className="wide-button" onClick={() => maskInput.current?.click()}>Replace mask image</button>}</>}</MacroPins.Provider> },
      { id: 'output', label: 'Output', summary: project.highlights === 'exact' ? 'Exact colour' : '', content: <><label className="checkbox-row" title="No highlight roll-off"><input type="checkbox" aria-label="Exact colour" checked={project.highlights === 'exact'} onChange={e => edit(p => ({ ...p, highlights: e.target.checked ? 'exact' : 'soft' }))} />Exact colour</label><p className="muted-text">Off for lit 3D and glowing sources.</p>{(() => { const blockers = tileBlockers(project); return <><label className="checkbox-row"><input type="checkbox" aria-label="Tile edges" checked={!!project.tileEdges} disabled={blockers.length > 0} onChange={e => edit(p => { const { tileEdges: _off, ...rest } = p; return e.target.checked ? { ...rest, tileEdges: true } : rest; })} />Tile edges</label><p className="muted-text">Export repeats seamlessly in both directions.</p>{blockers.map((b, i) => <p key={i} className="muted-text">{b}</p>)}</>; })()}</> },
      { id: 'background', label: 'Background', summary: project.transparent ? 'Transparent' : project.background, content: <><label className="checkbox-row"><input type="checkbox" aria-label="Transparent background" checked={project.transparent} onChange={e => edit(p => ({ ...p, transparent: e.target.checked }))} />Transparent</label><label className="background-color">Colour<ColourInput label="Background color" value={project.background} onStart={beginGesture} onEnd={endGesture} onChange={background => edit(p => ({ ...p, background }))} /></label></> },
    ];
  const copyLayer = (id: string) => { const copy = uid(); edit(p => ({ ...p, layers: duplicateLayer(p.layers, id, copy) })); setSelectedId(copy); };
  // A look that plays on a shape keeps a layer; a composition of its own can be emptied.
  const layerStays = project.layers.length <= 1 && !!shapeEdit;
  /** The one under it is selected next, or else the one above. */
  const deleteLayer = (id: string) => {
    const at = project.layers.findIndex(l => l.id === id), layers = project.layers.filter(l => l.id !== id);
    if (at < 0 || layerStays) return;
    edit(p => ({ ...p, layers: p.layers.filter(l => l.id !== id) })); if (id === selected?.id) setSelectedId((layers[at - 1] ?? layers[at])?.id ?? '');
    notify(`Deleted ${project.layers[at].name}. ⌘Z brings it back.`);
  };
  const layerButtons = selected && <><button className="icon-button" title="Duplicate layer" disabled={project.layers.length >= 4} onClick={() => copyLayer(selected.id)}><Icon name="copy" size={15} /></button><button className="icon-button" title="Delete layer" disabled={layerStays} onClick={() => deleteLayer(selected.id)}><Icon name="trash" size={15} /></button></>;
  const inspector = (
<aside className={`right-panel bars${sideMode ? ' pf-side' : ''}`} style={selected && { '--dev': accentOf(selected, 'src') } as CSSProperties} id="inspector-panel" aria-label="Layer inspector">{sideHead}{selected ? <>
      <div className="inspector-title band">{kindLabels[selected.kind] !== selected.name && <span className="eyebrow">{kindLabels[selected.kind] ?? selected.kind}</span>}<div><EditableName label="Layer name" value={selected.name} maxLength={60} onCommit={name => editLayer(l => ({ ...l, name }))} />{layerButtons}</div></div>
      <MacroBar layer={selected} edit={editLayer} onStart={beginGesture} onEnd={endGesture} fold={!sideMode} />
      <div className="tab-switch inspector-tabs">{(['Shape', 'Motion', 'Effects'] as const).map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}{t === 'Effects' && effectsOn > 0 && <small aria-hidden="true">{effectsOn}</small>}</button>)}</div>
      <SoundRows.Provider value={soundRows}><MotionRows.Provider value={motionRows}><MacroPins.Provider value={macroPins}><div className="inspector-content">{tab === 'Shape' ? <>
        {coveredBy && <p className="muted-text" role="status" title="Select that layer, hide it, or set its Source to Layer below.">Covered by {coveredBy.name}; changes here won't show.</p>}
        {shapeControls}
      </> : tab === 'Motion' ? <MacroPins.Provider value={null}>
        <label className="stacked-label">Parameter<select aria-label="Motion parameter" value={selectedModKey} onChange={e => setModKey(e.target.value)}>{routeDefinitions.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}{!motionParameters(definitions).some(d => d.key === selectedModKey) && allDefinitions.some(d => d.key === selectedModKey) && <option value={selectedModKey}>{allDefinitions.find(d => d.key === selectedModKey)!.label} · other family</option>}<option value="opacity">Layer opacity</option><optgroup label="Layer transform"><option value="transform.x">Horizontal</option><option value="transform.y">Vertical</option><option value="transform.scale">Size</option><option value="transform.rotation">Rotation</option></optgroup></select></label>
        <MotionEditor motionKey={selectedModKey} definition={allDefinitions.find(d => d.key === selectedModKey)} mod={modulation} onChange={mod => changeMod(selectedModKey, mod)} onStart={beginGesture} onEnd={endGesture} />
        <section className="control-section"><h3>Active routes</h3>{Object.entries(selected.modulations).length ? Object.entries(selected.modulations).map(([key, mod]) => routeHidden?.has(key) ? <p className="muted-text" key={key}>{allDefinitions.find(d => d.key === key)?.label ?? key}: waits until this control is in use again.</p> : <button className="route-row" key={key} onClick={() => setModKey(key)}><Icon name="wave" size={15} /><span>{motionLabel(key)}</span><small>{motionIgnored(selected, key) ? 'Not used on Evolve' : `${mod.kind} · ${mod.cycles}×`}</small></button>) : <p className="muted-text">No parameter animations.</p>}</section>
        {!!selected.links?.length && <section className="control-section"><h3>Sound links</h3>{selected.links.map(link => <div className="route-row sound-route" key={link.id}><Bars /><span>{motionLabel(link.target)}</span><small>{link.on ? signalLabel(link.input) : 'Off'}</small><button type="button" className="icon-button" aria-label={`Remove the link on ${motionLabel(link.target)}`} title="Remove" onClick={() => changeLink(link.target, null)}><Icon name="close" size={12} /></button></div>)}</section>}
      </MacroPins.Provider> : <>
        <FinishSections loopSeconds={project.duration} hasLayerBelow={visibleBelow(project.layers, selected.id)} layer={selected} definitions={definitions} edit={editLayer} animate={animate} onStart={beginGesture} onEnd={endGesture} open={finishOpen} onOpen={setFinishOpen} layerPanels={layerPanels} />
      </>}</div></MacroPins.Provider></MotionRows.Provider></SoundRows.Provider>
    </> : <div className="empty-inspector"><Icon name="layers" size={32} /><h2>No layers</h2><p>Add an instrument or image to begin.</p><button className="secondary-button" onClick={() => addLayer('surface')}>Add surface</button></div>}</aside>
  );
  // What the layer moves by itself, listed first in its device: a setting's motion or link opens over the rack.
  const movingRows = selected && [...Object.keys(selected.modulations).filter(key => !routeHidden?.has(key)).map(key => ({ key, sound: false })), ...(selected.links ?? []).filter(link => !isClockTarget(link.target)).map(link => ({ key: link.target, sound: true }))];
  const editorLabel = (key: string) => { const on = deviceOfKey(selected!, key), d = allDefinitions.find(x => x.key === key); return `${effectOf(on)?.label ?? (on === 'src' ? selected!.name : 'Layer')} · ${d ? settingName(d, on) : motionLabel(key)}`; };
  const openEditor = motionRows.editor ? { key: stripKey!, label: editorLabel(stripKey!), node: motionRows.editor } : soundRows?.strip ? { key: soundKey!, label: editorLabel(soundKey!), node: soundRows.strip } : null;
  const rack = selected && <SoundRows.Provider value={soundRows && { ...soundRows, strip: null }}><MotionRows.Provider value={{ ...motionRows, editor: null }}>
    <DeviceRack place="create" dialBox={!clipRack} scope={selected.id} layer={selected} definitions={definitions} loopSeconds={project.duration} hasLayerBelow={visibleBelow(project.layers, selected.id)} edit={(change, merge) => editLayer(change, undefined, merge)} fresh={() => { const layer = projectRef.current.layers.find(l => l.id === selected.id); return layer ? { layer, definitions: visibleParameterDefinitions(layer), edit: (change, merge) => editLayer(change, layer.id, merge) } : null; }} onStart={beginGesture} onEnd={endGesture} animate={animate} show={rackShow} onCompare={setComparing}
      source={<>{coveredBy && <p className="muted-text" role="status">Covered by {coveredBy.name}; changes here won't show.</p>}{shapeControls}</>} layerMenu={[{ kind: 'item', label: 'Duplicate layer', disabled: project.layers.length >= 4, onSelect: () => copyLayer(selected.id) }, { kind: 'item', label: 'Delete layer', danger: true, disabled: layerStays, onSelect: () => deleteLayer(selected.id) }]} editor={openEditor} onCloseEditor={() => { setOpenMotion(null); setOpenSound(null); }}
      panels={[{ id: 'mix', label: 'Mix', content: <><EditableName label="Layer name" value={selected.name} maxLength={60} onCommit={name => editLayer(l => ({ ...l, name }))} /><label className="stacked-label">Blending<select aria-label="Blending" value={selected.blend} onChange={e => editLayer(l => ({ ...l, blend: e.target.value as Layer['blend'] }))}>{BLENDS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label></> },
        ...layerPanels, ...(movingRows?.length ? [{ id: 'moving', label: 'Moving', content: movingRows.map(({ key, sound }) => <button className="route-row" key={`${key} ${sound}`} onClick={() => sound ? linkSound(key) : animate(key)}>{sound ? <Bars /> : <Icon name="wave" size={14} />}<span>{motionLabel(key)}</span></button>) }] : [])]} />
  </MotionRows.Provider></SoundRows.Provider> || <section className="rl-rack rk-none" id="device-rack" aria-label="Devices"><p>No layers. Pick an instrument in the library.</p></section>;
  // The rack takes height, so there is no row of tools: the file buttons sit by the name, the viewer's by the timeline.
  const tight = rackOn && !workspace.focusMode && !shapeEdit;
  const undoButtons = <><button className="icon-button" title="Undo · ⌘Z" disabled={!history.current.length} onClick={undo}><Icon name="undo" /></button><button className="icon-button" title="Redo · ⇧⌘Z" disabled={!future.current.length} onClick={redo}><Icon name="redo" /></button></>;
  const viewButtons = <><button className={checker ? 'selected-tool' : ''} title="Toggle transparency checker" aria-pressed={checker} onClick={() => setChecker(v => !v)}><Icon name="grid" size={15} /></button><button ref={workspace.inspectorButton} className={`workspace-tool ${workspace.inspectorOpen && !workspace.focusMode ? 'active' : ''}`} aria-label="Toggle inspector" aria-expanded={workspace.inspectorOpen && !workspace.focusMode} aria-controls="inspector-panel" onClick={workspace.toggleInspector} disabled={workspace.focusMode} title={rackOn ? 'Devices · I' : 'Settings · I'}><Icon name="inspector" size={16}/></button><button ref={workspace.focusButton} className="workspace-tool focus-toggle" aria-label={workspace.focusMode ? 'Exit focus mode' : 'Focus preview'} aria-pressed={workspace.focusMode} onClick={workspace.toggleFocus} title={workspace.focusMode ? 'Exit focus · F or Esc' : 'Focus preview · F'}><Icon name="focus" size={16}/><span>{workspace.focusMode ? 'Exit focus' : 'Focus'}</span></button></>;
  const fileButtons = <><button className="text-button" title="New composition · ⌘N" disabled={exporting || !!shapeEdit} onClick={() => void newProject()}><Icon name="plus" size={16} />New</button><button className="text-button" title="Open · ⌘O" disabled={!!shapeEdit} onClick={() => void open()}><Icon name="folder" size={16} />Open</button><button className="text-button" title={fileName ? `Save to ${fileName} · ⌘S\nShift-click or ⇧⌘S to save as a new file` : 'Save · ⌘S'} disabled={!!shapeEdit} onClick={e => void save(e.shiftKey)}><Icon name="save" size={16} />Save</button>{!shapeEdit && <button className="text-button" title="Put this composition in the show as a look" disabled={!project.layers.length} onClick={addToShow}><Icon name="toShow" size={16} />Add to show</button>}<SendToMix disabled={!project.layers.length} send={() => { const side = mixSession.load(projectRef.current); statusStore.warn('library', `On deck ${side + 1} in Mix.`); }} /><button className="primary-button" disabled={!!shapeEdit || !project.layers.length} title={shapeEdit ? shapeEdit.from === 'library' ? 'Choose Done to export your own composition' : 'Go back to Map to export your own composition' : undefined} onClick={e => { e.currentTarget.focus(); setExportOpen(true); }}><Icon name="download" size={16} />Export</button></>;
  const viewerBar = <div className="viewer-toolbar">
      <div className="workspace-tools"><button ref={workspace.layersButton} className={`workspace-tool ${workspace.layersExpanded ? 'active' : ''}`} aria-label="Toggle layer list" aria-expanded={workspace.layersExpanded} aria-controls="layer-panel" onClick={workspace.toggleLayers} disabled={workspace.focusMode} title="Layers"><Icon name="layers" size={16}/></button><span className="viewer-meta">{selected && <strong>{selected.name}</strong>}{project.width} × {project.height}<span> · {Number((project.fps.num / project.fps.den).toFixed(2))} fps</span></span></div>
      <div className="viewer-options"><span className="live-badge"><i />{exporting ? 'Exporting' : playing ? 'Playing' : 'Paused'}</span>{viewButtons}</div>
    </div>;
  return <CommandProvider workspace={mode}><StudioKeys api={studioApi} keys={{ exportOpen, exporting, focusMode: workspace.focusMode }} /><MeridianKeys performance={meridianPerformance} /><OutputKeys api={outputApi} workspace={mode} /><WorkspaceKeys api={workspaceApi} /><CommandViews menuContext={`${mode} ${exporting} ${exportOpen}`} /><div data-workspace={mode} className={`studio-shell ${workspace.layersExpanded ? 'layers-expanded' : 'layers-collapsed'} ${workspace.inspectorOpen ? '' : 'inspector-hidden'} ${workspace.focusMode ? 'focus-preview' : ''} ${rackOn ? 'rack-layout' : ''}`} style={{ ['--lib-w' as string]: `${libraryHidden ? 0 : workspace.libraryShown ? workspace.libraryWidth : 32}px` }}>
    <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg" onChange={e => { void importImage(e.target.files?.[0]); e.target.value = ''; }} />
    <input ref={kaleidoscopeInputRef} hidden type="file" aria-label="Kaleidoscope image file" accept="image/png,image/jpeg" onChange={e => { void importImage(e.target.files?.[0], false, selected?.kind === 'kaleidoscope' ? selected.id : undefined); e.target.value = ''; }} />
    <input ref={maskInput} hidden type="file" accept="image/png,image/jpeg" onChange={e => { void importImage(e.target.files?.[0], true); e.target.value = ''; }} />
    <TopBar mode={mode} exporting={exporting} studio={studioDoc} tools={tight ? fileButtons : null} linked={mode === 'studio' && linksNeedSound(project.layers.flatMap(l => l.links ?? []))} onSound={() => setEmberSound(engine => engine ?? reactivity())} onSwitch={to => workspaceApi.go(to)} />
    {!tight && <div className="ws-toolbar studio-toolbar" inert={mode !== 'studio'}>
      
      {!sideMode && shapeEdit?.draft && <div className="shape-edit-bar" role="status"><span>Draft of <strong>{shapeEdit.shapeName}</strong> · {draftStatus}{draftZones.length > 1 && ` · Apply changes zones ${draftZones.map(z => z + 1).join(', ')}: they share this look`}</span><button className="primary-button" disabled={draftStarting} title={draftStarting ? 'The last change to this look is still starting. Your draft is kept.' : undefined} onClick={applyDraft}>{draftStarting ? 'Starting…' : draftShowRunning ? 'Apply to show' : 'Apply to clip'}</button><button className="secondary-button" onClick={discardDraft}>Discard</button></div>}
      {!sideMode && shapeEdit && !shapeEdit.draft && shapeEdit.from === 'library' && <LookEditBar sourceId={shapeEdit.sourceId} onDone={() => closeShapeEdit('studio')} />}
      {!sideMode && shapeEdit && !shapeEdit.draft && shapeEdit.from !== 'library' && <div className="shape-edit-bar" role="status">Editing <strong>{shapeEdit.shapeName}</strong> from {shapeEdit.from === 'perform' ? 'Perform' : 'Map'} · changes show on the projector<button className="primary-button" onClick={() => finishShapeEdit(shapeEdit.from === 'perform' ? 'perform' : 'map')}>Back to {shapeEdit.from === 'perform' ? 'Perform' : 'Map'}</button></div>}
      {!tight && <div className="header-actions">{undoButtons}<span className="divider" />{fileButtons}</div>}
    </div>}

    <PanelBoundary><div className="shell-body">
    <Library mode={mode} shown={workspace.libraryShown} hidden={libraryHidden} width={workspace.libraryWidth} minWidth={workspace.libraryMin} maxWidth={workspace.libraryMax} chip={effectsChip && effectsPlace ? 'effects' : mode === 'studio' ? workspace.libraryChipCreate : workspace.libraryChip} effects={effectsPlace}
      onToggle={workspace.toggleLibrary} onWidth={workspace.setLibraryWidth} size={workspace.librarySize} onSize={workspace.setLibrarySize} onChip={chip => { if (chip === 'effects') { showEffects(); return; } setEffectsChip(false); workspace.setLibraryChip(chip, mode === 'studio'); }} onOpen={mode === 'studio' ? openFromLibrary : mode === 'mix' ? loadLook : undefined}
      create={mode === 'studio' ? { instruments: libraryInstruments, presets: libraryPresets, search: librarySearch, onSearch: setLibrarySearch } : undefined} />
    <main className="workspace" inert={mode !== 'studio'}>

    <section className="center-panel">{!tight && viewerBar}
      <div className={`preview-stage${lookDragging ? ' drop-ok' : ''}${lookDragging && viewerOver ? ' drop-over' : ''}`}
        onDragEnter={lookOver} onDragOver={lookOver}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setViewerOver(false); }}
        onDrop={e => { if (!carriesLook(e)) return; e.preventDefault(); setViewerOver(false); openFromLibrary(e.dataTransfer.getData(LOOK_DRAG)); }}><Preview active={mode === 'studio'} tiled={tiledView && !!project.tileEdges} project={viewed} playing={playing && !exporting && mode === 'studio'} phase={phase} rendererRef={rendererRef} smokeSound={emberSound} onError={previewError} onEnded={()=>setPlaying(false)} checker={checker} layer={selected} blocked={exporting || exportOpen || !ready} onChange={(layer, record) => {
        const current = projectRef.current;
        const before = current.layers.find(l => l.id === layer.id);
        if (before && !sameCanvasValues(before, layer)) replace({ ...current, layers: current.layers.map(l => l.id === layer.id ? layer : l) }, record);
      }} onVary={vary} onNotice={notify} />{(alone || comparing) && <button type="button" className="solo-note" title="Only this screen changes. Press to end it" onClick={() => { setSolo(null); setComparing(false); }}>{comparing ? 'Without effects' : `Solo: ${effectOf(alone!.effect)?.label} · this screen only`}</button>}{project.tileEdges && <label className="checkbox-row tiled-view"><input type="checkbox" aria-label="Tiled view" checked={tiledView} onChange={e => setTiledView(e.target.checked)} />Tiled view (2 × 2 preview, not saved or exported)</label>}</div>
      <aside className="left-panel" id="layer-panel" aria-label="Composition layers">
        <div className="layers-heading"><div><span className="layer-heading-label">Layers</span><span>{project.layers.length}/4</span></div><button className="icon-button" title="Add instrument" aria-label="Add instrument" onClick={showInstruments}><Icon name="plus" size={16} /></button></div>
        <LayerList layers={project.layers} selected={selected?.id} full={project.layers.length >= 4} keep={shapeEdit ? 'This look plays on a shape, so its only layer stays. Pick another instrument to replace it' : undefined}
          onSelect={setSelectedId} onEye={toggleEye} edit={(change, id) => editLayer(change, id)} onVary={vary} onMove={moveLayer} onCopy={copyLayer} onDelete={deleteLayer} onStart={beginGesture} onEnd={endGesture} />
        <button className="layer-panel-toggle" onClick={workspace.toggleLayers} title={workspace.layersExpanded ? 'Collapse layer list' : 'Expand layer list'} aria-label={workspace.layersExpanded ? 'Collapse layer list' : 'Expand layer list'}><Icon name={workspace.layersExpanded ? 'down' : 'up'} size={14}/></button>
      </aside>
      <Transport project={project} phase={phase} playing={playing} onPlaying={() => {if(isEvolving(project)&&phase.current>=TAU){phase.current=0;setPlaying(true);}else setPlaying(v=>!v);}} onDuration={n => edit(p => ({ ...p, duration: n }))}>
        {!rackShown && <button className="variation-button" aria-label={selected ? `Vary ${selected.name}` : "Vary"} title="A new look for this instrument" disabled={!selected} onClick={() => { if (selected) vary(selected.id); }}><Icon name="shuffle" size={14} />Vary</button>}
        {tight && <div className="view-tools">{undoButtons}{viewButtons}</div>}
      </Transport>
    </section>

    {!sideMode && !rackOn && inspector}
    </main>
    </div>
    <FootSlot>{clipRack ? <div className="clip-foot">{sideHead}{rack}</div> : rackShown && rack}</FootSlot></PanelBoundary>
    <PanelBoundary overlay key={mode}>
    {mode === 'live' && <LivePanel onError={reportError} />}
    {mode === 'mix' && <MixPanel onError={reportError} fromCreate={() => projectRef.current} addToShow={project => { const refused = editShow({ type: 'addLook', sourceId: newSourceId(), project: structuredClone(project) }); statusStore.warn('library', refused ? null : `${project.name} is in the show.`); return refused ? addToShowRefusal(refused) : null; }} />}
    {mode === 'map' && <MapPanel onError={reportError} onEditInStudio={(sourceId, shapeId) => openInStudio(sourceId, { from: 'map', shapeId })} onShowLibrary={() => { setEffectsChip(false); searchLibrary(); }} />}
    {mode === 'perform' && <PerformPanel lookHistory={sideMode ? { undo, redo } : undefined} onError={reportError} onEditClip={(sourceId, name) => openInStudio(sourceId, { from: 'perform', name })} onCopyClip={copy => openInStudio(copy.sourceId, { from: 'perform', name: copy.clip.name, copy })} draftName={shapeEdit?.draft && !sideMode ? shapeEdit.shapeName : null} onOpenDraft={() => setMode('studio')} editing={sideMode} sidebar={sideMode && !clipRack ? inspector : undefined} onShowLibrary={showLibrary} />}
    </PanelBoundary>

    <StatusLine mode={mode}
      idle={mode !== 'studio' ? undefined : <span className="workspace-shortcuts"><kbd>F</kbd> focus <kbd>L</kbd> library <kbd>I</kbd> {rackOn ? 'devices' : 'settings'} <kbd>B</kbd> blackout <kbd>Right-click</kbd> a setting to animate or link it</span>}
      extra={mode === 'studio' && <>{tight && <span>{project.width} × {project.height} · {Number((project.fps.num / project.fps.den).toFixed(2))} fps</span>}<span className={status && (!status.ffmpeg || !status.ffprobe) ? 'sl-warn' : ''}>{status?.ffmpeg && status.ffprobe ? 'Export engine ready' : status ? 'Export engine unavailable' : 'Movies and sequences require the desktop app'}</span><span className="sl-build" title={`Commit ${__FORM_FIELD_BUILD__.commit}${__FORM_FIELD_BUILD__.modified ? ' with uncommitted changes' : ''} · built ${new Date(__FORM_FIELD_BUILD__.date).toLocaleString()}`}>v{__FORM_FIELD_BUILD__.version} · build {__FORM_FIELD_BUILD__.build}{__FORM_FIELD_BUILD__.modified ? '+' : ''}</span></>} />
    {!exportOpen && <Notices message={message} error={error} onDismiss={() => setError('')} />}

    {exportOpen && <ExportDialog busy={exporting} onClose={() => setExportOpen(false)}><section className="export-modal"><Notices message={message} error={error} onDismiss={() => setError('')} /><div className="modal-title"><div><h2 id="export-heading">Export</h2></div><button className="icon-button" disabled={exporting} onClick={() => setExportOpen(false)} aria-label="Close export"><Icon name="close" /></button></div>
      <div className="export-grid"><label className="stacked-label">Resolution<select aria-label="Export resolution" value={resolution} disabled={exporting} onChange={e => { const [width, height] = e.target.value.split('x').map(Number); setResolution(e.target.value); edit(p => ({ ...p, width, height })); }}>{!resolutions.includes(resolution) && <option value={resolution}>Current canvas · {resolution.replace('x', ' × ')}</option>}<option value="3840x2160">4K UHD · 3840 × 2160</option><option value="4096x2160">DCI 4K projector · 4096 × 2160</option><option value="3840x2400">4K WUXGA projector · 3840 × 2400</option><option value="2160x3840">4K portrait · 2160 × 3840</option><option value="2160x2160">Square · 2160 × 2160</option><option value="1920x1200">WUXGA projector · 1920 × 1200</option><option value="1920x1080">HD draft · 1920 × 1080</option><option value="960x540">Small draft · 960 × 540</option></select></label><label className="stacked-label">Frame rate<select aria-label="Export frame rate" value={exportRate} disabled={exporting} onChange={e => { const [num, den] = e.target.value.split('/').map(Number); setExportRate(e.target.value); edit(p => ({ ...p, fps: { num, den } })); }}>{!rates.includes(exportRate) && <option value={exportRate}>Current · {(exportNum / exportDen).toFixed(3)} FPS</option>}{[['24/1', '24'], ['25/1', '25'], ['30/1', '30'], ['50/1', '50'], ['60/1', '60'], ['30000/1001', '29.97'], ['60000/1001', '59.94']].map(([v, label]) => <option key={v} value={v}>{label} FPS</option>)}</select></label></div>
      <label className="stacked-label">Delivery format<select aria-label="Delivery format" value={format} disabled={exporting} onChange={e => setFormat(e.target.value as ExportFormat)}><optgroup label="Mastering"><option value="prores4444">ProRes 4444 (.mov)</option><option value="prores422">ProRes 422 HQ (.mov)</option><option value="png">PNG sequence (16-bit)</option></optgroup><optgroup label="Projection playback (GPU decode)"><option value="hapq" disabled={status?.hap === false}>HAP Q (.mov) · best quality</option><option value="hap" disabled={status?.hap === false}>HAP (.mov) · smallest</option><option value="hapalpha" disabled={status?.hap === false}>HAP Alpha (.mov) · transparent</option></optgroup></select></label>
      <label className="stacked-label">Anti-aliasing<select aria-label="Supersampling" value={supersample} disabled={exporting} onChange={e => setSupersample(Number(e.target.value) as Supersample)}><option value={1}>Off · fastest</option><option value={2}>2× supersampling · final delivery</option><option value={3}>3× supersampling · finest lines (HD and below)</option></select></label>
      <div className="export-alpha"><label className="checkbox-row"><input type="checkbox" disabled={exporting || !alphaOptional} checked={exportTransparent} onChange={e => setExportAlpha(e.target.checked)} />Transparent output</label><span>{exportSeconds.toFixed(3).replace(/\.?0+$/, '')}s · {exportFrames} frames · {project.layers.length} {project.layers.length === 1 ? 'layer' : 'layers'}</span></div>
      <label className="stacked-label">Destination<div className="destination"><input aria-label="Export destination" value={outputDir} disabled={exporting} onChange={e => setOutputDir(e.target.value)} placeholder="Choose a local folder" /><button className="icon-button" disabled={exporting || !window.studio} onClick={async () => { const dir = await window.studio?.chooseExportDirectory(); if (dir) setOutputDir(dir); }} title="Choose export folder"><Icon name="folder" size={18} /></button></div></label>
      {(!window.studio || (status && (!status.ffmpeg || !status.ffprobe))) && <p className="export-unavailable">{window.studio ? 'Export engine unavailable. Restart the app and try again.' : 'Open the desktop app to export movies and sequences. You can save a PNG here.'}</p>}
      <div className="export-note"><Icon name="info" size={17} /><p>Completed frames stay on disk so you can resume a stopped export.{hasLinks && ' Sound links play live only: linked settings export as set.'}</p></div>
      {progress && <div className="export-progress"><div><strong>{progress.status === 'complete' ? 'Export complete' : ['failed', 'cancelled', 'interrupted'].includes(progress.status) ? 'Export stopped' : progress.status === 'rendering' ? 'Rendering frames' : progress.status === 'verifying' ? 'Verifying output' : 'Encoding movie'}</strong><span>{progress.rendered} / {progress.total}</span></div><progress aria-label="Export progress" max={progress.total} value={progress.rendered} /><p>{progress.message ?? progress.error}</p>{progress.seam && <p className={`seam-report ${progress.seam.status}`} role={progress.seam.status === 'seam' ? 'alert' : undefined}>{progress.seam.summary}</p>}{progress.edges && <p className={`seam-report ${progress.edges.status}`} role={progress.edges.status === 'seam' ? 'alert' : undefined}>{progress.edges.summary}</p>}{progress.outputPath && <button className="wide-button" onClick={() => void window.studio?.revealPath(progress.outputPath!)}>Show exported media <span>↗</span></button>}</div>}
      <div className="export-actions"><button className="secondary-button" disabled={exporting || stillBusy} onClick={() => void still()}><Icon name="image" size={16} />{stillBusy ? 'Rendering still…' : 'Save PNG still'}</button>{exporting ? <button className="secondary-button danger" onClick={async () => { cancel.current = true; try { if (activeJob.current) await window.studio?.cancelExport(activeJob.current); } catch (e) { reportError(String(e)); } }}>Stop safely</button> : <button className="primary-button" onClick={() => void startExport()} disabled={stillBusy || !window.studio || !status || !status.ffmpeg || !status.ffprobe}><Icon name="download" size={16} />{isEvolving(project)?'Render clip':'Render loop'}</button>}</div>
      {jobs.some(j => ['interrupted', 'cancelled', 'failed'].includes(j.status)) && <div className="recoverable-jobs"><h3>Recoverable jobs</h3>{jobs.filter(j => ['interrupted', 'cancelled', 'failed'].includes(j.status)).slice(0, 3).map(job => <div key={job.id}><span>{job.request.project.name}<small>{job.completedFrames.length}/{job.totalFrames} frames · {job.status}</small></span><button disabled={exporting} onClick={async () => { try { const resumed = await window.studio!.resumeExport(job.id); await runJob(resumed); } catch (e) { reportError(String(e)); } }}>Resume <Icon name="arrow" size={13} /></button></div>)}</div>}
    </section></ExportDialog>}
  </div></CommandProvider>;
}

function slug(name: string) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'composition'; }
function download(bytes: Uint8Array, name: string, type: string) { const buffer = new Uint8Array(bytes).buffer; const url = URL.createObjectURL(new Blob([buffer], { type })); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
