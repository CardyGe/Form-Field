/** The hero of the Perform screen: one column per zone, one row per scene, with drag-to-place and a right-click menu. */
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import type { PerformView } from '../perform/service';
import { zonesSharingSource } from '../perform/grid-edit';
import { linkedZones } from '../perform/resolve';
import { ZONE_COUNT, type Blend, type Clip, type PerformanceSet, type Scene } from '../perform/types';
import type { ShowDocument } from '../map/show';
import { LIVE_SOURCE_ID, isVideoId, TEMPO_SYNC_BEATS } from '../map/show';
import MapMenu, { type MenuEntry } from './MapMenu';
import { carriesLook, LOOK_DRAG, useLookDrag } from '../looks/drag';
import { useStill } from './lookPreviews';
import { sharedBeyond } from '../looks/looks';

const CLIP_DRAG = 'application/x-formfield-clip';

export type CellState = 'empty' | 'idle' | 'playing' | 'queued';
export interface GridActions {
  dropLook: (row: number, zone: number, look: string) => void;
  linkClip: (row: number, zone: number, clipId: string) => void;
  clear: (row: number, zone: number) => void;
  duplicate: (row: number, zone: number) => void;
  /** Gives the clip its own copy of a look it shares, without opening Create. */
  makeUnique: (row: number, zone: number) => void;
  /** Points a video whose file has moved at its new place. */
  findFile: (videoId: string) => void;
  /** Opens the clip's look in Studio: a draft during a show. */
  editClip: (row: number, zone: number) => void;
  setBlend: (clipId: string, blend: Blend | null) => void;
  setBand: (clipId: string, band: Clip['audioBand']) => void;
  setTiming: (sourceId: string, beats: number | null) => void;
  addScene: () => void;
  removeScene: (row: number) => void;
  renameScene: (row: number, name: string) => void;
  setIncludeCeiling: (row: number, on: boolean) => void;
  /** When the scene moves on by itself, and where to. Null: it stays. */
  setMoveOn: (row: number, rule: Scene['follow']) => void;
  chooseZone: (zone: number, x: number, y: number) => void;
  /** During a show a click plays; with no show it selects the cell to fill. */
  clickCell: (row: number, zone: number) => void;
  clickScene: (row: number) => void;
  /** Right-click on an empty cell: choose a look for it. */
  fillCell: (row: number, zone: number) => void;
}

const BLENDS: { label: string; blend: Blend | null; ceiling?: boolean }[] = [
  { label: 'Default', blend: null }, { label: 'Cut', blend: { kind: 'cut', bars: 0 } },
  ...[.5, 1, 2, 4, 8].map(bars => ({ label: `Fade ${bars === .5 ? '½' : bars}`, blend: { kind: 'fade' as const, bars } })),
  { label: 'Dip 1', blend: { kind: 'dip', bars: 1 } },
  ...[8, 16, 32].map(bars => ({ label: `Dissolve ${bars}`, blend: { kind: 'dissolve' as const, bars }, ceiling: true })),
];
const BANDS: { label: string; band: Clip['audioBand'] }[] = [{ label: 'Bass', band: 'bass' }, { label: 'Mids', band: 'mid' }, { label: 'Highs', band: 'high' }, { label: 'Level', band: 'level' }];
const MOVE_BARS = [4, 8, 16, 32] as const;
const MOVE_TO = [{ to: 'next', label: 'Next scene' }, { to: 'previous', label: 'Previous scene' }, { to: 'first', label: 'First scene' }, { to: 'random', label: 'Random scene' }];
const sameBlend = (a: Blend | null, b: Blend | null) => a?.kind === b?.kind && a?.bars === b?.bars;

/**
 * The keys a clip menu uses itself (moving between its buttons, pressing one, closing it). Only these stop at the menu:
 * every other key goes on to the command list, so B blacks out with a menu open.
 */
const MENU_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab']);

/** A clip's look as a small still, from the show's own composition; videos and the camera have none. */
function ClipThumb({ show, sourceId, running }: { show: ShowDocument; sourceId: string; running: boolean }) {
  const source = show.sources.find(s => s.id === sourceId);
  const url = useStill(source ? `look:${source.id}:${source.revision}` : null, source?.project, !running);
  return <span className="pf-thumb" aria-hidden>{url && <img src={url} alt="" draggable={false} />}</span>;
}

function CellMenu({ x, y, clip, zone, set, show, actions, row, running, onClose }: { x: number; y: number; clip: Clip; zone: number; row: number; set: PerformanceSet; show: ShowDocument; actions: GridActions; running: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: x, top: y });
  // Once, when it opens: the show redraws this menu many times a second, and that must never pull focus back.
  useEffect(() => {
    const b = box.current?.getBoundingClientRect();
    if (b) setAt({ left: Math.max(8, Math.min(x, innerWidth - b.width - 8)), top: Math.max(8, Math.min(y, innerHeight - b.height - 8)) });
    box.current?.querySelector('button')?.focus();
  }, [x, y]);
  useEffect(() => {
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    addEventListener('pointerdown', outside, true); addEventListener('blur', onClose);
    return () => { removeEventListener('pointerdown', outside, true); removeEventListener('blur', onClose); };
  }, [onClose]);
  const timing = isVideoId(clip.sourceId) ? show.videos.find(v => v.id === clip.sourceId)?.tempoSync : show.sources.find(s => s.id === clip.sourceId)?.tempoSync;
  const sharedWith = zonesSharingSource(set, clip.sourceId).filter(z => z !== zone);
  const isLive = clip.sourceId === LIVE_SOURCE_ID, others = set.clips.filter(c => c.id !== clip.id);
  // Only one of the show's looks that another clip or a shape also plays can be made unique.
  const unique = !isLive && !isVideoId(clip.sourceId) && sharedBeyond(show, clip.sourceId, clip.id);
  const act = (fn: () => void) => { fn(); onClose(); };
  const chip = (label: string, on: boolean, fn: () => void) => <button key={label} type="button" role="menuitemradio" aria-checked={on} className={on ? 'on' : ''} onClick={() => act(fn)}>{label}</button>;
  return <div ref={box} className="pf-menu" role="menu" aria-label={`${clip.name} options`} style={at} onContextMenu={e => e.preventDefault()}
    onKeyDown={e => { if (MENU_KEYS.has(e.key)) e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
    <strong>{clip.name}</strong>
    {!isLive && !isVideoId(clip.sourceId) && <button type="button" role="menuitem" onClick={() => act(() => actions.editClip(row, zone))}>Edit</button>}
    {isVideoId(clip.sourceId) && <button type="button" role="menuitem" onClick={() => act(() => actions.findFile(clip.sourceId))}>Find…</button>}
    {!isLive && <button type="button" role="menuitem" onClick={() => act(() => actions.duplicate(row, zone))}>{isVideoId(clip.sourceId) ? 'Duplicate' : 'Duplicate and edit'}</button>}
    {unique && <button type="button" role="menuitem" disabled={running} title={running ? 'End the show to make this unique.' : 'Give this clip its own copy of the look'} onClick={() => act(() => actions.makeUnique(row, zone))}>Make unique</button>}
    <h4>Blend</h4><div className="pf-opts">{BLENDS.filter(b => !b.ceiling || zone === ZONE_COUNT - 1).map(b => chip(b.label, sameBlend(clip.blend, b.blend), () => actions.setBlend(clip.id, b.blend)))}</div>
    {!isLive && <><h4 title={sharedWith.length ? 'This look is shared, so a change of timing reaches every zone using it.' : undefined}>Timing{sharedWith.length > 0 && ` (also zone ${sharedWith.map(n => n + 1).join(', ')})`}</h4><div className="pf-opts">{chip('Free', !timing, () => actions.setTiming(clip.sourceId, null))}{TEMPO_SYNC_BEATS.map(n => chip(`${n} beat${n === 1 ? '' : 's'}`, timing === n, () => actions.setTiming(clip.sourceId, n)))}</div></>}
    <h4>Audio band</h4><div className="pf-opts">{BANDS.map(b => chip(b.label, clip.audioBand === b.band, () => actions.setBand(clip.id, b.band)))}</div>
    {others.length > 0 && <><h4>Link to</h4><div className="pf-opts">{others.slice(0, 12).map(c => <button key={c.id} type="button" role="menuitem" onClick={() => act(() => actions.linkClip(row, zone, c.id))}>{c.name}</button>)}</div></>}
    <button type="button" role="menuitem" className="danger" onClick={() => act(() => actions.clear(row, zone))}>Clear</button>
  </div>;
}

export default function PerformGrid({ set, show, view, faults, selected, actions }: { set: PerformanceSet; show: ShowDocument; view: PerformView; /** Why the wall cannot play a source, by id. */ faults: ReadonlyMap<string, string>; selected: { row: number; zone: number } | null; actions: GridActions }) {
  const [menu, setMenu] = useState<{ x: number; y: number; row: number; zone: number } | null>(null);
  const [sceneMenu, setSceneMenu] = useState<{ x: number; y: number; row: number } | null>(null);
  const [moveMenu, setMoveMenu] = useState<{ x: number; y: number; row: number } | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // A look on its way from the library lights every cell it can land on (none during a show: cells refuse drops then).
  const lookDrag = useLookDrag() && !view.running;
  useEffect(() => { if (!lookDrag) setOver(null); }, [lookDrag]);
  const closeMenu = useCallback(() => setMenu(null), []), closeSceneMenu = useCallback(() => setSceneMenu(null), []), closeMoveMenu = useCallback(() => setMoveMenu(null), []);
  const rowsBox = useRef<HTMLDivElement>(null), wheeled = useRef(-Infinity);
  // The row about to land, or else the one playing, stays in view. A deliberate scroll is left alone for a moment.
  const pinned = view.running ? view.launcher.queue.find(l => l.sceneIndex !== null)?.sceneIndex ?? (view.launcher.sceneIndex >= 0 ? view.launcher.sceneIndex : null) : null;
  useEffect(() => {
    const box = rowsBox.current, row = pinned === null ? null : box?.querySelector<HTMLElement>(`[data-row="${pinned}"]`);
    if (!box || !row || performance.now() - wheeled.current < 2000) return;
    const b = box.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  });
  const { launcher, running } = view;
  const clipOf = (id: string | null) => id === null ? undefined : set.clips.find(c => c.id === id);
  const queued = new Map(launcher.queue.flatMap(l => l.changes.map(c => [c.zone, c.clipId] as const)));
  const queuedRow = launcher.queue.find(l => l.sceneIndex !== null)?.sceneIndex ?? null;
  const pictures = launcher.playing.map((id, i) => ({ shapeIds: [] as string[], sourceId: clipOf(id)?.sourceId ?? null, launched: launcher.launched[i] }));
  const linked = linkedZones(pictures);
  /** A clip can sit on several rows: the mark goes on the row that launched it, or else its first. */
  const markRow = (zone: number, clipId: string | null, prefer: number | null) => {
    if (clipId === null) return -1;
    if (prefer !== null && set.scenes[prefer]?.cells[zone] === clipId) return prefer;
    return set.scenes.findIndex(s => s.cells[zone] === clipId);
  };
  const stateOf = (row: number, zone: number, clipId: string | null): CellState => {
    if (clipId === null) return 'empty';
    if (running && queued.has(zone) && queued.get(zone) === clipId && markRow(zone, clipId, queuedRow) === row) return 'queued';
    if (running && launcher.launched[zone] && launcher.playing[zone] === clipId && markRow(zone, clipId, launcher.sceneIndex) === row) return 'playing';
    return 'idle';
  };
  const readiness = (clip: Clip, state: CellState) => {
    const fault = faults.get(clip.sourceId);
    if (fault) return { tone: 'red', text: fault };
    if (!running || state === 'playing') return null;
    if (view.stuck.includes(clip.sourceId)) return { tone: 'red', text: 'Too heavy' };
    if (view.waiting.includes(clip.sourceId)) return { tone: 'amber', text: 'Loading' };
    if (view.armed.includes(clip.sourceId)) return { tone: 'green', text: 'Ready' };
    return null;
  };
  /** Over a cell, or over its name inside it: the cell stays the one under the pointer. A look lands only while the library's drag lights the cells. */
  const dragOver = (e: DragEvent, key: string) => { if (running || (carriesLook(e) && !lookDrag)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(key); };
  const drop = (e: DragEvent, row: number, zone: number) => {
    e.preventDefault(); setOver(null);
    const clipId = e.dataTransfer.getData(CLIP_DRAG), look = e.dataTransfer.getData(LOOK_DRAG);
    if (clipId) actions.linkClip(row, zone, clipId); else if (look && lookDrag) actions.dropLook(row, zone, look);
  };
  /** The rule can also name one scene, which only a set made elsewhere does: it is shown and kept. */
  const moveTargets = (rule: Scene['follow']) => {
    const named = MOVE_TO.some(m => m.to === rule?.to) ? undefined : set.scenes.find(s => s.id === rule?.to);
    return named ? [...MOVE_TO, { to: named.id, label: named.name }] : MOVE_TO;
  };
  const moveOnEntries = (row: number): MenuEntry[] => {
    const rule = set.scenes[row]?.follow ?? null;
    return [
      { kind: 'item', label: 'Off', checked: !rule, onSelect: () => actions.setMoveOn(row, null) },
      { kind: 'separator' },
      ...MOVE_BARS.map((afterBars): MenuEntry => ({ kind: 'item', label: `After ${afterBars} bars`, checked: rule?.afterBars === afterBars, onSelect: () => actions.setMoveOn(row, { to: 'next', ...rule, afterBars }) })),
      { kind: 'separator' },
      ...moveTargets(rule).map(({ to, label }): MenuEntry => ({ kind: 'item', label, checked: rule?.to === to, onSelect: () => actions.setMoveOn(row, { afterBars: 8, ...rule, to }) })),
    ];
  };
  const moveOnText = (rule: NonNullable<Scene['follow']>) => `After ${rule.afterBars} bars: ${moveTargets(rule).find(m => m.to === rule.to)?.label ?? 'nowhere'}`;
  const sceneEntries = (row: number): MenuEntry[] => {
    const scene: Scene | undefined = set.scenes[row];
    if (!scene) return [];
    return [
      { kind: 'item', label: 'Rename', onSelect: () => setRenaming(row) },
      { kind: 'item', label: 'Include ceiling', checked: scene.includeProtected, onSelect: () => actions.setIncludeCeiling(row, !scene.includeProtected) },
      { kind: 'item', label: 'Move on…', onSelect: () => setMoveMenu(sceneMenu) },
      { kind: 'separator' },
      { kind: 'item', label: running ? 'Delete (after End show)' : 'Delete scene', danger: true, disabled: running, onSelect: () => actions.removeScene(row) },
    ];
  };
  const linkedWith = (zone: number) => { const id = pictures[zone].sourceId; return id ? (linked.get(id) ?? []).filter(z => z !== zone) : []; };
  /** Where a zone plays: the Map group or shape it is tied to. */
  const placeOf = (z: PerformanceSet['zones'][number]) => {
    if (!z.target) return 'No place';
    const name = z.target.kind === 'group' ? show.groups.find(g => g.id === z.target!.id)?.name : show.shapes.find(sh => sh.id === z.target!.id)?.name;
    return name ?? 'Place missing';
  };
  return <div className="pf-grid" role="group" aria-label="Clips" data-running={running}>
    <div className="pf-row pf-head">
      {set.zones.map((z, i) => {
        const shared = linkedWith(i);
        return <button key={z.id} type="button" className={`pf-zone ${z.target ? '' : 'unset'} ${launcher.playing[i] ? 'live' : ''}`} aria-label={`Choose the place for zone ${i + 1}`}
          title={z.target ? `${z.name}: click to choose another place` : 'Click to choose a Map group or shape'} onClick={e => actions.chooseZone(i, e.clientX, e.clientY)}>
          <b>{i + 1}</b><span className="pf-zone-name">{z.name}</span><small>{placeOf(z) === z.name ? '' : placeOf(z)}</small>{shared.length > 0 && <em title={`Shares one picture with zone ${shared.map(n => n + 1).join(', ')}`}>⇄ {shared.map(n => n + 1).join(' ')}</em>}
        </button>;
      })}
      <div className="pf-zone pf-scenes-head">Scenes{set.scenes.length > 0 && <button type="button" className="pf-add" aria-label="Add scene" title={running ? 'End the show to add a scene' : 'Add a scene'} aria-disabled={running} disabled={set.scenes.length >= 16} onClick={actions.addScene}>+ Scene</button>}</div>
    </div>
    <div className="pf-rows" ref={rowsBox} data-density={set.scenes.length <= 4 ? 'large' : set.scenes.length <= 8 ? 'medium' : 'compact'} onWheel={() => { wheeled.current = performance.now(); }}>
      {set.scenes.map((scene, row) => <div className={`pf-row ${launcher.sceneIndex === row ? 'current' : ''}`} data-row={row} key={scene.id}>
        {scene.cells.map((clipId, zone) => {
          const clip = clipOf(clipId), state = stateOf(row, zone, clipId), ready = clip ? readiness(clip, state) : null, key = `${row}-${zone}`;
          return <button key={zone} type="button" data-cell={key} data-filled={clip ? 'true' : 'false'} data-state={state} draggable={!!clip && !running}
            aria-label={`${scene.name}, ${set.zones[zone].name}: ${clip ? `${clip.name}${state === 'playing' ? ', playing' : state === 'queued' ? ', queued' : ''}${faults.has(clip.sourceId) ? `, ${faults.get(clip.sourceId)}` : ''}` : 'empty'}`}
            className={`pf-cell ${state} ${selected?.row === row && selected.zone === zone ? 'selected' : ''} ${lookDrag ? `drop-ok ${over === key ? 'drop-over' : ''}` : over === key ? 'over' : ''}`}
            onPointerDown={e => { if (running && e.button === 0 && !e.ctrlKey) actions.clickCell(row, zone); }}
            onClick={e => { if (!running || e.detail === 0) actions.clickCell(row, zone); }}
            onContextMenu={e => { e.preventDefault(); if (clip) setMenu({ x: e.clientX, y: e.clientY, row, zone }); else actions.fillCell(row, zone); }}
            onDragStart={e => { if (clip && !running) { e.dataTransfer.setData(CLIP_DRAG, clip.id); e.dataTransfer.effectAllowed = 'copy'; } }}
            onDragEnter={e => dragOver(e, key)} onDragOver={e => dragOver(e, key)} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(o => o === key ? null : o); }} onDrop={e => { if (!running) drop(e, row, zone); }}>
            {clip ? <>
              <ClipThumb show={show} sourceId={clip.sourceId} running={running} />
              <span className="pf-mark" aria-hidden>{state === 'playing' ? 'ON' : state === 'queued' ? 'NEXT' : ''}</span>
              <span className="pf-clip-name">{clip.name}</span>
              {ready && <span className={`pf-ready ${ready.tone}`}><i />{ready.tone === 'green' ? '' : ready.text}</span>}
            </> : <span className="pf-empty" aria-hidden>+</span>}
          </button>;
        })}
        {renaming === row
          ? <input autoFocus className="pf-scene-name" aria-label="Scene name" defaultValue={scene.name} maxLength={40}
              onBlur={e => { setRenaming(null); const name = e.target.value.trim(); if (name && name !== scene.name) actions.renameScene(row, name); }}
              onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }} />
          : <button type="button" className={`pf-scene ${launcher.sceneIndex === row ? 'playing' : ''} ${queuedRow === row ? 'queued' : ''}`} title={running ? 'Click to launch this scene on the next boundary · right-click for options' : 'Right-click to rename, include the ceiling, or delete'}
              onPointerDown={e => { if (running && e.button === 0 && !e.ctrlKey) actions.clickScene(row); }}
              onClick={e => { if (e.detail === 0) actions.clickScene(row); }}
              onContextMenu={e => { e.preventDefault(); setSceneMenu({ x: e.clientX, y: e.clientY, row }); }} onDoubleClick={() => { if (!running) setRenaming(row); }}>
              <span className="pf-tri" aria-hidden /><span className="pf-sname"><span className="pf-n" aria-hidden>{row + 1}</span>{scene.name}{scene.includeProtected && <small> +ceiling</small>}{scene.follow && <small className="pf-moves" role="img" aria-label={moveOnText(scene.follow)} title={moveOnText(scene.follow)}> →{scene.follow.afterBars}</small>}</span>
              <span className="pf-mark" aria-hidden>{queuedRow === row ? 'NEXT' : launcher.sceneIndex === row ? 'ON' : ''}</span>
            </button>}
      </div>)}
      {set.scenes.length === 0 && <div className="pf-empty-note"><p>No scenes yet.</p><button type="button" className="primary-button" aria-label="Add scene" aria-disabled={running} onClick={actions.addScene}>+ Scene</button></div>}
    </div>
    {menu && clipOf(set.scenes[menu.row]?.cells[menu.zone] ?? null) && <CellMenu {...menu} clip={clipOf(set.scenes[menu.row].cells[menu.zone])!} set={set} show={show} actions={actions} running={running} onClose={closeMenu} />}
    {sceneMenu && <MapMenu x={sceneMenu.x} y={sceneMenu.y} label="Scene" entries={sceneEntries(sceneMenu.row)} onClose={closeSceneMenu} />}
    {moveMenu && <MapMenu x={moveMenu.x} y={moveMenu.y} label="Move on" entries={moveOnEntries(moveMenu.row)} onClose={closeMoveMenu} />}
  </div>;
}
