import type { Layer, Project } from '../shared/types';
import type { ShowDocument } from '../map/show';
import { usesNote, whereUsed } from '../looks/looks';

/** Studio's own state, set aside while a Map shape's composition is edited in Studio, and put back afterwards. */
export interface StudioStash { project: Project; history: Project[]; future: Project[]; filePath: string; selectedId: string; phase: number }
/** A look of the show being edited in Studio: which source, for the bar's wording, and Studio's own state. */
export interface ShapeEdit { sourceId: string; shapeName: string; stash: StudioStash; /** The section the edit came from and returns to; 'library' returns to Create. */ from?: 'map' | 'perform' | 'library'; /** Begun during a show: nothing reaches the show or the wall until Apply. */ draft?: boolean }

/** Copies the history lists, so later edits in Studio cannot change what is put back. */
export function stashStudio(state: StudioStash): StudioStash {
  return { ...state, history: [...state.history], future: [...state.future] };
}

/** The project Studio's autosave and close-save must write: its own, set aside, while a shape is being edited. */
export function projectForStudioSave(current: Project, edit: ShapeEdit | null): Project {
  return edit ? edit.stash.project : current;
}

/**
 * One gesture (a drag, a held key, a colour picker while it is open) is one undo step, recorded at its first real change,
 * so a press that changes nothing records nothing and keeps Redo.
 */
export class GestureStep {
  private state: 'none' | 'open' | 'recorded' = 'none';
  begin(): void { if (this.state === 'none') this.state = 'open'; }
  end(): void { this.state = 'none'; }
  /** After an undo in the middle of a gesture, its next change is a step again. */
  restart(): void { if (this.state === 'recorded') this.state = 'open'; }
  /** Whether the change being made now is an undo step of its own. */
  records(): boolean {
    if (this.state === 'recorded') return false;
    if (this.state === 'open') this.state = 'recorded';
    return true;
  }
}

/** Whether two compositions hold the same values. What an edit left alone is shared, so an embedded picture is never read through. */
export function sameContents(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => k in b && sameContents((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** After a save to `to`: the undo and redo steps of that composition which named the file it had before (or none yet) name the new one. */
export function repointFile(fileOf: WeakMap<Project, string>, steps: Project[], id: string, from: string, to: string): void {
  for (const step of steps) if (step.id === id && fileOf.get(step) === from) fileOf.set(step, to);
}

/**
 * Alt-click on a layer's eye: that layer alone, and the next one puts the layers back as they were. `before` is what was
 * visible when the solo began; a composition that has none of those layers is another one.
 */
export function soloLayer(layers: Layer[], id: string, before: ReadonlySet<string> | null): { layers: Layer[]; before: ReadonlySet<string> | null } {
  const shown = new Set(layers.filter(l => l.visible).map(l => l.id)), kept = before && layers.some(l => before.has(l.id)) ? before : null;
  const show = (visible: (l: Layer) => boolean) => layers.map(l => l.visible === visible(l) ? l : { ...l, visible: visible(l) });
  if (shown.size === 1 && shown.has(id)) return { layers: show(l => kept ? kept.has(l.id) : true), before: null };
  return { layers: show(l => l.id === id), before: shown.size === 1 && kept ? kept : shown };
}

/** What the bar says about a look opened from the library: its name as the show holds it now, and how often the show uses it. Null once it has left the show. */
export function lookEditBar(show: ShowDocument, sourceId: string): { name: string; note: string } | null {
  const source = show.sources.find(s => s.id === sourceId);
  return source ? { name: source.project.name, note: usesNote(whereUsed(show, sourceId).length) } : null;
}

const ADD_REFUSALS: Record<string, string> = {
  'too-many-sources': 'The show is full. It can hold 64 looks.',
  'too-many-layers': 'A look can have at most four layers.',
  loading: 'The show is still opening.',
};
/** Why Add to show could not put Create's composition in the show, as the status line says it. */
export const addToShowRefusal = (reason: string): string => ADD_REFUSALS[reason] ?? 'That could not be added to the show.';
