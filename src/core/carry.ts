/**
 * How often an instrument goes round in a loop (Cycles, Bars per loop) says where it is, so another number would throw it to another place in
 * its dance. While it plays it goes on from where it is instead: its phase is moved along, as a clock of its own moves it (core/clocks).
 * It ends up moved by whole beats, or whole pulses, so it stays on the music; what is left over slides in. Exports keep the plain loop.
 */
import { canClock, instrumentPulses } from './clocks';
import { loopBeats } from './creature';
import { isLoopKind, loopLength } from './loop-looks';
import type { Layer, Project } from '../shared/types';

const TAU = Math.PI * 2, SLIDE_MS = 700, NO_KEYS: ReadonlySet<string> = new Set();
/** `by`: turns of its own the instrument is moved by. `slide`: turns still to go, since `from`. */
interface Kept { look: string; cycles: number; beats: number; by: number; slide: number; from: number; phase: number; shift: number }
/** Measured: part of what these do does not go by Cycles, so moving their phase would throw that part instead. They melt (core/step-fade). */
const PARTLY: ReadonlySet<string> = new Set(['graphic', 'relief', 'kaleidoscope', 'livingink']);
/** Whether changing Cycles leaves the instrument where it is, with nothing left to hide. */
export const carries = (layer: Layer): boolean => !PARTLY.has(layer.kind) && layer.params.cycles !== undefined && canClock(layer, 'src', [], NO_KEYS);
/** One that dances through its loop beat by beat: the beats of the loop, and how many each pose lasts. One that lives through its loop keeps its age instead. */
function danceOf({ kind, params: p }: Layer): { beats: number; every: number } | null {
  if (isLoopKind(kind)) return { beats: loopLength(kind, p), every: kind === 'dancers' ? Math.max(1, Math.round(p.danceEvery)) : 1 };
  return kind === 'creature' && p.critLife < .5 && Math.min(Math.round(p.critCast), Math.round(p.critBars)) < 2 ? { beats: loopBeats(p), every: 2 } : null;
}
const mod = (x: number, n: number) => ((x % n) + n) % n;
const slid = (k: Kept, now: number) => k.by + k.slide * Math.max(0, 1 - Math.max(0, now - k.from) / SLIDE_MS) ** 2;

export class Carry {
  private readonly kept = new Map<string, Kept>();

  apply(project: Project, phase: number, now: number, playing: boolean): Project {
    for (const id of this.kept.keys()) if (!project.layers.some(l => l.id === id)) this.kept.delete(id);
    let moved = false;
    const layers = project.layers.map(layer => {
      const shift = this.shift(layer, phase, now, playing);
      if (!shift) return layer;
      moved = true;
      return { ...layer, clocks: { ...layer.clocks, src: shift } };
    });
    return moved ? { ...project, layers } : project;
  }

  /** How far the first instrument was moved in the frame drawn last, for another window to go on from. */
  first(project: Project | null): number { return project ? this.kept.get(project.layers[0]?.id)?.shift ?? 0 : 0; }

  /** How far the phase of this layer's instrument is moved now, in radians. */
  private shift(layer: Layer, phase: number, now: number, playing: boolean): number {
    // On a clock it already goes on from where it is.
    if (!layer.visible || layer.clocks?.src !== undefined || !carries(layer)) { this.kept.delete(layer.id); return 0; }
    const dancing = danceOf(layer), dance = dancing?.beats ?? 0, cycles = Math.max(1, Math.round(layer.params.cycles)), look = `${layer.kind} ${layer.name}`;
    let k = this.kept.get(layer.id);
    // Another look, or a hand on the paused loop, starts from the plain loop.
    if (!k || k.look !== look || !playing && k.phase !== phase) this.kept.set(layer.id, k = { look, cycles, beats: dance, by: 0, slide: 0, from: 0, phase, shift: 0 });
    else if (k.cycles !== cycles || k.beats !== dance) {
      if (playing) {
        const was = mod(k.cycles * phase / TAU + slid(k, now), 1), to = dance && k.beats ? mod(was * k.beats, dance) / dance : was, off = to - cycles * phase / TAU, parts = dancing ? dance / dancing.every : instrumentPulses(layer);
        k.by = parts ? Math.round(off * parts) / parts : off; k.slide = off - k.by; k.from = now;
      } else k.by = k.slide = 0;
      k.cycles = cycles; k.beats = dance;
    }
    k.phase = phase;
    return k.shift = slid(k, now) / cycles * TAU;
  }
}
