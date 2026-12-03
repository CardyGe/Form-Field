# Fluted Glass, Stage 1 (look first) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A seventh Form & Field instrument, `fluted` ("Fluted Glass"): a marbled colour field seen through ribbed glass, with a loop-exact breath, marble flow and colour drift, three safety tiers, six looks, and stills at four screen shapes for Greg to judge.

**Architecture:** A closed-form, stateless fragment shader (one pass) added to `bodies` in `src/rendering/instrument-shaders.ts`, like Prism Rings. A pure module `src/core/flutes.ts` holds the breath, the safety tiers and the governor and computes every slow phase on the CPU; the per-kind CPU-uniform hook that Prism Rings added to `InstrumentRenderer.draw` gets a second entry. Safety only ever scales amounts (swing, flow distance, drift), never the loop length or `cycles`, so the loop closes exactly at every tier.

**Tech Stack:** TypeScript, three.js ShaderMaterial, `tsx --test` for unit tests, Electron + Playwright scripts for renders.

**Spec:** `docs/superpowers/specs/2026-12-03-fluted-glass-design.md` (read it first; this plan covers its Stage 1 only). Prototype shader and comparison images: `docs/superpowers/specs/fluted-glass-proto/` (`prototype-adaptive.frag.glsl` is the reference for the lens, rib band and panes; it is not code to ship).

**Base:** The worktree `/Users/grego/Documents/ChatGPT/three VJ - Fluted Glass`, branch `fluted-glass`, stacked on branch `prism-rings` (tip `336a03e` when this was written), because Prism Rings already added the per-kind CPU-uniform hook and the sixth-kind registrations this kind extends. If `prism-rings` has moved or merged to main, branch from where it is now (or from main once it has landed). Never touch the main checkout or `/Users/grego/Documents/ChatGPT/three VJ - Prism Rings`. `node_modules` is a symlink, as in that worktree. Stages 2 to 4 (readout UI, wall-limiter test, bench, Map checks, Endless, real-surface review) get their own plans after the stage 1 gate.

## Global Constraints

- Kind key `fluted`; name "Fluted Glass"; own parameter keys start `flute`, `pane` (then a capital letter) or `marble`; the tier control is `glassSafety`. Never reuse `columns, gap, stagger, depth, edge, lens, wobble, fade, split, colourDrift, flow, splitAngle, hold, contrast, breath` or anything starting `ring` or `prism`.
- Tiers by `glassSafety` 0, 1, 2 (default 1): **Gentle** rib-vs-field Michelson contrast cap 0.20, field flow 1 luminance cycle/s, rib edge cycling 3 Hz, rib width floor 3 px, colour drift 0.05 turns/s, breath period floor 8 s. **Show**: 0.40, 2.5, 3 Hz, 2 px, 0.12, 4 s. **Open**: uncapped (contrast 1), uncapped, uncapped, 2 px, uncapped, 0 s. No tier is a compliance claim; the Safety control's description says "No setting is a certified photosensitivity test."
- Safety changes amounts only: breath swing, flow and sway distance, drift amplitude. It never changes the loop length, `cycles` or any period.
- Breath: `window = paneOpen + (1 − paneOpen)·paneBreath·b`, `pitch = fluteWidth·(1 − .47·paneBreath·(1 − b))`, `b = 1 − motion·g·(1 − s(x))` where `s` is the smoothstep of the triangle `1 − |2x − 1|` over the breath cycle `x` and `g ∈ [0,1]` is the governor's swing scale. Motion 0 gives `b = 1`.
- Ribs are anchored to the screen centre, so they stay still while the window grows. Pitch is set in frame-height units and clamped so the window holds 12 to 60 ribs: `pitch = clamp(Ph, window·aspect/60, window·aspect/12)`.
- Panes show the same field at the same time: they differ in rib phase and colour offset only, never in time. Seams are measured from the top of the frame (defaults 0.50 and 0.86); seam B is always at least 0.1 below seam A.
- Every look: Pattern scale 1, Show tier, `paneOpen` ≤ 0.85 (so the window is under full width and the overlay check sees transparency), its own six-colour palette (swatches 0 to 4 are a cyclic ramp, 5 is the ground).
- Steppable controls can't be linked to sound or MIDI, so only `glassSafety` and `cycles` (shared) are stepped.
- Needs a `DEFAULT_PINS` row (6 to 8 continuous, non-restart, visible, non-safety controls); `glassSafety` is never pinned.
- Style: this codebase writes compact TypeScript (`const p=(…)=>…`); match the neighbouring file. Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Never merge to main. Do not run `npm run measure:pins` before Task 5.

## Review Focus

- Extreme shapes (9:16, 1:1, 16:9, 32:9) and a non-finite or zero aspect, height or view scale: finite output, and 12 to 60 ribs across the window. Pinned by Task 1 tests.
- A short loop or `cycles` 8 at Gentle (breath period under the floor): the loop still closes and the swing shrinks, the period never changes. Task 1 test.
- `paneSeamA` pushed above `paneSeamB` by a MIDI or macro move: seam B is lifted, no NaN, no inverted panes. Task 1 test.
- A layer scaled to 0.05 or 8 on the Map (`transform.scale`, so view scale 20 or 1/8): ribs thinner than the floor fade into the field and never shimmer; caps still hold. Task 1 test and Task 3 shader check.
- Overlay use (`backgroundOpacity` 0): the area outside the window is transparent and the window stays opaque; every look has `paneOpen` ≤ 0.85. Task 4 test and `verify-instruments`.

---

### Task 1: Worktree and the model (`src/core/flutes.ts`)

**Files:**
- Create: `src/core/flutes.ts`, `tests/flutes.test.ts`
- Copy in (untracked in the main checkout): `docs/superpowers/specs/2026-12-03-fluted-glass-design.md`, `docs/superpowers/specs/fluted-glass-proto/`, `docs/superpowers/plans/2026-12-03-fluted-glass-stage-1.md`

**Interfaces:**
- Produces:
  - `FLUTE_TIERS: readonly FluteTier[]` with `FluteTier = { name: 'Gentle'|'Show'|'Open'; contrast: number; flowHz: number; edgeHz: number; pixelFloor: number; driftRate: number; breathFloor: number }`, index = `glassSafety`, values from Global Constraints (`Infinity` for uncapped hertz and rates; contrast 1 for Open).
  - `LOBE = 0.55` (one marble lobe in field units; Task 3 recalibrates it against stills), `FLOW_REACH = 1.5·LOBE`, `SWAY_REACH = 0.3·LOBE`, `ORBIT_REACH = 0.6·LOBE` (distances at slider 1).
  - `capContrast(rib: number, body: number, cap: number): number`: returns the rib luminance moved toward `body` just far enough that Michelson `|rib − body| / (rib + body) ≤ cap`; unchanged when already inside the cap or `cap ≥ 1`; same side of `body`.
  - `type FluteLimit = 'contrast'|'flow'|'breath'|'drift'|'ribs'`.
  - `interface FluteFrame { window: number; pitch: number; seamA: number; seamB: number; flowA: number; flowB: number; flowMix: number; flowDist: number; orbit: number; swayAmp: number; angle: number; drift: number; contrast: number; soft: number; floorPx: number; edgeHz: number; flowRate: number; driftRate: number; limits: FluteLimit[] }`.
  - `fluteFrame(p: Record<string, number>, phase: number, loopSeconds: number, aspect: number, height: number, viewScale = 1): FluteFrame`. `phase` is the loop phase in radians. Slow phases stay periodic over it: `local = phase·cycles + phaseOffset·TAU` (frozen at `phase = 0`, with `angle = 0`, when `motion = 0` or `phase` is not finite), `x = fract(local/TAU)`, `angle = local`. `pitch` is in frame-height units. `flowA = x`, `flowB = fract(x + .5)`, `flowMix = 1 − |2·flowA − 1|` (weight of copy A; zero exactly when A wraps). `flowDist = marbleFlow·motion·FLOW_REACH·f`, `orbit = marbleFlow·motion·ORBIT_REACH·f`, `swayAmp = fluteSway·motion·SWAY_REACH·f`, where `f ≤ 1` is the flow scale chosen so that `flowRate = (flowDist·cycles/loop + (orbit + swayAmp)·TAU·cycles/loop)/LOBE ≤ tier.flowHz`. `drift = amp·sin(local)` in turns with `amp = marbleDrift·motion·.6·d`, `d ≤ 1` chosen so `driftRate = amp·TAU·cycles/loop ≤ tier.driftRate`. `g = min(1, (loop/cycles)/tier.breathFloor)` then lowered by bisection (24 steps) until `edgeHz ≤ tier.edgeHz`, where `edgeHz` is the fastest `|d(u)/dt|` of the rib coordinate `u = .5·aspect/pitch` at the frame edge sampled at 192 steps across one breath. `contrast = tier.contrast`; `soft = clamp(fluteSoft, 0, 1)`; `floorPx = tier.pixelFloor`. `limits` lists what the governor reduced: `'breath'` if `g` was lowered, `'flow'` if `f < 1`, `'drift'` if `d < 1`, `'ribs'` if `fluteRib·pitch·height/viewScale < floorPx`, `'contrast'` if `tier.contrast < 1`. Seams: `seamA = clamp(paneSeamA, .05, .88)`, `seamB = clamp(paneSeamB, seamA + .1, .98)`. Non-finite or non-positive `aspect`, `height`, `viewScale`, `loopSeconds` fall back to 16/9, 1080, 1 and 20; missing keys use the defaults in Task 2's table.

- [ ] **Step 1: Create the worktree and bring the docs in.**
  ```bash
  cd "/Users/grego/Documents/ChatGPT/three VJ" && git rev-parse --short prism-rings   # expect 336a03e; if different, use that tip and say so in the first commit message
  git worktree add "../three VJ - Fluted Glass" -b fluted-glass prism-rings
  ln -s "/Users/grego/Documents/ChatGPT/three VJ/node_modules" "../three VJ - Fluted Glass/node_modules"
  cp -R docs/superpowers/specs/2026-12-03-fluted-glass-design.md docs/superpowers/specs/fluted-glass-proto "../three VJ - Fluted Glass/docs/superpowers/specs/"
  cp docs/superpowers/plans/2026-12-03-fluted-glass-stage-1.md "../three VJ - Fluted Glass/docs/superpowers/plans/"
  ```
  Then in the worktree: `git add docs && git commit -m "Docs: Fluted Glass design, plan and prototype"`. All later steps run in the worktree.
- [ ] **Step 2: Write the failing tests** in `tests/flutes.test.ts` (header and helpers like `tests/rings.test.ts`: `lcg` seeded random, `DEFAULTS` with Task 2's defaults). Tests, each with these assertions:
  - `'the tiers are Gentle, Show, Open'`: names in order; `FLUTE_TIERS[2].edgeHz === Infinity`; Gentle `{contrast .2, flowHz 1, edgeHz 3, pixelFloor 3, driftRate .05, breathFloor 8}`; Show `{.4, 2.5, 3, 2, .12, 4}`.
  - `'the pitch holds 12 to 60 ribs across the window at every shape'`: for aspect in `[9/16, 1, 16/9, 32/9]`, 100 phases over the loop, default params: `window·aspect/pitch` within `[12 − 1e-9, 60 + 1e-9]`.
  - `'rib edges never cycle faster than the tier cap'`: 200 seeded random parameter sets (each key random within the ranges in Task 2's table, kept as a local const in the test) at tiers 0 and 1, random loop 1 to 300 s, `cycles` 1 to 8, aspect .6 to 3, view scale 1 to 4: from 600 frames over the loop, the measured `.5·aspect·|1/pitch₍k+1₎ − 1/pitch₍k₎| / (loop/600)` is `≤ 3·1.02`, and `frame.edgeHz ≤ 3 + 1e-9`.
  - `'flow and sway never exceed the tier rate'`: same sweep; recompute `(flowDist·cycles/loop + (orbit + swayAmp)·TAU·cycles/loop)/LOBE` from the frame and assert `≤ flowHz·1.001`; `frame.flowRate` equals it.
  - `'colour drift never exceeds the tier rate'`: peak `|drift|`-rate from the frame amplitude (`driftRate`) `≤ tier.driftRate`; and `|drift| ≤ .6`.
  - `'the contrast cap keeps Michelson at or under the cap'`: for 1,000 random `(rib, body)` in (0.01, 1] and caps `.2`, `.4`: `|r − body|/(r + body) ≤ cap + 1e-9` for `r = capContrast(rib, body, cap)`; `r === rib` when already inside; `Math.sign(r − body) === Math.sign(rib − body)`; `capContrast(a, b, 1) === a`.
  - `'the breath swing follows the period floor, never the loop'`: Gentle, aspect 9/16 (so the rib clamp stays out of the way), loop 2 s, `cycles` 1 (period 2 s vs floor 8 s): `fluteFrame` at `x = 0` and `x = .5` differ in `pitch` by at most `.25·` the swing they differ by at Open; `limits` contains `'breath'`.
  - `'the frame closes over the loop'`: for tiers 0 to 2, `cycles` 1 to 8, loops 1 to 300: every numeric field of `fluteFrame(p, 0, …)` and `fluteFrame(p, TAU, …)` agrees to 1e-9, except `flowA`/`flowB` which agree modulo 1 (compare `fract`-distance).
  - `'the two flow copies cross-fade to zero at their wrap'`: `flowMix` is 0 at `flowA = 0`, 1 at `flowA = .5`, and `flowMix(flowA) + flowMix(flowB) === 1` at 50 phases.
  - `'motion 0 holds one picture'`: frames at phase 0, 1 and 4 are deepEqual; `window = paneOpen + (1 − paneOpen)·paneBreath`, `pitch = fluteWidth` (when unclamped), `flowDist = orbit = swayAmp = drift = 0`.
  - `'seam B stays at least .1 below seam A'`: `paneSeamA: .9, paneSeamB: .2` gives `seamB ≥ seamA + .1` and `seamB ≤ .98`, both finite.
  - `'the pixel floor follows height and view scale'`: `limits` includes `'ribs'` for `fluteWidth .01, fluteRib .1, height 270, viewScale 1` at Gentle and not for `height 2160`; view scale 8 at height 1080 behaves like height 135.
  - `'missing keys and non-finite inputs fall back'`: `{}` params and `NaN` aspect/height/view/loop give finite fields.
  - `'every output is finite across a 10,000-value fuzz'`.
- [ ] **Step 3: Run** `npx tsx --test tests/flutes.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement `src/core/flutes.ts`** to the interface above, in the file style of `src/core/rings.ts` (read it first: same helpers `num`, `clamp`, `fract`, `loopOf`, `cyclesOf`). Cache the last governor result keyed on the inputs that affect it (params, loop, aspect, height, viewScale) so a frame costs under 0.1 ms.
- [ ] **Step 5: Run** `npx tsx --test tests/flutes.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `git add src/core/flutes.ts tests/flutes.test.ts && git commit -m "Fluted Glass: the breath, safety tiers and governor as pure functions"`.

### Task 2: The kind, its parameters and registration

**Files:**
- Modify: `src/core/instruments.ts` (kind list, `INSTRUMENT_PARAMETERS.fluted`, `specific.fluted`, `INSTRUMENTS` entry with the one look `marble-glass` for now), `src/core/project.ts` (visibility branch next to the `rings` one), `src/core/default-pins.ts`, `src/map/midimix.ts` (`CHARACTER`), `src/core/canvas-interaction.ts` (`preferred`), `src/ui/LayerControls.tsx` (icon map), `electron/export-manager.cjs` (kind allow-list near line 58), `electron/export-manager.test.cjs` (kind list near line 109)
- Modify tests/scripts: `tests/instruments.test.ts` (count 6 → 7, title "seven instruments…"), `tests/core.test.ts` and `tests/quality.test.ts` (the preset counts: add the number of fluted looks, 1 now), `scripts/verify-workspace-ui.mjs`, `scripts/verify-randomizer-ui.mjs`, `scripts/verify-canvas-interaction.mjs` (add `'fluted'` after `'rings'` in each kind list)
- Test: `tests/flutes.test.ts`, `tests/instruments.test.ts`, `tests/default-pins.test.ts`, `tests/tile-edges.test.ts`

**Interfaces:**
- Consumes: Task 1 `FLUTE_TIERS` (for the Safety description only).
- Produces: `INSTRUMENT_KINDS` gains `'fluted'` (last); `INSTRUMENT_PARAMETERS.fluted`; `createLayer('fluted')` works.

Parameters (`common()` with `scale` and `motion` defaults changed to 1, as Rings does, then these; key, label, min, max, step, default, section, description). Main:

| Key | Label | Range | Step | Default | Section | Description |
|---|---|---|---|---|---|---|
| `glassSafety` | Safety | 0–2 | 1 | 1 | Shape | Caps rib contrast, flow, edge speed, rib width, colour drift and breath speed: *(built from `FLUTE_TIERS` like Rings' `ringTiers`)*. No setting is a certified photosensitivity test. |
| `marbleSwirl` | Swirl | 0–1 | .01 | .6 | Shape | How hard the marble folds over itself. |
| `marbleDetail` | Detail | 0–1 | .01 | .35 | Shape | Fine veining on top of the broad lobes. |
| `marbleSpread` | Spread | .4–3 | .01 | 1.4 | Material | How far the field is pushed across the colour ramp; low is calm, high shows every colour. |
| `marbleShadow` | Shadow | 0–1 | .01 | .35 | Material | How much of the ground colour pools in the dark blobs. |
| `marbleDrift` | Colour drift | 0–1 | .01 | .5 | Motion | How far the colours slide round the ramp and back each cycle. |
| `marbleFlow` | Flow | 0–1 | .01 | .5 | Motion | How far the marble travels along Flow direction each cycle, and how much it evolves. |
| `fluteWidth` | Flute width | .01–.08 | .001 | .025 | Shape | Width of one flute, as a share of the frame height. |
| `fluteLens` | Lens | 0–1 | .01 | .55 | Shape | How much of the field each flute magnifies. |
| `fluteRib` | Rib | .1–.6 | .01 | .3 | Shape | Share of each flute taken by its bright rib. |
| `fluteTint` | Rib tint | 0–1 | .01 | .65 | Material | 0 makes clear glass ribs that carry the field's colour; 1 makes ribs of the first palette colour. |
| `fluteSoft` | Softness | 0–1 | .01 | .2 | Material | Softens rib edges; helps on LED walls and cameras. |
| `paneOpen` | Window | .35–1 | .01 | .7 | Shape | Width of the glass window at the narrow end of the breath. |
| `paneBreath` | Breath | 0–1 | .01 | .8 | Motion | How far the window and flutes widen and narrow each cycle. |
| `paneSplit` | Pane split | 0–1 | .01 | .6 | Shape | How different the three panes are in rib position and colour. |
| `paneJag` | Seam jag | 0–1 | .01 | .5 | Shape | How ragged the seams between panes are. |

Advanced (`a(...)`, `advanced:true`): `paneSeamA` "Seam A" .2–.7, step .005, .5, Shape; `paneSeamB` "Seam B" .6–.95, step .005, .86, Shape (seam B is held at least 0.1 below seam A); `fluteSway` "Sway" 0–1, .01, .3, Motion (slides the glimpse of field inside each flute; rib edges stay still); `fluteStagger` "Stagger" 0–1, .01, .4, Shape (a fixed random offset of each flute's glimpse); `fluteHighlight` "Highlight" 0–1, .01, .3, Material (brightness of the pale edge on each rib).

- [ ] **Step 1: Write the failing tests.** `tests/instruments.test.ts`: `6` → `7`, title "seven instruments…". In `tests/flutes.test.ts` add `'the fluted kind has the spec parameters and hides what does not apply'`: `createLayer('fluted')`; `visibleParameterDefinitions(layer)` keys include every key in the table above that is not advanced, plus `scale`, `motion`, `cycles`, `hue`, `flowDirection`; exclude `lightHeight, fillLight, anisotropy, sheenAngle, clearcoat, lightAngle, roughness, travel, eddyScale, phrase, organic`; defaults `glassSafety` 1, `scale` 1, `motion` 1; every `glass`/`flute`/`pane`/`marble` key is unique across `INSTRUMENT_PARAMETERS` of other kinds; `glassSafety` description matches `/certified/`; only `glassSafety` and `cycles` have `step >= 1`; no key from the collision list in Global Constraints. In `tests/core.test.ts` and `tests/quality.test.ts` raise the preset counts by 1.
- [ ] **Step 2: Run** `npx tsx --test tests/instruments.test.ts tests/flutes.test.ts tests/default-pins.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the parameters** in `instruments.ts` after the `rings` entry, with the `q(...)`/`a(...)` helpers and the table above. Add `fluted:[…]` to `specific` (the advanced keys), the `INSTRUMENTS` entry `{kind:'fluted', name:'Fluted Glass', description:'Marbled colour seen through ribbed glass', palette:['#f2661a','#e0607f','#9c6fd0','#8d8aa6','#98a02c','#0a0c05'], looks:[{id:'marble-glass', name:'Marble Glass', params:{}}]}`.
- [ ] **Step 4: Implement registration.** `project.ts`: `if(layer.kind==='fluted'){ const keys=new Set(['scale','rotation','motion','cycles','phaseOffset','backgroundOpacity','saturation','hue','exposure','stretch','warp','warpScale','twist','flowDirection',...FINISH_KEYS]); return definitions.filter(d=>/^(flute|pane[A-Z]|marble|glass)/.test(d.key)||keys.has(d.key)); }`. `default-pins.ts`: `fluted: ['marbleFlow','paneBreath','fluteWidth','marbleDrift','fluteLens','paneOpen','fluteTint','hue']` (placeholder; Task 5 regenerates). `midimix.ts`: `fluted: ['fluteWidth','paneBreath']`. `canvas-interaction.ts`: `fluted: ['fluteWidth','paneOpen']`. `LayerControls.tsx` icon: `fluted: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 3v18M12 3v18M16 3v18"/></>`. Add `'fluted'` to the export-manager allow-list and its test list, and to the three `scripts/verify-*.mjs` kind lists. Add a placeholder `bodies.fluted:/* glsl */`void main(){outputField(uPalette[0],1.);}`` in `instrument-shaders.ts` so the type checks until Task 3.
- [ ] **Step 5: Run** `npx tsx --test tests/*.test.ts && node --test electron/*.test.cjs`, then `npm run build`. Expected: all pass. If `tests/tile-edges.test.ts` or `tests/quality.test.ts` fail only for the new kind, fix the kind's data, not the test.
- [ ] **Step 6: Commit** `git commit -am "Fluted Glass: the seventh instrument kind, its controls and registration"`.

### Task 3: The shader, the CPU-uniform hook and the first stills

**Files:**
- Modify: `src/rendering/instrument-shaders.ts` (split `domain()` in `common`; the real `fluted` body), `src/rendering/InstrumentRenderer.ts` (second `CPU_UNIFORMS` entry)
- Create: `scripts/render-flute-stills.mjs`; add `"render:fluted": "npm run build && node scripts/render-flute-stills.mjs"` to `package.json`
- Test: `tests/flutes.test.ts`, `scripts/verify-instruments.mjs`

**Interfaces:**
- Consumes: Task 1 `fluteFrame`, `FluteFrame`, `capContrast`, `LOBE`; Prism Rings' `CPU_UNIFORMS: Partial<Record<InstrumentKind,(layer,phase,width,height,clip)=>Record<string,number|number[]>>>`.
- Produces: shader uniforms set by the hook (a `number[]` of length 2 becomes a `vec2`): `uGlassWindow, uGlassPitch, uGlassSeam (vec2: seamA, seamB), uGlassFlowA, uGlassFlowB, uGlassFlowMix, uGlassFlowDist, uGlassOrbit, uGlassSwayAmp, uGlassAngle, uGlassDrift, uGlassContrast, uGlassSoft, uGlassFloor`. `common` gains `vec2 domainAt(vec2 uv)` (the body of `domain()` with `sourceUV(vUv)` replaced by `uv`), and `domain()` becomes `return domainAt(sourceUV(vUv));`, so every other kind renders identically.

- [ ] **Step 1: Write the failing test.** `tests/flutes.test.ts`: `'instrumentFragment("fluted") declares every uGlass uniform the hook sets'` (match `uniform (float|vec2) [^;]*\\bName\\b` for each name above), as the Rings test does.
- [ ] **Step 2: Run** `npx tsx --test tests/flutes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Split `domain()`** as described. Run `npm run build && node scripts/verify-instruments.mjs --quick`; expected: every existing kind still passes (this proves the split changed nothing).
- [ ] **Step 4: Write the shader body** from `prototype-adaptive.frag.glsl`, with these decisions (the rest is yours to tune against the prototype and `clip-vs-prototype.png`):
  - Screen space: `uv = sourceUV(vUv)`, `y = 1. − uv.y` (seams are measured from the top), `xc = uv.x − .5`. Inside the window when `abs(xc) ≤ uGlassWindow/2` (edge antialiased with `fwidth`); outside, coverage 0. Finish with `outputField(colour, coverage)` times `surfaceCoverage`, so Field background 0 makes the area outside the window clear.
  - Panes: `gi = floor(xc·uAspect/uGlassPitch)`; pane 0, 1, 2 by `y` against `uGlassSeam.x`/`.y` plus a per-flute jag `(hash21(vec2(gi, k)) − .5)·.04·uPaneJag`. Per pane: rib phase offset `pane·.37·uPaneSplit`, ramp offset `pane·.11·uPaneSplit`, field y offset `pane·.31·uPaneSplit`.
  - Lens (screen x units): `u = xc·uAspect/uGlassPitch + phase`, `i = floor(u)`, `f = fract(u)`, `hj = hash21(vec2(i, pane+1.3))`; sample at `xs = (i + .5 − phase)·pitchX + (f − .5)·pitchX·mag + (hj − .5)·.03·uFluteStagger` with `pitchX = uGlassPitch/uAspect`, `mag = .764·uFluteLens`, and `ys` jittered by `(hash − .5)·.0375·uFluteStagger`.
  - Field: `p = domainAt(vec2(xs, 1. − ys))·1.9` (the prototype's field scale), then the prototype's iterated domain-warped fbm with `uMarbleSwirl` scaling the warp (`2.2·swirl/.6`), `uMarbleDetail` weighting the upper octaves, the translation by `uFlowDirection` direction `d`: two copies at `p − d·uGlassFlowDist·flowA` and `p − d·uGlassFlowDist·flowB` mixed by `uGlassFlowMix` (**no ghosting**: if the mix softens the marble, blend after the colour ramp, or shrink `FLOW_REACH`), an orbit of radius `uGlassOrbit` at angle `uGlassAngle` added to the warp seeds in place of the prototype's `t` terms, and a per-flute sway `d·uGlassSwayAmp·sin(uGlassAngle + hj·TAU)`. The shader never reads `uPhase`.
  - Colour: own cyclic ramp over `uPalette[0..4]` that wraps from swatch 4 to 0 with smoothstep between stops (not the shared `colour()`), `x = (s − .5)·2.2·uMarbleSpread`, ramp position `x·.62 + .45 + uGlassDrift + paneRamp`; `uMarbleShadow` pools `uPalette[5]` into the low field values.
  - Ribs: rib band `smoothstep(0,.04,f)·(1 − smoothstep(rib − .04, rib, f))` with `rib = uFluteRib`, widened by `uGlassSoft` and analytic antialiasing from `fwidth(f)`; rib colour `mix(far·1.25, uPalette[0], uFluteTint)` where `far` is the field sampled `.35` of a flute away (prototype); pale edge `uFluteHighlight`. Cap with the CPU model's rule per pixel: luminance `L = dot(rgb, vec3(.2126,.7152,.0722))`; if Michelson of rib `L` against body `L` exceeds `uGlassContrast`, scale the rib rgb by `capContrast(L, bodyL, cap)/L` (write the same formula in GLSL; hue is kept).
  - Pixel floor: local rib width in pixels `= uFluteRib·pitchPeriodPx` with `pitchPeriodPx = 1./max(length(vec2(dFdx(u), dFdy(u))), 1e-6)`; fade the rib weight to zero between `.5·uGlassFloor` and `uGlassFloor` (ribs vanish into the field, never to black).
- [ ] **Step 5: Add the hook entry** to `CPU_UNIFORMS`: `fluted:(layer,phase,width,height,clip)=>{const f=fluteFrame(layer.params,phase,clip,width/height,height,1/layer.transform.scale);return {uGlassWindow:f.window, uGlassPitch:f.pitch, uGlassSeam:[f.seamA,f.seamB], uGlassFlowA:f.flowA, uGlassFlowB:f.flowB, uGlassFlowMix:f.flowMix, uGlassFlowDist:f.flowDist, uGlassOrbit:f.orbit, uGlassSwayAmp:f.swayAmp, uGlassAngle:f.angle, uGlassDrift:f.drift, uGlassContrast:f.contrast, uGlassSoft:f.soft, uGlassFloor:f.floorPx};}`.
- [ ] **Step 6: Write `scripts/render-flute-stills.mjs`** with the same esbuild bundle, Electron page and `exportPNG` setup as the top of `scripts/verify-instruments.mjs`. It renders every `fluted` look at phases 0, .25, .5, .75 at 960×540 into `work/fluted/<id>-t<k>.png`, plus the first look at 540×960, 720×720 and 1280×360 (phase .5) into `work/fluted/shape-<w>x<h>.png`, then runs four byte-comparisons on small renders and exits non-zero on any failure or page error: (a) `flowDirection` 0 vs π differ at `organic` 0; (b) `glassSafety` 0 vs 2 differ on the first look; (c) `motion` 0 renders at phases .2 and 3.4 are identical; (d) the default look at phase 0 and phase 2π are identical.
- [ ] **Step 7: Run** `npx tsx --test tests/flutes.test.ts`, then `npm run build && node scripts/verify-instruments.mjs --quick`, then `npm run render:fluted`. Expected: tests and checks pass; stills written. Open the stills: the first look must read as warm marbled colour through ribbed glass, ribs even, three visibly different panes, window narrower than the frame at phase 0 and wider at .5, no ghosting at phases .25 and .75 (the cross-fade point), and the four shapes each showing 12 to 60 ribs. Recalibrate `LOBE` (and `FLOW_REACH` etc. in `flutes.ts`) so one lobe of the rendered marble matches it: render the field at two translations and take the offset at which they decorrelate. Tune the shader and constants, not the tests, until these hold. If `verify-instruments` flags `fluted` only, fix the shader, not the script.
- [ ] **Step 8: Commit** `git add -A && git commit -m "Fluted Glass: the closed-form shader and the per-kind CPU uniform hook"`.

### Task 4: Six looks

**Files:**
- Modify: `src/core/instruments.ts` (`INSTRUMENTS` fluted looks), `tests/core.test.ts`, `tests/quality.test.ts` (counts: 6 looks, so +5 more than Task 2), `tests/flutes.test.ts`

**Interfaces:**
- Produces: look ids `marble-glass`, `glacier`, `indigo-ink`, `neon-ribs`, `moss-gold`, `pastel-calm`.

- [ ] **Step 1: Write the failing test.** `tests/flutes.test.ts`: `'every fluted look keeps the window under full width and a unique palette'`: for each look, `applyPreset(createLayer('fluted'), look.id)` has `params.paneOpen ≤ .85`, `params.scale === 1`, `params.glassSafety === 1`, and the six palettes are pairwise distinct. In `tests/instruments.test.ts` or the existing look-count test, expect 6 fluted looks.
- [ ] **Step 2: Run** `npx tsx --test tests/flutes.test.ts`. Expected: FAIL.
- [ ] **Step 3: Define the looks** (each an object like the Prism Rings entry; palette swatches 0 to 4 ramp, 5 ground; start from these and tune by eye in Step 5; the quality test decides what counts as a distinct, saturated palette):

  | id / name | palette | params |
  |---|---|---|
  | `marble-glass` Marble Glass (first; the instrument's identity) | `#f2661a #e0607f #9c6fd0 #8d8aa6 #98a02c #0a0c05` | `{}` |
  | `glacier` Glacier | `#1f6fd1 #38b6e8 #8fe3ee #5a5fd8 #d8f1f7 #06101c` | `fluteWidth .018, marbleSwirl .8, paneSplit 1, paneOpen .6, marbleFlow .35` |
  | `indigo-ink` Indigo Ink | `#2a2f8f #5b61c8 #1b1d5a #8c90e0 #0d0f33 #05060f` | `fluteWidth .032, fluteRib .22, marbleSpread 2.2, marbleShadow .7, paneBreath .5` |
  | `neon-ribs` Neon Ribs | `#ff2d95 #ffe600 #00e5ff #7a2cff #39ff14 #050008` | `fluteWidth .022, fluteTint 1, fluteHighlight .6, marbleDetail .6, marbleDrift .9, marbleFlow .8` |
  | `moss-gold` Moss and Gold | `#c9a227 #7a8f2a #3f6b2a #e0b84a #a8541e #0b0d04` | `fluteWidth .04, fluteLens .8, marbleSwirl .4, paneJag .9, paneOpen .5` |
  | `pastel-calm` Pastel Calm (low contrast, installation-calm) | `#f4b6a3 #e8a7c3 #b9a6e0 #a6c3e8 #c5e0b0 #1a1620` | `fluteWidth .03, fluteTint .3, fluteHighlight .1, marbleSpread .8, marbleFlow .25, marbleDrift .3, fluteSoft .4, paneBreath .5` |

  Every look sets `scale: 1` implicitly (the kind default) and none sets `glassSafety`.
- [ ] **Step 4: Run** `npx tsx --test tests/*.test.ts && node --test electron/*.test.cjs`. Expected: pass. If the quality test rejects a palette, change the palette (more saturated, or a darker or lighter ground), not the test.
- [ ] **Step 5: Run** `npm run render:fluted` and open every look's four stills. Tune parameters and palettes (never the model) until the six are clearly different from each other, Marble Glass is striking at first glance, and each reads as ribbed glass over a marble, not as stripes over noise. Record what was tuned in the commit message.
- [ ] **Step 6: Run** `node scripts/verify-instruments.mjs --quick`. Expected: PASS for all six looks (opaque at Field background 1, transparent outside the window at 0, loop, seek, motion-0 still, finite at range ends).
- [ ] **Step 7: Commit** `git add -A && git commit -m "Fluted Glass: six looks"`.

### Task 5: Pins, thumbnail, full checks and the gate

**Files:**
- Modify: `src/core/default-pins.ts` (the `fluted` row only), `src/ui/assets/instruments/fluted.png` (generated), `README.md` (one short paragraph under the instruments list)
- Test: whole suite and scripts

- [ ] **Step 1: Run** `npm run measure:pins -- --only=fluted`, review `work/pins/*.png`, and write the printed picks for `fluted` into `src/core/default-pins.ts` (commit only that row, not other kinds' rows). Confirm `npx tsx --test tests/default-pins.test.ts` passes (no `glassSafety`, no step-1 keys).
- [ ] **Step 2: Run** `npm test`, `npm run build`, `node scripts/verify-instruments.mjs` (full, not `--quick`; it also writes `src/ui/assets/instruments/fluted.png`), `node scripts/verify-instruments-ui.mjs`, `node scripts/verify-randomizer-ui.mjs`, `node scripts/verify-workspace-ui.mjs`, `node scripts/verify-canvas-interaction.mjs`, `node scripts/verify-perform-dials.mjs`. Expected: all pass. The full `verify-instruments` also proves every visible control changes the picture (the no-inactive-controls check); if one fails, fix the control's effect, not the script. Add a documented exemption only where the spec calls for one.
- [ ] **Step 3: Write the README paragraph**: what Fluted Glass is, the three Safety settings with their caps, that the breath, flow and drift always close with the loop, and the line "No setting is a certified photosensitivity test."
- [ ] **Step 4: Commit** `git add -A && git commit -m "Fluted Glass: default pins, thumbnail and README"`.
- [ ] **Step 5: Stop at the gate.** Report to Greg: the branch and base commit, the stills folder `work/fluted/`, what passed, anything exempted, the calibrated `LOBE`, and what was tuned. Wait for their look at the stills and the app before stage 2 (readout UI, wall-limiter test, bench, Map checks).
