import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Workspace } from '../../commands/registry';
import { entryNote, filterEntries, libraryEntries, type LibraryChip, type LibraryEntry } from '../../looks/looks';
import { previewKey } from '../../looks/preview-keys';
import { dropRefusal, sayDrop, startLookDrag } from '../../looks/drag';
import { LookPreviews } from '../lookPreviews';
import { currentShow, onShowChange, showLoaded } from '../useMap';
import { performService } from '../../perform/service';
import { LIBRARY_WIDTH } from '../useWorkspace';
import { Icon } from '../LayerControls';
import type { Project } from '../../shared/types';

const CHIPS: { id: LibraryChip; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'show', label: 'This show' }, { id: 'presets', label: 'Presets' },
  { id: 'media', label: 'Media' }, { id: 'camera', label: 'Camera' },
];
/** How long the pointer rests on a tile before its preview plays. */
const REST_MS = 250;
const WIDTH_STEP = 8;

/** What a tile renders: a show look's own composition, a preset's id, or nothing (videos and the camera). */
function renderOf(entry: LibraryEntry): { preset: string } | { project: Project } | null {
  if (entry.value.startsWith('preset:')) return { preset: entry.value.slice('preset:'.length) };
  if (entry.value.startsWith('look:')) {
    const id = entry.value.slice('look:'.length), project = currentShow().sources.find(s => s.id === id)?.project;
    return project ? { project } : null;
  }
  return null;
}

/** What hovering a tile adds to its help, where the workspace has somewhere to drop it. In Create the show's own looks also open on a double-click. */
function dropHelp(mode: Workspace, entry: LibraryEntry): string | undefined {
  if (mode === 'map') return 'Drag onto a shape. With several selected, all take it.';
  if (mode !== 'studio') return undefined;
  if (entry.value.startsWith('look:')) return 'Double-click or drag onto the picture to edit it.';
  if (entry.value.startsWith('preset:')) return 'Drag onto the picture to edit it as a new look in the show.';
  return undefined;
}

/**
 * One entry: a 16:9 still made when the tile first comes into view, its name, and its uses or group. Resting on it
 * plays it; dragging it carries the look to a cell or a shape.
 */
function Tile({ entry, previews, mode, onOpen }: { entry: LibraryEntry; previews: LookPreviews | null; mode: Workspace; onOpen?: (value: string) => void }) {
  const key = previewKey(entry), render = renderOf(entry);
  const preset = render && 'preset' in render ? render.preset : null;
  const [still, setStill] = useState<{ key: string; url: string } | null>(() => {
    const known = preset ? LookPreviews.known(preset) : undefined;
    return known ? { key, url: known } : null;
  });
  const [playing, setPlaying] = useState(false);
  const tile = useRef<HTMLButtonElement>(null), live = useRef<HTMLCanvasElement>(null), rest = useRef(0);
  const project = render && 'project' in render ? render.project : null;
  const hasRender = !!render;
  useEffect(() => {
    if (!previews || !hasRender || still?.key === key || !tile.current) return;
    let cancelled = false;
    const seen = new IntersectionObserver(seenEntries => {
      if (!seenEntries.some(e => e.isIntersecting)) return;
      seen.disconnect();
      const made = preset ? previews.still(preset) : project ? previews.stillOf(key, project) : Promise.resolve(null);
      void made.then(url => { if (!cancelled && url) setStill({ key, url }); });
    });
    seen.observe(tile.current);
    return () => { cancelled = true; seen.disconnect(); };
  }, [previews, key, hasRender, preset, project, still?.key]);
  useEffect(() => {
    if (!playing || !previews || !live.current) return;
    if (preset) previews.play(preset, live.current); else if (project) previews.playProject(key, project, live.current);
    return () => previews.stop();
  }, [playing, previews, preset, project, key]);
  // A show starting takes the GPU back at once, from a preview already playing too.
  useEffect(() => playing ? performService().subscribe(v => { if (v.running) setPlaying(false); }) : undefined, [playing]);
  useEffect(() => () => window.clearTimeout(rest.current), []);
  // A running show has the GPU: the library shows stills only then.
  const restart = () => {
    window.clearTimeout(rest.current);
    if (!hasRender || playing) return;
    rest.current = window.setTimeout(() => { if (!performService().running) setPlaying(true); }, REST_MS);
  };
  const leave = () => { window.clearTimeout(rest.current); setPlaying(false); };
  const note = entryNote(entry), named = entry.name === entry.group ? entry.name : `${entry.name} · ${entry.group}`;
  // During a show the look still travels, but nothing lights up and nothing takes it, except Create's picture, which opens a draft.
  const drag = (e: ReactDragEvent<HTMLButtonElement>) => {
    leave();
    const refused = performService().running && mode !== 'studio';
    startLookDrag(e, entry.value, !refused);
    if (refused) sayDrop(dropRefusal('show-running'));
  };
  const help = dropHelp(mode, entry);
  return <button ref={tile} type="button" className="lib-item" draggable data-look={entry.value}
    data-help={help ? `${named} · ${help}` : named}
    onPointerEnter={restart} onPointerMove={restart} onPointerLeave={leave} onDragStart={drag}
    onDoubleClick={onOpen && entry.chip === 'show' ? () => { leave(); onOpen(entry.value); } : undefined}>
    <span className="lib-art">
      {still?.key === key && <img src={still.url} alt="" draggable={false} />}
      {hasRender && <canvas ref={live} width={192} height={108} className={playing ? 'playing' : ''} />}
    </span>
    <span className="lib-name">{entry.name}</span>
    {/* The camera's group is its own name: said once. */}
    <span className="lib-note">{note === entry.name ? '' : note}</span>
  </button>;
}

export interface LibraryProps {
  mode: Workspace;
  shown: boolean;
  /** Focus mode in Create: the panel steps aside with the rest of the layout. */
  hidden: boolean;
  width: number;
  chip: LibraryChip;
  onToggle(): void;
  onWidth(width: number): void;
  onChip(chip: LibraryChip): void;
  /** Create: a tile of the show's own, double-clicked, opens there. */
  onOpen?: (value: string) => void;
}

/**
 * The one library, docked on the left of every workspace: the show's looks and videos, the camera and the presets, with
 * search, a chip per kind and tiles with previews. Collapsed it is a 28 px strip with one Library button. Its right edge
 * drags its width. One preview renderer is held while the panel is shown and given back when it collapses.
 */
export function Library({ mode, shown, hidden, width, chip, onToggle, onWidth, onChip, onOpen }: LibraryProps) {
  const show = useSyncExternalStore(onShowChange, currentShow);
  const loaded = showLoaded();
  const [query, setQuery] = useState('');
  const [previews, setPreviews] = useState<LookPreviews | null>(null);
  const open = shown && !hidden;
  useEffect(() => {
    if (!open) return;
    const made = new LookPreviews();
    setPreviews(made);
    return () => { made.dispose(); setPreviews(null); };
  }, [open]);
  const entries = useMemo(() => libraryEntries(show), [show]);
  const listed = filterEntries(entries, chip, query);
  const aside = useRef<HTMLElement>(null);

  // The width follows the pointer on the page at once (the shell's --lib-w), and is remembered when it is let go.
  const drag = useRef<{ x: number; width: number; now: number } | null>(null);
  const live = (next: number) => {
    const clamped = Math.round(Math.min(LIBRARY_WIDTH.max, Math.max(LIBRARY_WIDTH.min, next)));
    aside.current?.closest<HTMLElement>('.studio-shell')?.style.setProperty('--lib-w', `${clamped}px`);
    return clamped;
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width, now: width };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => { if (drag.current) drag.current.now = live(drag.current.width + e.clientX - drag.current.x); };
  const up = () => { const d = drag.current; drag.current = null; if (d) onWidth(d.now); };
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowLeft' ? -WIDTH_STEP : e.key === 'ArrowRight' ? WIDTH_STEP : 0;
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    onWidth(width + step);
  };

  const empty = listed.length ? null
    : query.trim() ? 'Nothing matches.'
    : chip === 'show' ? (loaded ? 'No looks yet. Drag a preset onto a shape or a cell.' : null)
    : chip === 'media' ? 'No media yet.'
    : 'Nothing matches.';

  return <aside ref={aside} className="lib" aria-label="Library" data-shown={shown} data-workspace={mode} hidden={hidden}>
    {!shown ? <button type="button" className="lib-strip" title="Show library · L" onClick={onToggle}>Library</button> : <>
      <div className="lib-head">
        <label className="lib-search"><Icon name="search" size={14} /><input type="search" aria-label="Search the library" placeholder="Search" value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); } }} /></label>
        <button type="button" className="lib-hide" aria-label="Hide library" title="Hide library · L" onClick={onToggle}><Icon name="close" size={14} /></button>
      </div>
      <div className="lib-chips" role="group" aria-label="Kinds">
        {CHIPS.map(c => <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => onChip(c.id)}>{c.label}</button>)}
      </div>
      <div className="lib-grid">
        {listed.map(entry => <Tile key={entry.value} entry={entry} previews={previews} mode={mode} onOpen={onOpen} />)}
        {empty && <p className="lib-empty">{empty}</p>}
      </div>
      <div className="lib-edge" role="separator" aria-orientation="vertical" aria-label="Library width" tabIndex={0}
        aria-valuemin={LIBRARY_WIDTH.min} aria-valuemax={LIBRARY_WIDTH.max} aria-valuenow={width} title="Drag to change the library's width"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} />
    </>}
  </aside>;
}
