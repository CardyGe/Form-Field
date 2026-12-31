import { isClockTarget } from './clocks';
import { isHandOf, isHandTarget } from './hand-links';
import {FINISH_PARAMETERS, FINISH_KEYS, TOON_KEYS, FEEDBACK_KEYS, SLIT_KEYS, GLOW_KEYS, PRINT_KEYS, LED_KEYS, CHAR_KEYS, TILE_KEYS, VHS_KEYS, DROP_KEYS, CRT_KEYS, JPEG_KEYS, DATABEND_KEYS, SORT_KEYS, STRATA_KEYS, MOSH_KEYS, DEPTH_ALL_KEYS, SPLIT_KEYS, GRADIENT_KEYS, GRADE_KEYS, KEY_KEYS, WARP_KEYS, LIQUID_KEYS, LUMA_WARP_KEYS, POLAR_KEYS, MIRROR_KEYS} from './finishing';
import { EXTRA_KEYS } from './extra-finishing';
import { EFFECT_LOOKS } from './effect-looks';
import { EXTRAS } from '../rendering/extras';
import { keptOrder } from './effect-order';
import { isSimplePolygon } from './surface-layout';
import { readLinkWith, type Link } from '../react/links';
import { TIMING_PARAMETERS, TIMING_KEYS } from './timing';
import { NEON_STRATA, ACID_DRIP, POP_PORTAL, POUR, HOT_SIGNAL, ELECTRIC, CANDY, SOLAR, CYAN_YELLOW, LASER_GARDEN, ULTRAVIOLET, VAPOR, SUNSET_RAVE, DEEP_REEF, MOLTEN, PRISM, TOXIC, AURORA, BUBBLEGUM, ICE_FIRE, PSYCH_70S, ELECTRIC_LIME, BLOOD_ORANGE, MINT_MAGENTA, CRIMSON_TEAL, FOLD_PALETTES } from './palettes';
import { kaleidoscopeInput, supportsFeedback } from '../rendering/feedback';
import { supportsSlitScan } from '../rendering/slitscan';
import { supportsGlow } from '../rendering/bloom';
import { supportsMosh } from '../rendering/datamosh';
import { ownsStrata } from '../rendering/strata';
import { SCOPE_FIGURES } from '../rendering/scope-curve';
import { MERIDIAN_LOOKS } from '../meridian/presets';
import { MERIDIAN_FIXED, MERIDIAN_GROUPS, MERIDIAN_PARAMETERS } from '../meridian/parameters';
import { SCORE_STYLE_DENSE } from '../meridian/pulse';
import { MORPH_LOOKS } from '../morphogen/looks';
import { MORPH_DESCRIPTION, MORPH_PARAMETERS, morphSwatch } from '../morphogen/studio';
import { INSTRUMENTS, INSTRUMENT_KINDS, INSTRUMENT_PARAMETERS, INSTRUMENT_UPGRADE_KEYS, idleControls, isInstrument } from './instruments';
import type { Layer, LayerKind, LayerMacros, MeridianLayerState, Modulation, ParameterDefinition, Preset, Project, RackEntry } from '../shared/types';
import { SMOKE_CLOUD_SCHEMES } from '../rendering/smoke-cloud-model';
import { ORBIT_ADDED_KEYS, ORBIT_LOOKS, ORBIT_PALETTES, ORBIT_PARAMETERS, orbitVisibleParameter } from './orbital';
import { CELL_WAVE_KEYS, GRAPHIC_LOOKS, GRAPHIC_PARAMETERS, GRAPHIC_VARIANTS, PATTERN_KEYS, graphicVisibleKeys } from './graphics';
import { FOLDED_FOIL_FORM, FOIL_MATERIALS, FOIL_PALETTES } from './foil';

const TAU = Math.PI * 2;
export const MAX_ASSET_BYTES = 20 * 1024 * 1024;
/** What the app accepts from an imported file, before it becomes a project asset. */
export const MAX_IMPORT_BYTES = 12 * 1024 * 1024;
export const MAX_IMPORT_SIDE = 8192;
const MAX_IMAGE_DIMENSION = 16384;
const MAX_IMAGE_PIXELS = 64 * 1024 * 1024;
const DEFAULT_PALETTE = ['#49efd6', '#cbf34a', '#ef62d9', '#7747ef', '#ff826c', '#19112e'];
const SCULPTURE_PALETTE = CANDY;
const FRACTAL_PALETTE = ['#5fffe1', '#aff043', '#b77bff', '#f65aa6', '#ffb969', '#09102c'];
const FRACTAL_EVOLUTION = .82;
export const SURFACE_FAMILIES = ['Bands', 'Contours', 'Drips', 'Fusion', 'Liquid Fold'];
export const SURFACE_FOLD = 4;
export const SURFACE_VARIANTS = [['Flow', 'Braids', 'Ribbons'], ['Terrace', 'Ripples', 'Vortex'],
  ['Melt', 'Beads', 'Strands'], ['Portal', 'Twin Portals', 'Lens'], ['Offset Fold']];
export const FOLD_DIRECTIONS = ['Forward', 'Reverse'];
export const FOLD_SHAPES = ['Offset Fold', 'Twin Fold', 'S-Curve', 'Spiral'];
export const FOLD_PATHS = ['Fixed', 'Drift', 'Orbit'];

const FOLD_SHAPE_KEYS = ['foldSeparation', 'foldCurve', 'foldPitch'];
const FOLD_PATH_KEYS = ['foldPathAmount', 'foldPathCycles'];

// The fold controls stay out of the inspector for earlier Surface families.
const FOLD_KEYS = ['foldX', 'foldY', 'foldSize', 'foldStretch', 'foldTilt', 'foldSpacing', 'foldPinch',
  'foldPhase', 'foldDirection', 'foldShape', 'foldPath', 'foldBrightness', 'foldRimLight',
  'foldInnerFlow', 'foldInnerStretch', 'foldSatin', 'foldSatinAngle', 'foldRollOff',
  'foldMorphTime', 'foldMorphHold', 'foldMorphAngle', 'foldMorphBeat',
  ...FOLD_SHAPE_KEYS, ...FOLD_PATH_KEYS];
const FOLD_SHARED_KEYS = ['style', 'variant', 'cycles', 'softness', 'contrast', 'saturation', 'hue', 'exposure'];

export const FRACTAL_FAMILIES = ['Folded Lace', 'Julia Bloom', 'Mandelbox', 'Portal'];
export const FRACTAL_VARIANTS = [
  ['Lace', 'Petals', 'Weave'],
  ['Classic', 'Radial', 'Spiral'],
  ['Architecture', 'Sphere Fold', 'Lattice'],
  ['Beaded Tunnel', 'Mosaic Spiral', 'Light Halo'],
];
export const FRACTAL_PROJECTION_LOOK_IDS = [
  'unfolding-rose', 'electric-coast', 'cathedral-passage', 'neon-passage', 'glass-spiral', 'afterlight',
];

const SUPER8_PALETTE = ['#ff6238', '#f5c842', '#408bba', '#be4266', '#171824', '#eeddb4'];
// New looks use the projector; absent controls in saved films migrate to neutral.
const SUPER8_PROJECTOR_LOOK = { emulsion: .55, pullDown: .6, shutter: .16, dust: .25, hair: .15, lightLeak: .22, halation: .35, vignette: .3, lensSoftness: .22, colorFade: .18 };
export const SUPER8_ROLL_KEYS = ['rollAmount', 'rollBands', 'rollOrigin', 'rollSmear'];
export const SUPER8_PROJECTOR_KEYS = ['emulsion', 'gateMode', 'gateInset', 'gateRoundness', 'sprockets', 'pullDown', 'shutter', 'shutterBlades', 'reelLoops', 'frameLines', 'dust', 'hair', 'lightLeak', 'halation', 'vignette', 'lensSoftness', 'colorFade'];

// Oscilloscope: 0 line, 1 halo, 2 bloom, 3 hot core, 4 second line, 5 unused.
const SCOPE_PALETTE = ['#ff2a8a', '#ff1e6e', '#c81050', '#ffffff', '#ff7ad0', '#000000'];
// Liquid Light: 0 rim, 1 body, 2 mid, 3 hot, 4 wash, 5 ground.
const LIQUID_PALETTE = ['#7a0006', '#ff1414', '#ff7a00', '#ffe81a', '#d8108a', '#050002'];
// Meridian: 0 base line, 1 primary accent, 2 secondary accent, 3 hero core, 4 halo, 5 ground.
const MERIDIAN_PALETTE = ['#ffffff', '#ff3fd0', '#35d0ff', '#ffffff', '#ffffff', '#08070b'];
// Surface looks with Lit bands: six neighbouring hues, so blends stay pure.
const SILK = ['#0a4bff', '#38c8ff', '#00e0c0', '#7a3cff', '#ff3fc8', '#2a10b0'];
const NIGHT_FIRE = ['#ff1f6b', '#ff7a00', '#ffb000', '#ff2f92', '#5a16ff', '#d400ff'];
const HOT_GLASS = ['#ff2a1a', '#ff7a00', '#ffb81a', '#ff3f7a', '#c0109a', '#8a0ad0'];
const OIL_PALETTE = ['#eeff00', '#a7de12', '#060710', '#25b8ed', '#071275', '#e2a51c'];

/** Where a Kaleidoscope layer takes the picture it folds. */
export const KALEIDOSCOPE_INPUT = { motif: 0, image: 1, below: 2, feedback: 3 } as const;

/** Whether the source draws a motif of its own: the motif itself, or feedback before any echo. */
export const kaleidoscopeDrawsMotif = (params: Record<string, number>) => {
  const input = kaleidoscopeInput(params);
  return input === KALEIDOSCOPE_INPUT.motif || input === KALEIDOSCOPE_INPUT.feedback;
};

/** The controls that do nothing for these settings, so they are not shown or changed indirectly. */
export function kaleidoscopeHidden(params: Record<string, number>): Set<string> {
  const spiral = Math.round(params.spiral ?? 0) === 1, group = Math.round(params.group ?? 0);
  const hidden = new Set<string>();
  if (spiral) { hidden.add('sectors'); hidden.add('cell'); } else {
    hidden.add('spiralA'); hidden.add('spiralB'); hidden.add('spiralScale'); hidden.add('zoomCycles');
    hidden.add(group === 0 ? 'cell' : 'sectors');
  }
  if (!kaleidoscopeDrawsMotif(params)) { hidden.add('motifScale'); hidden.add('lineWidth'); hidden.add('morphTo'); hidden.add('morphs'); }
  else if (Math.round(params.morphTo ?? 0) === 0) hidden.add('morphs');
  return hidden;
}

/** A spiral needs a whole Motif scale, so animating it would jump the whole picture: its route waits. */
export const kaleidoscopeHoldsMotifScale = (layer: Pick<Layer, 'kind' | 'params'>) =>
  layer.kind === 'kaleidoscope' && Math.round(layer.params.spiral ?? 0) >= 1;

/** Controls the Motion tab does not offer for these settings. Saved routes are kept. */
export function kaleidoscopeRouteHidden(params: Record<string, number>): Set<string> {
  const hidden = kaleidoscopeHidden(params);
  if (Math.round(params.spiral ?? 0) >= 1) hidden.add('motifScale');
  return hidden;
}

/** On these sources the echo is the layer's own, so a finish's echo settings would do nothing. */
const kaleidoscopeOwnsEcho = (layer: Pick<Layer, 'kind' | 'params'>) =>
  layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below;

const parameter = (key: string, label: string, min: number, max: number, step: number, value: number, section: ParameterDefinition['section']): ParameterDefinition =>
  ({ key, label, min, max, step, default: value, section });

const FOIL_PARAMETERS = [
  parameter('foilBody', 'Foil body', 0, 1, 1, 0, 'Shape'),
  { ...parameter('foilFlow', 'Fold flow', 0, 1, .01, 0, 'Motion'), description: 'Makes the inflated fold curl and travel as one continuous bend.' },
  parameter('foilMotion', 'Foil motion', 0, 2, 1, 0, 'Motion'),
  parameter('foilDirection', 'Travel direction', -Math.PI, Math.PI, .01, -.55, 'Motion'),
  parameter('foilGather', 'Gather and release', 0, 1, .01, .68, 'Motion'),
  { ...parameter('foilTravel', 'Travel amount', 0, 1, .01, .8, 'Motion'), advanced: true },
  { ...parameter('foilDelay', 'Fold delay', 0, 1, .01, .36, 'Motion'), advanced: true },
  { ...parameter('foilHold', 'Hold length', 0, 1, .01, .3, 'Motion'), advanced: true },
  { ...parameter('foilWidth', 'Crease width', 0, 1, .01, .48, 'Shape'), advanced: true },
  { ...parameter('foilHighlightWidth', 'Highlight width', 0, 1, .01, .46, 'Material'), advanced: true },
  { ...parameter('foilSparkle', 'Sparkle', 0, 1, .01, .18, 'Material'), advanced: true },
  { ...parameter('foilOptics', 'Optical depth', 0, 1, .01, .58, 'Material'), description: 'Changes how far the colours inside the inflated foil shift as the surface bends.' },
  { ...parameter('foilDispersion', 'Colour separation', 0, 1, .01, .45, 'Material'), advanced: true },
  { ...parameter('foilColourTravel', 'Colour travel', 0, 1, .01, 0, 'Material'), description: 'Sweeps the editable reflection and background colours through the inflated foil as it moves.' },
  parameter('foilBackground', 'Background opacity', 0, 1, .01, 0, 'Material'),
  { ...parameter('foilBackgroundAngle', 'Background direction', -Math.PI, Math.PI, .01, .7, 'Material'), advanced: true },
  parameter('foilGrey', 'Grey proof', 0, 1, 1, 0, 'Material'),
];
const FOIL_KEYS = new Set(FOIL_PARAMETERS.map(d => d.key));
/** Every one is off at its default, so a Sculpture saved before them keeps its picture. */
const SCULPT_PARAMETERS = [
  { ...parameter('sculptLight', 'Palette light', 0, 1, .01, 0, 'Material'), description: 'Lights the form with all six palette colours, like polished metal in a coloured room.' },
  { ...parameter('sculptBands', 'Colour bands', .2, 4, .01, 1, 'Material'), description: 'How many times the palette wraps round the form.' },
  { ...parameter('sculptCycle', 'Colour cycles', -4, 4, 1, 1, 'Motion'), description: 'Whole trips round the palette per loop.' },
  { ...parameter('sculptLines', 'Neon lines', 0, 1, .01, 0, 'Material'), description: 'Wraps glowing lines round the form and darkens the form behind them.' },
  { ...parameter('sculptLineCount', 'Line count', 1, 60, 1, 16, 'Shape'), description: 'How many lines wrap the form.' },
  { ...parameter('sculptLineWidth', 'Line width', .02, .6, .01, .16, 'Material'), description: 'Share of each gap that is lit.' },
  { ...parameter('sculptLineTwist', 'Line spiral', -8, 8, 1, 0, 'Shape'), description: 'Winds the lines round the form as a spiral.' },
  { ...parameter('sculptLineRun', 'Lines run', -8, 8, 1, 2, 'Motion'), description: 'Lines that pass any point per loop, either way.' },
  { ...parameter('sculptSwell', 'Swell', 0, 1, .01, 0, 'Motion'), description: 'Sends fat waves rolling along the form.' },
  { ...parameter('sculptRoll', 'Roll', -4, 4, 1, 0, 'Motion'), description: 'Whole turns per loop like a wheel, so the form always faces you.' },
  { ...parameter('sculptCopies', 'Copies', 1, 7, 1, 1, 'Shape'), description: 'Nests larger copies of the form round the first.' },
  { ...parameter('sculptGap', 'Copy spacing', 0, 1, .01, .4, 'Shape'), description: 'How much larger each copy is than the one inside it.' },
  { ...parameter('sculptLag', 'Copy delay', 0, 1, .01, .3, 'Motion'), description: 'How far each copy trails the one inside it.' },
  { ...parameter('sculptBackdrop', 'Backdrop', 0, 1, .01, 0, 'Material'), description: 'Drifting palette light behind the form.' },
];
const SCULPT_KEYS = SCULPT_PARAMETERS.map(d => d.key);
const FOIL_SCULPT_KEYS = new Set(['sculptRoll', 'sculptCopies', 'sculptGap', 'sculptLag']);
const FOIL_HIDDEN = new Set(['opening', 'twist', 'lobes', 'breath', 'sheen']);
const INFLATED_FOIL_KEYS = new Set(['foilOptics', 'foilDispersion', 'foilFlow', 'foilColourTravel']);
const FOIL_LABELS: Record<string, string> = {
  fold: 'Fold depth', foldFrequency: 'Crease density', curl: 'Edge curl', stretch: 'Sheet stretch', ridges: 'Fine ridges',
};

export const SCOPE_MODES = ['Classic', 'Ember Pulse'];
const SCOPE_MODE = parameter('scopeMode', 'Oscilloscope mode', 0, 1, 1, 0, 'Shape');
const EMBER_PARAMETERS = [
  { ...parameter('emberOpening', 'Opening', 0, 1, .01, .60, 'Shape'), description: 'Opens the cavity at the centre and spreads the lobes of the filament body.' },
  { ...parameter('emberTurbulence', 'Turbulence', 0, 1, .01, .58, 'Shape'), description: 'Bends the filaments and adds moving creases to the contours.' },
  { ...parameter('emberPulse', 'Pulse depth', 0, 1, .01, .72, 'Motion'), description: 'Increases the contrast in the movement and light between accents.' },
  { ...parameter('emberRings', 'Ring strength', 0, 1, .01, .62, 'Motion'), description: 'Sets the strength of the rings that travel out from the filament body.' },
  { ...parameter('emberHeat', 'Heat', 0, 1, .01, .82, 'Material'), description: 'Brings orange and gold into the brightest filaments.' },
  { ...parameter('emberSmoke', 'Smoke', 0, 1, .01, .5, 'Material'), description: 'Adds smoke that curls out of the filament body and thins between accents.' },
  { ...parameter('emberSparks', 'Sparks', 0, 1, .01, .6, 'Material'), description: 'Sets how much fine spark dust drifts across the black.' },
  { ...parameter('emberSmokeStyle', 'Smoke style', 0, 4, 1, 1, 'Motion'), description: 'Chooses how the smoke moves: Wisps, Rolling, Billow, Plume or Storm.' },
  { ...parameter('emberSmokeOrigin', 'Smoke source', 0, 3, 1, 0, 'Motion'), description: 'Chooses where smoke is released: Core, Ring, Filaments or Rising.' },
  { ...parameter('emberSmokeSpread', 'Smoke spread', 0, 1, .01, .44, 'Motion'), description: 'Sets how hard each burst pushes the smoke outward.' },
  { ...parameter('emberSmokeCurl', 'Smoke curl', 0, 1, .01, .67, 'Motion'), description: 'Controls how strongly the smoke swirls and rolls over itself.' },
  { ...parameter('emberSmokeResponse', 'Smoke audio response', 0, 1, .01, .72, 'Motion'), description: 'Lets beats blast the smoke, bass add force and highs add fine turbulence.' },
  { ...parameter('emberSmokeLift', 'Smoke lift', -1, 1, .01, .26, 'Motion'), description: 'Makes the smoke rise or sink.' },
  { ...parameter('emberSmokeLife', 'Smoke persistence', 0, 1, .01, .55, 'Motion'), description: 'Sets how long the smoke hangs before it thins.' },
  { ...parameter('emberSmokeBody', 'Smoke thickness', 0, 1, .01, .61, 'Material'), description: 'Sets the density of the smoke and how much it hides the filaments.' },
  { ...parameter('emberSmokeDetail', 'Smoke detail', 0, 1, .01, .60, 'Material'), description: 'Moves the smoke from soft billows to fine, ragged wisps.' },
  { ...parameter('emberSmokeLight', 'Smoke lighting', 0, 1, .01, .72, 'Material'), description: 'Sets how strongly the filaments light the smoke.' },
  { ...parameter('emberDensity', 'Filament density', 0, 1, .01, .62, 'Shape'), advanced: true, description: 'Fades more fine strands into the central body.' },
  { ...parameter('emberOuter', 'Outer contours', 0, 1, .01, .30, 'Shape'), advanced: true, description: 'Sets the strength of the broad traces around the frame.' },
  { ...parameter('emberPhrases', 'Phrases per loop', 1, 16, 1, 5, 'Motion'), advanced: true, description: 'Sets how many four-beat phrases play in one composition loop.' },
  { ...parameter('emberRest', 'Rest level', 0, 1, .01, .12, 'Material'), advanced: true, description: 'Sets the minimum light between accents.' },
];
const EMBER_KEYS = new Set(EMBER_PARAMETERS.map(definition => definition.key));
const SHARED_SCOPE_KEYS = new Set(['scopeMode', 'radius', 'beamWidth', 'intensity', 'halo', 'bloom', 'bloomSize', 'depthFade', 'afterglow', 'saturation', 'hue', 'exposure', ...FINISH_KEYS]);

export function scopeParameterVisible(params: Layer['params'], key: string): boolean {
  return params.scopeMode === 1
    ? EMBER_KEYS.has(key) || SHARED_SCOPE_KEYS.has(key)
    : !EMBER_KEYS.has(key);
}

const EMBER_BASE = { scopeMode: 1, radius: .43, beamWidth: .42, intensity: 1.75, halo: .3, bloom: .24, bloomSize: .2, depthFade: .5, afterglow: .16 };

export const EMBER_PALETTES = [
  { id: 'ember-pulse', name: 'Ember Pulse', palette: ['#b90b14', '#820008', '#a30f03', '#ffd074', '#fa3e14', '#be261d'] },
  { id: 'ember-glacier', name: 'Glacier Vapour', palette: ['#6bf9fc', '#17718a', '#2466cd', '#e9fcff', '#35a7ff', '#4385b2'] },
  { id: 'ember-orchid', name: 'Orchid Static', palette: ['#f658ee', '#782c9e', '#6314cf', '#ffc8e7', '#a47dff', '#8f38ac'] },
  { id: 'ember-acid', name: 'Acid Plume', palette: ['#abe62e', '#426716', '#4c990e', '#fff9a1', '#2eeb80', '#569027'] },
  { id: 'ember-silver', name: 'Silver Ash', palette: ['#c3d3e0', '#5a6679', '#79879f', '#fbfdff', '#98b2cd', '#7a889b'] },
  { id: 'ember-solar', name: 'Solar Flare', palette: ['#ffb01f', '#8a3b00', '#b85a05', '#fff1b8', '#ff7a18', '#8f3a12'] },
  { id: 'ember-toxic', name: 'Toxic Violet', palette: ['#b6ff2e', '#3f6b10', '#4d8f12', '#f6ffb0', '#6dff5a', '#7a2fd6'] },
  { id: 'ember-deep-sea', name: 'Deep Sea', palette: ['#35e6ff', '#0d4f73', '#1257a8', '#dffbff', '#2fa8ff', '#2b2fa8'] },
  { id: 'ember-neon-dusk', name: 'Neon Dusk', palette: ['#ff2fa3', '#7a0f55', '#b01a78', '#ffd1ec', '#ff5ec7', '#0fa89c'] },
  { id: 'ember-blood-moon', name: 'Blood Moon', palette: ['#e0102a', '#6e0010', '#96041a', '#ffc4a8', '#ff3a2a', '#7c7a80'] },
  { id: 'ember-arctic-fire', name: 'Arctic Fire', palette: ['#c9d4db', '#506d86', '#6d8fab', '#ffffff', '#9fc2db', '#db5b11'] },
  { id: 'ember-copper', name: 'Copper Patina', palette: ['#e8874a', '#6e3518', '#9c4f24', '#ffdcb8', '#ffa862', '#2f9c86'] },
  { id: 'ember-ultraviolet', name: 'Ultraviolet', palette: ['#8f4dff', '#3a1780', '#5a24b8', '#e3d1ff', '#b25cff', '#e0249c'] },
  { id: 'ember-ink', name: 'Ink', palette: ['#f2f2f2', '#5a5a5a', '#7d7d7d', '#ffffff', '#c8c8c8', '#3a3a3e'] },
  { id: 'ember-aurora', name: 'Aurora', palette: ['#3dff9a', '#0f6b4c', '#128a63', '#d9ffe9', '#4dffd8', '#8a3de0'] },
];

const SMOKE_CLOUD_PARAMETERS: ParameterDefinition[] = [
  { ...parameter('cloudSize', 'Form size', .15, .5, .005, .315, 'Shape'), description: 'Sets the size of the whole form.' },
  { ...parameter('cloudCore', 'Dark centre', 0, 1, .01, .5, 'Shape'), description: 'Opens or closes the black heart of the form.' },
  { ...parameter('cloudRing', 'Ring', 0, 1, .01, .5, 'Shape'), description: 'Sets the strength of the thin torn ring of light.' },
  { ...parameter('cloudChannels', 'Dark channels', 0, 1, .01, .5, 'Shape'), description: 'Sets how clearly dark gaps separate the ring from the smoke.' },
  { ...parameter('cloudOuter', 'Outer smoke', 0, 1, .01, .5, 'Shape'), description: 'Sets how much smoke forms the ragged outer border.' },
  { ...parameter('cloudTurbulence', 'Turbulence', 0, 1, .01, .5, 'Motion'), description: 'Sets how hard the smoke is stirred.' },
  { ...parameter('cloudShear', 'Shear', 0, 1, .01, .5, 'Motion'), description: 'Slides rings of smoke past each other, stretching it into strands.' },
  { ...parameter('cloudPlumes', 'Plumes', 0, 1, .01, .5, 'Motion'), description: 'Sets how strongly smoke streams outward.' },
  { ...parameter('cloudPunch', 'Beat punch', 0, 1, .01, .5, 'Motion'), description: 'Sets how much each beat pushes the smoke and lifts the light.' },
  { ...parameter('cloudBeats', 'Beats per loop', 1, 64, 1, 20, 'Motion'), description: 'Sets how many beats play in one loop. The light never pulses faster than 2.5 times a second.' },
  { ...parameter('cloudResponse', 'Audio response', 0, 1, .01, .6, 'Motion'), description: 'Lets detected beats push the smoke during live playback. It does not flash the light.' },
  { ...parameter('cloudSmoke', 'Smoke', 0, 1, .01, .5, 'Material'), description: 'Sets how much smoke is released.' },
  { ...parameter('cloudLife', 'Persistence', 0, 1, .01, .5, 'Material'), description: 'Sets how long smoke hangs before it thins.' },
  { ...parameter('cloudSoftness', 'Softness', 0, 1, .01, .5, 'Material'), description: 'Moves the smoke from crisp folds to soft haze.' },
  { ...parameter('cloudLighting', 'Lighting', 0, 1, .01, .5, 'Material'), description: 'Sets how strongly light models the folds of smoke.' },
  { ...parameter('cloudSparkle', 'Sparkle', 0, 1, .01, .5, 'Material'), description: 'Sets the brightness of the fine points.' },
  parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
  parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
  parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
];

const DEFINITIONS: Record<LayerKind, ParameterDefinition[]> = {
  smokecloud: SMOKE_CLOUD_PARAMETERS,
  ...INSTRUMENT_PARAMETERS,
  surface: [
    parameter('style', 'Pattern', 0, SURFACE_FAMILIES.length - 1, 1, 0, 'Shape'),
    parameter('variant', 'Variant', 0, 2, 1, 0, 'Shape'),
    parameter('foldX', 'Opening X', -1, 2, .001, .552, 'Shape'),
    parameter('foldY', 'Opening Y', -1, 2, .001, .462, 'Shape'),
    parameter('foldSize', 'Opening size', .2, 2.5, .01, 1, 'Shape'),
    parameter('foldStretch', 'Opening stretch', .4, 2.5, .01, 1, 'Shape'),
    parameter('foldTilt', 'Opening tilt', -Math.PI, Math.PI, .001, .439, 'Shape'),
    parameter('foldShape', 'Fold shape', 0, FOLD_SHAPES.length - 1, 1, 0, 'Shape'),
    parameter('foldSeparation', 'Twin separation', .3, 2.2, .01, 1.24, 'Shape'),
    parameter('foldCurve', 'Curve depth', .15, 2, .01, .85, 'Shape'),
    parameter('foldPitch', 'Spiral pitch', .3, 2.6, .01, 1, 'Shape'),
    parameter('foldBrightness', 'Brightness (stops)', -2, 2, .01, 0, 'Material'),
    parameter('foldRimLight', 'Rim light', 0, 1, .01, .18, 'Material'),
    parameter('foldSatin', 'Satin finish', 0, 1, .01, 0, 'Material'),
    parameter('foldSatinAngle', 'Satin light direction', -Math.PI, Math.PI, .01, .72, 'Material'),
    parameter('foldRollOff', 'Highlight roll-off', 0, 1, .01, 0, 'Material'),
    parameter('foldInnerFlow', 'Inner flow', 0, 1, .01, 0, 'Motion'),
    parameter('foldInnerStretch', 'Inner stretch', -.7, 1.5, .01, 0, 'Motion'),
    { ...parameter('foldMorphTime', 'Morph time (s)', 0, 8, .05, .75, 'Motion'), structural: true },
    { ...parameter('foldMorphHold', 'Hold after morph (s)', 0, 8, .05, 0, 'Motion'), structural: true },
    { ...parameter('foldMorphAngle', 'Morph direction', -Math.PI, Math.PI, .01, 0, 'Motion'), structural: true },
    parameter('foldMorphBeat', 'Morph on next beat', 0, 1, 1, 0, 'Motion'),
    parameter('foldSpacing', 'Band spacing', .35, 3, .01, 1, 'Material'),
    parameter('foldPinch', 'Pinch', 0, 1, .01, .86, 'Material'),
    parameter('foldPhase', 'Colour phase', 0, 1, .01, 0, 'Motion'),
    parameter('foldPath', 'Opening motion', 0, FOLD_PATHS.length - 1, 1, 0, 'Motion'),
    parameter('foldPathAmount', 'Path size', 0, .65, .01, .22, 'Motion'),
    parameter('foldPathCycles', 'Path cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('foldDirection', 'Flow direction', 0, 1, 1, 0, 'Motion'),
    parameter('scale', 'Scale', 0.5, 12, 0.01, 4, 'Shape'),
    parameter('warp', 'Flow', 0, 1, 0.01, 0.45, 'Shape'),
    parameter('detail', 'Detail', 0, 1, 0.01, 0.4, 'Shape'),
    parameter('roundness', 'Roundness', 0, 1, 0.01, 0.6, 'Shape'),
    parameter('relief', 'Relief', 0, 1, 0.01, 0.55, 'Material'),
    { ...parameter('bandLight', 'Lit bands', 0, 1, 0.01, 0, 'Material'), description: 'Lights every band like a sheet of silk: bright at its edge, sinking into the shadow of the next.' },
    { ...parameter('threads', 'Threads', 0, 1, 0.01, 0, 'Material'), description: 'Combs fine lines along the bands.' },
    parameter('iridescence', 'Optical sheen', 0, 1, 0.01, 0, 'Material'),
    {...parameter('anisotropy','Directional sheen',0,1,.01,0,'Material'),advanced:true},
    {...parameter('sheenAngle','Sheen direction',-Math.PI,Math.PI,.01,0,'Material'),advanced:true,description:'Highlight direction when Directional sheen is above zero.'},
    parameter('softness', 'Softness', 0, 1, 0.01, 0.25, 'Material'),
    parameter('contrast', 'Contrast', 0, 1, 0.01, 0.55, 'Material'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('rotation', 'Direction', -Math.PI, Math.PI, 0.01, 0, 'Shape'),
    parameter('offset', 'Colour drift', 0, 1, 0.01, 0.2, 'Motion'),
    parameter('reveal', 'Negative space', 0, 1, 0.01, 0.1, 'Material'),
    parameter('density', 'Pattern density', 0.3, 3, 0.01, 1, 'Shape'),
    parameter('stretch', 'Stretch', 0.25, 4, 0.01, 1, 'Shape'),
    parameter('turbulence', 'Turbulence', 0, 1, 0.01, 0, 'Shape'),
    parameter('centerX', 'Centre horizontal', -1, 1, 0.01, 0, 'Shape'),
    parameter('centerY', 'Centre vertical', -1, 1, 0.01, 0, 'Shape'),
    parameter('lightAngle', 'Light angle', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('roughness', 'Roughness', 0.05, 1, 0.01, 0.3, 'Material'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
    ...TIMING_PARAMETERS.map(d => ({ ...d })),
  ],
  sculpture: [
    parameter('form', 'Form', 0, FOLDED_FOIL_FORM, 1, 0, 'Shape'),
    parameter('fold', 'Fold', 0, 1, 0.01, 0.6, 'Shape'),
    parameter('ridges', 'Ridges', 0, 1, 0.01, 0.5, 'Shape'),
    parameter('opening', 'Opening', 0, 1, 0.01, 0.55, 'Shape'),
    parameter('twist', 'Twist', -1, 1, 0.01, 0.3, 'Shape'),
    parameter('breath', 'Breath', 0, 1, 0.01, 0.25, 'Motion'),
    parameter('roughness', 'Roughness', 0.02, 1, 0.01, 0.3, 'Material'),
    parameter('iridescence', 'Iridescence', 0, 1, 0.01, 0.85, 'Material'),
    parameter('cameraYaw', 'Orbit', -Math.PI, Math.PI, 0.01, 0, 'Camera'),
    parameter('cameraPitch', 'Elevation', -1.3, 1.3, 0.01, 0.2, 'Camera'),
    parameter('zoom', 'Framing', 0.4, 3, 0.01, 1, 'Camera'),
    parameter('lightAngle', 'Light angle', -Math.PI, Math.PI, 0.01, 0.5, 'Material'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    { ...parameter('spin', 'Turns per loop', -3, 3, 1, 0, 'Motion'), description: 'Turns the form whole times each loop on a tilted axis, so its silhouette keeps changing. 0 holds it still.' },
    parameter('lobes', 'Lobes', 3, 12, 1, 6, 'Shape'),
    parameter('thickness', 'Thickness', 0, 1, 0.01, 0.5, 'Shape'),
    parameter('stretch', 'Stretch', 0.5, 1.8, 0.01, 1, 'Shape'),
    parameter('curl', 'Curl', 0, 1, 0.01, 0.5, 'Shape'),
    parameter('foldFrequency', 'Fold frequency', 0.5, 2, 0.01, 1, 'Shape'),
    parameter('asymmetry', 'Asymmetry', 0, 1, 0.01, 0, 'Shape'),
    parameter('ridgeScale', 'Ridge scale', 0.5, 2, 0.01, 1, 'Shape'),
    parameter('metallic', 'Metal finish', 0, 1, 0.01, 0, 'Material'),
    parameter('clearcoat', 'Clear coat', 0, 1, 0.01, 0.82, 'Material'),
    parameter('sheen', 'Sheen', 0, 1, 0.01, 0.23, 'Material'),
    parameter('filmScale', 'Film thickness', 0.25, 2, 0.01, 1, 'Material'),
    parameter('lightPower', 'Light power', 0.25, 2, 0.01, 1, 'Material'),
    parameter('shadowStrength', 'Shadow strength', 0, 1, 0.01, 1, 'Material'),
    parameter('shadowSoftness', 'Shadow softness', 0, 1, 0.01, 0, 'Material'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
    ...SCULPT_PARAMETERS,
    ...FOIL_PARAMETERS,
  ],
  fractal: [
    parameter('style', 'Pattern', 0, FRACTAL_FAMILIES.length - 1, 1, 0, 'Shape'),
    parameter('variant', 'Variant', 0, 2, 1, 0, 'Shape'),
    parameter('scale', 'Scale', 0.5, 5, 0.01, 1.7, 'Shape'),
    parameter('detail', 'Detail', 0, 1, 0.01, 0.6, 'Shape'),
    parameter('fold', 'Fold', 0, 1, 0.01, 0.55, 'Shape'),
    parameter('symmetry', 'Symmetry', 3, 12, 1, 6, 'Shape'),
    parameter('twist', 'Twist', -1, 1, 0.01, 0.2, 'Shape'),
    parameter('morph', 'Morph', 0, 1, 0.01, 0.1, 'Motion'),
    parameter('travel', 'Travel', 0, 1, 0.01, 0.25, 'Motion'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('offset', 'Colour drift', 0, 1, 0.01, 0.2, 'Motion'),
    parameter('relief', 'Relief', 0, 1, 0.01, 0.65, 'Material'),
    parameter('glow', 'Glow', 0, 1, 0.01, 0.35, 'Material'),
    parameter('contrast', 'Contrast', 0, 1, 0.01, 0.55, 'Material'),
    parameter('cameraYaw', 'Orbit', -Math.PI, Math.PI, 0.01, 0, 'Camera'),
    parameter('cameraPitch', 'Elevation', -1.1, 1.1, 0.01, 0.15, 'Camera'),
    parameter('zoom', 'Framing', 0.5, 2, 0.01, 1, 'Camera'),
    { ...parameter('zoomFlight', 'Zoom flight', 0, 1, 0.01, 0, 'Motion'), description: 'Flies continuously into the pattern; each loop zooms one step deeper and fades into the next. 0 is off.' },
    { ...parameter('outside', 'Outside colour', 0, 1, 0.01, 0, 'Material'), description: 'Julia only: fills the space beyond the set with dim colour bands instead of black.' },
    { ...parameter('approach', 'Fly in', 0, 1, 0.01, 0, 'Camera'), description: 'Moves the camera inside the Mandelbox toward its folded core. 0 frames the whole box from outside.' },
    { ...parameter('flySway', 'Fly-in sway', 0, 1, 0.01, 0, 'Camera'), description: 'Replaces the full orbit of Fly in with a gentle side-to-side sway. 0 keeps the full orbit.' },
    parameter('quality', 'Render quality', 0, 2, 1, 2, 'Material'),
    parameter('density', 'Colour density', 0.25, 3, 0.01, 1, 'Material'),
    parameter('juliaReal', 'Julia real', -1.2, 0.4, 0.00001, -0.74543, 'Shape'),
    parameter('juliaImag', 'Julia imaginary', -0.8, 0.8, 0.00001, 0.11301, 'Shape'),
    parameter('trap', 'Orbit detail', 0, 1, 0.01, 0.45, 'Material'),
    parameter('boxScale', 'Box scale', 1.45, 2.8, 0.01, 2, 'Shape'),
    parameter('boxRadius', 'Fold radius', 0.2, 0.8, 0.01, 0.5, 'Shape'),
    parameter('radial', 'Radial fold', 0, 1, 1, 0, 'Shape'),
    parameter('roughness', 'Roughness', 0.05, 1, 0.01, 0.32, 'Material'),
    parameter('lightAngle', 'Light angle', -Math.PI, Math.PI, 0.01, -0.6, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
    parameter('lineWidth', 'Line width', 0.25, 2, 0.01, 1, 'Shape'),
    parameter('swirl', 'Swirl', 0, 1, 0.01, 0, 'Shape'),
    parameter('lens', 'Lens', 0, 1, 0.01, 0, 'Shape'),
    parameter('melt', 'Melt', 0, 1, 0.01, 0, 'Shape'),
    { ...parameter('dance', 'Shape dance', 0, 1, 0.01, 0, 'Motion'), description: 'Makes the fractal itself change shape through the loop.' },
    { ...parameter('colorRun', 'Colour run', -4, 4, 1, 0, 'Motion'), description: 'How many times the palette races through the fractal each cycle.' },
    { ...parameter('depthLight', 'Depth light', 0, 1, 0.01, 0, 'Material'), description: 'Colour by depth, raised edges and light burning from inside. Not used by Portal.' },
    { ...parameter('neon', 'Neon', 0, 1, 0.01, 0, 'Material'), description: 'Deepens the darks and makes the bright edges glow.' },
    parameter('colorMode', 'Colouring', 0, 2, 1, 0, 'Material'),
    parameter('colorSteps', 'Contour colors', 2, 12, 1, 6, 'Material'),
    parameter('colorMix', 'Colouring amount', 0, 1, 0.01, 1, 'Material'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    { ...parameter('focalX', 'Focal point X', -.45, .45, .01, 0, 'Shape'), description: 'Place the opening horizontally within the mapped surface.' },
    { ...parameter('focalY', 'Focal point Y', -.45, .45, .01, 0, 'Shape'), description: 'Place the opening vertically within the mapped surface.' },
    { ...parameter('cutout', 'Dark-space cutout', 0, 1, .01, 0, 'Material'), description: 'Let the mapped surface or layers below show through the dark gaps.' },
    { ...parameter('evolution', 'Evolution', 0, 1, .01, 0, 'Motion'), description: 'Sets how strongly the forms open, split, and reveal deeper layers. Zero restores the original motion.' },
    { ...parameter('reveal', 'Reveal', 0, 1, .01, 0, 'Motion'), description: 'Amount of the staged reveal. The movement follows the project loop.' },
    { ...parameter('passage', 'Camera passage', 0, 1, .01, 0, 'Camera'), description: 'Move from a held wide view towards a selected opening and ease back out.' },
    { ...parameter('depth', 'Depth', 0, 1, .01, 0, 'Shape'), description: 'Strength of the perspective and depth separation.' },
    { ...parameter('bank', 'Bank', -1, 1, .01, 0, 'Camera'), description: 'Set the camera tilt. With Evolution off, this controls the original rocking motion.' },
    { ...parameter('position', 'Travel position', 0, 1, .01, 0, 'Motion'), description: 'Scrub a still pose in Manual mode or shift the timing in Loop mode.' },
    parameter('autoTravel', 'Travel mode', 0, 1, 1, 1, 'Motion'),
    { ...parameter('afterglow', 'Afterglow', 0, 1, .01, .55, 'Material'), description: 'Amount of staggered, expanding light echoes around the halo.' },
  ],
  liquid: [
    parameter('scale', 'Cell size', 0.4, 3, 0.01, 1, 'Shape'),
    {...parameter('sizeRange', 'Size range', 4, 40, 0.5, 16, 'Shape'), preparation: true, description: 'How many times larger the biggest droplets are than the smallest.'},
    {...parameter('density', 'Density', 0, 1, 0.01, 0.6, 'Shape'), preparation: true, description: 'How tightly droplets pack. Low values leave dark gaps.'},
    {...parameter('crowding', 'Crowding', 0, 1, 0.01, 0.4, 'Shape'), description: 'Droplets swell into each other. The smaller one gives way and bends around the larger.'},
    {...parameter('dimple', 'Rings', 0, 1, 0.01, 0.15, 'Shape'), description: 'How many droplets are dished: a bright ring around a dark centre.'},
    parameter('floaters', 'Floaters', 0, 1, 0.01, 0.12, 'Shape'),
    {...parameter('merge', 'Merge', 0, 1, 0.01, 0, 'Shape'), description: 'Joins the larger droplets into blobs. Small droplets stay separate along the edges.'},
    {...parameter('press', 'Press', 0, 1, 0.01, 0, 'Shape'), description: 'A glass dome that magnifies the droplets under it and pushes them towards the hot colour.'},
    parameter('pressRadius', 'Press size', 0.1, 1, 0.01, 0.4, 'Shape'),
    parameter('pressX', 'Press horizontal', -1, 1, 0.01, 0, 'Shape'),
    parameter('pressY', 'Press vertical', -1, 1, 0.01, 0, 'Shape'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('drift', 'Drift', 0, 1, 0.01, 0.35, 'Motion'),
    parameter('warp', 'Flow', 0, 1, 0.01, 0.5, 'Motion'),
    parameter('breathing', 'Breathing', 0, 1, 0.01, 0.4, 'Motion'),
    parameter('shimmer', 'Swell', 0, 1, 0.01, 0.4, 'Motion'),
    {...parameter('pressPulse', 'Press pulse', 0, 1, 0.01, 0.6, 'Motion'), description: 'How far the press eases off and returns once per loop.'},
    parameter('thickness', 'Thickness', 0, 1.5, 0.01, 0.85, 'Material'),
    {...parameter('dropLight', 'Drop light', 0, 1, 0.01, 0, 'Material'), description: 'Lights every drop like glass, with a glint, a bright far edge and colour marbled inside.'},
    parameter('outline', 'Rim shade', 0, 1, 0.01, 0.5, 'Material'),
    parameter('rim', 'Rim light', 0, 1, 0.01, 0.4, 'Material'),
    {...parameter('farLayer', 'Far layer', 0, 1, 0.01, 0.5, 'Material'), description: 'A second, larger dish of droplets behind the main one.'},
    parameter('farBlur', 'Far blur', 0, 1, 0.01, 0.6, 'Material'),
    {...parameter('refraction', 'Refraction', 0, 1, 0.01, 0.5, 'Material'), description: 'Thin droplets act as lenses over the far layer.'},
    {...parameter('wash', 'Wash', 0, 1, 0.01, 0, 'Material'), description: 'Marbles the ground with bands of the wash colour.'},
    parameter('vein', 'Vein width', 0, 1, 0.01, 0.4, 'Material'),
    parameter('backgroundOpacity', 'Ground opacity', 0, 1, 0.01, 1, 'Material'),
    {...parameter('focus', 'Soft focus', 0, 1, 0.01, 0.15, 'Material'), description: 'Softens droplet edges like a projector lens, drifting slightly over the loop.'},
    {...parameter('fringe', 'Colour fringe', 0, 1, 0.01, 0.3, 'Material'), description: 'Warm and violet edges on droplets towards the sides of the frame.'},
    parameter('vignette', 'Vignette', 0, 1, 0.01, 0.25, 'Material'),
    {...parameter('grain', 'Grain', 0, 1, 0.01, 0.15, 'Material'), advanced: true},
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
  scope: [
    SCOPE_MODE, ...EMBER_PARAMETERS,
    {...parameter('figure', 'Figure', 0, SCOPE_FIGURES.length - 1, 1, 0, 'Shape'), description: 'The frequency ratio of the oscillators that steer the beam. Simple ratios are calm, larger ones dense.'},
    {...parameter('overtones', 'Overtones', 0, 1, 0.01, 0, 'Shape'), description: 'Bends the oscillators away from a pure sine, for lopsided, less regular figures.'},
    parameter('radius', 'Size', 0.08, 0.6, 0.005, 0.32, 'Shape'),
    {...parameter('tilt', 'Lean', -Math.PI, Math.PI, 0.01, 0.35, 'Shape'), description: 'A fixed lean of the whole figure.'},
    {...parameter('ring', 'Ring', 0, 1, 0.01, 0.8, 'Shape'), description: 'A circle around the figure, like the rim of the tube.'},
    {...parameter('figureB', 'Second figure', 0, SCOPE_FIGURES.length - 1, 1, 3, 'Shape'), description: 'The figure the line changes into when Morph is up.'},
    {...parameter('sway', 'Sway', 0, 1, 0.01, 0.3, 'Shape'), description: 'A slow, wide undulation of the whole line, so it never sits rigid.'},
    {...parameter('wiggle', 'Signal', 0, 1, 0.01, 0, 'Shape'), description: 'A fast, uneven ripple riding on the line, like sound on an oscilloscope.'},
    {...parameter('wiggleFrequency', 'Signal pitch', 4, 120, 1, 36, 'Shape'), description: 'Roughly how many ripples fit along the whole line.'},
    {...parameter('traces', 'Traces', 0, 32, 1, 0, 'Shape'), description: 'Extra copies of the line, each a little behind the last, so the figure weaves a sheet of light.'},
    {...parameter('traceSpread', 'Trace spread', 0, 1, 0.01, 0.35, 'Shape'), description: 'How far apart the traces run.'},
    {...parameter('traceNest', 'Trace nesting', 0, 1, 0.01, 0, 'Shape'), description: 'Shrinks each trace towards the centre, so rings stream out of a tunnel.'},
    {...parameter('fillFrame', 'Fill frame', 0, 1, 0.01, 0, 'Shape'), description: 'Stretches the figure out to the edges of the picture.'},
    {...parameter('dash', 'Dashes', 0, 1, 0.01, 0, 'Shape'), description: 'Breaks the line into bright dashes with dim gaps.'},
    parameter('dashCount', 'Dash count', 1, 64, 1, 12, 'Shape'),
    parameter('dashLength', 'Dash length', 0.05, 0.95, 0.01, 0.3, 'Shape'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    {...parameter('drift', 'Phase drift', -4, 4, 1, 1, 'Motion'), description: 'Whole turns the oscillators slip against each other per cycle. This is what makes the figure fold, open and collapse.'},
    {...parameter('morph', 'Morph', 0, 1, 0.01, 0, 'Motion'), description: 'How far the line changes into the second figure and back, once per cycle.'},
    {...parameter('hold', 'Morph hold', 0, 0.9, 0.01, 0.3, 'Motion'), description: 'Share of the cycle spent resting on each figure.'},
    {...parameter('wiggleBursts', 'Signal bursts', 0, 1, 0.01, 0, 'Motion'), description: 'Gathers the signal into patches that travel, swell and fade.'},
    {...parameter('float', 'Float', 0, 1, 0.01, 0.4, 'Motion'), description: 'Rocks the whole figure gently, so it is never seen dead flat.'},
    {...parameter('dashSpeed', 'Dash travel', -8, 8, 1, 2, 'Motion'), description: 'Whole trips round the line per cycle.'},
    {...parameter('afterglow', 'Afterglow', 0, 1, 0.01, 0, 'Motion'), description: 'Fading trails where the line was a moment ago.'},
    {...parameter('tumbleX', 'Tumble forward', -4, 4, 1, 0, 'Motion'), description: 'Turns the whole figure, in whole turns per cycle about the horizontal axis. Leave at 0 for a flat screen.'},
    {...parameter('tumbleY', 'Tumble sideways', -4, 4, 1, 0, 'Motion'), description: 'Turns the whole figure, in whole turns per cycle about the vertical axis.'},
    {...parameter('hueDrift', 'Colour travel', 0, 1, 0.01, 0, 'Motion'), description: 'How much of the second line colour travels round the line, once per cycle.'},
    parameter('beamWidth', 'Beam width', 0.3, 6, 0.01, 1, 'Material'),
    parameter('intensity', 'Intensity', 0.2, 6, 0.01, 2.2, 'Material'),
    parameter('halo', 'Halo', 0, 2, 0.01, 1, 'Material'),
    {...parameter('bloom', 'Bloom', 0, 2, 0.01, 1, 'Material'), description: 'The wide soft glow around the line, in the bloom colour.'},
    parameter('bloomSize', 'Bloom size', 0, 1, 0.01, 0.5, 'Material'),
    {...parameter('fringe', 'Colour fringe', 0, 1, 0.01, 0.3, 'Material'), description: 'Splits red and blue apart towards the edge of the ring.'},
    {...parameter('depthFade', 'Depth fade', 0, 1, 0.01, 0.6, 'Material'), description: 'Dims and thins the parts of the line that are further away.'},
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
  oil: [
    parameter('poolSize', 'Pool size', 0.5, 2, 0.01, 1, 'Shape'),
    parameter('coverage', 'Paint coverage', 0, 1, 0.01, 0.58, 'Shape'),
    parameter('cellSize', 'Cell size', 0.25, 2, 0.01, 0.8, 'Shape'),
    parameter('lensSize', 'Lens size', 0.06, 0.34, 0.01, 0.2, 'Shape'),
    parameter('lensAspect', 'Lens stretch', 0.6, 1.8, 0.01, 1.1, 'Shape'),
    parameter('deformation', 'Organic shape', 0, 1, 0.01, 0.6, 'Shape'),
    parameter('lensDepth', 'Lens depth', 0, 1, 0.01, 0.65, 'Shape'),
    parameter('cellComplexity', 'Cell complexity', 0, 1, 0.01, 0.65, 'Material'),
    parameter('dispersion', 'Colour separation', 0, 1, 0.01, 0.12, 'Material'),
    parameter('caustics', 'Caustic light', 0, 1, 0.01, 0, 'Material'),
    parameter('iridescence', 'Optical sheen', 0, 1, 0.01, 0, 'Material'),
    {...parameter('anisotropy','Directional sheen',0,1,.01,0,'Material'),advanced:true},
    {...parameter('sheenAngle','Sheen direction',-Math.PI,Math.PI,.01,0,'Material'),advanced:true,description:'Highlight direction when Directional sheen is above zero.'},
    parameter('travel', 'Slide travel', 0, 0.8, 0.01, 0.32, 'Motion'),
    parameter('relativeRotation', 'Relative rotation', 0, 1.2, 0.01, 0.3, 'Motion'),
    parameter('drag', 'Drag', 0, 1, 0.01, 0.55, 'Motion'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('lift', 'Lens lift', 0, 1, 0.01, 0, 'Motion'),
    { ...parameter('layout', 'Layout', 0, 4, 1, 0, 'Shape'), description: 'Slide: pools pressed by a moving glass. Pour: one paint mass with cells opening through it. Lacing: ribbons that run edge to edge. Slick: folded bands of glossy oil. Backlit: glowing dye over a projector lamp.' },
    { ...parameter('dome', 'Glass dome', 0, 1, 0.01, 1, 'Shape'), description: 'How much of the glass dome is shown. 0 leaves only the paint.' },
    parameter('thickness', 'Thickness', 0, 1, 0.01, 0.6, 'Material'),
    parameter('refraction', 'Refraction', 0, 1, 0.01, 0.65, 'Material'),
    parameter('wetness', 'Wetness', 0, 1, 0.01, 0.8, 'Material'),
    parameter('ink', 'Ink amount', 0, 1, 0.01, 0.85, 'Material'),
    parameter('filaments', 'Filaments', 0, 1, 0.01, 0.6, 'Material'),
    parameter('softness', 'Edge softness', 0, 1, 0.01, 0.15, 'Material'),
    parameter('lightAngle', 'Light angle', -Math.PI, Math.PI, 0.01, 2.15, 'Material'),
    parameter('shadow', 'Shadow strength', 0, 1, 0.01, 0.7, 'Material'),
    parameter('grain', 'Grain', 0, 1, 0.01, 0.18, 'Material'),
    parameter('substrate', 'Substrate', 0, 1, 1, 1, 'Material'),
    parameter('quality', 'Render quality', 0, 2, 1, 1, 'Material'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
  super8: [
    parameter('mode', 'Mode', 0, 5, 1, 0, 'Shape'),
    parameter('scale', 'Geometry scale', 0.5, 3, 0.01, 1, 'Shape'),
    parameter('steps', 'Geometry steps', 3, 32, 1, 12, 'Shape'),
    parameter('coverage', 'Paint coverage', 0, 1, 0.01, 0.78, 'Shape'),
    parameter('erosion', 'Paint destruction', 0, 1, 0.01, 0.25, 'Shape'),
    parameter('rotation', 'Direction', -Math.PI, Math.PI, 0.01, -0.25, 'Shape'),
    parameter('texture', 'Paint texture', 0, 1, 0.01, 0.65, 'Material'),
    parameter('textureScale', 'Texture scale', 0.3, 3, 0.01, 1, 'Material'),
    parameter('roughness', 'Dry brush', 0, 1, 0.01, 0.55, 'Material'),
    parameter('bleed', 'Pigment bleed', 0, 1, 0.01, 0.25, 'Material'),
    parameter('travel', 'Motion amount', 0, 1, 0.01, 0.45, 'Motion'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('filmFps', 'Film frame rate', 1, 48, 1, 18, 'Motion'),
    parameter('feedback', 'Feedback', 0, 0.9, 0.01, 0.32, 'Motion'),
    parameter('feedbackSpacing', 'Feedback spacing (frames)', 1, 12, 1, 3, 'Motion'),
    parameter('feedbackZoom', 'Feedback zoom', -0.15, 0.15, 0.001, 0.025, 'Motion'),
    parameter('feedbackRotation', 'Feedback rotation', -0.3, 0.3, 0.001, 0.035, 'Motion'),
    parameter('scratches', 'Scratches', 0, 1, 0.01, 0.3, 'Material'),
    parameter('grain', 'Film grain', 0, 1, 0.01, 0.22, 'Material'),
    parameter('flicker', 'Flicker', 0, 1, 0.01, 0.18, 'Motion'),
    parameter('weave', 'Gate weave', 0, 1, 0.01, 0.2, 'Motion'),
    parameter('emulsion', 'Emulsion movement', 0, 1, 0.01, 0, 'Material'),
    { ...parameter('lampLight', 'Lamp through paint', 0, 1, .01, 0, 'Material'), description: 'Shines the projector lamp through the paint: strokes glow in the middle, deepen at the rim, and bare film goes dark.' },
    { ...parameter('fullFrame', 'Fill the frame', 0, 1, .01, 0, 'Shape'), description: 'Carries the staircase right across the frame instead of leaving part of it bare.' },
    parameter('gateMode', 'Projector view', 0, 2, 1, 0, 'Shape'),
    parameter('gateInset', 'Gate inset', 0, .25, .005, .035, 'Shape'),
    parameter('gateRoundness', 'Gate corners', 0, 1, .01, .35, 'Shape'),
    parameter('sprockets', 'Sprocket holes', 0, 1, .01, 0, 'Material'),
    parameter('pullDown', 'Frame advance', 0, 1, .01, 0, 'Motion'),
    parameter('shutter', 'Projector shutter', 0, 1, .01, 0, 'Motion'),
    parameter('shutterBlades', 'Shutter blades', 1, 3, 1, 2, 'Motion'),
    parameter('reelLoops', 'Reel turns per loop', 0, 8, 1, 0, 'Motion'),
    parameter('frameLines', 'Frame lines', 0, 1, .01, 0, 'Material'),
    parameter('dust', 'Dust', 0, 1, .01, 0, 'Material'),
    parameter('hair', 'Gate hair', 0, 1, .01, 0, 'Material'),
    parameter('lightLeak', 'Light leaks', 0, 1, .01, 0, 'Material'),
    parameter('halation', 'Halation', 0, 1, .01, 0, 'Material'),
    parameter('vignette', 'Projector vignette', 0, 1, .01, 0, 'Material'),
    parameter('lensSoftness', 'Lens softness', 0, 1, .01, 0, 'Material'),
    parameter('colorFade', 'Colour fading', 0, 1, .01, 0, 'Material'),
    { ...parameter('rollAmount', 'Rolling shutter', 0, 1, .01, 0, 'Motion'), description: 'Each band of the frame is exposed a little later than the one before, so moving paint breaks into steps.' },
    parameter('rollBands', 'Shutter bands', 4, 96, 1, 28, 'Motion'),
    { ...parameter('rollOrigin', 'Shutter from centre', 0, 1, .01, 1, 'Motion'), description: 'At 0 the exposure rolls from top to bottom; at 1 it spreads out from the centre line in both directions.' },
    { ...parameter('rollSmear', 'Band smear', 0, 1, .01, 0, 'Motion'), description: 'Horizontal streaks, slipped bands and light tears along band edges.' },
    parameter('substrate', 'Substrate', 0, 1, 1, 1, 'Material'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
  graphic: GRAPHIC_PARAMETERS,
  orbital: ORBIT_PARAMETERS,
  meridian: MERIDIAN_PARAMETERS.map(d => ({ ...d })),
  morphogen: MORPH_PARAMETERS.map(d => ({ ...d })),
  kaleidoscope: [
    parameter('input', 'Source', 0, 3, 1, 0, 'Shape'),
    parameter('group', 'Symmetry', 0, 4, 1, 0, 'Shape'),
    parameter('sectors', 'Mirrors', 3, 24, 1, 6, 'Shape'),
    parameter('cell', 'Repeat size', 0.1, 4, 0.01, 1, 'Shape'),
    parameter('spiral', 'Spiral', 0, 1, 1, 0, 'Shape'),
    parameter('spiralA', 'Spiral arms', -6, 6, 1, 1, 'Shape'),
    parameter('spiralB', 'Spiral rings', -6, 6, 1, 2, 'Shape'),
    parameter('spiralScale', 'Spiral step', 2, 256, 0.01, 4, 'Shape'),
    parameter('zoomCycles', 'Zoom per loop', -4, 4, 1, 1, 'Motion'),
    parameter('cycles', 'Cycles per loop', 1, 8, 1, 1, 'Motion'),
    parameter('sourceX', 'Source position X', -1, 1, 0.001, 0, 'Camera'),
    parameter('sourceY', 'Source position Y', -1, 1, 0.001, 0, 'Camera'),
    parameter('sourceScale', 'Source size', 0.1, 8, 0.01, 1, 'Camera'),
    parameter('sourceTurn', 'Source turn', -Math.PI, Math.PI, 0.01, 0, 'Shape'),
    parameter('sourceDrift', 'Source drift', 0, 1, 0.01, 0.15, 'Motion'),
    parameter('warpIn', 'Warp before fold', 0, 1, 0.01, 0, 'Shape'),
    parameter('warpOut', 'Warp after fold', 0, 1, 0.01, 0, 'Shape'),
    parameter('twist', 'Twist', 0, 1, 0.01, 0, 'Shape'),
    parameter('lens', 'Lens', 0, 1, 0.01, 0, 'Shape'),
    parameter('melt', 'Melt', 0, 1, 0.01, 0, 'Shape'),
    parameter('morphTo', 'Morphs into', 0, 6, 1, 0, 'Shape'),
    parameter('morphs', 'Morphs per loop', 1, 8, 1, 1, 'Motion'),
    parameter('motif', 'Motif', 0, 5, 1, 0, 'Shape'),
    parameter('motifScale', 'Motif scale', 0.25, 8, 0.01, 2, 'Shape'),
    parameter('lineWidth', 'Line weight', 0.25, 6, 0.01, 2, 'Shape'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
  image: [
    parameter('mirror', 'Mirror', 0, 3, 1, 0, 'Shape'),
    parameter('repeat', 'Repeat', 1, 8, 1, 1, 'Shape'),
    parameter('saturation', 'Saturation', 0, 2, 0.01, 1, 'Material'),
    parameter('hue', 'Hue shift', -Math.PI, Math.PI, 0.01, 0, 'Material'),
    parameter('exposure', 'Exposure', 0.25, 2, 0.01, 1, 'Material'),
  ],
};

for(const kind of Object.keys(DEFINITIONS) as LayerKind[])DEFINITIONS[kind]=[...DEFINITIONS[kind],...FINISH_PARAMETERS.map(d=>({...d}))];

export function parameterDefinitions(kind: LayerKind): ParameterDefinition[] {
  return DEFINITIONS[kind].map((definition) => ({ ...definition }));
}

/**
 * The definitions themselves, not copies, for code that only reads them on every frame (evaluateLayer).
 * Never change what this returns.
 */
export function readParameterDefinitions(kind: LayerKind): readonly Readonly<ParameterDefinition>[] {
  return DEFINITIONS[kind];
}

const FRACTAL_ADDED_FIELDS = [
  'zoomFlight', 'approach', 'flySway', 'outside', 'variant', 'quality', 'density', 'juliaReal', 'juliaImag',
  'trap', 'boxScale', 'boxRadius', 'radial', 'roughness', 'lightAngle', 'exposure', 'lineWidth',
  'focalX', 'focalY', 'cutout', 'evolution', 'reveal', 'passage', 'depth', 'bank', 'position', 'autoTravel', 'afterglow',
];
const GRADING_FIELDS = ['saturation', 'hue', 'exposure'];
const ADDED_FIELDS: Partial<Record<LayerKind, string[]>> = {
  kaleidoscope: ['twist', 'lens', 'melt', 'morphTo', 'morphs'],
  surface: ['bandLight', 'threads', ...FOLD_KEYS, ...TIMING_KEYS,'anisotropy','sheenAngle','iridescence', 'roundness', 'relief', 'variant', 'density', 'stretch', 'turbulence', 'centerX', 'centerY', 'lightAngle', 'roughness', ...GRADING_FIELDS],
  sculpture: ['spin', 'opening', 'twist', 'form', 'lobes', 'thickness', 'stretch', 'curl', 'foldFrequency', 'asymmetry', 'ridgeScale', 'metallic', 'clearcoat', 'sheen', 'filmScale', 'lightPower', 'shadowStrength', 'shadowSoftness', ...GRADING_FIELDS, ...FOIL_KEYS, ...SCULPT_KEYS],
  fractal: ['depthLight', ...FRACTAL_ADDED_FIELDS, 'colorMode', 'colorSteps', 'colorMix', 'saturation', 'hue', 'swirl', 'lens', 'melt', 'dance', 'colorRun', 'neon'],
  super8: ['lampLight', 'fullFrame', ...SUPER8_PROJECTOR_KEYS, ...SUPER8_ROLL_KEYS],
  liquid: ['dropLight'],
  oil: ['layout','dome','anisotropy','sheenAngle','caustics', 'iridescence', 'deformation', 'lensDepth', 'cellComplexity', 'dispersion'],
  scope: [SCOPE_MODE.key, ...EMBER_KEYS, 'traces', 'traceSpread', 'traceNest', 'fillFrame', 'overtones', 'figureB', 'sway', 'wiggle', 'wiggleFrequency', 'dash', 'dashCount', 'dashLength', 'drift', 'morph', 'hold', 'wiggleBursts', 'float', 'dashSpeed', 'afterglow'],
  graphic: [...TIMING_KEYS, ...CELL_WAVE_KEYS, ...PATTERN_KEYS],
  orbital: ORBIT_ADDED_KEYS,
  rings: ['ringPlayback'], // added after Stage 1 saves; the other rings keys exist in every one
  meridian: MERIDIAN_PARAMETERS.map(d => d.key),
  morphogen: MORPH_PARAMETERS.map(d => d.key),
  image: ['mirror', 'repeat', ...GRADING_FIELDS],
};

/** Controls added while an instrument was still on its branch, at the value that keeps the picture of a file saved before them (not always the default). */
const BRANCH_FIELDS: Partial<Record<LayerKind, Record<string, number>>> = {
  louvre: { slatBow: 0 }, strands: { strandShade: 0, strandEdge: 0 }, lantern: { lampStagger: 0, rodBack: 0 }, agate: { agateView: 0, agatePetals: 6, agateTravel: 1 }, dotlattice: { dotGlow: 0 },
  soundtunnel: { soundJourney: 0, soundFocus: 0 }, moire: { moireSafety: 2, moireCycle: 0, moireGhost: 1, moireEdge: 0, moireShine: 0 },
  chromablocks: { barFloor: 0, barFade: 0, barStand: .4, barLoose: 0, barOpen: 1, barFlow: 0, barTravel: 0, barPulse: 0, barHits: 8, barSwell: 0 },
  arabesque: { laceTiles: 0, laceOverlap: 0, laceForm: 1, laceVary: 0, laceWall: 0, laceUneven: 0, laceTravel: 0, laceMade: 0 }, blacklight: { doodlePattern: 0, doodleDeal: 0, doodleRedraws: 0, doodleFill: 0, doodleEcho: 0, doodleView: 0, doodleTravel: 0 },
  rosettes: { roseForm: 0, roseView: 0, roseTravel: 0, roseSizes: 0, roseRelief: 0 },
  opfold: { creaseForm: 0, creaseFill: 0, creaseSides: 3, creaseFly: 0, creaseBulge: 0, creaseDeal: 0, creaseLift: 0 },
};
function fillBranchFields(kind: LayerKind, params: Record<string, unknown>): void {
  // Tunnel took Morph's place in the first Chroma Blocks, and the widest block became a whole row in the last.
  if (kind === 'chromablocks' && !own(params, 'barTravel') && params.barShape === 4) params.barShape = 5;
  if (kind === 'chromablocks' && !own(params, 'barFloor') && params.barWidth === 2.5) params.barWidth = 2.49;
  // The first Moiré ran its colours along with Slide.
  if (kind === 'moire' && !own(params, 'moireCycle')) {
    const slide = Number(params.moireSlide) || 0;
    params.moireCycle = Math.sign(slide) * Math.min(6, Math.max(1, Math.round(Number(params.moireBands) * Math.abs(slide)) || 1));
  }
  for (const [key, value] of Object.entries(BRANCH_FIELDS[kind] ?? {})) if (!own(params, key)) params[key] = value;
}

// Saved parameters and routes stay complete when switching family. The inspector
// shows only controls consumed by that family, while validation and evaluation
// continue to use the complete instrument definition.
/** Every control of the lens, tile, signal, sort and warp passes. */
const LENS_KEYS = [...SPLIT_KEYS, ...GRADIENT_KEYS, ...GRADE_KEYS, ...KEY_KEYS];
const TILE_ALL_KEYS = [...LED_KEYS, ...CHAR_KEYS, ...TILE_KEYS];
const SIGNAL_ALL_KEYS = [...VHS_KEYS, ...DROP_KEYS, ...CRT_KEYS, ...JPEG_KEYS, ...DATABEND_KEYS];
const SORT_ALL_KEYS = [...SORT_KEYS];
const WARP_ALL_KEYS = [...WARP_KEYS, ...LIQUID_KEYS, ...LUMA_WARP_KEYS, ...POLAR_KEYS, ...MIRROR_KEYS];
const IS_FINISH: ReadonlySet<string> = new Set(FINISH_KEYS);
export function surfaceParameterVisible(params: Layer['params'], key: string): boolean {
  if (params.style !== SURFACE_FOLD) return !FOLD_KEYS.includes(key);
  const shapeOnly = FOLD_SHAPE_KEYS.indexOf(key);
  if (shapeOnly >= 0) return params.foldShape === shapeOnly + 1;
  if (FOLD_PATH_KEYS.includes(key)) return (params.foldPath ?? 0) > 0;
  return FOLD_KEYS.includes(key) || FOLD_SHARED_KEYS.includes(key) || IS_FINISH.has(key);
}

/** `idle` adds the controls hidden only because they do nothing right now. */
export function visibleParameterDefinitions(layer: Layer, idle = false): ParameterDefinition[] {
  const still = idle ? null : idleControls(layer), visible = familyParameterDefinitions(layer).filter(d => !still?.has(d.key));
  const glow = supportsGlow(layer), mosh = supportsMosh(layer);
  // Meridian has its own bloom and afterglow, so the shared glow and echo would fight them.
  const meridian = layer.kind === 'meridian' || layer.kind === 'morphogen';
  return glow && mosh && !meridian ? visible : visible.filter(d => (glow || !GLOW_KEYS.includes(d.key)) && (mosh || !MOSH_KEYS.includes(d.key)) &&
    (!meridian || (!GLOW_KEYS.includes(d.key) && !FEEDBACK_KEYS.includes(d.key))));
}
/** Instruments whose own controls share a prefix: the shared lighting and Organic controls do nothing there. */
const OWN_KEYS: Partial<Record<Layer['kind'], RegExp>> = { louvre: /^(slat[A-Z]|totem)/, strands: /^strand/, lantern: /^(lamp|rod)/, agate: /^agate/, dotlattice: /^dot[A-Z]/, chromablocks: /^bar[A-Z]/, moire: /^moire/, solidlight: /^ray[A-Z]/, cathedral: /^nave[A-Z]/, fracture: /^shard[A-Z]/, iris: /^eye[A-Z]/, eventhorizon: /^hole[A-Z]/, infinity: /^inf[A-Z]/, ferro: /^ferro/, medusa: /^medusa/, lightning: /^bolt[A-Z]/, swarm: /^swarm/, corridor: /^hall[A-Z]/, voxels: /^vox[A-Z]/, afterimage: /^after[A-Z]/, arabesque: /^lace[A-Z]/, blacklight: /^doodle[A-Z]/, rosettes: /^rose[A-Z]/, opfold: /^crease[A-Z]/, creature: /^crit[A-Z]/, masks: /^face[A-Z]/, clay: /^clay[A-Z]/, paperstage: /^stage[A-Z]/, brush: /^stroke[A-Z]/, dancers: /^dance[A-Z]/ };
function familyParameterDefinitions(layer: Layer): ParameterDefinition[] {
  const definitions = parameterDefinitions(layer.kind);
  if (layer.kind === 'surface') return definitions.filter(d => surfaceParameterVisible(layer.params, d.key))
    .map(d => layer.params.style === SURFACE_FOLD && d.key === 'softness' ? { ...d, label: 'Rim softness' } :
      layer.params.style === SURFACE_FOLD && d.key === 'cycles' ? { ...d, label: 'Colour cycles per loop' } : d);
  if (layer.kind === 'orbital') return definitions.filter(d => orbitVisibleParameter(layer, d.key));
  if (layer.kind === 'sculpture') {
    if (layer.params.form !== FOLDED_FOIL_FORM) return definitions.filter(d => !FOIL_KEYS.has(d.key));
    return definitions.filter(d => !FOIL_HIDDEN.has(d.key) && (!SCULPT_KEYS.includes(d.key) || FOIL_SCULPT_KEYS.has(d.key)) &&
      (layer.params.foilBody === 1 || !INFLATED_FOIL_KEYS.has(d.key))).map(d =>
      FOIL_LABELS[d.key] ? { ...d, label: FOIL_LABELS[d.key] } : d);
  }
  if (layer.kind === 'graphic') {
    const keys = graphicVisibleKeys(layer.params);
    return definitions.filter(d => keys.has(d.key)||IS_FINISH.has(d.key));
  }
  if(layer.kind==='livingink'&&layer.params.inkMode===2){
    const keys=new Set(['ageColour','inkMode','simulationQuality','loopReturn','pigmentCarry','scale','motion','backgroundOpacity','flowDirection','travel','eddyScale','surfaceHole','pattern','branching','seedCoverage','development','relief','pigment','edgeInk','edgeSoftness','lightAngle','lightHeight','fillLight','roughness','anisotropy','sheenAngle','clearcoat','saturation','hue','exposure',...FINISH_KEYS]);
    return definitions.filter(d=>keys.has(d.key)).map(d=>d.key==='scale'?{...d,preparation:true}:d);
  }
  if(layer.kind==='glitchtunnel'){
    // Its echo is part of the instrument, so the Feedback finish is hidden,
    // and the area outside the box is always the tunnel, never a background.
    const own=new Set(INSTRUMENT_PARAMETERS.glitchtunnel.map(d=>d.key).filter(key=>!INSTRUMENT_UPGRADE_KEYS.glitchtunnel.includes(key)));
    own.delete('backgroundOpacity');own.add('phaseOffset');
    return definitions.filter(d=>(own.has(d.key)||IS_FINISH.has(d.key))&&!FEEDBACK_KEYS.includes(d.key)&&(d.key!=='streakAxis'||(layer.params.streaks??0)>0));
  }
  if(layer.kind==='rings'){
    // The material and directed keys do nothing here; every ring/prism control always shows.
    const keys=new Set(['scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure','stretch','warp','warpScale','twist',...FINISH_KEYS]);
    return definitions.filter(d=>/^(ring|prism)/.test(d.key)||keys.has(d.key));
  }
  if(layer.kind==='fluted'){
    const keys=new Set(['scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure','stretch','warp','warpScale','twist','flowDirection',...FINISH_KEYS]);
    return definitions.filter(d=>/^(flute|pane[A-Z]|marble|glass)/.test(d.key)||keys.has(d.key));
  }
  if(layer.kind==='soundtunnel'){
    const keys=new Set(['scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure',...FINISH_KEYS]);
    return definitions.filter(d=>d.key.startsWith('sound')||keys.has(d.key));
  }
  if(layer.kind==='strata'){
    const keys=new Set(['scale','rotation','motion','cycles','phaseOffset','saturation','hue','exposure','stretch','warp','warpScale','twist',...FINISH_KEYS]),form=Math.round(layer.params.formKind??2);
    const only:Record<string,number[]>={formCount:[1,4],formBulk:[1,4],formSpread:[1,3],formFold:[0],formTurn:[2,3,4],formNod:[2,3,4]};
    // The form is grey until its lines are drawn, so Feedback has no colour to change.
    const inert=['strataAmount','echoHue','echoCrush','echoColourDrift'];
    return definitions.filter(d=>(d.key.startsWith('form')||keys.has(d.key))&&!inert.includes(d.key)&&(!only[d.key]||only[d.key].includes(form)));
  }
  if(layer.kind in OWN_KEYS){
    const own=OWN_KEYS[layer.kind]!,keys=new Set(['scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure','stretch','warp','warpScale','twist',...FINISH_KEYS]);
    return definitions.filter(d=>own.test(d.key)||keys.has(d.key));
  }
  if(layer.kind==='texturecuts'){
    const keys=new Set(['cuts','textureSet','scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure',...FINISH_KEYS]);
    return definitions.filter(d=>keys.has(d.key));
  }
  if (layer.kind === 'relief' && layer.params.reliefMode === 2) {
    const keys = new Set(['panelLight','panelBands','panelCycle','panelGlow','reliefMode','scale','columns','opening','motion','cycles','phaseOffset','delaySpread','pause',
      'lightAngle','lightHeight','fillLight','shadow','roughness','clearcoat','backgroundOpacity','saturation','hue','exposure',...FINISH_KEYS]);
    return definitions.filter(d => keys.has(d.key)).map(d => d.key === 'columns' ? {...d, label:'Pleats'} : d);
  }
  if(layer.kind==='relief'&&layer.params.reliefMode===1){
    const keys=new Set([...TIMING_KEYS,'panelMove','panelWave','panelLight','panelBands','panelCycle','panelGlow','panelView','waveCount','bevel','panelMix','concertina','reliefMode','scale','columns','gap','stagger','hingeBias','opening','depth','axis','phaseSpread','organic','motion','cycles','phrase','phaseOffset','lightAngle','lightHeight','fillLight','shadow','roughness','clearcoat','backgroundOpacity','saturation','hue','exposure',...FINISH_KEYS]);
    return definitions.filter(d=>keys.has(d.key));
  }
  if (layer.kind === 'scope') {
    return definitions.filter(d => scopeParameterVisible(layer.params, d.key)).map(d =>
      layer.params.scopeMode === 1 && d.key === 'afterglow' ? { ...d, advanced: true } : d);
  }
  if (layer.kind !== 'fractal') return definitions;
  const family = Math.round(layer.params.style ?? 0), variant = Math.round(layer.params.variant ?? 0);
  const familySpecific: Record<string, number[]> = {
    juliaReal: [1], juliaImag: [1], trap: [1],
    boxScale: [2], boxRadius: [2], radial: [2], roughness: [2], lightAngle: [2],
    lineWidth: [0, 1, 3], zoomFlight: [0, 1], approach: [2], flySway: [2], outside: [1],
    morph: [0, 1, 2], reveal: [0, 1, 3], cutout: [0, 1, 3], passage: [2],
    depth: [2, 3], bank: [2, 3], position: [3], autoTravel: [3], afterglow: [3],
  };
  return definitions.filter((definition) => {
    if (definition.key === 'colorSteps') return layer.params.colorMode === 2;
    if (definition.key === 'colorMix') return layer.params.colorMode > 0;
    if (definition.key === 'symmetry') return family === 0 || family === 3 || (family === 1 && variant === 1) || (family === 2 && layer.params.radial > 0);
    if (definition.key === 'afterglow' && variant !== 2) return false;
    if (definition.key === 'cycles' && family === 3 && layer.params.autoTravel === 0) return false;
    return !familySpecific[definition.key] || familySpecific[definition.key].includes(family);
  });
}

function defaultParams(kind: LayerKind): Record<string, number> {
  return Object.fromEntries(DEFINITIONS[kind].map((definition) => [definition.key, definition.default]));
}

function preset(id: string, name: string, description: string, kind: Preset['kind'], palette: string[], params: Record<string, number>): Preset {
  return { id, name, description, kind, palette, params: { ...defaultParams(kind), ...(kind === 'super8' ? SUPER8_PROJECTOR_LOOK : kind === 'fractal' ? { evolution: FRACTAL_EVOLUTION } : {}), ...params } };
}

export const SUPER8_MODES = ['Chromatic Staircase', 'Paint Destruction', 'Scratched Negative', 'Cut-out Collage', 'Painted Tunnel', 'Hand-painted Film'];

// Sculpture's own rooms: neighbours in the list melt into each other on the form, so each runs round without a muddy step.
const NEON_ROOM = ['#ff1f6b', '#ff7a00', '#ffd400', '#19e3ff', '#5a16ff', '#ff2bd6'];
const CANDY_ROOM = ['#ff2e93', '#ff8a5c', '#ffe14d', '#21e6d5', '#2f6bff', '#c03bff'];
const MOLTEN_ROOM = ['#ffd23f', '#ff8a00', '#ff2a1a', '#e0006a', '#6a00d8', '#ff4d7a'];
const CHROME_ROOM = ['#eaf6ff', '#38c8ff', '#0a4bff', '#1a0a8c', '#7a3cff', '#5ce1ff'];
const AURORA_ROOM = ['#c6ff00', '#19ffa3', '#00c8ff', '#4a2bff', '#d42bff', '#ffe600'];

export const PRESETS: Preset[] = [
  ...INSTRUMENTS.flatMap(info => info.looks.map(look => preset(look.id, look.name, info.description, info.kind, look.palette ?? info.palette, look.params))),
  ...ORBIT_LOOKS.map(look => preset(look.id, look.name, look.description, 'orbital', ORBIT_PALETTES[look.palette].colors, look.params)),
  ...GRAPHIC_LOOKS.map(look => preset(look.id, look.name, look.description, 'graphic', look.palette, look.params)),
  preset('kaleido-neon-bloom', 'Neon Bloom', 'Glowing curves racing through an eight-way rosette.', 'kaleidoscope', LASER_GARDEN, { motif: 3, sectors: 8, motifScale: 1.6, lineWidth: 1.6, warpOut: .35, warpIn: .25, sourceDrift: .25 }),
  preset('kaleido-laser-lattice', 'Laser Lattice', 'A hexagonal wall of neon line work.', 'kaleidoscope', ULTRAVIOLET, { motif: 3, group: 4, cell: 1.1, motifScale: 1.4, lineWidth: 1.2, warpOut: .5, sourceDrift: .4 }),
  preset('kaleido-neon-vortex', 'Neon Vortex', 'Light lines pouring down an endless spiral.', 'kaleidoscope', VAPOR, { motif: 3, spiral: 1, spiralA: 2, spiralB: 3, spiralScale: 5, zoomCycles: 2, motifScale: 1, lineWidth: 1.4 }),
  preset('kaleido-woven-sun', 'Woven Sun', 'Rounded ribbons plaited into a hot rosette.', 'kaleidoscope', SUNSET_RAVE, { motif: 4, sectors: 10, motifScale: 3, lineWidth: 2.2, warpIn: .3, sourceDrift: .2 }),
  preset('kaleido-ribbon-reef', 'Ribbon Reef', 'Teal and coral strands weaving across a square lattice.', 'kaleidoscope', DEEP_REEF, { motif: 4, group: 3, cell: 1.3, motifScale: 2.5, lineWidth: 2.4, warpOut: .4, sourceDrift: .3 }),
  preset('kaleido-braid-tunnel', 'Braid Tunnel', 'A woven tube spiralling away forever.', 'kaleidoscope', MOLTEN, { motif: 4, spiral: 1, spiralA: 1, spiralB: 4, spiralScale: 3, zoomCycles: 1, motifScale: 2, lineWidth: 3 }),
  preset('kaleido-dot-tunnel', 'Dot Tunnel', 'Rippling colour dots flying toward you.', 'kaleidoscope', PRISM, { motif: 5, spiral: 1, spiralA: 0, spiralB: 4, spiralScale: 256, zoomCycles: -2, motifScale: 1, lineWidth: 2.4 }),
  preset('kaleido-dot-storm', 'Dot Storm', 'A triangle lattice of pulsing, glowing dots.', 'kaleidoscope', TOXIC, { motif: 5, group: 2, cell: 1.2, motifScale: 2, lineWidth: 2.4, warpIn: .25, sourceDrift: .5 }),
  preset('kaleido-melt-trails', 'Melt Trails', 'Neon folded back into itself until it melts.', 'kaleidoscope', AURORA, { input: 3, echo: .88, motif: 3, sectors: 6, motifScale: 1.5, lineWidth: 1.1, warpIn: .6, warpOut: .55, sourceDrift: .45 }),
  preset('kaleido-liquid-mirror', 'Liquid Mirror', 'Ribbons dissolving through their own mirrored echoes.', 'kaleidoscope', BUBBLEGUM, { input: 3, echo: .8, motif: 4, group: 1, cell: 1.5, motifScale: 2.4, lineWidth: 1.2, warpIn: .7, warpOut: .3, sourceDrift: .6 }),
  preset('kaleido-echo-spiral', 'Echo Spiral', 'Dots leaving long trails around a turning spiral.', 'kaleidoscope', ICE_FIRE, { input: 3, echo: .82, motif: 5, spiral: 1, spiralA: 3, spiralB: 2, spiralScale: 6, zoomCycles: 1, motifScale: 1, lineWidth: 1.2 }),
  preset('kaleido-psych-mandala', 'Psych Mandala', 'Dense twelve-way bloom of dots and warped colour.', 'kaleidoscope', PSYCH_70S, { motif: 5, sectors: 12, motifScale: 2.2, lineWidth: 2.8, warpIn: .55, warpOut: .4, sourceDrift: .3 }),
  preset('fractal-plasma-julia', 'Plasma Julia', 'A Julia set that keeps changing shape while colour races through it.', 'fractal', ULTRAVIOLET, { evolution: 0, style: 1, variant: 0, scale: .85, detail: .75, dance: .08, colorRun: 2, neon: 0, glow: .8, trap: .75, outside: .95, density: 2.2, depthLight: 1 }),
  preset('fractal-liquid-julia', 'Liquid Julia', 'Filigree sagging and pouring through a roaming lens.', 'fractal', DEEP_REEF, { evolution: 0, style: 1, variant: 0, scale: .8, detail: .8, dance: .1, swirl: .35, lens: .6, melt: .7, colorRun: 1, neon: 0, glow: .7, outside: .9, density: 2, depthLight: 1 }),
  preset('fractal-julia-vortex', 'Julia Vortex', 'Tendrils wound into a turning whirlpool.', 'fractal', SUNSET_RAVE, { evolution: 0, style: 1, variant: 2, scale: .9, detail: .8, fold: .7, dance: .1, swirl: .85, colorRun: -2, neon: 0, glow: .75, outside: .9, density: 2.4, depthLight: 1 }),
  preset('fractal-neon-mandala', 'Neon Mandala', 'A mirrored Julia bloom burning at its edges.', 'fractal', LASER_GARDEN, { evolution: 0, style: 1, variant: 1, scale: .8, detail: .8, symmetry: 10, dance: .08, lens: .35, colorRun: 3, neon: 0, glow: .9, trap: .9, outside: .85, density: 2.2, depthLight: 1 }),
  preset('fractal-infinite-dive', 'Infinite Dive', 'An endless flight into glowing Julia detail.', 'fractal', AURORA, { evolution: 0, style: 1, variant: 0, scale: .5, detail: .85, zoomFlight: .8, colorRun: 1, neon: 0, glow: .8, outside: .8, density: 2, depthLight: 1, zoom: 2, cameraYaw: -.6 }),
  preset('fractal-acid-lace', 'Acid Lace', 'Recursive line work twisting and dripping.', 'fractal', TOXIC, { evolution: 0, style: 0, variant: 0, scale: .75, detail: .6, symmetry: 8, lineWidth: 1.1, dance: .6, swirl: .4, melt: .55, colorRun: 2, neon: 0, glow: .35, density: 1.6, depthLight: 1, exposure: 1.35, contrast: .65 }),
  preset('fractal-molten-petals', 'Molten Petals', 'Petals folding open inside a moving lens.', 'fractal', MOLTEN, { evolution: 0, style: 0, variant: 1, scale: .7, detail: .45, fold: .65, symmetry: 10, dance: .7, lens: .7, colorRun: -1, neon: 0, glow: .35, density: 1.8, depthLight: 1, lineWidth: .7, exposure: 1.35, contrast: .65 }),
  preset('fractal-woven-storm', 'Woven Storm', 'Crossing ribbons pulled into a storm.', 'fractal', ICE_FIRE, { evolution: 0, style: 0, variant: 2, scale: .95, detail: .45, symmetry: 6, dance: .8, swirl: .5, colorRun: 3, neon: 0, glow: .4, lineWidth: .55, density: 1.5, depthLight: 1, exposure: 1.4, contrast: .6 }),
  preset('fractal-melting-cathedral', 'Melting Cathedral', 'Folded architecture sliding like hot glass.', 'fractal', PSYCH_70S, { evolution: 0, style: 2, variant: 0, scale: 1.9, detail: .42, fold: 0, approach: .85, dance: .3, swirl: .3, melt: .5, colorRun: 1, neon: 0, relief: .8, glow: .8, density: 2.4, exposure: 2, contrast: .62, depthLight: 1, lightAngle: .3 }),
  preset('fractal-warp-core', 'Warp Core', 'A breathing machine seen through a heavy lens.', 'fractal', ELECTRIC_LIME, { evolution: 0, style: 2, variant: 2, scale: 2, detail: .42, fold: 0, approach: .85, flySway: .12, travel: .1, dance: .35, lens: .85, colorRun: 0, neon: 0, relief: .45, glow: .8, density: 2.4, exposure: 1.4, contrast: .62, depthLight: 1 }),
  preset('fractal-neon-vault', 'Neon Vault', 'Flying through sphere folds lit from inside.', 'fractal', VAPOR, { evolution: 0, style: 2, variant: 1, scale: 1.85, detail: .32, fold: .12, approach: .8, dance: .35, swirl: .25, colorRun: -1, neon: 0, relief: .85, glow: .9, density: 2.4, exposure: 1.6, contrast: .62, depthLight: 1 }),
  preset('fractal-black-sun', 'Black Sun', 'A radial box fold pulsing around a dark core.', 'fractal', BLOOD_ORANGE, { evolution: 0, style: 2, variant: 0, radial: 1, symmetry: 8, scale: 1.9, detail: .42, fold: 0, approach: .85, flySway: .12, travel: .1, dance: .35, swirl: .55, colorRun: 0, neon: 0, relief: .45, glow: .85, density: 2.4, exposure: 1.35, contrast: .62, depthLight: 1 }),
  preset('kaleido-acid-melt', 'Acid Melt', 'Neon rosette sagging and swirling like hot wax.', 'kaleidoscope', ACID_DRIP, { motif: 3, sectors: 6, motifScale: 1.8, lineWidth: 1.5, twist: .55, lens: .5, melt: .75 }),
  preset('kaleido-black-hole', 'Black Hole Bloom', 'Light lines bent into a pulsing gravity well.', 'kaleidoscope', ELECTRIC_LIME, { motif: 3, spiral: 1, spiralA: 3, spiralB: 2, spiralScale: 6, zoomCycles: 3, motifScale: 1, lineWidth: 1.3, twist: .7, lens: .9 }),
  preset('kaleido-ribbon-whirlpool', 'Ribbon Whirlpool', 'Woven strands dragged into a turning whirlpool.', 'kaleidoscope', BLOOD_ORANGE, { motif: 4, sectors: 7, motifScale: 2.6, lineWidth: 2.3, twist: .9, lens: .45 }),
  preset('kaleido-liquid-weave', 'Liquid Weave', 'A hexagon plait that runs and drips.', 'kaleidoscope', MINT_MAGENTA, { motif: 4, group: 4, cell: 1.3, motifScale: 2.4, lineWidth: 2.1, melt: .8, twist: .3 }),
  preset('kaleido-dot-warp', 'Dot Warp', 'Glowing dots ballooning through a moving lens.', 'kaleidoscope', CANDY, { motif: 5, group: 3, cell: 1.2, motifScale: 3.4, lineWidth: 3.2, lens: .95, twist: .45, melt: .3 }),
  preset('kaleido-shapeshifter', 'Shapeshifter', 'Neon lines wash outward into woven ribbons and back.', 'kaleidoscope', POP_PORTAL, { motif: 3, morphTo: 5, morphs: 2, sectors: 8, motifScale: 2, lineWidth: 1.8, twist: .35, lens: .4 }),
  preset('kaleido-portal-morph', 'Portal Morph', 'A dot tunnel that keeps turning into light.', 'kaleidoscope', CRIMSON_TEAL, { motif: 5, morphTo: 4, morphs: 3, spiral: 1, spiralA: 1, spiralB: 4, spiralScale: 256, zoomCycles: -2, motifScale: 1, lineWidth: 2.2, twist: .25 }),
  preset('kaleido-feedback-inferno', 'Feedback Inferno', 'Molten neon folding into its own burning trails.', 'kaleidoscope', SOLAR, { input: 3, echo: .9, motif: 3, sectors: 5, motifScale: 1.5, lineWidth: 1.1, twist: .6, lens: .6, melt: .7 }),
  preset('hand-painted-film', 'Hand-painted Film', 'Wet dyes on clear film, veined with ink and lit from behind.', 'super8', ['#ff1f5a', '#ff9a00', '#0aa2ff', '#7a1cff', '#07030c', '#fff1c4'], { mode: 5, lampLight: 1, steps: 10, coverage: .93, texture: .7, roughness: .35, bleed: .5, erosion: .06, travel: .5, filmFps: 24, feedback: 0, emulsion: .3, scratches: .25, grain: .25, flicker: .08, weave: .15, halation: .5, vignette: .45, dust: .2 }),
  preset('chromatic-staircase', 'Chromatic Staircase', 'Glowing hand-painted terraces climbing right across the frame.', 'super8', ['#ff3d1f', '#ffb000', '#0a9bff', '#e0187a', '#0a0612', '#ffe9c0'], { lampLight: 1, fullFrame: 1, coverage: .96, scale: .7, steps: 9, texture: .7, erosion: .1, emulsion: .3, travel: .7, filmFps: 24, feedback: .2, halation: .45, vignette: .4, flicker: .08 }),
  preset('paint-destruction', 'Paint Destruction', 'Eroding pigment, dry brush strokes and decaying paint echoes over a lamp.', 'super8', ['#ff4a1a', '#ffae00', '#1a4dff', '#e01060', '#0c0714', '#ffe2b0'], { mode: 1, lampLight: 1, texture: 0.95, roughness: 0.85, feedback: 0.6, travel: 0.65, scratches: 0.15, emulsion: .85, lightLeak: .4, halation: .6, dust: .4, frameLines: .2, bleed: 0.2, erosion: 0.4, coverage: 0.98, scale: 1.3, filmFps: 24 }),
  preset('scratched-negative', 'Scratched Negative', 'Inverted stepped forms scored by shifting film scratches, running through the gate.', 'super8', ['#ff2a00', '#00d05f', '#0a30ff', '#85c300', '#05070c', '#ffe9c4'], { mode: 2, fullFrame: 1, scratches: 0.85, grain: 0.45, flicker: 0.15, weave: 0.4, filmFps: 12, feedback: 0.35, erosion: 0.5, texture: .9, gateMode: 2, sprockets: .85, frameLines: .85, pullDown: .9, dust: .65, hair: .6, lightLeak: .35, halation: .5, vignette: .6, coverage: .9, scale: 0.7, rotation: -1.2, steps: 7, travel: .7 }),
  preset('cut-out-collage', 'Cut-out Collage', 'Torn, glowing paper crowding the frame with offset echoes.', 'super8', ['#ff3d1f', '#ffb000', '#0a8cff', '#e0187a', '#0a0612', '#ffe9c0'], { mode: 3, lampLight: 1, steps: 8, coverage: 1, scale: .72, erosion: 0.2, texture: 0.8, roughness: 0.7, feedback: 0.7, feedbackZoom: .06, feedbackRotation: -0.08, filmFps: 12, travel: 0.7, gateMode: 1, gateInset: .025, emulsion: .35, halation: .4, vignette: .3 }),
  preset('painted-tunnel', 'Painted Tunnel', 'Scanned paint arches rush through a rolling shutter and break into stepped terraces.', 'super8', ['#f6b21c', '#1e4fd6', '#f0521c', '#ec8fb0', '#1b1726', '#f2efe8'], { mode: 4, steps: 10, coverage: 0.9, erosion: 0.12, texture: 0.8, textureScale: 1.1, roughness: 0.45, bleed: 0.15, travel: 0.6, cycles: 2, filmFps: 24, feedback: 0, rotation: 0, scratches: 0.12, grain: 0.15, flicker: 0.08, weave: 0.08, rollAmount: 0.7, rollBands: 30, rollOrigin: 1, rollSmear: 0.55, emulsion: 0.12, pullDown: 0, shutter: 0, lightLeak: 0, halation: 0.12, vignette: 0.08, lensSoftness: 0.05, colorFade: 0, dust: 0.12, hair: 0 }),
  preset('ember-cells', 'Ember Cells', 'Red, orange and yellow oil droplets of every size drifting on black.', 'liquid', LIQUID_PALETTE, { dropLight: 1, thickness: 1 }),
  preset('blue-hour', 'Blue Hour', 'Small red droplets and bright yellow floaters over deep blue.', 'liquid', ['#5a0018', '#ff1230', '#ff5a1e', '#ffcc1a', '#00a0ff', '#08086a'], { scale: 1.15, density: 0.12, crowding: 0, dimple: 0, floaters: .25, thickness: .95, farLayer: 0.3, farBlur: 1, rim: 0.2, drift: 0.5, dropLight: 1, sizeRange: 22 }),
  preset('ring-dish', 'Ring Dish', 'Large dished droplets: glowing rings around dark centres, loosely scattered.', 'liquid', ['#5c0004', '#ff2a0a', '#ff8a00', '#ffe03a', '#0070ff', '#040001'], { scale: 1.5, sizeRange: 8, density: 0.2, crowding: 0.85, dimple: 1, floaters: 0, thickness: 1.4, farLayer: 0.35, farBlur: 1, rim: 0.8, outline: 0.7, warp: 0.7, dropLight: 1 }),
  preset('clock-glass', 'Clock Glass', 'A glass dome presses the dish: droplets under it swell and burn yellow, then ease back.', 'liquid', ['#6a0010', '#f01228', '#ff7a0a', '#ffd83a', '#8a10ff', '#030004'], { press: 0.95, pressRadius: 0.46, pressPulse: 0.75, density: 0.75, thickness: .95, floaters: 0, crowding: 0.55, farLayer: 0.3, dropLight: 1, scale: 1.2 }),
  preset('magenta-marble', 'Magenta Marble', 'Folded sheets of magenta and violet dye with dark veins and a few stray droplets.', 'liquid', ['#3a0028', '#ff1436', '#ff6a00', '#ffe81a', '#e010c8', '#4418d8'], { wash: 1, vein: 0.5, scale: 0.9, density: 0.04, sizeRange: 10, crowding: 0, floaters: 0.1, farLayer: 0.35, farBlur: 0.3, thickness: 1.1, warp: 0.8, drift: 0.6, dropLight: 1 }),
  preset('molten-bloom', 'Molten Bloom', 'Droplets run together into scalloped yellow blobs ringed by satellites, over red and magenta dye.', 'liquid', ['#a00828', '#ff2a00', '#ff8a00', '#ffd21a', '#d00890', '#7a0828'], { merge: 0.95, scale: 1.7, sizeRange: 12, density: 0.95, thickness: 1.25, crowding: 0.5, wash: 0.7, vein: 0.3, floaters: 0.08, farLayer: 0.25, dimple: 0, rim: 0.6, warp: 0.8, dropLight: 1 }),
  preset('twin-orbit', 'Twin Orbit', 'A figure of eight woven from thirty lines, folding through itself like silk.', 'scope', ['#ff0090', '#ff2a00', '#90004a', '#200408', '#5a10ff', '#000000'], { figure: 1, ring: 0, radius: .55, fillFrame: 1, traces: 30, traceSpread: .5, drift: 1, tilt: .15, sway: .15, beamWidth: .8, intensity: 1.8, halo: .8, bloom: .8 }),
  preset('scope-laser-tunnel', 'Laser Tunnel', 'Rings of light rushing at you down a swaying tunnel.', 'scope', ['#20f0ff', '#2a50ff', '#0a18a0', '#103040', '#ff20c0', '#000000'], { figure: 0, ring: 0, radius: .6, fillFrame: 1, traces: 32, traceSpread: 1, traceNest: 1, drift: 0, tilt: .4, sway: .8, float: 1, beamWidth: 1, intensity: 2, halo: .8, bloom: .9, bloomSize: .4, depthFade: .4 }),
  preset('atom', 'Atom', 'Three wide ribbons of light slip through one another around a common centre.', 'scope', ['#ff1840', '#ff8a00', '#b00410', '#401008', '#ffe030', '#000000'], { figure: 3, ring: 0, radius: .5, fillFrame: 1, traces: 26, traceSpread: .35, drift: 1, tumbleY: 1, tilt: .6, sway: .2, beamWidth: .8, intensity: 1.8, halo: .8, bloom: .8 }),
  preset('ember-ring', 'Ember Ring', 'Loop inside loop, opening and closing like a molten eye.', 'scope', ['#ff3a10', '#ff9a00', '#c02800', '#402000', '#ffe860', '#000000'], { figure: 0, ring: 0, radius: .56, fillFrame: .8, traces: 26, traceSpread: .7, traceNest: .9, tilt: .5, drift: 1, overtones: .25, beamWidth: 1.6, intensity: 2, halo: 1, bloom: 1.2, bloomSize: .7, fringe: .25, depthFade: .35 }),
  preset('cyan-tangle', 'Cyan Tangle', 'A dense weave of cyan ribbon that never stops folding, with a violet edge.', 'scope', ['#20f0c0', '#1888ff', '#1020c0', '#103040', '#a030ff', '#000000'], { figure: 7, ring: 0, radius: .52, fillFrame: 1, traces: 14, traceSpread: .14, tilt: .4, drift: 1, tumbleY: 1, overtones: .3, wiggle: 0, wiggleFrequency: 64, wiggleBursts: .5, intensity: 1.6, beamWidth: .8, halo: .8, bloom: .8, bloomSize: .45, fringe: .7, depthFade: .75 }),
  preset('signal-burst', 'Signal Burst', 'A band of traces that breaks into bursts of signal, like speech made of light.', 'scope', ['#ff1890', '#9020ff', '#4a08c0', '#301040', '#20c0ff', '#000000'], { figure: 1, figureB: 3, morph: .5, hold: .4, ring: 0, radius: .5, fillFrame: 1, traces: 22, traceSpread: .22, tilt: .3, drift: 1, sway: .3, wiggle: .6, wiggleFrequency: 30, wiggleBursts: .7, intensity: 1.8, beamWidth: .8, halo: .9, bloom: .9, bloomSize: .5, fringe: .5 }),
  preset('morse-sphere', 'Morse Weave', 'Bright dashes race along ribbons that unfold from a knot into a star and back.', 'scope', ['#b0ff20', '#10d070', '#087048', '#203010', '#10b0ff', '#000000'], { figure: 4, figureB: 6, morph: 1, hold: .5, ring: 0, radius: .5, fillFrame: 1, traces: 14, traceSpread: .25, tilt: .5, drift: 1, dash: 1, dashCount: 28, dashLength: .35, dashSpeed: 3, intensity: 1.3, beamWidth: .9, halo: .9, bloom: .9, bloomSize: .4, fringe: .35, depthFade: .7 }),
  ...SMOKE_CLOUD_SCHEMES.map(look => preset(look.id, look.name, 'Fluid smoke and a million fine points around a dark heart and a torn ring.', 'smokecloud', look.palette, {})),
  ...EMBER_PALETTES.map(look => preset(look.id, look.name, 'Rolling smoke and outward-travelling filaments.', 'scope', look.palette, EMBER_BASE)),
  preset('petrol-slick', 'Petrol Slick', 'Folded bands of glossy oil that curl over each other on black water.', 'oil', ['#0a4bff', '#7a2bff', '#010208', '#00e0c0', '#06103a', '#ff3fc8'], { layout: 3, dome: 0, filaments: 0.9, thickness: 0.9, poolSize: 1.4, travel: 0.3, relativeRotation: 0.1 }),
  preset('projector-dye', 'Projector Dye', 'Pools of hot dye pressed over a projector lamp, with burning rims and loose droplets.', 'oil', ['#ff1f8f', '#ff6a00', '#050309', '#1b2cff', '#0a0640', '#ffc81a'], { layout: 4, dome: 0, poolSize: 1.2, coverage: 0.5, travel: 0.3, relativeRotation: 0.1 }),
  preset('acid-slide', 'Acid Slide', 'Fluorescent dye over violet light, with a glass lens pressing through it.', 'oil', ['#d4ff00', '#19ff8c', '#010208', '#5a12ff', '#14063a', '#00d5ff'], { layout: 4, dome: 1, lensSize: 0.27, poolSize: 1.6, coverage: 0.42, filaments: 0.8, cellSize: 1.3, travel: 0.3, relativeRotation: 0.15 }),
  preset('cobalt-tide', 'Cobalt Tide', 'Blue and turquoise oil sliding in deep folds under a glass lens.', 'oil', ['#234dff', '#05bdf5', '#04020f', '#2ff0b0', '#111044', '#a04bff'], { layout: 3, filaments: 0.35, poolSize: 1.1, deformation: 1, travel: 0.38, relativeRotation: 0.2, thickness: 1, lensSize: 0.26 }),
  preset('hot-marble', 'Hot Marble', 'Tight molten bands of pink, orange and violet, folding slowly.', 'oil', ['#ff1f6b', '#ff7a00', '#0a0106', '#ff3d00', '#3a0010', '#8a1cff'], { layout: 3, dome: 0, filaments: 1, poolSize: 1, deformation: 0.8, thickness: 0.8, travel: 0.25, relativeRotation: 0.1 }),
  preset('acrylic-pour', 'Acrylic Pour', 'Yellow paint poured over cyan, opening into laced cells that swell and close.', 'oil', ['#ffe600', '#ff9a00', '#0a0a12', '#00b8ff', '#00508f', '#ffffff'], { layout: 1, dome: 0, coverage: 0.55, cellSize: 2, ink: 0.85, thickness: 1, travel: 0.18, relativeRotation: 0.1, wetness: 1 }),
  preset('lace-ribbons', 'Lace Ribbons', 'Hot pink ribbons run edge to edge over deep violet, laced with dark threads.', 'oil', ['#ff2e93', '#ff8a3c', '#14020c', '#4a10d8', '#12023a', '#ffffff'], { layout: 2, dome: 0, coverage: 0.72, poolSize: 0.8, cellSize: 1.2, filaments: 0.9, ink: 0.8, thickness: 1, travel: 0.22, relativeRotation: 0.05, wetness: 1 }),
  preset('acid-tide', 'Acid Tide', 'Blue, turquoise and orchid silk rolling through the frame in deep folds.', 'surface', SILK, { style: 0, scale: 3.4, warp: 0.65, detail: 0.3, roundness: 0.7, relief: 0.2, bandLight: 1, turbulence: .3, softness: 0.25, contrast: 0.6, offset: 0.2, reveal: 0, delayShape: 0, delaySpread: 0.6, pause: 0.5 }),
  preset('combed-silk', 'Combed Silk', 'Thousands of fine threads combed around slow bends.', 'surface', NIGHT_FIRE, { style: 0, scale: 2.8, warp: 0.9, detail: 0.25, roundness: 0.8, relief: 0.2, bandLight: 1, threads: .85, turbulence: .5, contrast: 0.62, reveal: 0, delayShape: 2, delaySpread: 0.4, pause: 0.3 }),
  preset('solar-melt', 'Solar Melt', 'Hot glass in amber, scarlet and magenta, running and pooling.', 'surface', HOT_GLASS, { style: 2, scale: 3, warp: 0.6, detail: 0.28, roundness: 0.9, relief: 0.7, bandLight: 1, density: 1.3, softness: 0.3, contrast: 0.6, rotation: -0.18, offset: 0.08, reveal: 0, delayShape: 0, delaySpread: 0.5, pause: 0.4 }),
  preset('citrine-braids', 'Citrine Braids', 'Glowing ribbons that twist over and under each other.', 'surface', NIGHT_FIRE, { style: 0, variant: 1, scale: 4, warp: 0.28, roundness: 0.7, relief: 0.35, bandLight: 1, threads: .35, density: 0.9, stretch: 0.8, reveal: 0, delayShape: 0, delaySpread: 0.5, pause: 0.4 }),
  preset('ripple-glass', 'Ripple Glass', 'Rings of lit glass spreading from the centre.', 'surface', SILK, { style: 1, variant: 1, scale: 4, warp: 0.35, roundness: 0.85, relief: 0.35, bandLight: 1, density: 0.8, reveal: 0, delayShape: 1, delaySpread: 0.8, pause: 0.6 }),
  preset('vortex-pool', 'Vortex Pool', 'A curling pool of glowing contours that pulls you in.', 'surface', HOT_GLASS, { style: 1, variant: 2, scale: 4, warp: 0.25, roundness: 0.8, relief: 0.2, bandLight: 1, threads: .5, density: 1.15, stretch: 0.8, reveal: 0, delayShape: 1, delaySpread: 0.5, pause: 0.3 }),
  preset('coral-beads', 'Coral Beads', 'Fat molten beads, lit from inside, sliding past each other.', 'surface', HOT_GLASS, { style: 2, variant: 1, scale: 2.2, warp: 0.6, roundness: 1, relief: 0.9, bandLight: 1, density: 0.9, reveal: 0, delayShape: 0, delaySpread: 0.6, pause: 0.3 }),
  preset('satin-strands', 'Satin Strands', 'Long cables of light in amber, scarlet and magenta.', 'surface', HOT_GLASS, { style: 2, variant: 2, scale: 4, warp: 0.35, roundness: 0.95, relief: 0.9, bandLight: 1, density: 1.1, stretch: 1.1, reveal: 0, delayShape: 0, delaySpread: 0.5, pause: 0.3 }),
  preset('neon-knot', 'Neon Knot', 'A dark glass knot wrapped in racing neon hoops.', 'sculpture', NEON_ROOM, { form: 3, fold: 0.1, ridges: 0, opening: 0.55, twist: 0.4, thickness: 0.82, cameraPitch: 0.3, roughness: 0.2, metallic: 0.6, spin: 1, zoom: 2.05, sculptLight: 1, sculptLines: 1, sculptLineCount: 42, sculptLineTwist: 2, sculptLineRun: 6, sculptLineWidth: 0.17, sculptSwell: 0.35 }),
  preset('pearl-organism', 'Candy Organism', 'A curled form with tucked folds that catch every colour in the room.', 'sculpture', CANDY_ROOM, { fold: 0.72, ridges: 0.12, opening: 0.62, twist: -0.25, breath: 0.8, roughness: 0.1, metallic: 0.4, cameraPitch: 0.24, lightAngle: 0.5, zoom: 1.7, sculptLight: 1, sculptBands: 1.3, sculptSwell: 0.7, sculptRoll: 1, sculptCopies: 3, sculptGap: 0.7, sculptLag: 0.25 }),
  preset('pearl-bloom', 'Hot Bloom', 'Seven molten petals turning like a wheel.', 'sculpture', MOLTEN_ROOM, { form: 1, fold: 0.5, ridges: 0.1, opening: 0.7, lobes: 7, thickness: 0.45, curl: 0.7, twist: 0.45, breath: 0.7, cameraPitch: 0.26, roughness: 0.22, metallic: 0.4, shadowStrength: 0.6, shadowSoftness: 0.6, zoom: 1.85, sculptLight: 1, sculptBands: 0.7, sculptRoll: -1, sculptSwell: 0.5, sculptCopies: 2, sculptGap: 0.75, sculptLag: 0.25 }),
  preset('chrome-dahlia', 'Chrome Dahlia', 'Blue chrome dahlias nested one inside another, each opening late.', 'sculpture', CHROME_ROOM, { form: 1, fold: 0.6, ridges: 0.1, opening: 0.45, lobes: 11, thickness: 0.3, curl: 0.8, twist: -0.6, breath: 0.8, cameraPitch: 0.2, roughness: 0.16, metallic: 0.8, clearcoat: 0.9, lightAngle: -0.45, shadowStrength: 0.7, shadowSoftness: 0.6, zoom: 1.15, sculptLight: 1, sculptBands: 0.8, sculptRoll: 1, sculptCopies: 5, sculptGap: 0.42, sculptLag: 0.35, sculptSwell: 0.3 }),
  preset('aurora-ribbon', 'Aurora Ribbon', 'A twisted ribbon in lime, cyan and violet light.', 'sculpture', AURORA_ROOM, { form: 2, fold: 0.9, ridges: 0.08, opening: 0.1, twist: -1, lobes: 5, thickness: 0.7, curl: 0.9, asymmetry: 0.35, foldFrequency: 1.4, cameraPitch: 0.6, cameraYaw: 0.4, roughness: 0.2, metallic: 0.45, clearcoat: 0.9, lightAngle: -0.8, spin: -1, zoom: 2.1, sculptLight: 1, sculptSwell: 0.35, sculptBackdrop: 0.3 }),
  preset('liquid-trefoil', 'Liquid Trefoil', 'A liquid chrome knot with fat waves rolling through it.', 'sculpture', CANDY_ROOM, { form: 3, fold: 0.15, ridges: 0, opening: 0.55, twist: 0.4, thickness: 0.7, cameraPitch: 0.3, roughness: 0.18, metallic: 0.45, clearcoat: 0.9, lightAngle: 0.35, shadowStrength: 0.45, shadowSoftness: 0.6, spin: 1, zoom: 2.1, sculptLight: 1, sculptBands: 0.7, sculptSwell: 0.7, sculptCycle: 2 }),
  preset('pulse-flower', 'Pulse Flower', 'Rings of light pour out of a dark flower as its petals heave.', 'sculpture', NEON_ROOM, { form: 1, fold: 0.3, ridges: 0, opening: 0.6, lobes: 5, thickness: 0.4, curl: 0.8, twist: 0.8, breath: 0.5, zoom: 2.1, sculptLight: 1, sculptLines: 1, sculptLineCount: 26, sculptLineRun: 5, sculptLineWidth: 0.2, sculptRoll: 1, sculptSwell: 0.85, sculptCopies: 2, sculptGap: 1 }),
  preset('nested-orbits', 'Nested Orbits', 'Neon hoops inside neon hoops, each swinging a beat behind.', 'sculpture', ['#19ffa3', '#00c8ff', '#4a2bff', '#d42bff', '#ffe600', '#c6ff00'], { form: 2, fold: 0.35, ridges: 0, opening: 0.7, twist: 0.8, lobes: 4, thickness: 0.35, curl: 0.5, breath: 0.6, cameraPitch: 0.75, zoom: 0.95, sculptRoll: 1, sculptLight: 1, sculptLines: 1, sculptLineCount: 3, sculptLineTwist: 5, sculptLineRun: 3, sculptLineWidth: 0.24, sculptCopies: 5, sculptGap: 0.36, sculptLag: 0.4, sculptSwell: 0.3 }),
  preset('prism-foil', 'Prism Foil', 'An iridescent membrane with inflated lobes and tight travelling creases.', 'sculpture', FOIL_PALETTES[0].colors, {
    ...FOIL_MATERIALS[0].params, form: FOLDED_FOIL_FORM, foilBody: 1, foilMotion: 1, fold: .93, foldFrequency: 1.5,
    ridges: .72, thickness: .46, stretch: 1.13, curl: .58, asymmetry: .63, foilGather: .91, foilWidth: .36,
    foilDirection: -.96, foilTravel: .95, foilSparkle: .54, foilHighlightWidth: .36, lightPower: 1.13,
    foilOptics: .62, foilDispersion: .52, foilFlow: .87, foilColourTravel: .93,
    shadowStrength: .34, shadowSoftness: .56, foilBackground: 1, foilBackgroundAngle: 1.39,
    zoom: 1.39, cameraPitch: .12, cameraYaw: -.1,
  }),
  preset('foil-concertina', 'Concertina', 'A directional front gathers and releases a field of glossy pleats.', 'sculpture', FOIL_PALETTES[1].colors, {
    ...FOIL_MATERIALS[1].params, form: FOLDED_FOIL_FORM, foilMotion: 2, fold: .91, foldFrequency: .98,
    ridges: .21, thickness: .37, stretch: .84, curl: .36, asymmetry: .2, foilDirection: -.29,
    foilGather: .74, foilTravel: .95, foilHold: .54, foilWidth: .6, foilHighlightWidth: .24,
    lightPower: 1.19, zoom: 1.55, cameraPitch: .24, cameraYaw: .15,
  }),
  preset('prismatic-fold', 'Prismatic Fold', 'Luminous folded geometry arranged into a shifting neon kaleidoscope.', 'fractal', FRACTAL_PALETTE, { style: 0, zoom: 1.17, detail: .65, reveal: .38, depthLight: 1 }),
  preset('velvet-petals', 'Hot Petals', 'Overlapping petals in hot pink, orange and yellow.', 'fractal', HOT_SIGNAL, { style: 0, variant: 1, scale: 1.8, detail: 0.48, fold: 0.64, symmetry: 8, twist: -0.12, morph: 0.1, travel: 0.18, relief: 0.52, glow: 0.25, density: 0.8, lineWidth: 1.15, zoom: 1.24, reveal: .54, depthLight: 1 }),
  preset('luminous-weave', 'Luminous Weave', 'Fine interlocking ribbons in electric cyan, blue and violet.', 'fractal', ELECTRIC, { style: 0, variant: 2, scale: 2.2, detail: 0.7, fold: 0.4, symmetry: 6, twist: 0.34, morph: 0.1, travel: 0.3, density: 1.2, lineWidth: 0.8, relief: 0.58, glow: 0.18, zoom: 1.19, reveal: .28 }),
  preset('velvet-julia', 'Lime Julia', 'Intricate Julia filigree in lime, green and cyan.', 'fractal', ['#c6ff00', '#5cff5c', '#00ff9c', '#00e5ff', '#9cff2e', '#04120a'], { style: 1, variant: 0, scale: 1.55, detail: 0.7, fold: 0.42, twist: -0.16, morph: 0.07, travel: 0.08, offset: 0.32, relief: 0.52, glow: 0.16, contrast: 0.5, cameraPitch: 0.12, juliaReal: -0.74543, juliaImag: 0.11301, density: 0.9, trap: 0.55, zoom: 1.46, outside: 0.49, depthLight: 1 }),
  preset('coral-mandala', 'Coral Mandala', 'Radial Julia branches gathered into an amber, scarlet and magenta mandala.', 'fractal', SOLAR, { style: 1, variant: 1, scale: 1.65, detail: 0.75, fold: 0.45, symmetry: 8, twist: 0.08, morph: 0.08, travel: 0.1, offset: 0.12, relief: 0.42, glow: 0.14, contrast: 0.52, juliaReal: -0.4, juliaImag: 0.6, density: 0.75, trap: 0.62, lineWidth: 1.1, exposure: 1.25, zoom: 1.8, zoomFlight: 0.5, depthLight: 1 }),
  preset('spiral-garden', 'Spiral Garden', 'Curling Julia tendrils in hot pink, orange and yellow.', 'fractal', ['#ff2e93', '#ff5a1f', '#ffcc00', '#ff4fd8', '#ff8a00', '#14020c'], { style: 1, variant: 2, scale: 1.75, detail: 0.8, fold: 0.55, twist: 0.16, morph: 0.06, travel: 0.08, offset: 0.2, relief: 0.5, glow: 0.12, contrast: 0.55, juliaReal: -0.70176, juliaImag: -0.3842, density: 1.15, trap: 0.48, lineWidth: 0.9, exposure: 1.3, zoom: 1.6, zoomFlight: 0.4, outside: 0.6, depthLight: 1 }),
  preset('abyssal-cathedral', 'Abyssal Cathedral', 'Folded architecture in cyan light with yellow edges.', 'fractal', CYAN_YELLOW, { style: 2, variant: 0, scale: 1.9, detail: 0.42, fold: 0, twist: 0.08, morph: 0.08, travel: 0.18, offset: .38, relief: 0.98, glow: 0.06, contrast: 0.5, cameraYaw: 0.65, cameraPitch: 0.35, boxScale: 2.2, boxRadius: 0.35, roughness: 0.42, density: 0.55, exposure: 1.8, lightAngle: -0.7, approach: 1, depthLight: 1, zoom: 2, evolution: .72 }),
  preset('ivory-vault', 'Candy Vault', 'Smooth sphere folds in candy pink, cyan and yellow.', 'fractal', CANDY, { style: 2, variant: 1, scale: 1.85, detail: 0.32, fold: 0.12, twist: -0.08, morph: 0.06, travel: 0.08, relief: 0.96, glow: 0.04, contrast: 0.5, cameraYaw: 0.55, cameraPitch: 0.32, boxScale: 1.85, boxRadius: 0.4, roughness: 0.55, density: 0.8, lightAngle: -0.45, exposure: 1.6, approach: 1, depthLight: 1, zoom: 2, evolution: .72 }),
  preset('chromatic-lattice', 'Chromatic Lattice', 'Open recursive lattice with crisp neon edges.', 'fractal', NEON_STRATA, { style: 2, variant: 2, scale: 2, detail: 0.42, fold: 0, twist: 0.08, morph: 0.08, travel: 0.08, relief: 0.98, glow: 0.05, contrast: 0.5, cameraYaw: -0.35, cameraPitch: 0.3, boxScale: 2.2, boxRadius: 0.35, roughness: 0.32, density: 0.8, lightAngle: -0.8, exposure: 1.7, approach: 1, depthLight: 1, zoom: 2, evolution: .72 }),
  preset('ink-lace', 'Ink Lace', 'Fine recursive lace in cyan and yellow on black.', 'fractal', CYAN_YELLOW, { style: 0, variant: 0, colorMode: 1, colorMix: 0.8, scale: 1.9, detail: 0.65, symmetry: 8, fold: 0.5, lineWidth: 0.85, relief: 0.5, glow: 0.12, contrast: 0.48, density: 0.8, zoom: 1.25, reveal: .25, depthLight: 1 }),
  preset('ember-julia', 'Ember Julia', 'Julia filigree mapped into crisp amber, scarlet and magenta contour bands.', 'fractal', SOLAR, { style: 1, variant: 0, colorMode: 2, colorSteps: 8, colorMix: .35, scale: 1.55, detail: 0.7, fold: 0.42, twist: -0.16, morph: 0.07, travel: 0.08, offset: 0.12, relief: 0.52, glow: 0.16, contrast: 0.5, cameraPitch: 0.12, juliaReal: -0.74543, juliaImag: 0.11301, density: 0.9, trap: 0.55, zoom: 1.5, outside: 0.48, depthLight: 1 }),
  preset('unfolding-rose', 'Unfolding Rose', 'Scarlet and acid-green lace reorganises into successive petals and inner rosettes.', 'fractal',
    ['#ffbf3a', '#f83659', '#f332ab', '#7134ed', '#58d943', '#130820'],
    { style: 0, variant: 1, scale: 2.19, symmetry: 8, fold: .54, detail: .52, twist: -.12, morph: .16, travel: .05, relief: .68, glow: .26, lineWidth: 1.48, zoom: 1.12, reveal: .94, cutout: 1, density: 1.34, exposure: 1.31 }),
  preset('electric-coast', 'Electric Coast', 'Cyan and ultramarine light runs along branching Julia contours.', 'fractal',
    ['#a2fff0', '#16e2ef', '#3269ee', '#b388ff', '#d3f9fc', '#05162a'],
    { style: 1, variant: 2, scale: 1.41, detail: .68, fold: .58, twist: .17, morph: .025, travel: .12, offset: .27, relief: .36, glow: .36, contrast: .53, juliaReal: -.70176, juliaImag: -.3842, trap: .68, lineWidth: 1.65, zoom: 1.44, zoomFlight: .36, outside: .14, reveal: .92, cutout: 1, exposure: 1.65, depthLight: 1 }),
  preset('cathedral-passage', 'Cathedral Passage', 'A held view of a folded vault gives way to a close approach through bands of amber and teal light.', 'fractal',
    ['#46d9ce', '#115668', '#3b2272', '#ba5c37', '#ffc765', '#f5dfad'],
    { style: 2, variant: 1, scale: 1.8, detail: .52, fold: .09, twist: .035, morph: .015, travel: .1, offset: .32, relief: .96, glow: .28, cameraYaw: .16, cameraPitch: .21, zoom: 2, boxScale: 2.12, boxRadius: .37, roughness: .32, density: .76, lightAngle: -.85, exposure: 1.6, passage: 1, depth: .74, depthLight: 1 }),
  preset('neon-passage', 'Neon Passage', 'Twin streams of neon beads accelerate into a single luminous throat.', 'fractal',
    ['#85fff8', '#1857ff', '#8332ff', '#fa184e', '#ff9b1a', '#b9fa32'],
    { style: 3, variant: 0, scale: 1.46, symmetry: 8, fold: .7, detail: .6, travel: .29, twist: .37, depth: .76, reveal: .56, density: .85, lineWidth: 1.16, cutout: 1, glow: .44, relief: .64, exposure: 1.23 }),
  preset('glass-spiral', 'Glass Spiral', 'A small disc of coloured fans grows into the next full mosaic.', 'fractal',
    ['#f4b72e', '#ee493a', '#c2251d', '#1d68e8', '#12c8c2', '#19a176'],
    { style: 3, variant: 1, scale: 1.54, symmetry: 7, fold: .62, detail: .48, travel: .04, twist: .58, depth: .42, reveal: .81, density: .86, lineWidth: .91, cutout: 1, glow: .13, relief: .68, exposure: 1.16 }),
  preset('afterlight', 'Afterlight', 'An upright beam carries expanding crowns and a second bloom below.', 'fractal',
    ['#ffe5a5', '#ff855c', '#db4f9c', '#534de4', '#3ee7da', '#8bdfdc'],
    { style: 3, variant: 2, scale: 1.34, symmetry: 10, fold: .55, detail: .7, travel: .09, twist: -.11, offset: .015, depth: .62, reveal: .92, afterglow: .86, density: .74, lineWidth: 1.27, cutout: 1, glow: .55, relief: .55, exposure: 1.28 }),
];


// Flat colour & outlines: saturated palettes, hard bands and constant-width
// contour lines for cartoon-style projection mapping. Motion comes from the
// source field; palette cycling is left to the artist because it switches the
// colour of whole flat areas at once.
export const FLAT_LOOK_IDS = ['neon-strata', 'acid-drip', 'pop-portal', 'contour-pop', 'pour-lace'];
PRESETS.push(
  preset('neon-strata', 'Neon Strata', 'Saturated strata flow through black-lined bands.', 'surface', NEON_STRATA, { style: 0, variant: 0, scale: 3.2, warp: 0.55, detail: 0.35, roundness: 0.7, relief: 0, softness: 0, contrast: 0.7, offset: 0.2, reveal: 0, toonMix: 1, toonBands: 6, toonOutline: 4, delayShape: 2, delaySpread: 0.7, pause: 0.5 }),
  preset('acid-drip', 'Acid Drip', 'Acid colour melts downward in outlined drips.', 'surface', ACID_DRIP, { style: 2, variant: 0, scale: 3, warp: 0.5, detail: 0.25, roundness: 0.9, relief: 0, softness: 0, contrast: 0.75, offset: 0.1, reveal: 0, toonMix: 1, toonBands: 5, toonOutline: 5, delayShape: 1, delaySpread: 0.35, pause: 0.35 }),
  preset('pop-portal', 'Pop Portal', 'Concentric neon rings pull inward through a portal.', 'surface', POP_PORTAL, { style: 3, variant: 0, scale: 4.5, warp: 0.3, roundness: 0.8, relief: 0, density: 1.2, contrast: 0.7, reveal: 0, toonMix: 1, toonBands: 8, toonOutline: 3, toonOutlineColor: 6, delayShape: 1, delaySpread: 0.5, pause: 0.4 }),
  preset('contour-pop', 'Contour Pop', 'Terraced contours as flat poster colour.', 'surface', NEON_STRATA, { style: 1, variant: 0, scale: 3.6, warp: 0.35, roundness: 0.75, relief: 0, density: 1, contrast: 0.7, reveal: 0, toonMix: 1, toonBands: 7, toonOutline: 3, delayShape: 1, delaySpread: 0.6, pause: 0.5 }),
  preset('pour-lace', 'Pour Lace', 'Acrylic-pour yellow and cyan with dark lacing.', 'surface', POUR, { style: 0, variant: 1, scale: 2.6, warp: 0.8, detail: 0.6, turbulence: 0.35, roundness: 0.85, relief: 0, softness: 0, contrast: 0.75, reveal: 0, toonMix: 1, toonBands: 4, toonSoftness: 0.05, toonOutline: 2.5, delayShape: 0, delaySpread: 0.4, pause: 0.3 }),
);

PRESETS.push(...MORPH_LOOKS.map(look => preset(look.id, look.name, MORPH_DESCRIPTION, 'morphogen', morphSwatch(look.params.palette), look.params)));
PRESETS.push(...MERIDIAN_LOOKS.map(look => preset(look.id, look.name, look.description, 'meridian', look.palette, { colourPalette: 0, colourPeakPalette: 0, ...look.params })));

/** Two Surface showcases for the feedback and time-displacement finishes. */
export const FINISH_SHOWCASE_IDS = ['recursion-tunnel', 'time-terraces'];
PRESETS.push(
  preset('recursion-tunnel', 'Recursion Tunnel', 'Lit frames nest inside each other and turn into the distance.', 'surface', NIGHT_FIRE, { style: 0, variant: 0, scale: 2.4, warp: 0.55, detail: 0.2, roundness: 0.8, relief: 0.2, bandLight: 1, contrast: 0.62, offset: 0.2, reveal: 0, echo: 0.95, echoZoom: 0.9, echoRotate: 1.5, echoHue: 0, echoFrame: 0.72, echoBlend: 1 }),
  preset('time-terraces', 'Time Terraces', 'Silk cut into terraces, each a moment further in the past.', 'surface', SILK, { style: 0, variant: 0, scale: 3, warp: 0.75, detail: 0.25, roundness: 0.7, relief: 0.2, bandLight: 1, contrast: 0.6, offset: 0.2, reveal: 0, cycles: 4, rotation: 1.2, slitShift: 1, slitSpan: 60, slitShape: 0, slitSlices: 12 }),
  preset('offset-fold', 'Offset Fold', 'Coral and magenta bands fold around a tilted opening.', 'surface',
    FOLD_PALETTES[0].colors,
    { style: SURFACE_FOLD, cycles: 4, softness: .1, contrast: .35 }),
  preset('satin-fold', 'Satin Fold', 'Broad folds of lit satin sliding past each other.', 'surface',
    ['#ff5a3c', '#ff2f92', '#d81fff', '#5a12d8', '#12032e', '#ff8a5c'],
    { style: SURFACE_FOLD, cycles: 4, softness: .1, contrast: .45, foldSize: 1.3, foldSpacing: .7, foldSatin: .5, foldInnerFlow: .5, foldPath: 2, foldPathAmount: .14, foldRollOff: .5, foldBrightness: .3 }),
  preset('fold-wall-sweep', 'Fold Wall Sweep', 'A bright S-curve sweeps horizontally across a wide wall.', 'surface',
    FOLD_PALETTES[4].colors, { style: SURFACE_FOLD, foldShape: 2, foldTilt: 1.36, foldSize: 1.85,
      foldPath: 1, foldPathAmount: .18, foldInnerFlow: .55, foldInnerStretch: .5, foldSatin: .4, foldRollOff: .5, foldBrightness: .48, cycles: 2 }),
  preset('fold-satin-column', 'Fold Satin Column', 'A tall, slow opening with a soft satin highlight for narrow surfaces.', 'surface',
    FOLD_PALETTES[2].colors, { style: SURFACE_FOLD, foldTilt: .08, foldStretch: 1.8, foldSize: 1.27,
      foldInnerFlow: .5, foldInnerStretch: .72, foldSatin: .65, foldRollOff: .6, foldBrightness: .35, cycles: 2 }),
  preset('fold-edge-entry', 'Fold Edge Entry', 'A folding spiral drifts into the picture from beyond the right edge.', 'surface',
    FOLD_PALETTES[1].colors, { style: SURFACE_FOLD, foldShape: 3, foldX: 1.13, foldPath: 1, foldPathAmount: .45,
      foldSize: .96, foldInnerFlow: .6, foldInnerStretch: .42, foldSatin: .42, foldRollOff: .55, foldBrightness: .52, cycles: 3 }),
);

/**
 * Finish presets set only the feedback, time-displacement and glow controls, so they
 * apply to the selected layer of any kind that supports them. Applying one
 * resets the other finish controls, so finishes replace each other. Colour
 * balance and Key are not finish controls here: they stay as the artist set them.
 */
/** `effect`: an example of an effect, under that heading. */
export interface FinishLook { id: string; name: string; description: string; params: Record<string, number>; effect?: string }
export const FINISH_LOOKS: FinishLook[] = [
  { id: 'finish-none', name: 'No finish', description: 'Turns feedback, time displacement, glow, print screen, colour split, gradient and strata off, and the effect examples. Colour balance and Key stay.', params: {} },
  { id: 'finish-tunnel', name: 'Tunnel', description: 'The layer becomes a frame that nests inside itself and turns into the distance. Best on full-frame sources.', params: { echo: 0.95, echoZoom: 0.9, echoRotate: 1.5, echoHue: 6, echoFrame: 0.62, echoBlend: 1 } },
  { id: 'finish-bloom-echo', name: 'Bloom Echo', description: 'A centre window streams outward, leaving colour-shifted echoes.', params: { echo: 0.85, echoZoom: 1.035, echoRotate: -1, echoHue: 9, echoBlend: 2, echoWindow: 0.35 } },
  { id: 'finish-glitch-tunnel', name: 'Glitch Tunnel', description: 'A centre window streams outward in stepped rings that streak, break into blocks and crunch into primary colour.', params: { echo: 1, echoBlend: 1, echoEdge: 0.6, echoWindow: 0.5, echoSquare: 0.7, echoRound: 0.25, echoZoom: 1.05, echoLens: 0.15, echoStreak: 0.4, echoStreakAxis: 1, echoBlock: 8, echoCrush: 0.7, echoHue: 12, echoSlip: 0.25 } },
  { id: 'finish-melt', name: 'Melt', description: 'Echoes slide downward and melt along their own slopes.', params: { echo: 0.9, echoZoom: 1, echoDriftY: -0.006, echoMelt: 0.7, echoHue: -4 } },
  { id: 'finish-terraces', name: 'Terraces', description: 'Horizontal bands, each a moment further in the past.', params: { slitShift: 1, slitSpan: 60, slitShape: 0, slitSlices: 9 } },
  { id: 'finish-block-shuffle', name: 'Block Shuffle', description: 'Blocks that each run at their own delay.', params: { slitShift: 1, slitSpan: 90, slitShape: 4, slitSlices: 8, slitBlocks: 5 } },
  { id: 'finish-ring-delay', name: 'Ring Delay', description: 'Rings lag outward in smooth waves while the delay sweeps once per loop.', params: { slitShift: 1, slitSpan: 60, slitShape: 2, slitSlices: 16, slitSmooth: 1, slitScroll: 1 } },
  { id: 'finish-time-vortex', name: 'Time Vortex', description: 'Rings of time that turn and shrink inward, with colours trailing apart.', params: { slitShift: 1, slitSpan: 60, slitShape: 2, slitSlices: 16, slitSmooth: 1, slitTwist: .5, slitZoom: .2, slitChroma: .25 } },
  { id: 'finish-ghost-median', name: 'Ghosts', description: 'Anything that moves fades away and only what stays put remains, with faint ghosts of the rest.', params: { slitShift: 1, slitSpan: 60, slitMode: 2, slitSlices: 9, slitReach: .4 } },
  { id: 'finish-long-exposure', name: 'Long Exposure', description: 'The brightest light of the last few frames is kept, so moving lights draw short trails.', params: { slitShift: 1, slitSpan: 16, slitMode: 4, slitSlices: 8 } },
  { id: 'finish-premonition', name: 'Premonition', description: 'Echoes of what is about to happen, fading into the future of the loop.', params: { slitShift: 1, slitSpan: 24, slitMode: 1, slitDirection: 1, slitSlices: 8, slitDecay: .7 } },
  { id: 'finish-brightness-time', name: 'Brightness Time', description: 'Bright parts stay in the present and dark parts are delayed, in a smooth smear.', params: { slitShift: 1, slitSpan: 60, slitShape: 5, slitSlices: 16, slitSmooth: 1 } },
  { id: 'finish-soft-glow', name: 'Soft Glow', description: 'Bright areas spill a gentle halo.', params: { glowMix: 0.8, glowThreshold: 0.6, glowSize: 0.4 } },
  { id: 'finish-dream-haze', name: 'Dream Haze', description: 'The whole layer swims in a wide, soft haze.', params: { glowMix: 1.2, glowThreshold: 0.15, glowSize: 0.9 } },
  { id: 'finish-hot-highlights', name: 'Hot Highlights', description: 'Only the hottest points flare, tight and strong.', params: { glowMix: 1.5, glowThreshold: 0.8, glowSize: 0.2 } },
  { id: 'finish-glowing-trails', name: 'Glowing Trails', description: "Bloom Echo's outward trails, each one glowing.", params: { echo: 0.85, echoZoom: 1.035, echoRotate: -1, echoHue: 9, echoBlend: 2, echoWindow: 0.35, glowMix: 0.9, glowThreshold: 0.5, glowSize: 0.6 } },
  { id: 'finish-neon-map', name: 'Neon Map', description: 'Brightness recoloured onto a neon gradient.', params: { gradMix: 1, gradPalette: 1 } },
  { id: 'finish-anamorphic', name: 'Anamorphic', description: 'Bright points stretch into long streaks of light.', params: { glowMix: .5, glowThreshold: .95, glowSize: .15, glowStreak: 2 } },
  { id: 'finish-halftone', name: 'Halftone', description: 'Round dots in the layer\'s own colour, the screen at 45°.', params: { printMix: 1, printType: 0, printSize: 8, printAngle: 45 } },
  { id: 'finish-fine-halftone', name: 'Fine Halftone', description: 'Small classic dots that join into a checkerboard in the midtones.', params: { printMix: 1, printDot: 1, printSize: 4, printAngle: 45 } },
  { id: 'finish-engraving', name: 'Engraving', description: 'Parallel lines that swell in the light and thin in the dark.', params: { printMix: 1, printType: 1, printSize: 6, printAngle: 30 } },
  { id: 'finish-comic-process', name: 'Comic Process', description: 'Four ink screens overprinted at their classic angles.', params: { printMix: 1, printSize: 7, printColour: 3 } },
  { id: 'finish-strata', name: 'Strata', description: 'Glowing contour lines in the layer\'s own colours pile up over the bright areas and flow up and down from the middle.', params: { strataAmount: 1, glowMix: .55, glowThreshold: .35, glowSize: .35 } },
  { id: 'finish-strata-fountain', name: 'Strata Fountain', description: 'Neon lines fan up out of the bottom edge and stream past the top.', params: { strataAmount: 1, strataShape: 1, strataCentreY: -.7, strataPivot: -.6, strataDensity: .55, strataColours: 1, strataSpread: .8, strataFlow: 40, glowMix: .6, glowThreshold: .35, glowSize: .4 } },
  { id: 'finish-strata-spectrum', name: 'Strata Spectrum', description: 'Broad ribbons of the whole spectrum sweep sideways off the shape.', params: { strataAmount: 1, strataAngle: 0, strataDensity: .32, strataWidth: 3, strataFill: .45, strataColours: 10, strataSpread: 1.6, glowMix: .4, glowThreshold: .4, glowSize: .4 } },
  { id: 'finish-strata-wire', name: 'Strata Wire', description: 'Hair-thin lines on black with no fill, like a contour map.', params: { strataAmount: 1, strataAngle: 60, strataDensity: .5, strataWidth: 1, strataFill: 0, strataCarry: 0, strataSpread: .4, glowMix: .3, glowThreshold: .4, glowSize: .2 } },
  { id: 'finish-strata-sparkle', name: 'Strata Sparkle', description: 'So many lines that the brightest areas break into glitter.', params: { strataAmount: 1, strataShape: 1, strataDensity: 1, strataWidth: .7, strataFill: .3, strataDots: 1, strataColours: 3, strataFlow: 60, glowMix: .5, glowThreshold: .5, glowSize: .3 } },
  { id: 'finish-strata-halo', name: 'Strata Halo', description: 'Rings of light grow out of the middle and repeat to the edges.', params: { strataAmount: 1, strataShape: 1, strataCentreY: 0, strataPivot: -1, strataDensity: .4, strataWidth: 2.5, strataCarry: .7, strataSpread: .7, glowMix: .6, glowThreshold: .35, glowSize: .5 } },
  { id: 'finish-rgb-raster', name: 'RGB Raster', description: 'Red, green and blue dot screens that add up to the layer\'s colour.', params: { printMix: 1, printSize: 9, printColour: 2 } },
  { id: 'finish-bitmap-dither', name: 'Bitmap Dither', description: 'Hard square cells in an 8×8 ordered dither.', params: { printMix: 1, printType: 2, printSize: 3, printMatrix: 2, printAngle: 0 } },
  { id: 'finish-halftone-edges', name: 'Halftone Edges', description: 'Dots only along the layer\'s edges; the rest stays smooth.', params: { printMix: 1, printSize: 8, printAngle: 45, printArea: 1, printEdgeWidth: 16 } },
  ...Object.entries(EFFECT_LOOKS).flatMap(([effect, looks]) => looks.map(look => ({ ...look, id: `effect-${look.name.toLowerCase().replaceAll(' ', '-')}`, effect }))),
];
// Colour balance and Key are the artist's own grade and cut-out, so looks leave them and their routes alone.
const FINISH_LOOK_KEYS = [...FEEDBACK_KEYS, ...SLIT_KEYS, ...GLOW_KEYS, ...PRINT_KEYS, ...SPLIT_KEYS, ...GRADIENT_KEYS, ...STRATA_KEYS];
/** Every setting of the effects that have examples: one example replaces another. */
const EXAMPLE_KEYS = EXTRAS.filter(e => e.label in EFFECT_LOOKS).flatMap(e => e.keys);
/** Whether the layer takes finishes at all or, with an id, that finish: echo,
 * time and glow looks need a layer that supports them. */
export function finishSupported(layer: Pick<Layer, 'kind' | 'params'>, finishId?: string): boolean {
  const look = FINISH_LOOKS.find(item => item.id === finishId);
  if (!look) return true;
  if (ownsStrata(layer) && 'strataAmount' in look.params) return false;
  if ('echo' in look.params && (kaleidoscopeOwnsEcho(layer) || !supportsFeedback(layer))) return false;
  return (supportsSlitScan(layer) || !('slitShift' in look.params)) && (supportsGlow(layer) || !GLOW_KEYS.some(key => key in look.params));
}
export function applyFinish(layer: Layer, finishId: string): Layer {
  const look = FINISH_LOOKS.find(item => item.id === finishId);
  if (!look) throw new Error(`Unknown finish: ${finishId}`);
  if (!finishSupported(layer, finishId)) throw new Error(`${look.name} cannot be applied to this layer.`);
  const next = structuredClone(layer), defaults = parameterDefinitions(layer.kind);
  const keepEcho = kaleidoscopeOwnsEcho(layer);
  // The Strata instrument's lines are its own, not a finish to clear.
  const keepStrata = ownsStrata(layer);
  // The other finishes leave an effect added by hand alone.
  for (const key of look.effect || finishId === 'finish-none' ? [...FINISH_LOOK_KEYS, ...EXAMPLE_KEYS] : FINISH_LOOK_KEYS) { if ((keepEcho && key === 'echo') || (keepStrata && STRATA_KEYS.includes(key))) continue; next.params[key] = defaults.find(d => d.key === key)!.default; delete next.modulations[key]; next.links = next.links?.filter(l => l.target !== key); }
  Object.assign(next.params, look.params);
  // The rack goes with its effects, and so does the sound on their controls in Play.
  next.links = next.links?.filter(l => !isHandTarget(l.target) || isHandOf(l.target, 'src'));
  if (!next.links?.length) delete next.links;
  // What a switch would put back belonged to the finish this one replaces.
  delete next.rack; delete next.order;
  return next;
}

/** Retired effect families; their layers are dropped when an older project is opened. */
export const RETIRED_KINDS: readonly string[] = ['caustic', 'magnetic', 'loom', 'reef', 'prism', 'veils', 'currents'];
/** Kinds whose control defaults must stay neutral for old files open on this look instead. */
export function createLayer(kind: LayerKind): Layer {
  if (!(kind in DEFINITIONS)) throw new Error(`Unknown layer kind: ${String(kind)}`);
  return {
    id: crypto.randomUUID(),
    name: INSTRUMENTS.find(i=>i.kind===kind)?.name ?? (kind === 'surface' ? 'Chromatic Field' : kind === 'sculpture' ? 'Pearl Sculpture' : kind === 'fractal' ? 'Prismatic Fractal' : kind === 'oil' ? 'Oil Slides' : kind === 'liquid' ? 'Liquid Light' : kind === 'smokecloud' ? 'Smoke Cloud' : kind === 'scope' ? 'Oscilloscope' : kind === 'meridian' ? 'Meridian' : kind === 'morphogen' ? 'Morphogen' : kind === 'super8' ? 'Super 8 Paint' : kind === 'graphic' ? 'Graphic Patterns' : kind === 'orbital' ? 'Orbital Chroma' : kind === 'kaleidoscope' ? 'Kaleidoscope' : 'Image'),
    kind, visible: true, opacity: 1, blend: 'normal',
    transform: { x: 0, y: 0, scale: 1, rotation: 0 },
    mask: { kind: 'none', softness: 0.15, invert: false, size: 0.8 },
    params: { ...defaultParams(kind), ...(isInstrument(kind) ? INSTRUMENTS.find(i=>i.kind===kind)!.looks[0].params : kind === 'graphic' ? GRAPHIC_LOOKS[0].params : kind === 'morphogen' ? MORPH_LOOKS[0].params : kind === 'super8' ? SUPER8_PROJECTOR_LOOK : kind === 'fractal' ? { evolution: FRACTAL_EVOLUTION } : {}), seed: 1729 },
    palette: [...(isInstrument(kind) ? (INSTRUMENTS.find(i=>i.kind===kind)!.looks[0].palette ?? INSTRUMENTS.find(i=>i.kind===kind)!.palette) : kind === 'smokecloud' ? SMOKE_CLOUD_SCHEMES[0].palette : kind === 'sculpture' ? SCULPTURE_PALETTE : kind === 'fractal' ? FRACTAL_PALETTE : kind === 'oil' ? OIL_PALETTE : kind === 'liquid' ? LIQUID_PALETTE : kind === 'scope' ? SCOPE_PALETTE : kind === 'meridian' ? MERIDIAN_PALETTE : kind === 'morphogen' ? morphSwatch(MORPH_LOOKS[0].params.palette) : kind === 'super8' ? SUPER8_PALETTE : kind === 'graphic' ? GRAPHIC_LOOKS[0].palette : kind === 'orbital' ? ORBIT_PALETTES[0].colors : DEFAULT_PALETTE)], modulations: {},
  };
}

export function createProject(): Project {
  return {
    schemaVersion: 1, id: crypto.randomUUID(), name: 'Untitled composition', seed: 1729,
    duration: 10, fps: { num: 30, den: 1 }, width: 3840, height: 2160,
    background: '#100d1c', transparent: false,
    layers: [applyPreset(createLayer('surface'), 'acid-tide')],
  };
}

export function applyPreset(layer: Layer, presetId: string): Layer {
  const selected = PRESETS.find((item) => item.id === presetId);
  if (!selected) throw new Error(`Unknown preset: ${presetId}`);
  if (selected.kind !== layer.kind) throw new Error(`Preset ${selected.name} requires a ${selected.kind} layer.`);
  const { usual: _last, ...kept } = structuredClone(layer), start = createLayer(layer.kind).params;
  const params = selected.kind === 'meridian' ? meridianPresetParams(selected, layer) : { ...selected.params, seed: layer.params.seed ?? 1729 };
  const usual = Object.fromEntries(Object.entries(params).filter(([key, value]) => (key !== 'seed' || selected.kind === 'meridian') && !key.startsWith('seedSlot') && value !== start[key]));
  return { ...kept, name: selected.name, palette: [...selected.palette], params, modulations: {}, ...(Object.keys(usual).length ? { usual } : {}) };
}

/** A Meridian preset is its composition, so it brings its own seed. The performer's seed bank stays. */
function meridianPresetParams(preset: Preset, layer: Layer): Record<string, number> {
  const params = { ...preset.params };
  for (let slot = 0; slot < 8; slot++) params[`seedSlot${slot}`] = layer.params[`seedSlot${slot}`] ?? 0;
  return params;
}

export function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A slider's fine step: a tenth of its step, or 1 for whole-number controls. */
export function fineStep(d: ParameterDefinition): number { return d.step === 1 ? 1 : d.step / 10; }
/** Snaps to the grid of `step` from the control's minimum, then clamps. The one rule the sliders, the macro dials and the file check share. */
export function snapParameter(d: ParameterDefinition, n: number, step = d.step): number {
  if (Math.abs(n - d.default) <= step / 2) return d.default;
  return Math.min(d.max, Math.max(d.min, Number((d.min + Math.round((n - d.min) / step) * step).toFixed(7))));
}
export const MACRO_PINS_MAX = 16;
export const MACRO_SLOTS = ['A', 'B', 'C', 'D'] as const;
/** The controls of a kind that can sit on a macro bar: every setting except buttons that act on a press. */
export function macroDefinitions(kind: LayerKind): ParameterDefinition[] { return DEFINITIONS[kind].filter(d => !d.momentary).map(d => ({ ...d })); }

/** The most links one layer keeps. */
const LAYER_LINKS_MAX = 96;
/** Links that cannot be read, or that name a setting this layer does not have, are left out: the look still opens. */
function linksState(input: unknown, targets: readonly string[]): Link[] {
  if (!Array.isArray(input)) return [];
  const ids = new Set<string>();
  return input.slice(0, LAYER_LINKS_MAX).flatMap(raw => {
    const link = readLinkWith(raw, target => targets.includes(target) || isClockTarget(target) || isHandTarget(target));
    if (!link || ids.has(link.id)) return [];
    ids.add(link.id);
    return [link];
  });
}

/**
 * A layer's macro bar as read from a file: unknown, repeated or excess pins and stray snapshot values are dropped.
 * An empty list is the maker's own empty bar and is kept; undefined (the kind's default pins) when the field is
 * missing or damaged, or when none of its pins is left.
 */
function macrosState(input: unknown, kind: LayerKind): LayerMacros | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.pins)) return undefined;
  if (!raw.pins.length) return { pins: [] };
  const defs = macroDefinitions(kind), pins: string[] = [];
  for (const key of raw.pins) if (typeof key === 'string' && defs.some(d => d.key === key) && !pins.includes(key) && pins.length < MACRO_PINS_MAX) pins.push(key);
  if (!pins.length) return undefined;
  const state: LayerMacros = { pins };
  const slots = typeof raw.snapshots === 'object' && raw.snapshots !== null && !Array.isArray(raw.snapshots) ? raw.snapshots as Record<string, unknown> : {};
  for (const slot of MACRO_SLOTS) {
    const capture = slots[slot];
    if (typeof capture !== 'object' || capture === null || Array.isArray(capture)) continue;
    const values: Record<string, number> = {};
    for (const [key, value] of Object.entries(capture as Record<string, unknown>)) {
      const d = defs.find(def => def.key === key);
      if (d && pins.includes(key) && typeof value === 'number' && Number.isFinite(value)) values[key] = snapParameter(d, value, fineStep(d));
    }
    if (Object.keys(values).length) (state.snapshots ??= {})[slot] = values;
  }
  return state;
}

export function clampParameter(value: number, definition: ParameterDefinition): number {
  const clamped = Math.max(definition.min, Math.min(definition.max, value));
  return definition.step === 1 ? Math.round(clamped) || 0 : clamped;
}

// Identity, coverage and Julia topology are deliberate composition choices.
const VARIATION_FIXED = new Set([...MERIDIAN_FIXED, 'patMade','patLayout','patLayers','patAround','patFly','patOpen','patPetals','sandCycle','figureSym','plateRipple','layout','glassScene','traces','moireForm','moireSafety','rayForm','rayPlace','raySpin','rayChases','rayDrift','rayCycle','naveForm','naveTravel','naveRuns','naveCycle','shardCut','shardMove','shardBeats','shardCycle','eyeRows','eyeGlances','eyeBlinks','eyePulses','eyeStream','eyeDive','eyeCycle','holeSpin','holeOrbit','holePulses','holeCycle','infForm','infTurn','infDive','infRun','infPulses','infLamps','infOrbit','infCycle','ferroForm','ferroMagnets','ferroOrbit','ferroPulses','ferroTurn','ferroClimb','ferroLamps','ferroCycle','medusaCount','medusaPulses','medusaRise','medusaTurn','medusaSparks','medusaCycle','boltForm','boltStrikes','boltTurn','boltCycle','swarmFrom','swarmTo','swarmMorphs','swarmBursts','swarmTurn','swarmCount','swarmCycle','hallForm','hallMoves','hallRate','hallCount','hallWaves','hallPulses','hallCycle','voxForm','voxMoves','voxTurn','voxCount','voxTile','voxFlow','voxBursts','voxCycle','afterForm','afterDance','afterMoves','afterTurn','afterCrew','afterStamps','afterCount','laceGrid','laceGrows','laceTurn','laceCycle','doodleMirror','doodlePattern','doodleRedraws','doodleSpin','doodleFlow','doodleWaves','doodleCycle','roseDrift','roseFlow','roseTurn','roseSwells','roseCycle','creaseMirror','creaseForm','creaseFill','creaseSides','creaseFly','creaseMoves','creaseRun','creaseCycle','critBody','critCross','critNext','critSwap','critLife','critBars','critCast','faceNext','faceSwap','faceBars','faceKick','clayNext','claySwap','clayBars','clayKick','stageNext','stageSwap','stageBars','stageKick','strokeNext','strokeSwap','strokeBars','strokeKick','danceNext','danceSwap','danceBars','danceKick','faceView','faceCrown','faceEyes','faceGround','clayPiles','stageForm','stageCut','strokeFold','strokeKind','strokeRate','danceCrew','danceEvery','danceEchoes','danceDress','danceCloth','danceFloor','danceLeaves','input','group','motif','spiral','spiralA','spiralB','zoomCycles','colorRun','morphTo','morphs','scopeMode','cellAudioAmount','cellAudioSource','cellLightLayout','cellLightCycles','emberPhrases','emberSmokeStyle','emberSmokeOrigin','simulationQuality','flowMode','inkMode','reliefMode','phrase','surfaceHole','style', 'variant', 'form', 'mode', 'colorMode', 'mirror', 'repeat', 'substrate', 'profile', 'fill', 'sweep', 'corners', 'quality', 'gateMode', 'gateInset', 'gateRoundness', 'backgroundOpacity', 'centerX', 'centerY', 'foldX', 'foldY', 'foldDirection', 'foldShape', 'foldPath', 'foldPathCycles', 'foldMorphBeat', 'cycles', 'turns', 'reelLoops', 'shutterBlades', 'juliaReal', 'juliaImag', 'pattern', 'axis', 'phaseOffset', 'ringSafety', 'ringColour', 'ringSpacing', 'ringPlayback', 'glassSafety', 'soundStart', 'soundReact', 'soundDelay', 'soundDots', 'totemFigure', 'totemCopies', 'totemCycle', 'totemTurns', 'strandClimb', 'strandTwinkle', 'lampShape', 'lampCopies', 'lampRise', 'rodRoll', 'agateStyle', 'agateEyes', 'agateFlow', 'agateView', 'agatePetals', 'lampStagger', 'agateTravel', 'barShape', 'barSlide', 'barScroll', 'barSteps', 'barCycle', 'barTravel', 'barHits', 'barFlow', 'panelMove', 'panelWave', 'panelCycle', 'sculptCycle', 'sculptLineRun', 'sculptLineTwist', 'sculptRoll', 'sculptCopies', 'dotRelief', 'dotPulse', 'dotTurn', 'formKind', 'formCount','doodleView','doodleTravel','laceMade','laceForm','laceWall','laceTravel','roseForm','roseView','roseTravel']);
const VARIATION_OFF_VALUES: Record<string, number> = { slitChroma: 0, slitZoom: 0, slitReach: 1, glowSpread: 0, glowStreak: 0, ringTear: 0, bandLight: 0, threads: 0, sculptLight: 0, sculptLines: 0, sculptSwell: 0, sculptBackdrop: 0, depthLight: 0, dropLight: 0,
  fillFrame: 0, lampLight: 0, fullFrame: 0, panelLight: 0, panelGlow: 0, panelView: 0, sandGlow: 0, sandScatter: 0, plateGlow: 0, fluteGlass: 0, fluteBend: 0, fluteRainbow: 0,
  rayFloor: 0, rayChase: 0, raySlits: 0, naveFloor: 0, naveTwist: 0, naveGlass: 0, shardSparks: 0, eyeInside: 0, eyeLid: 0, eyeSlit: 0, holeJets: 0, holePlunge: 0, holePulse: 0,
  infDash: 0, infPulse: 0, infFloor: 0, ferroHeat: 0, boltSea: 0, swarmBurst: 0, hallPulse: 0, hallTwist: 0, voxBurst: 0, critTear: 0 };
export type VariationLocks = { palette: boolean; structure: boolean; motion: boolean; material: boolean };

/** Deterministic by default; UI entropy is independent of the locked film seed. */
export function varyLayer(layer: Layer, strength: number, locks: VariationLocks, entropy?: number): Layer {
  if (!Number.isFinite(strength) || strength < 0 || strength > 1) throw new Error('Variation strength must be between 0 and 1.');
  const result = structuredClone(layer);
  if (strength === 0) return result;
  const oldSeed = layer.params.seed ?? hashSeed(layer.id);
  const nextSeed = (Math.imul((entropy ?? oldSeed) >>> 0, 1664525) + 1013904223) >>> 0;
  const random = seededRandom(nextSeed);
  // Noise routes share the source seed; either lock must therefore hold it.
  result.params.seed = locks.structure || locks.motion ? oldSeed : nextSeed;
  const definitions = visibleParameterDefinitions(layer);
  const kindPresets = PRESETS.filter(p => p.kind === layer.kind &&
    (layer.kind !== 'scope' || p.params.scopeMode === (layer.params.scopeMode ?? 0)));
  const recipes = kindPresets.filter(p =>
    [...VARIATION_FIXED].every(key => !(key in p.params) || !(key in layer.params) ||
      !['flowMode','inkMode','reliefMode','style','variant','form','mode','colorMode','profile','fill','sweep','pattern','axis','formKind','layout','glassScene'].includes(key) || p.params[key] === layer.params[key]));
  // Stay near the closest authored structure, rather than walking every slider
  // towards an extreme after repeated clicks. One recipe drives the whole look.
  const distance = (p: Preset) => definitions.filter(d => d.section === 'Shape' && !VARIATION_FIXED.has(d.key) && !SIGNAL_ALL_KEYS.includes(d.key) && !SORT_ALL_KEYS.includes(d.key) && !STRATA_KEYS.includes(d.key) && !MOSH_KEYS.includes(d.key) && !DEPTH_ALL_KEYS.includes(d.key) && !EXTRA_KEYS.includes(d.key))
    .reduce((n,d) => n + ((layer.params[d.key] - p.params[d.key]) / (d.max-d.min)) ** 2, 0);
  const anchor = recipes.sort((a,b) => distance(a)-distance(b))[0];
  const inactive = layer.kind === 'kaleidoscope' ? kaleidoscopeHidden(layer.params) : null;
  const ownEcho = kaleidoscopeOwnsEcho(layer);
  const character = { Shape: random()*2-1, Material: random()*2-1, Motion: random()*2-1, Camera: random()*2-1 };
  for (const d of definitions) {
    const key = d.key, original = layer.params[key];
    const locked = d.section === 'Motion' ? locks.motion : d.section === 'Material' ? locks.material : locks.structure;
    if (locked || VARIATION_FIXED.has(key) || ['foilBody', 'foilMotion', 'foilGrey', 'foilBackground'].includes(key) || d.momentary || d.structural || layer.kind === 'orbital' && key.startsWith('orbit') && d.step === 1 || layer.kind === 'fractal' && ['focalX', 'focalY', 'cutout', 'autoTravel', 'position', 'passage', 'reveal'].includes(key) || (locks.palette && ['hue','saturation','vibrance','orbitColourOffset','orbitColourBlend','orbitColourRate'].includes(key))) continue;
    // A Kaleidoscope control with no effect right now keeps its value for when it returns.
    if (inactive?.has(key) || (ownEcho && FEEDBACK_KEYS.includes(key))) continue;
    // Preserve artist-authored routes and their baseline values as a unit.
    // Flat colour is an explicit choice: never switch it on, change its palette
    // cycling (which can strobe), or vary its controls while it is off.
    if (TOON_KEYS.includes(key) && (key === 'toonMix' || key === 'toonCycles' || !(layer.params.toonMix > 0))) continue;
    // Feedback is likewise an explicit choice, and its blend and frame are structural.
    if (SLIT_KEYS.includes(key) && (['slitShift', 'slitShape', 'slitScroll', 'slitSlices', 'slitMode', 'slitDirection', 'slitTwist'].includes(key) || !((layer.params.slitShift ?? 0) !== 0))) continue;
    if (FEEDBACK_KEYS.includes(key) && (['echo', 'echoBlend', 'echoFrame', 'echoWindow', 'echoStreakAxis', 'echoKeep'].includes(key) || !(layer.params.echo > 0))) continue;
    // Glow too: never switch it on or off or change its colour, and keep its
    // threshold and size near where the artist set them, not near the recipe's.
    const glow = GLOW_KEYS.includes(key);
    // Colour and Lens are explicit choices too: never varied. Glow's streak
    // shape is a stepped choice, so it is fixed even when glow is on.
    if (WARP_ALL_KEYS.includes(key) || TILE_ALL_KEYS.includes(key) || SIGNAL_ALL_KEYS.includes(key) || SORT_ALL_KEYS.includes(key) || STRATA_KEYS.includes(key) || MOSH_KEYS.includes(key) || DEPTH_ALL_KEYS.includes(key) || EXTRA_KEYS.includes(key) || LENS_KEYS.includes(key) || key === 'glowStreakShape' || key === 'glowStreakAngle') continue;
    // These extras are off at their stored value, so a variation must not switch them on.
    if (key in VARIATION_OFF_VALUES && original === VARIATION_OFF_VALUES[key]) continue;
    if (glow && (key === 'glowMix' || key === 'glowTint' || !((layer.params.glowMix ?? 0) > 0))) continue;
    // Print screen likewise: never switch it, never change a stepped choice or
    // its travel, and keep its continuous controls near the artist's values.
    const print = PRINT_KEYS.includes(key);
    if (print && (key === 'printMix' || d.step === 1 || !((layer.params.printMix ?? 0) > 0))) continue;
    if (layer.modulations[key] || key==='tonePivot' || key==='warpScale'&&layer.params.warp===0 || key==='sheenAngle'&&layer.params.anisotropy===0) continue;
    const span = d.max-d.min;
    const personality = character[d.section] * .7 + (random()*2-1) * .3;
    const factor = key === 'angularStep' ? .003 : d.section === 'Camera' ? .035 :
      ['spacing','boxScale','boxRadius'].includes(key) ? .035 : .12;
    let target = (glow || print ? original : anchor?.params[key] ?? d.default) + personality * span * factor;
    // Practical film cadences, chosen once for the whole effect.
    if (key === 'filmFps') target = [12,18,24][Math.floor(random()*3)];
    result.params[key] = clampParameter(original + (target-original)*strength, d);
  }
  if (!locks.palette) {
    const palettes = kindPresets;
    if (palettes.length) {
      // Select a complete authored palette: cross-fading unrelated swatches can
      // erase contrast and produce muddy colours after repeated variations.
      const alternatives = palettes.filter(p => p.palette.some((c,i) => c !== layer.palette[i]));
      const choices = alternatives.length ? alternatives : palettes;
      result.palette = [...choices[Math.floor(random()*choices.length)].palette];
    }
  }
  return result;
}

const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
function fail(path: string, reason: string): never { throw new Error(`Invalid project: ${path} ${reason}`); }
function object(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) fail(path, 'must be an object.');
  return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: string[], path: string): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${path}.${key}`, 'is not supported by schema version 1.');
}
function text(value: unknown, path: string, max = 120): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) fail(path, `must be nonempty text of at most ${max} characters.`);
  return value;
}
function number(value: unknown, path: string, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) fail(path, `must be ${integer ? 'an integer' : 'a finite number'} between ${min} and ${max}.`);
  return value;
}
function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'must be true or false.');
  return value;
}
function choice<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (typeof value !== 'string' || !options.includes(value as T)) fail(path, `must be one of: ${options.join(', ')}.`);
  return value as T;
}
function hex(value: unknown, path: string): string {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) fail(path, 'must be a six-digit hex color.');
  return value;
}

function jpegOrientation(binary: string, start: number, end: number, path: string): number | undefined {
  if (binary.slice(start, start + 6) !== 'Exif\0\0') return undefined;
  const base = start + 6; const size = end - base;
  const failExif = (): never => fail(path, 'contains invalid or truncated JPEG EXIF orientation metadata.');
  const within = (offset: number, bytes: number) => {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > size - bytes) failExif();
  };
  within(0, 8);
  const order = binary.slice(base, base + 2);
  if (order !== 'II' && order !== 'MM') failExif();
  const little = order === 'II';
  const read16 = (offset: number) => {
    within(offset, 2);
    const a = binary.charCodeAt(base + offset); const b = binary.charCodeAt(base + offset + 1);
    return little ? a + b * 256 : a * 256 + b;
  };
  const read32 = (offset: number) => {
    within(offset, 4);
    return little ? read16(offset) + read16(offset + 2) * 65536 : read16(offset) * 65536 + read16(offset + 2);
  };
  if (read16(2) !== 42) failExif();
  const directory = read32(4);
  if (directory < 8) failExif();
  const entries = read16(directory);
  within(directory + 2, entries * 12 + 4);
  let orientation: number | undefined;
  for (let i = 0; i < entries; i++) {
    const entry = directory + 2 + i * 12;
    if (read16(entry) !== 0x0112) continue;
    // The primary-image Orientation tag is exactly one inline TIFF SHORT.
    if (read16(entry + 2) !== 3 || read32(entry + 4) !== 1) failExif();
    const value = read16(entry + 8);
    if (value < 1 || value > 8 || (orientation !== undefined && orientation !== value)) failExif();
    orientation = value;
  }
  return orientation;
}

function imageAsset(value: unknown, path: string): { dataUrl: string; width: number; height: number } {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_ASSET_BYTES / 3) * 4 + 64) fail(path, 'must be a PNG, JPEG or still WebP data URL of at most 20 MiB.');
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) fail(path, 'must be a base64 PNG, JPEG or still WebP data URL.');
  let binary: string;
  try { binary = atob(match[2]); } catch { fail(path, 'contains invalid base64 data.'); }
  if (binary.length > MAX_ASSET_BYTES) fail(path, 'exceeds the 20 MiB asset limit.');
  const byte = (index: number) => binary.charCodeAt(index);
  const u16 = (offset: number) => byte(offset) * 256 + byte(offset + 1);
  const u32 = (offset: number) => (byte(offset) * 16777216 + byte(offset + 1) * 65536 + byte(offset + 2) * 256 + byte(offset + 3));
  const little32 = (offset: number) => byte(offset) + byte(offset + 1) * 256 + byte(offset + 2) * 65536 + byte(offset + 3) * 16777216;
  let width = 0; let height = 0;
  if (match[1] === 'png') {
    if (binary.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || binary.slice(12, 16) !== 'IHDR' || u32(8) !== 13) fail(path, 'has an invalid PNG header.');
    width = u32(16); height = u32(20);
    let cursor = 8; let ended = false; let hasData = false;
    while (cursor + 12 <= binary.length) {
      const size = u32(cursor); const type = binary.slice(cursor + 4, cursor + 8);
      if (size > binary.length - cursor - 12) fail(path, 'contains a truncated PNG chunk.');
      if (type === 'acTL') fail(path, 'must be a still image; animated PNG is not supported.');
      if (type === 'IDAT') hasData = true;
      cursor += size + 12;
      if (type === 'IEND') { ended = true; break; }
    }
    if (!ended || !hasData || cursor !== binary.length) fail(path, 'contains an incomplete PNG image.');
  } else if (match[1] === 'jpeg') {
    if (binary.length < 4 || u16(0) !== 0xffd8 || u16(binary.length - 2) !== 0xffd9) fail(path, 'has an invalid JPEG header or ending.');
    let cursor = 2; let orientation: number | undefined;
    while (cursor + 4 <= binary.length) {
      if (byte(cursor) !== 0xff) fail(path, 'has an invalid JPEG marker.');
      while (byte(cursor) === 0xff) cursor++;
      if (cursor >= binary.length) fail(path, 'contains a truncated JPEG marker.');
      const marker = byte(cursor++);
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (cursor + 2 > binary.length) fail(path, 'contains a truncated JPEG segment.');
      const size = u16(cursor);
      if (size < 2 || cursor + size > binary.length) fail(path, 'contains a truncated JPEG segment.');
      if (marker === 0xe1) {
        const value = jpegOrientation(binary, cursor + 2, cursor + size, path);
        if (value !== undefined) {
          if (orientation !== undefined && orientation !== value) fail(path, 'contains conflicting JPEG EXIF orientations.');
          orientation = value;
        }
      }
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        if (size < 8) fail(path, 'has an invalid JPEG frame header.');
        height = u16(cursor + 3); width = u16(cursor + 5);
      }
      cursor += size;
    }
    // Browser Image dimensions describe the EXIF-oriented bitmap, not the raw SOF raster.
    if (orientation !== undefined && orientation >= 5) [width, height] = [height, width];
  } else {
    if (binary.slice(0, 4) !== 'RIFF' || binary.slice(8, 12) !== 'WEBP' || little32(4) + 8 !== binary.length) fail(path, 'has an invalid WebP container.');
    let cursor = 12;
    while (cursor + 8 <= binary.length) {
      const type = binary.slice(cursor, cursor + 4); const size = little32(cursor + 4); const start = cursor + 8;
      if (start + size > binary.length) fail(path, 'contains a truncated WebP chunk.');
      if (type === 'ANIM' || type === 'ANMF' || (type === 'VP8X' && (byte(start) & 2))) fail(path, 'must be a still image; animated WebP is not supported.');
      if (type === 'VP8X' && size >= 10) {
        width = 1 + byte(start + 4) + byte(start + 5) * 256 + byte(start + 6) * 65536;
        height = 1 + byte(start + 7) + byte(start + 8) * 256 + byte(start + 9) * 65536;
      } else if (type === 'VP8 ' && size >= 10 && !width) {
        if (binary.slice(start + 3, start + 6) !== '\x9d\x01\x2a') fail(path, 'has an invalid WebP frame header.');
        width = (byte(start + 6) + byte(start + 7) * 256) & 0x3fff;
        height = (byte(start + 8) + byte(start + 9) * 256) & 0x3fff;
      } else if (type === 'VP8L' && size >= 5 && !width) {
        if (byte(start) !== 0x2f) fail(path, 'has an invalid lossless WebP header.');
        width = 1 + byte(start + 1) + ((byte(start + 2) & 0x3f) << 8);
        height = 1 + (byte(start + 2) >> 6) + (byte(start + 3) << 2) + ((byte(start + 4) & 0x0f) << 10);
      }
      cursor = start + size + (size % 2);
    }
    if (cursor !== binary.length) fail(path, 'contains an incomplete WebP image.');
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION || width * height > MAX_IMAGE_PIXELS) fail(path, 'has unsupported image dimensions (maximum 16384 per side and 64 megapixels).');
  return { dataUrl: value, width, height };
}

/** The file checks every image import shares. Throws the message to show the user. */
export function assertImportableImage(file: { type: string; size: number }): void {
  if (!['image/png', 'image/jpeg'].includes(file.type)) throw new Error('Choose a PNG or JPEG image.');
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Choose an image smaller than 12 MB.');
}

/** A Mark is the user's own logo as a PNG, held to the same limits as any imported image. */
export function meridianMark(dataUrl: string): { dataUrl: string; width: number; height: number } {
  if (!dataUrl.startsWith('data:image/png;')) fail('mark', 'must be a PNG.');
  return imageAsset(dataUrl, 'mark');
}

/** A Meridian file is opened on stage, so a damaged value is repaired rather than refused. Unknown keys still fail. */
function repairMeridianParams(params: Record<string, unknown>): void {
  for (const d of MERIDIAN_PARAMETERS) {
    const value = params[d.key];
    if (value === undefined) continue;
    params[d.key] = typeof value !== 'number' || !Number.isFinite(value) ? d.default
      : d.step === 1 ? Math.min(d.max, Math.max(d.min, Math.round(value))) : Math.min(d.max, Math.max(d.min, value));
  }
}

/** The part of a Meridian layer's saved state that is sound; anything else is dropped, and nothing here is fatal. */
function meridianState(input: unknown): MeridianLayerState | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.locks) || raw.locks.some(lock => typeof lock !== 'string')) return undefined;
  const state: MeridianLayerState = { locks: (raw.locks as string[]).filter((lock, i, all) => MERIDIAN_GROUPS.includes(lock) && all.indexOf(lock) === i) };
  for (const slot of ['morphA', 'morphB'] as const) {
    const capture = raw[slot];
    if (typeof capture !== 'object' || capture === null || Array.isArray(capture)) continue;
    const entries = Object.entries(capture as Record<string, unknown>);
    const known = (key: string) => MERIDIAN_PARAMETERS.some(d => d.key === key);
    if (entries.every(([key, value]) => known(key) && typeof value === 'number' && Number.isFinite(value))) state[slot] = Object.fromEntries(entries) as Record<string, number>;
  }
  if (typeof raw.morphAmount === 'number' && Number.isFinite(raw.morphAmount)) state.morphAmount = Math.min(1, Math.max(0, raw.morphAmount));
  const mark = raw.mark;
  if (typeof mark === 'object' && mark !== null) {
    try {
      const m = mark as Record<string, unknown>, asset = imageAsset(m.dataUrl, 'mark');
      if (m.width === asset.width && m.height === asset.height) state.mark = { dataUrl: asset.dataUrl, width: asset.width, height: asset.height };
    } catch { /* a damaged mark is dropped */ }
  }
  return state;
}

function checkModulation(kind: LayerKind, key: string, value: unknown, routePath: string, version: 1 | 2): void {
  const modulation = object(value, routePath);
  keys(modulation, ['kind', 'cycles', 'phase', 'amount', 'points','range'], routePath);
  if(own(modulation,'range')){
    if(version!==2)fail(`${routePath}.range`,'requires document version 2.');
    const range=object(modulation.range,`${routePath}.range`);keys(range,['min','max'],`${routePath}.range`);
    const definition=DEFINITIONS[kind].find(d=>d.key===key),bounds=definition?[definition.min,definition.max]:key==='opacity'?[0,1]:key==='transform.scale'?[.05,8]:key==='transform.rotation'?[-TAU,TAU]:[-2,2];
    number(range.min,`${routePath}.range.min`,bounds[0],bounds[1]);number(range.max,`${routePath}.range.max`,bounds[0],bounds[1]);if((range.min as number)>=(range.max as number))fail(`${routePath}.range`,'needs minimum below maximum.');
  }
  choice(modulation.kind, ['sine', 'pulse', 'noise', 'keyframes'] as const, `${routePath}.kind`);
  number(modulation.cycles, `${routePath}.cycles`, 1, 16, true);
  number(modulation.phase, `${routePath}.phase`, 0, 1); number(modulation.amount, `${routePath}.amount`, 0, 1);
  if (!Array.isArray(modulation.points) || modulation.points.length > 64) fail(`${routePath}.points`, 'must be an array of at most 64 key points.');
  if (modulation.kind === 'keyframes' && modulation.points.length < 2) fail(`${routePath}.points`, 'needs at least two key points.');
  let previous = -1;
  modulation.points.forEach((value, i) => {
    const pointPath = `${routePath}.points[${i}]`; const point = object(value, pointPath);
    keys(point, ['time', 'value'], pointPath);
    const time = number(point.time, `${pointPath}.time`, 0, 1);
    number(point.value, `${pointPath}.value`, -1, 1);
    if (time >= 1 || time <= previous) fail(`${pointPath}.time`, 'must increase strictly in [0, 1); the loop endpoint is implicit.');
    previous = time;
  });
}

/** The effects a layer lists and what their switches put back. What cannot be read is left out: the look still opens. */
function rackState(input: unknown, kind: LayerKind, routes: readonly string[], version: 1 | 2): Record<string, RackEntry> | undefined {
  const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
  if (!isRecord(input)) return undefined;
  const rack: Record<string, RackEntry> = {};
  for (const [id, raw] of Object.entries(input).slice(0, 64)) {
    if (!/^[a-zA-Z]{1,24}$/.test(id) || !isRecord(raw)) continue;
    const entry: RackEntry = {};
    for (const [key, value] of Object.entries(isRecord(raw.amounts) ? raw.amounts : {})) {
      const d = DEFINITIONS[kind].find(item => item.key === key);
      if (d && typeof value === 'number' && Number.isFinite(value)) (entry.amounts ??= {})[key] = clampParameter(value, d);
    }
    for (const [key, value] of Object.entries(isRecord(raw.motion) ? raw.motion : {})) {
      if (!routes.includes(key)) continue;
      try { checkModulation(kind, key, value, key, version); } catch { continue; }
      (entry.motion ??= {})[key] = structuredClone(value as Modulation);
    }
    for (const slot of MACRO_SLOTS) {
      const values = isRecord(raw.snapshots) ? raw.snapshots[slot] : undefined;
      for (const [key, value] of Object.entries(isRecord(values) ? values : {})) {
        const d = DEFINITIONS[kind].find(item => item.key === key);
        if (d && typeof value === 'number' && Number.isFinite(value)) ((entry.snapshots ??= {})[slot] ??= {})[key] = clampParameter(value, d);
      }
    }
    rack[id] = entry;
  }
  return Object.keys(rack).length ? rack : undefined;
}

export type LayerEffects = Pick<Layer, 'params' | 'rack' | 'order' | 'links'> & { modulations?: Layer['modulations'] };
/** A layer's effects saved apart from any layer (Camera's). What cannot be read is left out; it never throws. */
export function readLayerEffects(kind: LayerKind, raw: Record<string, unknown>): LayerEffects {
  const record = (value: unknown): Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const own = DEFINITIONS[kind].filter(d => FINISH_KEYS.includes(d.key) || GRADING_FIELDS.includes(d.key)), routes = own.filter(d => d.step !== 1).map(d => d.key);
  const given = record(raw.params), params: Record<string, number> = {}, modulations: Layer['modulations'] = {};
  for (const d of own) { const value = given[d.key]; if (typeof value === 'number' && Number.isFinite(value)) params[d.key] = clampParameter(value, d); }
  for (const [key, value] of Object.entries(record(raw.modulations))) {
    if (!routes.includes(key)) continue;
    try { checkModulation(kind, key, value, key, 2); } catch { continue; }
    modulations[key] = structuredClone(value as Modulation);
  }
  const links = linksState(raw.links, routes), rack = rackState(raw.rack, kind, routes, 2), order = Array.isArray(raw.order) ? keptOrder(raw.order.slice(0, 64).filter(id => typeof id === 'string')) : undefined;
  return { params, ...(Object.keys(modulations).length ? { modulations } : {}), ...(links.length ? { links } : {}), ...(rack ? { rack } : {}), ...(order ? { order } : {}) };
}

/** What a look's settings go back to. Anything that is no value of this instrument's is left out: the look still opens. */
function usualState(input: unknown, kind: LayerKind): Record<string, number> | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return undefined;
  const usual = Object.fromEntries(DEFINITIONS[kind].flatMap(d => { const n = own(input as Record<string, unknown>, d.key) ? (input as Record<string, unknown>)[d.key] : undefined; return typeof n === 'number' && Number.isFinite(n) && n >= d.min && n <= d.max ? [[d.key, n]] : []; }));
  return Object.keys(usual).length ? usual : undefined;
}

function validateLayer(input: unknown, index: number, version:1|2=1): Layer {
  const path = `layers[${index}]`; const layer = object(input, path);
  keys(layer, ['id', 'name', 'kind', 'visible', 'opacity', 'blend', 'transform', 'mask', 'params', 'palette', 'image', 'modulations','surface','meridian','macros','links','rack','order','usual'], path);
  if(own(layer,'surface')){
    if(version!==2)fail(`${path}.surface`,'requires document version 2.');
    const surface=object(layer.surface,`${path}.surface`);keys(surface,['source','role','influence','points','clipMask'],`${path}.surface`);if(own(surface,'clipMask'))boolean(surface.clipMask,`${path}.surface.clipMask`);
    choice(surface.source,['polygon','mask'] as const,`${path}.surface.source`);choice(surface.role,['obstacle','emitter','edge'] as const,`${path}.surface.role`);number(surface.influence,`${path}.surface.influence`,0,1);
    if(!Array.isArray(surface.points)||surface.points.length<3||surface.points.length>12)fail(`${path}.surface.points`,'needs 3 to 12 vertices.');
    for(const [i,p] of surface.points.entries()){const point=object(p,`${path}.surface.points[${i}]`);keys(point,['x','y'],`${path}.surface.points[${i}]`);number(point.x,`${path}.surface.points[${i}].x`,0,1);number(point.y,`${path}.surface.points[${i}].y`,0,1);}
    if(!isSimplePolygon(surface.points as {x:number;y:number}[]))fail(`${path}.surface.points`,'must form a simple polygon with a useful area.');
    if(surface.source==='mask'&&(layer.mask as Record<string,unknown>)?.kind!=='image')fail(`${path}.surface.source`,'requires an imported image mask.');
  }
  const kind = choice(layer.kind, ['surface', 'sculpture', 'fractal', 'oil', 'liquid', 'scope', 'super8', 'graphic', 'orbital', 'image', 'smokecloud', 'meridian', 'morphogen', 'kaleidoscope', ...INSTRUMENT_KINDS] as const, `${path}.kind`);
  text(layer.id, `${path}.id`, 100); text(layer.name, `${path}.name`);
  boolean(layer.visible, `${path}.visible`); number(layer.opacity, `${path}.opacity`, 0, 1);
  choice(layer.blend, ['normal', 'screen', 'multiply', 'add', 'source'] as const, `${path}.blend`);
  const transform = object(layer.transform, `${path}.transform`);
  keys(transform, ['x', 'y', 'scale', 'rotation'], `${path}.transform`);
  number(transform.x, `${path}.transform.x`, -2, 2); number(transform.y, `${path}.transform.y`, -2, 2);
  number(transform.scale, `${path}.transform.scale`, 0.05, 8); number(transform.rotation, `${path}.transform.rotation`, -TAU, TAU);
  const mask = object(layer.mask, `${path}.mask`);
  keys(mask, ['kind', 'softness', 'invert', 'size', 'dataUrl'], `${path}.mask`);
  choice(mask.kind, ['none', 'circle', 'rectangle', 'image'] as const, `${path}.mask.kind`);
  number(mask.softness, `${path}.mask.softness`, 0, 1); boolean(mask.invert, `${path}.mask.invert`); number(mask.size, `${path}.mask.size`, 0.01, 2);
  if (mask.kind === 'image') imageAsset(mask.dataUrl, `${path}.mask.dataUrl`);
  else if (own(mask, 'dataUrl')) fail(`${path}.mask.dataUrl`, 'is only allowed for an image mask.');
  const params = structuredClone(object(layer.params, `${path}.params`));
  // A Meridian saved before Pulse existed keeps the look it was made with.
  if (kind === 'meridian' && !own(params, 'scoreStyle')) params.scoreStyle = SCORE_STYLE_DENSE;
  // Characters saved before they had Brightness keep their look.
  if (!own(params, 'charBrightness') && (Number(params.charAmount) > 0 || own((layer.modulations ?? {}) as object, 'charAmount'))) params.charBrightness = 1;
  fillBranchFields(kind, params);
  // These additive schema-1 controls postdate the original instrument formats.
  // Normalize only absent fields; explicit invalid values and unknown keys still fail.
  for (const key of [...(ADDED_FIELDS[kind] ?? []),...FINISH_KEYS,...(isInstrument(kind)?INSTRUMENT_UPGRADE_KEYS[kind]:[])]) {
    if (!own(params, key)) params[key] = DEFINITIONS[kind].find((definition) => definition.key === key)!.default;
  }
  // Missing pre-X/Y motion controls must not add movement to an old trace.
  if (kind === 'scope') for (const key of ['sway', 'drift', 'float']) { if (!own(object(layer.params, `${path}.params`), key)) params[key] = 0; }
  if (kind === 'meridian') { repairMeridianParams(params); for (const d of MERIDIAN_PARAMETERS) if (d.momentary && own(params, d.key)) params[d.key] = 0; } // A move is a press, never a saved state.
  keys(params, ['seed', ...DEFINITIONS[kind].map((definition) => definition.key)], `${path}.params`);
  number(params.seed, `${path}.params.seed`, 0, 0xffffffff, true);
  for (const definition of DEFINITIONS[kind]) number(params[definition.key], `${path}.params.${definition.key}`, definition.min, definition.max, definition.step === 1);
  if (kind === 'surface' && params.style === SURFACE_FOLD && params.variant !== 0) fail(`${path}.params.variant`, 'does not belong to Liquid Fold.');
  if (kind === 'graphic' && (params.variant as number) >= GRAPHIC_VARIANTS[params.style as number].length) fail(`${path}.params.variant`, 'does not belong to this graphic family.');
  if (!Array.isArray(layer.palette) || layer.palette.length !== 6) fail(`${path}.palette`, 'must contain exactly six hex colors.');
  layer.palette.forEach((color, i) => hex(color, `${path}.palette[${i}]`));
  if (own(layer, 'image')) {
    if (kind !== 'image' && kind !== 'kaleidoscope') fail(`${path}.image`, 'is only allowed on an image or Kaleidoscope layer.');
    const image = object(layer.image, `${path}.image`);
    keys(image, ['name', 'dataUrl', 'width', 'height', 'fit'], `${path}.image`);
    text(image.name, `${path}.image.name`, 250);
    const asset = imageAsset(image.dataUrl, `${path}.image.dataUrl`);
    number(image.width, `${path}.image.width`, 1, MAX_IMAGE_DIMENSION, true); number(image.height, `${path}.image.height`, 1, MAX_IMAGE_DIMENSION, true);
    if (image.width !== asset.width || image.height !== asset.height) fail(`${path}.image`, 'dimensions do not match the embedded image.');
    choice(image.fit, ['contain', 'cover'] as const, `${path}.image.fit`);
  }
  const modulations = object(layer.modulations, `${path}.modulations`);
  const routeKeys = [...DEFINITIONS[kind].filter((definition) => definition.step !== 1 && !definition.preparation&&!(kind==='livingink'&&params.inkMode===2&&definition.key==='scale')).map((definition) => definition.key), 'opacity', 'transform.x', 'transform.y', 'transform.scale', 'transform.rotation'];
  keys(modulations, routeKeys, `${path}.modulations`);
  for (const [key, value] of Object.entries(modulations)) {
    checkModulation(kind, key, value, `${path}.modulations.${key}`, version);
  }
  const result: Layer = { ...structuredClone(input as Layer), params: params as Record<string, number> };
  delete result.meridian;
  const state = kind === 'meridian' ? meridianState(layer.meridian) : undefined;
  if (state) result.meridian = state;
  delete result.macros;
  const macros = own(layer, 'macros') ? macrosState(layer.macros, kind) : undefined;
  if (macros) result.macros = macros;
  delete result.links;
  const links = own(layer, 'links') ? linksState(layer.links, routeKeys) : [];
  if (links.length) result.links = links;
  delete result.rack;
  const rack = own(layer, 'rack') ? rackState(layer.rack, kind, routeKeys, version) : undefined;
  if (rack) result.rack = rack;
  delete result.order;
  // Damaged or unknown entries are left out: the look still opens.
  const order = own(layer, 'order') && Array.isArray(layer.order) ? keptOrder(layer.order.slice(0, 64).filter(id => typeof id === 'string')) : undefined;
  if (order) result.order = order;
  delete result.usual;
  const usual = own(layer, 'usual') ? usualState(layer.usual, kind) : undefined;
  if (usual) result.usual = usual;
  return result;
}

export function validateProject(input: unknown): Project {
  const project = object(input, 'root');
  keys(project, ['schemaVersion', 'id', 'name', 'seed', 'duration', 'fps', 'width', 'height', 'background', 'transparent', 'highlights', 'tileEdges', 'layers'], 'root');
  if (project.schemaVersion !== 1&&project.schemaVersion!==2) fail('schemaVersion', 'must be 1 or 2; this file version is not supported.');
  text(project.id, 'id', 100); text(project.name, 'name'); number(project.seed, 'seed', 0, 0xffffffff, true);
  number(project.duration, 'duration', 0.1, 600);
  const fps = object(project.fps, 'fps'); keys(fps, ['num', 'den'], 'fps');
  number(fps.num, 'fps.num', 1, 240000, true); number(fps.den, 'fps.den', 1, 10000, true);
  const rate = (fps.num as number) / (fps.den as number);
  if (rate < 1 || rate > 120) fail('fps', 'must describe a frame rate between 1 and 120 FPS.');
  if (Math.round((project.duration as number) * rate) < 1 || Math.round((project.duration as number) * rate) > 72000) fail('duration', 'must produce between 1 and 72000 frames.');
  number(project.width, 'width', 64, 8192, true); number(project.height, 'height', 64, 8192, true);
  hex(project.background, 'background'); boolean(project.transparent, 'transparent');
  if (own(project, 'highlights')) choice(project.highlights, ['soft', 'exact'] as const, 'highlights');
  if (own(project, 'tileEdges')) boolean(project.tileEdges, 'tileEdges');
  if (!Array.isArray(project.layers) || project.layers.length > 4) fail('layers', 'must contain no more than four layers.');
  // Layers from retired effect families are dropped so older films still open.
  const kept = (project.layers as unknown[]).filter(layer => !RETIRED_KINDS.includes((layer as { kind?: string } | null)?.kind as string));
  if (project.layers.length && !kept.length) fail('layers', 'only uses effects that have been retired (Caustic Atlas, Magnetic Skin, Holographic Loom, Crystal Reef, Prism Cathedral, Volumetric Veils, Velvet Currents).');
  const layers = kept.map((layer,i)=>validateLayer(layer,i,project.schemaVersion as 1|2));
  if(layers.some(l=>l.kind==='livingink'&&l.params.inkMode===2)&&(project.duration as number)>60)fail('duration','must be at most 60 seconds for evolving pigment.');
  if (new Set(layers.map((layer) => layer.id)).size !== layers.length) fail('layers', 'contains duplicate layer IDs.');
  return { ...structuredClone(input as Project), layers };
}
