import type * as THREE from 'three';
import { Passes } from '../live/passes';
import { MorphEngine } from '../morphogen/engine';
import { macrosFrom, applyMacros } from '../morphogen/macros';
import { validateMorphParams, type MorphParams } from '../morphogen/params';
import type { Layer } from '../shared/types';
import { ProgramsCompiling } from './program-gate';

const TAU = Math.PI * 2;
/** Longer gaps (a stall, a hidden window) are not played as one huge step. */
const MAX_STEP = .1;
/** An export, or a pattern forming off the wall, has no real frame time: every frame counts as on time, at full quality. */
const ON_TIME_MS = 1000 / 60;
/** A pattern forms in about 100 frames; past this a warm-up gives up rather than hold a prepare forever. */
const WARM_LIMIT = 240;
/** Shaders that never finish linking (a lost context) cannot hold a prepare for longer than this. */
const WARM_MS = 10_000;
const NO_INPUT = { flow: null, people: null, impulse: 0, seedBurst: 0 };

/** `drawn`: the size and settings of the last step; null before the first, which seeds the engine. */
interface Field { engine: MorphEngine; drawn: string | null; time: number; at: number | null; phase: number | null; frame: number }

const played = (layer: Layer): MorphParams => {
  const own = validateMorphParams({ ...layer.params, seed: Math.round(layer.params.seed ?? 1) % 10000 });
  return applyMacros(own, macrosFrom(own));
};
const settings = (layer: Layer, width: number, height: number): string => `${width}x${height}:${JSON.stringify(layer.params)}`;
/** A new seed is a new pattern: it forms on its own engine while the old one stays on the wall. */
export const morphogenKey = (layer: Layer): string => `${layer.id}:${Math.round(layer.params.seed ?? 1) % 10000}`;

/**
 * Morphogen as a layer: one engine per visible layer, stepped once per frame in real time, like the Live look.
 * Draws through the host's renderer, so its program gate holds a new look until its shaders have linked, and
 * `warm` grows each pattern before it is first shown, so a starting look never fades up from black on the wall.
 */
export class MorphogenRenderer {
  private readonly fields = new Map<string, Field>();
  private passes: Passes | null = null;
  private frame = 0;

  /** Called once per composited frame: time slices and transitions that draw a layer again reuse its picture. */
  nextFrame(): void { this.frame++; }

  private field(renderer: THREE.WebGLRenderer, layer: Layer, width: number, height: number): Field {
    this.passes ??= new Passes(renderer);
    const key = morphogenKey(layer);
    let field = this.fields.get(key);
    if (!field) { field = { engine: new MorphEngine(this.passes, width, height), drawn: null, time: 0, at: null, phase: null, frame: -1 }; this.fields.set(key, field); }
    else field.engine.resize(width, height);
    return field;
  }

  /** Steps each new pattern off the wall, one step per pause, until it has formed. Shaders still linking just wait a turn. */
  async warm(renderer: THREE.WebGLRenderer, layers: readonly Layer[], width: number, height: number, pause: () => Promise<void>, wanted: () => boolean): Promise<void> {
    for (const layer of layers) {
      const field = this.field(renderer, layer, width, height), until = performance.now() + WARM_MS;
      // A fresh engine reads as ready until its first step seeds it, so it always takes one. A formed pattern takes none: an export
      // prepares every frame, and a step here would run it fast. Steps refused while shaders link do not count.
      for (let steps = 0; steps < WARM_LIMIT && (field.drawn === null || !field.engine.ready) && wanted() && performance.now() < until;) {
        try { this.step(field, layer, width, height, 1 / 60, ON_TIME_MS); steps++; }
        catch (error) { if (!(error instanceof ProgramsCompiling)) throw error; }
        await pause();
      }
    }
  }

  /** `phase` and `duration` time an export; a live picture keeps real time. Paused, it holds its last picture. */
  draw(renderer: THREE.WebGLRenderer, layer: Layer, width: number, height: number, timing: { phase: number; duration: number; exporting: boolean; playing: boolean }): THREE.Texture {
    const field = this.field(renderer, layer, width, height);
    if (field.frame === this.frame) return field.engine.output;
    field.frame = this.frame;
    const now = performance.now();
    let seconds: number;
    if (timing.exporting) {
      const step = field.phase === null ? 1 / 30 : (((timing.phase - field.phase) % TAU) + TAU) % TAU / TAU * timing.duration;
      seconds = Math.min(MAX_STEP, step);
    } else seconds = field.at === null ? 1 / 60 : Math.min(MAX_STEP, Math.max(0, (now - field.at) / 1000));
    field.at = now; field.phase = timing.phase;
    if (!timing.playing && !timing.exporting) {
      // A paused picture still answers an edit or a new size, one step for each.
      if (field.drawn !== settings(layer, width, height)) this.step(field, layer, width, height, 1 / 60, ON_TIME_MS);
      return field.engine.output;
    }
    this.step(field, layer, width, height, seconds, timing.exporting ? ON_TIME_MS : seconds * 1000);
    return field.engine.output;
  }

  private step(field: Field, layer: Layer, width: number, height: number, seconds: number, frameMs: number): void {
    const time = field.time + seconds;
    field.engine.step(seconds, time, played(layer), NO_INPUT, frameMs);
    field.time = time;
    field.drawn = settings(layer, width, height);
  }

  keep(keys: ReadonlySet<string>): void { for (const [key, field] of this.fields) if (!keys.has(key)) { field.engine.dispose(); this.fields.delete(key); } }
  /** After a lost GPU context the patterns lived on it: each forms again at its next prepare. */
  resetGpuHistory(): void { for (const field of this.fields.values()) field.engine.dispose(); this.fields.clear(); this.passes?.dispose(); this.passes = null; }
  dispose(): void { this.resetGpuHistory(); }
}
