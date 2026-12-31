/**
 * The rack's devices and their dials: the instrument, each effect and the layer itself, with eight dials each, picked to
 * be the settings worth playing. Pure. The MIDImix and the rack on screen both read their dials from here.
 */
import { handOf, isHandTarget } from '../core/hand-links';
import { defaultPinsOf } from '../core/default-pins';
import { pinsOf, storeSnapshot, wander } from '../core/macros';
import { MACRO_PINS_MAX, clampParameter, fineStep, macroDefinitions, readParameterDefinitions, snapParameter, visibleParameterDefinitions } from '../core/project';
import { steadily, steadyDefinitions } from '../core/steady';
import { moves } from '../react/links';
import type { Layer, LayerKind, MacroSlot, ParameterDefinition } from '../shared/types';
import { balanceControlVisible, gradientControlVisible, keyControlVisible, splitControlVisible } from '../rendering/colour-lens';
import { depthControlVisible } from '../rendering/depth';
import { EXTRAS, extraControlVisible } from '../rendering/extras';
import { signalControlVisible } from '../rendering/signal';
import { slitControlVisible } from '../rendering/slitscan';
import { sortControlVisible } from '../rendering/sort';
import { ownsStrata, strataControlVisible } from '../rendering/strata';
import { tileControlVisible } from '../rendering/tiles';
import { warpControlVisible } from '../rendering/warp';
import { FINISH_EFFECTS, byKey, finishAmount, hasPower, isMuted, printControlShown, type FinishEffect } from '../ui/finish-rack';

import { unitsOf } from './units';

export const DIAL_COUNT = 8;
/** `src` is the instrument, `layer` the layer itself; anything else is an effect's id. */
export type DeviceId = string;
/** One setting a dial moves, and the stretch of its range it covers (0 to 1; `from` above `to` runs it backwards). */
export interface DialTarget { key: string; from?: number; to?: number }
export type Dial = DialTarget[];

const LAYER = (key: string, label: string, min: number, max: number, def: number): ParameterDefinition => ({ key, label, min, max, step: .01, default: def, section: 'Shape' });
export const LAYER_SETTINGS: readonly ParameterDefinition[] = [LAYER('opacity', 'Opacity', 0, 1, 1), LAYER('transform.scale', 'Size', .05, 8, 1), LAYER('transform.x', 'Horizontal', -2, 2, 0), LAYER('transform.y', 'Vertical', -2, 2, 0), LAYER('transform.rotation', 'Rotation', -Math.PI, Math.PI, 0)];
/** The layer's size runs to 8×; a knob covers the part that is of use while playing. */
const LAYER_DIALS: Dial[] = [[{ key: 'opacity' }], [{ key: 'transform.scale', from: 0, to: .3711 }], [{ key: 'transform.x', from: .25, to: .75 }], [{ key: 'transform.y', from: .25, to: .75 }], [{ key: 'transform.rotation' }]];

/** Fills the ready-made set of the instruments that have fewer than eight default pins. */
const TOP_UP: Partial<Record<LayerKind, string[]>> = { oil: ['iridescence', 'cellSize'], orbital: ['orbitTwist', 'orbitRoll'], smokecloud: ['cloudCore'], texturecuts: ['backgroundOpacity'] };

/**
 * The settings that matter most on each effect, best first; its amount always comes before them, on dial 1. Left out on
 * purpose: menus, whole counts per loop and anything else that makes the picture jump.
 */
export const EFFECT_DIALS: Record<string, string> = {
  colour: 'hue saturation exposure', tone: 'toneContrast shadowLift highlightRoll toneGamma vibrance tonePivot',
  balance: 'gradeTemperature gradeTint gradeShadowTint gradeHighlightTint',
  gradient: 'gradOffset gradMidpoint gradRepeat', key: 'keyLow keyHigh keySoftness keyHue keyHueRange',
  glow: 'glowSize glowThreshold glowStreak glowTint glowSpread', split: 'splitAngle splitWaves splitBlocks splitThreshold splitChance splitSamples',
  neon: 'neonTrail neonGlow neonPicture neonLength neonWidth neonCurl neonDetail', rays: 'rayLength rayFrom rayStreaks rayX rayY rayDim raySway',
  arc: 'arcCount arcSize arcJag arcGlow arcFollow arcPicture arcWidth', bokeh: 'bokehSize bokehLight bokehBlur bokehMany bokehFrom bokehRing bokehDrift',
  pop: 'popBulge popTiltX popTiltY popShadow popFog popSway popLight', cloud: 'pointsHeight pointsSize pointsScatter pointsTilt pointsTurn pointsBlur pointsGlow',
  raster: 'rasterHeight rasterLines rasterWidth rasterTilt rasterTurn rasterSurface rasterSway', blocks: 'blocksHeight blocksCount blocksTilt blocksTurn blocksWave blocksGap blocksFog',
  warp: 'bendScale bendAngle bendChroma bendDetail bendPoints bendFalloff', liquid: 'liquidScale liquidDetail liquidTrail liquidChroma liquidSteps',
  lumaWarp: 'lumaWarpAngle lumaWarpThreshold lumaWarpSoft lumaWarpChroma', polar: 'polarTwist polarCentreX polarCentreY polarRepeats', mirror: 'mirrorSegments mirrorAngle',
  sort: 'sortLength sortLow sortHigh sortAngle sortChance sortUneven', strata: 'strataDensity strataPush strataWidth strataCarry strataFill strataSpread strataAngle',
  shatter: 'shatterSpread shatterTumble shatterGap shatterSplit shatterCount shatterGlint shatterDrift', dome: 'domeHold domeBuild domeBend domeSplit domeRipple domeWidth domeFilm domeShimmer domeScale',
  punch: 'punchZoom punchShake punchRoll punchHold punchBlur punchSplit',
  print: 'printSize printAngle printGain printWave printMax printSoft printFloor', led: 'ledSize ledDot ledBrightness ledGlow ledFlicker ledDead ledScan',
  chars: 'charSize charContrast charBrightness charFill charGlow charWeight', tiles: 'tileSize tileRelief tileJitter tileGrout tileLight tileShine',
  flat: 'toonBands toonOutline toonOffset toonSoftness', chrome: 'chromeRelief chromeTint chromeMelt chromeSoft chromeCover chromeScale',
  maze: 'mazeSize mazeWeight mazeRelief mazeRounds mazePicture', rain: 'rainDrops rainSize rainFog rainRun rainShine', cutup: 'cutupLevels cutupBusy cutupZoom cutupFollow cutupInvert cutupLine cutupLight',
  aura: 'auraGap auraReach auraWidth auraGlow auraFrom auraWave auraPicture',
  laser: 'laserSpread laserLight laserSweep laserWave laserSmoke laserWidth laserPicture',
  spark: 'sparkMany sparkSize sparkTravel sparkTail sparkGlow sparkWind sparkPicture',
  vapour: 'vapourLength vapourCurl vapourLight vapourWisps vapourAngle vapourPicture vapourTint',
  scan: 'scanTrail scanLight scanKick scanWires scanRest scanWidth scanAngle',
  blob: 'blobSize blobBend blobMerge blobZoom blobSplit blobFrost blobPicture',
  grate: 'grateReach grateLight grateLength gratePicture gratePure grateFrom grateTurn',
  sink: 'sinkSize sinkPull sinkSwirl sinkRing sinkDisc sinkOrbit sinkSplit',
  water: 'waterLight waterFocus waterScale waterBend waterDeep waterSplit waterTint',
  defocus: 'defocusLift defocusKeep defocusAngle defocusX defocusY defocusSway',
  refold: 'refoldTurn refoldShift refoldGrow refoldZoom refoldDepth refoldSway refoldLine',
  hyper: 'hyperZoom hyperTurn hyperDrift hyperLine hyperFlip hyperFade',
  smear: 'smearAt smearWave smearAngle smearTwist smearSheen smearScale smearSway',
  vault: 'vaultTurn vaultCount vaultSwing vaultZoom vaultDepth vaultLine vaultLag',
  extrude: 'extrudeDepth extrudeFrom extrudeSide extrudeFill extrudeSway extrudeRib extrudeFade',
  wrap: 'wrapSize wrapRelief wrapTilt wrapTurn wrapShine wrapRim wrapBehind',
  terrain: 'terrainHeight terrainTilt terrainScale terrainNear terrainGlow terrainFog terrainSway',
  chamber: 'chamberLens chamberStretch chamberEdge chamberFog chamberSway chamberTwist chamberDepth',
  flight: 'flightDepth flightFrom flightTwist flightScatter flightEdge flightFog flightSway',
  lake: 'lakeLine lakeRipple lakeLight lakeRings lakeGlint lakeFade lakeScale',
  silk: 'silkFolds silkDepth silkSharp silkSheen silkShade silkSway',
  fur: 'furLength furFine furWind furGusts furComb furClump furShine',
  brush: 'brushSize brushRelief brushLong brushShine brushStretch brushCoarse brushRich',
  weave: 'weaveCount weaveThick weaveFibre weaveLoose weaveShine weaveShade weaveCloth',
  burn: 'burnHeat burnRim burnScale burnSwing burnAsh burnRough burnFollow',
  jolt: 'joltShift joltBlocks joltSplit joltHits joltHold joltSlices joltChance',
  aerial: 'aerialGhost aerialBend aerialSkew aerialRoll aerialSnow aerialRainbow aerialColour',
  circuit: 'circuitSwap circuitLines circuitWires circuitColours circuitCycle circuitRepeat circuitScroll',
  meter: 'meterLight meterHeight meterFine meterColour meterGlow meterPicture meterGrid',
  wobb: 'wobbForce wobbLines wobbWidth wobbPile wobbSplit wobbWaves wobbGlow',
  track: 'trackCount trackSize trackLinks trackFrom trackText trackWidth trackPicture', time: 'slitSpan slitTwist slitZoom slitSlices slitDecay slitSmooth slitChroma',
  feedback: 'echoZoom echoRotate echoDriftX echoDriftY echoHue echoMelt echoLens', mosh: 'moshPush moshSmooth moshWrong moshBlock moshDetail moshHold moshHeal',
  vhs: 'vhsTracking vhsBleed vhsNoise vhsHeadSwitch vhsAge', drop: 'dropChance dropBands dropVary dropBurst', crt: 'crtCurve crtLineDepth crtLines crtGlow crtBrightness crtCorners crtMaskSize',
  jpeg: 'jpegQuality jpegChroma jpegGlitch jpegBlock jpegSlips', databend: 'databendDistance databendSplit databendRepeats databendFeedback databendDepth databendRows',
};

/** Whether a dial can play a setting. Unlike a link, a hand may step a whole number: segments, bands, an angle. */
export const canDial = (d: ParameterDefinition): boolean => d.max > d.min && !d.structural && !d.momentary && !d.preparation;

const EFFECTS = new Map(FINISH_EFFECTS.map(e => [e.id, e]));
const EFFECT_KEYS = new Set(FINISH_EFFECTS.filter(e => e.id !== 'colour').flatMap(e => e.keys));
export const effectOf = (device: DeviceId): FinishEffect | undefined => EFFECTS.get(device);
type InUse = (layer: Layer, key: string) => boolean;
/** Settings of the plain effects that wait on others: [any of these up, for these]. */
const waits = (...rules: [string[], string[]][]): InUse => (layer, key) => rules.every(([on, waiting]) => !waiting.includes(key) || on.some(k => (layer.params[k] ?? 0) > 0 || moves(layer, k)));
const IN_USE: Record<string, InUse> = {
  glow: waits([['glowStreak'], ['glowStreakAngle', 'glowStreakShape']]), flat: waits([['toonOutline'], ['toonOutlineColor']]),
  feedback: waits([['echoFrame', 'echoWindow'], ['echoRound', 'echoSquare', 'echoEdge']], [['echoStreak'], ['echoStreakAxis']]),
  split: splitControlVisible, gradient: gradientControlVisible, balance: balanceControlVisible, key: keyControlVisible, warp: warpControlVisible, liquid: warpControlVisible, lumaWarp: warpControlVisible, polar: warpControlVisible, mirror: warpControlVisible,
  led: tileControlVisible, chars: tileControlVisible, tiles: tileControlVisible, print: printControlShown, sort: sortControlVisible, strata: strataControlVisible, time: slitControlVisible,
  vhs: signalControlVisible, drop: signalControlVisible, crt: signalControlVisible, jpeg: signalControlVisible, databend: signalControlVisible,
  pop: depthControlVisible, raster: depthControlVisible, cloud: depthControlVisible, neon: depthControlVisible, rays: depthControlVisible, ...Object.fromEntries(EXTRAS.map(e => [e.id, extraControlVisible])),
};
/** A setting that is part of the instrument itself, not of an effect on it. Strata the instrument has the Strata effect's own settings. */
const onSource = (layer: Layer, key: string): boolean => !EFFECT_KEYS.has(key) || ownsStrata(layer) && EFFECTS.get('strata')!.keys.includes(key);
/** The effect as if it were faded in, so a look can be made ready first. */
const fadedIn = (layer: Layer, amount: { key: string; usual: number } | null | undefined): Layer => amount && !(layer.params[amount.key] ?? 0) ? { ...layer, params: { ...layer.params, [amount.key]: amount.usual } } : layer;
/** The settings that do something in the effect's present mode, or would with a slider of it up. */
function inUse(layer: Layer, effect: FinishEffect, steady = true): (key: string) => boolean {
  const test = IN_USE[effect.id], amount = finishAmount(effect), seen = fadedIn(layer, amount);
  if (!test) return () => true;
  const shows = steady ? steadily(layer, test, seen) : (key: string) => test(seen, key);
  return key => key === amount?.key || shows(key);
}

/** A setting's name on its own effect, where "Mirror segments" need only say Segments. */
export function shortName(label: string, device: DeviceId): string {
  const [first, ...rest] = label.split(' '), own = effectOf(device);
  if (!own || !rest.length || !own.label.toLowerCase().split(' ').some(word => word === first.toLowerCase() || word === `${first.toLowerCase()}s`)) return label;
  const name = rest.join(' ');
  return name[0].toUpperCase() + name.slice(1);
}
/** A setting as its device names it: an effect's own amount is just that. */
export const settingName = (d: ParameterDefinition, device: DeviceId): string => { const own = effectOf(device); return own && finishAmount(own)?.key === d.key ? 'Amount' : shortName(d.label, device); };
/** The name a changed set is kept under: an instrument's kind, or the effect. */
export const setName = (layer: Layer, device: DeviceId): string => device === 'src' ? layer.kind : device === 'layer' ? 'layer' : `fx.${device}`;

/** The dials as shipped, or as the look's own pins make them. */
export function readyDials(layer: Layer, device: DeviceId): Dial[] {
  if (device === 'layer') return LAYER_DIALS;
  const effect = effectOf(device), amount = effect && finishAmount(effect);
  const used = effect && inUse(layer, effect);
  const keys = effect ? [...(amount ? [amount.key] : []), ...(EFFECT_DIALS[effect.id] ?? '').split(' ').filter(key => key && used!(key))]
    : layer.macros ? layer.macros.pins : [...defaultPinsOf(layer), ...TOP_UP[layer.kind] ?? []];
  return keys.slice(0, DIAL_COUNT).map(key => [{ key }]);
}
/** Changed sets, by setName. The app keeps them (rack/dial-sets), not the look. */
export type DialSets = Readonly<Record<string, Dial[]>>;
export const dialsOf = (layer: Layer, device: DeviceId, sets: DialSets): Dial[] => sets[setName(layer, device)] ?? readyDials(layer, device);

/** Every setting this device has with its menus as they are. No slider adds one or takes one away; `asleep` says which do nothing now. */
export function deviceDefinitions(layer: Layer, device: DeviceId): readonly ParameterDefinition[] {
  if (device === 'layer') return LAYER_SETTINGS;
  const effect = effectOf(device), all = steadyDefinitions(layer);
  if (effect) { const used = inUse(layer, effect); return all.filter(d => effect.keys.includes(d.key) && used(d.key)); }
  return all.filter(d => onSource(layer, d.key));
}
/** The settings of a device that do nothing until a slider beside them is up. */
const sleeping = new WeakMap<Layer, Map<DeviceId, ReadonlySet<string>>>();
export function asleep(layer: Layer, device: DeviceId): ReadonlySet<string> {
  const known = sleeping.get(layer) ?? new Map<DeviceId, ReadonlySet<string>>(), keys = known.get(device) ?? sleepers(layer, device);
  sleeping.set(layer, known.set(device, keys));
  return keys;
}
function sleepers(layer: Layer, device: DeviceId): ReadonlySet<string> {
  if (device === 'layer') return new Set();
  const effect = effectOf(device), awake = new Set(visibleParameterDefinitions(layer).map(d => d.key)), used = effect && inUse(layer, effect, false);
  return new Set(deviceDefinitions(layer, device).filter(d => !awake.has(d.key) || used && !used(d.key)).map(d => d.key));
}
/** The device a setting sits on. */
export const deviceOfKey = (layer: Layer, key: string): DeviceId => isHandTarget(key) ? handOf(key).split('.')[0] : LAYER_SETTINGS.some(d => d.key === key) ? 'layer' : onSource(layer, key) ? 'src' : FINISH_EFFECTS.find(e => e.id !== 'colour' && e.keys.includes(key))?.id ?? 'src';
export function definitionOf(layer: Layer, key: string): ParameterDefinition | undefined {
  return LAYER_SETTINGS.find(d => d.key === key) ?? byKey(readParameterDefinitions(layer.kind)).get(key);
}

/** The muted effect that keeps this setting's value while it is off, if one does. */
export const keptBy = (layer: Layer, device: DeviceId, key: string): FinishEffect | undefined => {
  // An instrument's own Hue is Colour's too: while Colour is muted both show and set the value it keeps.
  const colour = EFFECTS.get('colour')!, effect = effectOf(device) ?? (device === 'src' && colour.keys.includes(key) ? colour : undefined);
  return effect && (effect.power[key] !== undefined || !hasPower(effect)) && effect.keys.includes(key) && isMuted(layer, effect) ? effect : undefined;
};
/** A setting as its device shows it: a muted effect shows the level it will come back at. */
export function readSetting(layer: Layer, device: DeviceId, key: string): number {
  if (key === 'opacity') return layer.opacity;
  if (key.startsWith('transform.')) return layer.transform[key.slice(10) as 'x'];
  const fallback = definitionOf(layer, key)?.default ?? 0;
  const muted = keptBy(layer, device, key);
  return (muted ? layer.rack![muted.id].amounts![key] : undefined) ?? layer.params[key] ?? fallback;
}
/** Sets a setting from its device. A muted effect stays muted; an effect touched here keeps its place in the rack, even at 0. */
export function writeSetting(layer: Layer, device: DeviceId, key: string, value: number): Layer {
  const d = definitionOf(layer, key);
  if (!d || !Number.isFinite(value)) return layer;
  const n = clampParameter(value, d);
  if (key === 'opacity') return n === layer.opacity ? layer : { ...layer, opacity: n };
  if (key.startsWith('transform.')) return n === readSetting(layer, device, key) ? layer : { ...layer, transform: { ...layer.transform, [key.slice(10)]: n } };
  const effect = effectOf(device), muted = keptBy(layer, device, key), entry = layer.rack?.[muted?.id ?? device];
  if (muted) return entry!.amounts![key] === n ? layer : { ...layer, rack: { ...layer.rack, [muted.id]: { ...entry, amounts: { ...entry!.amounts, [key]: n } } } };
  const kept = effect && !entry ? { ...layer, rack: { ...layer.rack, [device]: {} } } : layer;
  return n === layer.params[key] ? kept : { ...kept, params: { ...kept.params, [key]: n } };
}

export interface DialState {
  /** The settings it moves that exist here now, the first of them giving it its name and its reading. */
  targets: { d: ParameterDefinition; device: DeviceId; from: number; to: number }[];
  label: string;
  /** What it says: the setting's own value, or its share of the way where it is an amount or moves several. */
  read: string;
  /** Where it stands, 0 to 1. */
  at: number;
  /** One step of its first setting, as a share of the dial. */
  step: number;
  /** An animation or a link moves it now, so a hand would fight it. */
  moving: boolean;
  /** All it moves waits for a slider that is down. */
  asleep: boolean;
}
const within = (d: ParameterDefinition, value: number) => (value - d.min) / (d.max - d.min);

/** A dial ready to draw or play; null when it holds nothing, or nothing this look shows. */
export function dialState(layer: Layer, device: DeviceId, dial: Dial | undefined): DialState | null {
  if (!dial?.length) return null;
  const visible = byKey(steadyDefinitions(layer));
  const own = effectOf(device);
  const targets = dial.flatMap(({ key, from = 0, to = 1 }) => {
    const d = LAYER_SETTINGS.find(s => s.key === key) ?? visible.get(key);
    // A dial of the Colour effect moves the same hue as the instrument's own, through whichever device was asked.
    return d && (LAYER_SETTINGS.includes(d) || canDial(d)) ? [{ d, device: own?.keys.includes(key) || device === 'src' && onSource(layer, key) ? device : deviceOfKey(layer, key), from, to }] : [];
  });
  if (!targets.length) return null;
  // Set beyond the dial's stretch from elsewhere: the stretch reaches out to it, so the first turn carries on from there.
  const first = targets[0], place = within(first.d, readSetting(layer, first.device, first.d.key)), low = Math.min(first.from, first.to), high = Math.max(first.from, first.to);
  if (place > high || place < low) { const end = place > high ? high : low; targets[0] = { ...first, ...(first.from === end ? { from: place } : { to: place }) }; }
  const { d, from, to, device: on } = targets[0], span = to - from, amount = own && finishAmount(own)?.key === d.key;
  const value = readSetting(layer, on, d.key), at = span ? Math.min(1, Math.max(0, (within(d, value) - from) / span)) : 0;
  return { targets, label: settingName(d, device), moving: targets.some(t => moves(layer, t.d.key)), asleep: targets.every(t => asleep(layer, t.device).has(t.d.key)), at,
    read: amount || d.key === 'opacity' ? String(Math.round(value / d.max * 100)) : targets.length > 1 ? String(Math.round(at * 100)) : unitsOf(d).show(value),
    step: Math.min(1, d.step / (d.max - d.min) / Math.max(1e-6, Math.abs(span))) };
}
/** Turns a dial to a place, 0 to 1. Every setting on it goes to its own part of its range. */
export function turnDial(layer: Layer, dial: DialState, at: number, fine = false): Layer {
  const place = Math.min(1, Math.max(0, at));
  return dial.targets.reduce((l, { d, device, from, to }) => {
    const value = d.min + (from + (to - from) * place) * (d.max - d.min);
    return writeSetting(l, device, d.key, snapParameter(d, value, fine ? fineStep(d) : d.step));
  }, layer);
}

const dialKeys = (layer: Layer, device: DeviceId, sets: DialSets) => dialsOf(layer, device, sets).flatMap(dial => dialState(layer, device, dial)?.targets ?? []);

export const snapshotOf = (layer: Layer, device: DeviceId, slot: MacroSlot): Record<string, number> | undefined => device === 'src' ? layer.macros?.snapshots?.[slot] : layer.rack?.[device]?.snapshots?.[slot];
/** Keeps where the device's dials stand. An instrument's go with the look's macros, where Perform already shows them. */
export function storeDeviceSnapshot(layer: Layer, device: DeviceId, slot: MacroSlot, sets: DialSets): Layer {
  const targets = dialKeys(layer, device, sets);
  if (!targets.length || device === 'layer') return layer;
  if (device === 'src') {
    const can = new Set(macroDefinitions(layer.kind).map(d => d.key)), pins = [...new Set([...pinsOf(layer), ...targets.map(t => t.d.key).filter(key => can.has(key))])].slice(0, MACRO_PINS_MAX);
    return storeSnapshot({ ...layer, macros: { ...layer.macros, pins } }, slot);
  }
  const values = Object.fromEntries(targets.filter(t => t.device === device).map(t => [t.d.key, readSetting(layer, device, t.d.key)]));
  const entry = layer.rack?.[device] ?? {};
  return { ...layer, rack: { ...layer.rack, [device]: { ...entry, snapshots: { ...entry.snapshots, [slot]: values } } } };
}
export function recallDeviceSnapshot(layer: Layer, device: DeviceId, slot: MacroSlot): Layer {
  return Object.entries(snapshotOf(layer, device, slot) ?? {}).reduce((l, [key, value]) => writeSetting(l, device, key, value), layer);
}
/** Moves the device's dials a little, at random. An effect's amount and anything already moving stay. */
export function randomDials(layer: Layer, device: DeviceId, sets: DialSets, seed: number): Layer {
  const effect = effectOf(device), amount = effect && finishAmount(effect)?.key;
  const targets = dialKeys(layer, device, sets).filter(t => t.d.key !== amount && t.d.key !== 'opacity' && !moves(layer, t.d.key));
  const values = wander(Object.fromEntries(targets.map(t => [t.d.key, readSetting(layer, t.device, t.d.key)])), targets.map(t => t.d), seed);
  return targets.reduce((l, t) => writeSetting(l, t.device, t.d.key, values[t.d.key]), layer);
}
