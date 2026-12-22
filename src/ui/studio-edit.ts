import { validateProject } from '../core/project';
import type { Project } from '../shared/types';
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

/** Versioned private recovery; Studio and the committed show keep their existing file formats. */
export interface DraftRecovery {
  version: 1; sourceId: string; sourceProjectId: string; shapeName: string;
  from: 'map' | 'perform' | 'library'; project: Project; studio: Project;
  copy?: import('./useMap').PendingCopy;
}

export function readDraftRecovery(raw: unknown): DraftRecovery | null {
  if (raw === null) return null;
  const v = raw as DraftRecovery;
  if (!v || v.version !== 1 || ![v.sourceId, v.sourceProjectId, v.shapeName].every(x => typeof x === 'string') || !['map', 'perform', 'library'].includes(v.from)) throw new Error('Invalid draft recovery metadata');
  const c = v.copy;
  if (c !== undefined) {
    if (!c || typeof c !== 'object') throw new Error('Invalid draft copy metadata');
    const clip = c.clip;
    if (![c.fromSourceId, c.sourceId, c.sceneId].every(x => typeof x === 'string') || c.sourceId !== v.sourceId || !Number.isInteger(c.row) || c.row < 0 || c.row >= 16 || !Number.isInteger(c.zone) || c.zone < 0 || c.zone >= 8 || !(c.replaces === null || typeof c.replaces === 'string') || !clip || typeof clip.id !== 'string' || typeof clip.name !== 'string' || clip.sourceId !== c.sourceId || !Number.isFinite(clip.hueOffset) || !['bass', 'mid', 'high', 'level'].includes(clip.audioBand) || !(clip.blend === null || clip.blend && ['cut', 'fade', 'dip', 'dissolve'].includes(clip.blend.kind) && Number.isFinite(clip.blend.bars))) throw new Error('Invalid draft copy metadata');
  }
  return { ...v, project: validateProject(v.project), studio: validateProject(v.studio) };
}

/** A leftover draft must never roll back a newer, independently saved Studio composition. */
export function recoveredDraftStash(draft: DraftRecovery, restoredStudio: Project | null): StudioStash {
  const project = restoredStudio ?? draft.studio;
  return stashStudio({ project, history: [], future: [], filePath: '', selectedId: project.layers[0]?.id ?? '', phase: 0 });
}
