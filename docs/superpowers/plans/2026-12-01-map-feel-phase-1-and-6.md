# Map feel, Phase 1 and Phase 6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Map stage lights what a press will grab, shows the right cursor, treats a wobbly click as a click, grabs a corner of an unselected shape in one press, and can draw the selected shape's corner marks on the real projector wall.

**Architecture:** Keep `MapPanel`, `gestures.ts` and `applyEdit`. New decisions are pure and tested in `src/map/` (`pick` extended, `crossedThreshold`, `hoverCursor`, `samePick`, `pointOnSide`). `MapPanel` keeps one new piece of React state, `hovered: Picked | null`, set only when the pick changes. A small canvas painter (`src/ui/mapHover.ts`) draws the hover. Phase 6 adds one wall message, `marks`, modelled on `testGrid`, drawn by `stageCommands`, off in Perform.

**Tech Stack:** TypeScript, React, Canvas 2D, Electron, `tsx --test` (unit), Playwright-Electron (`scripts/verify-map.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-01-map-feel-design.md` (Phase 1 and Phase 6; decisions section for the order). Phases 2 to 5 get their own plans.

## Global Constraints

- Work on branch `map-feel-phase-1` off `main`. Nothing is merged to main without asking the user.
- Pointer distances are **screen pixels**. Stage pixels are 1920×1080 (`STAGE_SIZE`); `stagePixelsPerScreenPixel` converts. Handle sizes and reaches already scale by `screenScale()`.
- Constants, exact values: grab radius `GRAB_PX = 14`; drag starts after `DRAG_START_PX = 4` screen px; box scale handles `BOX_OUTSET_PX = 20` outside the box; turn handle `TURN_PX = 26` above them; visible point handle stays `HANDLE_SIZE_PX = 12`. Snap and Pen-close keep `REACH_PX = 10`.
- Hover and press share one function: what is lit is what `onPointerDown` grabs. No second hit-test.
- Locked and hidden shapes are never grabbed through the new one-gesture path (as today).
- No new React state per pointer move. `hovered` changes only when the pick changes (`samePick`).
- UI wording: short labels, no decoration (user preference). The new toolbar control is the checkbox **Marks on wall**.
- Keys: no new key bindings in these phases. Escape during a drag cancels it.
- The wall never shows marks while a Perform show runs.
- Commit trailer on every commit: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

Failure modes the spec implies but no task's own happy path covers. Each has a test in the owning task.

1. **Two shapes stacked, corner of the lower one under the upper one's body.** The press must grab the *topmost* shape's corner or body, never reach through to the lower shape's corner. (Task 1.)
2. **A locked or hidden shape under the pointer.** No hover, no one-gesture grab; same as today. (Task 1.)
3. **Pointer jitter of 1 to 3 px during a click.** No edit, no undo step, selection still happens. (Task 1 pure rule; Task 3 end-to-end.)
4. **Escape mid-drag.** The show is exactly as before the press, the wall gets the old picture, and the later pointer-up commits nothing. (Task 3.)
5. **Marks while the wall is closed, reopened, or a Perform show starts.** Closed: nothing sent. Reopened: marks restored from the session. Perform start: marks cleared and refused while it runs. (Tasks 6 and 7.)

---

### Task 1: Pure gesture rules (grab radius, drag threshold, one-gesture grab)

**Files:**
- Modify: `src/map/gestures.ts` (constants, `pick`, new `crossedThreshold`, `samePick`)
- Test: `tests/map-gestures.test.ts`

**Interfaces:**
- Produces (all exported from `src/map/gestures.ts`):
  - `export const GRAB_PX = 14, BOX_OUTSET_PX = 20, TURN_PX = 26, DRAG_START_PX = 4;`
  - `export function crossedThreshold(from: { x: number; y: number }, to: { x: number; y: number }, px?: number): boolean` (client/screen coordinates; `px` defaults to `DRAG_START_PX`; true when the distance is at least `px`)
  - `export function samePick(a: Picked | null, b: Picked | null): boolean` (deep equality over `kind` and the fields of each variant; for `side`, `t` is ignored so the hover does not repaint while sliding along one side)
  - `pick` unchanged in signature; new behaviour below.

- [ ] **Step 1: Write the failing tests** in `tests/map-gestures.test.ts` (same fixtures: `show`, `shape`, `sq`, `px`, `none`, `reach`):
  - `'crossedThreshold: 3 px is a click, 4 px is a drag'`: `assert.equal(crossedThreshold({x:0,y:0},{x:3,y:0}), false)`; `({x:0,y:0},{x:3,y:3})` is 4.24 so `true`; `({x:0,y:0},{x:0,y:4})` is `true`; custom `px` of 10 respected.
  - `'a corner of an unselected shape is grabbed in one press'`: shapes `a` (selected) at `.2-.4` and `b` at `.5-.7`, selection `['a']`; `pick(px(.5*W+3, .5*H), s, sel, reach)` deep-equals `{ kind: 'point', shapeId: 'b', ring: -1, index: 0 }`. With `none` selection, same answer.
  - `'only the topmost shape offers its corners'`: `lower` and `upper` with `upper` later in the list, both with a corner at the same spot; the pick names `upper`. A corner of `lower` that lies inside `upper`'s body (not within reach of any `upper` point) picks `{ kind: 'shape', shapeId: 'upper' }`.
  - `'hidden and locked shapes offer no corners'`: a locked `b` and a hidden `c` near the pointer give `{ kind: 'empty' }` or the shape under them as today, never `point`.
  - `'a selected shape's own handles still come first'`: pointer on `a`'s corner and also within reach of `b`'s corner gives `a`'s point.
  - `'zones of a corner and its box handle do not overlap'`: `Math.hypot(BOX_OUTSET_PX, BOX_OUTSET_PX) >= 2 * GRAB_PX` (the tldraw rule).
  - `'samePick: a side differs by shape and index, not t'`.
- [ ] **Step 2: Run** `npx tsx --test tests/map-gestures.test.ts`. Expected: the new tests FAIL (missing exports and behaviour); the existing six pass.
- [ ] **Step 3: Implement** in `src/map/gestures.ts`: add the exported constants and `crossedThreshold` and `samePick`. In `pick`, after the `if (single) { sides }` block and before the final shape hit, add: find the topmost (last in list) shape that is shown, not locked, not in `selection.ids`, and either `hitShape(at, …)` or has any ring point within `reach.reachPx` of `p`; if its nearest ring point is within reach, return `{ kind: 'point', shapeId, ring, index }` (ring `-1` is the outline, as above). If the topmost such shape has no point within reach, fall through to the existing shape hit. The existing shape hit still uses the last shown shape in the list, so the stacking rule matches.
- [ ] **Step 4: Run** the same command. Expected: all tests PASS. Also run `npx tsx --test tests/map-*.test.ts` (nothing else regresses).
- [ ] **Step 5: Commit** `git add src/map/gestures.ts tests/map-gestures.test.ts && git commit -m "Map: one-gesture corner grab, drag threshold and grab constants (pure)"`.

### Task 2: Cursor and ghost-point helpers

**Files:**
- Modify: `src/map/outline.ts` (export `pointOnSide`)
- Create: `src/map/hover.ts`
- Test: `tests/map-hover.test.ts`

**Interfaces:**
- Consumes: `Picked`, `BoxHandle` from `./gestures`.
- Produces:
  - `export function pointOnSide(ring: Ring, side: number, t: number): Point` in `outline.ts` (stage fractions; uses the existing `cubic(sideControls(ring, side), t)` so a curved side is followed).
  - `export function hoverCursor(picked: Picked | null, opts: { tool: string; alt: boolean; cornersMode: boolean }): string` in `hover.ts`.

- [ ] **Step 1: Write the failing tests** in `tests/map-hover.test.ts`:
  - `'cursors: nw and se resize on the nwse diagonal, ne and sw on nesw'`: `hoverCursor({kind:'box',handle:'nw'}, base)` is `'nwse-resize'`, `'se'` same, `'ne'` and `'sw'` are `'nesw-resize'`; `'turn'` is `'grab'`.
  - `'cursors: point, handle and pin are pointer; shape and side are move; Alt over a shape or side is copy; empty and null are default'`.
  - `'cursors: a drawing tool or Stage corners is crosshair whatever is under it'`: `tool: 'rectangle'`, and `cornersMode: true`.
  - `'pointOnSide: halfway along a straight side is its middle; a curved side stays on the curve'`: square ring, `pointOnSide(ring, 0, .5)` equals the midpoint of side 0; a ring whose point 0 has `out: {x:0,y:.1}` gives a y different from the straight line at t=.5.
- [ ] **Step 2: Run** `npx tsx --test tests/map-hover.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `pointOnSide` and `hoverCursor` as specified. `base = { tool: 'select', alt: false, cornersMode: false }`.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Map: hover cursor rules and pointOnSide"` (add the three files).

### Task 3: Press, threshold and Escape in MapPanel

**Files:**
- Modify: `src/ui/MapPanel.tsx` (constants at `:57-62`, `Drag` type `:75`, `onPointerDown` `:458`, `onPointerMove` `:514`, `finishDrag` `:~555`, `reach()` `:389`, key handler `:612`)
- Modify: `scripts/verify-map.mjs` (new steps, see Task 8 for the exact steps; written there, run here)

**Interfaces:**
- Consumes: `GRAB_PX`, `BOX_OUTSET_PX`, `TURN_PX`, `DRAG_START_PX`, `crossedThreshold` from Task 1. Remove the local `BOX_OUTSET_PX` and `TURN_PX` constants; `REACH_PX` and `HANDLE_SIZE_PX` stay.

- [ ] **Step 1: `reach()`** returns `{ reachPx: GRAB_PX * screenScale(), outsetPx: BOX_OUTSET_PX * screenScale(), turnPx: TURN_PX * screenScale() }`. Snap and Pen still use `REACH_PX`. The `drawStage` handle drawing keeps using the imported `BOX_OUTSET_PX` and `TURN_PX`.
- [ ] **Step 2: Threshold.** Add to the `point`, `box`, `pin`, `corner` and `move` variants of `Drag`: `down: { x: number; y: number }` (client coordinates at press) and `armed: boolean` (starts false). Set `down: { x: e.clientX, y: e.clientY }` where each is created in `onPointerDown`. In `onPointerMove`, for those kinds, if `!d.armed`: `if (!crossedThreshold(d.down, { x: e.clientX, y: e.clientY })) return;` then `d.armed = true`. In `finishDrag`, replace the `moved` computation for those kinds by `d.armed`. The `d.kind === 'point' && !moved && d.alt` toggle-curve and "a plain click only selects" lines stay, now using `armed`. `handle`, `draw`, `marquee`, `pen-handle` are unchanged.
- [ ] **Step 3: Escape.** In the `'deselect'` case of the key handler, first branch: `if (drag.current) { clearDrag(); return false; }`. `clearDrag` already restores the preview, so the show is untouched; the later pointer-up finds `drag.current === null` and commits nothing.
- [ ] **Step 4: One-gesture grab needs no new press code**: the existing `picked.kind === 'point'` branch already calls `map.setSelection(picked.shapeId, picked.index, picked.ring)`. Confirm by reading, do not change.
- [ ] **Step 5: Run** `npm run build` (typecheck + bundle). Expected: succeeds.
- [ ] **Step 6: Run** `npm test`. Expected: all pass.
- [ ] **Step 7: Commit** `git commit -m "Map: 4 px drag threshold, wider grab areas, Escape cancels a drag"`.

### Task 4: Hover state, cursor and painter

**Files:**
- Create: `src/ui/mapHover.ts`
- Modify: `src/ui/MapPanel.tsx` (state near `:165`, `drawInputs` `:225`, handles block `:~348`, draw-effect deps `:373`, `onPointerMove`, `onPointerLeave`, stage `style` `:876`)

**Interfaces:**
- Consumes: `pick`, `samePick`, `selectionBox`, `boxHandles` (gestures), `hoverCursor`, `pointOnSide`.
- Produces: `export function drawHover(ctx: CanvasRenderingContext2D, picked: Picked | null, show: ShowDocument, k: number, handlePx: number, boxPoint: Point | null): void` in `src/ui/mapHover.ts`. Stage pixels, `k` = stage px per screen px. Behaviour per kind:
  - `shape` and `side`: the shape's outline (all rings) in `rgba(255,255,255,0.95)` width `2.5*k`, and a fill of `rgba(255,255,255,0.08)` with `'evenodd'`. A `side` also draws a ghost dot at `pointOnSide(...)`: filled `#00e0ff`, radius `5*k`, white 1.5 px ring.
  - `point`, `handle`, `pin`: a white ring of radius `handlePx * 0.85` (`2*k` line) around that point (for `handle` around its handle end; for `pin` around the pin corner).
  - `box`: a white ring of radius `handlePx * 0.9` around `boxPoint`.
  - `null` or `empty`: nothing.

- [ ] **Step 1: Write the painter** `src/ui/mapHover.ts` as specified. It only draws; it decides nothing. (No unit test: Canvas; covered by Task 8 and by the pure tests above.)
- [ ] **Step 2: State.** `const [hovered, setHovered] = useState<Picked | null>(null)` and `const [cursor, setCursor] = useState('default')`. In `onPointerMove`, when `!drag.current && map.tool === 'select' && !cornersMode && map.loaded`: `const p = pick(pointerFree(e), map.show, selection(), reach());` then `if (!samePick(p, hovered)) setHovered(p)`; `const c = hoverCursor(p, { tool: map.tool, alt: e.altKey, cornersMode }); if (c !== cursor) setCursor(c);`. For other tools or Stage corners: `hovered` stays null, cursor from `hoverCursor(null, …)` ('crosshair'). In `onPointerLeave` also `setHovered(null)`. At the top of `onPointerDown`: `setHovered(null)`. The stage `style.cursor` becomes `cursor` (replacing the inline ternary at `:876`); `cursor` is reset to `hoverCursor(null, …)` when `map.tool` or `cornersMode` changes (small `useEffect`).
- [ ] **Step 3: Draw.** Add `hovered` to `drawInputs` and to the draw-effect dependency list. Inside the handles block (the `if (o && area && c && octx)` scope, after the box drawing), call `drawHover(ctx, d.hovered, picture, k, handle, boxPoint)` where `boxPoint` is `boxHandles(selectionBox(picture, d.selectedIds)!, {...})[hovered.handle]` when `hovered?.kind === 'box'` and a box exists, else null.
- [ ] **Step 4: Run** `npm run build`. Expected: succeeds.
- [ ] **Step 5: Run** `npm run test:map`. Expected: existing checks still pass (new ones come in Task 8).
- [ ] **Step 6: Commit** `git commit -m "Map: hover lights what a press will grab, with matching cursors"`.

### Task 5: Layer-list row hover lights the shape on the stage

**Files:**
- Create: `src/ui/mapHighlight.ts`
- Modify: `src/ui/MapShapeList.tsx` (`shapeRow` `:64`, group row `:87`), `src/ui/MapPanel.tsx`

**Interfaces:**
- Produces in `mapHighlight.ts`, modelled on `src/looks/reveal.ts`: `export function setHighlight(ids: string[]): void` and `export function onHighlight(listener: (ids: string[]) => void): () => void`.

- [ ] **Step 1: Implement** the tiny store: a module-level `let ids: string[] = []`, a `Set` of listeners, `setHighlight` stores and notifies only when the ids differ.
- [ ] **Step 2: Rows.** Shape rows: `onPointerEnter={() => setHighlight([shape.id])}` and `onPointerLeave={() => setHighlight([])}` on the `<li>`. Group rows highlight every member id. An unmount of the list also calls `setHighlight([])`.
- [ ] **Step 3: Stage.** `MapPanel` subscribes with `useEffect(() => onHighlight(setRowHighlight), [])`, `const [rowHighlight, setRowHighlight] = useState<string[]>([])`. Pass to `drawInputs` and the effect deps. In the draw, for each id not equal to the current `hovered` shape, call `drawHover(ctx, { kind: 'shape', shapeId: id }, picture, k, handle, null)`.
- [ ] **Step 4: Run** `npm run build` and `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "Map: hovering a layer row lights its shape on the stage"`.

### Task 6: Marks on the wall: message, wall state and drawing (pure)

**Files:**
- Modify: `src/map/draw.ts` (`DrawOptions.marks`, `stageCommands`), `src/map/messages.ts` (`MapMessage`, `acceptMapMessage`), `src/map/wall.ts` (`initialWall`, `applyMapMessage`), `src/map/compositor.ts:206` (default options object)
- Test: `tests/map-draw.test.ts`, `tests/map-editor.test.ts`, `tests/perform-wall.test.ts`

**Interfaces:**
- Produces:
  - `DrawOptions.marks?: { ids: string[]; ring: number; index: number | null } | null` (optional so existing option literals compile).
  - `MapMessage` variant `{ type: 'marks'; ids: string[]; ring: number; index: number | null }`. An empty `ids` means no marks.
  - `stageCommands` draws, for each shown shape in `marks.ids` (and not in `invalidIds`): the outline as a `stroke` in `#ffd400`, width 3; and for every point of the outline a black `rect` of 24 px square centred on the point, then a white `rect` of 16 px square on top; the chosen point (`marks.ring === -1 && index`) is a `#ffd400` `rect` of 28 px on top of its black one. Placed after the selection block and before the crosshair, so the crosshair stays last. Not drawn when `options.blackout`.

- [ ] **Step 1: Write the failing tests.**
  - `tests/map-draw.test.ts`: `'marks: a stroke and a black-and-white square per point, the chosen point yellow, drawn before the crosshair'` (assert counts of `rect` commands: 2 per point plus 1 for the chosen point; last command is the crosshair line when one is set); `'marks: none when blackout, hidden shapes skipped, unknown ids ignored'`.
  - `tests/map-editor.test.ts`: `acceptMapMessage` accepts `{ type:'marks', ids:['a'], ring:-1, index:0 }` and `{ type:'marks', ids:[], ring:-1, index:null }`; refuses `ids` not an array of strings, a non-integer `ring`, an `index` that is neither null nor a non-negative integer, and more than 64 ids.
  - `tests/perform-wall.test.ts`: `'marks are set by the message, refused while a show runs, and cleared when one starts'`: `applyMapMessage(initialWall(), marks)` sets `options.marks`; after `performStart` it is `null` and a further `marks` message returns the same state object.
- [ ] **Step 2: Run** `npx tsx --test tests/map-draw.test.ts tests/map-editor.test.ts tests/perform-wall.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** In `wall.ts` the `'marks'` case: `state.perform.active ? state : { ...state, options: { ...state.options, marks: message.ids.length ? { ids: message.ids, ring: message.ring, index: message.index } : null } }`; in the `performStart` case also set `options.marks` to null. Add `marks: null` to `initialWall()` options and the compositor default.
- [ ] **Step 4: Run** the same command plus `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Wall: marks message and drawing for editing against the real surface"`.

### Task 7: Marks on wall: the setting, the sends, the checkbox

**Files:**
- Modify: `src/ui/useMap.ts` (Session type `:82`, session creation `:145`, state `:569`, wall-ready effect `:706`, setter `:788`, a new effect near `:918`, exports `:985`), `src/ui/MapPanel.tsx` (toolbar, beside the Snap checkbox `:~391`)

**Interfaces:**
- Consumes: the `marks` message (Task 6).
- Produces on the hook result: `marksOnWall: boolean` and `setMarksOnWall(on: boolean): void`.

- [ ] **Step 1: Setting.** Add `marksOnWall: boolean` to the `Session` interface and `false` to its creation; `const [marksOnWall, setMarksOnWallState] = useState(kept.marksOnWall)`. `setMarksOnWall = (on) => { kept.marksOnWall = on; setMarksOnWallState(on); }` (the sending effect below reacts). Not saved in the show; every launch starts off, like the flash guard.
- [ ] **Step 2: Send effect.** `useEffect` with deps `[marksOnWall, outputOpen, performing, selectedIds.join(), selectedRing, selectedIndex]`. When `outputOpen && bridge`: if `marksOnWall && !performing && !studioEditActive` send `{ type: 'marks', ids: selectedIds, ring: selectedRing, index: selectedIndex }` else send `{ type: 'marks', ids: [], ring: -1, index: null }`; use `sendNow` (selection changes are not drags). The effect's cleanup sends the empty message so leaving Map clears the wall. `studioEditActive` is true while `kept.studioEdit` is set (Studio has the wall; same rule as the crosshair at `:321`).
- [ ] **Step 3: Reopen.** In the wall-ready effect (`:706`), after `testGrid`, send the current marks message the same way, so a reopened wall shows them again.
- [ ] **Step 4: Checkbox.** In `MapPanel`, a `<label className="map-check" title="Draw the selected shape's corners on the projector, to line up against the real surface. Off during a show.">` with `<input type="checkbox" aria-label="Marks on wall" checked={map.marksOnWall} disabled={!map.outputOpen} onChange={e => map.setMarksOnWall(e.target.checked)} />Marks on wall</label>`, placed after the Snap label.
- [ ] **Step 5: Run** `npm run build` and `npm test`. Expected: pass.
- [ ] **Step 6: Commit** `git commit -m "Map: Marks on wall switch (off by default, off during a show)"`.

### Task 8: Real-app checks and a look at it

**Files:**
- Modify: `scripts/verify-map.mjs` (new block near the existing select/move steps, using the same `studio`, `at(x, y)` helpers)

- [ ] **Step 1: Add steps** to `scripts/verify-map.mjs`, each asserting on the real app:
  1. **Hover cursor:** draw a rectangle, select Select (V), move the mouse onto its body: `await page.evaluate(() => getComputedStyle(document.querySelector('.map-stage')).cursor)` is `move`; over a corner of the unselected rectangle after clicking empty space: `pointer`; over empty stage: `default`.
  2. **Threshold:** press on the body, move 2 px, release: the shape's points are unchanged and the Undo button state is unchanged (read the existing undo-enabled attribute used elsewhere in the script).
  3. **One-gesture corner:** with nothing selected, press on a corner, drag 40 px, release: that corner moved and the shape is selected.
  4. **Escape:** press on the body, move 60 px, press Escape, release: points unchanged.
  5. **Marks:** open the wall, tick Marks on wall, select a shape, take the wall report/screenshot and assert the wall page paints a yellow pixel at the shape's first corner (`work/map/output-marks.png`); untick: that pixel is no longer yellow.
- [ ] **Step 2: Run** `npm run test:map`. Expected: the whole script passes and writes `work/map/output-marks.png`.
- [ ] **Step 3: Look.** Open `work/map/output-marks.png` and check the marks read clearly over content. Record a short screen recording of hover, a click that does not move, a one-press corner grab and the layer-row highlight. Show the user.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "Map: real-app checks for hover, threshold, one-press corner, Escape and marks"`. Do not merge to main; ask the user first.

---

## Self-review

- **Spec coverage:** Phase 1 (hover and cursors: Tasks 2, 4; grab radius and no-overlap: Tasks 1, 3; 4 px threshold and Escape: Tasks 1, 3; one-gesture grab: Task 1; row highlight: Task 5). Phase 6 (message, drawing, guards: Task 6; setting and checkbox: Task 7). Verification and the "look": Task 8. Not covered here on purpose: Phases 2 to 5.
- **Types:** `Picked` and `samePick` (Task 1) are used in Tasks 2 and 4; `hoverCursor` and `pointOnSide` (Task 2) in Task 4; `drawHover` (Task 4) in Task 5; `marks` message shape is identical in Tasks 6 and 7.
- **Known limits, stated:** hover repaints re-render `MapPanel` once per change of pick (fixed properly in Phase 2). The side's ghost dot follows curves because it reuses `cubic`. A side of an *unselected* shape is not offered as a hover target; it is the shape (move).
