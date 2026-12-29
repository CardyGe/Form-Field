/**
 * A new look that the picture reaches slowly. The look itself is saved at once; a glide only says where its settings and colours
 * come from, and each window works out the picture between just before it draws. A setting glides while its saved value is still
 * the one the glide heads for, so a hand, Undo or another look ends it with nothing to cancel.
 */
import type { Layer, Project } from '../shared/types';

export interface Glide {
  layer: string; /** Which of the layer's devices: a new glide takes the place of the one before it on the same device. */ part: string; ms: number;
  /** From and to, by setting. */ params: Record<string, [number, number]>;
  /** Choices, which change at halfway. */ cut: string[];
  palette?: [string[], string[]];
}
export const GLIDE_MAX_MS = 8000;
/** How long a picture may take to prepare the look before the glide goes on without it. */
const LATE_MS = 2000;
interface Run extends Glide { made: number; at: number | null }
let runs: Run[] = [];

const colour = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Checked where another window's glide comes in. */
export function acceptGlide(value: unknown): value is Glide {
  if (!plain(value) || typeof value.layer !== 'string' || typeof value.part !== 'string' || !Number.isFinite(value.ms) || (value.ms as number) <= 0 || (value.ms as number) > GLIDE_MAX_MS || !plain(value.params) || !Array.isArray(value.cut)) return false;
  const pair = (v: unknown, one: (x: unknown) => boolean) => Array.isArray(v) && v.length === 2 && v.every(one);
  return Object.values(value.params).every(v => pair(v, Number.isFinite)) && value.cut.every(key => typeof key === 'string')
    && (value.palette === undefined || pair(value.palette, list => Array.isArray(list) && list.length <= 12 && list.every(colour)));
}
export function startGlide(glide: Glide, now = performance.now()): void {
  runs = [...runs.filter(r => r.layer !== glide.layer || r.part !== glide.part), { ...glide, made: now, at: null }];
}
/** Whether a layer of this project is on its way somewhere, so it has to be drawn again. */
export const gliding = (project: Project): boolean => runs.length > 0 && project.layers.some(l => runs.some(r => r.layer === l.id));
/** How far a device's glide is, 0 to 1. Null: it has none. */
export function glideAt(layer: string, part: string, now = performance.now()): number | null {
  const run = runs.find(r => r.layer === layer && r.part === part);
  return run ? Math.min(1, (now - (run.at ?? run.made)) / run.ms) : null;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i].toLowerCase());
const mix = (a: string, b: string, n: number) => '#' + [1, 3, 5].map(i => { const from = parseInt(a.slice(i, i + 2), 16); return Math.round(from + (parseInt(b.slice(i, i + 2), 16) - from) * n).toString(16).padStart(2, '0'); }).join('');

/** The layer as the picture has it at this moment. Drawing it starts the clock of a glide, and a picture that comes late joins it where it is; `asked` only reads, and one no picture here
 *  has drawn yet (Camera's, while its output is open) counts from the press. */
export function glidedLayer(layer: Layer, now: number, asked = false): Layer {
  let next = layer;
  for (const run of runs) {
    if (run.layer !== layer.id) continue;
    const keys = Object.keys(run.params).filter(key => Math.abs((layer.params[key] ?? NaN) - run.params[key][1]) < 1e-6), colours = !!run.palette && same(layer.palette, run.palette[1]);
    if (!keys.length && !colours) continue;
    if (!asked) run.at ??= now - run.made > LATE_MS ? run.made : now;
    const p = Math.max(0, (now - (run.at ?? run.made)) / run.ms);
    if (p >= 1) continue;
    const eased = p * p * (3 - 2 * p), params = { ...next.params };
    for (const key of keys) { const [from, to] = run.params[key]; params[key] = run.cut.includes(key) ? p < .5 ? from : to : from + (to - from) * eased; }
    next = { ...next, params, ...colours ? { palette: run.palette![0].map((c, i) => mix(c, run.palette![1][i] ?? c, eased)) } : {} };
  }
  return next;
}
/** The project to draw now. The same object while nothing glides. */
export function glided(project: Project, now = performance.now()): Project {
  if (!runs.length) return project;
  const layers = project.layers.map(l => glidedLayer(l, now));
  runs = runs.filter(r => now - (r.at ?? r.made) < (r.at === null ? r.ms + LATE_MS : r.ms));
  return layers.some((l, i) => l !== project.layers[i]) ? { ...project, layers } : project;
}
