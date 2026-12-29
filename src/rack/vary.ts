/**
 * Vary: a new look for one device, as far from the one it has as Amount says, and never where a hand has said no. Pure.
 * What it may touch on an instrument is what `varyLayer` may; this adds shares, limits, locks and, far out, another form.
 */
import { PRESETS, fineStep, readParameterDefinitions, seededRandom, snapParameter, varyLayer, visibleParameterDefinitions } from '../core/project';
import { moves } from '../react/links';
import type { Layer, ParameterDefinition } from '../shared/types';
import type { Glide } from '../core/glide';
import { asleep, canDial, deviceDefinitions, deviceOfKey, effectOf, settingName, type DeviceId } from './dials';
import { COLUMNS, columnOfKey } from './rail';

/** What a hand has said about one device. Kept by instrument or effect until the app closes. */
export interface Hold {
  /** How much of Amount each part takes, 0 to 1; 1 where nothing is said. A part is a column of an instrument, or one setting of an effect. */ shares: Readonly<Record<string, number>>;
  /** Settings that stay, and parts that do. */ locks: ReadonlySet<string>;
  /** Where a setting may land. */ limits: Readonly<Record<string, readonly [number, number]>>;
}
export const NO_HOLD: Hold = { shares: {}, locks: new Set(), limits: {} };
/** The palette, among the settings of Colour. */
export const PALETTE_KEY = '@palette';
/** Over this it may take another form. */
export const NEAR = .6;

const KEEP_NONE = { palette: false, structure: false, motion: false, material: false };
/** What a look is made of rather than how much of it there is: over NEAR these come together, from one ready-made look. Never what guards against flashing, sets the quality or counts how often something happens. */
const FORMS = new Set(('style variant form mode colorMode profile fill sweep pattern axis layout group motif flowMode inkMode reliefMode glassScene figure figureB fieldType formType orbitPiece orbitLayout orbitMotion textureSet source ' +
  'totemFigure lampShape agateStyle agateView agatePetals barShape barSlide panelMove panelWave dotRelief formKind strataShape soundView moireForm rayForm rayPlace naveForm shardCut shardMove eyeLook infForm ferroForm ferroField boltForm swarmFrom swarmTo ' +
  'hallForm hallMove voxForm voxMove voxTile voxRoom afterForm afterDance afterClose laceMade laceForm laceVary laceWall laceGrid doodleView doodleTravel doodlePattern doodleMirror roseForm roseView roseTravel creaseForm creaseFill creaseMirror creaseSides').split(' '));
/** Turned by chance these flash the whole picture. */
const FLASHES = new Set(['toonCycles']);

/** The part of the device a setting belongs to. */
export const partOf = (layer: Layer, device: DeviceId, key: string): string => device !== 'src' ? key : key === PALETTE_KEY ? COLUMNS[3] : COLUMNS[columnOfKey(layer, key)];
const isChoice = (d: ParameterDefinition) => d.step === 1 && d.max - d.min < 90;
const locked = (layer: Layer, device: DeviceId, hold: Hold, key: string) => hold.locks.has(key) || hold.locks.has(partOf(layer, device, key));
const shareOf = (layer: Layer, device: DeviceId, hold: Hold, key: string) => hold.shares[partOf(layer, device, key)] ?? 1;

/** Settings of the device that Vary may ever change, whatever is locked. */
export function varied(layer: Layer, device: DeviceId, held: (d: ParameterDefinition) => boolean = () => false): ParameterDefinition[] {
  const effect = effectOf(device);
  if (device !== 'src' && !effect) return [];
  return deviceDefinitions(layer, device).filter(d => canDial(d) && !(effect && d.key in effect.power) && !FLASHES.has(d.key) && !moves(layer, d.key) && !held(d));
}
/** The parts a share can be given to, in the order they stand. */
export function partsOf(layer: Layer, device: DeviceId, held?: (d: ParameterDefinition) => boolean): { id: string; label: string }[] {
  const defs = varied(layer, device, held);
  if (device !== 'src') return defs.map(d => ({ id: d.key, label: settingName(d, device) }));
  const has = new Set(defs.map(d => partOf(layer, device, d.key)));
  return COLUMNS.filter((title, i) => has.has(title) || i === 3).map(title => ({ id: title, label: title }));
}

/** The device's look: what the history keeps and gives back. */
export interface Look { params: Record<string, number>; palette?: string[] }
export function lookOf(layer: Layer, device: DeviceId): Look {
  const effect = effectOf(device);
  if (effect) return { params: Object.fromEntries(effect.keys.filter(key => !(key in effect.power) && key in layer.params).map(key => [key, layer.params[key]])) };
  return { params: Object.fromEntries(Object.entries(layer.params).filter(([key]) => key === 'seed' || deviceOfKey(layer, key) === 'src')), palette: [...layer.palette] };
}
/** The look on this layer, except what is locked or moves by itself. */
export function wearLook(layer: Layer, device: DeviceId, look: Look, hold: Hold = NO_HOLD): Layer {
  const params = Object.fromEntries(Object.entries(look.params).filter(([key]) => !moves(layer, key) && !locked(layer, device, hold, key)));
  return { ...layer, params: { ...layer.params, ...params }, ...look.palette && !locked(layer, device, hold, PALETTE_KEY) ? { palette: [...look.palette] } : {} };
}
export const sameLook = (a: Look, b: Look): boolean => Object.keys({ ...a.params, ...b.params }).every(key => Math.abs((a.params[key] ?? NaN) - (b.params[key] ?? NaN)) < 1e-6) && (a.palette ?? []).join() === (b.palette ?? []).join();

/** `amount` 0 to 1. `reseed`: what grows from chance may grow anew, which cannot be done slowly. */
export function varyDevice(layer: Layer, device: DeviceId, amount: number, hold: Hold, seed: number, reseed = false, held?: (d: ParameterDefinition) => boolean): Layer {
  const src = device === 'src', random = seededRandom(seed >>> 0), share = (key: string) => locked(layer, device, hold, key) ? 0 : shareOf(layer, device, hold, key);
  const within = (d: ParameterDefinition, value: number) => {
    const [low, high] = hold.limits[d.key] ?? [d.min, d.max];
    // Past its limits a setting lands anywhere inside them, rather than always at the same end.
    return snapParameter(d, value < low || value > high ? low + random() * (high - low) : value, fineStep(d));
  };
  const params = { ...layer.params };
  let palette = layer.palette;
  if (src) {
    let base = layer;
    if (random() < (amount - NEAR) / (1 - NEAR) && layer.kind !== 'meridian') {
      const all = readParameterDefinitions(layer.kind), looks = PRESETS.filter(p => p.kind === layer.kind && (layer.kind !== 'scope' || p.params.scopeMode === (layer.params.scopeMode ?? 0)));
      const forms = all.filter(d => FORMS.has(d.key) && canDial(d) && !moves(layer, d.key) && !held?.(d) && random() < share(d.key));
      const others = looks.filter(p => forms.some(d => (p.params[d.key] ?? layer.params[d.key]) !== layer.params[d.key]));
      const from = others[Math.floor(random() * others.length)];
      if (from) { base = { ...layer, params: { ...layer.params } }; for (const d of forms) if (from.params[d.key] !== undefined) params[d.key] = base.params[d.key] = within(d, from.params[d.key]); }
    }
    const next = varyLayer(base, Math.min(1, amount / NEAR), KEEP_NONE, seed);
    for (const d of varied(base, device, held)) {
      const part = share(d.key), now = base.params[d.key] ?? d.default, to = next.params[d.key] ?? now;
      const [low, high] = hold.limits[d.key] ?? [d.min, d.max];
      if (part && (to !== now || now < low || now > high)) params[d.key] = within(d, now + (to - now) * part);
    }
    if (random() < share(PALETTE_KEY) * amount / NEAR) palette = next.palette;
    if (reseed && share(COLUMNS[0]) && share(COLUMNS[1])) params.seed = next.params.seed;
  } else {
    const resting = asleep(layer, device);
    for (const d of varied(layer, device, held)) {
      const far = amount * share(d.key), now = layer.params[d.key] ?? d.default;
      if (!far || resting.has(d.key) || isChoice(d) && far <= NEAR) continue;
      // Half of Amount reaches as far as Vary always did here: 30% of the range either way.
      const reach = (d.max - d.min) * far * .6, [low, high] = hold.limits[d.key] ?? [d.min, d.max], at = Math.min(high, Math.max(low, now));
      const from = Math.max(low, at - reach), to = Math.min(high, at + reach);
      params[d.key] = snapParameter(d, from + random() * (to - from));
    }
  }
  return { ...layer, params, palette };
}

/** The glide from what the picture shows to a look, or null where there is nothing to do slowly. The seed is left out: it has nothing between. */
export function glideBetween(shown: Layer, next: Layer, part: string, ms: number): Glide | null {
  const defs = new Map([...readParameterDefinitions(next.kind), ...visibleParameterDefinitions(next)].map(d => [d.key, d])), params: Glide['params'] = {}, cut: string[] = [];
  for (const [key, to] of Object.entries(next.params)) {
    const d = defs.get(key), from = shown.params[key] ?? d?.default;
    if (!d || from === undefined || from === to || !canDial(d)) continue;
    params[key] = [from, to];
    if (isChoice(d)) cut.push(key);
  }
  const palette = shown.palette.join() === next.palette.join() || shown.palette.length !== next.palette.length ? undefined : [[...shown.palette], [...next.palette]] as Glide['palette'];
  return ms > 0 && (palette || Object.keys(params).length) ? { layer: next.id, part, ms, params, cut, palette } : null;
}

/** The same for a Camera look, by its dials: only those that go somewhere. */
export function varyDials(dials: readonly { key: string; value: number; min: number; max: number; step: number; moving?: boolean; asleep?: boolean }[], amount: number, hold: Hold, seed: number): Record<string, number> {
  const random = seededRandom(seed >>> 0);
  return Object.fromEntries(dials.flatMap((d): [string, number][] => {
    const far = amount * (hold.shares[d.key] ?? 1), roll = random(), reach = (d.max - d.min) * far * .6, from = Math.max(d.min, d.value - reach), to = Math.min(d.max, d.value + reach);
    if (!far || d.moving || d.asleep || d.step === 1 && d.max - d.min < 90 && far <= NEAR) return [];
    const value = Math.min(d.max, Math.max(d.min, d.min + Math.round((from + roll * (to - from) - d.min) / d.step) * d.step));
    return value === d.value ? [] : [[d.key, value]];
  }));
}
