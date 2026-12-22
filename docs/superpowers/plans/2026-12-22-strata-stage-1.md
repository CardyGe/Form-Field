# Strata Stage 1 Implementation Plan

> **For agentic workers:** executed natively in one session (Greg: "You have control of this"), with an independent whole-branch review at the end.

**Goal:** Strata, a Finish effect that adds up a layer's brightness along rays and draws the total as glowing contour lines.

**Architecture:** `strata.ts` holds pure rules and shaders; `StrataPass.ts` owns the GPU targets and runs lay out, sum, draw. StudioRenderer calls it once, after Warp and before Colour and Lens. Stage 2 (generator) and Stage 3 (Live) reuse `StrataPass` unchanged.

**Tech stack:** three 0.187 ShaderMaterial on WebGL 2, RG32F targets, React, node:test through tsx, Playwright + Electron for GPU checks.

**Spec:** `docs/superpowers/specs/2026-12-22-strata-design.md`

## Global constraints

- Branch `strata`, worktree `three VJ - Strata`. Never touch the main checkout. No merge without Greg's say-so.
- Off by default; Strata 0 is byte-identical to before.
- Loops close exactly: flows are whole numbers per loop. Same lines at 720p, 1080p and 4K.
- Adds at most 4 ms at 1080 and 12 ms at 4K on the M5 Pro.
- Safety: Gentle 3 lines a second, Show 8 (default), Open uncapped. No compliance claim.
- Short plain labels. The panel fits one screen.

## Review focus

1. A NaN or infinite pixel in a source must not blank a whole ray.
2. The Rays centre crossing the frame edge must not jump the picture.
3. Opaque dark noise beside the subject stays empty.
4. Animated Angle or Centre must not reallocate buffers each frame.
5. A black or near-black palette must still give visible lines.

## Task 1: Rules and parameters

Files: `src/rendering/strata.ts`, `src/core/finishing.ts`, `src/core/project.ts`, `src/core/tile-edges.ts`, `tests/strata.test.ts`, `tests/core.test.ts`.

Produces: `STRATA_PARAMETERS`, `STRATA_KEYS`; `supportsStrata`, `strataActive`, `strataControlVisible`, `strataFlow(params, loopSeconds) -> {lines, colour, limited}`, `strataAcross`, `strataRays`, `strataColours(index, palette) -> [r,g,b][]`, `strataSum(values, pivot)` (CPU reference).

- [ ] Tests: off by default and migrates; graphic excluded; Tile Edges blocked; flow caps at 1, 10 and 60 s per tier and stays whole; rays cover every frame corner with the centre inside, on the edge and outside; black palette gives colours with peak at least .5; randomise never touches it; controls follow the shape.
- [ ] Implement, run, commit.

## Task 2: The pass

Files: `src/rendering/StrataPass.ts`, shaders in `strata.ts`, `src/rendering/StudioRenderer.ts`, `scripts/verify-strata.mjs`.

Produces: `class StrataPass { render(source, settings, width, height, most, draw): THREE.Texture; programs; dispose(); reallocations }`.

- [ ] GPU checks: neutral, sum against CPU, sizes, loop, bad pixels, empty background, alpha over a layer, centre crossing, finest lines settle to a tone, no reallocations, cost.
- [ ] Implement, run, commit.

## Task 3: Panel, looks, thumbnail

Files: `src/ui/StrataSection.tsx`, `finish-rack.ts`, `FinishControls.tsx`, `finish-thumbs.ts`, `make-finish-thumbs.mjs`, FINISH_LOOKS in `project.ts`, UI and rack tests, README.

- [ ] One rack row in Warp after Pixel sort; panel fits one screen; note when Safety limits Flow; six one-click looks with Glow.
- [ ] Render a sheet over real instruments and an image, look at it, tune by eye, commit.

## Task 4: Review and proof

- [ ] Independent review of the branch, fixes, full suites, timing, docs.
