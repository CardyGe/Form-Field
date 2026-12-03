# Prism Rings, Stage 1 (look first) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sixth Form & Field instrument, `rings` ("Prism Rings"), with Loop playback, Even and Tunnel spacing, a rate-aware breath, the Safety governor and seven looks, plus stills at 16:9 for Greg to judge.

**Architecture:** A closed-form, stateless fragment shader (one pass) added to `bodies` in `src/rendering/instrument-shaders.ts`. A pure module `src/core/rings.ts` holds the breath, the safety tiers, the governor and every CPU-side phase; `InstrumentRenderer.draw` gets a per-kind hook that sets those values as uniforms. No GPU history.

**Tech Stack:** TypeScript, three.js ShaderMaterial (GLSL ES 3 via three), `tsx --test` for unit tests, Electron + Playwright scripts for renders.

**Spec:** `docs/superpowers/specs/2026-12-03-prism-rings-design.md` (read it first; this plan covers Plan stage 1 only). Reference sketch: `/private/tmp/claude-501/-Users-grego-Documents-ChatGPT-three-VJ/b147b6b5-e7d1-421d-9d4a-0fc3652a7d59/scratchpad/proto/demo3.html` (GLSL and CPU maths that were checked) and `.../scratchpad/breath.mjs`.

Work in the worktree `/Users/grego/Documents/ChatGPT/three VJ - Prism Rings` (branch `prism-rings`, based on `prep-fixes-combined`; `node_modules` is a symlink). Do not touch the main checkout. Stages 2 to 4 (Endless and live guard, integration, proof) get their own plans after the stage 1 gate.

## Global Constraints

- Kind key `rings`; name "Prism Rings"; every parameter key is prefixed `ring…` or `prism…`; **`prismAmount`, never `prism`** (Morphogen uses `prism`).
- Tiers, by `ringSafety` value 0, 1, 2: **Gentle** 3 Hz edge cycling, contrast cap 0.5, pixel period floor 4 px; **Show** (default, value 1) 8 Hz, 1.0, 3 px; **Open** unlimited, 1.0, 2 px. No tier is called "Installation" and none is a compliance claim.
- Breath is the rate-aware one: exponential at 0.55 ln/s while `N < S/0.55`, then linear `N = N₁ + S·τ`, soft ceiling at `ringsHigh` (knee 85%), `S = (cap − |flow|/loop) / r_max`; Flow is limited to 40% of the cap; Tunnel factor 0.72.
- Every look sets `scale: 1`. `r_max` at 16:9, scale 1, stretch 1 is `hypot(16/9/2, .5)` ≈ 1.02.
- Stage 1 has **no** `ringPlayback` parameter (Endless is stage 2; no dead controls).
- A new kind must have an entry in `src/core/default-pins.ts` (6 to 8 continuous, non-restart, visible, non-safety controls); `ringSafety`, `ringFlow` and the choice controls are never pinned.
- Style: this codebase writes compact TypeScript (`const p=(…)=>…`); match the neighbouring file. Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Never merge to main. Do not run `npm run measure:pins` before Task 5 (the kind must be final first).

## Review Focus

- `ringsLow > ringsHigh` after a MIDI or macro move: the governor clamps `low ≤ high`, never NaN. Pinned by Task 1 test.
- `motion = 0`, `cycles = 8`, `loop` of 0 or very short: finite output and no division by zero. Task 1 fuzz.
- Layer `transform.scale` of 0.05 or 8 (zoomed Map shapes): the governor uses `viewScale`, still under the cap. Task 1 test.
- Tunnel centre: never infinite or NaN at `r = 0`. Task 3 shader check (`verify-instruments` finite-output step).
- Overlay use (`backgroundOpacity = 0`) leaves paper transparent, ink opaque. Task 5 verify step.

---

### Task 1: The model (`src/core/rings.ts`)

**Files:**
- Create: `src/core/rings.ts`
- Test: `tests/rings.test.ts`

**Interfaces:**
- Produces:
  - `RING_TIERS: readonly { name: 'Gentle'|'Show'|'Open'; edgeHz: number; contrast: number; pixelFloor: number }[]` (index = `ringSafety`; Open `edgeHz: Infinity`).
  - `ringExtent(p: Record<string,number>, aspect: number, viewScale = 1): number`: `r_max` in field units = `scale · hypot(aspect/2/stretch, .5) · viewScale`.
  - `interface RingGovernor { slope: number; high: number; low: number; flow: number; edgeHz: number; limited: boolean }`
  - `ringGovernor(p: Record<string,number>, loopSeconds: number, aspect: number, height: number, viewScale = 1): RingGovernor`: `slope` in rings per second (field units), `high` after the tier cap and the pixel floor (`height/pixelFloor` in rings per height), `flow` clamped to 40% of the cap, `edgeHz` the resulting peak, `limited` true if `high` or `flow` was lowered.
  - `ringCount(x: number, g: RingGovernor, p: Record<string,number>, loopSeconds: number): number`: `N` at breath fraction `x ∈ [0,1)`; `ringBreath` blends in log space (`ln low + (ln N − ln low)·ringBreath·motion`).
  - `interface RingFrame { count: number; flowPhase: number; drift: number; spin: number; lo: [number,number]; centre: [number,number]; weight: number; contrast: number; tunnel: 0|1 }` and `ringFrame(p, phase: number, loopSeconds: number, aspect: number, height: number, viewScale = 1): RingFrame`. `phase` is the loop phase in radians as `InstrumentRenderer.draw` receives it; local phase = `phase·round(cycles) + phaseOffset·2π`; breath fraction `x = fract(local/2π)`; `flowPhase = fract(flow·phase/2π)`; `drift`, `spin` (turns `prismSpin`), `lo` and `weight` (weight ± `ringWeightDrift`) are periodic over the loop. `motion = 0` freezes everything at `x = .25`, `flowPhase = 0`.

- [ ] **Step 1: Write the failing tests** in `tests/rings.test.ts` (node:test + assert/strict):
  - `'peak rings at 16:9 with a 20 s breath match the checked sketch'`: params from the defaults (`ringsLow 7, ringsHigh 115, ringBreath 1, ringFlow 2, scale 1, stretch 1, motion 1, cycles 1, ringHold 1.35`), `loopSeconds 20`, `aspect 16/9`, `height 1080`: max of `ringCount` over 400 samples is within ±4 of 83 at Show and ±3 of 36 at Gentle, and ≥ 110 at Open.
  - `'edge cycling never exceeds the tier cap'`: for tier 0 and 1, over 200 random parameter sets (seeded LCG), `ringGovernor(...).edgeHz ≤ cap + 1e-9` and a finite-difference of `ringCount` times `ringExtent` plus `|flow|/loop` stays ≤ cap·1.02.
  - `'the governor clamps low to high and flow to 40% of the cap'`: `ringsLow 30, ringsHigh 20` gives `low ≤ high`, finite; `ringFlow 6` at Gentle with `loop 20` gives `|flow| ≤ floor(.4·3·20) = 24` (not binding) and with `loop 4` gives `|flow| ≤ 4`.
  - `'a zoomed layer is limited by its view scale'`: `viewScale 20` lowers `slope` by 20× compared with 1.
  - `'the frame closes over the loop'`: for each `x` of 0, .13, .5, .77, every numeric field of `ringFrame(p, phase)` equals that at `phase + 2π` (tolerance 1e-9, `flowPhase` and angles compared modulo their period), for `cycles` 1 and 3, spacing 0 and 1.
  - `'motion 0 holds one picture'` and `'every output is finite across a 10,000-value fuzz'` (random values over each parameter's own min/max from `INSTRUMENT_PARAMETERS.rings` once Task 2 exists; until then over the ranges in the spec table; `loopSeconds` ∈ {0, .01, 4, 600}).
- [ ] **Step 2: Run** `npx tsx --test tests/rings.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the signatures above. Use the maths in `breath.mjs` (`rate`, with `k = .55`, ceiling knee `.85·high`) and `demo3.html` (`govern`, `hzOf`); `slope = max(.2, cap − |flow|/loop)/rmax` capped at 22 rings per height per second (the clip's own rate; Open uses 22), Tunnel `rmax` factor 0.72 applied to the cap. Flow limit `floor(.4·cap·loop)`. Guard `loopSeconds ≤ 0` by using 20.
- [ ] **Step 4: Run the tests.** Expected: all pass (the fuzz test may be skipped until Task 2; it must exist and pass by Task 2 step 5).
- [ ] **Step 5: Commit** `git add src/core/rings.ts tests/rings.test.ts && git commit -m "Rings: the breath, safety tiers and governor as pure functions"`.

### Task 2: The kind, its parameters and registration

**Files:**
- Modify: `src/core/instruments.ts` (kind list, `INSTRUMENT_PARAMETERS.rings`, `specific.rings`, `INSTRUMENTS` entry), `src/core/project.ts` (visibility branch near line 656), `src/core/default-pins.ts`, `src/map/midimix.ts` (`CHARACTER`), `src/core/canvas-interaction.ts` (`preferred`), `src/ui/LayerControls.tsx` (icon map near line 88), `electron/export-manager.cjs` (kind allow-list, line 58) and `electron/export-manager.test.cjs` (line 109 list)
- Modify tests: `tests/instruments.test.ts` (title and counts: six), `scripts/verify-workspace-ui.mjs:409`, `scripts/verify-randomizer-ui.mjs:27`, `scripts/verify-canvas-interaction.mjs:197` (add `'rings'` to each kind list)
- Test: `tests/instruments.test.ts`, `tests/default-pins.test.ts`, `tests/tile-edges.test.ts`

**Interfaces:**
- Consumes: Task 1 `RING_TIERS` (for the Safety description text only).
- Produces: `INSTRUMENT_KINDS` gains `'rings'` (last); `INSTRUMENT_PARAMETERS.rings`; `createLayer('rings')` works; look ids listed in Task 4.

- [ ] **Step 1: Write the failing test.** In `tests/instruments.test.ts` change `5` to `6` and the title to "six instruments…". In `tests/rings.test.ts` add `'the rings kind has the spec parameters and hides what does not apply'`: `createLayer('rings')`, `visibleParameterDefinitions(layer).map(d=>d.key)` contains the main-surface keys and none of `lightHeight, fillLight, anisotropy, sheenAngle, clearcoat, lightAngle, roughness, flowDirection, travel, eddyScale, phrase, organic`; `ringSafety` default is 1.
- [ ] **Step 2: Run** `npx tsx --test tests/instruments.test.ts tests/rings.test.ts tests/default-pins.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement parameters** as `INSTRUMENT_PARAMETERS.rings = [...common() with motion default 1 and scale default 1, ...own]` using the spec's table (keys, labels, ranges, defaults, `Shape`/`Motion`/`Material` sections by what each does). Own keys, main: `ringSafety (0–2, step 1, 1)`, `ringsLow`, `ringsHigh`, `ringBreath`, `ringFlow (−6–6, step 1, 2)`, `ringWeight`, `ringWeightDrift`, `ringWobble`, `prismAmount`, `ringColour (0–2, step 1, 0)`, `ringSpacing (0–1, step 1, 0)`, `ringContrast`; advanced (`advanced:true` via `a()`): `prismAngle`, `prismSpin (−3–3, step 1)`, `prismPatches`, `prismSpread`, `ringWobbleScale`, `ringWobbleSpeed`, `ringCentreX`, `ringCentreY`, `ringWander`, `ringHold`, `ringFacets (0–12, step 1)`, `ringEdge`, `ringPaper`, `ringTear`. Each gets a plain `description` (what it does, in one sentence; `ringSafety` states the three caps from `RING_TIERS`). `specific.rings = []`. Add `INSTRUMENTS` entry `{kind:'rings', name:'Prism Rings', description:'Breathing rings that split into colour', palette: …, looks: [...]}` with looks from Task 4 (use a single placeholder look `prism-breath` with `{}` params until then).
- [ ] **Step 4: Implement registration.** `project.ts`: `if(layer.kind==='rings'){…}` mirroring the `glitchtunnel` branch: keep the ring-own keys, `scale, rotation, motion, cycles, phaseOffset, backgroundOpacity, saturation, hue, exposure, stretch, warp, warpScale, twist`, and `FINISH_KEYS`; hide everything else (the light and material keys and the directed keys), and hide `ringFacets`' dependants nowhere (all own keys always show). `default-pins.ts`: `rings: ['ringsHigh','ringsLow','ringBreath','ringWeight','ringWobble','prismAmount','ringContrast','hue']` (placeholder; Task 5 regenerates). `midimix.ts` `rings: ['ringsHigh','ringBreath']`; `canvas-interaction.ts` `rings: ['ringsHigh','prismAmount']`; icon: three concentric circles `<><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/></>`; allow `'rings'` in `export-manager.cjs` and its test list. Add `'rings'` to the three verify-script kind lists.
- [ ] **Step 5: Run** `npx tsx --test tests/*.test.ts && node --test electron/*.test.cjs`. Expected: all pass, including Task 1's fuzz test now over the real ranges. If `tests/tile-edges.test.ts` or `tests/quality.test.ts` fail only for the new kind, fix the cause in the kind's data, not the test.
- [ ] **Step 6: Commit** `git commit -m "Rings: the sixth instrument kind, its controls and registration"`.

### Task 3: The shader and the CPU-uniform hook

**Files:**
- Modify: `src/rendering/instrument-shaders.ts` (add `rings` to `bodies`), `src/rendering/InstrumentRenderer.ts` (hook in `draw`)
- Test: `scripts/verify-instruments.mjs` (runs every look), `tests/rings.test.ts`

**Interfaces:**
- Consumes: Task 1 `ringFrame`, `RingFrame`.
- Produces: `InstrumentRenderer` per-kind hook: `const CPU_UNIFORMS: Partial<Record<InstrumentKind,(layer:Layer,phase:number,width:number,height:number,clip:number)=>Record<string,number|number[]>>>` applied after the generic parameter uniforms and before `draw(m,target)`; the `rings` entry returns `{uRingCount, uRingFlowPhase, uRingDrift, uRingSpin, uRingLo (vec2), uRingCentre (vec2), uRingWeight, uRingContrast, uRingTunnel}`. A `number[]` of length 2 is copied into a `THREE.Vector2`. `clip` is the loop length in seconds.

- [ ] **Step 1: Write the failing test.** `tests/rings.test.ts`: `'instrumentFragment("rings") declares every uRing uniform the hook sets'` (import `instrumentFragment`, check each `uniform … uRingXxx` name appears in the source). Run: expect FAIL.
- [ ] **Step 2: Implement the shader.** Per the spec's "The field" section and `demo3.html`'s `F` string, ported to this file's conventions: `p = domain() − centre` (so Pattern scale, stretch, twist, warp, rotation apply; every look uses scale 1), per-channel centre offsets (`prismAmount`, `prismAngle + uRingSpin`, `prismPatches` noise, spread via `prismSpread`), Even: `φ = N·(1+spread·(c−1))·|p−d|`; Tunnel: `0.18·N·ln|p−d|` with the centre faded to the mean inside `r < .02`; `− uRingFlowPhase + uRingWobble·fbm`; ring cut `cos(2πφ) − cos(π·uRingWeight')` with analytic anti-aliasing from `fwidth(φ)` and a fade to the weight mean once the local period is under the tier's floor in pixels (use `uResolution.y`; floor passed through `uRingContrast`'s companion: add `uRingFloor` to the hook output), Facets (polygon radius), `ringEdge` softening, `ringTear` streaks (0 = none), colour modes by `ringColour` (Prism: paper·b per channel; Palette: `b.r·palette[0]+b.g·palette[1]+b.b·palette[2]` clamped; Mono: mix of `palette[3]`/`palette[4]`), contrast `mid + (colour − mid)·uRingContrast`. Output: `gl_FragColor = vec4(picture, mix(inkShare, 1., uBackgroundOpacity)) * surfaceCoverage(sourceUV(vUv))` where `inkShare = 1 − mean(b)`; do not call `outputField`. Declare the `uRing*` uniforms in the body string (the generic loop declares only parameter uniforms).
- [ ] **Step 3: Implement the hook** in `InstrumentRenderer.draw`: when `CPU_UNIFORMS[layer.kind]` exists, call it with `(layer, phase, width, height, clip)` and assign into `u` (create the key on first use, before the first `draw(m,target)`); `rings` calls `ringFrame(layer.params, phase, clip, width/height, height, 1/layer.transform.scale)` and adds `uRingFloor = RING_TIERS[round(ringSafety)].pixelFloor`.
- [ ] **Step 4: Run** `npx tsx --test tests/rings.test.ts` (expect pass) then `npm run build && node scripts/verify-instruments.mjs`. Expected: PASS for every look including `prism-breath`; if the script's checks fail for `rings` only (opaque at background 1, still at motion 0, overlay alpha, finite at range ends), fix the shader, not the script, except for the exemptions the spec already calls for.
- [ ] **Step 5: Commit** `git commit -m "Rings: the closed-form shader and the per-kind CPU uniform hook"`.

### Task 4: Seven looks and stills

**Files:**
- Modify: `src/core/instruments.ts` (`INSTRUMENTS` rings looks)
- Create: `scripts/render-rings-stills.mjs`
- Test: `tests/quality.test.ts`, `tests/instruments.test.ts`

**Interfaces:**
- Produces: look ids `prism-breath`, `pulse-rings`, `facet-halo`, `spiral-bloom`, `oil-ripple`, `infinite-tunnel`, `static-fan`; PNGs `work/prism-rings/<id>-t<k>.png` (k = 0..3 at loop phases 0, .25, .5, .75), 960×540.

- [ ] **Step 1: Define the looks** with the parameter sets and palettes from `demo3.html`'s `LOOKS` (map its keys: `split → prismAmount`, `splitAngle → prismAngle`, `splitSpin → prismSpin`, `splitNoise → prismPatches`, `mode → ringColour`, `spacing → ringSpacing`, `weight → ringWeight`, `paper → ringPaper`, `edge → ringEdge`, `hold → ringHold`, `wander → ringWander`, `facets → ringFacets`, `tear → ringTear`), each with `scale: 1`, `motion: 1`, the `FLAT_FINISH`-free defaults, a six-colour palette (palette[0..2] the primaries for Palette mode, `[3]` ink, `[4]` paper, `[5]` the field background), and distinct palettes (quality test). Prism Breath is first, Show tier. Spiral Bloom adds `twist` and `warp`; Static Fan keeps `ringsHigh 200` (the governor limits it below Open, which is the intent). **Infinite Tunnel in Stage 1 is Tunnel spacing in Loop playback** (Endless arrives in stage 2).
- [ ] **Step 2: Run** `npx tsx --test tests/*.test.ts`. Expected: pass (quality test: unique palette and structure per look; instruments test: look count matches presets).
- [ ] **Step 3: Write `scripts/render-rings-stills.mjs`** modelled on `scripts/verify-instruments.mjs` (esbuild bundle of `StudioRenderer`, Electron page, `exportPNG(project, phase, 960, 540)`), writing the 28 stills into `work/prism-rings/` and exiting non-zero on any page error. Add `"render:rings": "npm run build && node scripts/render-rings-stills.mjs"` to `package.json`.
- [ ] **Step 4: Run** `npm run render:rings`. Expected: 28 PNGs. Open at least one per look and judge by eye against the spec's looks list; tune parameters (never the model) until the seven are clearly different from each other and Prism Breath reads as breathing, growing rings with colour fringes. Record what was tuned in the commit message.
- [ ] **Step 5: Commit** `git add src scripts package.json && git commit -m "Rings: seven looks and a stills render"`.

### Task 5: Pins, thumbnail, full checks and the gate

**Files:**
- Modify: `src/core/default-pins.ts` (regenerated), `src/ui/assets/instruments/rings.png` (generated by `verify-instruments.mjs`), `README.md` (one short paragraph under the instruments list)
- Test: whole suite and scripts

- [ ] **Step 1: Run** `npm run measure:pins -- --only=rings`, review `work/pins/*.png`, then `npm run measure:pins` only if the repo's own README says the full run is the norm; otherwise write the printed picks for `rings` into `src/core/default-pins.ts`. Confirm `tests/default-pins.test.ts` passes (no `ringSafety`, no step-1 keys).
- [ ] **Step 2: Run** `npm test`, `npm run build`, `node scripts/verify-instruments.mjs` (regenerates `src/ui/assets/instruments/rings.png`), `node scripts/verify-instruments-ui.mjs`, `node scripts/verify-randomizer-ui.mjs`, `node scripts/verify-workspace-ui.mjs`, `node scripts/verify-canvas-interaction.mjs`, `node scripts/verify-perform-dials.mjs`. Expected: all pass. Fix `rings` data or add a documented exemption mirroring `glitchtunnel` only where the spec says so (Material keys hidden; Advanced disclosure present).
- [ ] **Step 3: Write the README paragraph**: what Prism Rings is, the three Safety settings with their caps, and the line "No setting is a certified photosensitivity test."
- [ ] **Step 4: Commit** `git commit -m "Rings: default pins, thumbnail and README"`.
- [ ] **Step 5: Stop at the gate.** Report to Greg: the branch, the stills folder, what passed, anything exempted. Wait for their look at the stills and the app before stage 2.
