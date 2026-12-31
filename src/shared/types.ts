import type { InstrumentKind } from '../core/instruments';
import type { Link } from '../react/links';
import type { LiveSettings } from '../live/settings';
import type { SourceState } from '../live/source';
import type { PeopleStatus } from '../live/MaskProvider';
import type { MapMessage } from '../map/messages';
export type LayerKind = 'surface' | 'sculpture' | 'fractal' | 'oil' | 'liquid' | 'scope' | 'super8' | 'graphic' | 'orbital' | 'image' | 'smokecloud' | 'meridian' | 'morphogen' | 'kaleidoscope' | InstrumentKind;
export type BlendMode = 'normal' | 'screen' | 'multiply' | 'add' | 'source';
export type ModulationKind = 'sine' | 'pulse' | 'noise' | 'keyframes';
export interface KeyPoint { time: number; value: number }
export interface Modulation {
  range?: { min: number; max: number };
  kind: ModulationKind;
  cycles: number;
  phase: number;
  amount: number;
  points: KeyPoint[];
}
export interface LayerMask {
  kind: 'none' | 'circle' | 'rectangle' | 'image';
  softness: number;
  invert: boolean;
  size: number;
  dataUrl?: string;
}
export interface Layer {
  surface?: { source: 'polygon' | 'mask'; role: 'obstacle' | 'emitter' | 'edge'; influence: number; clipMask?:boolean; points: { x: number; y: number }[] };
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  opacity: number;
  blend: BlendMode;
  transform: { x: number; y: number; scale: number; rotation: number };
  mask: LayerMask;
  params: Record<string, number>;
  palette: string[];
  image?: { name: string; dataUrl: string; width: number; height: number; fit: 'contain' | 'cover' };
  modulations: Record<string, Modulation>;
  /** Meridian only: group locks, the two morph captures, the morph position and the optional mark. */
  meridian?: MeridianLayerState;
  /** Parameters pinned to the macro bar, and the four snapshots of their values. Absent when nothing is pinned. */
  macros?: LayerMacros;
  /** Sound, the beat or MIDI moving this layer's settings: `target` is a setting's key, or `opacity`, `transform.x` and so on. Absent when nothing is linked. */
  links?: Link[];
  /** The effects added to this layer, by id, and what each one's switch puts back. The picture never depends on it. Absent when none were added. */
  rack?: Record<string, RackEntry>;
  /** The order of its effects, by id, when it is not the usual one (core/effect-order). Moving one never restarts the layer. */
  order?: string[];
  /** The settings its look gave another value than the instrument starts with: what they go back to. The picture never depends on it. Absent without a look. */
  usual?: Record<string, number>;
  /** While it plays only, never saved: how far each device's phase is moved from the loop's by the clock it is on (core/clocks.ts). */
  clocks?: Record<string, number>;
}
export interface RackEntry {
  /** The amounts and the motion the switch took away, for it to put back. Absent until it is first switched off. */
  amounts?: Record<string, number>;
  motion?: Record<string, Modulation>;
  /** Where the effect's dials stood when A to D were stored. */
  snapshots?: Partial<Record<MacroSlot, Record<string, number>>>;
}
export type MacroSlot = 'A' | 'B' | 'C' | 'D';
export interface LayerMacros {
  /** Keys of this layer's parameter definitions, at most 16, no duplicates. */
  pins: string[];
  snapshots?: Partial<Record<MacroSlot, Record<string, number>>>;
}
export interface MeridianLayerState {
  locks: string[];
  morphA?: Record<string, number>;
  morphB?: Record<string, number>;
  /** Where the look sits between A (0) and B (1). */
  morphAmount?: number;
  mark?: { dataUrl: string; width: number; height: number };
}
export interface Project {
  schemaVersion: 1 | 2;
  id: string;
  name: string;
  seed: number;
  duration: number;
  fps: { num: number; den: number };
  width: number;
  height: number;
  background: string;
  transparent: boolean;
  /** Final highlight handling. Absent means 'soft' (neutral roll-off), the original behaviour. */
  highlights?: 'soft' | 'exact';
  /** Tile edges across the frame. Absent means off. */
  tileEdges?: boolean;
  layers: Layer[];
}
export interface ParameterDefinition {
  preparation?: boolean;
  advanced?: boolean;
  description?: string;
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Meridian: the panel group this belongs to. */
  group?: string;
  /** Meridian: takes effect at the next phrase, not at once. */
  structural?: boolean;
  /** Meridian: a button that acts on its rising edge. */
  momentary?: boolean;
  section: 'Shape' | 'Motion' | 'Material' | 'Camera';
}
export interface Preset {
  id: string;
  name: string;
  description: string;
  kind: Exclude<LayerKind, 'image'>;
  palette: string[];
  params: Record<string, number>;
}
export type ExportFormat = 'prores4444' | 'prores422' | 'png' | 'hap' | 'hapq' | 'hapalpha';
export type Supersample = 1 | 2 | 3;
export interface ExportRequest {
  project: Project;
  format: ExportFormat;
  outputDir?: string;
  width: number;
  height: number;
  fps: { num: number; den: number };
  frameCount: number;
  transparent: boolean;
  background: string;
  /** Render at this integer multiple of the delivery size, then filter down. Absent in older jobs (1×). */
  supersample?: Supersample;
}
export interface ExportJob {
  id: string;
  status: 'rendering' | 'encoding' | 'verifying' | 'complete' | 'cancelled' | 'failed' | 'interrupted';
  request: ExportRequest;
  completedFrames: number[];
  totalFrames: number;
  directory: string;
  outputPath?: string;
  error?: string;
  createdAt: string;
  seam?: SeamCheck;
  /** Only for projects with tile edges on. */
  edges?: EdgeCheck;
}
export interface SeamMeasure { seam: number; typical: number; ratio: number; visible: boolean }
export type SeamCheck = { summary: string } & (
  | { status: 'clean' | 'seam'; jump: SeamMeasure; hitch: SeamMeasure }
  | { status: 'skipped' }
  | { status: 'error'; message: string });
export type EdgeCheck = { summary: string } & (
  | { status: 'clean' | 'seam'; horizontal: SeamMeasure; vertical: SeamMeasure }
  | { status: 'error'; message: string });
export interface ExportProgress {
  jobId: string;
  status: ExportJob['status'];
  rendered: number;
  total: number;
  encoded?: number;
  message?: string;
  outputPath?: string;
  error?: string;
  seam?: SeamCheck;
  edges?: EdgeCheck;
}
export interface StudioStatus {
  version: string;
  platform: string;
  ffmpeg: boolean;
  ffprobe: boolean;
  hap?: boolean;
  defaultExportDir: string;
}
export interface StudioBridge {
  getStatus(): Promise<StudioStatus>;
  loadDraftRecovery(): Promise<unknown>;
  saveDraftRecovery(value: import('../ui/studio-edit').DraftRecovery | null): Promise<void>;
  loadAutosave(): Promise<Project | null>;
  saveAutosave(project: Project): Promise<void>;
  /** Saves to the file last opened or saved; asks for a file when there is none or saveAs is true. */
  /** `filePath`: the file the window shows this project came from; ⌘S writes in place only when it is the app's own record of it. */
  saveProject(project: Project, saveAs?: boolean, filePath?: string): Promise<{ canceled: boolean; path?: string }>;
  /** A new project has no file: the next save asks where to put it. */
  forgetProjectPath(): Promise<void>;
  openProject(): Promise<{ canceled: boolean; project?: Project; path?: string }>;
  /** The window took the project openProject returned (its id): ⌘S may save it in place from now on. */
  adoptProjectPath(id: string): Promise<boolean>;
  chooseExportDirectory(): Promise<string | null>;
  saveStill(bytes: Uint8Array, suggestedName: string): Promise<{ canceled: boolean; path?: string }>;
  beginExport(request: ExportRequest): Promise<ExportJob>;
  writeFrame(jobId: string, frameIndex: number, bytes: Uint8Array): Promise<void>;
  finishExport(jobId: string): Promise<ExportJob>;
  cancelExport(jobId: string): Promise<void>;
  listJobs(): Promise<ExportJob[]>;
  resumeExport(jobId: string): Promise<ExportJob>;
  revealPath(path: string): Promise<void>;
  onBeforeClose(callback: () => Promise<void>): () => void;
  onExportProgress(callback: (progress: ExportProgress) => void): () => void;
  live: LiveBridge;
  depth: DepthBridge;
  map: MapBridge;
  mix: MixBridge;
  /** Installation mode: absent in older builds. */
  installation?: InstallationBridge;
  /** The application menu, built from the command list. */
  menu?: MenuBridge;
}
export interface MenuBridge {
  set(model: { label: string; items: { id: string; title: string; accelerator?: string; enabled?: boolean }[] }[]): void;
  /** A menu click: the command's id. */
  onCommand(callback: (id: string) => void): () => void;
}
/** What a projector window tells the studio: only that B was pressed on it. */
export type OutputToStudio = { type: 'blackout-toggle' };
/** Blackout and the Output guard as the app last sent them to an open output, told to a studio page that reloaded. */
export interface OutputHeld { blackout: boolean; flashGuard: boolean }

/** Sent from the studio window to the artwork window. */
export type LiveMessage = { type: 'settings'; settings: LiveSettings } | { type: 'blackout'; on: boolean } | { type: 'master'; level: number } | { type: 'flashGuard'; on: boolean } | { type: 'glide'; glide: import('../core/glide').Glide } | { type: 'clear' } | { type: 'retry' } | { type: 'captureRoom' } | { type: 'findWall' } | { type: 'signals'; signals: Record<string, number> } | { type: 'installation'; autopilot: boolean; everyBeats: number };
/** What the artwork window reports: its camera, and person finding when the look uses it. */
export type LiveReport = SourceState & { people?: PeopleStatus; roomCaptured?: boolean; /** Reverse: what the last search for the wall found, sent once. */ wall?: import('../live/wall-find').WallResult; /** Refreshes missed in the last second, and whether the flash limiter dimmed the picture in it. */ dropped?: number; dimmed?: boolean; /** Meridian Live: words and counts, never a picture. */ meridian?: { status: string; bodies: number; limiterOn: boolean; limiterError: string | null; qualityReduced?: boolean } };
/** Installation mode's saved settings, as the main process validates them. */
export interface InstallationSettings { on: boolean; surface: 'map' | 'live'; autopilot: boolean; everyBeats: number; display: number | null }
export interface InstallationBridge {
  get(): Promise<{ settings: InstallationSettings; running: boolean }>;
  set(settings: InstallationSettings): Promise<{ settings: InstallationSettings; running: boolean }>;
  /** Records one fault string. Resolves false if it was not plain text. */
  log(text: string): Promise<boolean>;
}
/** How near everything in the camera's picture is: see electron/depth.cjs. */
export interface DepthBridge {
  /** Gets the helper ready before the first picture. */
  warm(): void;
  /** 364 × 210 RGBA. */
  send(id: number, rgba: Uint8Array): void;
  /** Float16 values, row 0 at the top. Bigger is nearer. */
  onFound(callback: (id: number, depth: Uint8Array, ms: number) => void): () => void;
  /** The picture sent will not be answered. `final`: nor will any other. */
  onLost(callback: (final: boolean) => void): () => void;
}
export interface LiveBridge {
  /** The saved settings as stored, or null. Pass the result through validateLiveSettings. */
  loadSettings(): Promise<unknown>;
  saveSettings(settings: LiveSettings): Promise<void>;
  cameraAccess(): Promise<'granted' | 'refused'>;
  microphoneAccess(): Promise<'granted' | 'refused'>;
  /** Lets the page ask for what this Mac is playing, without a click. */
  computerSound(): Promise<void>;
  displays(): Promise<{ id: number; label: string; primary: boolean }[]>;
  openOutput(displayId: number): Promise<void>;
  closeOutput(): Promise<void>;
  send(message: LiveMessage): void;
  onMessage(callback: (message: LiveMessage) => void): () => void;
  /** True once the artwork window is ready to receive settings; false when it closes. With `held` when this page has reloaded: the state the window has. */
  onOutputChanged(callback: (open: boolean, held?: OutputHeld) => void): () => void;
  /** Called by the artwork window when it can receive messages. */
  ready(): void;
  /** Called by the artwork window: B was pressed there, so the studio toggles Blackout. */
  toStudio(message: OutputToStudio): void;
  /** The studio hears what the artwork window relays (B pressed there). */
  onOutputMessage(callback: (message: OutputToStudio) => void): () => void;
  /** The artwork window reports its camera, so the operator sees a lost camera during a show. */
  sendState(state: LiveReport): void;
  onState(callback: (state: LiveReport) => void): () => void;
  /** A display was connected, removed or changed. */
  onDisplaysChanged(callback: () => void): () => void;
  /** A small picture of the artwork and its frame rate, for the operator. */
  sendPreview(jpeg: ArrayBuffer, fps: number): void;
  onPreview(callback: (jpeg: ArrayBuffer, fps: number) => void): () => void;
}

/** Where the mixer's hands stand and how they are taken: sent on every move of a fader. */
export interface MixPlay { hands: import('../mix/mix').Hands; style: import('../mix/mix').BlendStyle; follow: boolean }
/** Sent from the studio window to the mix window. A deck goes over only when it changes, with where the hands are on it, so both change in one frame. */
export type MixMessage = { type: 'deck'; side: 0 | 1; project: Project | null; hands: import('../mix/mix').Hands } | { type: 'effects'; project: Project; hands: import('../mix/mix').Hands } | ({ type: 'play' } & MixPlay) | { type: 'phases'; phases: [number, number] } | { type: 'quality'; height: number }
  | { type: 'signals'; signals: import('../react/signals').Signals } | { type: 'blackout'; on: boolean } | { type: 'master'; level: number } | { type: 'flashGuard'; on: boolean } | { type: 'glide'; glide: import('../core/glide').Glide };
/** What the mix window reports once a second and when a deck changes. */
export interface MixReport { failed: [string | null, string | null]; phases: [number, number]; dropped: number; dimmed: boolean }
export interface MixBridge {
  /** The saved set as parsed JSON, null when there is none, { damaged: true } when it cannot be read. */
  load(): Promise<unknown>;
  save(text: string): Promise<void>;
  /** Copies a set the page could not read beside itself, before it is saved over. */
  keepDamaged(): Promise<boolean>;
  displays(): Promise<{ id: number; label: string; primary: boolean }[]>;
  openOutput(displayId: number): Promise<void>;
  closeOutput(): Promise<void>;
  send(message: MixMessage): void;
  onMessage(callback: (message: MixMessage) => void): () => void;
  /** As Camera's, with where the hands stood too: the page that reloaded picks the mix up there. */
  onOutputChanged(callback: (open: boolean, held?: OutputHeld & { play: MixPlay | null }) => void): () => void;
  ready(): void;
  toStudio(message: OutputToStudio): void;
  onOutputMessage(callback: (message: OutputToStudio) => void): () => void;
  sendState(state: MixReport): void;
  onState(callback: (state: MixReport) => void): () => void;
  onDisplaysChanged(callback: () => void): () => void;
  /** The mix and both decks in one small picture, laid out as SHEET in src/mix/mix.ts. */
  sendPreview(jpeg: ArrayBuffer, fps: number): void;
  onPreview(callback: (jpeg: ArrayBuffer, fps: number) => void): () => void;
}

export interface MapBridge {
  /** The saved working show as parsed JSON (the .previous one when the last save cannot be parsed), or null; { damaged: true, kept } when neither can be read. */
  loadAutosave(): Promise<unknown>;
  saveAutosave(text: string): Promise<void>;
  /** Copies the autosave the page could not read to a new map-autosave.formshow.damaged-<time> file. False when there is none. */
  keepDamaged(): Promise<boolean>;
  /** The chosen show file as parsed JSON; null when cancelled; { damaged: true } when the file cannot be read. */
  openShow(): Promise<unknown>;
  /** Stage 6: a video file picked by Greg (Video… or Find…), which the projector may then play. */
  chooseVideo(): Promise<{ path: string; name: string } | null>;
  findVideo(name: string): Promise<{ path: string; name: string } | null>;
  /** The file written, or null when the person cancelled. */
  saveShow(text: string, saveAs: boolean): Promise<string | null>;
  /** The show file last opened or saved, or null. */
  showPath(): Promise<string | null>;
  displays(): Promise<{ id: number; label: string; primary: boolean }[]>;
  openOutput(displayId: number): Promise<void>;
  closeOutput(): Promise<void>;
  /** Whether a show runs or holds the wall: only then does the app reopen it when an unplugged projector comes back. */
  keepWall(on: boolean): Promise<void>;
  send(message: MapMessage): void;
  onMessage(callback: (message: unknown) => void): () => void;
  /** True once the output window is ready to receive the show; false when it closes. With `held` when this page has reloaded: the state the wall has. */
  onOutputChanged(callback: (open: boolean, held?: OutputHeld) => void): () => void;
  onDisplaysChanged(callback: () => void): () => void;
  /** Called by the output window when it can receive messages. */
  ready(): void;
  /** Called by the output window: B was pressed there, so the studio toggles Blackout. */
  toStudio(message: OutputToStudio): void;
  /** The studio hears what the output window relays (B pressed there). */
  onOutputMessage(callback: (message: OutputToStudio) => void): () => void;
  /** Called by the output window: a small JPEG of what the wall shows. */
  /** True only in the scripted checks' own test window. */
  readonly checks?: boolean;
  sendPreview(jpeg: ArrayBuffer): void;
  /** The wall's picture, about ten times a second while it changes. */
  onPreview(callback: (jpeg: ArrayBuffer) => void): () => void;
  /** Called by the output window once a second: frame rate, governor level, failing sources. */
  sendState(state: import('../map/compositor').CompositorStats): void;
  onState(callback: (state: import('../map/compositor').CompositorStats) => void): () => void;
}
