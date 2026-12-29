/**
 * The rules of the effects in ./extras: which are on, which of their settings apply and what the choices are called. Every one is
 * a function of the picture and the loop phase alone, so any frame draws the same however it is reached, and loops close exactly.
 */
import { AURA_PARAMETERS, LASER_PARAMETERS, SPARK_PARAMETERS, VAPOUR_PARAMETERS, SCAN_PARAMETERS, BLOB_PARAMETERS, GRATE_PARAMETERS, SINK_PARAMETERS, WATER_PARAMETERS, DEFOCUS_PARAMETERS, REFOLD_PARAMETERS, HYPER_PARAMETERS, SMEAR_PARAMETERS, VAULT_PARAMETERS, EXTRUDE_PARAMETERS, WRAP_PARAMETERS, TERRAIN_PARAMETERS, CHAMBER_PARAMETERS, FLIGHT_PARAMETERS, LAKE_PARAMETERS, SILK_PARAMETERS, FUR_PARAMETERS, BRUSH_PARAMETERS, WEAVE_PARAMETERS, BURN_PARAMETERS, JOLT_PARAMETERS, AERIAL_PARAMETERS, CIRCUIT_PARAMETERS, METER_PARAMETERS, WOBB_PARAMETERS, ARC_PARAMETERS, BLOCKS_PARAMETERS, BOKEH_PARAMETERS, CHROME_PARAMETERS, CUTUP_PARAMETERS, DOME_PARAMETERS, MAZE_PARAMETERS, PUNCH_PARAMETERS, RAIN_PARAMETERS, SHATTER_PARAMETERS, TRACK_PARAMETERS } from '../core/extra-finishing';
import { moves } from '../react/links';
import type { Layer, ParameterDefinition } from '../shared/types';

type Shown = Pick<Layer, 'kind' | 'params' | 'modulations' | 'links'>;
export type ExtraId = 'maze' | 'chrome' | 'blocks' | 'arc' | 'bokeh' | 'cutup' | 'shatter' | 'rain' | 'dome' | 'track' | 'punch'
  | 'aura' | 'laser' | 'spark' | 'vapour' | 'scan' | 'blob' | 'grate' | 'sink' | 'water' | 'defocus' | 'refold' | 'hyper' | 'smear' | 'vault' | 'extrude' | 'wrap' | 'terrain' | 'chamber' | 'flight' | 'lake' | 'silk' | 'fur' | 'brush' | 'weave' | 'burn' | 'jolt' | 'aerial' | 'circuit' | 'meter' | 'wobb';
export interface Extra {
  id: ExtraId; label: string; keys: string[];
  /** Early ones remake the layer's picture; late ones move or cover the finished picture, still behind a VHS or CRT. */
  late?: boolean;
  /** Settings that apply only while another is not at rest, or at one of these values. */
  needs?: Record<string, [key: string, ...values: number[]]>;
}
const effect = (id: ExtraId, label: string, parameters: ParameterDefinition[], rest: Partial<Extra> = {}): Extra => ({ id, label, keys: parameters.map(d => d.key), ...rest });

/** In the order they are drawn. The first key of each is its amount. */
export const EXTRAS: readonly Extra[] = [
  effect('maze', 'Labyrinth', MAZE_PARAMETERS),
  effect('chrome', 'Chrome', CHROME_PARAMETERS, { needs: { chromeScale: ['chromeMelt'], chromeCycles: ['chromeMelt'] } }),
  effect('blocks', 'Blocks', BLOCKS_PARAMETERS, { needs: { blocksTurns: ['blocksSway'], blocksWaves: ['blocksWave'] } }),
  effect('arc', 'Electric', ARC_PARAMETERS),
  effect('bokeh', 'Bokeh', BOKEH_PARAMETERS, { needs: { bokehTurn: ['bokehShape', 1, 2, 3, 4] } }),
  effect('refold', 'Fractal mirror', REFOLD_PARAMETERS, { needs: { refoldSways: ['refoldSway'] } }),
  effect('hyper', 'Infinite tiles', HYPER_PARAMETERS, { needs: { hyperDrifts: ['hyperDrift'], hyperTurns: ['hyperForm', 0, 1] } }),
  effect('smear', 'Pixel stretch', SMEAR_PARAMETERS, { needs: { smearAngle: ['smearForm', 0, 1], smearSways: ['smearSway'] } }),
  effect('vault', 'Turning rings', VAULT_PARAMETERS, { needs: { vaultSwing: ['vaultMove', 0, 2] } }),
  effect('extrude', 'Extrude', EXTRUDE_PARAMETERS, { needs: { extrudeAngle: ['extrudeForm', 1], extrudeTwist: ['extrudeForm', 2], extrudeX: ['extrudeForm', 0, 2], extrudeY: ['extrudeForm', 0, 2], extrudeRibs: ['extrudeRib'], extrudeRuns: ['extrudeRib'], extrudeTurns: ['extrudeSway'] } }),
  effect('wrap', 'Solid', WRAP_PARAMETERS),
  effect('terrain', 'Landscape', TERRAIN_PARAMETERS, { needs: { terrainLines: ['terrainForm', 1, 2] } }),
  effect('chamber', 'Room', CHAMBER_PARAMETERS, { needs: { chamberDepth: ['chamberForm', 0], chamberTwist: ['chamberForm', 1, 2, 3, 4], chamberFrame: ['chamberForm', 1, 2, 3, 4], chamberSways: ['chamberSway'] } }),
  effect('flight', 'Fly-through', FLIGHT_PARAMETERS),
  effect('silk', 'Silk', SILK_PARAMETERS, { needs: { silkSway: ['silkForm', 0, 2] } }),
  effect('fur', 'Fur', FUR_PARAMETERS, { needs: { furRuns: ['furGusts'] } }),
  effect('brush', 'Oil paint', BRUSH_PARAMETERS),
  effect('weave', 'Threads', WEAVE_PARAMETERS, { needs: { weaveRuns: ['weaveLoose'] } }),
  effect('aura', 'Halo lines', AURA_PARAMETERS),
  effect('spark', 'Sparks', SPARK_PARAMETERS),
  effect('vapour', 'Smoke', VAPOUR_PARAMETERS),
  effect('laser', 'Lasers', LASER_PARAMETERS),
  effect('cutup', 'Cut-up', CUTUP_PARAMETERS, { late: true, needs: { cutupZoom: ['cutupInside', 0, 4], cutupLight: ['cutupLine'] } }),
  effect('shatter', 'Shatter', SHATTER_PARAMETERS, { late: true, needs: { shatterReturn: ['shatterHits'] } }),
  effect('rain', 'Rain on glass', RAIN_PARAMETERS, { late: true, needs: { rainFalls: ['rainRun'] } }),
  effect('dome', 'Prism dome', DOME_PARAMETERS, { late: true, needs: { domeLife: ['domeHits'], domeBurst: ['domeHits'], domeWander: ['domeHits'], domeHold: ['domeHits'], domeStop: ['domeHold'], domeBuild: ['domeHits'], domeRush: ['domeHits'], domeBuilds: ['domeHits'] } }),
  effect('track', 'Tracker', TRACK_PARAMETERS, { late: true }),
  effect('punch', 'Punch', PUNCH_PARAMETERS, { late: true, needs: { punchHold: ['punchHits'] } }),
  effect('burn', 'Burn', BURN_PARAMETERS, { late: true, needs: { burnTurns: ['burnSwing'] } }),
  effect('blob', 'Liquid glass', BLOB_PARAMETERS, { late: true, needs: { blobTurns: ['blobDrift'] } }),
  effect('sink', 'Black hole', SINK_PARAMETERS, { late: true, needs: { sinkTurns: ['sinkOrbit'], sinkSpins: ['sinkDisc'] } }),
  effect('water', 'Underwater', WATER_PARAMETERS, { late: true }),
  effect('lake', 'Reflection', LAKE_PARAMETERS, { late: true, needs: { lakeDrops: ['lakeRings'] } }),
  effect('grate', 'Rave glasses', GRATE_PARAMETERS, { late: true }),
  effect('defocus', 'Blur', DEFOCUS_PARAMETERS, { late: true, needs: { defocusX: ['defocusForm', 1, 2, 4], defocusY: ['defocusForm', 1, 2, 4], defocusAngle: ['defocusForm', 3, 4], defocusKeep: ['defocusForm', 1, 2, 4], defocusSway: ['defocusForm', 1, 2, 4], defocusTurns: ['defocusSway'] } }),
  effect('scan', 'Scanner', SCAN_PARAMETERS, { late: true, needs: { scanAngle: ['scanForm', 0, 1] } }),
  effect('wobb', 'Magnets', WOBB_PARAMETERS, { late: true, needs: { wobbWaves: ['wobbForm', 0, 2, 3] } }),
  effect('circuit', 'Circuit bend', CIRCUIT_PARAMETERS, { late: true }),
  effect('meter', 'Waveform', METER_PARAMETERS, { late: true, needs: { meterMirror: ['meterForm', 0, 1, 2], meterInner: ['meterForm', 3], meterTurns: ['meterForm', 3], meterColour: ['meterForm', 0, 3] } }),
  effect('jolt', 'Glitch', JOLT_PARAMETERS, { late: true }),
  effect('aerial', 'Bad signal', AERIAL_PARAMETERS, { late: true, needs: { aerialGhosts: ['aerialGhost'], aerialRolls: ['aerialRoll'] } }),
];
export const EXTRA_OF = Object.fromEntries(EXTRAS.map(e => [e.id, e])) as Record<ExtraId, Extra>;

/** The names of every stepped setting's values, by its key. */
export const EXTRA_CHOICES: Record<string, string[]> = {
  chromeFinish: ['Chrome', 'Gold', 'Oil film', 'Holographic', 'Black glass'],
  mazeColour: ['Picture', 'White', 'Palette', 'Two-tone'],
  blocksForm: ['Blocks', 'Pins', 'Balls'],
  arcColour: ['Picture', 'Ice', 'Violet', 'Palette'],
  bokehShape: ['Disc', 'Hexagon', 'Triangle', 'Star', 'Heart'],
  cutupInside: ['Close-ups', 'Miniatures', 'Mirrored', 'Flat colour', 'Mixed'],
  shatterForm: ['Shards', 'Impact', 'Slivers'],
  domeGlass: ['Molten', 'Cut glass', 'Lens rings', 'In turn'],
  trackMark: ['Boxes', 'Corners', 'Crosses', 'Rings'],
  trackInside: ['Nothing', 'Flipped colours', 'Close-up', 'Big pixels', 'Cut-out'],
  trackColour: ['White', 'Picture', 'Palette'],
  auraForm: ['Lines', 'Bands', 'Paper'],
  auraSide: ['Outside', 'Inside', 'Both'],
  auraColour: ['Picture', 'White', 'Palette', 'Rainbow'],
  laserForm: ['Fan', 'Crossed', 'Ceiling', 'Burst', 'Sheet'],
  laserColour: ['Picture', 'Palette', 'Green', 'Ice'],
  sparkForm: ['Rise', 'Fall', 'Burst', 'Drift'],
  sparkColour: ['Picture', 'Fire', 'White', 'Palette'],
  scanForm: ['Across', 'Radar', 'Rings', 'Through depth'],
  scanColour: ['Picture', 'White', 'Green', 'Palette'],
  blobForm: ['Drops', 'Pills', 'Rings', 'Squares', 'Bars'],
  grateForm: ['Star', 'Spiral'],
  defocusForm: ['Soft', 'Zoom', 'Spin', 'Streak', 'Tilted lens', 'Frosted'],
  refoldForm: ['Squares', 'Triangles', 'Hexagons', 'Spiral'],
  hyperForm: ['Disc', 'Whole frame', 'Horizon'],
  smearForm: ['One side', 'Both sides', 'Rings', 'Inward'],
  vaultForm: ['Rings', 'Squares', 'Hexagons', 'Triangles'],
  vaultMove: ['Swing', 'Spin', 'Clicks'],
  extrudeForm: ['To a point', 'Long shadow', 'Twist'],
  wrapForm: ['Ball', 'Cube', 'Ring', 'Drum'],
  terrainForm: ['Picture', 'Grid', 'Contours'],
  chamberForm: ['Room', 'Square', 'Triangle', 'Hexagon', 'Floor and ceiling'],
  lakeForm: ['Below', 'Below and above'],
  silkForm: ['Curtain', 'Flag', 'Crumpled'],
  weaveForm: ['Woven', 'Knitted', 'Cross-stitch'],
  burnForm: ['Embers', 'Ice', 'Acid', 'Picture', 'Palette'],
  burnFrom: ['All over', 'Middle', 'Edges', 'Below'],
  meterForm: ['Brightness', 'Side by side', 'Together', 'Ring'],
  wobbForm: ['Waves', 'Magnets', 'Twist', 'Fold'],
};

const running = (layer: Shown, key: string) => (layer.params[key] ?? 0) !== 0 || moves(layer, key);
export const extraActive = (layer: Shown, id: ExtraId): boolean => running(layer, EXTRA_OF[id].keys[0]);
export const activeExtras = (layer: Shown): Extra[] => EXTRAS.filter(e => running(layer, e.keys[0]));
export const extrasActive = (layer: Shown): boolean => EXTRAS.some(e => running(layer, e.keys[0]));

/** Whether a control applies, given the layer's other choices: only the amount while its effect is off. */
export function extraControlVisible(layer: Shown, key: string): boolean {
  const e = EXTRAS.find(item => item.keys.includes(key));
  if (!e || key === e.keys[0]) return !!e;
  if (!running(layer, e.keys[0])) return false;
  const need = e.needs?.[key];
  if (!need) return true;
  const [other, ...values] = need;
  return values.length ? values.includes(Math.round(layer.params[other] ?? 0)) || moves(layer, other) : running(layer, other);
}

const TAU = Math.PI * 2;
/** Which of the loop's hits this is, and how far into it: whole hits per loop, so the last meets the first. */
export function beatAt(perLoop: number, phase: number): { hit: number; at: number } {
  const n = Math.max(1, Math.round(perLoop)), t = ((phase / TAU % 1) + 1) % 1 * n, hit = Math.floor(t);
  return { hit: hit % n, at: t - hit };
}
/** How hard a hit pushes, from 0 through 1 and back to 0: it is up at once and always spent before the next. */
export function hitForce(at: number, hold: number): number {
  return (1 - Math.exp(-at * 40)) * (1 - at) ** (1.2 + (1 - hold) * 9);
}
export interface CameraMove { zoom: number; turn: number; x: number; y: number }
/** Punch: where the camera stands at this moment, and where the smear behind it starts. */
export function punchMove(p: Record<string, number>, phase: number): { now: CameraMove; from: CameraMove } {
  const amount = p.punchAmount ?? 0, hits = Math.round(p.punchHits ?? 8), { hit, at } = beatAt(hits, phase);
  const force = amount * (hits > 0 ? hitForce(at, p.punchHold ?? .4) : 1), wobble = hits > 0 ? at * 9 : phase * 6, way = hit * 2.4;
  const place = (k: number): CameraMove => ({
    zoom: Math.exp((p.punchZoom ?? .5) * .75 * k), turn: (p.punchRoll ?? 0) * .3 * k * Math.cos(wobble * (hits > 0 ? 1.7 : 1) + hit * Math.PI),
    x: (p.punchShake ?? 0) * .12 * k * Math.sin(wobble * 2 + way + 1), y: (p.punchShake ?? 0) * .12 * k * Math.cos(wobble * 3 + way * 1.7),
  });
  return { now: place(force), from: place(force * (1 - (p.punchBlur ?? .5) * .7)) };
}

/** One dome: which of the loop's it is, its age, its size as a part of full size, its strength, how tense it is while it hangs, how brightly it bursts, and whether it is a drop. */
export interface Dome { own: number; age: number; size: number; force: number; charge: number; flare: number; drop: boolean }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The domes on their way, newest first and never more than four. Each one's timing is settled at its birth, so one that crosses a drop or the end of the loop keeps its pace. */
export function domesAt(p: Record<string, number>, phase: number): Dome[] {
  const n = Math.round(p.domeHits ?? 5), life = p.domeLife ?? 1.4, hold = p.domeHold ?? 0, build = p.domeBuild ?? 0, rush = p.domeRush ?? 0, builds = Math.min(n, Math.round(p.domeBuilds ?? 1));
  const now = ((phase / TAU % 1) + 1) % 1, domes: Dome[] = [];
  // Which build a dome is in, and how far up it: 0 is the drop that opens it.
  const place = (k: number) => { const at = Math.floor(k * builds / n), first = Math.ceil(at * n / builds), next = Math.ceil((at + 1) * n / builds); return { at, up: (k - first) / (next - first) }; };
  const born = (k: number) => { const { at, up } = place(k); return k / n * (1 - rush) + (at + up + .8 * up * (1 - up)) / builds * rush; };
  for (let k = n - 1; k >= -4 && domes.length < 4; k--) {
    const start = born(k); if (start > now) continue;
    // Over before the fourth after it is born, or it would vanish when that one takes its place.
    const age = (now - start) / Math.min(life * (born(k + 1) - start), born(k + 4) - start); if (age >= 1) continue;
    const { up } = place(k), drop = up === 0, burst = Math.max(p.domeBurst ?? .2, drop ? build * .8 : 0), grow = (t: number) => t + (1 - (1 - t) ** 3 - t) * burst;
    // The drop goes straight through; the ones that lead up to it hang.
    const hang = hold * (drop ? 1 - build : 1); let way = age, charge = 0;
    if (hang > 0) {
      let stop = 0, high = 1; for (let i = 0; i < 24; i++) { const mid = (stop + high) / 2; if (grow(mid) < (p.domeStop ?? .45)) stop = mid; else high = mid; }
      const rise = stop * (1 - hang), ease = 1 + 1.4 * Math.min(1, hang * 4);
      if (age < rise) way = stop * (1 - (1 - age / rise) ** ease);
      else if (age < rise + hang) { way = stop; charge = smooth(0, 1, (age - rise) / hang); }
      else { const out = (age - rise - hang) / Math.max(1e-6, 1 - rise - hang); way = stop + (1 - stop) * out ** ease; charge = (1 - out) ** 2; }
      charge *= Math.min(1, hang * 4);
    }
    const level = drop ? 1 : 1 - build * .7 * (1 - up), full = drop ? 1 : 1 - build * (.75 - .6 * up);
    // As it tightens it draws in a little and trembles.
    domes.push({ own: ((k % n) + n) % n + 1, age, size: grow(way) * full * (1 - .09 * charge * charge + .008 * charge * Math.sin(age * 150)), force: smooth(0, .06, way) * smooth(1, .86, way) * level, charge, flare: Math.max(charge, drop ? build * (1 - way) ** 3 : 0), drop });
  }
  return domes;
}
