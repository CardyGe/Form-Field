/**
 * The library looks as data: what each one is called on its controls, where it starts from and what sound moves. Their panel
 * (LibraryControls), saved settings, repair and links are all made from this, so a new look is one entry here, its label in
 * LOOK_LABELS and its class in LiveRenderer.
 */
import { AURORA, CANDY, DEEP_REEF, ELECTRIC, HOT_SIGNAL, ICE_FIRE, NEON_STRATA, PRISM, SUNSET_RAVE, VAPOR } from '../core/palettes';
import { effectInputs, type LiveEffects } from './effects';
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
  /** It reads feed.depth. */
  depth?: true;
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
  feed: look({
    note: 'The camera as it is, to put effects on. Room at 0 leaves only the people.',
    controls: [
      slide('people', 'People', 1),
      slide('room', 'Room', 1),
      slide('bright', 'Brightness', 1, { max: 2 }),
      slide('contrast', 'Contrast', 1, { min: .5, max: 2 }),
      slide('colour', 'Colour', 1, { max: 2 }),
      slide('tint', 'Tint', 0),
      slide('soft', 'Soft edge', .2, { more: true }),
    ],
    starts: [
      { label: 'Plain', values: {} },
      { label: 'Cut out', values: { room: 0, contrast: 1.15 } },
      { label: 'Black and white', values: { colour: 0, contrast: 1.4 } },
      { label: 'Duotone', values: { tint: 1, contrast: 1.2 }, palette: ['#ff2fa8', '#ff8a2a', '#ffe14d', '#2b1bff', '#1fe0ff', '#0a0218'] },
    ],
    palette: ELECTRIC, bass: 'bright', beat: 'tint',
  }),
  statue: look({
    note: 'People turn to stone, lit by lamps that circle them.',
    controls: [
      choose('material', 'Material', ['Plaster', 'Wax', 'Metal']),
      slide('lamps', 'Lamps', 3, { min: 1, max: 4, step: 1 }),
      slide('orbit', 'Orbit speed', .35),
      slide('jump', 'Jump on the beat', .5),
      slide('reach', 'Light reach', .5),
      slide('room', 'Room', .3),
      slide('height', 'Low ↔ High', .25, { min: -1, more: true }),
      slide('shadow', 'Shadows', .85, { more: true }),
      slide('relief', 'Relief', .5, { more: true }),
      slide('detail', 'Faces and folds', .5, { more: true }),
      slide('glow', 'Glow', .35, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Gallery', values: {}, palette: ['#ff8a2a', '#1fb6ff', '#ff2f6d', '#ffd9a0', '#5a4bff', '#050507'] },
      { label: 'One lamp', values: { lamps: 1, orbit: .25, reach: .7, room: .55, jump: .8, height: .1 }, palette: ['#ffe2bd', '#ffb36b', '#ff8a4a', '#fff1dc', '#ffcf9a', '#060403'] },
      { label: 'Candle wax', values: { material: 1, lamps: 2, orbit: .2, reach: .55, room: .25, height: -.35, glow: .5 }, palette: ['#ff5a1f', '#ff2a4f', '#ffb03b', '#ff7a5c', '#c41f7a', '#080304'] },
      { label: 'Liquid metal', values: { material: 2, lamps: 4, orbit: .5, reach: .6, room: .2, relief: .7, glow: .5 }, palette: ELECTRIC },
    ],
    palette: ELECTRIC, bass: 'reach', beat: 'glow', hears: { while: 'jump', signals: ['beat.pulse'] }, depth: true,
  }),
  sheets: look({
    note: 'A stack of glass sheets. Each shows whatever is at its own distance.',
    controls: [
      slide('count', 'Sheets', 10, { min: 3, max: 16, step: 1 }),
      slide('gap', 'Gap', .45),
      slide('turn', 'Turn', .3, { min: -1 }),
      slide('flow', 'Flow', .12, { min: -1 }),
      slide('edge', 'Edge light', .7),
      slide('fill', 'Fill', .45),
      slide('dots', 'Dots', 0, { more: true }),
      slide('sway', 'Sway', .4, { more: true }),
      slide('room', 'Room', .3, { more: true }),
      slide('glow', 'Glow', .5, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Glass', values: {}, palette: ['#5fe9ff', '#0a6bff', '#7a35ff', '#ff2a7a', '#ff6a1a', '#02040c'] },
      { label: 'LED wall', values: { count: 6, gap: .5, dots: 1, fill: .8, edge: .5 }, palette: ['#ff2a00', '#ff3c12', '#ff1470', '#00cfff', '#d8f6ff', '#0a0204'] },
      { label: 'Contour', values: { count: 16, gap: .25, dots: 0, fill: .05, edge: 1, room: .6 }, palette: AURORA },
      { label: 'Tunnel', values: { count: 16, gap: 1, turn: 0, flow: .5, fill: .06, edge: 1, sway: .7, room: .15 }, palette: SUNSET_RAVE },
    ],
    palette: ['#5fe9ff', '#0a6bff', '#7a35ff', '#ff2a7a', '#ff6a1a', '#02040c'], bass: 'gap', beat: 'edge', depth: true,
  }),
  pins: look({
    note: 'A wall of pins, pushed out by whoever stands there.',
    controls: [
      choose('shape', 'Pin', ['Square', 'Round', 'Hex']),
      slide('count', 'Pins', 72, { min: 24, max: 120, step: 1 }),
      slide('push', 'Push', .6),
      slide('spring', 'Bounce', .45),
      slide('wave', 'Waves', .3),
      slide('turn', 'Turn', .3, { min: -1 }),
      slide('colour', 'Colour', .6, { more: true }),
      slide('light', 'Light angle', .3, { more: true }),
      slide('gap', 'Space between', .15, { more: true }),
      slide('glow', 'Glow', .2, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Bone', values: { colour: .1 }, palette: ['#fff4e2', '#ffb27a', '#7fb8ff', '#ffe9cc', '#ff7a5c', '#0a0a0c'] },
      { label: 'Keys', values: { count: 40, gap: .35, colour: 1, push: .85, spring: .75, turn: -.6, light: .12 }, palette: CANDY },
      { label: 'Honeycomb', values: { shape: 2, count: 60, colour: .85, wave: .4, turn: .1, light: .75, glow: .45 }, palette: ['#d63a00', '#ff5e1a', '#ff8a12', '#ffb01c', '#ffd45a', '#0a0502'] },
      { label: 'Needles', values: { shape: 1, count: 110, gap: .5, push: 1, spring: .25, colour: .9, turn: .65, light: .4, glow: .6 }, palette: ['#2b1bff', '#8a2bff', '#ff2fa8', '#ff7a4d', '#ffe0b8', '#03020c'] },
    ],
    palette: CANDY, bass: 'wave', beat: 'glow', depth: true,
  }),
  orbit: look({
    note: 'Ribbons of light circle the room, in front of people and behind them.',
    controls: [
      slide('rings', 'Ribbons', 5, { min: 1, max: 12, step: 1 }),
      slide('radius', 'Radius', .55),
      slide('tilt', 'Tilt', .4),
      slide('speed', 'Speed', .4, { min: -1 }),
      slide('width', 'Width', .5),
      slide('body', 'Light on people', .7),
      slide('wave', 'Wave', .35, { more: true }),
      slide('tail', 'Tail', .6, { more: true }),
      slide('follow', 'Follow people', .7, { more: true }),
      slide('room', 'Light on the room', .4, { more: true }),
      slide('glow', 'Glow', .7, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Comets', values: {}, palette: HOT_SIGNAL },
      { label: 'Halo', values: { rings: 3, radius: .4, tilt: .15, speed: .25, tail: 1, wave: .1, width: .3, follow: 1, room: .18 }, palette: ['#ffd9a0', '#ffb04a', '#fff0d6', '#ff8f33', '#ffcb80', '#050302'] },
      { label: 'Atom', values: { rings: 9, radius: .5, tilt: 1, speed: .7, tail: .5, width: .3, wave: .06 }, palette: ELECTRIC },
      { label: 'Ribbon dance', values: { rings: 4, radius: .8, tilt: .5, speed: .3, tail: .9, wave: .9, width: .8 }, palette: VAPOR },
    ],
    palette: HOT_SIGNAL, bass: 'radius', beat: 'glow', depth: true,
  }),
  scan: look({
    note: 'The room as points of light, drawn by a laser that sweeps through it.',
    controls: [
      slide('points', 'Points', .6),
      slide('sweeps', 'Sweeps', 2, { min: 1, max: 4, step: 1 }),
      slide('speed', 'Speed', .4, { min: -1 }),
      slide('beat', 'Sweep on the beat', .6),
      slide('trail', 'Afterglow', .55),
      slide('turn', 'Camera', .4),
      slide('width', 'Width', .3, { more: true }),
      slide('size', 'Point size', .4, { more: true }),
      slide('room', 'Room', .7, { more: true }),
      slide('scatter', 'Scatter', .15, { more: true }),
      slide('glow', 'Glow', .6, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Lidar', values: {}, palette: ['#ff2a3d', '#ff7a1a', '#ffe14d', '#26e07f', '#2f7bff', '#020204'] },
      { label: 'Green laser', values: { points: .85, sweeps: 1, width: .15, trail: .7, room: 1 }, palette: ['#19ff6a', '#7dff5a', '#d6ffb0', '#00c26b', '#00ffb3', '#010402'] },
      { label: 'Ghost', values: { points: .9, sweeps: 1, trail: .85, room: .2, turn: .8, size: .3, scatter: .3 }, palette: ['#7fe9ff', '#3d9bff', '#1b3dff', '#8f5bff', '#ffffff', '#02030a'] },
      { label: 'Storm', values: { points: .5, sweeps: 4, speed: .8, trail: .3, scatter: .8, size: .5, glow: .8 }, palette: ELECTRIC },
    ],
    palette: NEON_STRATA, bass: 'scatter', beat: 'glow', hears: { while: 'beat', signals: ['beat.pulse', 'audio.bass'] }, depth: true,
  }),
  corridor: look({
    note: 'Every moment is a drawing in light that sinks away. Stand still for a hallway of yourself, wave for a fan.',
    controls: [
      slide('gap', 'Gap', .35),
      slide('speed', 'Speed', .5),
      slide('length', 'Length', .5),
      slide('width', 'Line width', .4),
      slide('dust', 'Dust', .5),
      slide('sound', 'Sound', .5),
      slide('look', 'Look around', .5, { more: true }),
      slide('bend', 'Bend', .2, { more: true }),
      slide('solid', 'Solid bodies', .5, { more: true }),
      slide('rough', 'Roughness', .45, { more: true }),
      slide('detail', 'Faces and folds', .35, { more: true }),
      slide('room', 'Room', .25, { more: true }),
      slide('frame', 'Frame', .8, { more: true }),
      slide('spread', 'Colour', .6, { more: true }),
      slide('glow', 'Glow', .12, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'White line', values: { spread: 1 }, palette: ['#ffffff', '#f2f6ff', '#dfe8ff', '#c4d4ff', '#ffffff', '#000000'] },
      { label: 'Blue hour', values: { gap: .3, dust: .6, solid: .3 }, palette: ['#7fe9ff', '#1fb6ff', '#1f6bff', '#3a3bff', '#b9f3ff', '#000206'] },
      { label: 'Fan', values: { gap: .12, speed: .58, solid: .15, dust: .25, frame: .45, room: 0, spread: 1 }, palette: HOT_SIGNAL },
      { label: 'Worm hole', values: { gap: .3, speed: .7, bend: 1, look: 1, frame: 1, sound: 1, spread: 1, room: 0 }, palette: ELECTRIC },
    ],
    palette: ELECTRIC, bass: 'rough', beat: 'glow', hears: { while: 'sound', signals: ['beat.pulse', 'audio.bass'] }, depth: true,
  }),
  voxels: look({
    note: 'The room and everyone in it, built from square tiles. Moving knocks them loose.',
    controls: [
      choose('shape', 'Tile', ['Frame', 'Round', 'Dash']),
      slide('count', 'Tiles', 120, { min: 48, max: 240, step: 1 }),
      slide('response', 'Movement response', 1, { max: 3 }),
      slide('scatter', 'Scatter', .5),
      slide('flow', 'Flow', .25, { min: -1 }),
      slide('real', 'Built ↔ Real room', 0),
      slide('beat', 'Sound', .5),
      slide('size', 'Tile size', .5, { more: true }),
      slide('back', 'Come back', .35, { more: true }),
      slide('spark', 'White tiles', .35, { more: true }),
      slide('room', 'Room', .7, { more: true }),
      slide('turn', 'Turn', 0, { min: -1, more: true }),
      slide('sway', 'Sway', .5, { more: true }),
      slide('spread', 'Colour', 1, { more: true }),
      slide('glow', 'Glow', .15, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Red room', values: {}, palette: ['#ff2b3a', '#ff5a5a', '#8ff5ec', '#35d6cf', '#1c8f9c', '#040101'] },
      { label: 'Mint', values: { shape: 2, count: 150, room: .3, spread: .3, scatter: .3, spark: .45, size: .8, glow: .2 }, palette: ['#7dffd0', '#33e0b0', '#c8ffee', '#1fc4a4', '#128a8c', '#000403'] },
      { label: 'Real room', values: { real: 1, count: 200, size: .55, scatter: .35, spark: .2 }, palette: SUNSET_RAVE },
      { label: 'Blow apart', values: { count: 160, response: 1.8, scatter: .85, back: .55, flow: .8, size: .45, glow: .2 }, palette: ELECTRIC },
    ],
    palette: ELECTRIC, bass: 'scatter', beat: 'glow', hears: { while: 'beat', signals: ['beat.pulse', 'audio.bass'] }, depth: true,
  }),
  heat: look({
    note: 'Only change gives light. Movement burns and cools; whoever stands still goes dark and glassy.',
    controls: [
      slide('response', 'Movement response', .6),
      slide('cool', 'Cooling', .5),
      slide('run', 'Run down', .5),
      slide('edge', 'Edge light', .5),
      slide('glass', 'Glass', .4),
      slide('room', 'Room', .2),
      slide('spread', 'Colour', 1, { more: true }),
      slide('only', 'People only', .4, { more: true }),
      slide('glow', 'Glow', .5, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Cold fire', values: {}, palette: ['#e2ff5a', '#3dffb0', '#1fb6ff', '#3f4bff', '#5a1fb8', '#010208'] },
      { label: 'Furnace', values: { cool: .6, edge: .35, glass: .3, room: .12 }, palette: ['#fff0b0', '#ffb01c', '#ff4d12', '#c2123a', '#4a0f5c', '#070102'] },
      { label: 'X-ray', values: { response: .4, cool: .3, run: .15, edge: .8, glass: 1, room: .1, only: 1 }, palette: ['#f4fbff', '#9fdcff', '#3d9bff', '#2448d8', '#141f7a', '#000105'] },
      { label: 'Long exposure', values: { response: .9, cool: 1, run: .8, edge: .2, glass: .15, only: 1, glow: .8 }, palette: ['#ffe14d', '#ff4fa0', '#b02bff', '#2b5bff', '#12a8c8', '#030109'] },
    ],
    palette: AURORA, bass: 'room', beat: 'glow', depth: true,
  }),
  net: look({
    note: 'A net of light hung through the room. It drapes over whoever stands there and rings when they let go.',
    controls: [
      choose('shape', 'Net', ['Square', 'Triangle', 'Lines', 'Knots']),
      slide('mesh', 'Mesh', 54, { min: 16, max: 110, step: 1 }),
      slide('push', 'Push', .55),
      slide('spring', 'Bounce', .5),
      slide('nets', 'Nets', 3, { min: 1, max: 5, step: 1 }),
      slide('gap', 'Space between', .4),
      slide('turn', 'Turn', .25, { min: -1 }),
      slide('sound', 'Sound', .5),
      slide('rings', 'Contours', .4, { more: true }),
      slide('fold', 'Fold light', .5, { more: true }),
      slide('width', 'Line width', .3, { more: true }),
      slide('wave', 'Waves', .4, { more: true }),
      slide('spread', 'Colour', .9, { more: true }),
      slide('glow', 'Glow', .12, { max: 1.5, more: true }),
    ],
    starts: [
      { label: 'Hologram', values: {}, palette: ['#eafcff', '#7ff0e0', '#4fb4ff', '#7a6bff', '#d9c36a', '#000204'] },
      { label: 'Veil', values: { mesh: 96, nets: 1, push: .8, rings: 0, fold: .8, width: .22, turn: -.4 }, palette: ['#fff0dc', '#ffb48a', '#ff5f8a', '#a03bff', '#3a2bff', '#040108'] },
      { label: 'Wire', values: { shape: 1, mesh: 34, nets: 2, push: .75, spring: .8, fold: .7, rings: 0 }, palette: ELECTRIC },
      { label: 'Contour', values: { shape: 2, mesh: 80, nets: 1, push: .9, rings: 1, wave: .25, turn: .5 }, palette: SUNSET_RAVE },
    ],
    palette: ELECTRIC, bass: 'wave', beat: 'fold', hears: { while: 'sound', signals: ['beat.pulse', 'audio.bass'] }, depth: true,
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

/** What the look on screen and the effects over it listen to by themselves, for the screens that pass sound on. */
export function libraryHears(live: ({ look: string; bender?: { room: number }; effects?: LiveEffects } & AllLibrarySettings) | null | undefined): readonly string[] {
  return [...lookHears(live), ...effectInputs(live?.effects)];
}
function lookHears(live: Parameters<typeof libraryHears>[0]): readonly string[] {
  // Air Bender's room is lit by the beat.
  if (live?.look === 'bender') return live.bender!.room > 0 ? ['beat.pulse'] : [];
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
