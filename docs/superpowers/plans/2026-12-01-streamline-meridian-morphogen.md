# Streamline Meridian and Morphogen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cut Meridian and Morphogen to a short, obvious main surface; make Morphogen's main controls change the picture visibly within about 2 seconds; stop Meridian Pulse phrases ending on an empty screen.

**Architecture:** No parameter, saved value, link target or MIDI mapping is removed. The main surface is chosen from existing controls and shown first; everything else moves into existing or one new closed fold. Morphogen's macro mapping (`src/morphogen/macros.ts`) is re-tuned from a measured sweep. Pulse loses its collapse-to-a-dot tail.

**Tech Stack:** TypeScript, React, `node:test` run with `tsx`, Electron + Playwright check scripts (`scripts/verify-*.mjs`), three.js/WebGL.

**Spec:** `docs/superpowers/specs/2026-12-01-streamline-meridian-morphogen-design.md`

## Global Constraints

- Work on a new branch `streamline-instruments` cut from `main`. Do not merge to `main`; do not push.
- Nothing is deleted from `MORPH_CONTROLS`, `MERIDIAN_PARAMETERS`, `LIVE_PARAMETERS`, `MERIDIAN_LIVE_CONTROLS`: saved shows, looks, links and MIDI mapping keep loading unchanged.
- Hero ignitions stay at least 0.34 s apart (`FLASH_GAP_SECONDS`), under three a second, including across the join between two Pulse phrases.
- The Pulse hot path (`// HOT PATH` onward in `src/meridian/pulse.ts`) must not allocate (existing test enforces it).
- UI: short labels, no decoration, no explanatory paragraphs added (memory: UI must not feel AI-made).
- `npm test` passes at the end of every task.

## Review Focus

- Pulse at the busiest settings (Density and Order at 1, Weight at 1, Speed at 1) must keep the flash gap across a phrase join, with Flash guard on.
- Pulse with `scoreLoopPhrase = 1` (repeat one phrase): the end of a phrase joins its own start; the gap must hold there too.
- Pulse at `scorePulseBars` 1 and 16 (128 / 512 ticks wide variants): no empty frame at either length.
- A saved Morphogen look recalled with new macro mapping: macros at 0.5 must still leave the look unchanged (`applyMacros` returns `base`).
- Meridian Studio search: typing a query while "Deep" is closed must show the matching groups, not nothing.

---

### Task 1: Pulse never ends on an empty screen

**Files:**
- Modify: `src/meridian/pulse.ts` (compile ~lines 175-205; `heroAt`, `hitAt` ~243-258; `evaluatePulse` ~440; delete `drawCollapse` ~400 and `pulseRestStart` ~222)
- Modify: `src/rendering/MeridianRenderer.ts` (import line 22; `drawPulse` ~610)
- Modify: `src/meridian/panel.ts:70-71` (`markApplies`, `MARK_HINT`)
- Test: `tests/meridian-pulse.test.ts`, `tests/meridian-panel.test.ts:217`

**Interfaces:**
- Consumes: `evaluatePulse(seed, clock, params, out)`, `pulseHeroFires(seed, clock, params, tick)`, `pulseTickSeconds(params)`, `DisplayList`, `PRIMITIVE` (existing).
- Produces: `evaluatePulse` draws a cell on every tick of every phrase; `pulseRestStart` no longer exists; `markApplies(layer)` is true only for Dense (`scoreStyle` 1).

- [ ] **Step 1: Write the failing tests** in `tests/meridian-pulse.test.ts`. Replace `each phrase ends on a single dot` with:
  - `a Pulse phrase never draws an empty or lone-dot frame`: for phrases 0-7, every tick 0-127, `frac` 0.3, default params and again with `macroDensity: 0` — `list.count >= 2` and not (`list.count === 1 && list.data[0] === PRIMITIVE.dot`). If a legitimate cell draws exactly one ring, relax to "not a lone dot and not a lone segment" and say so in the commit message.
  - `the hero gap holds across a phrase join, loop or not`: for `macroSpeed` in [0, .5, 1], `macroTension: 1`, phrases 0-5 and `scoreLoopPhrase` 0 and 1, using `pulseHeroFires` over ticks 0-127: last firing tick of phrase p to first firing tick of phrase p+1 (or of p itself when looping), counted as `(128 - last + first) * tickSeconds >= 1/3`.
  - `the Flash guard grid also keeps the join gap`: same as above with `macroWeight: 1, macroSpeed: 1, macroDensity: 1` (guarded).
  In `tests/meridian-panel.test.ts` change the Mark test: `markApplies(at(0))` is `false`, `markApplies(at(1))` is `true`, and `MARK_HINT` matches `/Dense only/`.

- [ ] **Step 2: Run to verify they fail.** `npx tsx --test tests/meridian-pulse.test.ts tests/meridian-panel.test.ts` — Expected: the new tests FAIL (lone dot; gap at join; Mark).

- [ ] **Step 3: Implement.** In `pulse.ts`: delete `lineAt`, `dotAt`, `drawCollapse`, `pulseRestStart` and every `tick >= lineAt` / `tick < lineAt` condition. The hit loop and the flurry-doubling loop in `compile` run to `ticks` (the flurry doubles over `(ticks - flurryAt) * 0.55` from `flurryAt`, i.e. the last ~45% of the closing section). In `heroAt` and the guarded branch of `hitAt`, replace the `lineAt` limit with `tick <= composition.ticks - macro.heroEvery` (grid hits at tick 0 stay allowed); this keeps the last hero a full `heroEvery` ticks (≥ 0.34 s) before the next phrase's tick 0. Chaos extra hits in `hitAt` lose the `lineAt` condition. In `MeridianRenderer.drawPulse` replace the `prepareMark(...)` call with `this.markAlpha = 0;` and drop `pulseRestStart` from the import. In `panel.ts`: `markApplies` is `scoreStyle === 1`; `MARK_HINT` becomes `'Dense only. Import your own PNG: as each phrase rests, its final point opens into the Mark, then closes before the next Seed.'`.

- [ ] **Step 4: Run to verify they pass.** `npx tsx --test tests/meridian-*.test.ts` — Expected: all PASS, including `the Pulse hot path has no allocating syntax`.

- [ ] **Step 5: Look at it.** Write a throwaway script to render stills of Pulse ticks 100-127 of phrase 0 via the Electron harness pattern in `scripts/verify-meridian.mjs`, save to `work/meridian/pulse-tail-*.png`, and open one in the reply to the user.

- [ ] **Step 6: Commit.** `git add -A src tests && git commit -m "Pulse: phrases end busy and join with a hit, no collapse to a dot"`.

---

### Task 2: Morphogen control sweep (measure first)

**Files:**
- Create: `scripts/measure-morphogen-controls.mjs`
- Modify: `package.json` (add `"measure:morphogen": "npm run build && node scripts/measure-morphogen-controls.mjs"`)

**Interfaces:**
- Consumes: the Electron/esbuild harness at the top of `scripts/verify-morphogen.mjs` (bundle of `MorphEngine`, `MorphSolver`, `defaultMorphParams`, `Passes`, `applyMacros` from `src/morphogen/macros`); `MORPH_CONTROLS`, `MACROS`.
- Produces: `work/morphogen/control-sweep.json` — `{ [key]: { low: number; high: number; diff: number } }` for every non-choice control and each of the 8 macros; `diff` is the mean absolute difference of the final lit frame's luma (0-1) between control at `min` and at `max`, same seed, `defaultMorphParams()` otherwise, after the engine has run 2.0 s of frames from a fresh warm start at 60 fps. Also `work/morphogen/sweep-sheet.png`: a contact sheet, one row per control, low | default | high.

- [ ] **Step 1:** Copy the harness setup from `verify-morphogen.mjs` (build bundle, cold-profile Electron window). Add a function that, for a given params object, grows a fresh engine (same seed 1) for 2.0 s of simulated frames, then reads the shaded frame back and returns luma.
- [ ] **Step 2:** Loop controls; write JSON, print a table sorted by `diff` descending, and write the sheet.
- [ ] **Step 3: Run** `npm run measure:morphogen`. Expected: the table prints, files exist. Keep the table in the commit message.
- [ ] **Step 4: Commit.** `git add scripts package.json && git commit -m "Measure how much each Morphogen control changes the picture in two seconds"`.

---

### Task 3: Stronger Morphogen macros

**Files:**
- Modify: `src/morphogen/macros.ts` (`applyMacros` coefficients)
- Test: `tests/morphogen-core.test.ts`, `tests/morphogen-midimix.test.ts:166` (must still pass), extend `scripts/verify-morphogen.mjs`

**Interfaces:**
- Consumes: `work/morphogen/control-sweep.json` from Task 2.
- Produces: the 8 macros (`MACROS`) are Morphogen's main controls; no new list. `applyMacros(base, macros)` keeps its signature and still returns `base` when every macro is 0.5.

Decision rule (the sweep, not taste, decides the numbers): a macro passes when moving it from 0.5 to 1 AND from 0.5 to 0 each gives `diff >= MACRO_MIN_DIFF` after 2.0 s. Set `MACRO_MIN_DIFF` to the median `diff` of the sweep's top quartile of non-macro controls, rounded to two decimals, and record it in the commit message. Raise the coefficients in `applyMacros` (and where a macro's effect is slow, e.g. Growth, Chaos, Density, add the quick-reading parameter beside the slow one: Growth also raises `shimmer`, Chaos also `surge`, Density also `depth`) until every macro passes in both directions.

- [ ] **Step 1: Write the failing tests.** In `tests/morphogen-core.test.ts`: `macros at the centre leave a look unchanged` (`applyMacros(base, neutralMacros()) === base`); `every macro moves at least one fast-reading parameter by a visible share of its range at full sweep` — for each macro, at 0 and at 1, at least one of `shimmer, flowSpeed, surge, depth, bloom, colourShift, irid, chroma, saturation, exposure, lineSharp, refraction` changes by `>= 0.2 * (max - min)`. In `scripts/verify-morphogen.mjs` add a check `every macro changes the picture by at least MACRO_MIN_DIFF in two seconds, both ways` that uses the Task 2 measurement function (move the function into a shared module `scripts/morphogen-sweep.mjs` imported by both scripts).
- [ ] **Step 2: Run to verify they fail.** `npx tsx --test tests/morphogen-core.test.ts` — Expected: the coverage test FAILS for the weakest macros; `npm run test:morphogen` FAILS the sweep check.
- [ ] **Step 3: Implement** the new coefficients in `macros.ts` per the decision rule. Keep every term's parameter clamped by `validateMorphParams` (already applied at the end).
- [ ] **Step 4: Run to verify they pass.** `npm test` and `npm run test:morphogen`. Expected: PASS. Re-run `npm run measure:morphogen` and keep the new sheet at `work/morphogen/sweep-sheet-after.png`.
- [ ] **Step 5: Show the user** before/after contact sheets (`sweep-sheet.png` vs `sweep-sheet-after.png`) via `html_preview` and ask whether the macros now feel strong enough. Do not proceed to Task 4 until they say so; adjust coefficients if not.
- [ ] **Step 6: Commit.** `git add -A src tests scripts && git commit -m "Morphogen: stronger macros, checked by a two-second picture sweep"`.

---

### Task 4: Morphogen panels show the main surface, fold the rest

**Files:**
- Modify: `src/ui/MorphogenPanel.tsx` (SECTIONS/OPEN)
- Modify: `src/morphogen/studio.ts` (`UP_FRONT`)
- Test: `tests/morphogen-studio.test.ts`

**Interfaces:**
- Consumes: `MACROS`, `MORPH_CONTROLS`.
- Produces: in Live, open by default: Macros only (unchanged), and every other section stays a closed `<details>` — plus one change: sections other than Macros are wrapped in one closed `<details><summary>More</summary>…</details>` so the panel is the look picker, Morph time, moves, 8 macros, then one "More" line. In Studio, `UP_FRONT` becomes `['Macros']` (motion and colour move under Advanced); `MORPH_PARAMETERS` otherwise unchanged.

- [ ] **Step 1: Write the failing test** in `tests/morphogen-studio.test.ts`: `Studio shows only the macros up front`: `MORPH_PARAMETERS.filter(d => !d.advanced).map(d => d.group)` are all `'Macros'`, and there are exactly 8; `MORPH_PARAMETERS.length` is unchanged (57, the table minus seed).
- [ ] **Step 2: Run** `npx tsx --test tests/morphogen-studio.test.ts` — Expected: FAIL (Motion and Colour are up front).
- [ ] **Step 3: Implement** both edits. Keep `react={...}` links on every control that has them today.
- [ ] **Step 4: Run** `npm test` — Expected: PASS. Then `npm run test:morphogen` and `npm run test:live` — Expected: PASS (update any selector in those scripts that expected a section to be open, keeping their intent).
- [ ] **Step 5: Commit.** `git add -A src tests scripts && git commit -m "Morphogen: macros up front, everything else under More"`.

---

### Task 5: Meridian Studio — deep parameters behind one fold

**Files:**
- Modify: `src/ui/MeridianControls.tsx` (the `m-search` and `m-groups` block, ~lines 303-316)
- Modify: `src/ui/meridian.css` (one rule for the fold's summary, matching `.m-group-toggle`)
- Modify: `scripts/verify-meridian.mjs` (`verifySurface`, ~line 67)

**Interfaces:**
- Consumes: `PANEL_PARAMETERS`, `MERIDIAN_GROUPS`, `filterParameters`.
- Produces: a `<details className="m-deep">` with summary `Deep` and the count (144), closed by default; open while `searching`. The search box stays above it, outside the fold. Group locks and Mutate/Reseed behaviour are untouched.

- [ ] **Step 1: Update the check first.** In `verify-meridian.mjs` `verifySurface`: before counting `.m-group`, click the `Deep` summary; keep the count at 13; add: with Deep closed and the search box empty, `.m-group` count is 0; typing `failing screen` with Deep closed still shows 1 group.
- [ ] **Step 2: Run to verify it fails.** `npm run build && node scripts/verify-meridian.mjs` — Expected: FAIL (no `Deep` summary).
- [ ] **Step 3: Implement** the fold: state `deepOpen` in the component; `open={searching || deepOpen}`; toggling updates state (use `onToggle`).
- [ ] **Step 4: Run** the same command, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A src scripts && git commit -m "Meridian Studio: the 144 deep parameters sit behind one closed fold"`.

---

### Task 6: Meridian Live — Interaction and Setup folds

**Files:**
- Modify: `src/ui/MeridianLiveControls.tsx`
- Modify: `scripts/verify-live-ui.mjs` (the Meridian check, ~line 200)

**Interfaces:**
- Consumes: `MERIDIAN_LIVE_CONTROLS` groups `Macros`, `Mix`, `People`, `Alignment`, `Music`, `Moves`.
- Produces: the panel reads, top to bottom: Studio preset, swatches, Moves, Follow the music, the macros, then closed folds `Interaction` (the 8 `Mix` sliders) and `Setup` (the 12 `People` sliders, then the 3 `Alignment` sliders under a sub-heading `Line up the camera`). Both `<p className="live-note">` paragraphs move into `Setup`. The "Interaction mix" `<h3>` is removed.

- [ ] **Step 1: Update the check.** In `verify-live-ui.mjs`, adjust the Meridian check to open `Interaction` before touching a Mix slider and `Setup` before touching a People slider; assert both folds are closed on first show.
- [ ] **Step 2: Run to verify it fails.** `npm run build && node scripts/verify-live-ui.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** Keep `reactFor(...)` on every slider.
- [ ] **Step 4: Run** `node scripts/verify-live-ui.mjs` and `npm test` — Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A src scripts && git commit -m "Meridian Live: Interaction and Setup folds, macros and moves in front"`.

---

### Task 7: Docs and whole-branch check

**Files:**
- Modify: `README.md` (Meridian and Morphogen control descriptions; Pulse phrase ending), `docs/meridian-show-checklist.md` (add: Pulse phrases join without a gap; the Mark is Dense-only)

- [ ] **Step 1:** Update the two docs to match behaviour; no new sections.
- [ ] **Step 2: Run the lot:** `npm test && npm run test:morphogen && node scripts/verify-meridian.mjs && node scripts/verify-live-ui.mjs && npm run test:shell`. Expected: PASS. Report any failure with its output; do not claim done otherwise.
- [ ] **Step 3: Commit.** `git add -A README.md docs && git commit -m "Docs: Meridian and Morphogen main surface, Pulse phrase join"`.

## Self-review notes

- Spec coverage: Morphogen main controls and macros (Tasks 2-4), the measured check (Tasks 2-3), Meridian Studio and Live folds (5-6), Pulse (1), docs and branch rule (7 and Global Constraints). Dense left alone, as the spec says.
- Consequence for the user to confirm: the Mark (PNG shown at a phrase's rest) no longer appears in Pulse, only in Dense.
- Open value: `MACRO_MIN_DIFF` is derived in Task 3 from the sweep and confirmed by the user's eye in Task 3 Step 5.
