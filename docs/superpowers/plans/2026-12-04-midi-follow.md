# MIDI follow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a MIDImix, the 24 knobs follow the selected Map shape or Perform clip (pins first, then the most useful settings), with an overlay showing what every control does and a right-click "Map MIDI" to pin a knob by hand.

**Architecture:** One pure function, `knobLayout`, turns a layer into 24 knob slots. Map's existing auto-map (`mapMidiBindings`) and a new Perform hook both read it and edit through the existing `setSourceLayer` edit with the existing pickup (`MapMidiPickup`). A small store publishes the live layout to one overlay component. Hand pins are a new optional table on the show, written by an undoable edit.

**Tech Stack:** TypeScript, React 19, Vite, Electron, Web MIDI, `node:test` via `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-midi-follow-design.md`

## Global Constraints

- Work only on branch `midi-follow` (this folder). Do not touch `main`, and do not touch `/Applications/Form & Field.app`. Merging needs Greg's say-so.
- No new dependencies. Web MIDI stays non-system-exclusive.
- MIDImix only. Other controllers keep MIDI learn on the `~` button.
- Perform keeps its faders (zone brightness) and amber and red launch buttons exactly as they are. Map keeps Fader 1 (brightness) and Fader 2 (soft edge); Map faders 3–8 stay unused.
- Knob n is strip `n % 8`, row `floor(n / 8)`; its CC is `MIDIMIX_STRIP_CCS[strip] + row` (`src/react/midimix.ts`).
- Positions never slide: a setting that is only temporarily unavailable (a link or animation drives it) leaves its knob empty where it is. Settings that can never move live (structural, momentary, not `reactable`, and on Perform Meridian safety settings) are dropped when the layout is built.
- Morphogen mode, when on, owns the CCs in `midimixInputs(MIDIMIX_MAP)` and the amber and red buttons: those slots are dropped, on Map and on Perform (`withoutMorphogen`).
- Pickup always: a knob changes a setting only after it reaches or crosses the setting's value. Changing the selection resets pickup.
- Losing the MIDImix leaves every value where it is.
- UI: short labels, no decoration, existing styles and `MapMenu`.
- `npm test` and `npm run build` stay green after every task.

## Review Focus

- A layer with fewer settings than slots, or none usable (e.g. an image with only brightness): empty slots, inert knobs, no crash. (Task 1)
- Selection changes while a knob is mid-turn: nothing jumps; the new selection waits for pickup. (Task 2, Task 3)
- A setting becomes linked or animated while selected: only that knob goes empty, no other knob changes job. (Task 1, Task 2)
- A second MIDI device sends the same CC numbers: only the MIDImix port moves settings. (Task 3)
- Hand pins naming a setting the instrument no longer has, the same setting pinned to two knobs, or a damaged or missing `knobPins` in a saved show: loads, drops the bad entries, never crashes. (Task 6)

## File Structure

- Create `src/map/knob-layout.ts`: the pure layout (Task 1). Imported by Map and Perform.
- Modify `src/map/midimix.ts`: knobs come from `knobLayout`; faders unchanged; `MapMidiPickup` gains read access (Tasks 2, 4).
- Create `src/ui/usePerformKnobs.ts`: Perform's knob hook (Task 3). Modify `src/ui/PerformPanel.tsx`, `src/perform/service.ts`.
- Create `src/ui/midi-follow-store.ts` and `src/ui/MidiOverlay.tsx` (+ styles in `src/ui/shell/controls.css` or the file the other shell panels use): the overlay (Tasks 4, 5).
- Modify `src/map/show.ts`, `src/map/editor.ts`: `knobPins` and `setKnobPin` (Task 6).
- Modify `src/ui/LayerControls.tsx`, `src/ui/MacroBar.tsx` / `LiveDials.tsx`, `src/ui/MapMenu.tsx` usage: right-click Map MIDI (Task 7).
- Create `scripts/verify-midi-follow.mjs`; modify `README.md` (Task 8).
- Tests: `tests/knob-layout.test.ts` (new), `tests/map-midimix.test.ts`, `tests/perform-midimix.test.ts`, `tests/perform-knobs.test.ts` (new), `tests/map-show.test.ts`.

---

### Task 1: The knob layout (pure)

**Files:**
- Create: `src/map/knob-layout.ts`
- Test: `tests/knob-layout.test.ts`

**Interfaces:**
- Consumes: `visibleParameterDefinitions(layer)` (`src/core/project`), `pinsOf(layer)` (`src/core/macros`), `reactable(d)` and `activeParameterLink(layer, key)` (`src/map/targets`), `MERIDIAN_SAFETY` (`src/meridian/parameters`), `MIDIMIX_STRIP_CCS` (`src/react/midimix`), `Layer` and `ParameterDefinition` (`src/shared/types`).
- Produces:
  ```ts
  export const KNOB_COUNT = 24;
  export const knobCc: (knob: number) => number;            // strip = knob % 8, row = floor(knob / 8)
  export const knobOfCc: (cc: number) => number | undefined; // inverse; undefined for faders, master, anything else
  export interface KnobSlot { knob: number; cc: number; control: string; layer: number;
    key: string; label: string; min: number; max: number; step: number }
  export interface KnobLayoutOptions {
    layerIndex: number;                       // stamped onto every slot
    finish?: string;                          // the layer's active finish amount, placed first in row 3
    pins?: Readonly<Record<string, string>>;  // hand pins: knob number as string -> setting key
    unavailable?: ReadonlySet<string>;        // temporarily unavailable keys: their knob stays, empty
    perform?: boolean;                        // also drop Meridian safety settings
  }
  export function knobLayout(layer: Layer, options: KnobLayoutOptions): (KnobSlot | null)[]; // always length 24
  ```
  `control` is a short name like `Knob 1 · top` used by the overlay and notes.

- [ ] **Step 1: Write the failing tests** in `tests/knob-layout.test.ts` (use `createLayer(kind)` from `src/core/project`):
  - `knobCc`/`knobOfCc`: `knobCc(0) === MIDIMIX_STRIP_CCS[0]`, `knobCc(8) === MIDIMIX_STRIP_CCS[0] + 1`, `knobCc(9) === MIDIMIX_STRIP_CCS[1] + 1`; `knobOfCc(knobCc(n)) === n` for 0–23; `knobOfCc(MIDIMIX_STRIP_CCS[0] + 3)` (a fader) is `undefined`.
  - Row 1: for each of the 21 `LayerKind`s, `knobLayout(createLayer(kind), { layerIndex: 0 })` has length 24 and its non-null row-1 keys equal `pinsOf(layer)` after the static filter (use `visibleParameterDefinitions` + `reactable`, not momentary, not structural), in pin order, at most 8, starting at knob 0.
  - Rows 2–3 hold no key already in row 1, and no key appears twice anywhere.
  - Static filters: nothing returned has `d.max <= d.min`, is structural or momentary, or fails `reactable`; with `perform: true` no key is in `MERIDIAN_SAFETY` (use a `meridian` layer).
  - `unavailable`: for `fractal`, pass `new Set([row1Key])`: that knob is `null` and every other slot is identical to the call without it (positions never slide).
  - `pins: { '3': 'hue' }` on `surface`: knob 3 is `hue`, `hue` appears nowhere else, and the setting that was on knob 3 now appears on the first free knob after row 1 (or later in row 2) with all other row-1 knobs unchanged.
  - Review focus: a `pins` entry naming a key the layer does not have, and one naming the same key as another pin, produce no slot for the bad one and no throw; a layer with no usable settings (build one by hiding all, or use `image` with a stubbed definitions list) returns 24 `null`s.
  - `finish: 'printMix'` puts `printMix` at knob 16 (row 3, strip 1) when it exists on the layer.

- [ ] **Step 2: Run to verify it fails**
  Run: `npx tsx --test tests/knob-layout.test.ts`
  Expected: FAIL, module `src/map/knob-layout` not found.

- [ ] **Step 3: Implement `src/map/knob-layout.ts`.**
  Build order: (1) static candidates = visible, adjustable definitions in this order: the layer's pins, then the priority picks (move the `CHARACTER` table, the candidate lists and `FINISH_AMOUNTS` out of `src/map/midimix.ts` as one `PRIORITY: Record<LayerKind, readonly string[]>` ordered character, motion, colour, light, finish, then the rest in `visibleParameterDefinitions` order; `echo` is dropped when `!supportsFeedback(layer)` as today); (2) reserve hand-pinned knobs (valid key, not duplicated, defined for the layer), remove those keys from the candidates; (3) row 1 = the first 8 candidates that are pins, left to right, skipping reserved knobs; rows 2–3 fill the remaining free knobs in knob order from the remaining candidates, with `finish` first in row 3; (4) mask: a key in `unavailable` (or failing `activeParameterLink`) becomes `null` at its position. Export `PRIORITY` only if the Map adapter needs it.

- [ ] **Step 4: Run to verify it passes**
  Run: `npx tsx --test tests/knob-layout.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/map/knob-layout.ts tests/knob-layout.test.ts
  git commit -m "MIDI follow: a pure 24-knob layout from pins and priorities"
  ```

### Task 2: Map uses the layout

**Files:**
- Modify: `src/map/midimix.ts` (knob part of `mapMidiBindings`), `src/ui/useMapMidi.ts` (only if the focus key needs the layer index)
- Test: `tests/map-midimix.test.ts`

**Interfaces:**
- Consumes: `knobLayout`, `KnobSlot`, `KnobLayoutOptions` from Task 1.
- Produces: `mapMidiBindings(show, shapeId, sourceId, index, layer?, finish?): MapMidiBinding[]` keeps its exact signature. It now returns Fader 1 and 2 (unchanged) plus one `{ kind: 'param' }` binding per non-null slot (up to 24), with `cc` from the slot. `withoutMorphogen`, `MapMidiPickup` and `useMapMidi` are used unchanged. Keep `mapMidiLayer` and `activeMapMidiFinish`.

- [ ] **Step 1: Update and add failing tests** in `tests/map-midimix.test.ts`:
  - Replace the old fixed-CC assertion for `fractal` with: the knob bindings' keys equal the non-null keys of `knobLayout(fractal, { layerIndex: 0, finish })`, up to 24, and `brightness` and `softEdge` remain on `MIDIMIX_STRIP_CCS[0] + 3` and `[1] + 3`. Keep the finish, `mapMidiLayer` and hidden-layer assertions (a hidden layer returns only the two faders, as now).
  - Keep "preserves explicit MIDI assignments and … link or animation": a CC reserved by an explicit link or trigger is not bound; a setting with a modulation or a `control` link is absent, and no other knob moved to take its place (compare with the call without the link: every remaining binding keeps its `cc`).
  - `withoutMorphogen(bindings, true)` removes every CC in `midimixInputs(MIDIMIX_MAP)` and keeps the others and the faders.
  - Pickup after a selection change (existing test) still passes with a knob binding.

- [ ] **Step 2: Run to verify it fails**
  Run: `npx tsx --test tests/map-midimix.test.ts`
  Expected: FAIL on the new assertions.

- [ ] **Step 3: In `mapMidiBindings`, compute `unavailable`** from `layer.modulations`, `controlled` links and `activeParameterLink`, call `knobLayout(layer, { layerIndex: index, finish, unavailable })`, map slots to `MapMidiBinding`, and drop any whose `cc` is reserved by an on link or trigger (existing `available`). Delete the old `CHARACTER`, `knobs` and candidate code now owned by Task 1.

- [ ] **Step 4: Run the Map tests and the whole suite**
  Run: `npx tsx --test tests/map-midimix.test.ts && npm test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src tests
  git commit -m "MIDI follow: Map's knobs follow the selected shape across all 24"
  ```

### Task 3: Perform's knobs follow the clip

**Files:**
- Create: `src/ui/usePerformKnobs.ts`
- Modify: `src/ui/PerformPanel.tsx` (mount the hook beside `LiveDials`), `src/perform/service.ts` (`applyControls`, add `get screenOpen()`), `src/ui/useMapMidi.ts` (bail while `performService().screenOpen`)
- Test: `tests/perform-knobs.test.ts` (new), `tests/perform-midimix.test.ts`, `tests/perform-service.test.ts`

**Interfaces:**
- Consumes: `knobLayout`, `knobOfCc` (Task 1); `liveTarget` return type (`src/perform/live-dials.ts`); `MapMidiPickup`, `withoutMorphogen`, `mapMidiLayer` (`src/map/midimix`); `EditGrouper`; `morphogenModeOn()`; `studioMidi()`; `isMidimix`.
- Produces:
  ```ts
  // src/ui/usePerformKnobs.ts
  export function performKnobSlots(target: NonNullable<ReturnType<typeof liveTarget>> | null): (KnobSlot | null)[]; // pure: front visible layer, perform: true; 24 nulls for null
  export function usePerformKnobs(map: ReturnType<typeof useMap>, target: ReturnType<typeof liveTarget>): void;
  // src/perform/service.ts
  get screenOpen(): boolean;  // true while at least one watchMidimix() is held (the Perform screen)
  ```
  Behaviour: a CC from the MIDImix input whose knob has a slot edits `{ type: 'setSourceLayer', sourceId: target.sourceId, layer: slot.layer, params: { [slot.key]: value } }` through `map.dispatch`, one edit per animation frame, one `EditGrouper` gesture, merge key `midimix`. It works while the show runs and with the show stopped (selected cell). A learn in progress (`useLearning()`) pauses it. With no target, the knobs do nothing.

- [ ] **Step 1: Write the failing tests:**
  - `performKnobSlots(null)` returns 24 `null`s. For a target built with `liveTarget` over a show whose selected clip plays a `fractal` source: slots equal `knobLayout(frontLayer, { layerIndex, perform: true })`; a multi-layer look uses the front visible layer only; a Meridian target has no safety setting in its slots.
  - `tests/perform-service.test.ts`: `service.control({ kind: 'knob', strip: 0, knob: 0, value: 0.9, hardware: true })` leaves `view().controls.knobs[0][0]` unchanged; the same event without `hardware` still sets it (on-screen copy works); a hardware fader and a hardware master still apply. `screenOpen` is false, true after `watchMidimix()`, false after its release.
  - `tests/perform-midimix.test.ts`: a Send All burst of 33 positions still syncs the faders and the master, and its knob positions change no knob value.
  - With Morphogen mode on, `routeKnob` (and so Perform) ignores every CC in `midimixInputs(MIDIMIX_MAP)` and still takes the others.
  - Review focus: a knob CC arriving from a second input port (not `isMidimix`) edits nothing (test the pure part of the handler if the hook cannot be driven: extract `routeKnob(port, isMidimixPort, cc, slots): KnobSlot | undefined` and test that).

- [ ] **Step 2: Run to verify they fail**
  Run: `npx tsx --test tests/perform-knobs.test.ts tests/perform-service.test.ts tests/perform-midimix.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement.** In `applyControls(events, hardware)`, filter out events with `kind === 'knob'` when `hardware` is true. Add `screenOpen`. Write `usePerformKnobs` modelled on `useMapMidi`'s listener (port check by `isMidimix`, `withoutMorphogen`, `MapMidiPickup`, `requestAnimationFrame` flush, reset on target or layout change). Mount it in `PerformPanel` with `dialTarget`. In `useMapMidi`, return early from the CC handler while `performService().screenOpen`.

- [ ] **Step 4: Run the tests and the suite**
  Run: `npm test && npm run build`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src tests
  git commit -m "MIDI follow: Perform's knobs follow the selected clip"
  ```

### Task 4: Publish the live layout (store)

**Files:**
- Create: `src/ui/midi-follow-store.ts`
- Modify: `src/map/midimix.ts` (`MapMidiPickup` read access), `src/ui/useMapMidi.ts`, `src/ui/usePerformKnobs.ts`
- Test: `tests/midi-follow-store.test.ts`

**Interfaces:**
- Consumes: `KnobSlot` (Task 1); the hooks of Tasks 2 and 3.
- Produces:
  ```ts
  export interface FollowState {
    surface: 'map' | 'perform';
    title: string;                       // the shape or clip name
    note: string | null;                 // e.g. 'Select a clip' when there is no target
    slots: (KnobSlot | null)[];          // 24
    values: (number | null)[];           // current setting value per knob, null when empty
    waiting: boolean[];                  // true until the knob has caught its value (pickup)
    pinned: boolean[];                   // slot comes from a hand pin (Task 6; false until then)
    faders: { label: string }[];         // 8 on Perform ('Zone n'), Fader 1 and 2 on Map
  }
  export function publishFollow(state: FollowState | null): void;  // null when the screen leaves
  export function useFollow(): FollowState | null;
  export function setOverlayOpen(open: boolean): void;
  export function toggleOverlay(): void;
  export function useOverlayOpen(): boolean;
  // MapMidiPickup
  caught(cc: number): boolean | undefined;   // undefined when never moved
  ```

- [ ] **Step 1: Write failing tests:** `publishFollow` then `useFollow` snapshot (use the store's non-React `get` if exposed, or `useSyncExternalStore` through a small helper) returns the published object; publishing `null` clears it; `toggleOverlay` flips; subscribers fire once per change and not for an identical `values` array. `MapMidiPickup.caught` is `undefined` before a move, `false` after a move away from the value, `true` after the knob reaches it.
- [ ] **Step 2: Run to verify it fails.** `npx tsx --test tests/midi-follow-store.test.ts` → FAIL.
- [ ] **Step 3: Implement** the store with `useSyncExternalStore`; add `caught` to `MapMidiPickup`; have both hooks publish on selection, value and pickup changes and publish `null` on unmount. The Map `faders` are `Fader 1 · Brightness`, `Fader 2 · Soft edge`; Perform's are the zone names.
- [ ] **Step 4: Run** `npm test && npm run build` → PASS.
- [ ] **Step 5: Commit** `git add src tests && git commit -m "MIDI follow: publish the live layout for the overlay"`

### Task 5: The overlay

**Files:**
- Create: `src/ui/MidiOverlay.tsx`; add its styles to the shell stylesheet the other panels use (`src/ui/shell/controls.css`).
- Modify: the shell root that mounts the top bar (find where `SoundMidi` is mounted), the keyboard handling that owns shortcuts, `src/ui/shell/ShortcutSheet.tsx`, `src/ui/shell/CommandSearch.tsx` (a command "MIDI map").
- Test: `tests/midi-overlay.test.ts` (pure helpers), `scripts/verify-midi-follow.mjs` comes in Task 8.

**Interfaces:**
- Consumes: `useFollow`, `useOverlayOpen`, `setOverlayOpen`, `toggleOverlay` (Task 4).
- Produces: `MidiOverlay` (no props), a pure `overlayCells(state: FollowState): { row: number; strip: number; label: string; valueText: string; ring: number; state: 'on' | 'empty' | 'waiting' | 'pinned' }[]` (24 cells, row-major) used for rendering and for the test.

- [ ] **Step 1: Write failing tests** for `overlayCells`: 24 cells, row-major, cell 0 is row 0 strip 0; empty slot → `state: 'empty'`, label `''`; a slot with `waiting[i]` → `'waiting'`; `pinned[i]` → `'pinned'`; `ring` is `(value - min) / (max - min)` clamped to 0–1; `valueText` is the value rounded to the setting's step precision.
- [ ] **Step 2: Run to verify it fails.** `npx tsx --test tests/midi-overlay.test.ts` → FAIL.
- [ ] **Step 3: Implement** `overlayCells` and the panel: a 3 × 8 grid of cells (label, small value ring, value), a fader row and a note line ("Select a clip" when `note`). It is a panel that does not cover the stage; it follows the selection live; Esc and the toggle close it. Open from a button beside the top bar's MIDI name and on `⌘M` (first confirm `⌘M` is free in the key handler and the shortcut sheet; if not, use the free key and say so in the sheet). Add a "MIDI map" command to ⌘K search. Short labels, no decoration; follow the surrounding CSS tokens.
- [ ] **Step 4: Run** `npm test && npm run build` → PASS; open the dev build and check the overlay by eye on Map and on Perform (a clip selected, then nothing selected).
- [ ] **Step 5: Commit** `git add src tests && git commit -m "MIDI follow: the controller overlay"`

### Task 6: Hand pins in the show

**Files:**
- Modify: `src/map/show.ts` (`ShowDocument.knobPins?`, load validation), `src/map/editor.ts` (`setKnobPin` edit), `src/map/midimix.ts` and `src/ui/usePerformKnobs.ts` (pass pins to `knobLayout`)
- Test: `tests/map-show.test.ts`, `tests/knob-pins.test.ts` (new)

**Interfaces:**
- Consumes: `knobLayout` option `pins` (Task 1); `EditAction` and its reducer in `src/map/editor.ts`; show loading in `src/map/show.ts` (around the `validatePerformanceSet` call).
- Produces:
  ```ts
  // ShowDocument (optional; show format stays version 9; absent means no pins)
  knobPins?: Partial<Record<LayerKind, Record<string, string>>>;   // kind -> knob number as string -> setting key
  // EditAction
  | { type: 'setKnobPin'; kind: LayerKind; knob: number; key: string | null }  // null clears
  export function knobPinsFor(show: Pick<ShowDocument, 'knobPins'>, kind: LayerKind): Record<string, string>;
  ```
  The edit is undoable like other edits. The wall copy (`WireShow`) does not carry pins.

- [ ] **Step 1: Write failing tests:**
  - `setKnobPin` sets, replaces and clears; pinning a key already pinned on another knob moves it (one key, one knob); `knob` outside 0–23 is refused; undo restores.
  - Load: a show with no `knobPins` loads and `knobPinsFor` returns `{}`; damaged input (`knobPins: 5`, an unknown kind, a knob `"99"`, a non-string key, an empty kind) loads with the bad entries dropped and the good ones kept; save then load round-trips.
  - A pin to a key the kind does not have is kept in the show but yields no slot (covered by Task 1's layout test; assert with `mapMidiBindings`).
  - `mapMidiBindings` with a pin puts that setting on that knob's CC.
- [ ] **Step 2: Run to verify it fails.** `npx tsx --test tests/knob-pins.test.ts tests/map-show.test.ts` → FAIL.
- [ ] **Step 3: Implement** the field, validation (drop, never throw), the edit, and feed `knobPinsFor(show, layer.kind)` into both `knobLayout` callers. Publish `pinned[]` in the Task 4 store.
- [ ] **Step 4: Run** `npm test && npm run build` → PASS.
- [ ] **Step 5: Commit** `git add src tests && git commit -m "MIDI follow: knob pins saved in the show"`

### Task 7: Right-click "Map MIDI"

**Files:**
- Modify: `src/ui/LayerControls.tsx` (Map's setting rows), `src/ui/MacroBar.tsx` (`Dial`, used by Live dials), `src/ui/MapMenu.tsx` entries as used elsewhere (`MenuEntry`), `src/ui/MidiOverlay.tsx` (clear a pin)
- Test: `tests/knob-pin-learn.test.ts` (pure part)

**Interfaces:**
- Consumes: `startLearning`, `stopLearning`, `useLearning` (`src/ui/react-learn.ts`), `reactivity()` (`src/react/engine`), `knobOfCc` (Task 1), `setKnobPin` (Task 6), `MapMenu`.
- Produces: `export function knobFromSignal(signal: string): number | undefined` in `src/map/knob-layout.ts` (`'midi.cc.1.<cc>'` → knob number, else `undefined`); a context-menu hook `useMapMidiMenu(dispatch, kind)` returning `{ onContextMenu(e, key), menu }` that both rows use.

- [ ] **Step 1: Write failing tests** for `knobFromSignal`: a MIDImix knob CC gives its knob number; a MIDImix fader CC, a note signal (`midi.note.1.x`) and another channel (`midi.cc.2.x`) give `undefined`.
- [ ] **Step 2: Run to verify it fails.** `npx tsx --test tests/knob-pin-learn.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Right-click on a setting that can be on a knob (same filter as the layout) opens a menu: **Map MIDI** (then "Move a knob…" while learning; Esc cancels; a non-knob control shows "Move a knob" and keeps waiting), **Clear MIDI** when the setting is pinned. Taking a knob dispatches `setKnobPin`. Clear is also on the overlay cell's menu. Learning pauses both knob hooks (they already read `useLearning()`).
- [ ] **Step 4: Run** `npm test && npm run build` → PASS; check by eye with `window.__studioTest` or the dev build: right-click, Map MIDI, inject a CC, see the knob pinned in the overlay.
- [ ] **Step 5: Commit** `git add src tests && git commit -m "MIDI follow: right-click Map MIDI pins a knob"`

### Task 8: Check the real app, document, hand over

**Files:**
- Create: `scripts/verify-midi-follow.mjs` (model it on `scripts/verify-perform.mjs` and `scripts/verify-map.mjs`; add an npm script `test:midi-follow`)
- Modify: `README.md` (a short "MIDI follow" section and the shortcut), `package.json` (script only)

**Interfaces:**
- Consumes: `MidiInput.inject(bytes)` through the app's test hook (`window.__studioTest`), as the other verify scripts do.

- [ ] **Step 1: Write the script.** It builds, opens the app, and: selects a shape in Map, injects a knob CC from the shape's row-1 knob and checks the setting moved after pickup; selects a clip in Perform, injects a CC and checks the look edit; selects nothing, injects a CC and checks nothing changed; checks hardware Speed, Colour and Audio events no longer change the controls but the faders still do; opens the overlay with `⌘M` and reads 24 cells; pins a knob by the right-click path and checks the overlay marks it.
- [ ] **Step 2: Run it.** `npm run test:midi-follow` → expected: every check prints a pass and exit code 0.
- [ ] **Step 3: Run everything.** `npm test && npm run build && npm run test:perform && npm run test:map` → PASS.
- [ ] **Step 4: Update the README**, commit, then report to Greg with the list of what to try on the real MIDImix (select a shape, turn each row; select a clip; ⌘M; right-click a setting) and the known limits.
  ```bash
  git add scripts package.json README.md
  git commit -m "MIDI follow: app check and guide"
  ```
- [ ] **Step 5: Do not merge or package.** Ask Greg before merging to `main` or building `/Applications`.
