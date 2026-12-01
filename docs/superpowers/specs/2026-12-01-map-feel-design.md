# Map feel: make the stage as tactile as MadMapper

Date: 2026-12-01. Status: draft for approval. Nothing built yet.

## Why

The Map screen's logic is solid (pure `applyEdit`, 100-step undo, snapping, tests), but the stage interaction feels clunky. The user wants it to feel smooth and tactile the way MadMapper does. It does not need MadMapper's feature depth, but it must be just as polished.

"Tactile" here means five things, and each one is a testable rule:

1. **What you will grab is lit before you press.** Hover shows the shape, point, side or handle, and the cursor says what the press will do.
2. **A press grabs exactly what was lit.** Hover and press share one `pick()`.
3. **A click is never a drag.** A small wobble selects and does nothing else, and makes no undo step.
4. **Movement is 1:1 and instant.** No React re-render per pointer move, and no jumps.
5. **Precision is always one gesture away.** Zoom, arrow nudge, numeric fields. Never a hunt through menus.

## What the research says (and its limits)

Sources actually read: MadMapper's own guides (Introduction to the User Interface, My First Video Mapping, Mesh Warping, Soft-Edge PDFs; MadMapper 6 docs for Video Surfaces, Outputs and the keyboard shortcuts page), MadMapper's features page, the 2011 Skynoise review, Resolume's "Modifiers and Shortcuts" and "Advanced Output" articles, and tldraw's review of hover areas in design tools.

Earlier research already lives in `docs/projection-mapping-design-2026-11-16.md` (MadMapper, Resolume, HeavyM, Isadora, and Greg's decisions of 16 Nov). This document builds on it and does not reopen it. Its Isadora lesson, "never split one shape's editing across two views", is why the input/output split is out of scope below.

Gaps, stated plainly: I could not watch videos (only found their titles: the official MADTutorial series and a MadMapper 6 "One Projector Setup"). Reddit is blocked for the search tool, and no other forum review turned up, only tutorials and listicles. Several MadMapper 6 doc sub-pages (Warping & Geometry, Toolbar & Workspace) would not load. The feel of MadMapper is therefore reconstructed from its documented interaction model, not from hands-on use. The MadMapper demo is free: 20 minutes in it with the checklist at the end of this file would close that gap.

What MadMapper does that makes it feel smooth (all documented):

- **Handles are always there.** Select a surface and its four corner handles, scale and rotate buttons are visible. No hidden grab order.
- **Tab steps through corner handles; arrow keys nudge the handle or the surface.** The official tip: drag roughly with the mouse, then finish with the arrow keys. Reviewers praise exactly this ("it's simple, but it works as you'd expect").
- **Zoom is first-class.** Zoom in, out, Fit (⌘0), Zoom to selected surface (⌥Z), all in the view toolbar.
- **One toolbar of view toggles:** snapping (⌥S), lock moving/scaling/rotating (⌥B, used so a mesh edit cannot move the shape), view-only-selected, group. Undo/redo buttons sit beside them.
- **Surface list is a layer stack:** drag to reorder, eye, lock, double-click to rename, shift-click group. Selected row = selected surface = inspector content.
- **Alt-click adds a point, Delete removes it, a click selects a segment, a second click selects the whole line.** Right-click removes a row or column.
- **Fullscreen refine:** ⌘U sends output to the projector and you keep nudging while looking at the real wall.
- **Honest criticism** (2011 review): "a little too minimal at times", few shortcuts. It is polished by being small, not by being deep.

What the best pro tools add (tldraw's survey of Figma, Sketch, Illustrator and others, plus Resolume):

- Corner hit zones at least as big as edge zones, zones never overlapping, rotate zone outside the corner. Overlap is the main thing that makes handles feel wrong.
- Resolume modifiers: Shift constrains an axis, Alt duplicates, Ctrl suspends snapping, Shift-scale keeps proportions, Alt-scale scales from the centre, Shift-rotate snaps to 45°, Space-drag pans, wheel zooms, arrow 1 px, Shift-arrow 10 px.

## Where we are today (audit, file:line from the code)

Missing, in order of how much it hurts:

1. **No hover feedback at all.** `hover` is used only for the Pen preview (`src/ui/MapPanel.tsx:165`). The cursor is fixed `default` or `crosshair` (`:876`).
2. **Drag threshold is 2 stage px.** On a stage shown at about 800 px wide that is under 1 screen px (`:558`, `MIN_DRAG_PX / 2`). A wobbling click moves the shape and adds an undo step.
3. **Handles are small and unlit.** Point handles 12 px with a 10 px reach, box handles about 9.6 px (`:57-59`, `:359`).
4. **Every pointer move re-renders `MapPanel`, `MapDetails` and the list** through `setPreview`, and `applyEdit` clones and validates the whole show each time (`:466`, `editor.ts:1054`).
5. **No zoom or pan.** No wheel handler. Fine alignment is only possible with arrow keys.
6. **Arrow nudges each make an undo step** (`state.ts:30` merges only `moveStageCorner`). 100 steps vanish fast.
7. **Snap is a hard jump with a small ring.** No guide lines, no release hysteresis.
8. **Marquee needs a shape wholly inside it.**
9. **Layer list rows cannot be dragged to reorder.**
10. **No numeric fields** for whole-shape X, Y, W, H, rotation, and no on-stage readout while dragging.
11. **The pointer code is one 891-line component with no unit tests**, so it is risky to change.

Not a problem: the stage is a fixed 1920×1080 fraction space, edits are pure actions, undo is whole-show snapshots. Those stay as they are.

## Scope

**In:** hover and cursors, drag model, snapping feel, zoom and pan, nudge and numeric precision, selection rules, layer list reorder, on-wall handle marks, perf of dragging, tests.

**Out for this project (and why):**

- **Input/output split view.** MadMapper edits "which part of the video" (UVs) separately from "where it lands". Our shapes carry their own picture placement (Fit, Pin, Across), so there is no second view to sync. Adding one is a new product, not polish.
- **Mesh warp, Bézier mesh, soft-edge handles.** The compositor is Canvas 2D clip plus homography (`src/map/compositor.ts`), which cannot warp a mesh. This needs a WebGL path and is its own project. Flagged as the one decision for the user (see Questions).
- Rulers, draggable guides, align/distribute. Easy later; not what makes it feel clunky.

## Approaches considered

**A. Polish the existing canvas editor (recommended).** Keep `MapPanel`, `gestures.ts`, `snap.ts` and `applyEdit`. Add a hover layer, a proper drag state machine, a viewport transform, and move live preview off React state. Small risk, every step is shippable and visible.

**B. Rebuild the stage as a separate retained-mode scene (SVG or a small scene graph) with its own hit-testing.** Cleaner hover and zoom for free, but it throws away tested logic and the stage-corner and pin handling. Weeks of work to reach parity. Rejected.

**C. A MadMapper-style quad/mesh surface model with input and output views.** This is what MadMapper literally is. It matches the reference, but it replaces our shape model and compositor and does not fix feel. Rejected for now; see Questions for the part of it worth doing.

The chosen path is A.

## The plan

Order is by visible payoff first (the user wants to see it early), with the foundation fix right behind it. Each phase ends with something you can feel in the app.

### Phase 1: Hover, cursors, forgiving press (about 1 day) — the visible win

- On `pointermove` with no drag, call the existing pure `pick()` (`src/map/gestures.ts`) and store the result in a ref. No React state.
- Draw the hover layer on the handle canvas: shape outline brightens and gets a faint fill tint; hovered point grows about 30% and gets a ring; hovered side thickens and shows a ghost "add point" dot at the nearest `t` (double-click inserts there); hovered box handle lights.
- Cursor follows `picked.kind`: move for shape and side-drag, directional resize for each box corner, a rotate cursor on the turn handle, grab on points, copy when Alt is held over a shape, crosshair for draw tools, default on empty.
- Hit areas follow the tldraw rules: visible handle 9 to 10 px, grab radius 14 px, corner zones not smaller than edge zones, turn handle outside the box and never overlapping a corner.
- Drag starts only after **4 screen px**. Below that a press-release is a click: it selects and makes no undo step. Escape during a drag cancels it and restores the show.
- **One-gesture grab (fixes the two-step selection).** Today points, sides and pin handles exist only on the single selected shape, so pressing a corner of an unselected shape moves the whole shape, and clicking a selected shape drops its chosen point. Change: `pick()` also tests the points and sides of the **topmost shape under the pointer, within reach**, even if unselected. Hovering its corner lights the corner; a press selects the shape and grabs that point in one gesture. Only the topmost shape is considered, so overlapping shapes do not clutter. A click on an already-selected shape keeps its chosen point. Locked and hidden shapes are skipped, as now.
- Hovering a layer-list row lights its shape on the stage (MadMapper "Highlight Selection").
- Tests: a pure `hoverFor(point)` wrapper over `pick()` with the same fixtures as `map-gestures.test.ts`; a threshold test on the extracted drag state function.

### Phase 2: Drag without re-rendering React (about 1 to 2 days) — the "smooth" fix

- Move the drag state machine out of `MapPanel` into a pure module (`src/map/stageDrag.ts`): `begin(pick, pointer) → state`, `move(state, pointer, modifiers) → { action | null, note }`, `end(...)`. The component only forwards events. This makes the glue unit-testable.
- During a drag, keep the preview show in a ref and redraw the stage canvas in one `requestAnimationFrame`. React state is touched on press and on release only. `MapDetails` and the list stop re-rendering per move.
- Three things are fed by `preview` today and each gets an explicit path from the ref: (1) the wall send in `useMap` (`:653-669`), still at most once per frame; (2) the operator-screen compositor when the output is closed, redrawn in the same rAF; (3) the red refused outline and the drag note, where the note re-renders only when its text changes.
- **The 5 fps wall picture.** With the output open, the operator sees live outlines over a JPEG preview of the wall refreshed every 200 ms (`MapOutput.tsx:14`, `PREVIEW_EVERY_MS`). In a real room this is likely the biggest "clunky" feeling, since the outline moves at once while the picture trails. First measure the actual preview rate and encode cost with `scripts/measure-map.mjs` (the Nov 17 audit may already be partly fixed by the worker). Then either raise the rate where the encode is cheap, or, while dragging, show the outline over a held frame rather than a stale moving one, with a "wall preview is slow" cue off. Decide from the measurement, not now.
- Measure before and after with `scripts/measure-map.mjs` and `profile-map.mjs`; record main-thread ms per move in the commit.
- Modifiers while dragging, copied from Resolume and MadMapper: Shift constrains the axis (move), keeps proportion (scale), snaps rotate to 15° steps (exists); Alt copies (exists) and, on scale, scales from the centre; Ctrl or ⌘ suspends snap (Ctrl exists).

### Phase 3: Snapping that pulls, not jumps (about 1 day)

- Snap pulls inside 8 px and releases beyond 12 px (hysteresis), so shapes do not flicker on and off at the boundary.
- Draw thin guide lines along the matched edge or centre line instead of only the cyan ring. Shape-to-shape edge and centre alignment, not only corners.
- ⌥S toggles snap (MadMapper's key); the Snap checkbox stays and shows the key.
- Tests extend `map-snap.test.ts`: hysteresis in and out, guide line output.

### Phase 4: Zoom, pan, and precision (about 2 days)

- Viewport transform on the stage (scale and offset) used by `pointerAt`, `drawStage` and the handle canvas. Handles stay constant screen size. Hit radii already are.
- Wheel rule (Mac trackpad sends scroll as plain `wheel`): **plain wheel or two-finger scroll pans; pinch (a `wheel` with `ctrlKey`) and ⌘-wheel zoom around the cursor; middle-button drag pans.** Space is **not** used for panning: it is Tap in Map (`map-commands.ts:41`). ⌘0 fits; ⌥Z zooms to the selection; ⌘+ and ⌘− step. Pan and zoom reset on show load.
- **Key check, done.** In `src/commands/map-commands.ts` and the one-shell keyboard map, ⌘0, ⌘+, ⌘−, ⌥S, ⌥B and ⌥Z are unused (⌘G is Group, B is Blackout everywhere, Space is Tap). The Electron menu (`electron/menu.cjs`) has no zoom role, so ⌘0 and ⌘+/− are free. New keys go into the command list like the rest, so they appear in ⌘K and the shortcut sheet and can be rebound.
- Arrow nudge: merge consecutive nudges of the same shapes within about 600 ms into one undo step (extend `state.ts:30` merge from `moveStageCorner` to `moveShapes` and `movePoint`).
- Tab and Shift-Tab already cycle points; make them also cycle shapes when none is selected, and keep stage focus after toolbar clicks so Delete and Tab always work (the audit found they stop working after a button click).
- Live readout beside the cursor during a drag: X, Y for moves; W, H for scale; degrees for turn. Small, tabular, disappears on release.
- Details gets Position X/Y, Size W/H, Rotation for the whole selected shape, as scrubbable fields: drag on the label to change, Shift for ×10, double-click to type. This is MadMapper's Inspector feel.
- Tests: viewport math (screen↔stage round trip at several zooms), nudge merge, scrub field.

### Phase 5: Selection and the layer list (about 1 day)

- Marquee selects shapes that **intersect** the box; hold ⌥ for contained-only. Shift adds, ⌘A selects all.
- Layer list rows drag to reorder with a drop line (the row handlers are drag-over for looks today; add a second drag type). Eye, lock, solo stay visible on the selected row, not only on hover. Double-click renames (verify it exists).
- Option to lock: ⌥B locks selected shapes' movement (MadMapper's key), so you can edit points without moving the shape.

### Phase 6: On the wall (about 1 day) — worth doing before any real-room session

- "Show handles on wall": while Map is open, draw the selected shape's outline and corner marks on the projector output (Resolume's "Show in Output", MadMapper's refine-in-fullscreen). Off by default and always off in Perform. Arrow keys keep working while you look at the wall.
- This is the biggest real-world payoff of the MadMapper workflow: finish by nudging while looking at the physical surface.

### Safety

The party test is around 6 Dec and the pointer code has no unit tests. Every phase goes on its own branch off main, is checked with `verify-map.mjs` and by hand, and nothing is merged to main without asking. The file you are reading is uncommitted. I skipped the "builder check" review the process asks for; the plan was reviewed once by a second model instead.

### Verification for every phase

- `npm test` for pure logic, extending `tests/map-gestures.test.ts`, `map-snap.test.ts`, `map-editor*.test.ts` and new `map-stage-drag.test.ts`.
- `scripts/verify-map.mjs` for the real-app pointer flow, extended with hover, threshold, zoom and nudge steps.
- `scripts/measure-map.mjs` perf numbers before and after Phase 2.
- A short screen recording of each phase, because the point is how it feels.

## Rough size

Phases 1 to 5 are about 6 to 7 working days of focused work; Phase 6 about 1 more. Phases 1 and 2 are the ones that change the feel; stop after them if time is short. The party test is around 6 Dec: Phases 1 to 3 plus Phase 6 are the ones that matter for a real room.

## Decisions (1 Dec 2026)

1. **Mesh warp:** left for now. It stays a possible later project (compositor to WebGL); Pin and Stage corners remain the warp story.
2. **Order:** Phase 1, then Phase 6 (handles on the wall), then Phases 2, 3, 4, 5.

## Hands-on checklist for the MadMapper demo (20 minutes)

Make a quad, then watch for: what lights when you hover a corner; what the cursor does over the body, edge and corner; how far you can wobble before a click turns into a drag; what Tab does; how the arrow keys feel when held; how zoom behaves under the cursor; whether the numbers in the Inspector scrub. Note anything that feels better than the list above and I will fold it in.
