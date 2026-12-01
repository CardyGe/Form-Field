// Dragging a look from the library onto a Perform cell, a Map shape or a shape-list row: what the drag carries, where it
// may land, and the one flag (body[data-drag-look]) that lights the valid targets while it is under way.
import { useSyncExternalStore, type DragEvent as ReactDragEvent } from 'react';
import { isShapeLocked, isShapeShown, type Point, type ShowDocument } from '../map/show';
import { hitShape } from '../map/outline';
import { statusStore } from '../ui/shell/status-store';

export const LOOK_DRAG = 'application/x-formfield-look';
export type LookRef = { kind: 'look'; sourceId: string } | { kind: 'video'; videoId: string } | { kind: 'preset'; presetId: string } | { kind: 'live' };

/** 'look:x' | 'video:x' | 'preset:x' | 'live'; anything else null. An id is everything after the first colon. */
export function parseLook(value: string): LookRef | null {
  if (value === 'live') return { kind: 'live' };
  const at = value.indexOf(':'), kind = value.slice(0, at), id = value.slice(at + 1);
  if (at < 0 || !id) return null;
  if (kind === 'look') return { kind: 'look', sourceId: id };
  if (kind === 'video') return { kind: 'video', videoId: id };
  if (kind === 'preset') return { kind: 'preset', presetId: id };
  return null;
}

/** The shape a drop at this stage point lands on: the topmost shown shape there, unless it is locked or a Blocker. */
export function shapeForDrop(show: ShowDocument, at: Point): string | null {
  const top = [...show.shapes].reverse().find(s => isShapeShown(show, s) && hitShape(at, s.points, s.holes));
  return top && canTakeDrop(show, top.id) ? top.id : null;
}

/** Whether a shape can take a look: shown, unlocked and not a Blocker. */
export function canTakeDrop(show: ShowDocument, shapeId: string): boolean {
  const s = show.shapes.find(x => x.id === shapeId);
  return !!s && !s.blocker && isShapeShown(show, s) && !isShapeLocked(show, s);
}

/** Only the shape it lands on, unless that shape is part of a multi-selection: then every selected shape that can, in show order. */
export function shapesTakingDrop(show: ShowDocument, shapeId: string, selectedIds: readonly string[]): string[] {
  if (selectedIds.length < 2 || !selectedIds.includes(shapeId)) return [shapeId];
  return show.shapes.filter(s => selectedIds.includes(s.id) && (s.id === shapeId || canTakeDrop(show, s.id))).map(s => s.id);
}

const REFUSALS: Record<string, string> = {
  'too-many-sources': 'The show is full. It can hold 64 looks.',
  'too-many-videos': 'The show is full. It can hold 16 videos.',
  'show-running': 'End the show to change what plays.',
};
/** A refused drop, as the status line says it. */
export const dropRefusal = (reason: string) => REFUSALS[reason] ?? 'That look could not be placed.';

/** The library's line in the status line: a refused drop, until the next drop lands or the next drag starts. */
export const sayDrop = (text: string | null) => statusStore.warn('library', text);

// ---- the drag under way ----
const listeners = new Set<() => void>();
const active = () => typeof document !== 'undefined' && document.body.dataset.dragLook === '1';
const changed = () => { for (const l of listeners) l(); };
let watching = false;
/** A drag ends however it ends: dropped anywhere, let go, Escape, or the window losing focus. */
function watch() {
  if (watching) return;
  watching = true;
  window.addEventListener('dragend', endLookDrag);
  window.addEventListener('drop', endLookDrag);
  window.addEventListener('blur', endLookDrag);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') endLookDrag(); });
}

/**
 * Sets the drag's data and effectAllowed 'copy', clears the library's last refusal, and lights the valid targets
 * (body[data-drag-look]). highlight false carries the look without lighting anything (a running show refuses drops).
 */
export function startLookDrag(e: DragEvent | ReactDragEvent, value: string, highlight = true): void {
  const data = e.dataTransfer;
  if (!data) return;
  data.setData(LOOK_DRAG, value);
  data.effectAllowed = 'copy';
  sayDrop(null);
  if (!highlight) return;
  watch();
  document.body.dataset.dragLook = '1';
  changed();
}

/** Clears the highlights. */
export function endLookDrag(): void {
  if (!active()) return;
  delete document.body.dataset.dragLook;
  changed();
}

/** Whether a look drag is lighting its targets now. */
export function useLookDrag(): boolean {
  return useSyncExternalStore(subscribe, active, () => false);
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Whether a drag event carries a look (its data can only be read at the drop). */
export const carriesLook = (e: DragEvent | ReactDragEvent) => !!e.dataTransfer?.types.includes(LOOK_DRAG);
