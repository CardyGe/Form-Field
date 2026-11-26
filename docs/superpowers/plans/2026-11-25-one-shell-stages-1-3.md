# One shell, stages 1–3: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a safety net under the app, replace eleven separate keyboard handlers with one command list (with ⌘K search, a shortcut sheet and a native menu), and wrap the four screens in one shell with a fixed top bar and status line. The show file, library, inspector and output are not changed here.

**Architecture:**

- A pure command registry (`src/commands/`) holds every command with its keys and a `when` condition over context keys. One window-level dispatcher resolves each key press to at most one command. Screens publish context (workspace, selection, Map tool and so on) and register their commands while mounted.
- A theme function turns three inputs into CSS custom properties. The existing stylesheets move into a `legacy` cascade layer, and new shell components live in a `shell` layer above it.
- `App.tsx` renders one `TopBar` and one `StatusLine` around whichever workspace is active. The panels stop drawing their own headers.

**Tech Stack:** Electron 45, React 19, TypeScript 7, Vite 8, node:test via `tsx --test`, Playwright `_electron` for UI checks.

**Spec:** `docs/superpowers/specs/2026-11-25-one-shell-design.md` (stages 1–3 of its Stages table, plus its Keyboard map, Design rules and Settled sections).

## Global Constraints

- **Branches:**
  - Before any code: create branch `show-0.17` at the current `main` HEAD. That is the party build, and nothing in this plan touches it.
  - All work happens on branch `one-shell` in worktree `../three VJ - One Shell`.
  - Do not merge into `main` before the Meridian party (around 6 December 2026), and do not push.
- **Must stay green on every commit:** `npm test`, `npm run build`, and every new `npm run test:*` script this plan adds.
- **Keys** (spec, Keyboard map):
  - ⌘1–⌘4 switch Create / Camera / Map / Perform.
  - ⌘K opens search; ? opens the shortcut sheet.
  - B is Blackout: B works everywhere except while typing in a text field; the Blackout button always works. It also works on projector windows.
  - L, I and F toggle Library, Inspector and Focus, but not in Perform.
  - Space plays and pauses in Create, and taps tempo in Map and Perform.
  - Esc never blacks out and never closes a projector window.
  - ⌘M is reserved for MIDI map mode (stage 6): register nothing on it.
- **Copy** (spec, Design rules):
  - Labels are one or two words.
  - No emoji, "magic", "smart", "AI" or exclamation marks.
  - Sentences only in status-line help, empty states and confirmations.
  - No toast for anything the UI already shows.
- **Visual:**
  - One accent colour (the current lime `#c6ef6a` family), used only for selection and the main action.
  - Reserved state colours, always paired with a word: red for live, green for next, amber for warning or sound, blue for MIDI.
  - Type sizes 11, 12 and 13 px, plus 15 px for the BPM and titles. 4 px spacing grid. Controls 24 px high in panels, 28 px in the top bar.
- **Names:**
  - Workspace labels: "Create", "Camera", "Map", "Perform".
  - Internal mode ids stay `studio | live | map | perform` in this plan; renaming them is stage 4's business.
- **Behaviour must not change** in Map, Perform, Meridian or Live, except the key moves above and the header move.

## Review Focus

1. **Typing never fires a single-key command**, B Blackout included. Test: typing "brief" in the Studio project-name field changes the name and triggers nothing else. Covered in Task 4.
2. **Held keys always release.** A Perform strip or Meridian move held when the window loses focus, or when ⌘ is pressed, must release. Today's handlers do this; the dispatcher must keep it. Covered in Task 6.
3. **Two commands claiming one key in the same context** is a programming error caught at registration, not a silent first-wins. Covered in Task 3.
4. **Workspace switches during an open draft or Studio shape edit** follow today's rules: `finishShapeEdit` and the draft prompts run. ⌘1–⌘4 must call the same path as the tabs. Covered in Task 9.
5. **B with no projector open** does nothing harmful and says so in the status line, not a toast. Covered in Task 9.

---

## Stage 1: pin current behaviour

The spec's stage 1 also lists fixed-seed frame captures per instrument. They are left to the stage 4 plan, because stages 2 and 3 change no rendering code, and the existing `verify-*` GPU scripts already cover each engine.

### Task 1: File-format characterisation tests

**Files:**
- Create: `tests/fixtures/formats/` with `studio-v1.formfield`, `studio-v2.formfield`, `show-v1.formshow`, `show-v5.formshow`, `show-v9.formshow`, `live-settings.json`
- Create: `scripts/make-format-fixtures.ts`
- Create: `tests/formats.test.ts`
- Create: `tests/fixtures/formats/*.snapshot.json`, written by the test on first run when `UPDATE_SNAPSHOTS=1`

**Interfaces:**
- Consumes: `validateProject` (`src/core/project.ts`), `validateShow` (`src/map/show.ts`), the Live settings validator exported from `src/live/settings.ts`.
- Produces: `normalise(value: unknown): unknown`, which sorts object keys and replaces random UUID-shaped ids with `id-1`, `id-2`… in first-seen order. It is exported from `tests/formats.test.ts` for later stages.

- [ ] **Step 1: Create the branch and worktree.**
  - Run `git branch show-0.17 main`.
  - Then run `git worktree add "../three VJ - One Shell" -b one-shell main`.
  - Run `npm ci` in the worktree.
  - Expected: `npm test` passes there.
- [ ] **Step 2: Write `scripts/make-format-fixtures.ts`.**
  - The v1 and v2 Studio files are built the way `tests/core.test.ts` builds legacy projects. The `.formshow` v1 and v5 files copy the shapes of the `doc` / `doc5` helpers in `tests/map-show.test.ts`.
  - The v9 show is built from the current model: three shapes, one group, two instrument sources, one video source, a Perform set with two zones, two scenes and three clips, and Live in one shape.
  - `live-settings.json` uses the current defaults with `look: 'smoke'`.
  - Run it once with `npx tsx scripts/make-format-fixtures.ts` and commit the output. Fixtures are frozen from then on.
- [ ] **Step 3: Write the failing test** `each saved format opens to the same normalised document`. For each fixture it does `assert.deepEqual(normalise(validateX(JSON.parse(file))), JSON.parse(snapshot))`.
- [ ] **Step 4: Run** `npx tsx --test tests/formats.test.ts`. Expected: FAIL, missing snapshot.
- [ ] **Step 5: Write the snapshots.** Run `UPDATE_SNAPSHOTS=1 npx tsx --test tests/formats.test.ts`, then run it again without the flag. Expected: PASS.
- [ ] **Step 6: Prove it catches a break.** Temporarily change `validateShow`'s default `sceneFade` and run the test. Expected: FAIL naming `show-v1`. Revert.
- [ ] **Step 7: Commit:** `test: pin how every saved format opens`.

### Task 2: Electron shell smoke check

**Files:**
- Create: `scripts/verify-shell.mjs`
- Modify: `package.json`, adding the script `"test:shell": "npm run build && node scripts/verify-shell.mjs"`

**Interfaces:**
- Consumes: the launch and profile pattern in `scripts/verify-workspace-ui.mjs`, lines 1–20 (isolated `userData`, stubbed dialogs, `page.on('pageerror')`).
- Produces: `check(name, fn)` cases that later tasks extend. Each case prints `PASS <name>`. Screenshots go to `work/shell/<timestamp>/`.

- [ ] **Step 1: Write the checks for today's behaviour.**
  - Each of the four screens opens from the mode switch with no page error.
  - Map's projector window opens and closes with "Open output" / "Close output". Live's opens with its output button.
  - Studio: `b` opens the library and `l` toggles layers.
  - Map: `r` selects the Rectangle tool, `b` taps (the BPM readout changes after four taps 500 ms apart), and `1` switches to scene 1 when two scenes exist.
  - Perform: `Space` with the show stopped does nothing, and `1` held then released lights and clears amber strip 1.
  - In Studio with a Meridian layer selected, `n` presses a move. Check the `aria-pressed` of the matching move button.
- [ ] **Step 2: Run** `npm run test:shell`. Expected: every case PASS on today's code. If one fails, the check is wrong, not the app: fix the check.
- [ ] **Step 3: Commit:** `test: Electron smoke check for screens, outputs and keys`.

## Stage 2: one command list

### Task 3: Command registry

**Files:**
- Create: `src/commands/registry.ts`
- Create: `tests/commands.test.ts`

**Interfaces:**
- Produces:

```ts
export type Workspace = 'studio' | 'live' | 'map' | 'perform';
export interface Context { workspace: Workspace; typing: boolean; [key: string]: string | number | boolean | null }
export interface Command {
  id: string;                       // 'output.blackout', 'workspace.map', 'map.tool.rectangle'
  title: string;                    // shown in ⌘K, the menu and the sheet: one or two words
  group: 'File' | 'Edit' | 'View' | 'Output' | 'Tempo' | 'Map' | 'Perform' | 'Create' | 'Meridian';
  keys?: string[];                  // 'B', 'Mod+K', 'Shift+Mod+S', 'Space', 'Digit1', 'Escape', 'ArrowLeft'
  when?: (c: Context) => boolean;   // absent = always
  inText?: boolean;                 // fires while typing (only output.blackout, file and undo commands)
  hold?: boolean;                   // receives key-up as run(ctx, false)
  aliases?: string[];
  run: (c: Context, down: boolean, e?: KeyboardEvent) => void | boolean; // false = not handled, let the key through
}
export function createRegistry(): Registry;
export interface Registry {
  register(commands: Command[]): () => void;   // throws on duplicate id
  resolve(key: KeyLike, c: Context): Command | null;
  conflicts(c: Context): [string, string, string][]; // [key, idA, idB] where both are enabled in c
  all(): Command[];
  subscribe(fn: () => void): () => void;
}
export function keyOf(e: KeyLike): string;    // 'Shift+Mod+S', 'Space', 'Digit1', 'B'
export type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;
```

- [ ] **Step 1: Write the failing tests:**
  - `keyOf reads letters by code so layouts and Shift do not change them`: `{code:'KeyB', shiftKey:false}` → `'B'`; `{code:'KeyS', metaKey:true, shiftKey:true}` → `'Shift+Mod+S'`; `{code:'Space'}` → `'Space'`; `{code:'Digit1'}` → `'Digit1'`; `{key:'?', code:'Slash', shiftKey:true}` → `'?'`.
  - `resolve picks the one enabled command`: two commands on `'B'`, one `when: c => c.workspace === 'map'`. In `map` the Map one wins only if the other is disabled there, so the other must have `when: c => c.workspace !== 'map'`.
  - `typing blocks single keys except inText ones`: with `typing: true`, `'R'` gives null and `'B'` with `inText: true` resolves.
  - `conflicts reports two enabled commands on one key`: it returns `[['B','a','b']]`, and `register` itself does not throw for this. Conflicts are checked in tests (Task 7), not at runtime.
  - `register returns an unregister that removes exactly those commands`.
- [ ] **Step 2: Run** `npx tsx --test tests/commands.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/commands/registry.ts`.**
  - `keyOf` uses `code` for letters (`KeyX` → `X`), digits and named keys, and `key` for punctuation that needs Shift (`?`).
  - `Mod` means Meta on macOS, or Ctrl.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat: command registry with context conditions`.

### Task 4: One dispatcher, and Studio's keys moved onto it

**Files:**
- Create: `src/commands/CommandProvider.tsx`
- Create: `src/commands/studio-commands.ts`
- Modify: `src/ui/App.tsx:300-342` (the keydown effect)
- Modify: `src/ui/useWorkspace.ts`, so the library is toggled by `L` and the layers key is removed
- Test: `tests/commands-studio.test.ts`; extend `scripts/verify-shell.mjs`

**Interfaces:**
- Consumes: `createRegistry`, `Command`, `Context` from Task 3.
- Produces:
  - `<CommandProvider workspace={mode}>`, which installs one `keydown`, one `keyup` and one `blur` listener on `window`.
  - `useCommands(commands: Command[], deps: unknown[])`, which registers while mounted.
  - `useContextKeys(keys: Record<string, string | number | boolean | null>)`, which merges into the context.
  - `useRegistry(): Registry`.
  - `studioCommands(api: StudioApi): Command[]` in `studio-commands.ts`. `StudioApi` names the callbacks App already has: `save(asNew)`, `open()`, `newProject()`, `undo()`, `redo()`, `togglePlaying()`, `toggleFocus()`, `toggleLibrary()`, `toggleInspector()`, `escape(): boolean`.

- [ ] **Step 1: Write the failing test** `studio commands keep today's keys`, against `studioCommands(fakeApi)` and a registry:
  - `Mod+S` → save(false); `Shift+Mod+S` → save(true); `Mod+O`; `Mod+N`; `Mod+Z` / `Shift+Mod+Z`.
  - `Space` → togglePlaying, but only when `workspace === 'studio'` and the context's `focusTag` is not `BUTTON` or `SUMMARY`.
  - `F` → focus; `L` → library; `I` → inspector. All three are disabled when `workspace === 'perform'`.
  - `B` is not a Studio command.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement the provider and `studio-commands.ts`.**
  - The provider computes `typing` from the event target exactly as `isTypingTarget` in `src/map/keys.ts` does (import it).
  - It calls `preventDefault` when `run` returns anything other than `false`.
  - It ignores `e.repeat` unless the command is `hold`.
  - On `blur`, and on a `Meta` keydown, it sends `run(ctx, false)` to every held command, the rule `MeridianControls.tsx:85` uses today.
  - Replace App's keydown effect with `useCommands(studioCommands({...}), [...])`. Keep the shape-edit guards: `save`, `open` and `newProject` show the same notices as now when `shapeEditRef.current` is set.
- [ ] **Step 4: Add the shell check:** in Studio, `l` opens the library, and typing `brief` into the "Project name" field changes the name and opens nothing.
- [ ] **Step 5: Run** `npx tsx --test tests/commands-studio.test.ts && npm run test:shell`. Expected: PASS.
- [ ] **Step 6:** Update the `b` library step in `scripts/verify-workspace-ui.mjs` to `l`, and run `npm run test:workspace`. Expected: PASS.
- [ ] **Step 7: Commit:** `refactor: Studio keys run through the command list`.

### Task 5: Map's keys on the command list, and Tap moves to Space

**Files:**
- Create: `src/commands/map-commands.ts`
- Modify: `src/map/keys.ts`, keeping `isTypingTarget`, `shouldCommit` and `shortcutFor`; `shortcutFor` returns `'tap'` for `' '` instead of `'b'`
- Modify: `src/ui/MapPanel.tsx:555-626` (the `onKeyDown` effect)
- Test: `tests/map-commands.test.ts`; update `tests/map-sound-ux.test.ts` wherever it asserts B taps

**Interfaces:**
- Consumes: Task 4's `useCommands` and `useContextKeys`.
- Produces: `mapCommands(api: MapKeyApi): Command[]`.
  - `MapKeyApi` has one method per existing `Shortcut` value: `act(shortcut: Shortcut, e: KeyboardEvent): boolean`.
  - MapPanel's `switch` body moves into `act` unchanged.
  - Context keys published by MapPanel: `mapMenuOpen`, `mapOnStage`, `mapPen`, `mapCorners`.

- [ ] **Step 1: Write the failing test** `map commands cover every Map shortcut and only in Map`. For every key `shortcutFor` maps today (V R T E P, digits 1–9, Enter, Escape, Delete, Backspace, Tab, Shift+Tab, the arrows, ⌘Z ⇧⌘Z ⌘D ⌘A ⌘G ⇧⌘G), `resolve` in `{workspace:'map', mapOnStage:true}` returns a `map.*` command, and in `{workspace:'studio'}` returns no `map.*` command. `B` resolves to no Map command, and `Space` resolves to `map.tap`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each command's `when` includes `workspace === 'map' && !mapMenuOpen`. Delete, Backspace, Tab and Enter also require `mapOnStage`.
  - MapPanel's own window listener is deleted.
- [ ] **Step 4: Change the shell check** "Map `b` taps" to "Map `Space` taps".
- [ ] **Step 5: Run** `npx tsx --test tests/map-commands.test.ts tests/map-sound-ux.test.ts && npm run test:shell && npm run test:map`. Expected: PASS.
- [ ] **Step 6: Commit:** `refactor: Map keys run through the command list; Space taps`.

### Task 6: Perform, Meridian and projector-window keys; Blackout on B

**Files:**
- Create: `src/commands/perform-commands.ts`
- Create: `src/commands/meridian-commands.ts`
- Create: `src/commands/output-commands.ts`
- Modify: `src/ui/usePerform.ts:27-104`, `src/ui/PerformPanel.tsx:100-110`, `src/ui/MeridianControls.tsx:66-100`, `src/ui/MapOutput.tsx:175-180`, `src/ui/LiveOutput.tsx:45-50`
- Test: `tests/perform-commands.test.ts`, `tests/output-commands.test.ts`

**Interfaces:**
- Consumes: `keyboardControl` (kept as the pure mapping, `src/ui/usePerform.ts:27`) and `performanceShortcut` (`src/meridian/panel.ts:184`).
- Produces:
  - `performCommands(api: { press(c: ControlEvent): void; release(id: string): void; tap(): void; follow(): void; undo(): void; redo(): void }): Command[]`. These are `hold` commands for Digit1–8, Q–I, `[`, `]`, Shift and `\`; `Space` is Tap and `F` is Follow, all `when: workspace === 'perform'`.
  - `meridianCommands(api: { press(a: string): void; release(a: string): void }): Command[]`. These are `hold` commands, with `when: workspace === 'studio' && meridianSelected`, plus a `meridianSelected` context key published by `useMeridianPerformance`.
  - `outputCommands(api: { blackout(): 'map' | 'live' | 'both' | 'none' }): Command[]`: `output.blackout` on `B`, `inText: true`, always enabled.
  - In the projector windows, the `Escape` listener is removed. A `B` keydown there sends `{ type: 'blackout-toggle' }` to the studio window over the existing bridge, and the studio window runs `output.blackout`.

- [ ] **Step 1: Write the failing tests:**
  - `perform keys keep today's controller map`: Digit3 down then up gives press amber 2 then release `amber-2`; KeyI gives red 7; `\` down and up gives sendAllStart and sendAllEnd.
  - `perform letters win over panel letters`: `I` and `F` in `{workspace:'perform'}` resolve to `perform.*`, never `view.*`.
  - `blackout fires everywhere`: `B` resolves to `output.blackout` in all four workspaces with `typing: true`.
  - `meridian moves only with a Meridian layer selected`: `N` in `{workspace:'studio', meridianSelected:true}` gives `meridian.*`, and with `meridianSelected:false` gives nothing.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `blackout()` toggles `useMap`'s blackout when Map's output is open, and the Live output's blackout when Live's is open. It returns which it toggled, and `'none'` when neither is open.
  - With `'none'`, the status line (Task 10) shows "No projector open"; until then, use App's `notify`.
  - Remove the three window listeners these replace.
- [ ] **Step 4: Extend the shell check:**
  - `b` while typing in the Studio project name toggles the Map projector's blackout. Read the wall's `aria-pressed` Blackout button.
  - Esc on the Map projector window leaves it open.
  - Perform's `1` strip check still passes.
- [ ] **Step 5: Run** `npx tsx --test tests/perform-commands.test.ts tests/output-commands.test.ts && npm run test:shell && npm run test:perform`. Expected: PASS.
- [ ] **Step 6: Commit:** `refactor: Perform, Meridian and projector keys on the command list; B is Blackout`.

### Task 7: ⌘K search, the shortcut sheet and the native menu

**Files:**
- Create: `src/ui/shell/CommandSearch.tsx`, `src/ui/shell/ShortcutSheet.tsx`
- Create: `src/commands/view-commands.ts` (`view.search` on `Mod+K`, `view.shortcuts` on `?`, and `workspace.studio|live|map|perform` on `Mod+Digit1`–`Mod+Digit4`)
- Create: `src/commands/menu.ts`
- Modify: `electron/main.cjs:257-262`, `electron/preload.cjs`
- Test: `tests/commands-all.test.ts`

**Interfaces:**
- Consumes: `Registry.all()`, `Registry.conflicts()`.
- Produces:
  - `menuModel(all: Command[]): MenuGroup[]`, with `MenuGroup = { label: string; items: { id: string; title: string; accelerator?: string }[] }`. Groups appear in the order File, Edit, View, Output, Tempo; `Mod` becomes `CmdOrCtrl`.
  - A preload API `window.studio.menu.set(model)` and `window.studio.menu.onCommand(fn: (id: string) => void)`.
  - `main.cjs` rebuilds the application menu from the model, keeping the existing app, Edit-role and Window submenus. A click sends the command id back, and the provider runs it.

- [ ] **Step 1: Write the failing test** `no two enabled commands share a key in any reachable context`.
  - Register every command module with stub APIs.
  - For each workspace, crossed with `typing` true/false, `meridianSelected` true/false and `mapOnStage` true/false, assert that `conflicts(c)` is empty.
  - Also assert that every title is at most two words and has no `!`.
- [ ] **Step 2: Run.** Expected: FAIL until `view-commands` exists, then PASS. Fix any conflict it finds by narrowing a `when`, never by deleting the test case.
- [ ] **Step 3: Implement `CommandSearch`.**
  - A native `<dialog>`, opened by `view.search`.
  - A fuzzy match over title, aliases and group, with at most 12 rows. Each row shows the key on the right.
  - Enter runs the command, Esc closes, and focus returns to the opener.
  - It lists only commands enabled in the current context.
- [ ] **Step 4: Implement `ShortcutSheet`:** a `<dialog>` grouping `all()` by `group`, showing keys, with a filter field.
- [ ] **Step 5: Wire the menu:** `App` calls `menu.set(menuModel(registry.all()))` on registry change, debounced 100 ms.
- [ ] **Step 6: Extend the shell check:** ⌘K, type "black", Enter toggles blackout; `?` opens the sheet and Esc closes it; ⌘3 shows Map.
- [ ] **Step 7: Run** `npm test && npm run test:shell`. Expected: PASS.
- [ ] **Step 8: Commit:** `feat: command search, shortcut sheet and a menu built from the command list`.

## Stage 3: tokens and the shell

### Task 8: Theme tokens and cascade layers

**Files:**
- Create: `src/ui/theme.ts`, `src/ui/shell/shell.css`
- Modify: `src/main.tsx`, the order of CSS imports
- Modify: the first line of each of `src/ui/styles.css`, `map.css`, `perform.css` and `meridian.css`, wrapping each whole file in `@layer legacy { … }`
- Test: `tests/theme.test.ts`

**Interfaces:**
- Produces:
  - `makeTheme(input: { base: string; accent: string; contrast: number }): Record<\`--${string}\`, string>`, with `contrast` in 0–1, default 0.5.
  - Tokens: `--bg --panel --raised --hover --line --line2 --text --muted --faint --accent --accent-ink --live --next --warn --sound --midi --r --font`.
  - `applyTheme(t)` sets them on `document.documentElement`.
  - The layer order is declared once in `shell.css`: `@layer legacy, shell;`.

- [ ] **Step 1: Write the failing test** `theme meets contrast floors at every contrast setting`. For `contrast` in `[0, .5, 1]` with base `#111214` and accent `#c6ef6a`, the WCAG ratio of:
  - text against bg and against panel is at least 7;
  - muted against panel is at least 4.5;
  - faint against panel is at least 3;
  - line2 against panel is at least 1.6;
  - accent-ink against accent is at least 7;
  - live, next, warn, sound and midi each against panel is at least 3.

  Also test `--bg` is never `#000000` and `--text` is never `#ffffff`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** in OKLCH. Lightness steps come from `base` and are scaled by `contrast`; the state hues are fixed (live 25°, next 150°, warn 75°, sound 80°, midi 230°).
- [ ] **Step 4: Wrap the legacy stylesheets.**
  - Run `npm run build && npm run test:ui && npm run test:workspace`. Expected: PASS, with screenshots identical to the previous run apart from anti-aliasing.
  - If a legacy rule now loses to a browser default, fix it inside the legacy layer.
- [ ] **Step 5: Commit:** `feat: theme tokens from three inputs; legacy styles in their own layer`.

### Task 9: The top bar, shared by all four workspaces

**Files:**
- Create: `src/ui/shell/TopBar.tsx`, `src/ui/shell/Clock.tsx`, `src/ui/shell/SoundMidi.tsx`, `src/ui/shell/ProjectorStatus.tsx`
- Modify: `src/ui/App.tsx:531-537` (`modeSwitch` and the Studio header)
- Modify: `src/ui/MapPanel.tsx:752`, `LivePanel.tsx:52`, `PerformPanel.tsx:239`, so each renders its existing action row as a workspace toolbar (`<div className="ws-toolbar">`) without `header`
- Test: extend `scripts/verify-shell.mjs`

**Interfaces:**
- Consumes: `reactivity()` (`src/react/engine.ts`: `tempo.bpm`, `tap()`, `setBarStart()`, `midi.status`, `subscribe`), `MeterStore`, the `output.blackout` command, and the `workspace.*` commands.
- Produces: `<TopBar mode file saved onSwitch />`. `onSwitch` is App's existing `finishShapeEdit(to)` path; tab clicks and ⌘1–⌘4 both use it.

The top bar contents (spec, Top bar), stage-3 subset:

1. Brand, then the tabs Create / Camera / Map / Perform, each with a tooltip showing its ⌘ key.
2. The active workspace's file name and save state. Studio shows its project; Map and Perform show the `.formshow` name; Camera shows "Camera".
3. The clock:
   - BPM, with `tabular-nums` and editable by click;
   - four beat lights driven from the engine subscription, redrawn imperatively with no React state per beat;
   - Tap, which uses the Perform service's tap while a show runs and `engine.tap()` otherwise;
   - Resync (`setBarStart`);
   - the follow state word.
4. Sound: a four-band meter drawn on a canvas from `MeterStore`. MIDI: a dot plus the first device name, or "No MIDI".
5. The projector: "On projector" in red with fps when Map's or Live's output is open, "No projector" in grey otherwise, and a Blackout button bound to `output.blackout`.

Not in stage 3, and not shown as dead controls: the projector thumbnail (stage 7), Master (stage 7), and Show (stage 6).

- [ ] **Step 1: Write the shell checks:**
  - Each workspace shows exactly one `header.top-bar`.
  - None of the old `.app-header .brand` elements remain.
  - ⌘1–⌘4 switch, and the shape-edit bar still appears when editing a Map shape in Studio.
  - Tap four times 500 ms apart and the BPM reads 120 ±2.
  - Blackout with no projector open shows "No projector open" in the status area, with no alert role.
- [ ] **Step 2: Run** `npm run test:shell`. Expected: FAIL.
- [ ] **Step 3: Implement.** Studio's Undo/Redo/New/Open/Save/Export buttons move into Studio's workspace toolbar, with their titles unchanged.
- [ ] **Step 4: Run** `npm run test:shell && npm run test:ui && npm run test:map && npm run test:perform && npm run test:live`. Expected: PASS. Update selectors in those scripts only where they targeted the removed headers, and keep every assertion.
- [ ] **Step 5: Commit:** `feat: one top bar for every workspace`.

### Task 10: The status line, and a copy pass

**Files:**
- Create: `src/ui/shell/StatusLine.tsx`, `src/ui/shell/status-store.ts`
- Modify: `src/ui/App.tsx`, rendering `<StatusLine />` under every workspace
- Modify: `src/ui/MapPanel.tsx:722` (`wallText` feeds the store instead of its own footer)
- Test: `tests/status-store.test.ts`; extend `scripts/verify-shell.mjs`

**Interfaces:**
- Produces:
  - `statusStore` with `setHelp(text: string | null)`, `warn(id: string, text: string | null)`, `setProjector(info: { fps: number; dropped: number } | null)`, `setFlashGuard(on: boolean | null)` and `subscribe`.
  - Warnings persist until cleared by id. There is no timer.
  - Help comes from the hovered element's nearest `[data-help]`, else its `title`, else its `aria-label`, via one `pointerover` listener.

- [ ] **Step 1: Write the failing tests:**
  - `a warning stays until its id clears it`.
  - `help falls back from data-help to title to aria-label`, against a fake element chain.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The line shows help on the left, then the warnings, flash guard ("Flash guard on" / "Flash guard off" in amber), and projector fps.
  - Move the "No projector open" message from `notify` to `warn('projector', …)`, cleared when an output opens.
  - Remove `Notices` toasts that duplicate state the UI now shows: "Saved to …" when the header save state already says it.
- [ ] **Step 4: Copy pass** over every string this plan touched, against the Global Constraints copy rules. Run `rg -n "!'|!\"|✨|Magic|Smart" src/ui src/commands`. Expected: no hits in shell or command titles.
- [ ] **Step 5: Run** `npm test && npm run test:shell && npm run test:ui && npm run test:map && npm run test:perform && npm run test:live`. Expected: PASS. Save screenshots of all four workspaces to `work/shell/` for the user.
- [ ] **Step 6: Commit:** `feat: status line with help, warnings and projector health`.

---

## After this plan

Send the user the four screenshots and a short list of what moved: Space taps in Map, B is Blackout, L opens the library, ⌘1–⌘4 switch workspaces. Stages 4–7 get their own plan after the party, checked against party feedback, per the spec's Settled section.
