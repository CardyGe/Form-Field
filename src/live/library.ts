/**
 * The library looks as data: what each one is called on its controls, where it starts from and what sound moves. Their panel
 * (LibraryControls), saved settings, repair and links are all made from this, so a new look is one entry here, its label in
 * LOOK_LABELS and its class in LiveRenderer.
 */
import { AURORA, CANDY, DEEP_REEF, ELECTRIC, HOT_SIGNAL, ICE_FIRE, NEON_STRATA, PRISM, SUNSET_RAVE, VAPOR } from '../core/palettes';
import type { LiveControl } from './settings';

/** options: a choice, stored as its number. more: kept under More. */
export interface LibraryControl<K extends string = string> extends LiveControl<K> { options?: readonly string[]; more?: boolean; unit?: string }
export interface LibraryStart<K extends string = string> { label: string; values: Partial<Record<K, number>>; palette?: readonly string[] }
export interface LibraryLook<K extends string = string> {
  note: string;
  controls: readonly LibraryControl<K>[];
  /** Each sets every control: one it leaves out goes to its default. The first is the look's default. */
  starts: readonly LibraryStart<K>[];
  palette: readonly string[];
  /** What Movement on the bass and Glow on the beat move. */
  bass: K; beat: K;
  /** Signals it listens to with no link set up, while this control is above 0. */
  hears?: { while: K; signals: readonly string[] };
}
export type LibrarySettings<K extends string = string> = Record<K, number> & { palette: string[] };

const slide = <K extends string>(key: K, label: string, value: number, extra: Partial<LibraryControl<K>> = {}): LibraryControl<K> =>
  ({ key, label, min: 0, max: 1, step: .01, default: value, ...extra });
const choose = <K extends string>(key: K, label: string, options: readonly string[], value = 0): LibraryControl<K> =>
  ({ key, label, min: 0, max: options.length - 1, step: 1, default: value, options });
const look = <K extends string>(definition: LibraryLook<K>) => definition;

export const LIBRARY = {
  shadows: look({
    note: 'A row of coloured lamps. Everyone casts a shadow from each one.',
    controls: [
      slide('lamps', 'Lamps', 5, { min: 1, max: 7, step: 1 }),
      slide('lit', 'Dark ↔ Lit wall', 0),
      slide('spread', 'Spread', .5),
      slide('size', 'Size', .45),
      slide('lag', 'Lag', .5, { max: 1.5, step: .1, unit: ' s' }),
      slide('beams', 'Beams', .15),
      slide('soft', 'Softness', .35, { more: true }),
      slide('drift', 'Lamps move', .3, { more: true }),
      slide('glow', 'Glow', .4, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Neon', values: {}, palette: NEON_STRATA },
      { label: 'White wall', values: { lit: 1, lamps: 5, spread: .55, size: .5, lag: .2, beams: 0, soft: .3, glow: .1 }, palette: PRISM },
      { label: 'Giants', values: { lamps: 3, spread: .85, size: .85, lag: .7, beams: .2, soft: .7 }, palette: SUNSET_RAVE },
      { label: 'Haze', values: { lamps: 3, spread: .3, size: .12, lag: 0, beams: .8, soft: .2, drift: .7, glow: .5 }, palette: AURORA },
    ],
    palette: NEON_STRATA, bass: 'size', beat: 'glow',
  }),
  dust: look({
    note: 'People are made of specks. Moving blasts them off.',
    controls: [
      choose('speck', 'Speck', ['Dust', 'Sparks', 'Pixels']),
      slide('amount', 'Amount', .75),
      slide('return', 'Return', .5),
      slide('response', 'Movement response', 1, { max: 3 }),
      slide('emit', 'Emit', .25),
      slide('trails', 'Trails', .3),
      slide('size', 'Speck size', .3, { more: true }),
      slide('detail', 'Faces and folds', .65, { more: true }),
      slide('rise', 'Fall ↔ Rise', .1, { min: -1, more: true }),
      slide('swirl', 'Calm ↔ Wild', .5, { more: true }),
      slide('life', 'Speck life', 3, { min: .5, max: 12, step: .5, unit: ' s', more: true }),
      slide('glow', 'Glow', .45, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Swarm', values: { return: 1, emit: .1, swirl: .4, trails: .35 }, palette: ELECTRIC },
      { label: 'Sandstorm', values: { return: 0, emit: .7, response: 1.8, swirl: .85, rise: .05, life: 4, trails: .15, amount: 1 }, palette: ['#ffb347', '#ff7a1a', '#ffd98a', '#ff4d2e', '#fff1c9', '#120602'] },
      { label: 'Embers', values: { speck: 1, return: .35, emit: .5, rise: .75, response: 1.4, swirl: .6, life: 2.5, trails: .7, size: .25, glow: .9 }, palette: ['#ff2a00', '#ff7a00', '#ffc400', '#ff3d6b', '#fff0b0', '#100200'] },
      { label: 'Pixels', values: { speck: 2, return: .6, emit: .3, rise: -.35, response: 1.6, swirl: .1, trails: 0, size: .45, glow: .2 }, palette: VAPOR },
    ],
    palette: ELECTRIC, bass: 'response', beat: 'glow',
  }),
  slices: look({
    note: 'Each line of the picture is a different moment. Stand still and you are whole.',
    controls: [
      choose('shape', 'Shape', ['Down', 'Across', 'Rings', 'Weave', 'Liquid']),
      slide('time', 'Time', 1.4, { max: 3, step: .1, unit: ' s' }),
      slide('bands', 'Bands', 0),
      slide('colour', 'Colour', .75),
      slide('echo', 'Light trail', .4),
      slide('flow', 'Flow', .2, { min: -1 }),
      slide('contrast', 'Contrast', .5, { more: true }),
      slide('edge', 'Edge light', .45, { more: true }),
      slide('glow', 'Glow', .4, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Rubber', values: {}, palette: HOT_SIGNAL },
      { label: 'Venetian', values: { shape: 1, time: 1.8, bands: .6, echo: .2, colour: .9 }, palette: ELECTRIC },
      { label: 'Ripple', values: { shape: 2, time: 1.6, flow: .4, echo: .5 }, palette: AURORA },
      { label: 'Glass', values: { shape: 3, time: .9, bands: .75, echo: .1, colour: .6, edge: .7 }, palette: CANDY },
      { label: 'Melt', values: { shape: 4, time: 2.2, echo: .6, flow: .3 }, palette: DEEP_REEF },
    ],
    palette: HOT_SIGNAL, bass: 'time', beat: 'edge',
  }),
  garden: look({
    note: 'Flowers open where people stay, and fly off as petals when they move.',
    controls: [
      choose('petal', 'Petal', ['Round', 'Pointed', 'Cherry', 'Daisy']),
      slide('size', 'Size', .35),
      slide('growth', 'Growth', .75),
      slide('spread', 'Spread', .3),
      slide('scatter', 'Movement response', .8, { max: 2 }),
      slide('linger', 'Linger', 3, { min: .3, max: 12, step: .1, unit: ' s' }),
      slide('meadow', 'Meadow', .5, { more: true }),
      slide('leaves', 'Leaves', .4, { more: true }),
      slide('mix', 'Colour mix', .25, { more: true }),
      slide('wind', 'Wind', .5, { more: true }),
      slide('glow', 'Glow', .2, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Spring', values: {}, palette: ['#ff5fa2', '#ffb43c', '#ff4b3e', '#f7f1e6', '#b45cff', '#04100c'] },
      { label: 'Cherry blossom', values: { petal: 2, size: .28, spread: .7, scatter: 1.3, leaves: .1, mix: .1, wind: .8 }, palette: ['#ffb7cf', '#ff7fae', '#ffe3ea', '#f25c94', '#ffd0dc', '#140610'] },
      { label: 'Night garden', values: { petal: 1, size: .42, meadow: .7, leaves: .55, glow: .9, linger: 6 }, palette: ['#2f6bff', '#19e0d0', '#8a4bff', '#ff4fd8', '#5ad1ff', '#020412'] },
      { label: 'Daisies', values: { petal: 3, size: .5, growth: .6, leaves: .6, mix: .05, glow: .05 }, palette: ['#fff8ea', '#ffe9b0', '#ffffff', '#ffd23f', '#fff3d6', '#03130a'] },
    ],
    palette: CANDY, bass: 'scatter', beat: 'glow',
  }),
  strings: look({
    note: 'A wall of taut lines. Lean into them, let go, and they ring.',
    controls: [
      choose('layout', 'Layout', ['Upright', 'Level', 'Fan', 'Rings']),
      slide('count', 'Strings', 72, { min: 8, max: 120, step: 1 }),
      slide('push', 'Push', .65),
      slide('ring', 'Ring', .55),
      slide('tension', 'Tension', .35),
      slide('sound', 'Sound', .5),
      slide('light', 'Light from people', .5, { more: true }),
      slide('width', 'Width', .3, { more: true }),
      slide('wind', 'Wind', .4, { more: true }),
      slide('glow', 'Glow', .6, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Harp', values: {}, palette: ELECTRIC },
      { label: 'Loom', values: { layout: 1, count: 90, push: .55, ring: .35, width: .2, light: .7 }, palette: SUNSET_RAVE },
      { label: 'Cathedral', values: { layout: 2, count: 72, ring: .8, tension: .2, light: .6, glow: .9 }, palette: AURORA },
      { label: 'Gong', values: { layout: 3, count: 36, push: .6, ring: .75, width: .4, glow: .8 }, palette: HOT_SIGNAL },
    ],
    palette: ELECTRIC, bass: 'width', beat: 'glow', hears: { while: 'sound', signals: ['audio.bass', 'audio.mids', 'audio.highs', 'beat.pulse'] },
  }),
  pool: look({
    note: 'Shallow water. Every move sends ripples of light across the floor.',
    controls: [
      slide('response', 'Movement response', 1, { max: 3 }),
      slide('depth', 'Depth', .45),
      slide('calm', 'Ripples last', .5),
      slide('rain', 'Drops', .3),
      slide('rainbow', 'Rainbow', .4),
      slide('reflection', 'Reflection', .8),
      slide('swell', 'Swell', .5, { more: true }),
      slide('speed', 'Speed', .4, { more: true }),
      slide('glint', 'Glint', .5, { more: true }),
      slide('glow', 'Glow', .35, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Lagoon', values: {}, palette: ['#0077d9', '#00c2e0', '#7df9ff', '#00a896', '#3d6bff', '#00081a'] },
      { label: 'Liquid gold', values: { depth: .6, rainbow: .15, swell: .6, glint: .9, speed: .25 }, palette: ['#a34a00', '#ff9d1c', '#ffe08a', '#ff5e1a', '#c97b12', '#0c0401'] },
      { label: 'Oil', values: { rainbow: 1, depth: .75, swell: .7, rain: .5, reflection: .55 }, palette: ['#5b1fff', '#ff2fa0', '#1fe0ff', '#7dff5a', '#ff8a1f', '#04020c'] },
      { label: 'Still water', values: { swell: .12, rain: .12, calm: .85, reflection: 1, response: 1.6, rainbow: .25 }, palette: ICE_FIRE },
    ],
    palette: DEEP_REEF, bass: 'swell', beat: 'glint', hears: { while: 'rain', signals: ['beat.pulse'] },
  }),
} as const;

export type LibraryKind = keyof typeof LIBRARY;
type KeyOf<L> = L extends LibraryLook<infer K> ? K : never;
export type LibraryKey<L extends LibraryKind> = KeyOf<(typeof LIBRARY)[L]>;
export type AllLibrarySettings = { [L in LibraryKind]: LibrarySettings<LibraryKey<L>> };
export const LIBRARY_KINDS = Object.keys(LIBRARY) as LibraryKind[];
export const isLibrary = (kind: string): kind is LibraryKind => Object.hasOwn(LIBRARY, kind);
/** One look's definition without its own key names, for code that treats them all alike. */
export const libraryLook = (kind: LibraryKind): LibraryLook => LIBRARY[kind] as unknown as LibraryLook;

/** What the look on screen listens to by itself, for the screens that pass sound on. */
export function libraryHears(live: ({ look: string } & AllLibrarySettings) | null | undefined): readonly string[] {
  if (!live || !isLibrary(live.look)) return [];
  const { hears } = libraryLook(live.look);
  return hears && (live[live.look] as LibrarySettings)[hears.while] as number > 0 ? hears.signals : [];
}

/** Every control as this start sets it. */
export function startValues(kind: LibraryKind, start: LibraryStart): Record<string, number> {
  return Object.fromEntries(libraryLook(kind).controls.map(c => [c.key, start.values[c.key] ?? c.default]));
}
export function defaultLibrary(): AllLibrarySettings {
  return Object.fromEntries(LIBRARY_KINDS.map(kind => {
    const { starts, palette } = libraryLook(kind);
    return [kind, { ...startValues(kind, starts[0]), palette: [...starts[0].palette ?? palette] }];
  })) as unknown as AllLibrarySettings;
}
/** Repairs saved settings field by field. */
export function readLibrary(saved: Record<string, unknown>, isPalette: (value: unknown) => value is string[]): AllLibrarySettings {
  const defaults = defaultLibrary();
  return Object.fromEntries(LIBRARY_KINDS.map(kind => {
    const raw = saved[kind], v = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}, d = defaults[kind] as unknown as LibrarySettings;
    const values = libraryLook(kind).controls.map(c => {
      const n = v[c.key], value = typeof n === 'number' && Number.isFinite(n) ? Math.min(c.max, Math.max(c.min, n)) : d[c.key];
      return [c.key, c.step >= 1 ? Math.round(value) : value];
    });
    return [kind, { ...Object.fromEntries(values), palette: [...(isPalette(v.palette) ? v.palette : d.palette)] }];
  })) as unknown as AllLibrarySettings;
}
