/**
 * Live settings: everything the operator can change. Stored in their own file,
 * never in a project. validateLiveSettings repairs a damaged or outdated file
 * field by field, so Live always starts.
 */
import { AFTERIMAGE, ELECTRIC, HOT_SIGNAL, NEON_STRATA } from '../core/palettes';
import type { Link } from '../react/links';
import { isBodySignal } from '../react/signals';
import { readLiveLink, MAX_LIVE_LINKS } from './modulate';
import { validateReliefPalette, type ReliefPaletteName } from './relief-palettes';
import { defaultMorphParams, validateMorphParams, type MorphParams } from '../morphogen/params';
import { MORPH_LOOKS } from '../morphogen/looks';
import { LIVE_PARAMETERS, type LiveKey } from '../meridian/interactions';
import { MERIDIAN_DEFAULTS, MERIDIAN_PARAMETERS } from '../meridian/parameters';
import { MERIDIAN_LOOKS, type MeridianLook } from '../meridian/presets';
import { SEED_SCHEME } from '../meridian/schemes';
import { isWall, type WallCorners } from './wall';
import { defaultEffects, readEffects, type LiveEffects } from './effects';
import { defaultLibrary, isLibrary, libraryLook, readLibrary, type AllLibrarySettings } from './library';

/** The part of the camera view that paints. 0..1, origin bottom-left. */
export interface Box { left: number; right: number; bottom: number; top: number }
export type PaintKey = 'response' | 'strokeLength' | 'bristle' | 'spread' | 'fadeSeconds' | 'colourChange' | 'ground';
export interface LiveControl<K extends string = PaintKey> { key: K; label: string; min: number; max: number; step: number; default: number; group?: string; description?: string }
export const LOOK_LABELS = { paint: 'Paint', smoke: 'Smoke', relief: 'Relief', signal: 'Signal Melt', morphogen: 'Morphogen', meridian: 'Meridian', kaleidoscope: 'Kaleidoscope', strata: 'Strata', bender: 'Air Bender',
  shadows: 'Shadows', dust: 'Dust', slices: 'Time Slice', garden: 'Garden', strings: 'Strings', pool: 'Pool',
  feed: 'Live feed', statue: 'Statue', sheets: 'Sheets', pins: 'Pins', orbit: 'Orbit', scan: 'Scan',
  corridor: 'Corridor', voxels: 'Voxels', heat: 'Heat', net: 'Net' } as const;
export type LookKind = keyof typeof LOOK_LABELS;
export type ReliefKey = 'depth' | 'reach' | 'settle' | 'lightAngle' | 'edgeLight';
export const RELIEF_CONTROLS: LiveControl<ReliefKey>[] = [
  { key: 'depth', label: 'Depth', min: 0, max: 1.25, step: .01, default: 1 },
  { key: 'reach', label: 'Reach', min: 0, max: 1, step: .01, default: .6 },
  { key: 'settle', label: 'Settle', min: .25, max: 3, step: .05, default: 1 },
  { key: 'lightAngle', label: 'Light angle', min: -90, max: 90, step: 1, default: 0 },
  { key: 'edgeLight', label: 'Edge light', min: 0, max: 1, step: .01, default: 0 },
];
export const RELIEF_SURFACES = { blades: 'Blades', scales: 'Hex scales', weave: 'Woven ribbons' } as const;
export const RELIEF_SIZES = { fine: 'Fine', extraFine: 'Extra fine', micro: 'Micro', nano: 'Nano' } as const;
export const RELIEF_MOTIONS = { sweep: 'Directional sweep', ripple: 'Ripple tank', latch: 'Flip and hold', ricochet: 'Ricochet' } as const;
export const RELIEF_FINISHES = { silver: 'Brushed silver', brass: 'Hammered brass', pearl: 'Pearlescent ceramic', foil: 'Dichroic foil' } as const;
export type ReliefSettings = Record<ReliefKey, number> & {
  surface: keyof typeof RELIEF_SURFACES;
  size: keyof typeof RELIEF_SIZES;
  motion: keyof typeof RELIEF_MOTIONS;
  finish: keyof typeof RELIEF_FINISHES;
};

export const RELIEF_PRESETS: { name: string; settings: ReliefSettings }[] = [
  { name: 'Silver tide', settings: { surface: 'blades', size: 'fine', motion: 'sweep', finish: 'silver', depth: 1, reach: .6, settle: 1, lightAngle: 0, edgeLight: 0 } },
  { name: 'Chrome volley', settings: { surface: 'scales', size: 'nano', motion: 'ricochet', finish: 'silver', depth: .92, reach: .8, settle: 1.65, lightAngle: -38, edgeLight: .48 } },
  { name: 'Dragon skin', settings: { surface: 'scales', size: 'extraFine', motion: 'sweep', finish: 'foil', depth: 1.18, reach: .75, settle: 1.3, lightAngle: -20, edgeLight: .68 } },
  { name: 'Porcelain pool', settings: { surface: 'scales', size: 'fine', motion: 'ripple', finish: 'pearl', depth: .95, reach: .87, settle: 2.2, lightAngle: 32, edgeLight: .27 } },
  { name: 'Gold brocade', settings: { surface: 'weave', size: 'fine', motion: 'sweep', finish: 'brass', depth: 1.1, reach: .72, settle: 1.45, lightAngle: 25, edgeLight: .32 } },
  { name: 'Signal shutters', settings: { surface: 'scales', size: 'extraFine', motion: 'latch', finish: 'brass', depth: 1.05, reach: .40, settle: .75, lightAngle: -28, edgeLight: .92 } },
  { name: 'Aurora silk', settings: { surface: 'weave', size: 'fine', motion: 'ripple', finish: 'foil', depth: 1, reach: .67, settle: 1.85, lightAngle: -42, edgeLight: .66 } },
];

export type SignalKey = 'ink' | 'poseBreak' | 'poseGrow' | 'poseCount' | 'poseFill' | 'poseEcho' | 'poseSpacing' | 'chargeSeconds' | 'release' | 'halo' | 'vividness' | 'contours' | 'echoSpread' | 'colourChange' | 'maskThreshold' | 'maskSoftness' | 'shift' | 'relief' | 'focus' | 'chroma' | 'memorySeconds' | 'blockSize' | 'tear' | 'response' | 'mix';
export type StrataLiveKey = 'density' | 'width' | 'fill' | 'shade' | 'glow' | 'spread' | 'flow' | 'colourFlow' | 'push' | 'movement' | 'pivot' | 'angle' | 'centreX' | 'centreY' | 'carry' | 'body' | 'steady' | 'black' | 'dots';
export type SmokeKey = 'density' | 'emit' | 'smoulder' | 'response' | 'rise' | 'swirl' | 'lifeSeconds' | 'colourChange' | 'vividness';
export type BenderKey = 'glow' | 'smoke' | 'throw' | 'smoulder' | 'rise' | 'swirl' | 'lifeSeconds' | 'room';
/** Meridian Live: the Studio's macros it shares, the moves, the interaction mix and how people are read. */
export const MERIDIAN_LIVE_MACROS = ['macroDensity', 'macroTension', 'macroOrder', 'macroSpeed', 'macroWeight', 'macroHeat', 'macroScale', 'scoreEvolution'] as const;
export const MERIDIAN_LIVE_MOVES = ['moveNext', 'moveHold', 'moveDrop', 'moveCollapse', 'moveBurst'] as const;
export type MeridianLiveKey = LiveKey | typeof MERIDIAN_LIVE_MACROS[number] | typeof MERIDIAN_LIVE_MOVES[number] | 'colourPalette' | 'liveMusic';
const studioControl = (key: string, group: string): LiveControl<MeridianLiveKey> => {
  const d = MERIDIAN_PARAMETERS.find(item => item.key === key)!;
  return { key: key as MeridianLiveKey, label: d.label, min: d.min, max: d.max, step: d.step, default: d.default, group, description: d.description };
};
export const MERIDIAN_LIVE_CONTROLS: LiveControl<MeridianLiveKey>[] = [
  ...MERIDIAN_LIVE_MACROS.map(key => studioControl(key, 'Macros')),
  studioControl('colourPalette', 'Macros'),
  ...LIVE_PARAMETERS.map(p => ({ key: p.key, label: p.label, min: p.min, max: p.max, step: p.step, default: p.default, group: p.group, description: p.description })),
  { key: 'liveMusic', label: 'Follow the music', min: 0, max: 1, step: 1, default: 1, group: 'Music', description: 'On, the beat and the sound reach Meridian through Sound & MIDI.' },
  ...MERIDIAN_LIVE_MOVES.map(key => studioControl(key, 'Moves')),
];
/** Whole numbers: rounded when loaded. */
const MERIDIAN_WHOLE: readonly string[] = ['liveMaxBodies', 'colourPalette', 'liveMusic'];
export type MeridianLiveSettings = Record<MeridianLiveKey, number> & { palette: string[]; seed: number; preset: string | null };
/** The Studio looks Live can start from: Evolve only, the slow living structure. */
export const MERIDIAN_LIVE_LOOKS: readonly MeridianLook[] = MERIDIAN_LOOKS.filter(look => look.params.scoreStyle === 2);
const MERIDIAN_START = MERIDIAN_LIVE_LOOKS[0];
const MAX_SEED = 4294967295;

/** Where people are found. ignoreStillSeconds null means Off. */
export interface PeopleSettings { ignoreStillSeconds: number | null; useEmptyRoom: boolean }
export interface MorphogenCue { look: number; cue: number; seconds: number; hold: boolean; mutate: number; undo: number; scramble: number }
const defaultMorphogenCue = (): MorphogenCue => ({ look: 0, cue: 0, seconds: 4, hold: false, mutate: 0, undo: 0, scramble: 0 });
function validateMorphogenCue(value: unknown): MorphogenCue {
  const v = record(value), d = defaultMorphogenCue(), count = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0;
  return { look: typeof v.look === 'number' && Number.isInteger(v.look) && v.look >= 0 && v.look < MORPH_LOOKS.length ? v.look : d.look, cue: count(v.cue),
    seconds: typeof v.seconds === 'number' && Number.isFinite(v.seconds) && v.seconds >= 0 && v.seconds <= 64 ? v.seconds : d.seconds, hold: v.hold === true, mutate: count(v.mutate), undo: count(v.undo), scramble: count(v.scramble) };
}

export interface LiveSettings extends AllLibrarySettings {
  version: 1;
  source: { kind: 'camera' | 'file' | 'test'; deviceId: string | null };
  /** What sound, the beat, tempo and MIDI drive here (stage 5). */
  links: Link[];
  /** Effects over the look on screen. */
  effects: LiveEffects;
  mirror: boolean;
  /** People stand in front of the projection: it grows out of them and stays off them. `gap` is the dark margin round them in picture
   * heights; `wall` is where the camera sees the projection (null: it fills the view). */
  reverse: { on: boolean; gap: number; wall: WallCorners | null };
  box: Box;
  sensitivity: number;
  noiseFloor: number;
  /** Electron display id for the artwork window. */
  display: number | null;
  quality: 720 | 1080;
  paint: Record<PaintKey, number>;
  /** Paint's palette. Smoke keeps its own in `smoke.palette`. */
  palette: string[];
  look: LookKind;
  relief: ReliefSettings;
  reliefPresence: boolean;
  reliefPalette: ReliefPaletteName;
  /** forever: smoke never fades, and stays in the picture. */
  smoke: Record<SmokeKey, number> & { palette: string[]; forever: boolean };
  signal: Record<SignalKey, number> & { hold: boolean; removeBackground: boolean; keepStill: boolean; palette: string[] };
  /** shape: 0 Across, 1 Rays. safety indexes RING_TIERS. */
  strata: Record<StrataLiveKey, number> & { shape: number; safety: number; removeBackground: boolean; palette: string[] };
  bender: Record<BenderKey, number> & { colours: BenderColours };
  morphogen: MorphParams;
  /** Performance moves. Each counter fires its move once when it rises, so a move reaches whichever window draws the look. */
  morphogenCue: MorphogenCue;
  /** Meridian Live. `preset` is the Studio look it started from, whose other values it keeps. */
  meridian: MeridianLiveSettings;
  /** group indexes SYMMETRY_GROUPS. spin is turns, and zoom is steps, per 8 seconds. */
  kaleidoscope: { group: number; sectors: number; cell: number; spiral: boolean; spin: number; zoom: number };
  people: PeopleSettings;
}

export const KALEIDOSCOPE_LIVE = {
  group: { min: 0, max: 4, default: 0 },
  sectors: { min: 3, max: 24, default: 6 },
  cell: { min: .1, max: 4, default: 1 },
  spin: { min: -1, max: 1, default: .1 },
  zoom: { min: -4, max: 4, default: 1 },
};
export const KALEIDOSCOPE_CONTROLS: LiveControl<'sectors' | 'cell' | 'spin' | 'zoom'>[] = [
  { key: 'sectors', label: 'Mirrors', ...KALEIDOSCOPE_LIVE.sectors, step: 1 },
  { key: 'cell', label: 'Repeat size', ...KALEIDOSCOPE_LIVE.cell, step: .01 },
  { key: 'spin', label: 'Spin', ...KALEIDOSCOPE_LIVE.spin, step: .01 },
  { key: 'zoom', label: 'Zoom', ...KALEIDOSCOPE_LIVE.zoom, step: .05 },
];

export const PAINT_CONTROLS: LiveControl[] = [
  { key: 'response', label: 'Movement response', min: 0, max: 3, step: .01, default: 1 },
  { key: 'strokeLength', label: 'Stroke length', min: 0, max: 1, step: .01, default: .5 },
  { key: 'bristle', label: 'Bristle', min: 0, max: 1, step: .01, default: .6 },
  { key: 'spread', label: 'Spread', min: 0, max: 1, step: .01, default: .35 },
  { key: 'fadeSeconds', label: 'Fade time', min: 2, max: 120, step: 1, default: 30 },
  { key: 'colourChange', label: 'Colour change', min: 0, max: 1, step: .01, default: .3 },
  { key: 'ground', label: 'Ground', min: 0, max: 1, step: 1, default: 0 },
];
export const SMOKE_CONTROLS: LiveControl<SmokeKey>[] = [
  { key: 'density', label: 'Density', min: 0, max: 1, step: .01, default: .6 },
  { key: 'emit', label: 'Emit', min: 0, max: 1, step: .01, default: .6 },
  { key: 'smoulder', label: 'Smoulder', min: 0, max: 1, step: .01, default: .5 },
  { key: 'response', label: 'Movement response', min: 0, max: 3, step: .01, default: 1 },
  { key: 'rise', label: 'Rise', min: 0, max: 1, step: .01, default: .4 },
  /** Saved as swirl; 0 is calm, flowing ribbons, 1 is wild curls. */
  { key: 'swirl', label: 'Calm ↔ Wild', min: 0, max: 1, step: .01, default: .35 },
  { key: 'lifeSeconds', label: 'Smoke life', min: 1, max: 12, step: .5, default: 6 },
  { key: 'colourChange', label: 'Colour change', min: 0, max: 1, step: .01, default: .3 },
  { key: 'vividness', label: 'Vividness', min: 0, max: 1, step: .01, default: .8 },
];
export const BENDER_CONTROLS: LiveControl<BenderKey>[] = [
  { key: 'glow', label: 'Body glow', min: 0, max: 1.5, step: .01, default: .8 },
  { key: 'smoke', label: 'Smoke', min: 0, max: 1, step: .01, default: .7 },
  { key: 'throw', label: 'Throw', min: 0, max: 3, step: .01, default: 2.2 },
  { key: 'smoulder', label: 'Smoulder', min: 0, max: 1, step: .01, default: .15 },
  { key: 'rise', label: 'Rise', min: 0, max: 1, step: .01, default: .3 },
  { key: 'swirl', label: 'Calm ↔ Wild', min: 0, max: 1, step: .01, default: .5 },
  { key: 'lifeSeconds', label: 'Smoke life', min: 1, max: 12, step: .5, default: 7 },
  { key: 'room', label: 'Room lines', min: 0, max: 1, step: .01, default: 0 },
];
/** body: feet to head. smoke: thin to dense. */
export const BENDER_COLOURS = {
  ember: { label: 'Ember & violet', body: ['#ff1f4b', '#ff7a14', '#ffe22e'], smoke: ['#2a10d8', '#8a1cff', '#ff4df0'] },
  ice: { label: 'Ice & blue', body: ['#1450ff', '#22c8ff', '#e6fbff'], smoke: ['#0a1fae', '#1477ff', '#7df0ff'] },
  jade: { label: 'Jade & gold', body: ['#00a86b', '#7dff3a', '#fff6a0'], smoke: ['#8a3500', '#ff8a00', '#ffe066'] },
  rose: { label: 'Rose & teal', body: ['#b0105f', '#ff3d8b', '#ffc4d6'], smoke: ['#00508a', '#00c2b8', '#a0ffe6'] },
  white: { label: 'White & red', body: ['#c9d4e6', '#eef3ff', '#ffffff'], smoke: ['#6a0010', '#ff1a2e', '#ff8a5c'] },
} as const satisfies Record<string, { label: string; body: [string, string, string]; smoke: [string, string, string] }>;
export type BenderColours = keyof typeof BENDER_COLOURS;
/** Starting points: every control except Body glow, Room lines and the colours. */
export const BENDER_STARTS: { label: string; values: Record<Exclude<BenderKey, 'glow' | 'room'>, number> }[] = [
  { label: 'Air', values: { smoke: .7, throw: 2.2, smoulder: .15, rise: .3, swirl: .5, lifeSeconds: 7 } },
  { label: 'Fire', values: { smoke: .9, throw: 1.4, smoulder: .7, rise: 1, swirl: .7, lifeSeconds: 3 } },
  { label: 'Water', values: { smoke: .8, throw: 3, smoulder: 0, rise: 0, swirl: .2, lifeSeconds: 9 } },
];
/** Starting points: each sets every smoke control except colour, Vividness and Emit, so they look clearly different. Smouldering is the default. */
export const SMOKE_STARTS: { id: 'wispy' | 'smouldering' | 'solid'; label: string; values: Record<Exclude<SmokeKey, 'colourChange' | 'emit' | 'vividness'>, number> }[] = [
  { id: 'wispy', label: 'Wispy', values: { density: .25, smoulder: .9, rise: .8, swirl: .45, lifeSeconds: 4, response: 1.5 } },
  { id: 'smouldering', label: 'Smouldering', values: { density: .6, smoulder: .5, rise: .4, swirl: .35, lifeSeconds: 6, response: 1 } },
  { id: 'solid', label: 'Solid', values: { density: 1, smoulder: .1, rise: .15, swirl: .2, lifeSeconds: 10, response: .7 } },
];
/** Strata: the first group is always in view, the rest under Lines and Camera. Flow is lines and turns a second. */
export const STRATA_LIVE_CONTROLS: LiveControl<StrataLiveKey>[] = [
  { key: 'density', label: 'Density', min: 0, max: 1, step: .01, default: .48 },
  { key: 'pivot', label: 'Pivot', min: -1, max: 1, step: .01, default: .1 },
  { key: 'angle', label: 'Angle', min: -180, max: 180, step: 1, default: 90 },
  { key: 'centreX', label: 'Centre X', min: -1, max: 1, step: .01, default: 0 },
  { key: 'centreY', label: 'Centre Y', min: -1, max: 1, step: .01, default: -.6 },
  { key: 'push', label: 'Push', min: 0, max: 1, step: .005, default: 0 },
  { key: 'movement', label: 'Movement', min: 0, max: 1, step: .01, default: .5 },
  { key: 'flow', label: 'Flow', min: -12, max: 12, step: .1, default: 2 },
  { key: 'glow', label: 'Glow', min: 0, max: 1.5, step: .01, default: .55 },
  { key: 'spread', label: 'Colour spread', min: 0, max: 3, step: .01, default: .8, group: 'Lines' },
  { key: 'colourFlow', label: 'Colour flow', min: -1, max: 1, step: .01, default: .08, group: 'Lines' },
  { key: 'width', label: 'Line width', min: .25, max: 12, step: .05, default: 1.5, group: 'Lines' },
  { key: 'fill', label: 'Fill', min: 0, max: 1, step: .01, default: .45, group: 'Lines' },
  { key: 'shade', label: 'Shade', min: 0, max: 1, step: .01, default: .6, group: 'Lines' },
  { key: 'carry', label: 'Carry', min: 0, max: 1, step: .01, default: .05, group: 'Lines' },
  { key: 'dots', label: 'Dots', min: 0, max: 1, step: .01, default: 0, group: 'Lines' },
  { key: 'body', label: 'Body', min: 0, max: 1, step: .01, default: .15, group: 'Camera' },
  { key: 'steady', label: 'Steady', min: 0, max: .6, step: .01, default: .12, group: 'Camera' },
  { key: 'black', label: 'Black level', min: 0, max: .9, step: .01, default: .05, group: 'Camera' },
];
export type StrataStart = { label: string; shape: number; values: Partial<Record<StrataLiveKey, number>> };
/** Starting points: where the lines run and how they are drawn. Palette and the camera controls stay as they are. */
export const STRATA_LIVE_STARTS: StrataStart[] = [
  { label: 'Pillar', shape: 0, values: { angle: 90, pivot: .1, density: .48, width: 1.5, fill: .45, shade: .6, carry: .05, spread: .8, flow: 2, dots: 0 } },
  { label: 'Torch', shape: 1, values: { centreX: 0, centreY: -.6, pivot: -.5, density: .52, width: 1.5, fill: .5, shade: .8, carry: 0, spread: .6, flow: 3, dots: 0 } },
  { label: 'Halo', shape: 1, values: { centreX: 0, centreY: .1, pivot: -1, density: .55, width: 1.2, fill: .25, shade: .7, carry: 0, spread: .6, flow: 4, dots: 0 } },
  { label: 'Sideways', shape: 0, values: { angle: 0, pivot: 0, density: .5, width: 1.5, fill: .45, shade: .5, carry: 0, spread: .9, flow: 2.5, dots: 0 } },
  { label: 'Glitter', shape: 0, values: { angle: 90, pivot: -1, density: .9, width: .8, fill: .3, shade: .7, carry: 0, spread: .5, flow: 5, dots: 1 } },
];
export const SIGNAL_MAX_POSES = 16;

/** Signal Melt: relief is real relative depth where the depth helper runs, and the picture's brightness where it does not. */
export const SIGNAL_CONTROLS: LiveControl<SignalKey>[] = [
  { key: 'poseEcho', label: 'Pose echoes', min: 0, max: 1, step: .01, default: .65 },
  { key: 'poseCount', label: 'Number of poses', min: 1, max: SIGNAL_MAX_POSES, step: 1, default: 8 },
  { key: 'poseFill', label: 'Pose fill', min: 0, max: 1, step: .01, default: .07 },
  { key: 'poseSpacing', label: 'Time between poses', min: .1, max: .6, step: .05, default: .25 },
  { key: 'poseBreak', label: 'Poses break up', min: 0, max: 1, step: .01, default: .6 },
  { key: 'poseGrow', label: 'Poses grow', min: 0, max: 1, step: .01, default: 0 },
  { key: 'ink', label: 'Black and white body', min: 0, max: 1, step: .01, default: 0 },
  { key: 'chargeSeconds', label: 'Pose charge time', min: .5, max: 8, step: .1, default: 2.5 },
  { key: 'release', label: 'Gesture release', min: 0, max: 1, step: .01, default: .65 },
  { key: 'halo', label: 'Prismatic flare', min: 0, max: 1, step: .01, default: .55 },
  { key: 'vividness', label: 'Colour intensity', min: 0, max: 1, step: .01, default: 1 },
  { key: 'contours', label: 'Luminous contours', min: 0, max: 1, step: .01, default: .65 },
  { key: 'echoSpread', label: 'Echo spread', min: 0, max: 1, step: .01, default: .55 },
  { key: 'colourChange', label: 'Colour flow', min: 0, max: 1, step: .01, default: .4 },
  { key: 'maskThreshold', label: 'Cutout strength', min: .1, max: .85, step: .01, default: .45 },
  { key: 'maskSoftness', label: 'Edge softness', min: .01, max: .2, step: .01, default: .06 },
  { key: 'shift', label: 'Pixel shift', min: 0, max: 1, step: .01, default: .45 },
  { key: 'relief', label: 'Depth relief', min: 0, max: 1, step: .01, default: .55 },
  { key: 'focus', label: 'Depth focus', min: 0, max: 1, step: .01, default: .45 },
  { key: 'chroma', label: 'Chroma slip', min: 0, max: 1, step: .01, default: .5 },
  { key: 'memorySeconds', label: 'Frame memory', min: .1, max: 20, step: .1, default: 3 },
  { key: 'blockSize', label: 'Block size', min: 2, max: 96, step: 1, default: 24 },
  { key: 'tear', label: 'Block fracture', min: 0, max: 1, step: .01, default: .45 },
  { key: 'response', label: 'Movement response', min: 0, max: 3, step: .01, default: 1.2 },
  { key: 'mix', label: 'Effect mix', min: 0, max: 1, step: .01, default: 1 },
];
export const SIGNAL_STARTS: { label: string; values: Record<SignalKey, number>; palette?: readonly string[] }[] = [
  { label: 'Afterimage', palette: AFTERIMAGE, values: { poseEcho: 1, poseCount: 14, poseFill: .7, poseSpacing: .1, poseBreak: .8, poseGrow: 0, ink: 1, chargeSeconds: 2.5, release: 0, halo: 0, vividness: 1, contours: 0, echoSpread: 0, colourChange: 0, maskThreshold: .5, maskSoftness: .08, shift: 0, relief: 0, focus: .45, chroma: 0, memorySeconds: .1, blockSize: 4, tear: 0, response: 1, mix: 1 } },
  { label: 'Prism body', values: { poseEcho: .1, poseCount: 4, poseFill: .05, poseSpacing: .15, chargeSeconds: 2, release: .25, halo: .25, vividness: 1, contours: .9, echoSpread: .15, colourChange: .2, maskThreshold: .45, maskSoftness: .06, shift: .7, relief: .85, focus: .5, chroma: .15, memorySeconds: .25, blockSize: 4, tear: .05, response: 1, mix: 1, ink: 0, poseBreak: .6, poseGrow: 0 } },
  { label: 'Chroma wake', values: { poseEcho: .8, poseCount: 8, poseFill: .1, poseSpacing: .25, chargeSeconds: 2.5, release: .65, halo: .55, vividness: 1, contours: .45, echoSpread: .8, colourChange: .6, maskThreshold: .45, maskSoftness: .06, shift: .25, relief: .35, focus: .3, chroma: .95, memorySeconds: 4, blockSize: 12, tear: .15, response: 1.3, mix: 1, ink: 0, poseBreak: .6, poseGrow: 0 } },
  { label: 'Signal sculpture', values: { poseEcho: 1, poseCount: 10, poseFill: .12, poseSpacing: .4, chargeSeconds: 1.5, release: 1, halo: .85, vividness: 1, contours: .7, echoSpread: .5, colourChange: .35, maskThreshold: .45, maskSoftness: .06, shift: .65, relief: .5, focus: .45, chroma: .6, memorySeconds: 12, blockSize: 48, tear: .9, response: 2, mix: 1, ink: 0, poseBreak: .6, poseGrow: 0 } },
  { label: 'Long exposure', values: {
    poseEcho: 1, poseCount: 16, poseFill: .18, poseSpacing: .35, chargeSeconds: 2,
    release: .25, halo: .3, vividness: 1, contours: .55, echoSpread: .2, colourChange: .3,
    maskThreshold: .45, maskSoftness: .06, shift: .2, relief: .35, focus: .45, chroma: .35,
    memorySeconds: .4, blockSize: 12, tear: .08, response: 1.2, mix: 1,
    ink: 0, poseBreak: .6, poseGrow: 0,
  } },
];
export const IGNORE_STILL = { min: 10, max: 120, default: 30 };
export const SENSITIVITY = { min: .2, max: 4, default: 1 };
export const REVERSE_GAP = { min: 0, max: .1, default: .015 };
export const NOISE_FLOOR = { min: 0, max: .1, default: .02 };

export function defaultLiveSettings(): LiveSettings {
  return {
    version: 1, source: { kind: 'camera', deviceId: null }, mirror: true, reverse: { on: false, gap: REVERSE_GAP.default, wall: null },
    box: { left: 0, right: 1, bottom: 0, top: 1 },
    sensitivity: SENSITIVITY.default, noiseFloor: NOISE_FLOOR.default, display: null, quality: 1080,
    paint: Object.fromEntries(PAINT_CONTROLS.map(c => [c.key, c.default])) as Record<PaintKey, number>,
    palette: [...HOT_SIGNAL],
    look: 'paint',
    relief: { ...RELIEF_PRESETS[0].settings },
    reliefPresence: false,
    reliefPalette: 'material',
    signal: { ...Object.fromEntries(SIGNAL_CONTROLS.map(c => [c.key, c.default])) as Record<SignalKey, number>, hold: false, removeBackground: true, keepStill: true, palette: [...NEON_STRATA] },
    smoke: { ...Object.fromEntries(SMOKE_CONTROLS.map(c => [c.key, c.default])) as Record<SmokeKey, number>, palette: [...HOT_SIGNAL], forever: false },
    strata: { ...Object.fromEntries(STRATA_LIVE_CONTROLS.map(c => [c.key, c.default])) as Record<StrataLiveKey, number>, shape: 0, safety: 1, removeBackground: true, palette: [...ELECTRIC] },
    bender: { ...Object.fromEntries(BENDER_CONTROLS.map(c => [c.key, c.default])) as Record<BenderKey, number>, colours: 'ember' },
    morphogen: defaultMorphParams(),
    morphogenCue: defaultMorphogenCue(),
    meridian: defaultMeridian(),
    kaleidoscope: { group: KALEIDOSCOPE_LIVE.group.default, sectors: KALEIDOSCOPE_LIVE.sectors.default, cell: KALEIDOSCOPE_LIVE.cell.default, spiral: false, spin: KALEIDOSCOPE_LIVE.spin.default, zoom: KALEIDOSCOPE_LIVE.zoom.default },
    ...defaultLibrary(),
    effects: defaultEffects(),
    people: { ignoreStillSeconds: IGNORE_STILL.default, useEmptyRoom: false },
    links: [],
  };
}

function defaultMeridian(): MeridianLiveSettings {
  const values = Object.fromEntries(MERIDIAN_LIVE_CONTROLS.map(c => [c.key, c.default])) as Record<MeridianLiveKey, number>;
  return { ...values, palette: [...MERIDIAN_START.palette], seed: MERIDIAN_START.params.seed, preset: MERIDIAN_START.id };
}

function validateMeridian(raw: unknown, isPalette: (p: unknown) => p is string[]): MeridianLiveSettings {
  const d = defaultMeridian(), v = record(raw);
  const values = Object.fromEntries(MERIDIAN_LIVE_CONTROLS.map(c => {
    const value = ranged(v[c.key], c.min, c.max, c.default);
    return [c.key, MERIDIAN_WHOLE.includes(c.key) ? Math.round(value) : value];
  })) as Record<MeridianLiveKey, number>;
  const seed = typeof v.seed === 'number' && Number.isFinite(v.seed) && v.seed >= 0 && v.seed <= MAX_SEED ? Math.round(v.seed) : d.seed;
  const preset = v.preset === null ? null : typeof v.preset === 'string' && MERIDIAN_LIVE_LOOKS.some(l => l.id === v.preset) ? v.preset : d.preset;
  return { ...values, palette: [...(isPalette(v.palette) ? v.palette : d.palette)], seed, preset };
}

/**
 * Load from Studio preset: the look's macros, seed, palette and colour scheme, with anything the look leaves out back at the
 * Studio default. The interaction mix, everything else in Live, and the links are kept. An unknown look changes nothing.
 */
export function meridianFromStudioLook(settings: LiveSettings, id: string): LiveSettings {
  const look = MERIDIAN_LIVE_LOOKS.find(l => l.id === id);
  if (!look) return settings;
  const meridian = { ...settings.meridian, palette: [...look.palette], seed: look.params.seed ?? MERIDIAN_DEFAULTS.seed, preset: look.id };
  for (const key of [...MERIDIAN_LIVE_MACROS, 'colourPalette'] as const) meridian[key] = look.params[key] ?? (key === 'colourPalette' ? SEED_SCHEME : MERIDIAN_DEFAULTS[key]);
  return { ...settings, meridian };
}

const record = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
function choice<K extends string>(value: unknown, labels: Record<K, unknown>, fallback: K): K {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(labels, value) ? value as K : fallback;
}
const ranged = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

export const LINKS_BUDGET = 8 * 1024;
function readLiveLinks(raw: unknown): Link[] {
  if (!Array.isArray(raw)) return [];
  const out: Link[] = [], ids = new Set<string>();
  for (const item of raw.slice(0, MAX_LIVE_LINKS)) {
    const link = readLiveLink(item);
    if (!link || ids.has(link.id)) continue;
    // Settings travel to the artwork window and to disk under LIVE_SETTINGS_LIMIT (map/messages): links, effects and the rest each have their share. Tested.
    if (JSON.stringify([...out, link]).length > LINKS_BUDGET) break;
    ids.add(link.id); out.push(link);
  }
  return out;
}

export function validateLiveSettings(value: unknown): LiveSettings {
  const d = defaultLiveSettings(), v = record(value), source = record(v.source), box = record(v.box), paint = record(v.paint);
  const kind = source.kind === 'file' || source.kind === 'test' || source.kind === 'camera' ? source.kind : d.source.kind;
  const b: Box = { left: ranged(box.left, 0, 1, 0), right: ranged(box.right, 0, 1, 1), bottom: ranged(box.bottom, 0, 1, 0), top: ranged(box.top, 0, 1, 1) };
  const isPalette = (p: unknown): p is string[] => Array.isArray(p) && p.length === 6 && p.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
  const palette = isPalette(v.palette) ? v.palette : d.palette;
  const relief = record(v.relief), signal = record(v.signal), smoke = record(v.smoke), people = record(v.people), strata = record(v.strata), bender = record(v.bender), kaleidoscope = record(v.kaleidoscope), reverse = record(v.reverse);
  const fold = (key: keyof typeof KALEIDOSCOPE_LIVE) => ranged(kaleidoscope[key], KALEIDOSCOPE_LIVE[key].min, KALEIDOSCOPE_LIVE[key].max, KALEIDOSCOPE_LIVE[key].default);
  const still = people.ignoreStillSeconds === null ? null : ranged(people.ignoreStillSeconds, IGNORE_STILL.min, IGNORE_STILL.max, IGNORE_STILL.default);
  return {
    version: 1,
    source: { kind, deviceId: typeof source.deviceId === 'string' ? source.deviceId : null },
    mirror: typeof v.mirror === 'boolean' ? v.mirror : d.mirror,
    reverse: { on: reverse.on === true, gap: ranged(reverse.gap, REVERSE_GAP.min, REVERSE_GAP.max, REVERSE_GAP.default), wall: isWall(reverse.wall) ? reverse.wall.map(([x, y]) => [x, y] as [number, number]) : null },
    box: b.left < b.right && b.bottom < b.top ? b : d.box,
    sensitivity: ranged(v.sensitivity, SENSITIVITY.min, SENSITIVITY.max, d.sensitivity),
    noiseFloor: ranged(v.noiseFloor, NOISE_FLOOR.min, NOISE_FLOOR.max, d.noiseFloor),
    display: typeof v.display === 'number' && Number.isFinite(v.display) ? v.display : null,
    quality: v.quality === 720 ? 720 : 1080,
    paint: Object.fromEntries(PAINT_CONTROLS.map(c => [c.key, ranged(paint[c.key], c.min, c.max, c.default)])) as Record<PaintKey, number>,
    palette: [...palette],
    look: choice(v.look, LOOK_LABELS, 'paint'),
    reliefPresence: v.reliefPresence === true,
    reliefPalette: validateReliefPalette(v.reliefPalette),
    relief: {
      ...Object.fromEntries(RELIEF_CONTROLS.map(c => [c.key, ranged(relief[c.key], c.min, c.max, c.default)])) as Record<ReliefKey, number>,
      surface: choice(relief.surface, RELIEF_SURFACES, d.relief.surface),
      size: choice(relief.size, RELIEF_SIZES, d.relief.size),
      motion: choice(relief.motion, RELIEF_MOTIONS, d.relief.motion),
      finish: choice(relief.finish, RELIEF_FINISHES, d.relief.finish),
    },
    signal: { ...Object.fromEntries(SIGNAL_CONTROLS.map(c => [c.key, c.key === 'poseCount' ? Math.round(ranged(signal[c.key], c.min, c.max, c.default)) : ranged(signal[c.key], c.min, c.max, c.default)])) as Record<SignalKey, number>, hold: signal.hold === true, removeBackground: signal.removeBackground !== false, keepStill: signal.keepStill !== false, palette: [...(isPalette(signal.palette) ? signal.palette : d.signal.palette)] },
    smoke: { ...Object.fromEntries(SMOKE_CONTROLS.map(c => [c.key, ranged(smoke[c.key], c.min, c.max, c.default)])) as Record<SmokeKey, number>,
      palette: [...(isPalette(smoke.palette) ? smoke.palette : d.smoke.palette)], forever: smoke.forever === true },
    strata: { ...Object.fromEntries(STRATA_LIVE_CONTROLS.map(c => [c.key, ranged(strata[c.key], c.min, c.max, c.default)])) as Record<StrataLiveKey, number>,
      shape: Math.round(ranged(strata.shape, 0, 1, d.strata.shape)), safety: Math.round(ranged(strata.safety, 0, 2, d.strata.safety)), removeBackground: strata.removeBackground !== false,
      palette: [...(isPalette(strata.palette) ? strata.palette : d.strata.palette)] },
    bender: { ...Object.fromEntries(BENDER_CONTROLS.map(c => [c.key, ranged(bender[c.key], c.min, c.max, c.default)])) as Record<BenderKey, number>,
      colours: choice(bender.colours, BENDER_COLOURS, d.bender.colours) },
    morphogen: validateMorphParams(v.morphogen),
    morphogenCue: validateMorphogenCue(v.morphogenCue),
    meridian: validateMeridian(v.meridian, isPalette),
    kaleidoscope: { group: Math.round(fold('group')), sectors: Math.round(fold('sectors')), cell: fold('cell'), spiral: kaleidoscope.spiral === true, spin: fold('spin'), zoom: fold('zoom') },
    ...readLibrary(v, isPalette),
    effects: readEffects(v.effects),
    people: { ignoreStillSeconds: still, useEmptyRoom: typeof people.useEmptyRoom === 'boolean' ? people.useEmptyRoom : false },
    links: readLiveLinks(v.links),
  };
}

/** Keep an explicit display choice across disconnection; only choose a default when none was selected. */
/** Settings as saved on disk, opened again: a Meridian move held when the app last closed is let go. */
export function readSavedLive(saved: unknown): LiveSettings {
  const settings = validateLiveSettings(saved);
  for (const key of MERIDIAN_LIVE_MOVES) settings.meridian[key] = 0;
  return settings;
}

export function chooseDisplay(displays: { id: number; primary: boolean }[], current: number | null): number | null {
  if (current !== null) return current;
  return (displays.find(d => !d.primary) ?? displays[0])?.id ?? null;
}

/** A link listens to the people in front of the camera. */
export const followsBodies = (settings: LiveSettings): boolean => [...settings.links, ...settings.effects.links ?? []].some(l => l.on && isBodySignal(l.input));

/** Kaleidoscope folds a video file as it is; Signal and Strata find people when they remove the background; Meridian always looks for people. */
export function usesPeople(settings: LiveSettings): boolean {
  return settings.reverse.on || followsBodies(settings) || settings.effects.on !== 'all' || isLibrary(settings.look) || settings.look === 'paint' || settings.look === 'smoke' || settings.look === 'bender' || settings.look === 'meridian' || settings.look === 'morphogen' || settings.look === 'relief' || (settings.look === 'kaleidoscope' && settings.source.kind !== 'file') || (settings.look === 'signal' && settings.signal.removeBackground) || (settings.look === 'strata' && settings.strata.removeBackground);
}

/** Looks that want to know how near things are. */
export const usesDepth = (settings: LiveSettings): boolean => settings.effects.on === 'near' || settings.effects.on === 'far' || settings.look === 'signal' || (settings.look === 'bender' && settings.bender.room > 0) || (isLibrary(settings.look) && libraryLook(settings.look).depth === true);

/** In Reverse a camera lined up with the wall sees the picture itself, so its left is the picture's left. One that is not may face the people. */
export const mirrored = (settings: LiveSettings): boolean => settings.mirror && !(settings.reverse.on && settings.reverse.wall);
/** In Reverse the picture on the wall changes all the time, so an empty room can never be compared with. */
export const usesEmptyRoom = (settings: LiveSettings): boolean => settings.people.useEmptyRoom && !settings.reverse.on;

/** Morphogen makes its own picture: a camera can disturb it, but it plays without one. */
export function usesCamera(settings: LiveSettings): boolean { return settings.look !== 'morphogen'; }

/** Signal treats stillness as participation unless the operator explicitly opts out. Meridian always does: standing still is Charge. Strata too: a still figure is its subject. */
export function personStillTimeout(settings: LiveSettings): number | null {
  // In Reverse a still person is still in the way of the light.
  return settings.reverse.on || settings.look === 'meridian' || settings.look === 'strata' || (settings.look === 'signal' && settings.signal.keepStill) ? null : settings.people.ignoreStillSeconds;
}
