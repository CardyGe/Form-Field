# Shared Looks and the Library Panel (stage 4a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One library panel on every workspace, holding the show's looks, from which a look is dragged onto a Map shape, a Perform cell or the Create viewer and plays there by reference, not as a copy.

**Architecture:** The show already stores looks once and refers to them by id (`ShowDocument.sources`, `Shape.sourceId`, `Clip.sourceId`), but it deletes any look nothing plays and only Map and Perform can reach it. This plan lets the show keep a look that nothing plays, exposes the show to the shell outside Map's hook, and builds one docked library panel that replaces Perform's looks aside, Map's look browser and Create's library drawer. Create edits a show look through the existing `beginStudioEdit` / `studioEdit` path.

**Tech Stack:** Electron 45, React 19, TypeScript, three.js WebGL2, Vite. Native HTML drag and drop (already used by the Perform grid); no new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-25-one-shell-design.md` (sections: The concepts, Library left, The workspaces, Design rules, Settled after the builder check).

**Scope:** Stage 4 of the spec is four subsystems. This plan is the first and the only one a person sees. The other three get their own plans afterwards: 4b one show file (folder bundle, importers for `.formfield`, `.formshow` and Live settings, recovery journal); 4c the flat document store that stage 5's undo needs; 4d "My looks" across shows. Nothing here changes a file format version. Left out of this plan on purpose, from the spec's Library section: the Effects and favourites chips, Save to library, and dragging media in from Finder (they belong with 4d and stage 5's effect stack).

## Global Constraints

- Branch `one-shell`, worktree `/Users/grego/Documents/ChatGPT/three VJ - One Shell`. Nothing merges to main before the party (about 6 December 2026); 0.17 stays the show build.
- Every existing `.formfield`, `.formshow` and Live settings file opens exactly as before: `tests/formats.test.ts` snapshots must not change. `ShowDocument.version` stays `9`.
- The show is never less safe: Blackout, flash guards, the wall limiter and Perform drafts behave as now. No performance action gains a click, a dialog or a confirmation.
- A running Perform show: nothing in this plan may change what is on the projector without the existing draft and Apply path.
- Words: labels are one or two words; sentences only in the status line, empty states and confirmations. No emoji, no "magic", "smart", "AI", no exclamation marks.
- Visual: `--ff-*` tokens only (`src/ui/theme.ts`, `src/ui/shell/shell.css`, `@layer shell`). One accent, used for selection and a panel's main action. Sizes 11, 12, 13 px. 4 px grid; controls 24 px high in panels; panel padding 12 px. No gradients, glass or shadows on controls. Icons only for play, eye, lock, plus, search, close; every other button has a text label.
- No toasts for what the screen already shows. Results and refusals go to `statusStore.warn(...)` or the status line note.
- Single-key shortcuts never fire while a text field has focus (the command list already enforces this; new keys go through `src/commands/*`).
- Keys: L shows and hides the library on every workspace. No other new single keys.
- Limits already in the show stay: 64 looks (`MAX_SOURCES`), 16 videos, four layers per look.
- Commit messages end with a blank line then `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Do not push. Never kill a process you did not start.
- Tests: unit tests run with `npx tsx --test tests/<file>.test.ts`; the full set is `npm test`; Electron checks are `npm run test:shell`, `test:map`, `test:perform`, `test:workspace`, `test:ui`.

## Review Focus

1. **A full show.** Dragging a preset in when the show holds 64 looks: nothing changes and the status line says "The show is full. It can hold 64 looks." (Task 1, Task 6).
2. **Deleting or renaming a look that is playing, or open in Create.** Delete is refused and says where it is used; rename reaches the Create breadcrumb and every clip keeps its own name (Task 1, Task 8).
3. **Dropping during a running show.** Perform cells refuse a drag while the show runs, as now; a drop on the Create viewer opens a draft, never a live edit (Task 6, Task 7).
4. **A drop that misses.** A look dropped on empty stage, a locked or hidden shape, or outside any target changes nothing and leaves no highlight behind (Task 6).
5. **A show with no looks, or still loading.** The panel shows "No looks yet. Drag a preset onto a shape or a cell." and never an error or a spinner that stays (Task 5).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/map/show.ts` (modify) | `kept` on the show; `inShow()` |
| `src/map/editor.ts` (modify) | look edit actions; pruning respects `kept` |
| `src/looks/looks.ts` (create) | the library's list: entries, where used, filter |
| `src/looks/drag.ts` (create) | the drag payload: one mime type, one grammar |
| `src/ui/useMap.ts` (modify) | the show reachable outside Map: read, subscribe, edit |
| `src/ui/lookPreviews.ts` (modify) | stills and hover previews for show looks |
| `src/ui/shell/Library.tsx`, `library.css` (create) | the docked panel |
| `src/commands/workspace-commands.ts` or the existing workspace module (modify) | L on every workspace |
| `src/ui/PerformPanel.tsx`, `PerformGrid.tsx` (modify) | cells take any library drag; looks aside removed |
| `src/ui/MapPanel.tsx`, `MapShapeList.tsx`, `MapDetails.tsx` (modify) | stage and rows take a drag; look browser removed |
| `src/ui/App.tsx` (modify) | panel in the shell; viewer drop; Add to show; drawer removed |
| `scripts/verify-shell.mjs` and the per-screen scripts (modify) | end-to-end checks |

---

### Task 1: The show keeps looks nothing plays

**Files:**
- Modify: `src/map/show.ts` (ShowDocument, `validateShow` ~377–430, `playedBy` ~500)
- Modify: `src/map/editor.ts` (`dropUnplayed` 183, the `playedBy` filters at ~456, 638, 668, 840, 970; `EditAction`)
- Modify: `src/perform/grid-edit.ts:10-15` (`savedShow`)
- Test: `tests/looks-kept.test.ts`

**Interfaces:**
- Produces:
  - `ShowDocument.kept?: string[]` — ids of instrument looks and videos the library keeps even when nothing plays them. Absent means none. Written only when non-empty.
  - `inShow(show: Pick<ShowDocument,'shapes'|'scenes'|'performance'|'kept'>, id: string): boolean` — `playedBy(show, id) || show.kept?.includes(id)`.
  - New `EditAction`s:
    - `{ type: 'addLook'; sourceId: string; project: Project }` — adds a kept look. Refusals: `'too-many-sources'`, `'too-many-layers'`, `'bad-composition'`.
    - `{ type: 'keepLook'; sourceId: string; keep: boolean }` — `keep: false` on a look nothing plays removes it.
    - `{ type: 'renameLook'; sourceId: string; name: string }` — sets `project.name` (cleaned with `cleanName`, 1–80 characters, else refused `'bad-name'`), bumps `revision`.
    - `{ type: 'duplicateLook'; sourceId: string; newId: string }` — a kept copy named `"<name> copy"`.
    - `{ type: 'removeLook'; sourceId: string }` — refused `'in-use'` when `playedBy` is true; otherwise removed from `sources` (or `videos`) and `kept`.
  - `setContent` gains `{ kind: 'look'; sourceId: string }`: the shape plays that existing look (shared). Refused `'not-found'` for an unknown id.

- [ ] **Step 1: Write the failing tests** in `tests/looks-kept.test.ts` (use `createShow`, `applyEdit`, `validateShow`, `presetComposition` from `src/map/editor`):

```ts
test('a kept look survives with nothing playing it, through edits, save and reopen', () => {
  let show = edit(createShow(), { type: 'addLook', sourceId: 's1', project: presetComposition(PRESET, 1)! });
  assert.deepEqual(show.kept, ['s1']);
  show = edit(show, { type: 'addRectangle', id: 'a', a: { x: .1, y: .1 }, b: { x: .4, y: .4 }, colour: '#fff' });
  assert.equal(show.sources.length, 1);
  assert.equal(savedShow(show).sources.length, 1);
  assert.equal(validateShow(JSON.parse(JSON.stringify(show))).show.sources.length, 1);
});
test('a show saved before this change opens the same and writes no kept field', () => {
  const { show } = validateShow(JSON.parse(readFileSync('tests/fixtures/formats/show-v9.formshow', 'utf8')));
  assert.equal('kept' in show, false);
});
test('kept ids that name nothing are dropped on open', () => { /* kept: ['ghost'] → undefined, repaired true */ });
test('removeLook is refused while a shape or a clip plays it, and works once nothing does', () => { /* reason 'in-use' */ });
test('unkeeping a look nothing plays removes it; unkeeping a played look leaves it', () => {});
test('the 65th look is refused with too-many-sources', () => {});
test('renameLook changes project.name and revision; an empty name is refused', () => {});
test('duplicateLook makes a kept copy with its own id and "copy" in the name', () => {});
test('setContent look: the shape plays the existing look, and the look it left goes unless kept', () => {});
test('a kept look nothing plays is not in the show sent to the wall', () => { /* the WireShow builder: sources and clipSourceIds exclude it */ });
```

- [ ] **Step 2: Run** `npx tsx --test tests/looks-kept.test.ts` — expected: FAIL (unknown action `addLook`).
- [ ] **Step 3: Implement.** Add `kept` and `inShow` to `show.ts`; in `validateShow` read `kept` as an array of known ids (max 64, deduplicated), then prune with `inShow`. Replace every pruning `playedBy(...)` filter in `editor.ts` and `grid-edit.ts` with `inShow(...)` (the *counting* uses at ~456, 638, 668, 840 decide whether a look "goes": a kept look never goes). Add the actions and the `'look'` content kind. Find the function that builds `WireShow` (grep `clipSourceIds`) and keep it on `playedBy`.
- [ ] **Step 4: Run** `npm test` — expected: all pass, `tests/formats.test.ts` snapshots unchanged.
- [ ] **Step 5: Commit** `feat: a show keeps looks that nothing plays yet`

### Task 2: The library's list

**Files:**
- Create: `src/looks/looks.ts`
- Test: `tests/looks-list.test.ts`

**Interfaces:**
- Consumes: `ShowDocument`, `inShow`, `LIVE_SOURCE_ID`, `isVideoId`; `PRESETS` and `KIND_LABELS` (`src/core/project.ts`, `src/core/library.ts`).
- Produces:

```ts
export type LibraryChip = 'all' | 'show' | 'presets' | 'media' | 'camera';
/** value is the drag payload: 'look:<sourceId>' | 'video:<videoId>' | 'preset:<presetId>' | 'live'. */
export interface LibraryEntry { value: string; name: string; group: string; chip: Exclude<LibraryChip, 'all'>; uses: number; revision?: number }
export interface Use { kind: 'shape' | 'clip'; id: string; name: string }
export function whereUsed(show: ShowDocument, id: string): Use[];
export function showEntries(show: ShowDocument): LibraryEntry[];   // looks then videos, in show order; group 'This show'; name = project.name or video name
export function libraryEntries(show: ShowDocument): LibraryEntry[]; // showEntries, then { value: 'live', name: 'Camera', chip: 'camera' }, then every preset (group = KIND_LABELS)
export function filterEntries(entries: LibraryEntry[], chip: LibraryChip, query: string): LibraryEntry[]; // case-insensitive on name and group; '' matches all
```

- [ ] **Step 1: Write the failing tests:** a show with one look played by two shapes and one clip gives `uses: 3` and `whereUsed` names all three in shapes-then-clips order; a kept, unplayed look has `uses: 0`; a clip in a Map scene counts (use `playedBy`'s own rules, so a look only a scene plays is `uses >= 1`); `filterEntries(e, 'show', '')` returns only show looks and videos; `filterEntries(e, 'all', 'mer')` matches "Meridian" in name or group; an empty show gives `showEntries(...) === []` and `libraryEntries` still lists Camera and the presets.
- [ ] **Step 2: Run** `npx tsx --test tests/looks-list.test.ts` — expected: FAIL (module not found).
- [ ] **Step 3: Implement** the five functions as pure functions.
- [ ] **Step 4: Run** the test — expected: PASS.
- [ ] **Step 5: Commit** `feat: the library's list of looks, with where each is used`

### Task 3: The show, reachable from the shell

**Files:**
- Modify: `src/ui/useMap.ts` (session at ~117–171, `useMap` at ~459)
- Test: `tests/show-access.test.ts`; `scripts/verify-shell.mjs`

**Interfaces:**
- Produces (module-level exports of `src/ui/useMap.ts`):

```ts
export function currentShow(): ShowDocument;                 // the session's show; createShow() before load
export function showLoaded(): boolean;
export function onShowChange(listener: () => void): () => void; // called after every state change: edit, undo, redo, load, Studio edit
/** One edit from outside Map. Saved and sent to the wall exactly as Map's own dispatch does. Returns the refusal reason, or null. */
export function editShow(action: EditAction): string | null;
```

- [ ] **Step 1: Write the failing unit test** using `mapSessionForTest` (already exported at ~415): `editShow({ type: 'addLook', ... })` changes `currentShow()`, calls the listener once, and returns null; a refused edit returns its reason and calls no listener; undo afterwards restores the show and calls the listener.
- [ ] **Step 2: Run it** — expected: FAIL (`editShow` is not exported).
- [ ] **Step 3: Implement.** One private `setState(s, next)` that every writer of `s.state` goes through (there are several: the hook's reducer bridge, `studioEdit`, `applyClipDraft`, `dropShowOnlyClips`); it notifies listeners. `editShow` runs `mapReducer`, then the same save (`s.saver.save`) and `pushToWall` the hook's dispatch runs. During a running Perform show `editShow` refuses with `'show-running'` any action other than `addLook`, `keepLook`, `renameLook`, `duplicateLook`. If the show is loaded inside the `useMap` hook rather than in `mapSession()`, move the load into the session so it happens at app start (the hook then only subscribes).
- [ ] **Step 4: Add a `verify-shell.mjs` check:** save a show with one shape playing a preset, restart the app, stay on Create, and assert `window.__studioTest.showLooks()` (a test hook returning `showEntries(currentShow()).length`) is 1 without ever opening Map.
- [ ] **Step 5: Run** `npm test && npm run test:shell && npm run test:map && npm run test:perform` — expected: all pass.
- [ ] **Step 6: Commit** `refactor: the show can be read and edited from outside Map`

### Task 4: Thumbnails for show looks

**Files:**
- Modify: `src/ui/lookPreviews.ts`
- Test: `tests/look-preview-keys.test.ts`

**Interfaces:**
- Produces:
  - `previewKey(entry: LibraryEntry): string` — `'preset:<id>'` for presets, `'look:<id>:<revision>'` for show looks, so an edited look gets a fresh still.
  - `LookPreviews.stillOf(key: string, project: Project): Promise<string | null>` — as `still(id)`, for any composition. The cache holds at most 96 stills; the oldest goes first.
  - `LookPreviews.playProject(key: string, project: Project, target: HTMLCanvasElement): void` — as `play(id, target)`.
- Videos and Camera have no render: the panel shows the look's name on a neutral tile (Task 5).

- [ ] **Step 1: Write the failing test** for `previewKey` and for the cache bound (export a small pure `remember(cache: Map<string,string>, key, url, limit)` helper and test that the 97th insert drops the first).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**, reusing the existing queue so presets and show looks share one renderer and one job at a time. **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `feat: stills and hover previews for the show's own looks`

### Task 5: The library panel, docked on every workspace

**Files:**
- Create: `src/ui/shell/Library.tsx`, `src/ui/shell/library.css` (in `@layer shell`)
- Modify: `src/ui/App.tsx` (shell layout ~589–673), `src/ui/useWorkspace.ts` (session layout), the command module that holds `view.library` (`src/commands/studio-commands.ts:35`)
- Test: `scripts/verify-shell.mjs`; `tests/commands-all.test.ts`

**Interfaces:**
- Consumes: `libraryEntries`, `filterEntries`, `whereUsed` (Task 2); `currentShow`, `onShowChange`, `showLoaded` (Task 3); `LookPreviews`, `previewKey` (Task 4); `statusStore`.
- Produces:
  - `<Library mode={Workspace} />` — an `<aside class="lib" aria-label="Library">` between the workspace's left edge and its centre, the same on all four workspaces.
  - Session state (per machine, in `useWorkspace`): `libraryShown: boolean` (default true), `libraryWidth: number` (default 232, range 184–360), `libraryChip: LibraryChip`.
  - Command `view.library` ("Library", key L) is enabled on every workspace and toggles `libraryShown`. Collapsed, the panel is a 28 px strip with one "Library" button.
  - Each entry is a `<button class="lib-item" draggable data-look={entry.value}>`; drag wiring arrives in Task 6.

Layout, top to bottom: search field (24 px, placeholder "Search"); chips All · This show · Presets · Media · Camera; a grid of tiles 2 across at the default width. A tile is a 16:9 still, the name (12 px, one line, ellipsis), and for show looks a count ("3 uses", or "Not used"). Hovering a tile plays its preview in place and puts the entry's name and group in the status line. The width is dragged at the panel's right edge and remembered. Empty states: "No looks yet. Drag a preset onto a shape or a cell." under This show; "Nothing matches." for a search with no result.

- [ ] **Step 1: Write the failing shell checks:** on each of the four workspaces exactly one `aside.lib` is visible; L hides it and L shows it again, and typing "l" in the project name does neither; the chip "This show" on an empty show shows the empty state text above; after the Task 3 fixture show is loaded, This show lists one tile with "1 use"; search "zzzz" shows "Nothing matches."; at the 960 × 640 minimum window the panel is collapsed by default and the centre keeps at least 480 px.
- [ ] **Step 2: Run** `npm run test:shell` — expected: FAIL on the first new check.
- [ ] **Step 3: Implement** the component and CSS to the rules in Global Constraints; subscribe with `useSyncExternalStore(onShowChange, currentShow)`. Create's existing popover drawer stays for now (it is folded in by Task 10); in Create the old "Open library" button keeps working.
- [ ] **Step 4: Run** `npm test && npm run test:shell && npm run test:workspace && npm run test:ui` — expected: all pass (update layout measurements in `verify-workspace-ui.mjs` only where the new panel legitimately moves the centre, and say which in the commit).
- [ ] **Step 5: Screenshots** at 1440 × 900 of each workspace with the panel open to `work/shell/library/{create,camera,map,perform}.png`.
- [ ] **Step 6: Commit** `feat: one library panel on every workspace`

### Task 6: Drag a look onto a cell, a shape or the stage

**Files:**
- Create: `src/looks/drag.ts`
- Modify: `src/ui/PerformGrid.tsx` (11–12, 126, 157–162), `src/ui/PerformPanel.tsx` (`fillCell` ~131), `src/ui/MapPanel.tsx` (~816 drop handler; hit test as at ~653), `src/ui/MapShapeList.tsx`, `src/ui/mapActions.ts` (`play` at 87), `src/ui/shell/Library.tsx`
- Test: `tests/looks-drag.test.ts`; `scripts/verify-shell.mjs`

**Interfaces:**
- Produces (`src/looks/drag.ts`):

```ts
export const LOOK_DRAG = 'application/x-formfield-look';   // moved here from PerformGrid.tsx, same string
export type LookRef = { kind: 'look'; sourceId: string } | { kind: 'video'; videoId: string } | { kind: 'preset'; presetId: string } | { kind: 'live' };
export function parseLook(value: string): LookRef | null;   // 'look:x' | 'video:x' | 'preset:x' | 'live'; anything else null
export function startLookDrag(e: DragEvent | React.DragEvent, value: string): void; // sets the data, effectAllowed 'copy', and document.body.dataset.dragLook = '1'
export function endLookDrag(): void;                        // removes the attribute; also called on window 'dragend' and 'drop'
```

- Behaviour per target:
  - **Perform cell** (`fillCell`): `look` and `video` place a new clip that names the existing id (no copy, no new source) through `setPerformance` + `placeClip`; `preset` and `live` behave as now. Cells still refuse drags while the show runs.
  - **Map stage and shape-list row**: the shape under the pointer (topmost shown, unlocked) gets `setContent` `{ kind: 'look', sourceId }`, `{ kind: 'video', ... }` for an existing video id, or the existing preset and live paths via `act.play`. A drop on no shape, a locked or a hidden shape does nothing and the status line says "Drop on a shape." The existing room-photo file drop keeps working (files are not `LOOK_DRAG`).
  - While `body[data-drag-look]` is set, valid targets get the class `drop-ok` (a 1 px `--ff-accent` outline) and the one under the pointer `drop-over` (2 px); everything else in the centre dims to 60%.
  - A full show: the edit's refusal `too-many-sources` reads "The show is full. It can hold 64 looks." in the status line.

- [ ] **Step 1: Write the failing unit tests** for `parseLook` (each form; `''`, `'look:'`, `'preset'`, `'x:y'` give null) and for a pure `clipForLook(ref, name)` helper if one is extracted.
- [ ] **Step 2: Write the failing shell checks** (use Playwright `dragTo` on real elements): drag a preset tile onto a Perform cell, then drag the resulting This-show tile onto a second cell: the show has **one** source and two clips, and the tile reads "2 uses"; in Map, drag that tile onto a rectangle: `shape.sourceId` equals the same id and the tile reads "3 uses"; drag it onto empty stage: nothing changes and no element keeps `drop-ok` or `drop-over`; press Escape mid-drag: `body` has no `data-drag-look`.
- [ ] **Step 3: Run** — expected: FAIL. **Step 4: Implement.**
- [ ] **Step 5: Run** `npm test && npm run test:shell && npm run test:map && npm run test:perform` — expected: all pass.
- [ ] **Step 6: Commit** `feat: drag a look from the library onto a cell or a shape; it plays by reference`

### Task 7: Create edits the show's looks

**Files:**
- Modify: `src/ui/useMap.ts` (`beginStudioEdit` ~251), `src/ui/App.tsx` (`editShapeInStudio` ~415, the shape-edit bar, the studio toolbar ~594, the preview stage ~625), `src/ui/studio-edit.ts`
- Test: `tests/studio-edit.test.ts` (existing tests of `stashStudio` live in the suite; add here), `scripts/verify-shell.mjs`

**Interfaces:**
- Consumes: `editShow`, `currentShow` (Task 3); `parseLook`, `LOOK_DRAG` (Task 6).
- Produces:
  - `beginLookEdit(sourceId: string, draft: boolean): { project: Project; shapeName: string } | null` in `useMap.ts` — as `beginStudioEdit` with no shape; the name is the look's `project.name`.
  - `ShapeEdit.from` gains `'library'`; leaving the edit returns to Create with Studio's own composition restored, as `closeShapeEdit('studio')` does.
  - In `App.tsx`: `editLook(sourceId: string): void`, and a toolbar button **Add to show** (Create only, hidden while a look is being edited): runs `editShow({ type: 'addLook', sourceId: newId, project: validateProject(projectRef.current) })`, then `editLook(newId)`. Refusals read in the status line.
  - The Create viewer is a drop target: `look` → `editLook`; `preset` → `addLook` with `presetComposition(id, seed)` then `editLook`; `video` and `live` → status line "Open Camera or Map to play that."
  - Double-click on a This-show tile in Create does the same as dropping it on the viewer.
  - The edit bar reads `<look name> · <n> uses` and, when a wall is open and the look is on it, the word "On projector" in `--ff-live`.
  - During a running show `editLook` opens a draft (`draft = performService().running`), exactly as `editShapeInStudio` decides today; one draft at a time.

- [ ] **Step 1: Write the failing shell checks:** in Create, Add to show adds one tile under This show named after the composition, and the edit bar shows its name and "Not used"; change a slider: the look's `revision` goes up and (after dragging the tile onto a Map shape) the Map shape shows the change with no further step; leave with ⌘3 and return with ⌘1: Studio's own composition is back; with a Perform show running, double-clicking a tile opens a draft (the bar shows Apply and Discard) and the wall's source revision does not change until Apply.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** by generalising `editShapeInStudio` (one function, three callers: Map, Perform, library).
- [ ] **Step 4: Run** `npm test && npm run test:shell && npm run test:perform && npm run test:ui` — expected: all pass.
- [ ] **Step 5: Commit** `feat: Create opens and edits the show's looks; Add to show`

### Task 8: Rename, Duplicate, Delete, Show where used, Make unique

**Files:**
- Modify: `src/ui/shell/Library.tsx`, `src/ui/PerformGrid.tsx` (CellMenu ~52–90), `src/ui/PerformPanel.tsx` (`duplicate` ~156)
- Test: `scripts/verify-shell.mjs`; `tests/perform-grid-edit.test.ts` if the menu's action is extracted

**Interfaces:**
- Consumes: `renameLook`, `duplicateLook`, `removeLook`, `keepLook` (Task 1); `whereUsed` (Task 2); `editShow` (Task 3); `MapMenu` (`src/ui/MapMenu.tsx`) for the menu itself.
- Produces:
  - Right-click (and the menu key) on a This-show tile opens a menu, in this order: **Rename**, **Duplicate**, **Delete**, then **Show where used**. Rename edits the name in place (Enter commits, Escape cancels).
  - Delete on a used look does nothing and the status line says `Used by <first two names>[ and N more]. Clear those first.` Delete on an unused look removes it at once, and Undo (⌘Z in Map or Perform) brings it back.
  - Show where used lists the uses in the status line and, in Map, selects the shapes that play it; in Perform, selects the first cell.
  - Perform's clip menu gains **Make unique**, shown only when another clip or a shape plays the same look: it gives the clip a copy of the look (the existing `duplicate` path without opening Create). During a show it is disabled with the title "End the show to make this unique."

- [ ] **Step 1: Write the failing shell checks** for each of the five actions, including Delete refused on a used look, Rename reaching the Create edit bar while that look is open, and Make unique turning "2 uses" into two tiles of "1 use".
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npm test && npm run test:shell && npm run test:perform` — PASS.
- [ ] **Step 5: Commit** `feat: rename, duplicate, delete and find a look from the library; Make unique on a clip`

### Task 9: Retire Perform's looks aside and Map's look browser

**Files:**
- Modify: `src/ui/PerformPanel.tsx` (`LOOKS` 31–35, the `pf-looks` aside ~314–324, `looksOpen`), `src/ui/perform.css`, `src/ui/MapPanel.tsx` (`looksOpen`, 827), `src/ui/MapDetails.tsx` (`onOpenLooks`), delete `src/ui/MapLookBrowser.tsx`
- Modify: `scripts/verify-perform.mjs`, `scripts/verify-map.mjs`, `scripts/verify-shell.mjs` (they click these pickers today)

**Interfaces:**
- Consumes: the library panel's session state (Task 5).
- Produces:
  - A module-level `librarySelect: { target: { kind: 'cell'; row: number; zone: number } | { kind: 'shape'; id: string } | null }` with `setLibraryTarget(target)` in `src/ui/shell/Library.tsx`. While a target is set, a **click** on a tile fills it (the same paths as a drop in Task 6) and the panel's header reads the target's name ("Scene 1 · Zone 2", or the shape's name). The target clears when the selection does.
  - Perform: clicking an empty cell selects it, shows the library if hidden, and sets the target. "Video…" stays reachable as a **Video** button at the top of the Media chip (it opens the file chooser, as `fillCell(…, 'video')` does now).
  - Map: the Details card's "Looks" button shows the library and sets the selected shape as the target. The shape's own fills (Its colour, Grid pattern, Image…) stay as buttons on the Details card; they are not looks.
  - During a running show a click still fills the chosen cell (as today); drags stay refused.

- [ ] **Step 1: Update the three scripts' steps** that used the old pickers to use the library, and add: with a cell selected, clicking a preset tile fills it and the header names the cell; with no target, a click only selects the tile and the status line says "Pick a cell or a shape first, or drag."
- [ ] **Step 2: Run** `npm run test:perform && npm run test:map` — expected: FAIL (the old pickers still answer).
- [ ] **Step 3: Remove** the aside, the browser and their CSS; wire the target.
- [ ] **Step 4: Run** `npm test && npm run test:shell && npm run test:map && npm run test:perform` — expected: all pass. `grep -rn "pf-looks\|MapLookBrowser" src` prints nothing.
- [ ] **Step 5: Commit** `refactor: Perform and Map pick looks from the library; their own pickers are gone`

### Task 10: Create's drawer folds into the panel

**Files:**
- Modify: `src/ui/App.tsx` (the `library-drawer` popover 601–613, the "Open library" tool button ~622, `escape` ~389, `workspace.library*` uses), `src/ui/useWorkspace.ts`, `src/ui/shell/Library.tsx`, `src/ui/styles.css` (drawer rules)
- Modify: `scripts/verify-workspace-ui.mjs`, `scripts/verify-ui.mjs`, `scripts/verify-projection-media-ui.mjs`, `scripts/verify-shell.mjs` (every step that opens the drawer)

**Interfaces:**
- Produces:
  - `<Library mode create={{ instruments: ReactNode; presets: ReactNode; search: string; onSearch(q: string): void }} />`. In Create only, two more chips appear first: **Instruments** (adds a layer, today's instrument list) and **Layer presets** (today's Presets tab with its filter, applied to the selected layer). Their content is the existing JSX, moved, not rewritten; the panel's search field drives `librarySearch`.
  - The popover drawer, its button and `workspace.library` / `libraryButton` / `libraryOpen` are removed. `view.escape` no longer closes a library (it closes the variation popover, then leaves focus mode).
  - Focus mode (F) hides the panel with the rest of the layout and restores it.

- [ ] **Step 1: Update the scripts** to reach instruments and presets through the panel (`aside.lib` → chip "Instruments" / "Layer presets"); keep every existing assertion about what adding an instrument or applying a preset does.
- [ ] **Step 2: Run** `npm run test:workspace` — expected: FAIL. **Step 3: Move** the content and remove the drawer.
- [ ] **Step 4: Run** `npm test && npm run test:shell && npm run test:ui && npm run test:workspace && node scripts/verify-projection-media-ui.mjs` — expected: all pass; `test:workspace` three times in a row.
- [ ] **Step 5: Commit** `refactor: Create's library drawer is part of the one library panel`

### Task 11: Words, README and final screenshots

**Files:**
- Modify: `README.md` ("What moved in this build", the workspace section), `scripts/verify-shell.mjs`
- Output: `work/shell/final/{create,camera,map,perform,library-drag}.png`

- [ ] **Step 1:** README: add to "What moved in this build": the library is one panel on every screen (L); a look dragged from it plays by reference; Add to show; Make unique. Remove every mention of Perform's Looks panel and Map's look browser.
- [ ] **Step 2:** Read every new string on screen against the Words rules in Global Constraints and fix any that break them. `grep -rn "!\"\\|magic\\|smart" src/ui/shell src/looks` prints nothing.
- [ ] **Step 3:** Run every check and record the results: `npm test`, `npm run build`, `test:shell`, `test:ui`, `test:map`, `test:perform`, `test:live`, `test:workspace` ×3, `node scripts/verify-projection-media-ui.mjs`.
- [ ] **Step 4:** Retake the four workspace screenshots at 1440 × 900 with the panel open, plus `library-drag.png` taken mid-drag over the Perform grid showing the target highlight.
- [ ] **Step 5: Commit** `docs: the library panel and shared looks`

---

## Calls made in this plan that the user should check

1. **Stage 4 is split.** This plan is the visible part (shared looks, the library). One show file, the importers and the document store follow in their own plans. Until then Create still has its own composition and `.formfield` file beside the show; **Add to show** is the bridge.
2. **The show keeps looks nothing plays** (`kept`). A show saved by this build and opened in 0.17 loses only those unplayed looks; everything on a shape or in a clip opens as before.
3. **Create's Instruments and Layer presets live in the same panel**, as two chips that appear only in Create.
4. **A shape's own fills are not looks.** Its colour, Grid pattern and Image stay on Map's Details card.
5. **No drag library is added.** Native drag and drop is already used by the Perform grid and is enough for these targets.
6. **The spec says stages 4–7 are re-checked against the party feedback before they start.** Building this before 6 December goes against that line; it stays on the branch either way.
