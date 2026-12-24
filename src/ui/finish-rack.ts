/**
 * The Finish list: which effects a layer can take, whether each is doing anything, what its row says, and how its
 * switch turns it off and back on without losing the settings. Pure, so the rules are tested apart from the panel.
 */
import { dropLayerLinks } from '../core/layer-links';
import { moves } from '../react/links';
import { CHAR_KEYS, FEEDBACK_KEYS, LED_KEYS, TILE_KEYS, VHS_KEYS, DROP_KEYS, CRT_KEYS, JPEG_KEYS, DATABEND_KEYS, SORT_KEYS, STRATA_KEYS, MOSH_KEYS, POP_KEYS, RASTER_KEYS, POINTS_KEYS, NEON_KEYS, RAY_KEYS, GLOW_KEYS, GRADE_KEYS, GRADIENT_KEYS, KEY_KEYS, LIQUID_KEYS, LUMA_WARP_KEYS, MIRROR_KEYS, POLAR_KEYS, PRINT_KEYS, SLIT_KEYS, SPLIT_KEYS, TOON_KEYS, WARP_KEYS } from '../core/finishing';
import { supportsGlow } from '../rendering/bloom';
import { GRADIENT_PALETTES, supportsLens } from '../rendering/colour-lens';
import { KALEIDOSCOPE_INPUT } from '../core/project';
import { kaleidoscopeInput, supportsFeedback } from '../rendering/feedback';
import { supportsMosh } from '../rendering/datamosh';
import { supportsPrint } from '../rendering/print-screen';
import { CHAR_SETS, LED_SHAPES, TILE_STYLES, supportsTiles } from '../rendering/tiles';
import { NEON_FLOWS } from '../rendering/neon';
import { POINTS_FORMS, DEPTH_FROM, supportsDepth } from '../rendering/depth';
import { SORT_SHAPES, supportsSort } from '../rendering/sort';
import { STRATA_SHAPES, ownsStrata, supportsStrata } from '../rendering/strata';
import { CRT_MASKS, DATABEND_AXES, DATABEND_MODES, DROP_FILLS, supportsSignal } from '../rendering/signal';
import { SLIT_MODES, supportsSlitScan } from '../rendering/slitscan';
import { LIQUID_STYLES, LUMA_SOURCES, MIRROR_MODES, POLAR_MODES, WARP_FIELDS, supportsWarp } from '../rendering/warp';
import type { Layer, ParameterDefinition } from '../shared/types';

export const FINISH_GROUPS = ['Colour', 'Light', 'Depth', 'Warp', 'Surface', 'Time', 'Signal'] as const;
export type FinishGroup = typeof FINISH_GROUPS[number];

export interface FinishEffect {
  id: string;
  label: string;
  group: FinishGroup;
  description: string;
  keys: string[];
  /** The settings the switch turns off, and the value each takes when first switched on. Empty: no switch. */
  power: Record<string, number>;
  /** The opening look: more settings, applied only when the effect is added with everything of its own still at rest. */
  start?: Record<string, number>;
  supported: (layer: Layer) => boolean;
  summary?: (params: Record<string, number>) => string;
}

const TONE_KEYS = ['toneContrast', 'tonePivot', 'toneGamma', 'shadowLift', 'highlightRoll', 'vibrance'];
const always = () => true;
const percent = (n: number) => `${Math.round(n * 100)}%`;

export const FINISH_EFFECTS: FinishEffect[] = [
  { id: 'colour', label: 'Color finish', group: 'Colour', description: 'Saturation, hue and exposure.', keys: ['saturation', 'hue', 'exposure'], power: {}, supported: always },
  { id: 'tone', label: 'Tonal finishing', group: 'Colour', description: 'Shape luminance and colour while preserving transparency.', keys: TONE_KEYS, power: {}, supported: always },
  { id: 'balance', label: 'Colour balance', group: 'Colour', description: 'Warms, cools and tints the layer, with separate shadow and highlight colour.', keys: GRADE_KEYS, power: {}, supported: supportsLens },
  { id: 'gradient', label: 'Gradient map', group: 'Colour', description: 'Recolours the layer by brightness using a palette.', keys: GRADIENT_KEYS, power: { gradMix: 1 }, start: { gradPalette: 10 }, supported: supportsLens, summary: p => GRADIENT_PALETTES[Math.round(p.gradPalette ?? 0)]?.name ?? '' },
  { id: 'key', label: 'Key', group: 'Colour', description: 'Cuts the layer out by brightness or colour.', keys: KEY_KEYS, power: { keyMix: 1 }, supported: supportsLens, summary: p => Math.round(p.keyMode ?? 0) === 1 ? 'Hue' : 'Brightness' },
  { id: 'glow', label: 'Glow', group: 'Light', description: 'Bright areas spill soft light. Loops close exactly; adds a few blur passes per glowing layer.', keys: GLOW_KEYS, power: { glowMix: .4 }, supported: supportsGlow, summary: p => percent(p.glowMix ?? 0) },
  { id: 'split', label: 'Colour split', group: 'Light', description: 'Pulls colour apart along edges, lenses or waves. Loops close exactly.', keys: SPLIT_KEYS, power: { splitAmount: 36, splitOrder: 0 }, start: { splitSamples: 9 }, supported: supportsLens, summary: p => (p.splitAmount ?? 0) > 0 ? `${Number((p.splitAmount ?? 0).toFixed(1))} px` : 'Channels' },
  { id: 'neon', label: 'Neon trails', group: 'Light', description: 'Lights up the edges as thin lines and combs glowing hairs out of them.', keys: NEON_KEYS, power: { neonAmount: 1 }, supported: supportsDepth, summary: p => NEON_FLOWS[Math.round(p.neonFlow ?? 0)] ?? '' },
  { id: 'rays', label: 'Light rays', group: 'Light', description: 'Shafts of light burst from the bright parts, away from a point you place. Loops close exactly.', keys: RAY_KEYS, power: { rayAmount: 1 }, supported: supportsDepth, summary: p => percent(p.rayAmount ?? 0) },
  { id: 'pop', label: 'Depth', group: 'Depth', description: 'Light and dark become a relief, seen from an angle.', keys: POP_KEYS, power: { popAmount: .6 }, supported: supportsDepth, summary: p => Math.round(p.popShow ?? 0) ? 'Depth map' : Math.round(p.popSteps ?? 0) ? `${Math.round(p.popSteps)} sheets` : DEPTH_FROM[Math.round(p.popFrom ?? 0)] ?? '' },
  { id: 'cloud', label: 'Point cloud', group: 'Depth', description: 'Thousands of glowing dots hung in space: a sheet, a ball or a tunnel.', keys: POINTS_KEYS, power: { pointsAmount: 1 }, supported: supportsDepth, summary: p => POINTS_FORMS[Math.round(p.pointsForm ?? 0)] ?? '' },
  { id: 'raster', label: 'Raster lines', group: 'Depth', description: 'Redraws the picture as a tilted sheet of scan lines that its light pushes into hills.', keys: RASTER_KEYS, power: { rasterAmount: 1 }, supported: supportsDepth, summary: p => `${Math.round(p.rasterLines ?? 96)} lines` },
  { id: 'warp', label: 'Warp', group: 'Warp', description: 'Bends the picture with waves, ripples, magnets, a twirl, lenses, panels or ribbed glass.', keys: WARP_KEYS, power: { bendAmount: .15 }, supported: supportsWarp, summary: p => WARP_FIELDS[Math.round(p.bendField ?? 0)] ?? '' },
  { id: 'liquid', label: 'Liquid', group: 'Warp', description: 'Swirls and melts the picture along flowing currents.', keys: LIQUID_KEYS, power: { liquidAmount: .25 }, supported: supportsWarp, summary: p => LIQUID_STYLES[Math.round(p.liquidStyle ?? 0)] ?? '' },
  { id: 'lumaWarp', label: 'Luma Warp', group: 'Warp', description: 'Melts the picture along its own light, or along the layer below.', keys: LUMA_WARP_KEYS, power: { lumaWarpAmount: .2 }, supported: supportsWarp, summary: p => LUMA_SOURCES[Math.round(p.lumaWarpSource ?? 0)] ?? '' },
  { id: 'polar', label: 'Polar', group: 'Warp', description: 'Wraps the picture into a circle, an unrolled strip or an endless tunnel.', keys: POLAR_KEYS, power: { polarAmount: 1 }, start: { polarMode: 2, polarRepeats: 3 }, supported: supportsWarp, summary: p => POLAR_MODES[Math.round(p.polarMode ?? 0)] ?? '' },
  { id: 'mirror', label: 'Mirror', group: 'Warp', description: 'Reflects the picture into halves, quarters, wedges, tiles or triangles.', keys: MIRROR_KEYS, power: { mirrorAmount: 1 }, start: { mirrorMode: 3 }, supported: supportsWarp, summary: p => MIRROR_MODES[Math.round(p.mirrorMode ?? 0)] ?? '' },
  { id: 'sort', label: 'Pixel sort', group: 'Warp', description: 'Sorts runs of pixels by brightness into long streaks, across, out from a centre or around it.', keys: SORT_KEYS, power: { sortAmount: 1 }, start: { sortUneven: .8 }, supported: supportsSort, summary: p => SORT_SHAPES[Math.round(p.sortShape ?? 0)] ?? '' },
  { id: 'strata', label: 'Strata', group: 'Warp', description: 'Draws the layer as bright contour lines that pile up over bright areas and flow outward.', keys: STRATA_KEYS, power: { strataAmount: 1 }, supported: l => supportsStrata(l) && !ownsStrata(l), summary: p => STRATA_SHAPES[Math.round(p.strataShape ?? 0)] ?? '' },
  { id: 'print', label: 'Print screen', group: 'Surface', description: 'Halftone dots, line screens, ordered dither, blue noise and retro palettes, sized in pixels of a 1080-line frame. Loops close exactly.', keys: PRINT_KEYS, power: { printMix: 1 }, supported: supportsPrint, summary: p => ['Dots', 'Lines', 'Dither', 'Blue noise'][Math.round(p.printType ?? 0)] ?? '' },
  { id: 'led', label: 'LED wall', group: 'Surface', description: 'Rebuilds the picture as a wall of glowing LEDs. Characters and Tiles replace it where stacked.', keys: LED_KEYS, power: { ledAmount: 1 }, start: { ledSize: 14, ledDot: .8, ledBrightness: 2, ledGlow: .6 }, supported: supportsTiles, summary: p => LED_SHAPES[Math.round(p.ledShape ?? 0)] ?? '' },
  { id: 'chars', label: 'Characters', group: 'Surface', description: 'Rebuilds the picture from text characters. Stacks over LED wall by replacing it.', keys: CHAR_KEYS, power: { charAmount: 1 }, start: { charSet: 4, charSize: 24, charWeight: .4, charFill: .06, charGlow: .4, charSwaps: 8 }, supported: supportsTiles, summary: p => CHAR_SETS[Math.round(p.charSet ?? 0)]?.name ?? '' },
  { id: 'tiles', label: 'Tiles', group: 'Surface', description: 'Rebuilds the picture from mosaic, bricks, beads, hexagons, facets, glass or sequins. Stacks over LED wall and Characters by replacing them.', keys: TILE_KEYS, power: { tileAmount: 1 }, start: { tileStyle: 3, tileSize: 36, tileRelief: .7, tileShine: .6 }, supported: supportsTiles, summary: p => TILE_STYLES[Math.round(p.tileStyle ?? 0)] ?? '' },
  { id: 'flat', label: 'Flat colour & outlines', group: 'Surface', description: "Hard palette bands and contour lines. For the cleanest edges, lower the source's Relief and Softness.", keys: TOON_KEYS, power: { toonMix: 1 }, supported: always, summary: p => `${Math.round(p.toonBands ?? 5)} bands` },
  { id: 'time', label: 'Time displacement', group: 'Time', description: 'Parts of the frame show other moments of the loop. Loops close exactly; each slice renders the source once more.', keys: SLIT_KEYS, power: { slitShift: 1 }, supported: supportsSlitScan, summary: p => SLIT_MODES[Math.round(p.slitMode ?? 0)] ?? '' },
  { id: 'feedback', label: 'Feedback', group: 'Time', description: 'Each frame keeps a faded, moved echo of the last. Loops close exactly; exports warm up before the first frame.', keys: FEEDBACK_KEYS, power: { echo: .8 }, start: { echo: 1, echoZoom: 1.035, echoRotate: 1.5, echoHue: -3, echoWindow: .7, echoRound: 1, echoSquare: 1, echoBlend: 1 }, supported: supportsFeedback, summary: p => percent(p.echo ?? 0) },
  { id: 'mosh', label: 'Datamosh', group: 'Signal', description: 'A broken video stream: the old picture is dragged along by the motion of the new one.', keys: MOSH_KEYS, power: { moshAmount: 1 }, supported: supportsMosh, summary: p => percent(p.moshAmount ?? 0) },
  { id: 'vhs', label: 'VHS', group: 'Signal', description: 'Worn videotape: wobbling lines, bleeding colour, noise and a torn bottom edge.', keys: VHS_KEYS, power: { vhsAmount: 1 }, start: { vhsTracking: .5, vhsBleed: .6, vhsNoise: .45, vhsAge: .4 }, supported: supportsSignal },
  { id: 'drop', label: 'Dropout', group: 'Signal', description: 'Bands of the picture drop out, slide away or smear.', keys: DROP_KEYS, power: { dropAmount: 1 }, start: { dropFill: 3, dropVary: .8, dropBands: 12, dropChance: .2 }, supported: supportsSignal, summary: p => DROP_FILLS[Math.round(p.dropFill ?? 0)] ?? '' },
  { id: 'crt', label: 'CRT', group: 'Signal', description: 'An old tube screen: curved glass, scan lines, a colour mask and dark corners.', keys: CRT_KEYS, power: { crtAmount: 1 }, start: { crtLines: 300, crtMaskSize: 6, crtLineDepth: .6, crtGlow: .5, crtBrightness: 1.65 }, supported: supportsSignal, summary: p => CRT_MASKS[Math.round(p.crtMask ?? 0)] ?? '' },
  { id: 'jpeg', label: 'JPEG damage', group: 'Signal', description: 'Heavy picture compression: blocky detail, smeared colour, broken blocks and rows that lose their place.', keys: JPEG_KEYS, power: { jpegAmount: 1 }, start: { jpegSlips: .5, jpegGlitchSwaps: 8 }, supported: supportsSignal },
  { id: 'databend', label: 'Databend', group: 'Signal', description: 'Treats the picture as sound: echoes, combs, folds, stutters, corruption and slips.', keys: DATABEND_KEYS, power: { databendAmount: 1 }, start: { databendMode: 5, databendSplit: .6, databendRows: 18, databendCycles: 4 }, supported: supportsSignal, summary: p => `${DATABEND_MODES[Math.round(p.databendMode ?? 0)] ?? ''}, ${DATABEND_AXES[Math.round(p.databendAxis ?? 2)] ?? ''}` },
];

/** The effects this layer shows: supported, with at least one of their settings available. */
export function finishEffectsFor(layer: Layer, definitions: readonly ParameterDefinition[]): FinishEffect[] {
  const available = new Set(definitions.map(d => d.key));
  // A Kaleidoscope on Layer below or Feedback manages its own echo, so the generic Feedback effect would do nothing.
  const ownEcho = layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below;
  return FINISH_EFFECTS.filter(effect => !(ownEcho && effect.id === 'feedback') && effect.supported(layer) && effect.keys.some(key => available.has(key)));
}

export function hasPower(effect: FinishEffect): boolean {
  return Object.keys(effect.power).length > 0;
}

/** How many settings differ from their defaults. */
export function changedSettings(layer: Pick<Layer, 'params'>, effect: FinishEffect, definitions: readonly ParameterDefinition[]): number {
  return definitions.filter(d => effect.keys.includes(d.key) && (layer.params[d.key] ?? d.default) !== d.default).length;
}

/** Whether the effect is changing the picture. */
export function finishEffectOn(layer: Pick<Layer, 'params' | 'modulations' | 'links'>, effect: FinishEffect, definitions: readonly ParameterDefinition[]): boolean {
  if (hasPower(effect)) return Object.keys(effect.power).some(key => (layer.params[key] ?? 0) !== 0 || moves(layer, key));
  return effect.keys.some(key => moves(layer, key)) || changedSettings(layer, effect, definitions) > 0;
}

/** The short text on the effect's row. Empty while it is off. */
export function finishSummary(layer: Pick<Layer, 'params' | 'modulations' | 'links'>, effect: FinishEffect, definitions: readonly ParameterDefinition[]): string {
  if (!finishEffectOn(layer, effect, definitions)) return '';
  if (effect.summary) return effect.summary(layer.params);
  const changed = changedSettings(layer, effect, definitions);
  return changed ? `${changed} changed` : 'Animated';
}

/** An animated switch setting belongs to the Motion tab, so the switch leaves it alone. */
export function powerLocked(layer: Pick<Layer, 'modulations'>, effect: FinishEffect): boolean {
  return Object.keys(effect.power).some(key => !!layer.modulations[key]);
}

/**
 * Flips the effect. Off stores the switch settings and zeroes them; on restores what was stored, or the effect's
 * starting amount, with its opening look while none of its settings were ever touched. Everything else on the effect
 * stays as set, so turning it back on returns the same look.
 */
export function toggleFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[], stored?: Record<string, number>): { layer: Layer; stored?: Record<string, number> } {
  if (!hasPower(effect) || powerLocked(layer, effect)) return { layer, stored };
  const params = { ...layer.params };
  // A linked amount goes quiet with the effect, and comes back with it.
  const linked = (on: boolean) => layer.links && { links: layer.links.map(l => l.target in effect.power ? { ...l, on } : l) };
  if (finishEffectOn(layer, effect, definitions)) {
    const kept: Record<string, number> = {};
    for (const key of Object.keys(effect.power)) { kept[key] = params[key] ?? 0; params[key] = 0; }
    return { layer: { ...layer, params, ...linked(false) }, stored: kept };
  }
  const fresh = !stored && !changedSettings(layer, effect, definitions) && !effect.keys.some(key => moves(layer, key));
  Object.assign(params, stored ?? effect.power, fresh && effect.start);
  return { layer: { ...layer, params, ...linked(true) }, stored: undefined };
}

/** Returns every setting of the effect to its default and removes its animation and links. */
export function resetFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  const params = { ...layer.params }, modulations = { ...layer.modulations };
  for (const d of definitions) if (effect.keys.includes(d.key)) { params[d.key] = d.default; delete modulations[d.key]; }
  return dropLayerLinks({ ...layer, params, modulations }, effect.keys);
}

/**
 * The effects shown on a layer's Finish list: anything on, anything with changed settings, and anything added or
 * switched off during this session, so a switch never makes its row disappear.
 */
export function finishRackEffects(layer: Layer, definitions: readonly ParameterDefinition[], added: ReadonlySet<string> = new Set()): FinishEffect[] {
  return finishEffectsFor(layer, definitions).filter(effect => added.has(effect.id) || finishEffectOn(layer, effect, definitions) || changedSettings(layer, effect, definitions) > 0);
}

/** Adding an effect makes it visible at once: a switched effect that is off turns on. */
export function addFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[], stored?: Record<string, number>): { layer: Layer; stored?: Record<string, number> } {
  if (!hasPower(effect) || finishEffectOn(layer, effect, definitions)) return { layer, stored };
  return toggleFinishEffect(layer, effect, definitions, stored);
}

/** Effects whose name, group or description contains every word of the search. */
export function searchFinishEffects(effects: readonly FinishEffect[], query: string): FinishEffect[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return effects.filter(effect => { const text = `${effect.label} ${effect.group} ${effect.description}`.toLowerCase(); return words.every(word => text.includes(word)); });
}

/** The picker's cards: the chosen group (or all), narrowed by the search words. */
export function pickerEffects(effects: readonly FinishEffect[], group: FinishGroup | 'All', query: string): FinishEffect[] {
  return searchFinishEffects(group === 'All' ? effects : effects.filter(effect => effect.group === group), query);
}

/** Whether a Print screen control applies, given the layer's other print choices. */
export function printControlShown(layer: Pick<Layer, 'params' | 'modulations' | 'links'>, key: string): boolean {
  const p = layer.params, type = Math.round(p.printType ?? 0), colour = Math.round(p.printColour ?? 0), retro = colour === 4;
  if (key === 'printMix') return true;
  if (!((p.printMix ?? 0) > 0 || moves(layer, 'printMix'))) return false;
  if (key === 'printDot') return type === 0;
  if (key === 'printMatrix') return type === 2;
  if (key === 'printWave') return type < 2;
  if (key === 'printInk') return colour === 1;
  if (key === 'printRetro') return retro;
  if (key === 'printShimmer') return type === 2 || type === 3;
  // RGB light and CMYK ink screen each channel, which Invert leaves alone; the whole-colour screen and Retro flip.
  if (key === 'printInvert') return colour < 2 || retro;
  // Retro spans its whole palette in hard steps and fills every pixel, so these do nothing there.
  if (key === 'printMax' || key === 'printSoft' || key === 'printPaper') return !retro;
  if (key.startsWith('printEdge')) return Math.round(p.printArea ?? 0) > 0;
  return true;
}

/** Choices of a Print screen control that cannot be picked: Retro palette draws the Classic dot as Round. */
export function printDisabledOptions(layer: Pick<Layer, 'params'>, key: string): number[] | undefined {
  return key === 'printDot' && Math.round(layer.params.printColour ?? 0) === 4 ? [1] : undefined;
}
