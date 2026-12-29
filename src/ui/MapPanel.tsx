import { FlashGuardButton } from './FlashGuardButton';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent } from 'react';
import { mapGuardStatus, underOutputGuard } from '../meridian/wall-guard';
import { showGuardPolicy } from '../map/messages';
import { soloIds, useMap, showReacts, type MapTool } from './useMap';
import { onReveal } from '../looks/reveal';
import { useClickAway } from './click-away';
import MapMenu, { type MenuEntry } from './MapMenu';
import MapShapeList from './MapShapeList';
import MapIcon from './mapIcons';
import { Icon } from './LayerControls';
import MapRack, { canGrid } from './MapRack';
import MapSoundStrip from './MapSoundStrip';
import { mapActions, newId, newSourceId } from './mapActions';
import { paint, ringPx, shownOnWall, traceRing } from '../map/draw';
import { applyEdit, attemptEdit } from '../map/editor';
import { stageFromPointer, stagePixelsPerScreenPixel } from '../map/geometry';
import { useCommands, useContextKeys } from '../commands/CommandProvider';
import { mapCommands, sceneNumber, type MapKeyApi } from '../commands/map-commands';
import { hitShape, isCurved } from '../map/outline';
import { RELEASE_PX, SNAP_PX, snapPoint, type Snapped } from '../map/snap';
import { FIT, panBy, zoomAbout, zoomToBox, ZOOM_STEP, type Fitted, type View } from '../map/viewport';
import { dragEdit, dragReadout, MIN_DRAG_PX, UNSNAPPED, type Drag } from '../map/stageDrag';
import { BOX_OUTSET_PX, GRAB_PX, TURN_PX, boxHandles, crossedThreshold, grabOffset, marqueeSelect, pick, pickable, samePick, selectionBox, type Picked } from '../map/gestures';
import { EditGrouper } from '../map/undo-group';
import { hoverCursor } from '../map/hover';
import { drawHover } from './mapHover';
import { onHighlight } from './mapHighlight';
import { ownCornersPinnable } from '../map/placement';
import { LIVE_SOURCE_ID, playedBy, usesLive, MAX_NAME_LENGTH, STAGE_SIZE, isShapeLocked, isShapeShown, type CurvePoint, type Point, type ShowDocument } from '../map/show';
import { MapCompositor } from '../map/compositor';
import { useMorphogenMidimix } from './useMorphogenMidimix';
import type { MidimixStatus } from '../morphogen/midimix-mode';
import { useFlashGuardStatus } from './shell/StatusLine';
import { statusStore } from './shell/status-store';
import { carriesLook, dropRefusal, LOOK_DRAG, sayDrop, shapeForDrop, shapesTakingDrop, useLookDrag } from '../looks/drag';
import { libraryTarget, onLibraryPick, setLibraryTarget } from '../looks/target';
import { performService } from '../perform/service';

const REASONS: Record<string, string> = {
  crossing: 'Outline crosses itself', collapsed: 'Outline is too thin or flat', 'too-few': 'A shape needs at least three points',
  'too-many': 'Too many points (32 a shape, holes included)', outside: 'Points must stay on the stage', locked: 'That shape is locked',
  'hole-outside': 'A hole must sit inside its shape without touching its outline', 'holes-overlap': 'Holes cannot overlap',
  'too-many-holes': 'A shape can have at most 8 holes', 'too-many-groups': 'Too many groups', 'bad-grid': 'That grid size cannot be made',
  'not-four-corners': 'Only a shape with four corners, no curves and no holes can be made into a grid', blocker: 'A Blocker plays nothing',
  'bad-colour': 'That colour could not be used', 'bad-photo': 'That picture could not be used',
  'not-found': 'That shape is gone', 'too-many-shapes': 'Too many shapes', 'duplicate-id': 'That shape already exists',
  'name-too-long': `Names can be at most ${MAX_NAME_LENGTH} characters`,
  'too-many-sources': 'Too many instruments in this show',
  'nothing-to-vary': 'No shape in this group plays an effect to vary',
  'image-too-large': 'That picture is over 8 MB: save it smaller (a JPEG of the size the projector shows is plenty)',
  'images-over-budget': 'The show already holds 32 MB of pictures: use smaller ones, or fewer',
  'bad-image': 'That file could not be read as a PNG or JPEG picture',
  'too-many-videos': 'A show can hold 16 videos',
  'not-a-video': 'That is not a video file (MP4, MOV, M4V or WebM)', 'needs-source-id': 'That shape could not be copied',
  'unknown-preset': 'That look is not in the Library', 'bad-palette': 'That palette could not be used',
  'pin-folded': 'Those four corners fold over: the picture cannot be laid on them', 'pin-flat': 'Those four corners are too close to a line to carry a picture',
  'pin-own-corners': 'This shape pins by its own four corners: drag those', 'not-pinned': 'Choose Pin first', 'nothing-to-share': 'That shape plays no instrument to share',
  'corners-folded': 'The stage corners would fold over', 'corners-outside': 'Stage corners can go at most half a stage past the edge',
  'too-many-layers': 'A shape\'s composition can have at most four layers', 'bad-composition': 'That composition could not be read',
};
const COLOURS = ['#ff3b30', '#34c759', '#0a84ff', '#ffcc00', '#bf5af2', '#ff9f0a'];
const REACH_PX = 10;         // the Pen's close-on-first-point radius (pixels on screen); GRAB_PX is the grab radius, SNAP_PX the snapping reach
const HANDLE_SIZE_PX = 12;   // point handle size (pixels on screen)
const PHOTO_SIZE = { width: STAGE_SIZE.width, height: STAGE_SIZE.height };
const TOOLS: { tool: MapTool; label: string; key: string; title: string }[] = [
  { tool: 'select', label: 'Select', key: 'V', title: 'Pick, move, scale and turn shapes; drag points and curve handles' },
  { tool: 'rectangle', label: 'Rectangle', key: 'R', title: 'Drag on the stage to draw a rectangle (Shift: square)' },
  { tool: 'triangle', label: 'Triangle', key: 'T', title: 'Drag on the stage to draw a triangle' },
  { tool: 'ellipse', label: 'Ellipse', key: 'E', title: 'Drag on the stage to draw an ellipse (Shift: circle)' },
  { tool: 'pen', label: 'Pen', key: 'P', title: 'Click for a corner, click and drag for a curve; Enter or click the first point to close' },
];

/** A Pen outline being drawn: its points so far, and the shape it will cut a hole in, if any. */
type Pen = { points: CurvePoint[]; hole: string | null };

const stagePx = (p: Point) => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });
const CORNER_PX = 16;        // stage-corner handle radius (pixels on screen)
/** Where the stage's corners go on the projector: the show's stage corners, or the stage's own. */
const stageCornerPoints = (show: { stageCorners: Point[] | null }): Point[] => show.stageCorners ?? [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
/** A corner past the stage's edge is shown, and grabbed, at the edge. */
/** A stage corner as shown: where it is, kept inside the stage area around the stage so it can always be grabbed. */
function visibleCorner(p: Point, stage: Element, area: Element): Point {
  const cr = stage.getBoundingClientRect(), ar = area.getBoundingClientRect();
  if (!cr.width || !cr.height) return p;
  const inset = CORNER_PX + 2;
  const x0 = (ar.left + inset - cr.left) / cr.width, x1 = (ar.right - inset - cr.left) / cr.width;
  const y0 = (ar.top + inset - cr.top) / cr.height, y1 = (ar.bottom - inset - cr.top) / cr.height;
  return { x: Math.min(x1, Math.max(x0, p.x)), y: Math.min(y1, Math.max(y0, p.y)) };
}
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Publishes `mapOnStage`: true while the stage has focus, or nothing does, as the keys that act only from the stage need. */
function MapStageFocus() {
  const onStage = (el: EventTarget | null) => !(el instanceof Element) || el === document.body || !!el.closest('.map-stage');
  const [stage, setStage] = useState(() => onStage(document.activeElement));
  useEffect(() => {
    const focusIn = (e: FocusEvent) => setStage(onStage(e.target));
    const focusOut = (e: FocusEvent) => setStage(onStage(e.relatedTarget));
    document.addEventListener('focusin', focusIn); document.addEventListener('focusout', focusOut);
    return () => { document.removeEventListener('focusin', focusIn); document.removeEventListener('focusout', focusOut); };
  }, []);
  useContextKeys({ mapOnStage: stage });
  return null;
}

/** The photo, decoded once per picture, and the rectangle it fills: as large as fits on the stage, centred. */
function usePhoto(data: string | null, onLoad: () => void) {
  return useMemo(() => {
    if (!data) return null;
    const image = new Image();
    image.onload = onLoad;
    image.src = data;
    return image;
  }, [data]);
}
const photoRect = (image: HTMLImageElement) => {
  const scale = Math.min(STAGE_SIZE.width / image.naturalWidth, STAGE_SIZE.height / image.naturalHeight);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  return { x: (STAGE_SIZE.width - w) / 2, y: (STAGE_SIZE.height - h) / 2, w, h };
};
/** A chosen picture, shrunk to fit the stage, as a JPEG data URL small enough to keep in the show. */
async function photoFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_SIZE.width / bitmap.width, PHOTO_SIZE.height / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length < 6 * 1024 * 1024) return data;
  }
  throw new Error('too large');
}

/** The Map screen. Its action row is the workspace toolbar under the app's one top bar. */
export default function MapPanel({ onError, onEditInStudio, onShowLibrary }: { onError: (message: string) => void; onEditInStudio?: (sourceId: string, shapeId: string) => void; /** Shows the library panel if it is collapsed. */ onShowLibrary?: () => void }) {
  const map = useMap(onError);
  const act = mapActions(map);
  // Show where used, from the library: the shapes that play the look are selected.
  const selectMany = useRef(map.selectMany);
  selectMany.current = map.selectMany;
  useEffect(() => onReveal(uses => { const ids = uses.filter(u => u.kind === 'shape').map(u => u.id); if (ids.length) selectMany.current(ids); }), []);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** A see-through layer over the whole stage area, for handles that sit outside the stage (box handles, stage corners). */
  const handles = useRef<HTMLCanvasElement>(null);

  const drag = useRef<Drag | null>(null);
  /** Where the pointer last was over the stage, while nothing is dragged. */
  const lastPointer = useRef<{ clientX: number; clientY: number; shift: boolean; alt: boolean } | null>(null);
  /** The stage area: the pointer's whole field, beside the stage too. */
  const area = useRef<HTMLElement>(null);
  // What moves with the pointer is drawn, never rendered: the stage reads it here at the next frame. While a drag is in
  // progress the stage and the wall show its preview (map.shownNow); the real show changes only on release.
  // refused: a drag position that would be refused, red on this screen only, while the wall keeps the last valid picture.
  // hovered: what a press would grab (Select tool only), lit before the press.
  const live = useRef<{ refused: { show: ShowDocument; ids: string[] } | null; hover: Point | null; hovered: Picked | null; marquee: { a: Point; b: Point } | null; snapped: Snapped }>(
    { refused: null, hover: null, hovered: null, marquee: null, snapped: UNSNAPPED }).current;
  const drawing = useRef<{ playing: boolean; frame: number; draw: (now: number) => void }>({ playing: false, frame: 0, draw: () => {} }).current;
  /** Draws the stage at the next frame, unless it is being drawn every frame already. */
  const requestDraw = () => { if (!drawing.playing) drawing.frame ||= requestAnimationFrame(now => { drawing.frame = 0; drawing.draw(now); }); };
  useEffect(() => () => { cancelAnimationFrame(drawing.frame); drawing.frame = 0; }, []);
  const show = (change: Partial<typeof live>) => { Object.assign(live, change); requestDraw(); };
  const [dragNote, setDragNote] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; shapeId: string | null } | null>(null);
  const [pen, setPenState] = useState<Pen | null>(null);
  const penRef = useRef<Pen | null>(null);
  const setPen = (next: Pen | null) => { penRef.current = next; setPenState(next); };
  const setHovered = (p: Picked | null) => { if (!samePick(live.hovered, p)) show({ hovered: p }); };
  const setCursor = (cursor: string) => { if (area.current) area.current.style.cursor = cursor; };
  // Shapes the layer list is pointing at, lit on the stage.
  const [rowHighlight, setRowHighlight] = useState<string[]>([]);
  useEffect(() => onHighlight(setRowHighlight), []);
  // A look on its way from the library: the stage is lit, and the shape it would land on is outlined in the accent.
  const lookDrag = useLookDrag();
  const [dropAt, setDropAt] = useState<string | null>(null);
  const dropShape = lookDrag ? dropAt : null;
  useEffect(() => { if (!lookDrag) setDropAt(null); }, [lookDrag]);
  // Stage corners: while on, the four corner handles are shown and the shape tools rest; the last one touched takes the arrow keys.
  // Linked shapes are one instrument: a change of look reaches them all, unless this is turned off.
  const [linkedChanges, setLinkedChanges] = useState(true), [listOpen, setListOpen] = useState(false);
  useClickAway(listOpen, '.map-shapes', () => setListOpen(false));
  const [cornersMode, setCornersMode] = useState(false);
  const [cornerIndex, setCornerIndex] = useState(0);
  useEffect(() => { setHovered(null); setCursor(hoverCursor(null, { tool: map.tool, alt: false, cornersMode })); }, [map.tool, cornersMode]);
  const [inspectorNote, setInspectorNote] = useState<string | null>(null);
  const [redrawTick, setRedrawTick] = useState(0);
  const redraw = useCallback(() => setRedrawTick(n => n + 1), []);
  useEffect(() => {
    window.addEventListener('resize', redraw);
    return () => window.removeEventListener('resize', redraw);
  }, [redraw]);
  const photo = usePhoto(map.show.photo?.data ?? null, redraw);
  const photoInput = useRef<HTMLInputElement>(null);

  // With the output closed, this screen plays the instruments itself, with the same compositor as the wall.
  const compositor = useRef<MapCompositor | null>(null);
  const pendingFadeRef = useRef<{ current: number | null } | null>(null);
  pendingFadeRef.current = map.pendingFade;
  // Signals reach this screen's compositor directly.
  map.onSignals.current = signals => compositor.current?.setSignals(signals);
  // Live's Clear and Capture empty room reach this screen's Live directly.
  // This screen's own Live, as the Live card's status line shows it while the output is closed.
  const [localLive, setLocalLive] = useState<{ running: boolean; state: string; midimix?: MidimixStatus | null } | null>(null);
  const [localVideos, setLocalVideos] = useState<Record<string, { state: string; playsAs: number | null }>>({});
  const [localLimiting, setLocalLimiting] = useState(false);
  const [localFailed, setLocalFailed] = useState(false);
  const [localReduced, setLocalReduced] = useState(false);
  const [localLiveLimiter, setLocalLiveLimiter] = useState<{ limiting: boolean; error: string | null } | null>(null);
  useEffect(() => {
    if (map.outputOpen) { setLocalLive(null); setLocalVideos({}); setLocalLimiting(false); setLocalFailed(false); setLocalReduced(false); setLocalLiveLimiter(null); return; }
    const timer = setInterval(() => {
      const next = compositor.current?.stats().live ?? null;
      setLocalLive(old => old?.running === next?.running && old?.state === next?.state && JSON.stringify(old?.midimix) === JSON.stringify(next?.midimix) ? old : next);
      const videos = compositor.current?.stats().videos ?? {};
      setLocalVideos(old => JSON.stringify(old) === JSON.stringify(videos) ? old : videos);
      setLocalLimiting(!!compositor.current?.stats().flashGuard?.limiting);
      setLocalFailed(!!compositor.current?.stats().flashGuard?.failed);
      setLocalReduced(!!compositor.current?.stats().meridianQuality?.reduced);
      const liveLimiter = compositor.current?.stats().live?.limiter ?? null;
      setLocalLiveLimiter(old => old?.limiting === liveLimiter?.limiting && old?.error === liveLimiter?.error ? old : liveLimiter);
    }, 500);
    return () => clearInterval(timer);
  }, [map.outputOpen]);
  map.onLiveAction.current = action => { if (action === 'performanceReset') compositor.current?.resetPerformance(); else if (action === 'clear') compositor.current?.liveClear(); else if (action === 'retry') compositor.current?.liveRetry(); else if (action === 'videoRetry') compositor.current?.videoRetry(); else compositor.current?.liveCaptureRoom(); };
  useEffect(() => {
    if (!canvas.current) return;
    // It draws on its own hidden canvas; this screen copies that picture and draws its marks over it.
    try { compositor.current = new MapCompositor(document.createElement('canvas')); } catch { compositor.current = null; }
    return () => { compositor.current?.dispose(); compositor.current = null; };
  }, []);
  const drawInputs = { cornersMode, cornerIndex, shownNow: map.shownNow, selectedId: map.selectedId, selectedIds: map.selectedIds, selectedIndex: map.selectedIndex, selectedRing: map.selectedRing, outputOpen: map.outputOpen, wallPicture: map.wallPicture,
    freeze: map.freeze, flashGuard: map.flashGuard, liveSettings: map.live, solo: map.solo, rowHighlight, photo: map.photoShown && map.show.photo && photo?.complete ? { image: photo, opacity: map.show.photo.opacity } : null, tool: map.tool, dropShape };
  const inputs = useRef(drawInputs);
  inputs.current = drawInputs;
  const playedShow = useRef<ShowDocument | null>(null);
  // This screen's view of the stage: the stage canvas is moved and scaled in place, so everything that asks where it is
  // (the pointer, the marks, a drop) follows. The projector never moves.
  const view = useRef<View>(FIT), percent = useRef<HTMLSpanElement>(null);
  // From the drawn rectangles, less the view: offsetLeft and the like are whole pixels, and the point under the pointer would drift.
  const fitted = (): Fitted => {
    const c = canvas.current!.getBoundingClientRect(), a = area.current!.getBoundingClientRect(), v = view.current;
    return { left: c.left - a.left - v.x, top: c.top - a.top - v.y, width: c.width / v.scale, height: c.height / v.scale, areaWidth: a.width, areaHeight: a.height };
  };
  const setView = (next: View) => {
    if (!canvas.current) return;
    view.current = next;
    canvas.current.style.transform = next === FIT ? '' : `translate(${next.x}px, ${next.y}px) scale(${next.scale})`;
    if (percent.current) percent.current.textContent = `${Math.round(next.scale * 100)} %`;
    requestDraw();
    if (lastPointer.current) refreshHover(lastPointer.current);
  };
  /** Zoomed about the pointer, or about the middle of the stage area. */
  const zoomBy = (factor: number, at?: { clientX: number; clientY: number }) => {
    const f = fitted(), r = area.current!.getBoundingClientRect();
    setView(zoomAbout(view.current, factor, at ? { x: at.clientX - r.left, y: at.clientY - r.top } : { x: f.areaWidth / 2, y: f.areaHeight / 2 }, f));
  };
  map.onOpened.current = () => setView(FIT);
  // Two fingers (or the wheel) pan; a pinch, or the wheel with ⌘, zooms about the pointer. Not React's onWheel, which cannot keep the page from taking it.
  const onWheel = useRef((_e: WheelEvent) => {});
  onWheel.current = e => {
    e.preventDefault();
    const by = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-Math.max(-25, Math.min(25, e.deltaY * by)) * .01), e);
    else setView(panBy(view.current, -e.deltaX * by, -e.deltaY * by, fitted()));
  };
  useEffect(() => {
    const wheel = (e: WheelEvent) => onWheel.current(e), stage = area.current;
    stage?.addEventListener('wheel', wheel, { passive: false });
    return () => stage?.removeEventListener('wheel', wheel);
  }, []);
  /** The drag's numbers beside the pointer, kept inside the stage area; '' hides them. */
  const readout = useRef<HTMLOutputElement>(null);
  const setReadout = (text: string, at?: { clientX: number; clientY: number }) => {
    const el = readout.current;
    if (!el) return;
    el.textContent = text; el.hidden = !text;
    if (!text || !at || !area.current) return;
    const r = area.current.getBoundingClientRect(), x = at.clientX - r.left, y = at.clientY - r.top;
    el.style.transform = `translate(${x + 16 + el.offsetWidth > r.width ? x - 12 - el.offsetWidth : x + 16}px, ${y + 20 + el.offsetHeight > r.height ? y - 12 - el.offsetHeight : y + 20}px)`;
  };
  const screenScale = () => stagePixelsPerScreenPixel(canvas.current?.getBoundingClientRect().width ?? 0);

  const drawStage = useCallback((now: number) => {
    let ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const { shownNow, ...rest } = inputs.current, shown = shownNow();
    const d = { ...rest, ...live, pen: penRef.current, soloed: soloIds(shown, rest.solo) };
    // With the output open, the wall's own picture is drawn behind the outlines, so this screen shows what the projector
    // really has; the outlines are drawn here at once, so dragging feels instant while the picture follows a moment later.
    const background = d.outputOpen ? d.wallPicture.current ?? undefined : undefined;
    const picture = d.refused?.show ?? shown;
    const options = { blackout: false, testGrid: false, identifyId: null, crosshair: null, selectedId: d.selectedId, selectedIndex: null,
      outlinesOnly: !!background, invalidIds: d.refused ? d.refused.ids : [], solo: d.soloed, operator: true, flashGuard: d.flashGuard };
    // With the output closed this screen draws the stage as the wall would (placement, pins, look), instruments or not.
    const local = compositor.current && !d.outputOpen && !compositor.current.stats().contextLost ? compositor.current : null;
    if (local) {
      if (playedShow.current !== picture) {
        // A scene switch crossfades over its fade time here as on the wall.
        local.setShow(picture, new Map(picture.sources.filter(s => playedBy(picture, s.id)).map(s => [s.id, s.project])), pendingFadeRef.current?.current ?? undefined);
        if (pendingFadeRef.current) pendingFadeRef.current.current = null;
        playedShow.current = picture;
      }
      local.setOptions(options);
      local.setFrozen(d.freeze);
      local.setLive(d.liveSettings);
      // This screen draws its marks over the stage, so the stage is drawn again under them every time.
      local.invalidate();
      local.frame(now);
      ctx.drawImage(local.canvas, 0, 0, STAGE_SIZE.width, STAGE_SIZE.height);
    } else {
      // Not playing here (the wall plays them, or nothing does): the instruments here give their graphics contexts back.
      if (playedShow.current && compositor.current) { compositor.current.setShow({ shapes: [], sources: [], groups: [] }, new Map()); playedShow.current = null; }
      paint(ctx, picture, options, background);
    }
    const k = screenScale();
    // The photo: over the picture at its own opacity, with every outline drawn again on top so it can be traced.
    if (d.photo) {
      const r = photoRect(d.photo.image);
      ctx.save(); ctx.globalAlpha = d.photo.opacity; ctx.drawImage(d.photo.image, r.x, r.y, r.w, r.h); ctx.restore();
      for (const s of picture.shapes) {
        if (!shownOnWall(picture, s, d.soloed)) continue;
        ctx.beginPath(); for (const ring of [s.points, ...s.holes]) traceRing(ctx, ringPx(ring));
        ctx.strokeStyle = s.blocker ? '#808080' : s.colour; ctx.lineWidth = 2 * k; ctx.stroke();
      }
    }
    // Marks are drawn on the layer over the whole stage area, in stage pixels: some sit outside the stage, and they stay
    // sharp, and one size, however far the stage is zoomed.
    const o = handles.current, area = o?.parentElement, c = canvas.current;
    ctx = o?.getContext('2d');
    if (!o || !area || !c || !ctx) return;
    {
      const ar = area.getBoundingClientRect(), cr = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const w = Math.round(ar.width * dpr), h = Math.round(ar.height * dpr);
      if (o.width !== w || o.height !== h) { o.width = w; o.height = h; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const toArea = cr.width > 0 ? cr.width / STAGE_SIZE.width * dpr : 1;
      ctx.setTransform(toArea, 0, 0, toArea, (cr.left - ar.left) * dpr, (cr.top - ar.top) * dpr);
    }
    // Every selected shape is outlined; the first one's points (holes included) get handles.
    // A refused outline keeps its red: no selection outline is drawn over it.
    for (const s of picture.shapes) {
      if (!d.selectedIds.includes(s.id) || !isShapeShown(picture, s) || d.refused?.ids.includes(s.id)) continue;
      ctx.beginPath(); for (const ring of [s.points, ...s.holes]) traceRing(ctx, ringPx(ring));
      ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 2 * k; ctx.stroke();
    }
    const target = d.dropShape ? picture.shapes.find(s => s.id === d.dropShape) : undefined;
    if (target && canvas.current) {
      ctx.beginPath(); for (const ring of [target.points, ...target.holes]) traceRing(ctx, ringPx(ring));
      ctx.strokeStyle = getComputedStyle(canvas.current).getPropertyValue('--ff-accent').trim() || '#ffffff'; ctx.lineWidth = 3 * k; ctx.stroke();
    }
    const selected = picture.shapes.find(s => s.id === d.selectedId);
    const handle = HANDLE_SIZE_PX * k;
    if (selected && d.selectedIds.length === 1) {
      [selected.points, ...selected.holes].forEach((ring, r) => ring.forEach((point, i) => {
        const c = stagePx(point), chosen = r - 1 === d.selectedRing && i === d.selectedIndex;
        // The chosen point's curve handles: a line out to each, ending in a dot.
        if (chosen) for (const h of [point.in, point.out]) if (h) {
          const e = stagePx({ x: point.x + h.x, y: point.y + h.y });
          ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
          ctx.fillStyle = '#ffd400'; ctx.beginPath(); ctx.arc(e.x, e.y, handle / 2.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = chosen ? '#ffd400' : '#ffffff';
        ctx.strokeStyle = '#000000'; ctx.lineWidth = 2 * k;
        // A curve point is round, a corner square, so the two can be told apart at a glance.
        ctx.beginPath();
        if (isCurved(point)) ctx.arc(c.x, c.y, handle / 2, 0, Math.PI * 2); else ctx.rect(c.x - handle / 2, c.y - handle / 2, handle, handle);
        ctx.fill(); ctx.stroke();
      }));
    }
    // The Pen outline so far, with a line to the pointer; the first point is ringed, since clicking it closes the shape.
    if (d.pen && d.pen.points.length) {
      const pts = ringPx(d.pen.points);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (a.out || b.in) ctx.bezierCurveTo(a.x + (a.out?.x ?? 0), a.y + (a.out?.y ?? 0), b.x + (b.in?.x ?? 0), b.y + (b.in?.y ?? 0), b.x, b.y); else ctx.lineTo(b.x, b.y);
      }
      if (d.hover) { const h = stagePx(d.hover); ctx.lineTo(h.x, h.y); }
      ctx.strokeStyle = '#00e0ff'; ctx.lineWidth = 2 * k; ctx.stroke();
      pts.forEach((p, i) => { ctx.fillStyle = i === 0 ? '#00e0ff' : '#ffffff'; ctx.fillRect(p.x - handle / 2, p.y - handle / 2, handle, handle); });
      ctx.strokeStyle = '#00e0ff'; ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, REACH_PX * k, 0, Math.PI * 2); ctx.stroke();
    }
    // A pinned shape's own pin handles: diamonds joined by a dashed line.
    if (selected && d.selectedIds.length === 1 && selected.placement.kind === 'pin' && selected.placement.pin && !ownCornersPinnable(selected)) {
      const pin = selected.placement.pin.map(stagePx);
      ctx.save(); ctx.setLineDash([8 * k, 6 * k]); ctx.strokeStyle = '#ff7ad9'; ctx.lineWidth = 1.5 * k;
      ctx.beginPath(); pin.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.stroke(); ctx.restore();
      for (const q of pin) {
        ctx.beginPath(); ctx.moveTo(q.x, q.y - handle * .7); ctx.lineTo(q.x + handle * .7, q.y); ctx.lineTo(q.x, q.y + handle * .7); ctx.lineTo(q.x - handle * .7, q.y); ctx.closePath();
        ctx.fillStyle = '#ff7ad9'; ctx.fill(); ctx.strokeStyle = '#000000'; ctx.lineWidth = 2 * k; ctx.stroke();
      }
    }
    if (d.marquee) {
      const a = stagePx(d.marquee.a), b = stagePx(d.marquee.b);
      ctx.save(); ctx.setLineDash([6 * k, 4 * k]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1 * k; ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.restore();
    }
    // What a drag snapped to: a ring on a corner or side, a line through whatever lined up.
    if (d.snapped.target && (d.snapped.target.kind === 'point' || d.snapped.target.kind === 'side')) {
      const c = stagePx(d.snapped.target.at);
      ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(c.x, c.y, 7 * k, 0, Math.PI * 2); ctx.stroke();
    }
    for (const g of d.snapped.guides) {
      const a = stagePx(g.axis === 'x' ? { x: g.at, y: g.from } : { x: g.from, y: g.at }), b = stagePx(g.axis === 'x' ? { x: g.at, y: g.to } : { x: g.to, y: g.at });
      ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // The scale-and-turn box around the selection.
    const editable = d.tool === 'select' && d.selectedIds.length > 0 && picture.shapes.filter(s => d.selectedIds.includes(s.id)).every(s => isShapeShown(picture, s) && !isShapeLocked(picture, s));
    const box = editable ? selectionBox(picture, d.selectedIds) : null;
    if (box && !d.cornersMode) {
      const h = boxHandles(box, { outsetPx: BOX_OUTSET_PX * k, turnPx: TURN_PX * k });
      ctx.save(); ctx.setLineDash([6 * k, 4 * k]); ctx.strokeStyle = 'rgba(255,212,0,0.7)'; ctx.lineWidth = 1 * k;
      ctx.strokeRect(h.nw.x, h.nw.y, h.se.x - h.nw.x, h.se.y - h.nw.y); ctx.restore();
      ctx.strokeStyle = 'rgba(255,212,0,0.7)'; ctx.beginPath(); ctx.moveTo(h.turn.x, h.nw.y); ctx.lineTo(h.turn.x, h.turn.y); ctx.stroke();
      for (const name of ['nw', 'ne', 'se', 'sw'] as const) { ctx.fillStyle = '#ffd400'; ctx.fillRect(h[name].x - handle / 2.5, h[name].y - handle / 2.5, handle / 1.25, handle / 1.25); }
      ctx.beginPath(); ctx.arc(h.turn.x, h.turn.y, handle / 2, 0, Math.PI * 2); ctx.fillStyle = '#ffd400'; ctx.fill();
    }
    const boxPoint = d.hovered?.kind === 'box' && box ? boxHandles(box, { outsetPx: BOX_OUTSET_PX * k, turnPx: TURN_PX * k })[d.hovered.handle] : null;
    drawHover(ctx, d.hovered, picture, k, handle, boxPoint);
    for (const shapeId of d.rowHighlight) if (!(d.hovered && 'shapeId' in d.hovered && d.hovered.shapeId === shapeId)) drawHover(ctx, { kind: 'shape', shapeId }, picture, k, handle, null);
    // Stage corners: where the stage's corners go on the projector, numbered, joined by a dashed line.
    if (d.cornersMode) {
      const corners = stageCornerPoints(picture).map(p => visibleCorner(p, c, area)).map(stagePx);
      ctx.save(); ctx.setLineDash([10 * k, 6 * k]); ctx.strokeStyle = '#00e0ff'; ctx.lineWidth = 2 * k;
      ctx.beginPath(); corners.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.stroke(); ctx.restore();
      corners.forEach((q, i) => {
        ctx.beginPath(); ctx.arc(q.x, q.y, CORNER_PX * k, 0, Math.PI * 2);
        ctx.fillStyle = i === d.cornerIndex ? '#00e0ff' : 'rgba(0,224,255,0.35)'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * k; ctx.stroke();
        ctx.fillStyle = i === d.cornerIndex ? '#000000' : '#ffffff'; ctx.font = `600 ${14 * k}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), q.x, q.y);
      });
    }
  }, []);
  drawing.draw = drawStage;
  map.onWallPicture.current = requestDraw;
  useEffect(() => { drawStage(performance.now()); }, [cornersMode, cornerIndex, map.show, map.selectedIds, map.selectedIndex, map.selectedRing, map.outputOpen, map.hasWallPicture, redrawTick, pen, rowHighlight, map.soloed.join(), map.photoShown, map.tool, dropShape, drawStage]);
  // Instruments move, so while they play here the stage is drawn every frame.
  const playsHere = !map.outputOpen && (map.show.sources.length > 0 || showReacts(map.show) || usesLive(map.show));
  useEffect(() => {
    drawing.playing = playsHere;
    if (!playsHere) return;
    let raf = requestAnimationFrame(function loop(now) { drawStage(now); raf = requestAnimationFrame(loop); });
    return () => { cancelAnimationFrame(raf); drawing.playing = false; };
  }, [playsHere, drawStage]);

  /** Where the pointer is on the stage, kept to the stage; and the same without keeping it there (it may be beside the stage). */
  const pointerAt = (e: { clientX: number; clientY: number }): Point => stageFromPointer(canvas.current!.getBoundingClientRect(), e.clientX, e.clientY);
  const pointerFree = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: r.width ? (e.clientX - r.left) / r.width : 0, y: r.height ? (e.clientY - r.top) / r.height : 0 };
  };
  /** Drags that hold a point at an offset from the pointer, or work in stage pixels beside the stage, follow the unclamped pointer. */
  const pointerFor = (d: Drag, e: { clientX: number; clientY: number }): Point => d.kind === 'box' || d.kind === 'corner' || d.kind === 'point' || d.kind === 'handle' || d.kind === 'pin' ? pointerFree(e) : pointerAt(e);
  const ringOf = (shapeId: string, ring: number) => { const s = map.show.shapes.find(x => x.id === shapeId); return ring < 0 ? s?.points : s?.holes[ring]; };
  const reasonText = (reason: string) => REASONS[reason] ?? reason;
  const reach = () => ({ reachPx: GRAB_PX * screenScale(), outsetPx: BOX_OUTSET_PX * screenScale(), turnPx: TURN_PX * screenScale() });
  /** What a drag is held to: the keys down, and how far snapping reaches (off when switched off, or while Ctrl or ⌘ is held). */
  const modsOf = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }) => ({ shift: e.shiftKey, alt: e.altKey, snap: map.snap && !e.ctrlKey && !e.metaKey ? { pull: SNAP_PX * screenScale(), release: RELEASE_PX * screenScale(), held: live.snapped.held } : null,
    unseen: map.soloed.length ? map.show.shapes.filter(s => !map.soloed.includes(s.id)).map(s => s.id) : [] });
  const snapped = (at: Point, e: Parameters<typeof modsOf>[0]): Point => {
    const { snap, unseen } = modsOf(e);
    if (snap === null) { show({ snapped: UNSNAPPED }); return at; }
    const { at: to, ...snapped } = snapPoint(at, map.show, { shapeIds: unseen }, snap);
    show({ snapped });
    return to;
  };
  const selection = () => ({ ids: map.selectedIds, ring: map.selectedRing, index: map.selectedIndex });
  const colourFor = () => COLOURS[map.show.shapes.length % COLOURS.length];

  const clearDrag = () => { drag.current = null; setReadout(''); map.setPreview(null); setDragNote(null); show({ refused: null, marquee: null, snapped: UNSNAPPED }); };

  /** Closes the Pen outline: a new shape, or a hole in the shape it was started in. A refused outline keeps the Pen open. */
  const closePen = () => {
    const p = penRef.current;
    if (!p || p.points.length < 3) { if (p) map.setLastRefusal('too-few'); return; }
    const id = newId();
    const ok = map.dispatch(p.hole ? { type: 'addHole', shapeId: p.hole, points: p.points } : { type: 'addShape', id, points: p.points, colour: colourFor() });
    if (!ok) return;
    setPen(null); live.hover = null;
    map.setSelection(p.hole ?? id);
  };

  /** A press with Alt and a drawing tool inside the selected shape starts a hole in it. */
  const holeTarget = (at: Point, alt: boolean): string | null => {
    if (!alt || map.selectedIds.length !== 1) return null;
    const s = map.show.shapes.find(sh => sh.id === map.selectedId);
    return s && isShapeShown(map.show, s) && !isShapeLocked(map.show, s) && hitShape(at, s.points, s.holes) ? s.id : null;
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button === 1) { drag.current = { kind: 'pan', x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); setHovered(null); setCursor('grabbing'); return; }
    if (e.button !== 0 || !map.loaded) return;
    setHovered(null);
    const raw = pointerAt(e);
    map.setLastRefusal(null); setDragNote(null);
    const tool = map.tool;
    // Stage corners: only the four corner handles answer, and the corner keeps pointing at the projector's picture.
    if (cornersMode) {
      const free = pointerFree(e), here = stagePx(free), r = CORNER_PX * 1.5 * screenScale(), area = e.currentTarget;
      const i = stageCornerPoints(map.show).findIndex(q => { const c = stagePx(visibleCorner(q, canvas.current!, area)); return Math.hypot(c.x - here.x, c.y - here.y) <= r; });
      if (i >= 0) { setCornerIndex(i); drag.current = { kind: 'corner', index: i, start: free, grab: grabOffset(stageCornerPoints(map.show)[i], free), down: { x: e.clientX, y: e.clientY }, armed: false }; e.currentTarget.setPointerCapture(e.pointerId); }
      return;
    }
    if (tool === 'pen') {
      const p = penRef.current;
      const at = snapped(raw, e);
      // Clicking the first point closes the outline.
      if (p && p.points.length >= 3) {
        const first = stagePx(p.points[0]), here = stagePx(raw);
        if (Math.hypot(first.x - here.x, first.y - here.y) <= REACH_PX * screenScale()) { closePen(); return; }
      }
      // A second click on the last point (a double-click, say) adds nothing: two points on one spot would be refused.
      if (p) {
        const prev = stagePx(p.points[p.points.length - 1]), here = stagePx(at);
        if (Math.hypot(prev.x - here.x, prev.y - here.y) <= REACH_PX * screenScale()) return;
      }
      const next: Pen = p ? { ...p, points: [...p.points, at] } : { points: [at], hole: holeTarget(raw, e.altKey) };
      setPen(next);
      drag.current = { kind: 'pen-handle' };
    } else if (tool !== 'select') {
      drag.current = { kind: 'draw', tool, start: snapped(raw, e), id: newId(), hole: holeTarget(raw, e.altKey), colour: colourFor() };
      live.snapped = { ...live.snapped, held: [] }; // the start's snap has no hold on the other corner
    } else {
      const free = pointerFree(e);
      const picked = pick(free, map.show, selection(), reach(), { shift: e.shiftKey, alt: e.altKey }, map.soloed);
      const target = (picked.kind === 'pin' ? map.show.shapes.find(s => s.id === picked.shapeId)?.placement.pin?.[picked.index]
        : picked.kind === 'handle' || picked.kind === 'point' ? ringOf(picked.shapeId, picked.ring)?.[picked.index] : undefined) ?? free;
      const tip = picked.kind === 'handle' ? (target as CurvePoint)[picked.which] : undefined;
      const grab = grabOffset(tip ? { x: target.x + tip.x, y: target.y + tip.y } : target, free);
      if (picked.kind === 'pin') drag.current = { kind: 'pin', shapeId: picked.shapeId, index: picked.index, start: raw, grab, down: { x: e.clientX, y: e.clientY }, armed: false };
      else if (picked.kind === 'handle') drag.current = { kind: 'handle', shapeId: picked.shapeId, ring: picked.ring, index: picked.index, which: picked.which, grab, down: { x: e.clientX, y: e.clientY }, armed: false };
      else if (picked.kind === 'point') {
        map.setSelection(picked.shapeId, picked.index, picked.ring);
        drag.current = { kind: 'point', shapeId: picked.shapeId, ring: picked.ring, index: picked.index, start: raw, alt: e.altKey, grab, down: { x: e.clientX, y: e.clientY }, armed: false };
      } else if (picked.kind === 'box') {
        const ids = act.selected();
        drag.current = { kind: 'box', handle: picked.handle, start: stagePx(free), box: selectionBox(map.show, ids)!, shapeIds: ids, down: { x: e.clientX, y: e.clientY }, armed: false };
      } else if (picked.kind === 'side' || picked.kind === 'shape') {
        const id = picked.shapeId;
        if (e.shiftKey) { map.toggleSelected(id); return; }
        const ids = map.selectedIds.includes(id) ? act.selected() : [id];
        // A selected shape keeps its chosen point.
        if (!map.selectedIds.includes(id)) map.setSelection(id);
        // Alt-drag leaves the originals where they are and drags copies.
        drag.current = { kind: 'move', pressed: id, shapeIds: ids, start: raw, copies: e.altKey ? { ids: ids.map(() => newId()), sourceIds: ids.map(() => newSourceId()) } : null, down: { x: e.clientX, y: e.clientY }, armed: false };
      } else {
        if (!e.shiftKey) map.setSelection(null);
        drag.current = { kind: 'marquee', start: raw, now: raw, additive: e.shiftKey };
      }
    }
    if (drag.current) { lastPointer.current = null; e.currentTarget.setPointerCapture(e.pointerId); }
  };

  /** What a press at the last pointer position would grab, and its cursor. Not during a drag; no re-render when nothing changed. */
  const refreshHover = (at: { clientX: number; clientY: number; shift: boolean; alt: boolean }) => {
    if (drag.current || !canvas.current) return;
    const p = map.tool === 'select' && !cornersMode && map.loaded ? pick(pointerFree(at), map.show, selection(), reach(), { shift: at.shift, alt: at.alt }, map.soloed) : null;
    setHovered(p);
    setCursor(hoverCursor(p, { tool: map.tool, alt: at.alt, cornersMode }));
  };
  // Shift and Alt change what a press grabs, and the selection or the show can change under a resting pointer: look again.
  const refresh = useRef(refreshHover);
  refresh.current = refreshHover;
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.key !== 'Shift' && e.key !== 'Alt') || !lastPointer.current) return;
      lastPointer.current = { ...lastPointer.current, shift: e.shiftKey, alt: e.altKey };
      refresh.current(lastPointer.current);
    };
    window.addEventListener('keydown', keys); window.addEventListener('keyup', keys);
    return () => { window.removeEventListener('keydown', keys); window.removeEventListener('keyup', keys); };
  }, []);
  useEffect(() => { if (lastPointer.current) refreshHover(lastPointer.current); }, [map.show, map.selectedIds.join(), map.selectedIndex, map.selectedRing, map.soloed.join(), map.tool, cornersMode]);

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const raw = pointerAt(e);
    const d = drag.current;
    if (d?.kind === 'pan') { setView(panBy(view.current, e.clientX - d.x, e.clientY - d.y, fitted())); d.x = e.clientX; d.y = e.clientY; return; }
    if (map.tool === 'pen' && penRef.current) show({ hover: snapped(raw, e) });
    if (!d) {
      lastPointer.current = { clientX: e.clientX, clientY: e.clientY, shift: e.shiftKey, alt: e.altKey };
      refreshHover(lastPointer.current);
      return;
    }
    if (d.kind === 'marquee') { d.now = raw; show({ marquee: { a: d.start, b: raw } }); return; }
    if (d.kind === 'pen-handle') {
      // Dragging away from a just-placed Pen point gives it curve handles, mirrored.
      const p = penRef.current;
      if (!p) return;
      const last = p.points[p.points.length - 1];
      const out = { x: raw.x - last.x, y: raw.y - last.y };
      const curved = Math.hypot(out.x * STAGE_SIZE.width, out.y * STAGE_SIZE.height) >= MIN_DRAG_PX;
      const point: CurvePoint = curved ? { x: last.x, y: last.y, in: { x: -out.x, y: -out.y }, out } : { x: last.x, y: last.y };
      penRef.current = { ...p, points: [...p.points.slice(0, -1), point] };
      requestDraw();
      return;
    }
    if ('armed' in d && !d.armed) {
      if (!crossedThreshold(d.down, { x: e.clientX, y: e.clientY })) return;
      d.armed = true;
    }
    const { action, snapped: target } = dragEdit(map.show, d, pointerFor(d, e), modsOf(e));
    live.snapped = target;
    if (!action) { map.setPreview(null); setDragNote(null); setReadout(''); show({ refused: null }); return; }
    const result = applyEdit(map.show, action);
    // A refused position keeps the last valid picture on the wall, draws the refused outline in red here, and says why.
    if (result.ok) { map.setPreview(result.show); setDragNote(null); setReadout(dragReadout(d, action, result.show), e); show({ refused: null }); }
    else {
      setDragNote(reasonText(result.reason)); setReadout('');
      const attempt = attemptEdit(map.show, action);
      show({ refused: attempt ? { show: attempt.show, ids: attempt.shapeIds } : null });
    }
  };

  const finishDrag = (e: PointerEvent<HTMLElement>, commit: boolean) => {
    const d = drag.current, mods = modsOf(e); // read before the drag is cleared, so a release snaps as the last move did
    clearDrag();
    // Still over the stage: look again from here, so the light and cursor follow the click (or the cancelled drag) without a move.
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      lastPointer.current = { clientX: e.clientX, clientY: e.clientY, shift: e.shiftKey, alt: e.altKey };
      refreshHover(lastPointer.current);
    } else lastPointer.current = null;
    if (!d || !commit || d.kind === 'pan') return;
    const raw = pointerFor(d, e);
    if (d.kind === 'pen-handle') { setPenState(penRef.current); return; }
    if (d.kind === 'marquee') {
      const moved = Math.hypot((raw.x - d.start.x) * STAGE_SIZE.width, (raw.y - d.start.y) * STAGE_SIZE.height) >= MIN_DRAG_PX;
      if (!moved) return;
      const inside = marqueeSelect(map.show, d.start, raw, map.soloed, e.altKey);
      map.selectMany(d.additive ? [...map.selectedIds, ...inside.filter(id => !map.selectedIds.includes(id))] : inside);
      return;
    }
    // A release with no move before it (synthetic, pen, touch) still counts when it is far enough from the press. Only 'draw' has no press; it never reads `moved`.
    const moved = 'down' in d && (d.armed || crossedThreshold(d.down, { x: e.clientX, y: e.clientY }));
    // Alt-click on a point switches it between corner and curve.
    if (d.kind === 'point' && !moved && d.alt) {
      const shape = map.show.shapes.find(s => s.id === d.shapeId);
      const point = (d.ring < 0 ? shape?.points : shape?.holes[d.ring])?.[d.index];
      if (point) map.dispatch({ type: 'setCurve', shapeId: d.shapeId, ring: d.ring, index: d.index, curved: !isCurved(point) });
      return;
    }
    if (d.kind === 'move' && !moved && map.selectedIds.length > 1) { map.setSelection(d.pressed); return; }
    if ((d.kind === 'point' || d.kind === 'handle' || d.kind === 'move' || d.kind === 'box' || d.kind === 'pin' || d.kind === 'corner') && !moved) return; // a plain click only selects
    const { action } = dragEdit(map.show, d, raw, mods);
    if (!action) return;
    if (!map.dispatch(action)) return;
    if (action.type === 'addShape') map.setSelection(action.id);
    else if (action.type === 'addHole') map.setSelection(action.shapeId);
    else if (action.type === 'duplicateShapes') map.selectMany(action.ids);
  };

  /** Double-click: on a point removes it, on a side adds one there. Heard on the stage area: a press there captures the pointer, so the canvas never gets it. */
  const onDoubleClick = (e: MouseEvent<HTMLElement>) => {
    if (map.tool !== 'select' || !map.loaded || cornersMode) return;
    const picked = pick(pointerFree(e), map.show, selection(), reach(), {}, map.soloed);
    if (picked.kind === 'point') {
      if (map.dispatch({ type: 'removePoint', shapeId: picked.shapeId, ring: picked.ring, index: picked.index })) map.setSelection(picked.shapeId);
    } else if (picked.kind === 'side') {
      if (map.dispatch({ type: 'insertPoint', shapeId: picked.shapeId, ring: picked.ring, side: picked.index, t: picked.t })) map.setSelection(picked.shapeId, picked.index + 1, picked.ring);
    }
  };

  /** Changing tool abandons an open Pen outline; choosing the Pen again keeps it. */
  const chooseTool = (tool: MapTool) => { if (tool === 'pen' && penRef.current) return; setPen(null); show({ hover: null, snapped: UNSNAPPED }); map.setTool(tool); };

  // The Details panel or the Sound & MIDI panel; the meters run only while the second is open.

  // Shortcuts work from anywhere in Map, unless the key press belongs to a text box: the command list
  // (src/commands/map-commands.ts) decides which keys reach `act`. `act` is replaced every render so it never goes stale.
  // It returns true where the key's default is kept away; the tool letters and Escape keep theirs, as they always have.
  const mapKeys = useRef({} as MapKeyApi).current;
  /** A held arrow key, or a quick run of presses, is one undo step. */
  const nudges = useRef(new EditGrouper());
  /** Selects the shape after (or before) the selected one, among those shown; from no selection, the first (or last). */
  const nextShape = (by: 1 | -1): boolean => {
    const shown = map.show.shapes.filter(s => shownOnWall(map.show, s, map.soloed)), at = shown.findIndex(s => s.id === map.selectedId);
    if (!shown.length) return false;
    map.setSelection(shown[at < 0 ? (by > 0 ? 0 : shown.length - 1) : (at + by + shown.length) % shown.length].id);
    return true;
  };
  mapKeys.act = (action, e) => {
    // While a Pen outline is open, Backspace takes back its last point and Escape abandons it.
    if (action === 'delete' && penRef.current) {
      const p = penRef.current;
      setPen(p.points.length > 1 ? { ...p, points: p.points.slice(0, -1) } : null);
      return true;
    }
    const shape = map.show.shapes.find(s => s.id === map.selectedId) ?? null;
    // In Stage corners only the corner keys, Escape, undo and redo act: the shapes cannot be grabbed in this mode.
    if (cornersMode && !['arrow', 'next-corner', 'previous-corner', 'deselect', 'undo', 'redo', 'zoom-in', 'zoom-out', 'zoom-fit'].includes(action)) return false;
    switch (action) {
      case 'scene': { const n = sceneNumber(e), scene = n === null ? undefined : map.show.scenes[n - 1]; if (!scene) return false; map.switchScene(scene.id); return true; }
      case 'tap': map.startEngine().tap(); return true;
      case 'undo': map.undo(); return true;
      case 'redo': map.redo(); return true;
      case 'select': case 'rectangle': case 'triangle': case 'ellipse': case 'pen': chooseTool(action); return false;
      case 'close': if (!penRef.current) return false; closePen(); return true;
      // Esc on an open pop-up only closes it: the shapes behind stay selected.
      case 'deselect': if (document.querySelector(':popover-open')) return false; if (drag.current) { clearDrag(); return false; } if (cornersMode) { setCornersMode(false); clearDrag(); } else if (penRef.current) { setPen(null); show({ hover: null, snapped: UNSNAPPED }); } else map.setSelection(null); return false;
      case 'zoom-in': zoomBy(ZOOM_STEP); return true;
      case 'zoom-out': zoomBy(1 / ZOOM_STEP); return true;
      case 'zoom-fit': setView(FIT); return true;
      case 'zoom-selection': { const box = selectionBox(map.show, map.selectedIds); if (!box) return false; setView(zoomToBox(box, fitted())); return true; }
      case 'snap': map.setSnap(!map.snap); return true;
      case 'select-all': map.selectMany(map.show.shapes.filter(s => isShapeShown(map.show, s)).map(s => s.id)); return true;
      case 'group': act.group(); return true;
      case 'ungroup': act.ungroup(shape?.groupId ?? null); return true;
      case 'duplicate': if (!map.selectedIds.length) return false; act.duplicate(); return true;
      case 'delete': if (!map.selectedIds.length) return false; act.remove(); return true;
      case 'next-corner': case 'previous-corner': {
        // In Stage corners, Tab steps between the four corners for the arrow keys.
        if (cornersMode) { setCornerIndex(i => (i + (action === 'next-corner' ? 1 : 3)) % 4); return true; }
        if (!shape) return nextShape(action === 'next-corner' ? 1 : -1);
        // Every point of the shape in one sequence: its outline, then each hole.
        const all = [shape.points, ...shape.holes].flatMap((ring, r) => ring.map((_, i) => ({ ring: r - 1, index: i })));
        const at = map.selectedIndex === null ? -1 : all.findIndex(p => p.ring === map.selectedRing && p.index === map.selectedIndex);
        const next = action === 'next-corner' ? all[(at + 1) % all.length] : all[at <= 0 ? all.length - 1 : at - 1];
        map.setSelection(shape.id, next.index, next.ring);
        return true;
      }
      case 'next-shape': return nextShape(1);
      case 'previous-shape': return nextShape(-1);
      case 'arrow': {
        const step = ARROWS[e.key], size = e.shiftKey ? 10 : 1;
        if (cornersMode) {
          const q = stageCornerPoints(map.show)[cornerIndex];
          if (!step) return false;
          map.dispatch({ type: 'moveStageCorner', index: cornerIndex, to: { x: q.x + step[0] * size / STAGE_SIZE.width, y: q.y + step[1] * size / STAGE_SIZE.height } }, nudges.current.burst(`corner-${cornerIndex}`));
          return true;
        }
        if (!step || !map.selectedIds.length) return false;
        if (shape && map.selectedIndex !== null && map.selectedIds.length === 1) map.dispatch({ type: 'nudgePoint', shapeId: shape.id, ring: map.selectedRing, index: map.selectedIndex, dxPx: step[0] * size, dyPx: step[1] * size, joined: map.snap }, nudges.current.burst(`nudge-${shape.id}-${map.selectedRing}-${map.selectedIndex}`));
        else map.dispatch({ type: 'moveShapes', shapeIds: act.selected(), dx: step[0] * size / STAGE_SIZE.width, dy: step[1] * size / STAGE_SIZE.height }, nudges.current.burst(`nudge-${act.selected().join()}`));
        return true;
      }
    }
    return false;
  };
  useCommands(mapCommands(mapKeys), [mapKeys]);
  // The open menu handles its own keys.
  useContextKeys({ mapMenuOpen: !!menu, mapPen: !!pen, mapCorners: cornersMode });
  useEffect(() => setInspectorNote(null), [map.selectedId, map.selectedIndex]);

  // The rack along the foot: a device asked for by name comes up in it.
  const [rackShow, setRackShow] = useState<{ id: string; at: number } | null>(null), openDevice = (id: string) => setRackShow(now => ({ id, at: (now?.at ?? 0) + 1 }));
  const focusIn = (device: string, selector: string) => { openDevice(device); requestAnimationFrame(() => requestAnimationFrame(() => {
    const field = document.querySelector<HTMLInputElement>(`#device-rack ${selector}`);
    field?.focus(); if (field instanceof HTMLInputElement) field.select();
  })); };
  const openMenu = (x: number, y: number, shapeId: string | null) => {
    clearDrag();
    // Right-clicking a shape outside the selection picks it; inside the selection keeps the selection.
    if (shapeId && !map.selectedIds.includes(shapeId)) map.setSelection(shapeId);
    setMenu({ x, y, shapeId });
  };
  const onStageMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!map.loaded || cornersMode) return;
    const at = stageFromPointer(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY);
    // The topmost visible shape under the pointer, as a left click would pick.
    const hit = [...map.show.shapes].reverse().find(s => pickable(map.show, s, map.soloed, map.selectedIds) && hitShape(at, s.points, s.holes));
    openMenu(e.clientX, e.clientY, hit?.id ?? null);
  };
  const menuEntries = (shapeId: string | null): MenuEntry[] => {
    const index = shapeId ? map.show.shapes.findIndex(s => s.id === shapeId) : -1;
    const shape = index >= 0 ? map.show.shapes[index] : null;
    if (!shape) return [
      ...TOOLS.map(t => ({ kind: 'item', label: t.tool === 'select' ? 'Select and move' : `Draw: ${t.label}`, shortcut: t.key, checked: map.tool === t.tool, onSelect: () => chooseTool(t.tool) }) as const),
      { kind: 'separator' },
      { kind: 'item', label: 'Test grid', checked: map.testGrid, onSelect: () => map.setTestGrid(!map.testGrid) },
      { kind: 'item', label: 'Blackout', checked: map.blackout, onSelect: () => map.setBlackout(!map.blackout) },
      { kind: 'item', label: 'Snap', shortcut: '⌥S', checked: map.snap, onSelect: () => map.setSnap(!map.snap) },
      { kind: 'item', label: map.show.photo ? 'Change the room photo…' : 'Add a photo of the room…', onSelect: () => photoInput.current?.click() },
      { kind: 'separator' },
      { kind: 'item', label: 'Fit', shortcut: '⌘0', onSelect: () => setView(FIT) },
      ...(map.selectedIds.length ? [{ kind: 'item', label: 'Zoom selection', shortcut: '⌥Z', onSelect: () => { mapKeys.act('zoom-selection', new KeyboardEvent('keydown')); } } as const, { kind: 'separator' } as const, { kind: 'item', label: 'Deselect', shortcut: 'Esc', onSelect: () => map.setSelection(null) } as const] : []),
    ];
    const ids = map.selectedIds.includes(shape.id) ? act.selected() : [shape.id];
    const locked = ids.some(id => { const s = map.show.shapes.find(x => x.id === id); return !!s && isShapeLocked(map.show, s); });
    const single = ids.length === 1;
    const last = map.show.shapes.length - 1;
    const reorder = (to: 'front' | 'back' | 'forward' | 'backward') => () => map.dispatch({ type: 'reorder', shapeId: shape.id, to });
    return [
      { kind: 'item', label: single ? 'Duplicate' : `Duplicate ${ids.length} shapes`, shortcut: '⌘D', onSelect: () => act.duplicate(ids) },
      ...(single && shape.sourceId && shape.sourceId !== LIVE_SOURCE_ID ? [
        { kind: 'item', label: 'Vary', disabled: locked, onSelect: () => map.dispatch({ type: 'varySource', sourceId: shape.sourceId!, entropy: Math.floor(Math.random() * 1e6) }) } as const,
        ...(onEditInStudio ? [{ kind: 'item', label: 'Edit in Studio', disabled: locked, onSelect: () => onEditInStudio(shape.sourceId!, shape.id) } as const] : []),
      ] : []),
      { kind: 'item', label: locked ? 'Delete (unlock first)' : single ? 'Delete' : `Delete ${ids.length} shapes`, shortcut: '⌫', danger: true, disabled: locked, onSelect: () => act.remove(ids) },
      { kind: 'separator' },
      { kind: 'item', label: 'Flip left to right', disabled: locked, onSelect: () => act.flip('vertical', ids) },
      { kind: 'item', label: 'Flip top to bottom', disabled: locked, onSelect: () => act.flip('horizontal', ids) },
      { kind: 'item', label: 'Mirror copy, left to right', onSelect: () => act.mirror('vertical', ids) },
      { kind: 'item', label: 'Mirror copy, top to bottom', onSelect: () => act.mirror('horizontal', ids) },
      ...(single ? [{ kind: 'item', label: 'Make a grid…', disabled: locked || !canGrid(shape), onSelect: () => focusIn('shape', 'input[aria-label="Grid rows"]') } as const] : []),
      ...(single ? [
        { kind: 'separator' } as const,
        ...([['fit', 'Fit'], ['pin', 'Pin in perspective'], ['across-group', 'Across group'], ['across-stage', 'Across stage']] as const).map(([kind, label]) =>
          ({ kind: 'item', label, checked: shape.placement.kind === kind, disabled: locked, onSelect: () => map.dispatch({ type: 'setPlacement', shapeId: shape.id, placement: { kind } }) }) as const),
        { kind: 'item', label: 'Share with…', disabled: locked || shape.blocker || !map.show.shapes.some(s => s !== shape && s.sourceId !== null && s.sourceId !== shape.sourceId), onSelect: () => focusIn('plays', 'select[aria-label="Share with"]') } as const,
        ...(shape.sourceId && shape.sourceId !== LIVE_SOURCE_ID && map.show.shapes.some(s => s !== shape && s.sourceId === shape.sourceId) ? [{ kind: 'item', label: 'Make separate', disabled: locked, onSelect: () => { const made = act.separate(shape.id); if (made?.left) setInspectorNote(`${made.left} of the effect's reactions stayed with the other shapes: the show has as many reactions as it can hold`); } } as const] : []),
      ] : []),
      { kind: 'separator' },
      { kind: 'item', label: 'Group', shortcut: '⌘G', disabled: locked, onSelect: () => act.group(ids) },
      ...(shape.groupId ? [{ kind: 'item', label: 'Ungroup', shortcut: '⇧⌘G', disabled: locked, onSelect: () => act.ungroup(shape.groupId) } as const] : []),
      { kind: 'item', label: 'Bring to front', disabled: locked || !single || index === last, onSelect: reorder('front') },
      { kind: 'item', label: 'Bring forward', disabled: locked || !single || index === last, onSelect: reorder('forward') },
      { kind: 'item', label: 'Send backward', disabled: locked || !single || index === 0, onSelect: reorder('backward') },
      { kind: 'item', label: 'Send to back', disabled: locked || !single || index === 0, onSelect: reorder('back') },
      { kind: 'separator' },
      ...(single ? [
        { kind: 'swatches', label: 'Colour', colours: COLOURS, current: shape.colour, disabled: locked, onPick: (colour: string) => map.dispatch({ type: 'setColour', shapeId: shape.id, colour }) } as const,
        { kind: 'item', label: 'Rename…', disabled: locked, onSelect: () => focusIn('shape', 'input[aria-label="Name"]') } as const,
        { kind: 'item', label: 'Blocker', checked: shape.blocker, disabled: locked, onSelect: () => map.dispatch({ type: 'setBlocker', shapeId: shape.id, blocker: !shape.blocker }) } as const,
        { kind: 'separator' } as const,
        { kind: 'item', label: 'Locked', checked: shape.locked, onSelect: () => map.dispatch({ type: 'setLocked', shapeId: shape.id, locked: !shape.locked }) } as const,
        { kind: 'item', label: 'Shown', checked: shape.visible, onSelect: () => map.dispatch({ type: 'setVisible', shapeId: shape.id, visible: !shape.visible }) } as const,
        { kind: 'item', label: 'Solo', checked: map.solo.shapes.includes(shape.id), onSelect: () => act.toggleSolo(shape.id) } as const,
        { kind: 'item', label: 'Identify on the projector', disabled: !map.outputOpen || !shape.visible, onSelect: map.identify } as const,
      ] : []),
    ];
  };

  /** Only a real change is an undo step (and a save). */
  const setPhotoOpacity = (opacity: number) => { if (map.show.photo && opacity !== map.show.photo.opacity) map.dispatch({ type: 'setPhotoOpacity', opacity }); };
  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await photoFromFile(file);
      if (map.dispatch({ type: 'setPhoto', photo: { data, opacity: map.show.photo?.opacity ?? 0.5 } })) map.setPhotoShown(true);
    } catch { setInspectorNote('That picture could not be opened. Use a JPEG or PNG photo.'); }
  };

  /** A look from the library onto this shape: it alone, or every selected shape when it is one of several selected. */
  const dropLookOn = (shapeId: string, value: string) => {
    if (act.placeLook(shapesTakingDrop(map.show, shapeId, map.selectedIds), value)) sayDrop(null);
    else if (map.currentRefusal() === 'too-many-sources') sayDrop(dropRefusal('too-many-sources'));
  };
  const stageDragOver = (e: DragEvent<HTMLElement>) => {
    if (!carriesLook(e)) { if ([...e.dataTransfer.items].some(i => i.kind === 'file')) e.preventDefault(); return; }
    // No highlight means no drop: a running show, or a drag that was called off.
    if (!lookDrag) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const at = map.loaded && !cornersMode ? shapeForDrop(map.show, pointerAt(e)) : null;
    if (at !== dropAt) setDropAt(at);
  };
  const stageDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (carriesLook(e)) {
      setDropAt(null);
      const value = e.dataTransfer.getData(LOOK_DRAG), at = map.loaded && !cornersMode ? shapeForDrop(map.show, pointerAt(e)) : null;
      if (at) dropLookOn(at, value); else sayDrop('Drop on a shape.');
      return;
    }
    const file = [...e.dataTransfer.files].find(f => /^image\/(jpeg|png)$/.test(f.type)); if (file) void choosePhoto(file); else setInspectorNote('Drop a JPEG or PNG photo of the room.');
  };

  const reason = dragNote ?? (map.lastRefusal ? (map.lastRefusal.endsWith('…') ? map.lastRefusal : `Not applied: ${reasonText(map.lastRefusal)}`) : null);
  // How the wall is keeping up, from its report once a second.
  const wall = map.wallState;
  const failing = wall?.failing[0] ? `An instrument could not start, so its shape plays its colour: ${wall.failing[0].reason}` : null;
  const penHint = pen ? `Pen: ${pen.points.length} point${pen.points.length === 1 ? '' : 's'}${pen.hole ? ' (a hole)' : ''} · click the first point or press Enter to close · Backspace takes back a point · Esc abandons` : null;
  const cornersHint = cornersMode ? `Stage corners: drag a numbered corner, or use the arrow keys on corner ${cornerIndex + 1} (Shift for 10 pixels, Tab for the next corner). This screen stays flat; the projector bends.` : null;
  // What needs the operator stays in Map's own row: refusals, save and send failures, an instrument that could not start.
  const alert = reason ?? map.saveError ?? map.sendWarning ?? failing;
  // What Map just did or could not do (opened, saved, a file that could not be read, a bad field) stays in the status
  // line's warnings, where hover help never covers it, until the next change replaces or clears it.
  const result = inspectorNote ?? map.notice;
  useEffect(() => { statusStore.warn('map-notice', result); return () => statusStore.warn('map-notice', null); }, [result]);
  // Map's everyday status (Ready, the mode it is in) reads in the status line where there is no help to show.
  const note = cornersHint ?? penHint ?? (map.loaded ? 'Ready' : 'Loading…');
  useEffect(() => { statusStore.setNote(note); return () => statusStore.setNote(null); }, [note]);
  // Safety stays on screen whatever else the status line is saying.
  const guardPolicy = useMemo(() => underOutputGuard(showGuardPolicy(map.show), map.flashGuard), [map.show, map.flashGuard]);
  // A Live playing Meridian runs its own flash limiter; its state and any error show here too.
  const liveMeridian = usesLive(map.show) && map.live?.look === 'meridian';
  useMorphogenMidimix(usesLive(map.show) && map.live?.look === 'morphogen', () => map.outputOpen ? map.wallState?.live?.midimix : compositor.current?.stats().live?.midimix);
  const { warning: guardWarning, limiting: guardLimiting, on: guardOn } = mapGuardStatus(guardPolicy, liveMeridian,
    { limiting: map.outputOpen ? !!wall?.flashGuard?.limiting : localLimiting, failed: !!(map.outputOpen ? wall?.flashGuard?.failed : localFailed) },
    map.outputOpen ? wall?.live?.limiter ?? null : localLiveLimiter);
  // The status line's flash guard: on while a guard runs; off, quietly, when none does or the footer warns it cannot.
  useFlashGuardStatus(guardPolicy.present || liveMeridian ? guardOn : null);
  // The open wall's own quality is in the status line, on every workspace.
  const qualityReduced = !map.outputOpen && localReduced;
  const soloOn = map.solo.shapes.length + map.solo.groups.length > 0;
  // The selection is what a click in the library fills.
  const targetShape = map.selectedId ? map.show.shapes.find(s => s.id === map.selectedId) ?? null : null;
  const targetName = targetShape ? (map.selectedIds.length > 1 ? `${map.selectedIds.length} shapes` : targetShape.name) : null;
  useEffect(() => { setLibraryTarget(targetShape && targetName !== null ? { kind: 'shape', id: targetShape.id, name: targetName } : null); }, [targetShape?.id, targetName]);
  useEffect(() => () => setLibraryTarget(null), []);
  const openLooks = () => onShowLibrary?.();
  /**
   * A tile clicked in the library for the chosen shape, refused as a drop is. Several selected: exactly a drop on the
   * selection, each shape on its own. One selected: with "Change all" on, every shape sharing its instrument changes too.
   */
  const pickLook = (value: string) => {
    const target = libraryTarget(), shape = target?.kind === 'shape' ? map.show.shapes.find(s => s.id === target.id) : undefined;
    if (!shape) return;
    if (performService().running) { sayDrop(dropRefusal('show-running')); return; }
    if (shape.blocker) { sayDrop('A blocker plays nothing.'); return; }
    if (isShapeLocked(map.show, shape)) { sayDrop('That shape is locked.'); return; }
    const several = map.selectedIds.length > 1, linked = !several && linkedChanges;
    const ids = several ? shapesTakingDrop(map.show, shape.id, map.selectedIds) : [shape.id];
    sayDrop(null);
    if (value === 'video') { act.playVideo(ids, linked); return; }
    if (act.placeLook(ids, value, linked)) return;
    const refused = map.currentRefusal();
    if (refused) sayDrop(refused === 'locked' ? 'That shape is locked.' : dropRefusal(refused));
  };
  const picked = useRef(pickLook);
  picked.current = pickLook;
  useEffect(() => { onLibraryPick(value => picked.current(value)); return () => onLibraryPick(null); }, []);

  return <section className="live-shell map-shell" role="region" aria-label="Map">
    <div className="ws-toolbar">
      <div className="live-actions map-actions">
        <button className="text-button compact" disabled={!map.desktop || !map.loaded} title="Open a show file; it replaces the shapes here" onClick={() => void map.openShow()}><Icon name="folder" size={16} /><span>Open</span></button>
        <button className="text-button compact" disabled={!map.desktop || !map.loaded} title="Save the show to a file you name" onClick={() => void map.saveShowAs()}><Icon name="save" size={16} /><span>Save as</span></button>
        <span className="divider" />
        <label className="live-inline">Projector<select aria-label="Projector" value={map.display ?? ''} disabled={map.outputOpen || !map.displays.length} onChange={e => map.setDisplay(Number(e.target.value))}>
          {map.display !== null && !map.displays.some(d => d.id === map.display) && <option value={map.display}>Disconnected projector</option>}
          {map.displays.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
        {map.outputOpen ? <button className="secondary-button" onClick={map.closeOutput}>Close output</button>
          : <button className="primary-button" disabled={!map.desktop || !map.displays.some(d => d.id === map.display)} title="Show the stage on the chosen projector, full screen · On this screen it opens as a window you can move · Close output takes it down" onClick={() => void map.openOutput()}>Open output</button>}
        <span className="divider" />
        <button className={`text-button live-toggle ${map.freeze ? 'on' : ''}`} aria-pressed={map.freeze} title="Hold the picture: the instruments stop where they are" onClick={() => map.setFreeze(!map.freeze)}><Icon name="pause" size={16} /><span>Freeze</span></button>
        <button className="text-button compact" aria-pressed={map.testGrid} title="Show a numbered grid and each shape's outline on the projector" onClick={() => map.setTestGrid(!map.testGrid)}><Icon name="grid" size={16} /><span>Test grid</span></button>
        <button className={`text-button compact live-toggle ${cornersMode ? 'on' : ''}`} aria-pressed={cornersMode} title="Fix a projector that was nudged: drag the four numbered corners (or use the arrow keys) until the picture lands where it did" onClick={() => { setCornersMode(!cornersMode); clearDrag(); }}><Icon name="focus" size={16} /><span>Stage corners</span></button>
        {(cornersMode || map.show.stageCorners) && <button className="text-button compact" disabled={!map.show.stageCorners} title="Put the stage corners back at the projector's corners" onClick={() => map.dispatch({ type: 'setStageCorners', corners: null })}><Icon name="reset" size={16} /><span>Reset corners</span></button>}
        {soloOn && <button className="text-button live-toggle on" title="Only soloed shapes are shown, on the projector too · click to show everything" onClick={() => map.setSolo({ shapes: [], groups: [] })}>Solo on · Clear</button>}
        <button className="text-button compact" disabled={!map.selectedId || !map.desktop} title="Flash the selected shape on the projector" onClick={map.identify}><Icon name="eye" size={16} /><span>Identify</span></button>
        <span className="divider" />
        <button className="icon-button" aria-label="Undo" disabled={!map.canUndo} title="Undo · ⌘Z" onClick={map.undo}><Icon name="undo" /></button>
        <button className="icon-button" aria-label="Redo" disabled={!map.canRedo} title="Redo · ⇧⌘Z" onClick={map.redo}><Icon name="redo" /></button>
      </div></div>
    <div className="map-body">
      <div className="map-centre">
        <div className="map-tools" role="toolbar" aria-label="Tools">
          {(() => {
            // The tip for the chosen tool shows in the status line on hover, not as a line of text in the bar.
            const hint = map.tool === 'select' ? 'Alt-drag copies · double-click a side to add a point' : map.tool === 'pen' ? 'Alt on the first click inside the selected shape cuts a hole' : 'Alt-drag inside the selected shape cuts a hole';
            return <div className="map-seg" role="group" aria-label="Drawing tools">
              {TOOLS.map(t => <button key={t.tool} className="text-button map-tool" aria-label={t.label} aria-pressed={map.tool === t.tool} title={`${t.title} · ${t.key}`} data-help={`${t.title} · ${t.key}${map.tool === t.tool ? ` · ${hint}` : ''}`} onClick={() => chooseTool(t.tool)}><MapIcon name={t.tool} size={15} /><span aria-hidden="true">{t.label}</span><kbd aria-hidden="true">{t.key}</kbd></button>)}
            </div>;
          })()}
          <span className="map-sep" aria-hidden="true" />
          <button className="text-button map-photo-button" disabled={!map.loaded} title="A photograph of the room or object you are mapping, to trace over. Only on this screen: it never reaches the projector. You can also drop a picture on the stage." onClick={() => photoInput.current?.click()}>{map.show.photo ? 'Room photo ✓' : 'Room photo…'}</button>
          <label className="map-check" title="Points join other shapes' points and sides, and line up with their edges and centres and the stage's. Corners on the same spot move together. Hold Ctrl or ⌘ while dragging to switch it off for a moment · ⌥S">
            <input type="checkbox" aria-label="Snap" checked={map.snap} onChange={e => map.setSnap(e.target.checked)} />Snap<kbd aria-hidden="true">⌥S</kbd></label>
          <label className="map-check" title="Draw the selected shape's corners on the projector, to line up against the real surface. Off during a show.">
            <input type="checkbox" aria-label="Marks on wall" checked={map.marksOnWall} disabled={!map.outputOpen || map.performing} onChange={e => map.setMarksOnWall(e.target.checked)} />Marks on wall</label>
          <div className="map-seg map-zoom" role="group" aria-label="Zoom">
            <button className="text-button map-tool" aria-label="Zoom out" title="Zoom out · ⌘−" onClick={() => zoomBy(1 / ZOOM_STEP)}>−</button>
            <button className="text-button map-tool" aria-label="Fit" title="Fit the stage · ⌘0 · Pinch or ⌘-scroll zooms, two fingers pan, ⌥Z zooms to the selection" onClick={() => setView(FIT)}><span ref={percent}>100 %</span></button>
            <button className="text-button map-tool" aria-label="Zoom in" title="Zoom in · ⌘+" onClick={() => zoomBy(ZOOM_STEP)}>+</button>
          </div>
          <input ref={photoInput} type="file" accept="image/jpeg,image/png" hidden aria-label="Photo file" onChange={e => { void choosePhoto(e.target.files?.[0]); e.target.value = ''; }} />
          {map.show.photo && <>
            <label className="map-check"><input type="checkbox" aria-label="Show photo" checked={map.photoShown} onChange={e => map.setPhotoShown(e.target.checked)} />Shown</label>
            <label className="map-inline-range">Opacity<input aria-label="Photo opacity" type="range" min={0.1} max={1} step={0.05} defaultValue={map.show.photo.opacity} key={map.show.photo.opacity}
              onPointerUp={e => setPhotoOpacity(Number(e.currentTarget.value))} onKeyUp={e => setPhotoOpacity(Number(e.currentTarget.value))} /></label>
            <button className="text-button" onClick={() => map.dispatch({ type: 'setPhoto', photo: null })}>Remove photo</button>
          </>}
        </div>
        <MapStageFocus />
        <main className={`map-stage ${lookDrag ? `drop-ok ${dropShape ? 'drop-over' : ''}` : ''}`} tabIndex={0} aria-label="Stage area" ref={area} style={{ touchAction: 'none' }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={e => finishDrag(e, true)} onPointerCancel={e => finishDrag(e, false)} onLostPointerCapture={e => { if (drag.current) finishDrag(e, false); }} onPointerLeave={() => { lastPointer.current = null; show({ hover: null, snapped: UNSNAPPED }); setHovered(null); }}
          onDoubleClick={onDoubleClick} onDragEnter={stageDragOver} onDragOver={stageDragOver} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null); }} onDrop={stageDrop}><canvas ref={canvas} aria-label="Stage" data-wall={map.outputOpen && map.hasWallPicture ? 'picture' : 'local'}
          onContextMenu={onStageMenu} width={STAGE_SIZE.width} height={STAGE_SIZE.height} />
          <canvas ref={handles} className="map-handles" aria-hidden="true" />
          <output ref={readout} className="map-readout" aria-hidden="true" hidden /></main>
      </div>
    </div>
    <div className="map-foot">
      <aside className={`map-shapes ${listOpen ? 'open' : ''}`} aria-label="Shapes">
        <button className="text-button map-list-open" aria-expanded={listOpen} title={listOpen ? 'Fold the list' : 'Every shape, one under the other'} onClick={() => setListOpen(!listOpen)}><MapIcon name={listOpen ? 'chevronDown' : 'chevronRight'} size={12} />Shapes <span className="map-count">{map.show.shapes.length || ''}</span></button>
        {map.show.shapes.length === 0 && <p className="muted-text map-empty">Draw one with a tool above the stage</p>}
        <MapShapeList map={map} onMenu={(e, id) => openMenu(e.clientX, e.clientY, id)} onDropLook={dropLookOn} />
        <button className="map-icon" disabled={!map.selectedIds.length} aria-label="Group selected shapes" title="Put the selected shapes in a folder · ⌘G" onClick={() => act.group()}><MapIcon name="folderPlus" size={16} /></button>
      </aside>
      <MapSoundStrip map={map}>
          <footer className="map-status" role="status"><span className="map-status-alert" title={alert ?? undefined}>{alert}</span><FlashGuardButton on={map.flashGuard} onChange={map.setFlashGuard} />{guardWarning && <strong className="map-flash-guard is-off" role="alert">{guardWarning}</strong>}{guardLimiting && <strong className="map-flash-guard" role="alert">Meridian flash guard: limiting</strong>}{map.installationWaiting && <strong className="map-quality" role="status">{map.installationWaiting}</strong>}{qualityReduced && <strong className="map-quality" role="status" title="Meridian is drawing less bloom, tearing or small detail to keep the preview smooth. Lines stay sharp and the flash limiter is unchanged. It comes back after a few calm seconds.">Quality reduced</strong>}</footer>
      </MapSoundStrip>
    </div>
    <MapRack map={map} onEditInStudio={onEditInStudio} setNote={setInspectorNote} onOpenLooks={openLooks} linked={linkedChanges} setLinked={setLinkedChanges} show={rackShow} open={openDevice} liveStatus={localLive} videoStatus={map.outputOpen ? map.wallState?.videos ?? {} : localVideos} />
    {menu && <MapMenu x={menu.x} y={menu.y} label={menu.shapeId ? 'Shape' : 'Stage'} entries={menuEntries(menu.shapeId)} onClose={() => setMenu(null)} />}
  </section>;
}
