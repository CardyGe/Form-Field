# Prism Rings Stage 2: Endless, real loop, live guard — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rings can run Endless (never repeating), the Safety cap holds under Map/Perform speed and tempo sync, and sound/MIDI links cannot push the ring count faster than the cap in live playback.

**Architecture:** Reuse the existing non-looping clock (`OrbitalClock`, advanced in `Preview.tsx` and the Map compositor, passed through `StudioRenderer.render` → `drawSource`) for any project with a rings layer. Give the clock the real seconds per loop so the governor sees the real rate. Endless feeds `ringFrame` an unwrapped phase and slows every slow term by a period factor ≥ 1. A per-layer slew limiter on the ring count runs only when a clock is present and the preview or wall is playing; export has no clock and no limiter.

**Tech Stack:** TypeScript, three.js GLSL (shader unchanged), Electron verify scripts, `node --test` via tsx.

**Spec:** `docs/superpowers/specs/2026-12-03-prism-rings-design.md` (Stage 2 items: "Endless needs a clock", the live rate guard, and the speed/tempo-sync note). Stage 1 plan: `docs/superpowers/plans/2026-12-03-prism-rings-stage-1.md`. Stage 1 model: `src/core/rings.ts` (`ringGovernor`, `ringCount`, `ringFrame`, `RingGovernor {slope, extraScale, extraHz, edgeHz, …}`), hook `CPU_UNIFORMS.rings` in `src/rendering/InstrumentRenderer.ts`.

## Global Constraints

- Work in the worktree `/Users/grego/Documents/ChatGPT/three VJ - Prism Rings`, branch `prism-rings`. Never touch `/Users/grego/Documents/ChatGPT/three VJ`.
- **Loop remains the default** (`ringPlayback` 0) and every existing instrument check still passes (`verify-instruments` baseline failures `ivory-coral slitDecay` and `offset-fold iridescence` are known and not ours; use a rings-only temporary copy to check rings, never commit it).
- **Every motion term counts toward the cap** (Stage 1 rule): any new term must be bounded in `ringGovernor` and the JS and GLSL constants must agree.
- **No state in the picture for export:** export and seek are pure functions of phase; the live limiter and the clock never run in export.
- No setting is a certified photosensitivity test; no new compliance claim. Show stays the default tier.
- UI: short labels, no decoration. Other kinds' behaviour must not change (Orbital Chroma keeps its clock exactly as is).
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` (or the model that did the work).

## Review Focus

1. **Fast loops:** Perform speed 4× and a 1-beat tempo sync at 128 bpm (real loop .47 s) must still give `edgeHz ≤ tier cap` at Gentle and Show. (Task 1 test, Task 2 test of the loop seconds fed to the hook.)
2. **Paused or frozen slots:** Perform speed 0, no tempo clock, `motion` 0: no NaN or Infinity, the picture holds. (Task 1, 2.)
3. **Scrub, seek, context loss, look change, layer added mid-play:** the limiter resets and never leaves a stuck ring count; a project gaining its first rings layer while playing gets a clock. (Task 2.)
4. **Very long Endless run** (72 h of clock time): finite values, the same cap, no loss of motion from float precision. (Task 1.)
5. **Switching Playback Endless↔Loop mid-play** and exporting an Endless layer: export is the first loop, deterministic. (Task 1, 3.)

---

### Task 1: Pure model — Endless frame, real loop, slew limiter

**Files:**
- Modify: `src/core/rings.ts`
- Test: `tests/rings.test.ts`

**Interfaces:**
- Consumes: `ringGovernor(p, loopSeconds, aspect, height, viewScale) → RingGovernor`, `ringCount`, `ringFrame(p, phase, loopSeconds, aspect, height, viewScale) → RingFrame`, `tierOf(p)`.
- Produces:
  - `ringFrame(p, phase, loopSeconds, aspect, height, viewScale = 1, endless = false): RingFrame`. With `endless` true, `phase` is **unwrapped radians** (`TAU · seconds / loopSeconds`), not wrapped to one loop. The breath keeps its period `loopSeconds / cycles`. Every other slow term runs slower by a period factor ≥ 1, so the cap holds (a slower term never raises a rate): weight drift ×1.618, Prism spin ×1.732 (continuous, not whole turns), wobble travel and Tear drift ×1.272, centre wander ×1.414. Loop mode (`endless` false) must be bit-identical to Stage 1.
  - `ringSlew(prev: number | undefined, target: number, dt: number, g: RingGovernor): number`: returns `target` when `prev` is undefined, `dt` is not in (0, .25], or `g.slope` is not finite (Open); otherwise moves from `prev` toward `target` by at most `g.slope · dt`.
  - `ringLoopSeconds(base: number, speed: number, synced?: { beats: number; bpm: number }): number`: the real seconds per loop: `base / speed`, or `beats · 60 / bpm` when synced with a finite `bpm > 0`. `speed ≤ 0` or non-finite gives 3600 (held; the cap is moot).

- [ ] **Step 1: Write the failing tests** in `tests/rings.test.ts`, with reference numbers computed in the test (not by calling the function under test):
  - `endless frame never realigns`: at Show, 20 s loop, `ringFrame(…, endless=true)` values at `phase` = k·TAU for k = 0..8 are not all equal (weight, spin, lo, drift) while Loop mode's are; and `count` at integer loops still equals Loop's count at the same breath position.
  - `endless terms are never faster than loop`: finite differences of weight, `lo`, `centre`, `spin` over 4 s of unwrapped phase, at Gentle and Show with wobble, wander, patches, Prism spin, weight drift all at their maxima: each rate ≤ the same measured on Loop mode (+1e-9).
  - `endless obeys the cap over 72 h`: `phase = TAU · 259200 / 20`; every output finite, and the all-motion cap test (existing helper) holds at that phase.
  - `fast real loops hold the cap`: loop .47 s and 5 s, Gentle and Show: `g.edgeHz ≤ cap · 1.02`; and `ringLoopSeconds(10, 4)` = 2.5; `ringLoopSeconds(20, 1, {beats: 1, bpm: 128})` = .46875; `ringLoopSeconds(10, 0)` = 3600; `ringLoopSeconds(10, NaN)` = 3600; `bpm` 0 or NaN falls back to `base / speed`.
  - `slew`: with no links, `ringSlew` over one full loop at 60 fps returns exactly the natural count at Gentle, Show (this fails if the natural curve ever exceeds `g.slope`: then fix the governor, not the test); a step of target from 20 to 200 moves at most `slope · dt` per call; Open returns the target; `dt` 0, −1, .3, NaN, and `prev` undefined return the target.
- [ ] **Step 2: Run** `npx tsx --test tests/rings.test.ts`. Expected: new tests FAIL (`endless`, `ringSlew`, `ringLoopSeconds` undefined).
- [ ] **Step 3: Implement** the three functions in `src/core/rings.ts`. `ringFrame` in Endless derives `x` and `local` from the unwrapped phase with `fract`; the shader receives only fractions, so precision at huge phase is a JS-double matter only. Guard non-finite `phase` as today.
- [ ] **Step 4: Run** the focused tests, then `npx tsx --test tests/*.test.ts` and `npx tsc --noEmit -p .`. Expected: all pass. Mutation checks: set one Endless factor to .8 (faster than Loop): the "never faster" test must fail; make `ringSlew` ignore `dt` bounds: the reset test must fail.
- [ ] **Step 5: Commit** `git add src/core/rings.ts tests/rings.test.ts && git commit -m "Rings: Endless frame, real-loop seconds and a slew limiter (model)"`.

---

### Task 2: Clock for every rings project, real loop, limiter in the hook

**Files:**
- Modify: `src/core/orbital.ts` (`OrbitalClock`, a predicate), `src/ui/Preview.tsx`, `src/map/compositor.ts`, `src/rendering/StudioRenderer.ts`, `src/rendering/InstrumentRenderer.ts`
- Test: `tests/rings.test.ts` (or a new `tests/rings-clock.test.ts`), plus existing orbital tests must still pass

**Interfaces:**
- Consumes: Task 1's `ringFrame(…, endless)`, `ringSlew`, `ringLoopSeconds`; `advanceOrbitalClock(clock, seconds, speed)`; `slot.orbitalClock` in the compositor; `signals['tempo.bpm']`, `source.tempoSync`, `pace` and `speed` in the compositor's frame loop (`src/map/compositor.ts` near line 750).
- Produces:
  - `OrbitalClock` gains an optional `loop?: number` (real seconds per loop, set by whoever advances it). Orbital Chroma ignores it.
  - `hasRings(project: Project): boolean` (a visible `rings` layer) and `needsClock(project) = hasOrbital(project) || hasRings(project)` in `src/core/orbital.ts`. Orbital-only calls (`engine.resetOrbitalPlayback()`, the `clipClock` rule for orbital) stay under `hasOrbital`; clock advancing and passing use `needsClock`.
  - `InstrumentRenderer.draw(…, clip, clock?: OrbitalClock, live?: boolean)`, and `CPU_UNIFORMS.rings(layer, phase, width, height, clip, ctx)` where `ctx = { clock?, live?, state }`; `StudioRenderer.drawSource` passes its `orbitalClock` and `this.previewPlaying` to `instruments.draw`.

- [ ] **Step 1: Write the failing tests** (pure where possible; extract the loop-seconds choice used by the compositor and Preview into a small exported function so it is testable, e.g. `realLoopSeconds` in `src/map/playout.ts` or beside `ringLoopSeconds`):
  - `needsClock` true for a project with a visible rings layer and false for a hidden one; `hasOrbital` unchanged.
  - Compositor loop choice: speed 4 → `base/4`; tempo sync 1 beat at 128 bpm with pace 1 → .46875; tempo sync with pace 2 → .234375 (beats / pace = .5 beat per loop); no `tempo.bpm` → falls back to speed; speed 0 → 3600.
  - Hook: with a clock whose `loop` is .47, `CPU_UNIFORMS.rings` returns the governed values of `ringFrame(…, loop .47)` (compare `uRingCount` at the same phase against a direct `ringFrame` call); with no clock it uses `clip`.
  - Hook limiter: two consecutive calls with the same `state`, `live` true, `clock.transition` advancing .016 s and the layer's `ringsHigh` jumping 40 → 260 between them: the second `uRingCount` differs from the first by at most `slope · .016`; with `live` false (export) or no clock, no limiting and no state kept; a `transition` jump of 1 s resets (returns the target).
- [ ] **Step 2: Run** the new tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `src/core/orbital.ts`: `loop?` on the clock; `hasRings`, `needsClock`.
  - `Preview.tsx`: `needsClock` decides whether the clock advances and is passed to `engine.render`; set `orbitalClock.loop = duration` each frame. Keep `resetOrbitalPlayback` under `hasOrbital`. The seek reset of `orbitalClock.motion`/`transition` stays (a seek restarts Endless from its first loop position, which is the intent).
  - `compositor.ts`: `needsClock` for advancing and passing `slot.orbitalClock`; set `slot.orbitalClock.loop` each frame from the choice above (`ringLoopSeconds(loopSeconds(project), speed, synced)` where `synced` is `{ beats: source.tempoSync / pace, bpm: signals['tempo.bpm'] }` only when the source is tempo-synced). Reset on `keptWarm` already recreates the clock: keep `loop` unset there.
  - `StudioRenderer.ts`: pass `orbitalClock` and `this.previewPlaying` into `this.instruments.draw`; extend `clipClock` with `|| (original.kind === 'rings' && original.params.ringPlayback === 1 && orbitalClock === undefined)` so export (no clock) draws the first loop of an Endless layer with a clamped, unwrapped phase.
  - `InstrumentRenderer.ts`: the rings entry builds `ringFrame(layer.params, phaseUsed, loopUsed, aspect, height, 1/scale, endless)` where, with a clock: `loopUsed = clock.loop ?? clip` and, for Endless, `phaseUsed = TAU · clock.motion / clip`. (`clock.motion` advances at `speed`, so with `loopUsed = clip / speed` the real rate is `TAU/loopUsed`: consistent. Endless ignores tempo sync, it runs on `speed`.) Without a clock: `loopUsed = clip`, `phaseUsed = phase`. The limiter state is a `Map<layer id, { n: number; t: number }>` on the renderer; apply `ringSlew` when `clock && live`, drop the entry otherwise, and clear entries for layers that no longer exist. The governor value for `ringSlew` comes from the same `ringFrame` call (expose `slope` on `RingFrame` if not there).
  - Find every other caller of `StudioRenderer.render(` that plays live (Perform wall, Output) with `grep -rn "\.render(" src`; any that does not pass a clock for a rings project is a gap: pass it or record why export-like behaviour is correct.
- [ ] **Step 4: Run** the focused tests, then `npx tsx --test tests/*.test.ts`, `npx tsc --noEmit -p .`, `npm run build`. Then `node scripts/verify-instruments.mjs` via a rings-only temporary copy (rings looks pass; no inactive rings control) and `node scripts/verify-workspace-ui.mjs`.
- [ ] **Step 5: Commit** `git commit -m "Rings: a clock for every rings project, the real loop in the cap, a live count limiter"`.

---

### Task 3: Playback control, Infinite Tunnel Endless, randomiser

**Files:**
- Modify: `src/core/instruments.ts` (params, looks), `src/core/project.ts` (visibility, `VARIATION_FIXED`), `src/ui/LayerControls.tsx` (`RING_CHOICES`, `choiceKeys`)
- Test: `tests/instruments.test.ts` or `tests/rings.test.ts`, `tests/default-pins.test.ts`

**Interfaces:**
- Consumes: Stage 1's `ringSafety` / `ringColour` / `ringSpacing` pattern in params, `RING_CHOICES`, `choiceKeys`, `VARIATION_FIXED`.
- Produces: `ringPlayback` (range 0–1, step 1, default 0): label Playback, choices Loop / Endless, description "Loop closes exactly and exports. Endless never repeats; an export holds its first loop". Look `infinite-tunnel` becomes Tunnel spacing + Endless + palette.

- [ ] **Step 1: Write the failing tests:** `ringPlayback` exists with default 0, range 0–1, step 1, is on the main surface and not linkable (step ≥ 1) and not a default pin; `infinite-tunnel` sets `ringPlayback: 1` and `ringSpacing: 1`, every other look leaves it at default; `varyLayer` at strength 1 keeps `ringPlayback` over 200 seeds; `visibleParameterDefinitions` for rings shows it; `ringPlayback` is a choice (rendered through `ChoiceParameter`, labels Loop, Endless).
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** in the files listed; update Infinite Tunnel's description in the look data if it mentions looping; the Stage 1 comment saying Endless arrives later is removed.
- [ ] **Step 4: Run** `npx tsx --test tests/*.test.ts`, `npx tsc --noEmit -p .`, `node scripts/verify-instruments-ui.mjs`, `verify-randomizer-ui.mjs`, a rings-only `verify-instruments` copy (the new control must have a visible effect in the headless probe: Endless differs from Loop at a mid-loop phase; if it cannot, add a documented exemption mirroring the existing `prismAngle` one and say so), then `npm run render:rings` and look at `infinite-tunnel-t0..t3.png`.
- [ ] **Step 5: Commit** `git commit -m "Rings: Playback (Loop or Endless) and Infinite Tunnel runs Endless"`.

---

### Task 4: Words, checks and the gate

**Files:**
- Modify: `README.md` (Prism Rings paragraph), `docs/superpowers/specs/2026-12-03-prism-rings-design.md`

- [ ] **Step 1: README paragraph:** the cap now covers Map and Perform speed and tempo sync, and a live limiter holds the ring count against sound/MIDI links; what is still not counted: Motion routes on other motion controls (Wobble, Wander, Prism and so on: links on those can still step the picture), finishes such as Echo, and the layer's own move/rotate. Keep "No setting is a certified photosensitivity test." Remove the clauses made false.
- [ ] **Step 2: Spec:** mark Stage 2 done in the stage list; correct Hold wording (lines about "hold as the flat top" and the Endless hold drift: Hold is "Breath reach"; no hold drift in Stage 2, a real flat-top hold waits for Stage 3); record the Endless period factors used (×1.618, ×1.732, ×1.272, ×1.414, all ≥ 1) and that Endless ignores tempo sync and exports its first loop.
- [ ] **Step 3: Run** `npm test`, `npm run build`, the rings-only `verify-instruments` copy, `verify-instruments-ui`, `verify-randomizer-ui`, `verify-workspace-ui`, `verify-canvas-interaction`, `verify-perform-dials`, and `npm run render:rings`. Expected: all pass except the known baseline.
- [ ] **Step 4: Commit** `git commit -m "Rings: Stage 2 words and checks"`.
- [ ] **Step 5: Stop at the gate.** Report: branch, what passed, what was exempted. Greg tries Endless and a fast Perform speed or tempo sync in the app before Stage 3.
