import type * as THREE from 'three';
import { Passes } from '../live/passes';
import { MorphEngine } from '../morphogen/engine';
import { macrosFrom, applyMacros } from '../morphogen/macros';
import { validateMorphParams } from '../morphogen/params';
import type { Layer } from '../shared/types';

const TAU = Math.PI * 2;
/** Longer gaps (a stall, a hidden window) are not played as one huge step. */
const MAX_STEP = .1;
/** An export has no real frame time: it tells the governor every frame was on time, so it keeps full quality. */
const ON_TIME_MS = 1000 / 60;
const NO_INPUT = { flow: null, people: null, impulse: 0, seedBurst: 0 };

interface Field { engine: MorphEngine; time: number; at: number | null; phase: number | null; frame: number }

/**
 * Morphogen as a layer: one engine per visible layer, stepped once per frame in real time, like the Live look.
 * Draws through the host's renderer, so its program gate holds a new look until its shaders have linked.
 */
export class MorphogenRenderer {
  private readonly fields = new Map<string, Field>();
  private passes: Passes | null = null;
  private frame = 0;

  /** Called once per composited frame: time slices and transitions that draw a layer again reuse its picture. */
  nextFrame(): void { this.frame++; }

  /** `phase` and `duration` time an export; a live picture keeps real time. Paused, it holds its last picture. */
  draw(renderer: THREE.WebGLRenderer, layer: Layer, width: number, height: number, timing: { phase: number; duration: number; exporting: boolean; playing: boolean }): THREE.Texture {
    this.passes ??= new Passes(renderer);
    let field = this.fields.get(layer.id);
    if (!field) { field = { engine: new MorphEngine(this.passes, width, height), time: 0, at: null, phase: null, frame: -1 }; this.fields.set(layer.id, field); }
    else field.engine.resize(width, height);
    if (field.frame === this.frame) return field.engine.output;
    field.frame = this.frame;
    const now = performance.now();
    let seconds: number;
    if (timing.exporting) {
      const step = field.phase === null ? 1 / 30 : (((timing.phase - field.phase) % TAU) + TAU) % TAU / TAU * timing.duration;
      seconds = Math.min(MAX_STEP, step);
    } else seconds = field.at === null ? 1 / 60 : Math.min(MAX_STEP, Math.max(0, (now - field.at) / 1000));
    field.at = now; field.phase = timing.phase;
    if (!timing.playing && !timing.exporting) return field.engine.output;
    const own = validateMorphParams({ ...layer.params, seed: Math.round(layer.params.seed ?? 1) % 10000 });
    field.time += seconds;
    field.engine.step(seconds, field.time, applyMacros(own, macrosFrom(own)), NO_INPUT, timing.exporting ? ON_TIME_MS : seconds * 1000);
    return field.engine.output;
  }

  keep(ids: ReadonlySet<string>): void { for (const [id, field] of this.fields) if (!ids.has(id)) { field.engine.dispose(); this.fields.delete(id); } }
  /** After a lost GPU context the patterns lived on it: each starts again and fades up as it forms. */
  resetGpuHistory(): void { for (const field of this.fields.values()) field.engine.dispose(); this.fields.clear(); this.passes?.dispose(); this.passes = null; }
  dispose(): void { this.resetGpuHistory(); }
}
