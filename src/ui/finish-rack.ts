/**
 * The Finish list: which effects a layer can take, whether each is doing anything, what its row says, and how its
 * switch turns it off and back on without losing the settings. Pure, so the rules are tested apart from the panel.
 */
import { clockTarget } from '../core/clocks';
import { isHandOf } from '../core/hand-links';
import { dropLayerLinks, setLayerLink } from '../core/layer-links';
import { FIRST_EFFECTS, chainOrder, withOrder } from '../core/effect-order';
import { moves, type Link } from '../react/links';
import { CHAR_KEYS, FEEDBACK_KEYS, LED_KEYS, TILE_KEYS, VHS_KEYS, DROP_KEYS, CRT_KEYS, JPEG_KEYS, DATABEND_KEYS, SORT_KEYS, STRATA_KEYS, MOSH_KEYS, POP_KEYS, RASTER_KEYS, POINTS_KEYS, NEON_KEYS, RAY_KEYS, GLOW_KEYS, GRADE_KEYS, GRADIENT_KEYS, KEY_KEYS, LIQUID_KEYS, LUMA_WARP_KEYS, MIRROR_KEYS, POLAR_KEYS, PRINT_KEYS, SLIT_KEYS, SPLIT_KEYS, TOON_KEYS, WARP_KEYS } from '../core/finishing';
import { supportsGlow } from '../rendering/bloom';
import { GRADIENT_PALETTES } from '../rendering/colour-lens';
import { FINISH_LOOKS, KALEIDOSCOPE_INPUT, readParameterDefinitions, type FinishLook } from '../core/project';
import { kaleidoscopeInput, supportsFeedback } from '../rendering/feedback';
import { EXTRA_CHOICES, EXTRA_OF, type ExtraId } from '../rendering/extras';
import { supportsMosh } from '../rendering/datamosh';
import { CHAR_SETS, LED_SHAPES, TILE_STYLES } from '../rendering/tiles';
import { NEON_FLOWS } from '../rendering/neon';
import { POINTS_FORMS, DEPTH_FROM } from '../rendering/depth';
import { SORT_SHAPES } from '../rendering/sort';
import { STRATA_SHAPES, ownsStrata } from '../rendering/strata';
import { CRT_MASKS, DATABEND_AXES, DATABEND_MODES, DROP_FILLS } from '../rendering/signal';
import { SLIT_MODES, supportsSlitScan } from '../rendering/slitscan';
import { LIQUID_STYLES, LUMA_SOURCES, MIRROR_MODES, POLAR_MODES, WARP_FIELDS } from '../rendering/warp';
import type { Layer, Modulation, ParameterDefinition, RackEntry } from '../shared/types';

export const FINISH_GROUPS = ['Colour', 'Light', 'Lens', 'Depth', 'Warp', 'Surface', 'Time', 'Signal'] as const;
export type FinishGroup = typeof FINISH_GROUPS[number];

export interface FinishEffect {
  id: string;
  label: string;
  group: FinishGroup;
  description: string;
  keys: string[];
  /** The amount (first) and anything else the switch turns off, and the value each takes when first switched on. Empty: no amount. */
  power: Record<string, number>;
  /** The opening look: the settings an effect is added with, unless it already has its own. */
  start?: Record<string, number>;
  supported: (layer: Layer) => boolean;
  summary?: (params: Record<string, number>) => string;
}

const TONE_KEYS = ['toneContrast', 'tonePivot', 'toneGamma', 'shadowLift', 'highlightRoll', 'vibrance'];
const always = () => true;
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** One of the effects of rendering/extras: its settings and name come from there, and its row names one choice. */
const extra = (id: ExtraId, group: FinishGroup, description: string, choice?: string, start?: Record<string, number>, power = 1): FinishEffect => ({ id, label: EXTRA_OF[id].label, group, description, keys: EXTRA_OF[id].keys,
  power: { [EXTRA_OF[id].keys[0]]: power }, ...(start ? { start } : {}), supported: always, summary: p => choice ? EXTRA_CHOICES[choice][Math.round(p[choice] ?? 0)] ?? '' : percent(p[EXTRA_OF[id].keys[0]] ?? 0) });

export const FINISH_EFFECTS: FinishEffect[] = [
  { id: 'colour', label: 'Colour', group: 'Colour', description: 'Saturation, hue and exposure.', keys: ['saturation', 'hue', 'exposure'], power: {}, supported: always },
  { id: 'tone', label: 'Tone', group: 'Colour', description: 'Contrast, gamma, shadows, highlights and vibrance.', keys: TONE_KEYS, power: {}, supported: always },
  { id: 'balance', label: 'Colour balance', group: 'Colour', description: 'Warms, cools and tints the layer, with separate shadow and highlight colour.', keys: GRADE_KEYS, power: {}, supported: always },
  { id: 'gradient', label: 'Gradient map', group: 'Colour', description: 'Recolours the layer by brightness using a palette.', keys: GRADIENT_KEYS, power: { gradMix: 1 }, start: { gradPalette: 10 }, supported: always, summary: p => GRADIENT_PALETTES[Math.round(p.gradPalette ?? 0)]?.name ?? '' },
  { id: 'key', label: 'Key', group: 'Colour', description: 'Cuts the layer out by brightness or colour.', keys: KEY_KEYS, power: { keyMix: 1 }, supported: always, summary: p => Math.round(p.keyMode ?? 0) === 1 ? 'Hue' : 'Brightness' },
  { id: 'glow', label: 'Glow', group: 'Light', description: 'Bright areas spill soft light.', keys: GLOW_KEYS, power: { glowMix: .4 }, supported: supportsGlow, summary: p => percent(p.glowMix ?? 0) },
  { id: 'split', label: 'Colour split', group: 'Light', description: 'Pulls colour apart along edges, lenses or waves.', keys: SPLIT_KEYS, power: { splitAmount: 36, splitOrder: 0 }, start: { splitSamples: 9 }, supported: always, summary: p => (p.splitAmount ?? 0) > 0 ? `${Number((p.splitAmount ?? 0).toFixed(1))} px` : 'Channels' },
  { id: 'neon', label: 'Neon trails', group: 'Light', description: 'Lights up the edges as thin lines and combs glowing hairs out of them.', keys: NEON_KEYS, power: { neonAmount: 1 }, supported: always, summary: p => NEON_FLOWS[Math.round(p.neonFlow ?? 0)] ?? '' },
  { id: 'rays', label: 'Light rays', group: 'Light', description: 'Shafts of light burst from the bright parts, away from a point you place.', keys: RAY_KEYS, power: { rayAmount: 1 }, supported: always, summary: p => percent(p.rayAmount ?? 0) },
  extra('arc', 'Light', 'Lightning that crawls over the picture, bends round its shapes and strikes again and again.', 'arcColour'),
  extra('aura', 'Light', 'Glowing outlines run out from the shapes in the picture, one after another, like rings on water.', 'auraForm'),
  extra('laser', 'Light', 'Laser beams in the colours of the picture sweep through smoke: a fan, crossed beams, a burst or a sheet of light.', 'laserForm'),
  extra('spark', 'Light', 'Sparks leave the bright parts of the picture and rise, fall, burst outward or drift like fireflies.', 'sparkForm'),
  extra('vapour', 'Light', 'The light in the picture comes off as glowing smoke that curls away.'),
  extra('scan', 'Light', 'A line of light sweeps over the dark picture and lights it up as it passes: across, round like radar, in rings or through its depth.', 'scanForm'),
  extra('bokeh', 'Lens', 'Lights open into soft discs, hexagons, stars or hearts, as through a lens out of focus.', 'bokehShape'),
  extra('dome', 'Lens', 'Domes of glass burst out over the picture, stretch it and split it into rainbows.', 'domeGlass'),
  extra('shatter', 'Lens', 'Breaks the picture like glass: shards fly, tumble, flash and pull back together.', 'shatterForm'),
  extra('rain', 'Lens', 'A wet window: drops that hold the picture upside down, run, and wipe the mist.'),
  extra('blob', 'Lens', 'Pieces of clear glass float over the picture, bend it at their edges and melt into each other.', 'blobForm'),
  extra('grate', 'Lens', 'Every light throws rainbows, as through diffraction glasses: stars or spirals.', 'grateForm'),
  extra('sink', 'Lens', 'Dark stars bend the picture round them, ringed with its own light.'),
  extra('water', 'Lens', 'The picture lies at the bottom of a pool, under a moving net of sunlight.'),
  extra('defocus', 'Lens', 'Soft, zooming, spinning or streaked blur, a tilted lens, or frosted glass.', 'defocusForm', undefined, .6),
  { id: 'pop', label: 'Depth', group: 'Depth', description: 'Light and dark become a relief, seen from an angle.', keys: POP_KEYS, power: { popAmount: .6 }, supported: always, summary: p => Math.round(p.popShow ?? 0) ? 'Depth map' : Math.round(p.popSteps ?? 0) ? `${Math.round(p.popSteps)} sheets` : DEPTH_FROM[Math.round(p.popFrom ?? 0)] ?? '' },
  { id: 'cloud', label: 'Point cloud', group: 'Depth', description: 'Thousands of glowing dots hung in space: a sheet, a ball or a tunnel.', keys: POINTS_KEYS, power: { pointsAmount: 1 }, supported: always, summary: p => POINTS_FORMS[Math.round(p.pointsForm ?? 0)] ?? '' },
  { id: 'raster', label: 'Raster lines', group: 'Depth', description: 'Redraws the picture as a tilted sheet of scan lines that its light pushes into hills.', keys: RASTER_KEYS, power: { rasterAmount: 1 }, supported: always, summary: p => `${Math.round(p.rasterLines ?? 96)} lines` },
  extra('blocks', 'Depth', 'Raises the picture into a field of 3D towers, pins or balls, with a camera that swings round it.', 'blocksForm'),
  extra('extrude', 'Depth', 'Bright shapes become the front of solid blocks that run back into the dark.', 'extrudeForm'),
  extra('wrap', 'Depth', 'The picture is wrapped round a turning ball, cube, ring or drum.', 'wrapForm'),
  extra('terrain', 'Depth', 'The picture lies down as hills and you fly over it.', 'terrainForm'),
  extra('chamber', 'Depth', 'You stand in a room or fly down a shaft with the picture on every wall.', 'chamberForm'),
  extra('flight', 'Depth', 'The bright parts come out of the distance, sheet after sheet, and pass you.'),
  extra('lake', 'Depth', 'The picture stands over dark water that ripples and carries its light.', 'lakeForm'),
  extra('silk', 'Depth', 'The picture is printed on cloth that hangs, flies or lies crumpled.', 'silkForm'),
  extra('fur', 'Depth', 'The picture grows a coat of fur, longest where it is bright, and the wind runs through it.'),
  { id: 'warp', label: 'Warp', group: 'Warp', description: 'Bends the picture with waves, ripples, magnets, a twirl, lenses, panels or ribbed glass.', keys: WARP_KEYS, power: { bendAmount: .15 }, supported: always, summary: p => WARP_FIELDS[Math.round(p.bendField ?? 0)] ?? '' },
  { id: 'liquid', label: 'Liquid', group: 'Warp', description: 'Swirls and melts the picture along flowing currents.', keys: LIQUID_KEYS, power: { liquidAmount: .25 }, supported: always, summary: p => LIQUID_STYLES[Math.round(p.liquidStyle ?? 0)] ?? '' },
  { id: 'lumaWarp', label: 'Luma Warp', group: 'Warp', description: 'Melts the picture along its own light, or along the layer below.', keys: LUMA_WARP_KEYS, power: { lumaWarpAmount: .2 }, supported: always, summary: p => LUMA_SOURCES[Math.round(p.lumaWarpSource ?? 0)] ?? '' },
  { id: 'polar', label: 'Polar', group: 'Warp', description: 'Wraps the picture into a circle, an unrolled strip, an endless tunnel or a spiral of itself.', keys: POLAR_KEYS, power: { polarAmount: 1 }, start: { polarMode: 2, polarRepeats: 3 }, supported: always, summary: p => POLAR_MODES[Math.round(p.polarMode ?? 0)] ?? '' },
  { id: 'mirror', label: 'Mirror', group: 'Warp', description: 'Reflects the picture into halves, quarters, wedges, tiles or triangles.', keys: MIRROR_KEYS, power: { mirrorAmount: 1 }, start: { mirrorMode: 3 }, supported: always, summary: p => MIRROR_MODES[Math.round(p.mirrorMode ?? 0)] ?? '' },
  { id: 'sort', label: 'Pixel sort', group: 'Warp', description: 'Sorts runs of pixels by brightness into long streaks, across, out from a centre or around it.', keys: SORT_KEYS, power: { sortAmount: 1 }, start: { sortUneven: .8 }, supported: always, summary: p => SORT_SHAPES[Math.round(p.sortShape ?? 0)] ?? '' },
  { id: 'strata', label: 'Strata', group: 'Warp', description: 'Draws the layer as bright contour lines that pile up over bright areas and flow outward.', keys: STRATA_KEYS, power: { strataAmount: 1 }, supported: l => !ownsStrata(l), summary: p => STRATA_SHAPES[Math.round(p.strataShape ?? 0)] ?? '' },
  extra('punch', 'Warp', 'Kicks the camera on every hit: zoom, shake, roll and motion blur.'),
  extra('refold', 'Warp', 'Mirrors inside mirrors: the picture is folded over and over into a jewel that keeps turning.', 'refoldForm'),
  extra('hyper', 'Warp', 'The picture tiles a curved world that shrinks for ever towards its edge, as in Escher’s circles.', 'hyperForm'),
  extra('smear', 'Warp', 'From one line on, the picture is pulled out into long silky ribbons of colour.', 'smearForm'),
  extra('vault', 'Warp', 'Cuts the picture into rings that turn against each other like the lock of a vault.', 'vaultForm'),
  { id: 'print', label: 'Print screen', group: 'Surface', description: 'Halftone dots, line screens, ordered dither, blue noise and retro palettes.', keys: PRINT_KEYS, power: { printMix: 1 }, supported: always, summary: p => ['Dots', 'Lines', 'Dither', 'Blue noise'][Math.round(p.printType ?? 0)] ?? '' },
  { id: 'led', label: 'LED wall', group: 'Surface', description: 'Rebuilds the picture as a wall of glowing LEDs. Characters and Tiles replace it where stacked.', keys: LED_KEYS, power: { ledAmount: 1 }, start: { ledSize: 14, ledDot: .8, ledBrightness: 2, ledGlow: .6 }, supported: always, summary: p => LED_SHAPES[Math.round(p.ledShape ?? 0)] ?? '' },
  { id: 'chars', label: 'Characters', group: 'Surface', description: 'Rebuilds the picture from text characters. Stacks over LED wall by replacing it.', keys: CHAR_KEYS, power: { charAmount: 1 }, start: { charSet: 4, charSize: 24, charWeight: .4, charFill: .06, charGlow: .4, charSwaps: 8 }, supported: always, summary: p => CHAR_SETS[Math.round(p.charSet ?? 0)]?.name ?? '' },
  { id: 'tiles', label: 'Tiles', group: 'Surface', description: 'Rebuilds the picture from mosaic, bricks, beads, hexagons, facets, glass or sequins. Stacks over LED wall and Characters by replacing them.', keys: TILE_KEYS, power: { tileAmount: 1 }, start: { tileStyle: 3, tileSize: 36, tileRelief: .7, tileShine: .6 }, supported: always, summary: p => TILE_STYLES[Math.round(p.tileStyle ?? 0)] ?? '' },
  { id: 'flat', label: 'Flat colour', group: 'Surface', description: 'Hard palette bands and contour outlines.', keys: TOON_KEYS, power: { toonMix: 1 }, supported: always, summary: p => `${Math.round(p.toonBands ?? 5)} bands` },
  extra('chrome', 'Surface', 'Liquid metal: chrome, gold, an oil film, holographic foil or black glass.', 'chromeFinish'),
  extra('maze', 'Surface', 'Grows a living labyrinth out of the picture, like coral or a fingerprint.', 'mazeColour'),
  extra('cutup', 'Surface', 'Cuts the frame into panels of close-ups, miniatures and flipped colours that keep changing.', 'cutupInside'),
  extra('track', 'Surface', 'Marks the brightest places with boxes, numbers and lines, like a tracking camera.', 'trackMark'),
  extra('brush', 'Surface', 'Thick strokes that follow the shapes, with bristle marks that catch the light.'),
  extra('weave', 'Surface', 'The picture made again in woven cloth, knitting or cross-stitch.', 'weaveForm'),
  extra('burn', 'Surface', 'The picture is eaten away behind a creeping, glowing rim.', 'burnForm', undefined, .7),
  { id: 'time', label: 'Time displacement', group: 'Time', description: 'Parts of the frame show other moments of the loop.', keys: SLIT_KEYS, power: { slitShift: 1 }, supported: supportsSlitScan, summary: p => SLIT_MODES[Math.round(p.slitMode ?? 0)] ?? '' },
  { id: 'feedback', label: 'Feedback', group: 'Time', description: 'Each frame keeps a faded, moved echo of the last.', keys: FEEDBACK_KEYS, power: { echo: .8 }, start: { echo: 1, echoZoom: 1.035, echoRotate: 1.5, echoHue: -3, echoWindow: .7, echoRound: 1, echoSquare: 1, echoBlend: 1 }, supported: supportsFeedback, summary: p => percent(p.echo ?? 0) },
  { id: 'mosh', label: 'Datamosh', group: 'Signal', description: 'A broken video stream: the old picture is dragged along by the motion of the new one.', keys: MOSH_KEYS, power: { moshAmount: 1 }, supported: supportsMosh, summary: p => percent(p.moshAmount ?? 0) },
  { id: 'vhs', label: 'VHS', group: 'Signal', description: 'Worn videotape: wobbling lines, bleeding colour, noise and a torn bottom edge.', keys: VHS_KEYS, power: { vhsAmount: 1 }, start: { vhsTracking: .5, vhsBleed: .6, vhsNoise: .45, vhsAge: .4 }, supported: always },
  { id: 'drop', label: 'Dropout', group: 'Signal', description: 'Bands of the picture drop out, slide away or smear.', keys: DROP_KEYS, power: { dropAmount: 1 }, start: { dropFill: 3, dropVary: .8, dropBands: 12, dropChance: .2 }, supported: always, summary: p => DROP_FILLS[Math.round(p.dropFill ?? 0)] ?? '' },
  { id: 'crt', label: 'CRT', group: 'Signal', description: 'An old tube screen: curved glass, scan lines, a colour mask and dark corners.', keys: CRT_KEYS, power: { crtAmount: 1 }, start: { crtLines: 300, crtMaskSize: 6, crtLineDepth: .6, crtGlow: .5, crtBrightness: 1.65 }, supported: always, summary: p => CRT_MASKS[Math.round(p.crtMask ?? 0)] ?? '' },
  { id: 'jpeg', label: 'JPEG damage', group: 'Signal', description: 'Heavy picture compression: blocky detail, smeared colour, broken blocks and rows that lose their place.', keys: JPEG_KEYS, power: { jpegAmount: 1 }, start: { jpegSlips: .5, jpegGlitchSwaps: 8 }, supported: always },
  { id: 'databend', label: 'Databend', group: 'Signal', description: 'Treats the picture as sound: echoes, combs, folds, stutters, corruption and slips.', keys: DATABEND_KEYS, power: { databendAmount: 1 }, start: { databendMode: 5, databendSplit: .6, databendRows: 18, databendCycles: 4 }, supported: always, summary: p => `${DATABEND_MODES[Math.round(p.databendMode ?? 0)] ?? ''}, ${DATABEND_AXES[Math.round(p.databendAxis ?? 2)] ?? ''}` },
  extra('jolt', 'Signal', 'The picture breaks into slices and blocks on the beat, then is whole again.'),
  extra('aerial', 'Signal', 'A weak broadcast: ghosts, a picture that rolls and leans, snow and false colour.'),
  extra('circuit', 'Signal', 'An old games console with its memory wired wrong: tiles in the wrong places, in the wrong colours.'),
  extra('meter', 'Signal', 'The picture as a broadcast monitor measures it: every column drawn as light at the height of its brightness.', 'meterForm'),
  extra('wobb', 'Signal', 'A television tube with magnets held to the glass: its lines are pushed about and burn where they crowd.', 'wobbForm'),
];

/** The effects this layer shows: supported, with at least one of their settings available. */
export function finishEffectsFor(layer: Layer, definitions: readonly ParameterDefinition[]): FinishEffect[] {
  const available = byKey(definitions);
  // A Kaleidoscope on Layer below or Feedback manages its own echo, so the generic Feedback effect would do nothing.
  const ownEcho = layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) >= KALEIDOSCOPE_INPUT.below;
  return FINISH_EFFECTS.filter(effect => !(ownEcho && effect.id === 'feedback') && effect.supported(layer) && effect.keys.some(key => available.has(key)));
}

export function hasPower(effect: FinishEffect): boolean {
  return Object.keys(effect.power).length > 0;
}

/** A list of settings by their keys, worked out once: every effect looks its own up in it. */
const byKeys = new WeakMap<readonly ParameterDefinition[], ReadonlyMap<string, ParameterDefinition>>();
export function byKey(definitions: readonly ParameterDefinition[]): ReadonlyMap<string, ParameterDefinition> {
  let map = byKeys.get(definitions);
  if (!map) byKeys.set(definitions, map = new Map(definitions.map(d => [d.key, d])));
  return map;
}
/** How many settings differ from their defaults. */
export function changedSettings(layer: Pick<Layer, 'params'>, effect: FinishEffect, definitions: readonly ParameterDefinition[]): number {
  const all = byKey(definitions);
  let changed = 0;
  for (const key of effect.keys) { const d = all.get(key); if (d && (layer.params[key] ?? d.default) !== d.default) changed++; }
  return changed;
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

/** The settings a switch turns off: the amounts, or everything for an effect that has no amount. */
const switchKeys = (effect: FinishEffect): string[] => hasPower(effect) ? Object.keys(effect.power) : effect.keys;

/** What the switch gives an effect it has nothing to put back for: its usual amount, at its opening look's strength where that differs. */
const usualAmounts = (effect: FinishEffect): Record<string, number> =>
  Object.fromEntries(Object.entries(effect.power).map(([key, value]) => [key, effect.start?.[key] ?? value]));

/** The setting that fades the effect in, and the amount it was made to sit at. Null for the three colour effects that have none. */
export function finishAmount(effect: FinishEffect): { key: string; usual: number } | null {
  const [key] = Object.keys(effect.power);
  return key ? { key, usual: usualAmounts(effect)[key] } : null;
}

/** What an effect's switch never touches: the snapshots of its dials. */
const kept = (layer: Layer, id: string): RackEntry => { const snapshots = layer.rack?.[id]?.snapshots; return snapshots ? { snapshots } : {}; };
const withRack = (layer: Layer, id: string, entry: RackEntry | null): Layer => {
  const { rack, ...rest } = layer, { [id]: _old, ...others } = rack ?? {};
  const next = entry ? { ...others, [id]: entry } : others;
  return Object.keys(next).length ? { ...rest, rack: next } : rest;
};

/** Whether the switch would do anything: it is on, or there is something for it to turn on. */
export function canToggle(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): boolean {
  return hasPower(effect) || finishEffectOn(layer, effect, definitions) || !!layer.rack?.[effect.id]?.amounts;
}

/**
 * Flips the effect. Off keeps its amounts and their motion in the layer's rack and returns them to rest; on puts them
 * back, or gives the effect its usual amount. Every other setting stays, so turning it back on returns the same look.
 */
export function toggleFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  if (!canToggle(layer, effect, definitions)) return layer;
  const on = !finishEffectOn(layer, effect, definitions), keys = switchKeys(effect);
  const params = { ...layer.params }, modulations = { ...layer.modulations }, stored = layer.rack?.[effect.id];
  // A linked setting goes quiet with the effect, and comes back with it.
  const links = layer.links && { links: layer.links.map(l => keys.includes(l.target) ? { ...l, on } : l) };
  if (on) {
    Object.assign(params, stored?.amounts ?? usualAmounts(effect));
    Object.assign(modulations, stored?.motion);
    return withRack({ ...layer, params, modulations, ...links }, effect.id, kept(layer, effect.id));
  }
  const amounts: Record<string, number> = {}, motion: Record<string, Modulation> = {};
  for (const d of definitions) if (keys.includes(d.key)) {
    amounts[d.key] = params[d.key] ?? d.default; params[d.key] = d.default;
    if (modulations[d.key]) { motion[d.key] = modulations[d.key]; delete modulations[d.key]; }
  }
  return withRack({ ...layer, params, modulations, ...links }, effect.id, { ...kept(layer, effect.id), amounts, ...(Object.keys(motion).length ? { motion } : {}) });
}

/** Off by its switch, with a level kept to come back to. An effect only faded to 0 is not muted. */
export function isMuted(layer: Pick<Layer, 'kind' | 'params' | 'modulations' | 'links' | 'rack'>, effect: FinishEffect): boolean {
  return !!layer.rack?.[effect.id]?.amounts && !finishEffectOn(layer, effect, readParameterDefinitions(layer.kind));
}
/** The rack's M: like the switch, but an effect standing at 0% is muted at 0%, never brought in at its usual amount. */
export function muteFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  if (isMuted(layer, effect) || finishEffectOn(layer, effect, definitions)) return toggleFinishEffect(layer, effect, definitions);
  return withRack(layer, effect.id, { ...kept(layer, effect.id), amounts: Object.fromEntries(definitions.filter(d => switchKeys(effect).includes(d.key)).map(d => [d.key, layer.params[d.key] ?? d.default])) });
}

/** Turns effects on and off so that exactly these are on: every effect at once, or one alone. */
export function setFinishEffectsOn(layer: Layer, effects: readonly FinishEffect[], definitions: readonly ParameterDefinition[], ids: ReadonlySet<string>): Layer {
  return effects.reduce((l, effect) => finishEffectOn(l, effect, definitions) === ids.has(effect.id) ? l : toggleFinishEffect(l, effect, definitions), layer);
}

/** Returns every setting of the effect to its default, with its animation and links gone, and takes it off the rack. */
export function removeFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  const next = clearFinishEffect(layer, effect, definitions);
  // Added again later, it starts in its usual place.
  return next.order ? withOrder(next, next.order.filter(id => id !== effect.id)) : next;
}
function clearFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  const params = { ...layer.params }, modulations = { ...layer.modulations };
  for (const d of definitions) if (effect.keys.includes(d.key)) { params[d.key] = d.default; delete modulations[d.key]; }
  return withRack(dropLayerLinks({ ...layer, params, modulations }, [...effect.keys, clockTarget(effect.id), ...(layer.links ?? []).map(l => l.target).filter(t => isHandOf(t, effect.id))]), effect.id, null);
}

/** Back to the look it was added with, at the amount it has now, so the picture does not lose the effect. */
export function resetFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  const amount = finishAmount(effect)?.key, fresh = addFinishEffect(clearFinishEffect(layer, effect, definitions), effect, definitions);
  if (!amount) return fresh;
  const links = layer.links?.filter(l => l.target === amount) ?? [], entry = layer.rack?.[effect.id];
  const next = withRack({ ...fresh, params: { ...fresh.params, [amount]: layer.params[amount] ?? 0 },
    modulations: layer.modulations[amount] ? { ...fresh.modulations, [amount]: layer.modulations[amount] } : fresh.modulations }, effect.id, entry ?? {});
  return links.length ? { ...next, links: [...next.links ?? [], ...links] } : next;
}

/** The effects on a layer's rack, in the order they work: those added, and any that are on or have changed settings without having been added here. */
export function finishRackEffects(layer: Layer, definitions: readonly ParameterDefinition[]): FinishEffect[] {
  const order = [...FIRST_EFFECTS, ...chainOrder(layer)];
  return finishEffectsFor(layer, definitions).filter(effect => !!layer.rack?.[effect.id] || finishEffectOn(layer, effect, definitions) || changedSettings(layer, effect, definitions) > 0)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Time displacement, Feedback and Datamosh replay the layer itself, so they always come first. */
export const canMove = (effect: FinishEffect): boolean => !FIRST_EFFECTS.includes(effect.id);
/** Gives the effect the place another one on the rack has; that one moves over. */
export function moveFinishEffect(layer: Layer, id: string, to: string, definitions: readonly ParameterDefinition[]): Layer {
  const ids = finishRackEffects(layer, definitions).filter(canMove).map(effect => effect.id), at = ids.indexOf(to);
  if (at < 0 || !ids.includes(id) || id === to) return layer;
  ids.splice(ids.indexOf(id), 1); ids.splice(at, 0, id);
  return withOrder(layer, ids);
}

/** Puts one effect back to what it was in `before`, leaving everything else as it is now. */
export function restoreFinishEffect(layer: Layer, before: Layer, effect: FinishEffect): Layer {
  const params = { ...layer.params }, { order: _order, ...rest } = layer;
  for (const key of effect.keys) if (key in before.params) params[key] = before.params[key]; else delete params[key];
  return withRack({ ...rest, params, ...(before.order ? { order: before.order } : {}) }, effect.id, before.rack?.[effect.id] ?? null);
}

/** Another effect in one's place: the same spot in the chain and the same share of its amount, so the mix holds. */
export function swapFinishEffect(layer: Layer, from: FinishEffect, to: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  if (from.id === to.id || layer.rack?.[to.id] || finishEffectOn(layer, to, definitions)) return layer;
  const ids = finishRackEffects(layer, definitions).filter(canMove).map(e => e.id), at = ids.indexOf(from.id);
  const share = (effect: FinishEffect, l: Layer) => { const amount = finishAmount(effect), d = amount && definitions.find(x => x.key === amount.key); return amount && d ? { amount, max: d.max, value: l.rack?.[effect.id]?.amounts?.[d.key] ?? l.params[d.key] ?? d.default } : null; };
  const old = share(from, layer), next = addFinishEffect(removeFinishEffect(layer, from, definitions), to, definitions), now = share(to, next);
  const level = now ? { ...next, params: { ...next.params, [now.amount.key]: old ? Math.max(0, old.value / old.max * now.max) : now.amount.usual } } : next;
  const set = now && isMuted(layer, from) ? muteFinishEffect(level, to, definitions) : level;
  if (at < 0 || !canMove(to)) return set;
  ids[at] = to.id;
  return withOrder(set, ids);
}

/** Puts an effect before another one, or last, adding it at 0% if the layer has not got it. */
export function placeFinishEffect(layer: Layer, effect: FinishEffect, before: string | null, definitions: readonly ParameterDefinition[]): Layer {
  const next = addFinishEffect(layer, effect, definitions);
  if (!canMove(effect) || before === effect.id) return next;
  const ids = finishRackEffects(next, definitions).filter(e => canMove(e) && e.id !== effect.id).map(e => e.id), at = before ? ids.indexOf(before) : -1;
  ids.splice(at < 0 ? ids.length : at, 0, effect.id);
  return withOrder(next, ids);
}

/**
 * Adds an effect at 0%: its opening look is ready, its amount is not raised, so the picture stays as it is until the
 * slider or the switch brings it in. An effect with settings of its own keeps them.
 */
export function addFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  if (layer.rack?.[effect.id]) return layer;
  // On already, without having been added: it only takes its place.
  if (finishEffectOn(layer, effect, definitions)) return withRack(layer, effect.id, {});
  const fresh = !changedSettings(layer, effect, definitions);
  const look = Object.entries(effect.start ?? {}).filter(([key]) => !(key in effect.power));
  return withRack(fresh && look.length ? { ...layer, params: { ...layer.params, ...Object.fromEntries(look) } } : layer, effect.id, {});
}

/** The ready-made looks of one effect: those that set nothing else. */
export const effectPresets = (effect: FinishEffect): FinishLook[] => FINISH_LOOKS.filter(look => {
  const keys = Object.keys(look.params);
  return keys.length > 0 && keys.every(key => effect.keys.includes(key));
});
/** One effect set as a preset has it. Its amount stays (0% where it is new), and so do the other effects and their order. */
export function applyEffectPreset(layer: Layer, effect: FinishEffect, preset: FinishLook, definitions: readonly ParameterDefinition[]): Layer {
  const added = addFinishEffect(layer, effect, definitions), mine = effect.keys.filter(key => !(key in effect.power));
  const params = { ...added.params }, modulations = { ...added.modulations };
  for (const d of definitions) if (mine.includes(d.key)) { params[d.key] = preset.params[d.key] ?? d.default; delete modulations[d.key]; }
  return dropLayerLinks({ ...added, params, modulations }, mine);
}

/** The layer with this effect at its usual amount: what resting on it in the library shows. */
export function auditionFinishEffect(layer: Layer, effect: FinishEffect, definitions: readonly ParameterDefinition[]): Layer {
  return finishEffectOn(layer, effect, definitions) ? layer : toggleFinishEffect(addFinishEffect(layer, effect, definitions), effect, definitions);
}

export interface CopiedEffect { id: string; params: Record<string, number>; modulations: Record<string, Modulation>; links: Link[]; entry: RackEntry }
/** The effects with all their settings, motion, links and switch positions, ready to go onto another layer. */
export function copyFinishEffects(layer: Layer, effects: readonly FinishEffect[]): CopiedEffect[] {
  const own = <T,>(values: Record<string, T>, keys: string[]) => Object.fromEntries(Object.entries(values).filter(([key]) => keys.includes(key)));
  return structuredClone(effects.map(({ id, keys }) => ({ id, params: own(layer.params, keys), modulations: own(layer.modulations, keys),
    links: layer.links?.filter(l => keys.includes(l.target) || l.target === clockTarget(id) || isHandOf(l.target, id)) ?? [], entry: layer.rack?.[id] ?? {} })));
}
/** Puts copied effects on a layer, each in place of its own and in the order they were copied in; those the layer cannot take are left out. */
export function pasteFinishEffects(layer: Layer, copied: readonly CopiedEffect[], definitions: readonly ParameterDefinition[]): Layer {
  const available = finishEffectsFor(layer, definitions);
  const pasted = copied.reduce((l, item) => {
    const effect = available.find(e => e.id === item.id);
    if (!effect) return l;
    const { params, modulations, links, entry } = structuredClone(item), clean = clearFinishEffect(l, effect, definitions);
    const next = withRack({ ...clean, params: { ...clean.params, ...params }, modulations: { ...clean.modulations, ...modulations } }, effect.id, entry);
    // A layer's links need names of their own.
    return links.reduce((to, link) => setLayerLink(to, link.target, { ...link, id: crypto.randomUUID() }), next);
  }, layer);
  const ids = finishRackEffects(pasted, definitions).filter(canMove).map(e => e.id), moved = copied.map(item => item.id).filter(id => ids.includes(id));
  let next = 0;
  return withOrder(pasted, ids.map(id => moved.includes(id) ? moved[next++] : id));
}

/** Effects whose name, group or description contains every word of the search. */
export function searchFinishEffects(effects: readonly FinishEffect[], query: string): FinishEffect[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return effects.filter(effect => { const text = `${effect.label} ${effect.group} ${effect.description}`.toLowerCase(); return words.every(word => text.includes(word)); });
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
