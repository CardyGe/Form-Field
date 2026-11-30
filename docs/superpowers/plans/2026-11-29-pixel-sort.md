# Pixel Sort Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the old Artefact Pixel Sort into Form & Field as one Finish effect. It sorts runs of pixels by brightness, hue or saturation into long streaks, across the frame at any angle, out from a centre, or around it.

**Architecture:** A per-layer sort pass runs after Colour and Lens and before the tile pass. Tiles can rebuild the sorted picture, and Signal stays on top. Each pass works in four steps:

1. **Map:** resample the layer into an axis-aligned sort buffer. Across rotates the frame. Rays and Rings use polar coordinates.
2. **Find runs:** mark each sample active or not, then find where its run starts.
3. **Sort:** run a bitonic sorting network over each buffer row in ping-pong fragment passes. The sort is on a composite key (run start, then sort value, then index) in `RG32F` targets.
4. **Gather and map back:** read each sorted sample's colour from its original position, then map the result back to the frame.

Pixels move whole, so premultiplied colour, alpha and over-range light travel intact. The pass is stateless: every frame is sorted from scratch, so seeking, export and the loop seam repeat exactly.

**Tech Stack:** TypeScript, three.js `WebGLRenderer` (WebGL2 with `EXT_color_buffer_float`, already required at startup), GLSL 3 through `ShaderMaterial`, React, `node:test` through `tsx`, Electron and Playwright render checks.

**Spec:** The [Artefact Effects Catalogue](https://claude.ai/artifact/UbnTLyEawmZVnqiLj5wK7n), Pixel Sort. The old implementations are `/Users/grego/Documents/Code/antigravity/artefact/effects-source/pixelSort.js` (CPU) and `wgslSortEffects.js` (WebGPU). Read them for intent only. Their compute and shared-memory approach does not port to WebGL2.

## What this covers

| Old option | Where it lands |
|---|---|
| Shape: Linear, Radial | Shape: Across (any angle), Rays (out from a centre), Rings (around a centre) |
| Key: luma, hue, sat | Sort by: Brightness, Hue, Saturation |
| Window segments, invert | Low and High range (always by brightness), Invert range |
| Reverse | Reverse |
| Clip length | Max run |
| Random skip | Chance |
| Animate | Range swing per loop, Spin per loop |

**Not in this plan:**
- The Field, Spiral and Vortex shapes.
- Edge and auto segmentation.
- Noise warp.
- The Red, Green, Blue, Min, Max and Lightness keys.
- The paint modes (Smear, Gradient, Average).
- Feather and chroma fringe. Colour split already covers chroma fringe.

## Global Constraints

- **Branch:** build on a new branch `pixel-sort` from local `main` at `bd6bb1d`, in the worktree `/Users/grego/Documents/ChatGPT/three VJ - Sort`. Local main is 17 commits ahead of `origin/main`, through other sessions' merges, so build on local main.
- **Baseline checkout:** keep a detached checkout of `bd6bb1d` at `/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline`.
- **Test baseline:** record it on `bd6bb1d` before changing anything. `npx tsx --test tests/*.test.ts` gives 1605 pass, 0 fail. `npm test` also gives 106 Electron pass.
- **Byte-identical renders:** every new control defaults to off. Existing projects, presets, loops, seeking and exports render byte-identically.
- **Project format:** the project schema does not change. New keys migrate through `FINISH_KEYS`.
- **Live and Map:** do not change Live or Map app code. Map receives the effect through the shared Finish panel.
- **Units:** run lengths and centre positions are in 1080-line pixels or frame units, and the effect is fixed to the frame.
- **Motion:** whole cycles per loop. Any per-run chance is a stateless hash, so the loop seam closes.
- **Pixels move whole.** Never blend two source pixels into one sorted sample. Keep over-range light. As the amount approaches zero, the output converges to the plain layer with no jump.
- **Coverage:** pixels with alpha under 1/255 never join a run, so soft edges and empty space are not smeared into streaks.
- **GLSL:** never use integer `%` or `mod` with a negative operand.
- **Shared targets:** never reallocate them partway through a frame. Release them when no visible layer uses the pass, and dispose them.
- **Layers:** graphic layers take no Pixel sort. Layers using it cannot use Tile Edges, and the blocker names the effect.
- **Variations:** never switch Pixel sort on or change its stepped choices.
- **Picker:** add no finish-look presets. The effect is added from Add effect, in the existing `Warp` group.
- **Labels:** keep them short and plain. Do not show "bitonic", "segment", "key", "luma" or "composite".
- **Code:** write original code. Do not copy third-party shader code.

## Review Focus

1. **Seek and seam:** a sorted frame after a seek equals a fresh render, and phase `TAU - 1e-4` matches `0`. Pinned in Tasks 2 and 3.
2. **Preview against export:** the same settings look the same at 960x540 and 3840x2160 once downsampled. Pinned in Tasks 2 and 3.
3. **Soft and transparent layers:** streaks never pull colour into empty space, and nothing lands outside coverage. Pinned in Task 2.
4. **Over-range light:** a 4.0 highlight keeps its value after it moves. Pinned in Task 2.
5. **Cost:** the pass stays usable in a 1920x1080 preview, and 4K export time is stated. Pinned in Tasks 2 and 5.

---

### Task 1: Pixel sort rules and saved controls

**Files:**
- Create: `src/rendering/sort.ts`, `tests/sort.test.ts`
- Modify: `src/core/finishing.ts`, `src/core/project.ts`, `src/core/tile-edges.ts`, `src/ui/finish-rack.ts`, `tests/finish-rack.test.ts`, `tests/core.test.ts` (extend key lists only)

**Interfaces:**
- Produces from `finishing.ts`: `SORT_KEYS`.
- Produces from `sort.ts`:
  - `SORT_SHAPES = ['Across','Rays','Rings']`
  - `SORT_BY = ['Brightness','Hue','Saturation']`
  - `supportsSort(layer: Pick<Layer,'kind'>): boolean`
  - `sortActive(layer: Pick<Layer,'kind'|'params'|'modulations'>): boolean`
  - `sortControlVisible(layer: Pick<Layer,'params'|'modulations'>, key: string): boolean`
  - `inRange(value: number, low: number, high: number, invert: boolean): boolean`
  - `runStarts(active: boolean[], maxRun: number): number[]`, which for each index gives the index where its run starts. An inactive sample is its own run. A run longer than `maxRun` restarts every `maxRun` samples.
  - `sortLine(values: number[], active: boolean[], maxRun: number, reverse: boolean): number[]`, a CPU reference that returns, for each output position, the source index it takes
  - `swingRange(low: number, high: number, depth: number, cycles: number, wrapped: number): [number, number]`
  - `sortLineLength(span: number): number`, which gives the samples per sort line: the frame span in output pixels, capped at 4096 (Ruling 4: every pixel up to 4K gets its own sample; run start ≤ 4095 keeps the key under 2^24, exact in float32) and rounded up to a power of two

All keys use `section:'Material'` unless marked M (`'Motion'`) or S (`'Shape'`).

| Key | Label | Min | Max | Step | Default |
|---|---|---:|---:|---:|---:|
| `sortAmount` | Pixel sort | 0 | 1 | .01 | 0 |
| `sortShape` S | Shape | 0 | 2 | 1 | 0 |
| `sortAngle` S | Angle | -180 | 180 | 1 | 90 |
| `sortCentreX` S | Centre X | -.5 | .5 | .01 | 0 |
| `sortCentreY` S | Centre Y | -.5 | .5 | .01 | 0 |
| `sortBy` | Sort by | 0 | 2 | 1 | 0 |
| `sortLow` | Low | 0 | 1 | .01 | .25 |
| `sortHigh` | High | 0 | 1 | .01 | .8 |
| `sortInvert` | Invert range | 0 | 1 | 1 | 0 |
| `sortReverse` | Reverse | 0 | 1 | 1 | 0 |
| `sortLength` S | Max run | 2 | 2048 | 1 | 400 |
| `sortChance` | Chance | 0 | 1 | .01 | 1 |
| `sortSwing` M | Range swing per loop | 0 | 8 | 1 | 0 |
| `sortSwingDepth` | Swing depth | 0 | .5 | .01 | .15 |
| `sortSpin` M | Spin per loop | -8 | 8 | 1 | 0 |

- [ ] **Step 1: Create the worktrees and record the baseline**

```bash
git -C "/Users/grego/Documents/ChatGPT/three VJ" worktree add -b pixel-sort "/Users/grego/Documents/ChatGPT/three VJ - Sort" bd6bb1d
```

```bash
git -C "/Users/grego/Documents/ChatGPT/three VJ" worktree add --detach "/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline" bd6bb1d
```

```bash
cd "/Users/grego/Documents/ChatGPT/three VJ - Sort" && npm ci --no-audit --no-fund && ln -s "$PWD/node_modules" "../three VJ - Sort Baseline/node_modules" && npm test
```

Expected: all pass, with 1605 unit tests and 106 Electron tests.

- [ ] **Step 2: Write the failing tests in `tests/sort.test.ts`**

```ts
test('pixel sort is off by default and older projects migrate without it', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.equal(sortActive(layer), false); for (const key of SORT_KEYS) delete layer.params[key]; }
  assert.equal(validateProject(JSON.parse(JSON.stringify(project))).layers[0].params.sortAmount, 0);
});
test('any amount or an animated amount runs the sort, never on graphic layers', () => {
  const layer = createLayer('surface');
  assert.equal(sortActive({ ...layer, params: { ...layer.params, sortAmount: .3 } }), true);
  assert.equal(sortActive({ ...layer, modulations: { sortAmount: {} as never } }), true);
  const graphic = createLayer('graphic');
  assert.equal(sortActive({ ...graphic, params: { ...graphic.params, sortAmount: 1 } }), false);
  assert.equal(visibleParameterDefinitions(graphic).some(d => SORT_KEYS.includes(d.key)), false);
});
test('a sorted layer cannot use Tile Edges, naming the effect', () => {
  const layer = createLayer('surface'); layer.params.sortAmount = .5;
  assert.match(layerTileBlocker(layer) ?? '', /Pixel sort can't use Tile Edges/);
});
test('the range picks values between Low and High, or outside them when inverted', () => {
  assert.equal(inRange(.5, .25, .8, false), true);
  assert.equal(inRange(.9, .25, .8, false), false);
  assert.equal(inRange(.9, .25, .8, true), true);
  assert.equal(inRange(.5, .25, .8, true), false);
});
test('runs start at the first active sample and restart after Max run', () => {
  const a = [false, true, true, true, true, false, true];
  assert.deepEqual(runStarts(a, 99), [0, 1, 1, 1, 1, 5, 6]);
  assert.deepEqual(runStarts(a, 2), [0, 1, 1, 3, 3, 5, 6]);
});
test('a line sorts within each run and leaves inactive samples in place', () => {
  const v = [.9, .7, .2, .5, .1, .3], act = [true, true, true, false, true, true];
  assert.deepEqual(sortLine(v, act, 99, false), [2, 1, 0, 3, 4, 5]);
  assert.deepEqual(sortLine(v, act, 99, true), [0, 1, 2, 3, 5, 4]);
});
test('equal values keep their order', () => {
  assert.deepEqual(sortLine([.5, .5, .5], [true, true, true], 99, false), [0, 1, 2]);
});
test('the range swing closes the loop', () => {
  const a = swingRange(.25, .8, .15, 2, 0), b = swingRange(.25, .8, .15, 2, Math.PI * 2 - 1e-6);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4);
  assert.deepEqual(swingRange(.25, .8, .15, 0, 1.3), [.25, .8]);
});
test('sort lines are powers of two up to 4096', () => {
  assert.equal(sortLineLength(960), 1024);
  assert.equal(sortLineLength(1920), 2048);
  assert.equal(sortLineLength(3840), 4096);
  assert.equal(sortLineLength(5), 8);
});
test('variations never switch pixel sort on or change its choices', () => {
  for (const preset of PRESETS) {
    const layer = applyPreset(createLayer(preset.kind), preset.id);
    for (let entropy = 0; entropy < 4; entropy++) {
      const varied = varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, entropy);
      for (const key of SORT_KEYS) assert.equal(varied.params[key], layer.params[key], `${preset.id} ${key}`);
    }
  }
});
test('controls appear only for the shape and options that use them', () => {
  const base = createLayer('surface');
  const on = (params: Record<string, number>) => ({ ...base, params: { ...base.params, sortAmount: .5, ...params } });
  assert.equal(sortControlVisible(base, 'sortAmount'), true);
  assert.equal(sortControlVisible(base, 'sortAngle'), false);
  assert.equal(sortControlVisible(on({ sortShape: 0 }), 'sortAngle'), true);
  assert.equal(sortControlVisible(on({ sortShape: 0 }), 'sortCentreX'), false);
  assert.equal(sortControlVisible(on({ sortShape: 1 }), 'sortCentreX'), true);
  assert.equal(sortControlVisible(on({ sortShape: 1 }), 'sortAngle'), false);
  assert.equal(sortControlVisible(on({ sortSwing: 0 }), 'sortSwingDepth'), false);
  assert.equal(sortControlVisible(on({ sortSwing: 2 }), 'sortSwingDepth'), true);
  assert.equal(sortControlVisible(on({}), 'unknownKey'), false);
});
```

Extend `tests/finish-rack.test.ts`: the Warp group ends with `sort`.

- [ ] **Step 3: Run to verify failure**

Run: `npx tsx --test tests/sort.test.ts tests/finish-rack.test.ts`
Expected: FAIL, `src/rendering/sort` cannot be resolved.

- [ ] **Step 4: Implement the rules and wiring**

Mirror how `src/rendering/signal.ts` is wired:
- Keys go in `FINISH_PARAMETERS`.
- Hide them on unsupported layers and require support in `finishSupported`.
- Skip them in `varyLayer`, and exclude them from the variation anchor's `distance()`.
- Name the effect in `layerTileBlocker`.
- Do not add the keys to `FINISH_LOOK_KEYS`.

`sortLine` is the reference the GPU must match. It sorts each run by value, breaks ties by original index, and reverses when asked. Inactive samples stay in place.

Add the effect to `finish-rack.ts` at the end of the Warp group:

| id | Label | Switch starts at | Description |
|---|---|---|---|
| `sort` | Pixel sort | `sortAmount: 1` | Sorts runs of pixels by brightness into long streaks, across, out from a centre or around it. |

The row summary is the shape name.

- [ ] **Step 5: Run the full suite**

Run: `npx tsc --noEmit && npx tsx --test tests/*.test.ts`
Expected: clean, all pass.

- [ ] **Step 6: Commit**

```bash
git add src/rendering/sort.ts tests/sort.test.ts src/core/finishing.ts src/core/project.ts src/core/tile-edges.ts src/ui/finish-rack.ts tests/finish-rack.test.ts tests/core.test.ts
git commit -m "Add pixel sort controls and rules"
```

### Task 2: Sort pass, Across

**Files:**
- Create: `scripts/verify-sort.mjs`
- Modify: `src/rendering/sort.ts`, `src/rendering/StudioRenderer.ts`

**Interfaces:**
- Consumes: Task 1 rules.
- Produces:
  - `StudioRenderer.sortSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture`
  - GLSL fragments `sortMapFragment`, `sortRunFragment`, `sortStepFragment`, `sortGatherFragment` and `sortBackFragment`
  - The script, with named checks, `--baseline=` and `--only=`

- [ ] **Step 1: Write the failing render checks**

Build `scripts/verify-sort.mjs` from `scripts/verify-signal-path.mjs`, including its loop and seam helper, its baseline handling and its reallocation counting. Add these checks:

- `neutral`: one preset of every kind, plus an Image layer, equals the baseline byte for byte, and each render is non-blank.
- `sort-cpu`:
  - A 1-pixel-tall 2048x1 ramp-and-noise layer at angle 0 renders exactly the order `sortLine` predicts. Compare source positions recovered from a colour-coded layer, where each pixel's colour encodes its index.
  - Run it with Reverse, with Max run 64, and with a Low/High window.
- `sort-whole`: every output pixel's colour equals some input pixel's colour exactly, so no blending happens inside runs.
- `sort-hdr`: a 4.0 highlight inside a run keeps 4.0 at its new position.
- `sort-alpha`: on a soft-masked layer, no output pixel with alpha under 1/255 gains colour, and the transparent band between two shapes stays empty.
- `sort-angle`: angle 90 sorts downward and angle 0 sorts left to right. Angle 45 sorts along the diagonal: a diagonal line of runs moves along itself.
- `sort-range`:
  - Low .25 and High .8 leaves pixels outside the range in place, byte for byte.
  - Invert range swaps which pixels move.
- `sort-seek`: a render after a seek equals a fresh render of the same frame byte for byte.
- `sort-scale`: the same settings at 960 and 3840 wide, downsampled to 960, differ by a mean under 4/255.
- `sort-engage`: `sortAmount: .001` matches plain, with a mean difference under 1/255.
- `sort-float`: the sort targets are `RG32F`, and an index of 2047 with a run start of 2047 round-trips exactly.
- `sort-cost`: report only. The mean frame time at 960x540, 1920x1080 and 3840x2160 with Pixel sort on, against plain.
- `sort-gate`: fails if Pixel sort adds more than 12 ms at 1920x1080 on this machine.

- [ ] **Step 2: Run to verify failure**

Run: `node scripts/verify-sort.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline"`
Expected: FAIL, Pixel sort does not change the render.

- [ ] **Step 3: Implement the pass**

In `renderFrame`, after the lens pass and before the tile pass:

```ts
const sorted = sortActive(original) ? this.sortSource(original, layer, lensed, wrapped, width, height) : lensed;
```

Feed `sorted` to `tileSource`. Inside `sortSource`:

1. **Map.**
   - The sort buffer is `sortLineLength(span)` samples per line. Lines cover the frame's rotated bounding box, with one line per output pixel across.
   - Samples outside the frame are inactive.
   - The buffer stores the premultiplied colour, with linear filtering off for the gather.
2. **Runs.**
   - Each sample is active when alpha ≥ 1/255, its brightness is in range, and the run's chance hash passes. The range always tests brightness: linear Y of the unpremultiplied colour, clamped to 0..1 and sRGB-encoded (Ruling 13). Sort by (Brightness, Hue or Saturation, clamped to 0..1) sets only the order within a run.
   - Find run starts with log₂(N) pointer-jumping passes. Then split runs at multiples of Max run, converted to buffer samples. Max run is in 1080-line pixels, so convert it with `height / 1080` and the buffer's sample spacing.
   - The chance hash uses the run start, the line and the seed.
3. **Sort.**
   - Write `R = runStart * 4096 + round(value * 4095)` (or `4095 - …` for Reverse) and `G = index` into an `RG32F` target.
   - Run the bitonic network over each line: `log₂N · (log₂N + 1) / 2` passes, comparing `R` then `G`.
   - Inactive samples form one-sample runs, so they stay put.
4. **Gather.** Read colour from the buffer at `G`.
5. **Back.** Map from frame to buffer with nearest sampling, so no pixels blend. Then mix with the plain layer by `sortAmount`.

All targets are lazy and grow only within a frame, like the JPEG targets. Shrink them at the start of a frame, release them with the other finish targets when unused, and dispose them.

- [ ] **Step 4: Run checks**

Run: `npx tsc --noEmit && npm test && node scripts/verify-sort.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline"`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/verify-sort.mjs src/rendering/sort.ts src/rendering/StudioRenderer.ts
git commit -m "Add the pixel sort pass"
```

### Task 3: Rays, Rings and motion

**Files:**
- Modify: `src/rendering/sort.ts`, `src/rendering/StudioRenderer.ts`, `scripts/verify-sort.mjs`

- [ ] **Step 1: Add failing render checks**

- `sort-rays`: with Rays at centre (0, 0), a bright ring sorts outward along radii, and pixels exactly at the centre stay put.
- `sort-rings`: with Rings, runs follow circles around the centre. A radial bright line spreads around its circle, and its radius is unchanged within 1 px.
- `sort-centre`: Centre X .25 moves the Rays origin a quarter frame width to the right, in frame units, at both 960 and 3840.
- `sort-swing`:
  - Range swing 2 with depth .15 changes the result over the loop.
  - The loop closes at the seam (`TAU - 1e-4` against `0`) and repeats after a seek.
- `sort-spin`:
  - Spin 1 turns Across through a full turn, and Rays and Rings through a full turn, once per loop.
  - Phase 0 equals phase `TAU`, and the seam closes.
- `sort-chance`: Chance .5 leaves about half of the runs unsorted, within 10 points, and the same runs every time the same frame renders.
- `sort-polar-scale`: Rays and Rings at 960 against 3840, downsampled, differ by a mean under 5/255.

- [ ] **Step 2: Run to verify failure**

Run: `node scripts/verify-sort.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline" --only=sort-rays,sort-rings,sort-centre,sort-swing,sort-spin,sort-chance,sort-polar-scale`
Expected: FAIL.

- [ ] **Step 3: Implement**

- **Rays:** lines are angles and samples are radius. There is one line per output pixel of circumference at the frame's largest radius, capped at 4096 lines.
- **Rings:** lines are radii, one per output pixel, and samples are angles. Each line has `sortLineLength(circumference)` samples.
- **Back-mapping:** for every frame pixel, pick the nearest buffer sample, which keeps pixels whole.
- **Motion:**
  - Spin adds `sortSpin * wrapped` to the angle.
  - Range swing uses `swingRange` with `sortSwing` whole cycles.
  - Both are stateless functions of the wrapped phase.

- [ ] **Step 4: Run checks**

Run: `npx tsc --noEmit && npm test && node scripts/verify-sort.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline"`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/rendering/sort.ts src/rendering/StudioRenderer.ts scripts/verify-sort.mjs
git commit -m "Add Rays, Rings and pixel sort motion"
```

### Task 4: Controls and thumbnail

**Files:**
- Create: `src/ui/SortSection.tsx`, `src/ui/assets/finish/sort.jpg`
- Modify: `src/ui/FinishControls.tsx`, `src/ui/finish-thumbs.ts`, `scripts/make-finish-thumbs.mjs`, `scripts/verify-workspace-ui.mjs`, `scripts/verify-map.mjs`

- [ ] **Step 1: Write the failing UI checks**

Extend the workspace check:
- The Warp picker group shows Pixel sort with a thumbnail.
- Adding it opens controls that fit one screen for Across, Rays, and Rings with Range swing on.

Extend the Map read-only check so that Pixel sort's choices, sliders and number boxes are all disabled.

- [ ] **Step 2: Run to verify failure**

Run: `npm run test:workspace`
Expected: FAIL on the missing thumbnail.

- [ ] **Step 3: Implement**

- Add `SortSection`, following `SignalSections.tsx`.
- Shape and Sort by are choices. Invert range and Reverse are switches.
- Only continuous controls offer animation (`step < 1`).
- Render the thumbnail with `make-finish-thumbs.mjs --only=sort`, using a recipe that shows clear vertical streaks at 240 px. Leave every other thumbnail unchanged.

- [ ] **Step 4: Run all checks**

Run: `npx tsc --noEmit && npm test && npm run test:workspace && npm run test:map`
Expected: all pass. Rerun workspace up to twice for the known "Focus preview" timeout, and record each result.

- [ ] **Step 5: Commit**

```bash
git add src/ui/SortSection.tsx src/ui/FinishControls.tsx src/ui/finish-thumbs.ts src/ui/assets/finish/sort.jpg scripts/make-finish-thumbs.mjs scripts/verify-workspace-ui.mjs scripts/verify-map.mjs
git commit -m "Add Pixel sort controls and thumbnail"
```

### Task 5: Whole-branch proof

**Files:**
- Modify: `scripts/verify-sort.mjs`, `README.md`
- Create: `docs/sort-proof.md`

- [ ] **Step 1: Add final checks**

- `all-presets-neutral`: every preset equals the baseline byte for byte and is non-blank.
- `old-file`:
  - A project saved by the baseline build, with Tiles, Signal and Warp on, round-trips through disk.
  - It renders byte-identically.
  - The check is shown failing with a mutation.
- `stack`: Pixel sort with Warp, Split, Gradient, LED wall, VHS, CRT, Glow, Feedback and Time renders non-blank and repeats after a seek.
- `sheet`:
  - Covers every shape, every Sort by choice, Reverse, Invert range, and Max run at 40, 400 and 2048.
  - Uses Surface, Fractal, Liquid and Image layers, at three phases each.
  - Writes to `work/sort-proof/`.
  - Gates on these stated values: brightness at least 50% of plain, not black, and every choice differs from plain.
- `preview-cost`: report only. The mean frame time at 1280x720, 1920x1080 and 3840x2160 for each shape, against plain, plus the memory held at 4K.

- [ ] **Step 2: Run everything**

Run: `node scripts/verify-sort.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline"`
Expected: every check passes.

Run: `npx tsc --noEmit && npm test && npm run test:workspace && npm run test:map && node scripts/verify-signal-path.mjs --baseline="/Users/grego/Documents/ChatGPT/three VJ - Sort Baseline" --only=neutral,all-presets`
Expected: all pass.

- [ ] **Step 3: Review the sheets by eye**

Judge each choice against rules 2, 3 and 6 in `docs/effects-improvement-plan-2026-11-12.md`. Use stated Pass, Weak and Fail cutoffs. Retune defaults for a real failure, and record old and new values.

- [ ] **Step 4: Record results**

Write check results, preview times, memory, retunes and what was not verified to `docs/sort-proof.md`. Add a short section to `README.md`.

- [ ] **Step 5: Commit**

```bash
git add scripts/verify-sort.mjs docs/sort-proof.md README.md
git commit -m "Prove pixel sort"
```
