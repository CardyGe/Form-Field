import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { mixSession } from '../../mix/session';
import { onAir } from '../../mix/mix';
import type { Workspace } from '../../commands/registry';
import { deleteRefusal, entryNote, filterEntries, instrumentEntries, libraryEntries, usedByText, whereUsed, type LibraryChip, type LibraryEntry } from '../../looks/looks';
import { requestReveal } from '../../looks/reveal';
import { openLookRefusal } from '../../looks/open-look';
import { previewKey } from '../../looks/preview-keys';
import { dropRefusal, sayDrop, startLookDrag } from '../../looks/drag';
import { LOOK_THUMBS } from '../look-thumbs';
import { kindArt } from '../kindArt';
import { libraryTarget, onLibraryTarget, pickFromLibrary } from '../../looks/target';
import { LookPreviews } from '../lookPreviews';
import { currentShow, editShow, onShowChange, showLoaded } from '../useMap';
import { newSourceId } from '../mapActions';
import MapMenu, { type MenuEntry } from '../MapMenu';
import { statusStore } from './status-store';
import { performService } from '../../perform/service';
import { LIBRARY_SIZES, LIBRARY_WIDTH, type LibrarySize } from '../useWorkspace';
import { Icon } from '../LayerControls';
import { EffectLibrary } from '../EffectLibrary';
import { useEffectsTarget, type Place } from '../effects-store';
import { CameraLooks } from './CameraLooks';
import { FoldEntry, LibraryList, useKeptPlace } from './library-place';
import type { Project } from '../../shared/types';

const LOOKS_CHIP: { id: LibraryChip; label: string }[] = [{ id: 'all', label: 'Looks' }];
/** Create's chips: instruments and presets to make a look with, and the looks already in the show. */
export type CreateChip = 'instruments' | 'layer-presets' | 'show';
/** Effects shows where a rack is on screen; it is never the chip a workspace opens on. */
export type PanelChip = LibraryChip | CreateChip | 'effects';
const CHIPS: { id: LibraryChip; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'show', label: 'Show' }, { id: 'presets', label: 'Instruments' },
  { id: 'media', label: 'Media' }, { id: 'camera', label: 'Camera' },
];
/** The decks play instruments: the camera and videos stay with the screens that can. */
const MIX_CHIPS = CHIPS.filter(c => c.id === 'all' || c.id === 'show' || c.id === 'presets'), forDecks = (e: LibraryEntry) => /^(look|preset):/.test(e.value);
const CREATE_CHIPS: { id: CreateChip; label: string }[] = [{ id: 'instruments', label: 'Instruments' }, { id: 'layer-presets', label: 'Presets' }, { id: 'show', label: 'Show' }];
/** How long the pointer rests on a tile before its preview plays. */
const REST_MS = 250;
const WIDTH_STEP = 8;
const FULL = 'The show is full. It can hold 64 looks.';

/** The library's line in the status line: the last action's result or refusal, until the next one. */
const say = (text: string | null) => statusStore.warn('library', text);
/** The look's or video's id in the show: everything after the first colon of the tile's value. */
const idOf = (entry: LibraryEntry) => entry.value.slice(entry.value.indexOf(':') + 1);

/** A new name for a show look. True when the field may close: the name was taken, unchanged, or the look is gone. */
function renameEntry(entry: LibraryEntry, name: string): boolean {
  if (name.trim() === entry.name) return true;
  const open = openLookRefusal(idOf(entry));
  if (open) { say(open); return true; }
  const refused = editShow({ type: 'renameLook', sourceId: idOf(entry), name });
  if (refused === 'bad-name') { say('A name needs 1 to 80 characters.'); return false; }
  say(refused && refused !== 'not-found' ? 'That look could not be renamed.' : null);
  return true;
}
function duplicateEntry(entry: LibraryEntry): void {
  const refused = editShow({ type: 'duplicateLook', sourceId: idOf(entry), newId: newSourceId() });
  say(!refused ? null : refused === 'too-many-sources' ? FULL : 'That look could not be copied.');
}
/** The last look Delete took and what the status line said, so the line can clear once Undo brings it back. */
let deleted: { id: string; text: string } | null = null;
/** Only a look nothing plays and Create does not have open goes, at once: Undo in Map or Perform brings it back. */
function deleteEntry(entry: LibraryEntry): void {
  // A look open in Create, a draft above all, is never pulled from under its edit.
  const open = openLookRefusal(idOf(entry));
  if (open) { say(open); return; }
  const uses = whereUsed(currentShow(), idOf(entry)), refused = editShow({ type: 'removeLook', sourceId: idOf(entry) });
  deleted = refused ? null : { id: idOf(entry), text: `Deleted ${entry.name}. Undo brings it back.` };
  say(deleted ? deleted.text
    : refused === 'in-use' ? (uses.length ? deleteRefusal(uses) : 'Still held by the Perform set. Clear its clip first.')
    : refused === 'show-running' ? 'End the show to delete a look that is playing.'
    : 'That look could not be deleted.');
}
/** The uses in the status line; Map selects the shapes and Perform the first cell. No workspace changes. */
function revealEntry(entry: LibraryEntry): void {
  const uses = whereUsed(currentShow(), idOf(entry));
  say(usedByText(uses));
  requestReveal(uses);
}

/** What a tile renders: a show look's own composition, a preset's id, or nothing (videos and the camera). */
function renderOf(entry: LibraryEntry): { preset: string } | { project: Project } | null {
  if (entry.value.startsWith('preset:')) return { preset: entry.value.slice('preset:'.length) };
  if (entry.value.startsWith('look:')) {
    const id = entry.value.slice('look:'.length), project = currentShow().sources.find(s => s.id === id)?.project;
    return project ? { project } : null;
  }
  return null;
}

/** A tile or Video clicked: it fills the cell or shape the screen on show chose, or the status line says to choose one. */
function pick(value: string): void {
  const refused = pickFromLibrary(value);
  if (refused) say(refused);
}

/** What hovering a tile adds to its help, where the workspace has somewhere to put it. */
function dropHelp(mode: Workspace, entry: LibraryEntry): string | undefined {
  if (mode === 'map') return 'Click to fill the selected shapes, or drag onto any shape.';
  if (mode === 'mix') return 'Load on the deck shown above, or drag to choose a deck.';
  if (mode === 'perform') return 'Click to fill the chosen cell, or drag onto any cell.';
  return mode === 'studio' && entry.value.startsWith('look:') ? 'Click to edit it.' : undefined;
}

/**
 * One entry: a 16:9 still made when the tile first comes into view, its name, and its uses or group. Resting on it
 * plays it; dragging it carries the look to a cell or a shape.
 */
function Tile({ entry, kind, previews, mode, onOpen, onMenu, renaming, onRenamed }: {
  entry: LibraryEntry; /** The tile stands for this whole instrument, under its own picture. */ kind?: string; previews: LookPreviews | null; mode: Workspace; onOpen?: (value: string) => void;
  /** The show's own tiles: right-click or the menu key. `from` is the tile when the keys opened it, for focus to come back to. */
  onMenu(entry: LibraryEntry, x: number, y: number, from: HTMLElement | null): void;
  renaming: boolean;
  /** Rename ends: true when the field may close. */
  onRenamed(name: string | null): boolean;
}) {
  const key = previewKey(entry), render = renderOf(entry);
  const preset = render && 'preset' in render ? render.preset : null;
  const [still, setStill] = useState<{ key: string; url: string } | null>(() => {
    const known = preset ? LookPreviews.known(preset) : undefined;
    return known ? { key, url: known } : null;
  });
  const [playing, setPlaying] = useState(false);
  const tile = useRef<HTMLElement>(null), live = useRef<HTMLCanvasElement>(null), rest = useRef(0);
  const project = render && 'project' in render ? render.project : null;
  const hasRender = !!render, picture = kind ? kindArt(kind) : still?.key === key ? still.url : undefined;
  useEffect(() => {
    if (!previews || !hasRender || kind || still?.key === key || !tile.current) return;
    let cancelled = false;
    const seen = new IntersectionObserver(seenEntries => {
      if (!seenEntries.some(e => e.isIntersecting)) return;
      seen.disconnect();
      const made = preset ? previews.still(preset) : project ? previews.stillOf(key, project) : Promise.resolve(null);
      void made.then(url => { if (!cancelled && url) setStill({ key, url }); });
    });
    seen.observe(tile.current);
    return () => { cancelled = true; seen.disconnect(); };
  }, [previews, key, hasRender, kind, preset, project, still?.key]);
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
  const own = entry.chip === 'show';
  const art = <span className="lib-art">
    {entry.value === 'live' ? <img src={LOOK_THUMBS.signal} alt="" draggable={false} /> : picture && <img src={picture} alt="" draggable={false} />}
    {hasRender && <canvas ref={live} width={192} height={108} className={playing ? 'playing' : ''} />}
  </span>;
  // A preset's kind is the heading it stands under.
  const noteLine = own && <span className="lib-note">{note}</span>;
  if (renaming) return <div ref={tile as RefObject<HTMLDivElement>} className="lib-item renaming" data-look={entry.value}>
    {art}<RenameField name={entry.name} onDone={name => onRenamed(name)} onKeysDone={() => requestAnimationFrame(() => tile.current?.focus())} />{noteLine}
  </div>;
  const menuKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!own || !(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return;
    e.preventDefault(); e.stopPropagation(); leave();
    const box = e.currentTarget.getBoundingClientRect();
    onMenu(entry, box.left + 8, box.bottom, e.currentTarget);
  };
  return <button ref={tile as RefObject<HTMLButtonElement>} type="button" className="lib-item" draggable data-look={kind ? undefined : entry.value}
    data-help={help ? `${named} · ${help}` : named}
    onPointerEnter={restart} onPointerMove={restart} onPointerLeave={leave} onDragStart={drag} onKeyDown={menuKey} onClick={e => { if (e.detail > 1) return; if (onOpen) { leave(); onOpen(entry.value); } else pick(entry.value); }}
    onContextMenu={own ? e => { e.preventDefault(); leave(); onMenu(entry, e.clientX, e.clientY, null); } : undefined}>
    {art}
    <span className="lib-name">{entry.name}</span>
    {noteLine}
  </button>;
}

/**
 * The tile's name as a text field, chosen whole. Enter or leaving it keeps the name, Escape keeps the old one. A name that
 * is refused leaves the field open. `onDone(null)` cancels; it returns whether the field may close.
 */
function RenameField({ name, onDone, onKeysDone }: { name: string; onDone(name: string | null): boolean; onKeysDone(): void }) {
  const closed = useRef(false);
  const finish = (value: string | null, fromKeys: boolean) => {
    if (closed.current || !onDone(value)) return;
    closed.current = true;
    if (fromKeys) onKeysDone();
  };
  return <input className="lib-rename" aria-label="Look name" defaultValue={name} autoFocus spellCheck={false}
    onFocus={e => e.currentTarget.select()} onBlur={e => finish(e.currentTarget.value, false)}
    onKeyDown={e => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(e.currentTarget.value, true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(null, true); }
    }} />;
}

const SIZE_NAMES: Record<LibrarySize, string> = { pictures: 'Pictures', small: 'Small pictures', list: 'List' };
const SIZE_ICONS: Record<LibrarySize, string> = { pictures: 'M1 2h12v4H1ZM1 8.500h12v4H1Z', small: 'M1.500 1.500h4v4h-4ZM8.500 1.500h4v4h-4ZM1.500 8.500h4v4h-4ZM8.500 8.500h4v4h-4Z', list: 'M1 2.500h12M1 7h12M1 11.500h12' };
export interface LibraryProps {
  mode: Workspace;
  shown: boolean;
  /** Focus mode in Create: the panel steps aside with the rest of the layout. */
  hidden: boolean;
  width: number;
  maxWidth: number;
  chip: PanelChip;
  onToggle(): void;
  onWidth(width: number): void;
  size: LibrarySize;
  onSize(size: LibrarySize): void;
  onChip(chip: PanelChip): void;
  /** Create and Mix: a click on a tile opens it there. */
  onOpen?: (value: string) => void;
  /**
   * Create only: the content of its Instruments and Presets chips, and the search they share with the panel.
   * While one of them is chosen the panel's search field drives `search`; the same text filters the looks on the others.
   */
  create?: { instruments: ReactNode; presets: ReactNode; search: string; onSearch(query: string): void };
  /** Whose rack is on screen for the Effects chip to fill. None: no chip. */
  effects?: Place;
}

// A fader can move every frame. Only publish a new label when its destination or contribution changes.
function mixDestination() {
  const side = mixSession.free(), { set } = mixSession.get();
  if (onAir(mixSession.hands(), side, set.style)) return `Replace ${side + 1} · In mix`;
  return `Load → ${side + 1} · ${onAir(mixSession.hands(), side ? 0 : 1, set.style) ? 'Off air' : 'Silent'}`;
}

function followMix(update: () => void) {
  const stopHands = mixSession.onHands(update), stopEdit = mixSession.subscribe(update);
  return () => { stopHands(); stopEdit(); };
}

function MixTarget({ effects }: { effects: boolean }) {
  const destination = useSyncExternalStore(followMix, effects ? effectDestination : mixDestination);
  return <div className="lib-target">{destination}</div>;
}

function effectDestination() {
  const { part } = mixSession.get();
  return part === 'master' ? 'Master effects' : `Deck ${part + 1} effects`;
}

/**
 * The one library, docked on the left of every workspace: the show's looks and videos, the camera and the presets, with
 * search, a chip per kind and tiles with previews. Collapsed it is a 28 px strip with one Library button. Its right edge
 * drags its width. One preview renderer is held while the panel is shown and given back when it collapses.
 */
export function Library({ mode, shown, hidden, width, maxWidth, size, chip: chosen, onToggle, onWidth, onSize, onChip, onOpen, create, effects }: LibraryProps) {
  const show = useSyncExternalStore(onShowChange, currentShow);
  const place = useSyncExternalStore(onLibraryTarget, libraryTarget), edited = useEffectsTarget('create');
  // Beside Perform, effects go to the look being edited, whichever cell is chosen.
  const target = mode === 'perform' && chosen === 'effects' && edited ? { name: edited.layer.name } : place, rack = useEffectsTarget(effects ?? 'create');
  const loaded = showLoaded();
  const [ownQuery, setOwnQuery] = useState(''), [effectQuery, setEffectQuery] = useState('');
  // Camera has its looks and its effects; the chip the other screens were left on is theirs.
  const chip = mode === 'mix' && (chosen === 'media' || chosen === 'camera') ? 'all' : chosen, isOn = (id: PanelChip) => mode === 'live' ? (id === 'effects') === (chip === 'effects') : chip === id;
  // The chip row scrolls when the panel is narrower than it; a fade on the right edge says there is more.
  const chipRow = useRef<HTMLDivElement>(null);
  const markMore = () => { const r = chipRow.current; if (r) r.dataset.more = String(r.scrollLeft + r.clientWidth < r.scrollWidth - 1); };
  useEffect(markMore);
  const lookChip = chip === 'instruments' || chip === 'layer-presets' || chip === 'effects' ? null : chip;
  // In Create the one search is Create's, so the typed text stays as the chip changes and through focus mode.
  // Effects have a search of their own: a name typed to find a look finds no effect.
  const [query, setQuery] = chip === 'effects' ? [effectQuery, setEffectQuery] : create ? [create.search, create.onSearch] : [ownQuery, setOwnQuery];
  useEffect(() => { if (chip !== 'effects') setEffectQuery(''); }, [chip]);
  const [previews, setPreviews] = useState<LookPreviews | null>(null);
  const open = shown && !hidden;
  useEffect(() => {
    if (!open) return;
    const made = new LookPreviews();
    setPreviews(made);
    return () => { made.dispose(); setPreviews(null); };
  }, [open]);
  const entries = useMemo(() => libraryEntries(show).filter(e => mode !== 'mix' || forDecks(e)), [show, mode === 'mix']);
  // "Undo brings it back" is said until it has.
  useEffect(() => {
    const gone = deleted;
    if (!gone || !(show.sources.some(s => s.id === gone.id) || show.videos.some(v => v.id === gone.id))) return;
    deleted = null;
    if (statusStore.get().warnings.some(w => w.id === 'library' && w.text === gone.text)) say(null);
  }, [show]);
  const listed = lookChip ? filterEntries(entries, lookChip, query) : [], instruments = instrumentEntries(listed, query);
  // A heading each for the show, the camera and the instruments; a list that is all one group needs none.
  const groups = [...listed.filter(e => e.chip !== 'presets').reduce((map, e) => map.set(e.group, [...map.get(e.group) ?? [], e]), new Map<string, LibraryEntry[]>())];
  const headed = groups.length + Number(instruments.length > 0) > 1;
  const aside = useRef<HTMLElement>(null);
  const list = `${mode}/${mode === 'live' && chip !== 'effects' ? 'looks' : chip}`;
  useKeptPlace(aside, list, open && !query.trim() && (chip !== 'effects' || !!rack));

  // The tile menu (the show's own looks and videos) and the one name being edited in place.
  const [menu, setMenu] = useState<{ x: number; y: number; entry: LibraryEntry } | null>(null);
  const menuFrom = useRef<HTMLElement | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  useEffect(() => { if (renaming && !entries.some(e => e.value === renaming)) setRenaming(null); }, [entries, renaming]);
  const openMenu = useCallback((entry: LibraryEntry, x: number, y: number, from: HTMLElement | null) => { menuFrom.current = from; setMenu({ x, y, entry }); }, []);
  // Opened from the keys, the focus goes back to the tile (unless Rename took it); opened by the pointer, it stays where the pointer put it.
  const closeMenu = useCallback(() => {
    const from = menuFrom.current;
    menuFrom.current = null;
    setMenu(null);
    if (from) requestAnimationFrame(() => { if (from.isConnected && (!document.activeElement || document.activeElement === document.body)) from.focus(); });
  }, []);
  const tileMenu = (entry: LibraryEntry): MenuEntry[] => {
    const video = entry.value.startsWith('video:');
    return [
      { kind: 'item', label: 'Rename', disabled: video, title: video ? 'Videos are renamed in Finder' : undefined, onSelect: () => setRenaming(entry.value) },
      { kind: 'item', label: 'Duplicate', disabled: video, title: video ? 'A video is one file' : undefined, onSelect: () => duplicateEntry(entry) },
      { kind: 'item', label: 'Delete', danger: true, onSelect: () => deleteEntry(entry) },
      { kind: 'separator' },
      { kind: 'item', label: 'Show where used', onSelect: () => revealEntry(entry) },
    ];
  };
  const renamed = (entry: LibraryEntry) => (name: string | null) => {
    const closes = name === null || renameEntry(entry, name);
    if (closes) setRenaming(null);
    return closes;
  };

  // The width follows the pointer on the page at once (the shell's --lib-w), and is remembered when it is let go.
  const drag = useRef<{ x: number; width: number; now: number } | null>(null);
  const live = (next: number) => {
    const clamped = Math.round(Math.min(maxWidth, Math.max(LIBRARY_WIDTH.min, next)));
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

  const tile = (entry: LibraryEntry, kind?: string) => <Tile key={entry.value} entry={entry} kind={kind} previews={previews} mode={mode} onOpen={onOpen}
    onMenu={openMenu} renaming={renaming === entry.value} onRenamed={renamed(entry)} />;
  const heading = (name: string, count: number) => headed && <h3 className="preset-group">{name}<span>{count}</span></h3>;
  const nextSize = LIBRARY_SIZES[(LIBRARY_SIZES.indexOf(size) + 1) % LIBRARY_SIZES.length];
  const empty = listed.length || !lookChip ? null
    : query.trim() ? 'Nothing matches.'
    : chip === 'show' ? (loaded ? create ? 'No looks yet. Press Add to show.' : 'No looks yet. Drag a preset onto a shape or a cell.' : null)
    : chip === 'media' ? 'No media yet.'
    : 'Nothing matches.';

  return <aside ref={aside} className="lib" aria-label="Library" data-shown={shown} data-size={size} data-workspace={mode} hidden={hidden}>
    {!shown ? <button type="button" className="lib-strip" title="Show library · L" onClick={onToggle}>Library</button> : <LibraryList value={list}>
      {mode === 'mix' && <MixTarget effects={chip === 'effects'} />}
      {(mode === 'map' || mode === 'perform') && <div className="lib-target" data-empty={!target} title={target?.name}>{target?.name ?? (mode === 'map' ? 'No shape selected' : 'No cell selected')}</div>}
      <div className="lib-head">
        <label className="lib-search"><Icon name="search" size={14} /><input type="search" aria-label="Search the library" placeholder={chip === 'effects' ? 'Search effects' : 'Search'} value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); }
            else if (e.key === 'Enter' && chip === 'effects' && query.trim()) { e.preventDefault(); aside.current?.querySelector<HTMLButtonElement>('.fx-add')?.click(); } }} /></label>
        <button type="button" className="lib-hide" aria-label={`Tile size: ${SIZE_NAMES[size]}`} title={`${SIZE_NAMES[size]} · click for ${SIZE_NAMES[nextSize].toLowerCase()}`} onClick={() => onSize(nextSize)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d={SIZE_ICONS[size]} /></svg></button>
        <button type="button" className="lib-hide" aria-label="Hide library" title="Hide library · L" onClick={onToggle}><Icon name="close" size={14} /></button>
      </div>
      <div className="lib-chips" ref={chipRow} onScroll={markMore} role="group" aria-label="Kinds">
        {[...(mode === 'live' ? LOOKS_CHIP : create ? CREATE_CHIPS : mode === 'mix' ? MIX_CHIPS : CHIPS), ...(effects ? [{ id: 'effects' as const, label: 'Effects' }] : [])].map(c => <button key={c.id} type="button" aria-pressed={isOn(c.id)} ref={el => { if (isOn(c.id)) el?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }} onClick={() => onChip(c.id)}>{c.label}</button>)}
      </div>
      {chip === 'effects' && effects ? <div key={list} className="lib-grid lib-effects"><EffectLibrary place={effects} query={query} previews={previews} /></div> : mode === 'live' ? <CameraLooks key={list} query={query} /> : create && !lookChip ? <div key={list} className={`lib-grid lib-create lib-${chip}`}>{chip === 'instruments' ? create.instruments : create.presets}</div> : <div key={list} className="lib-grid">
        {chip === 'media' && (mode === 'map' || mode === 'perform') && <button type="button" className="lib-video" title="Choose a video file for the chosen cell or shape" onClick={e => { if (e.detail <= 1) pick('video'); }}>Video</button>}
        {groups.map(([group, items]) => <section key={group} className="lib-group">{heading(group, items.length)}{items.map(entry => tile(entry))}</section>)}
        {instruments.length > 0 && <section className="lib-group">{heading('Instruments', instruments.length)}
          {instruments.map(({ kind, start, presets, found }) => <FoldEntry key={kind} id={kind} name={start.name} count={presets.length} found={found} head={tile(start, kind)}>{() => presets.map(entry => tile(entry))}</FoldEntry>)}</section>}
        {empty && <p className="lib-empty">{empty}</p>}
      </div>}
      <div className="lib-edge" role="separator" aria-orientation="vertical" aria-label="Library width" tabIndex={0}
        aria-valuemin={LIBRARY_WIDTH.min} aria-valuemax={maxWidth} aria-valuenow={width} title="Drag to change the library's width"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} />
      {menu && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={menu.entry.name} entries={tileMenu(menu.entry)} onClose={closeMenu} />}
    </LibraryList>}
  </aside>;
}
