# Fluted Glass Stage 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Fluted Glass land-ready: rebased on Prism Rings, rib width that works at every screen shape, Safety as a three-way choice with a short "what is limited" line, a 12 ms bench, a wall-limiter test across all looks, and Map checks for small and tilted shapes.

**Architecture:** Same stateless kind as Stage 1 (`src/core/flutes.ts` model, one shader, CPU-uniform hook). Nothing here adds picture state. The rib-width control changes meaning (a position between the finest and widest allowed ribs) so its whole travel works at 9:16, 16:9 and 32:9. UI follows Prism Rings' choice pattern.

**Tech Stack:** TypeScript, three.js/GLSL, Electron + Playwright scripts, `node --test`/`tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-03-fluted-glass-design.md` (§8.6 adaptivity, §8.7 readout and wall limiter, §8.10 performance, §10 stage 2). Stage 1 plan: `docs/superpowers/plans/2026-12-03-fluted-glass-stage-1.md`. The Stage 1 final review's parked items are in `.superpowers/sdd/2026-12-03-fluted-glass-stage-1/progress.md` if that folder still exists.

## Global Constraints

- Worktree `/Users/grego/Documents/ChatGPT/three VJ - Fluted Glass`, branch `fluted-glass`. Never touch the main checkout or the Prism Rings worktree. Never merge to main, never push. Rebasing `fluted-glass` onto `prism-rings` (Task 1) is the only history rewrite allowed, and only after the backup tag.
- Tier numbers do not change: Gentle contrast cap .20 / flow 1 cycle/s / edge 3 Hz / floor 3 px / drift .05 turns/s / breath floor 8 s; Show .40 / 2.5 / 3 Hz / 2 px / .12 / 4 s; Open uncapped, floor 2 px. No setting is a compliance claim; the text "No setting is a certified photosensitivity test." stays wherever Safety is described.
- Safety never changes the loop length or `cycles`. Randomize never moves `glassSafety` (already in `VARIATION_FIXED`).
- No second Endless clock and no second slew limiter. The live rate guard (links, MIDI, drags, tempo-sync loops) and Endless wait for Prism Rings' stage 2 and are NOT in this plan.
- Ribs stay anchored to the screen centre and the 12 to 60 ribs across the window clamp stays.
- UI must not feel AI-made: short labels, no decoration, no icons or badges for the readout, nothing shown when nothing is limited.
- Style: compact TypeScript matching the neighbouring file. Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- The full `node scripts/verify-instruments.mjs` fails on the Prism Rings base with "ivory-coral inactive control slitDecay" (pre-existing, shared). After the rebase, check whether Rings fixed it; if not, prove fluted with `--quick` plus the fluted-only sweep approach used in Stage 1 (`work/verify-fluted.mjs`, git-ignored; the real sweep renders fluted at 480x270).

## Review Focus

- Portrait (9:16), square, 16:9 and 32:9: the Flute width slider changes the rib count over its whole travel at each shape, and ribs never jump when the window breathes.
- Changing a look or the Safety choice never resets or reorders other controls unexpectedly; Safety survives Randomize and picking a look keeps Show as the default (pick a look from Gentle: Safety stays Show; that is existing behaviour, record it, do not change it).
- The readout line never claims a limit that is not binding, and never lists "contrast" (it always applies below Open and is stated in the Safety text).
- Frame time on a 4K-class output and on a tiny preview (viewScale low): no NaN, no empty frame.
- Old saved projects: a saved `fluteWidth` from Stage 1 (about .01 to .08 in height units) must still open as a sensible picture, not an error. This is a pre-release kind on an unmerged branch, so converting saved values is NOT required; ranges are simply clamped. Say this in the Task 3 commit message.

---

### Task 1: Rebase onto the current Prism Rings tip

**Files:** whatever conflicts; expected `src/rendering/InstrumentRenderer.ts`, `src/core/instruments.ts`, `src/core/default-pins.ts`, `src/rendering/instrument-shaders.ts`, `src/ui/LayerControls.tsx`, `tests/core.test.ts`, `tests/quality.test.ts`.

**Interfaces:**
- Consumes: local branch `prism-rings` (tip was `48df707` when this plan was written; it moves, use whatever it is when you start and say which in the commit message).
- Produces: `fluted-glass` rebased on it, building and passing, both kinds registered.

- [ ] **Step 1: Back up and rebase.**
  ```bash
  cd "/Users/grego/Documents/ChatGPT/three VJ - Fluted Glass"
  git status --short                      # must be clean apart from untracked work/ and .superpowers/
  git tag -f fluted-glass-pre-rebase HEAD
  git rebase prism-rings
  ```
  Resolve conflicts keeping BOTH kinds in every list. Rings' `InstrumentRenderer.ts` hook entry stays Rings'; ours is a second entry. Do not edit Rings' code beyond keeping it intact. If a conflict is not obviously "keep both", stop and report BLOCKED with the file and hunks.
- [ ] **Step 2: Fix the silent trap.** Both branches raise the preset counts by the same amount, so git merges them cleanly to the wrong number. In `tests/core.test.ts` and `tests/quality.test.ts` compute the real counts (Rings' count plus our 6 looks, i.e. `PRESETS.length` actually printed by the failing assertion) and set them. Check `tests/instruments.test.ts` says eight instruments if Rings and Fluted are both present.
- [ ] **Step 3: Check registration and shared guard lists.** `grep -rn "'rings'" src scripts electron tests` and `grep -rn "'fluted'" src scripts electron tests`: every list that names `rings` also names `fluted`. In `src/core/project.ts` `VARIATION_FIXED` contains `glassSafety`; add `ringSafety` too if it is missing (one word, Rings has the same Randomize hole) and say so in the commit message.
- [ ] **Step 4: Run** `npx tsx --test tests/*.test.ts && node --test electron/*.test.cjs`, `npm run build`, `npm run render:fluted` (four self-checks), `node scripts/verify-instruments.mjs --quick` (fluted and rings looks pass; note where it aborts), and the five UI scripts from Stage 1 Task 5 (`verify-instruments-ui`, `verify-randomizer-ui`, `verify-workspace-ui`, `verify-canvas-interaction`, `verify-perform-dials`). Expected: all pass; the only allowed failure is the pre-existing shared one, identical to the Rings tip's own result (run the same script in a throwaway detached worktree of the Rings tip under the scratchpad directory to compare; remove it after).
- [ ] **Step 5: Continue the rebase to completion** (`git rebase --continue`), then `git log --oneline prism-rings..HEAD` shows only our commits. Do not delete the backup tag.

---

### Task 2: Flute width works at every screen shape

**Files:**
- Modify: `src/core/flutes.ts` (`shape`, `read`, `govern` if it uses `width`), `src/core/instruments.ts` (control definition, six looks), `src/rendering/instrument-shaders.ts` only if it reads the width directly (it should not), `README.md`, spec §8.6 note.
- Test: `tests/flutes.test.ts`

**Interfaces:**
- Consumes: Stage 1's `fluteFrame(p, phase, loopSeconds, aspect, height, viewScale)`; `FluteFrame.pitch` is in frame-height units.
- Produces: `fluteWidth` is a unit-range position `w` (0 finest, 1 widest), default `.12`, step `.005`, label "Flute width", description "From the finest ribs, about 60 across the window, to the widest, about 12." The base pitch is `exp(lerp(ln(pmin), ln(pmax), w))` with `pmin = open·aspect/60`, `pmax = open·aspect/12`, where `open` is the `paneOpen` value (a constant, NOT the breathing window, so ribs still do not move when the window grows). Breath narrowing `(1 − .47·paneBreath·(1 − b))` and the existing per-instant clamp to `window·aspect/60 … window·aspect/12` stay exactly as in Stage 1.

- [ ] **Step 1: Write the failing tests** in `tests/flutes.test.ts` (replace the tests that assume height units for `fluteWidth`: the `a.pitch === p.fluteWidth` test at the motion-0 check and the Gentle test that sets `fluteWidth: .01`; keep what they prove by using positions):
  - `'flute width spans the allowed rib counts at every shape'`: for aspect in `[9/16, 1, 16/9, 32/9]`, `motion: 0`, `paneOpen: .7`: `w = 0` gives `round(window·aspect/pitch)` = 60 and `w = 1` gives 12 (±.5); and `w = .25, .5, .75` give strictly decreasing rib counts between them (assert at least 3 distinct integer counts at every aspect).
  - `'ribs stay still while the window breathes'`: at 16:9, `w = .5`, `motion: 1`, `paneBreath: 0` versus `.8`: with breath 0 the pitch is identical at every phase (same value to 1e-9).
  - Update every remaining test that passes `fluteWidth` in height units to a position, keeping their intent. The control table at `tests/flutes.test.ts:13` becomes `fluteWidth: [0, 1, .005, .12]`.
- [ ] **Step 2: Run** `npx tsx --test tests/flutes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the mapping in `shape` (it already receives `k` and `aspect`); `Knobs.width` becomes `unit(p,'fluteWidth',.12)`. Update the control definition. Do not change `govern`'s scan other than reading the new pitch through `shape`.
- [ ] **Step 4: Retune the six looks** so each keeps the same picture at 16:9 with `paneOpen` as it is: compute `w = ln(oldPitch / pmin) / ln(5)` with `pmin = paneOpen·(16/9)/60` (using the look's own `paneOpen`, or .7 if it sets none) and clamp to `[0, 1]`. Old values: marble-glass .05, glacier .018, indigo-ink .032, neon-ribs .03, moss-gold .04, pastel-calm .03. Write the new values (3 decimals) into the looks; Glacier's dead value .018 becomes `0`.
- [ ] **Step 5: Run** the full test list and `npm run build`; `npm run render:fluted` and view the 16:9 stills of all six looks against the Stage 1 stills in `work/fluted/` (copy them to `work/fluted-stage1/` first). The rib counts should match to within about a rib.
- [ ] **Step 6: Commit** `Fluted Glass: Flute width is a position between the finest and widest ribs, so it works at every screen shape` (the message also states that Stage 1 saved values are clamped, not converted, because the kind is unreleased).

---

### Task 3: Safety as a choice, and a short readout of what is limited

**Files:**
- Modify: `src/ui/LayerControls.tsx`, `src/core/flutes.ts` (`FluteLimit`, `limits`), `src/core/instruments.ts` (Safety description wording only if the readout needs it), tests.
- Test: `tests/flutes.test.ts`, `scripts/verify-instruments-ui.mjs` (add a fluted case beside the rings one if rings has one)

**Interfaces:**
- Consumes: Prism Rings' pattern in `LayerControls.tsx` after Task 1: a `RING_CHOICES` map, `choiceKeys` including its keys, and a `selected.kind === 'rings'` block rendering `ChoiceParameter` (read it and copy its shape exactly).
- Produces: `FLUTE_CHOICES = { glassSafety: FLUTE_TIERS.map(t => t.name) }`, rendered as a three-way choice (`Gentle`, `Show`, `Open`) in the same place and style as Rings' Safety. `FluteLimit` no longer includes `'contrast'` (type, `limits` pushes, and tests). `FluteFrame.limits` therefore lists only `'breath' | 'flow' | 'drift' | 'ribs'`.
- Readout: a single small line directly under the Safety choice, shown only when `limits` is non-empty: `Limited here: breath, drift` (labels `breath`, `flow`, `drift`, `ribs` in that order, lower case, comma separated). It is computed from `fluteFrame(selected.params, 0, project.duration, aspect, outputHeight)` using the same project aspect and output height the layer is drawn with (find how `LayerControls` or its parent exposes the project; do not invent new global state). Use the app's existing small-text style for hints; no colour, no icon.

- [ ] **Step 1: Write failing tests.** `tests/flutes.test.ts`: `'limits never names contrast'` (every look at every tier, over a few durations and aspects: `limits` has no `'contrast'`); `'limits is empty when nothing binds'` (Open, `motion: 0` gives `[]`; Gentle with `marbleFlow: 0, marbleDrift: 0, paneBreath: 0, motion: 1` and a 60 s loop gives no `'breath'|'flow'|'drift'`). Add `'FLUTE_CHOICES lists the tier names in order'`.
- [ ] **Step 2: Run** `npx tsx --test tests/flutes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the model change and the UI. Keep `glassSafety` out of the generic slider list exactly as Rings does for `ringSafety`.
- [ ] **Step 4: UI check.** Add to `scripts/verify-instruments-ui.mjs` (next to the rings checks) a fluted check: add a Fluted Glass layer, the Safety choice shows `Gentle`, `Show`, `Open`; choosing Gentle changes `glassSafety` to 0 on the layer; the readout line appears at the default look at the default 10 s duration (breath and drift are limited there per the Stage 1 review) and its text starts with `Limited here:`; setting Open and Motion to 0 hides it. If the script cannot reach those controls the way Rings' check does, follow whatever pattern it uses and say so.
- [ ] **Step 5: Run** the test list, `npm run build`, `node scripts/verify-instruments-ui.mjs`, `node scripts/verify-randomizer-ui.mjs`, `node scripts/verify-workspace-ui.mjs`.
- [ ] **Step 6: Commit** `Fluted Glass: Safety as a choice and a one-line note of what is limited`.

---

### Task 4: The frame-time bench

**Files:**
- Modify: `scripts/bench.browser.mjs` (a case per fluted look inside `buildCases`), possibly `src/rendering/instrument-shaders.ts` (only if over budget).
- Test: the bench itself.

**Interfaces:**
- Consumes: `buildCases({ createProject, createLayer, applyPreset, PRESETS })`; the fractal loop at the top of `buildCases` is the model.
- Produces: cases `fluted-<look id>` titled `Fluted Glass: <look name>` for each of the six looks (`PRESETS.filter(p => p.kind === 'fluted')`), same project shape as the fractal case but `createLayer('fluted')`, `applyPreset`, `project.duration = 10`, 1080 output.

- [ ] **Step 1: Add the cases** and run `npm run bench` (it needs the app built; read `scripts/bench.cjs` for flags; if it takes a case selector use `--case fluted-marble-glass` style as `config.caseSelector` shows). Record frame ms for all six at 1080 into `docs/benchmarks/` in the format the existing files there use (read one first).
- [ ] **Step 2: Gate.** Target: default look (`marble-glass`) at most 12 ms per frame at 1080 on this machine; report all six. If any look is over, try these in order, re-measuring after each, and keep only what helps without changing the picture beyond noise (compare stills at phases 0, .25, .5, .75 with a max per-channel difference below 3/255, or say plainly what changed): (1) skip the second flow copy where `uGlassFlowMix` is 0; (2) fewer noise octaves for the shaded far sample than the body; (3) hoist per-pane work out of the pixel loop. Stop and report if still over; do not lower quality silently.
- [ ] **Step 3: Run** `npm run render:fluted` self-checks and `node scripts/verify-instruments.mjs --quick` (fluted looks) if the shader changed.
- [ ] **Step 4: Commit** `Fluted Glass: bench cases for the six looks` (plus a second commit for any shader speed-up, message naming what was skipped and the measured gain).

---

### Task 5: The wall limiter never engages on a fluted look

**Files:**
- Modify: `scripts/wall-brightness-show.ts`, `scripts/verify-wall-brightness.mjs`
- Test: `npm run test:wall` with fluted arguments

**Interfaces:**
- Consumes: `look(kind, params)` in `wall-brightness-show.ts`; `process.argv[3]` is the kind name and filenames use it. The runner's final check says: with the limiter on, adding shapes playing the same steady look never darkens the first shape and the limiter never steps in (`minGain` stays 1).
- Produces: a kind argument of the form `fluted:<look-id>:<tier>` (tier 0, 1 or 2) builds the show with that look applied (`applyPreset(layer, lookId)` from `src/core/project`) and `glassSafety` set; filenames and the runner treat the whole string as the kind label (replace `:` by `-` in filenames). Default `kinds` stay `oil` and `meridian`.

- [ ] **Step 1: Extend the show builder** as above and keep existing behaviour for plain kind names unchanged.
- [ ] **Step 2: Run** `node scripts/verify-wall-brightness.mjs` for all six looks at tiers 0 and 1 (twelve kinds; run them in batches if one run is too long; each batch must finish). Expected: for every one, the limiter-on runs have `minGain` of 1 and the first shape is not darker when shapes are added. Also run tier 2 for the brightest look (Neon Ribs) and report, without a pass/fail requirement.
- [ ] **Step 3: If the limiter engages** on a look at Gentle or Show, report which look, tier and `minGain`; do not change the limiter. The look is probably too bright at a moment of the loop; report the luminance and propose the smallest look-only change, and apply it only for that look (parameters or palette), re-running that look.
- [ ] **Step 4: Commit** `Fluted Glass: the wall-limiter check plays every look at Gentle and Show` with the table of results in the commit body.

---

### Task 6: Map checks for small and tilted shapes

**Files:**
- Create: `scripts/verify-fluted-map.mjs` (and a `package.json` script `verify:fluted-map`), reusing the helpers and launch pattern in `scripts/verify-wall-brightness.mjs` and `scripts/measure-map.mjs`.
- Modify: `src/rendering/instrument-shaders.ts` only if a real problem is measured and the fix is local to the fluted body.

**Interfaces:**
- Consumes: a `.formshow` built the way `wall-brightness-show.ts` builds one; shape stage corners via the show's own fields (read how `measure-map.mjs --pin` pins corners and how shapes are scaled); the output window's canvas (`output.evaluate` reads it as in `film`).
- Produces: a table in the script's output and `work/fluted-map/*.png`: for Glacier (finest ribs) and Neon Ribs (loudest), at shape sizes of 100%, 25% and 8% of the wall width, flat and with stage corners pushed to a strong perspective (top edge about 40% of the bottom width), the output canvas grabbed at the loop's phase .3.

- [ ] **Step 1: Build the harness** that opens each show and captures the output. For each capture compute an aliasing measure against a reference: render the same project through `InstrumentRenderer` at 4x the shape's pixel size (the app's own export path: `window.qa`-style helper if the instruments verify page shows one, or the offscreen render used by `render-flute-stills.mjs`), downsample it with a box filter to the shape's pixel size, and report the mean absolute difference per channel (0 to 255) between the box-filtered reference and the captured shape pixels inside the shape's interior. Print it per case.
- [ ] **Step 2: Judge.** The pixel-floor fade should keep small and tilted ribs from striping. A difference above 12/255 on average, or visible moire in the saved PNGs (view them), is a finding. Report the table and your view of each PNG; do not try to fix anything in this step.
- [ ] **Step 3: Fix only a measured problem.** If a finding is real, the likely cause is that the floor fade uses the instrument's own pixel size while the Map then shrinks or foreshortens the texture. If so, report the finding and propose the fix (for example an extra softening term driven by the shape's scale) but do NOT change the shared Map code. Apply a fix only inside the fluted shader body and only if it is a few lines.
- [ ] **Step 4: Commit** `Fluted Glass: a Map check for small and tilted shapes`. The table goes in the commit body.

---

### Task 7: Stills for the gate, the installation note and the checklist

**Files:**
- Modify: `scripts/render-flute-stills.mjs` (if it needs a `--aspect` or look filter option), `README.md`, `docs/meridian-show-checklist.md` or a new `docs/fluted-glass-installation.md` (see Step 3).
- Create: `docs/fluted-glass-installation.md`

**Interfaces:**
- Consumes: `npm run render:fluted` (writes `work/fluted/`, takes `--loop` per the Rings stills script; read the header of `scripts/render-flute-stills.mjs` for its actual arguments).
- Produces: stills in `work/fluted/` for all six looks at 16:9, 9:16 and 32:9, phases 0, .25, .5, .75, at the app's 10 s loop and Show; and Neon Ribs plus a look with Flow 1 at Open at phases .25 and .75 (ghosting check).

- [ ] **Step 1: Render** the stills above and view a contact set. Write down anything that reads wrong: a look that collapses at an aspect, ghosting (a doubled image from the two cross-faded copies) at Open with Flow 1, rib shimmer. Put findings in the task report; do not tune looks here unless the fix is a single parameter and obviously right, and then say so.
- [ ] **Step 2: Installation note** in `docs/fluted-glass-installation.md`: what the three Safety settings are (same numbers as the README), the cycles-per-degree table from spec §8.6 (rib pitch 16 cm: about .33 cpd at 3 m, 1.1 at 10 m, 2.7 at 25 m, marked as an estimate), tier guidance (Gentle for far audiences and unsupervised installs; Show for a room; Open only supervised), the line that no setting is a certified photosensitivity test, and what the caps do not cover (live links, MIDI and drags on Flute width, Breath and Pane split, and tempo-sync loops, until the rate guard lands). Keep it under a page, plain voice.
- [ ] **Step 3: Checklist entry.** Read `docs/meridian-show-checklist.md`; if it is a general show checklist add a short Fluted Glass section (Safety tier chosen for the audience, readout line checked, Map check on the real surface), otherwise reference the installation note from the README paragraph and skip the checklist edit, saying which.
- [ ] **Step 4: Run** the whole test list, `npm run build`, and the five UI scripts. Commit `Fluted Glass: stills, installation note and checklist`.
- [ ] **Step 5: Stop at the gate.** Report: rebased onto which Rings tip, the stills folder, bench numbers, wall-limiter table, Map table, anything that failed or was exempted, and what waits on Prism Rings stage 2 (rate guard, Endless) and on the real-surface review (spec §10 stage 4).
