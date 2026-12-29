# Create on Rail (stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create's rack becomes the Rail rack of the spec; Camera, Map and Perform keep their look.

**Architecture:** The view is forked, not the logic. `DeviceRack` keeps carrying, dropping, solo, menus, editor and keys; with `place="create"` it lays its devices out by a new pure room rule and draws them with `RailDevice`. A device draws its sliders itself from the setting definitions. Menus stay where they are written today (`LayerShapeControls`, `EffectSettings`), because choosing one can have side effects; each is moved to its place in a column with a portal. What is neither goes to Options.

**Tech Stack:** Electron, React 19, TypeScript, plain CSS in `@layer shell`, `node:test`, Electron scripts in `scripts/verify-*.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-28-smoother-controls-design.md`

## Global Constraints

- Rack 244 px high; dials 276, rail 28, + 40, gap 4; every column one width, never under 132; rows 34.
- 240 px of travel is a whole slider, 200 a knob, 140 an upright amount; Shift ×10 finer; rests 5 px on usual; a press changes nothing; Esc undoes the drag; one undo step.
- No slider, dial, link or Random changes which settings Main shows, or moves a control.
- Names 12 px, dial names 11 px, at least 4.5:1; anything pressed is at least 28 px.
- Every setting stays reachable. No key, saved value, link or dial set changes.
- Only the 240 px travel and the numbers reach Camera and Map.
- Commit after each task on `smooth-controls`. No merge, push or install.

## Review Focus

1. A file saved before this: opens with the same picture and the same effects, no Colour device lost that the file listed (Task 2, 4).
2. A damaged or foreign `usual` field, or damaged Keep/Take-out storage: ignored, the file still opens (Task 2, 3).
3. A setting at a value off its step grid (looks have them): shows as unchanged, and double-click brings back exactly that value (Task 2, 6).
4. Picking a menu that adds or removes settings while All is open, or while assigning: nothing doubled, nothing lost (Task 5).
5. 13 effects at 1280 wide: rails scroll sideways, dials and Main stay (Task 3).

---

### Task 1: The lists and Main

**Files:** Create `src/rack/main-lists.ts` (data by setting key: Main for 45 instruments, Meridian, Image and 3 modes; strongest-first order; two columns for 43 effects), `src/rack/rail.ts`, `tests/rail.test.ts`.

**Produces:** `interface Place { name?: string; keys: string[] }`; `mainPlaces(layer, dials: Dial[], pins?: { kept: string[]; out: string[] }): Place[][]` (four columns, empty ones kept as `[]`); `waitingGroups(layer, main): { title: string; keys: string[] }[]`; `effectColumns(layer, id): { one: string[]; two: string[]; rest: string[] }`; `flowRows(groups, rows): Cell[][]`.

- [ ] Tests, over 45 starts, all built-in looks and all effects in each mode: every listed key exists; ≤6 per column, ≤5 in Colour; every dial's setting is in Main; Main + waiting holds each `deviceDefinitions` key exactly once; moving any slider to its ends leaves `mainPlaces` the same; `one` is ≤4 with an amount, else ≤6; `two` ≤6.
- [ ] Implement by porting `work/ui-directions/modern/main-rule.ts` to keys; pass; commit.

### Task 2: Usual, and numbers

**Files:** Create `src/core/usual.ts`, `src/rack/units.ts`, `tests/usual.test.ts`, `tests/units.test.ts`. Modify `src/shared/types.ts` (`Layer.usual?: Record<string, number>`), `src/core/project.ts` (`applyPreset`, `validateLayer`), `src/rack/dials.ts` (`dialState.read`).

**Produces:** `usualOf(layer, d): number`; `lookUsual(kind, params): Record<string, number> | undefined`; `unitsOf(d): { show(value): string; plain(value): string; parse(text): number | null }`.

- [ ] Tests: a fresh instrument and every look differ from usual in no setting; an effect just added neither, its amount aside; a damaged field is dropped and the layer opens; show → parse → show is the same text for every definition of every instrument; −100…100, 45°, ×2, 6 and Size 100% as in the spec.
- [ ] Implement; `npm test`; commit.

### Task 3: The room rule and what is remembered

**Files:** Create `src/rack/room.ts`, `tests/room.test.ts`. Modify `src/ui/rack/rack-store.ts` (`pins` by instrument in `formfield-rack-main-v1`, and `heldSets`, the dials as they were when Assign was pressed), `src/rack/knobs.ts` (Create only: middle row follows Main, Colour only when listed).

**Produces:** `railRoom({ width, dials, main, effects: { id, two, face }[], recent, face, waiting }): { column: number; open: Set<string>; two: Set<string>; face: boolean; extra: number; faces: Set<string>; scrolls: boolean }`.

- [ ] Tests: the spec's table (1280, 1512, 1920 with two and six effects); 0 and 13 effects; no dials; the last opened comes first; columns fill the width exactly; damaged pins are ignored.
- [ ] Implement; commit.

### Task 4: Sliders

**Files:** Create `src/ui/rack/RailRow.tsx`, `src/ui/shell/rail.css`. Modify `LayerControls.tsx` (`Parameter` and `ChoiceParameter` in a rail; reset to usual; `plain` for what is not a layer setting), `slider-grab.ts`, `RackDial.tsx` (the knob), `tests/slider-grab.test.ts`.

- [ ] Tests: travel 240 whatever the width; Shift; rests on usual; Esc puts back the value and leaves no undo step.
- [ ] Implement, with the marks for movement and links drawn outside React in one shared frame loop; commit.

### Task 5: The devices

**Files:** Create `src/ui/rack/RailDevice.tsx`, `src/ui/rack/RailDials.tsx`, `src/ui/PalettePicker.tsx`. Modify `DeviceRack.tsx`, `App.tsx` (layer copy and delete as menu entries), the raw selects in `LayerControls.tsx` (to `ChoiceParameter`).

- [ ] Thin slice first: the instrument with Main and All for Cathedral, Kaleidoscope, Surface Fold, Oil Slides and Meridian.
- [ ] Check in the running app (`scripts/verify-rail.mjs keys`): for 45 starts, every mode and a sample of looks, the settings drawn with All open equal `deviceDefinitions`, each once.
- [ ] Then effects, folded amounts, Layer, dials and Assign, pictures, Options; commit after each.

### Task 6: Prove it

**Files:** Modify `scripts/rack-kit.mjs`, `verify-rack.mjs` and the other scripts that open Create's rack. Create `scripts/verify-rail.mjs`.

- [ ] `verify-rail.mjs`: every instrument at 1280×720 and 1512×900 with none, two and six effects: no name cut, nothing outside the rack, picture and Main the same with All open; double-click on an off-grid look value; Assign; keep and take out; old file.
- [ ] `npm test`, `npm run build`, suites rack, shell, map, ui, midi-follow, steady, workspace-ui, live-ui. Camera and Map screenshots beside the ones taken before; drag speed with a show playing no slower.
- [ ] Look at the screenshots. Give Greg a test copy with its own data folder.
