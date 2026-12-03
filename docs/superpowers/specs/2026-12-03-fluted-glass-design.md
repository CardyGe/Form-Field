# Fluted Glass: design

Date: 2026-12-03. Status: approved 3 Dec 2026; Stage 1 built on branch `fluted-glass`.

**Deviations from the first design (Stage 1 build).**
- Below the pixel floor the ribs fade to the average tint over a flute, not to the field; stagger and sway fade with them.
- The cyclic ramp offset is .15, not .45.
- LOBE is .5, not .55, and the flow governor now scales it by Spread above the default (1.4), because the colour ramp makes luminance cycle faster.
- The governor also counts and scales Domain warp (the hook overrides `uWarp` and zeroes `uOrganic`).
- Stage 2: `fluteWidth` is a 0..1 position (default .285), not a pitch in frame-height units. The base pitch is `pMin * (pMax / pMin) ** w` with `pMin = paneOpen * aspect / 60 / (1 - .47 * paneBreath)` (60 ribs across the narrowest window at w = 0) and `pMax = (paneOpen + (1 - paneOpen) * paneBreath) * aspect / 12` (12 across the widest window at w = 1). Both use constants only, never the breathing window or time, so ribs do not move when the window grows and the control works at every screen shape and at the default Breath. The 12 to 60 clamp and the breath narrowing are unchanged. Stage 1 saved values are clamped, not converted (the kind is unreleased).

Evidence tags: [M] measured on the reference clip or read in the code, [P] seen in the throwaway prototype, [S] source or published research, [I] my judgement (to be checked on a real surface).

## 1. Intent

Greg shared an 11 s portrait clip (720x1280, 30 fps) of a soft marbled colour field (orange, pink, violet, lilac-grey, olive, near-black) seen through ribbed ("fluted") glass. They want an **instrument for Form & Field** that has that look and behaviour: the growth, the flow, the colour change, many parameters and settings, integrated like the other instruments, and ready for a professional art installation on screens of many sizes.

The clip is inspiration, not target. This ships as one standalone instrument kind with its own looks. There is no "match the source" preset that recreates the clip.

Decisions already taken by Greg:
- **Breath first.** The window width and flute pitch breathe on a loop. Open once and hold waits for the Endless clock from Prism Rings stage 2.
- **Adaptive to screen size, option 1: screen-relative only.** The instrument uses only the aspect, the draw height in pixels and the view scale, which is all the app tells an instrument. No physical size or viewing distance settings.

## 2. What the effect is

All from the clip [M] unless tagged otherwise.

- **Field.** A slowly flowing marbled gradient map: iterated domain-warped noise mapped through a cyclic colour ramp. Flow is at least 0.5 frame-heights/s downward (a lower bound; block matching saturated). Dark blobs swell as the clip goes on.
- **Flutes.** About 23 to 31 vertical ribs across the window. Each rib is about 30% of its pitch wide (about 10 px on 720), saturated orange to amber with pale edges. Between ribs the glass shows a magnified sliver of the field with a small per-flute jitter. Ribs are static once growth ends (median drift 0).
- **Panes.** Three panes with seams at 0.50 and 0.86 of the height, ragged per flute. Each pane has its own rib phase and colour offset. The panes show the **same field at the same time** (seam correlation 0.70 at lag 0, under 0.11 at every other lag), so panes differ in space and colour only, never in time.
- **Growth.** The window widens from 0.71 to 1.0 of the width in about 1.5 s. Flute pitch grows from 17 to 32 px (0.0133 to 0.025 of height) over about 5 s.
- **Colour change.** The gradient map drifts: orange share goes 9% to 36%, olive shows near 2 to 3 s and 9 to 10 s.
- **Numbers.** Rib-vs-field Michelson contrast (linear luminance) median 0.29, p10 0.18, p90 0.53, max 0.71. Ribs cover about 22% of the area; rib median luminance 0.28 against field 0.16. Mean linear luminance 0.14 to 0.23. The clip does not loop.
- **Not built in.** The clip is effectively 20 fps (every third frame repeats) and carries grain. Neither is part of the instrument; Finish already does grain and stepping.

A software-rendered throwaway prototype in `docs/superpowers/specs/fluted-glass-proto/` (`prototype.frag.glsl`, `prototype-adaptive.frag.glsl`, `clip-vs-prototype.png`, `adaptive-shapes.png`) shows a stateless closed-form shader is enough [P]. It is a reference for the look and the lens maths, not code to ship.

## 3. Goals

1. A new instrument kind `fluted` ("Fluted Glass") that looks like marbled colour through ribbed glass and is playable: every main control has a visible effect within 2 s.
2. Growth, flow and colour change as first-class controls (the breath, the marble flow, the palette drift).
3. Exact loop closure (Loop is the default), exact seek and export, free recovery from GPU context loss. This is why the kind is stateless.
4. Safe by default for large surfaces: three safety tiers (Gentle, Show default, Open) with a readout of what is being limited.
5. Adaptive: correct and good-looking from phone portrait to 32:9 wall, without physical size inputs.
6. Integrated the way the other kinds are: registered everywhere a kind is registered, with looks, thumbnail, pins, tests and docs.

## 4. Non-goals

- The clip's 20 fps stepping and grain (Finish owns them).
- Glass as a Finish for any layer (possible later).
- Physical wall size and viewing distance settings (that was option 3, declined).
- A real fluid simulation (stateful, can't loop or seek).
- Certifying to ITU-R BT.1702 or any standard. A hard pass would need rib contrast near 0.1, which is a separate decision. No tier is a compliance claim.
- Endless / open-once-and-hold in v1.
- Recreating the clip as a preset.

## 5. Anti-goals (failures even if it "works")

- Strobing, or the always-on wall limiter pumping while a look plays at Gentle or Show.
- Silent flattening: a limit that changes the picture without the readout saying so.
- Every look reading as the clip.
- A main control that does nothing visible in 2 s.
- Losing exact loop closure (frame 0 must equal the loop end, no ghosting).
- UI that feels machine-made: short labels, no decoration.

## 6. Constraints

- **Architecture.** One fragment shader through the existing Studio `InstrumentRenderer`. Scene-linear RGBA16F pipeline; a sub-LSB dither already happens at the 8-bit output [M].
- **Kinds.** `INSTRUMENT_KINDS` is `livingink, relief, resonance, texturecuts, glitchtunnel` on main; Prism Rings adds `rings` [M]. Fluted Glass is the seventh kind and lands after Prism Rings, rebased onto it, because both edit the same registries and tests.
- **Shared inputs.** Instruments receive `aspect`, draw `height` in px and `viewScale` (Map shape scale) and nothing else [M].
- **Shared params.** `scale`, `rotation`, `motion`, `cycles`, `backgroundOpacity`, `saturation`, `hue`, `exposure`, plus advanced field params (`stretch`, `warp`, `warpScale`, `twist`, `phaseOffset`), directed params (`organic`, `flowDirection`, `travel`, `eddyScale`, `phrase`) and material params (lighting and so on).
- **Palette.** `uPalette[6]`: swatches 0 to 4 are a ramp, 5 is ground. The shared `colour()` clamps at swatch 4 and jumps on wrap, so this kind needs its own cyclic ramp.
- **Linking.** Params with `step >= 1` and `preparation` params can't be linked to sound, MIDI or macros (`reactable()`), so everything is continuous except the safety tier (stepped, like `ringSafety`).
- **Key collisions to avoid.** `columns`, `gap`, `stagger`, `depth` (Relief); `edge`, `lens`, `wobble`, `fade`, `split`, `colourDrift` (Glitch Tunnel); `flow` (Living Ink); `splitAngle`; `hold`; `contrast`; `breath`; anything starting `ring` or `prism`. The new kind's keys start `flute`, `pane` or `marble`.
- **Existing checks it must pass.** `scripts/verify-instruments.mjs` (Loop default, motion 0 static, no inactive controls, finite output at range ends); `tests/quality.test.ts` (unique palette per look); `tests/instruments.test.ts` (hard-codes the kind count, to be bumped); `scripts/verify-instruments-ui.mjs` (expects a `scale` param and an Advanced disclosure). `visibleParameterDefinitions` in `project.ts` has whitelist branches per kind and needs one for `fluted`.
- **Flash guards.** Off by default after the audit; an always-on coarse wall limiter remains (acts when about 10% of 32x18 cells flash faster than about 3/s) [M]. `tile-edges.ts` blocks non-surface kinds automatically.
- **Pins.** `DEFAULT_PINS` in `src/core/default-pins.ts` needs a row per kind, from `npm run measure:pins`. Commit only the new row.
- **Process.** Own worktree from `prep-fixes-combined` (never the main checkout or the Prism Rings worktree). Recheck that branch's tip before creating it; the audit was on its last check. Merging to main always needs Greg's say-so. No big-file refactors before the 6 Dec party test. Show striking looks early; heavy proofs come later.

## 7. Approaches considered

| | A. Stateless instrument kind (chosen) | B. Real fluid simulation | C. New layer kind with its own renderer |
|---|---|---|---|
| What | One closed-form shader in the instrument renderer | Navier-Stokes ping-pong, glass pass on top | Own layer type, renderer and plumbing |
| Loop, seek, export | Exact, free | Drifts; needs a recorded loop | Depends |
| GPU context loss | Free recovery | Loses state | Needs its own handling |
| Cost to build | One kind, about 16 registry files | Large, plus state management | About 21 files |
| Look fidelity | Marble-like, not fluid-exact | Truer fluid | Same as A |

A wins because the look doesn't need real fluid dynamics (the prototype shows this [P]), and it keeps loop, seek, export and recovery working. A "glass Finish" that works on any layer stays a later option.

## 8. The design

### 8.1 Kind and look

- Kind id `fluted`, label "Fluted Glass" (working name). Stateless. Loop is the default and closes exactly.
- Palette: swatches 0 to 4 form a **cyclic** ramp with its own wrap (a custom ramp function, not the shared `colour()`); swatch 5 is ground. First look colours, to tune by eye: orange `#f2661a`, pink `#e0607f`, violet `#9c6fd0`, lilac `#8d8aa6`, olive `#98a02c`, ground `#0a0c05`.

### 8.2 Field (the marble)

- Coordinates from the shared `domain()` so `scale`, direction, `stretch`, `twist`, `warp` apply to the field; flutes live in unwarped screen space. Reuse `smoothNoise`.
- Prototype recipe [P]: iterated domain-warped fbm (`q`, `r`, final), then `x=(s-.5)*3.1` contrast stretch into the cyclic ramp. Field coordinates follow the real aspect: `vec2((xs.x-.5)*uAspect, y-.5)*1.9`.
- **Flow must close the loop.** Use the shared `flowDirection`. Recommended: two-phase advection (two copies of the field translated by phase `k` and `k+0.5`, cross-faded by a triangle weight), which is exactly periodic. Alternative: a circular orbit in noise space. Left to the builder, with a gate: frame 0 equals loop end and no visible ghosting from the cross-fade.

### 8.3 Flutes (the glass)

- Lens per flute, from the prototype [P]: `u = xl/P + ph; i = floor(u); f = fract(u); xs = (i + .5 - ph)*P + (f - .5)*P*mag + (hj - .5)*.012`, with `mag` about .42. The field is sampled at `xs`, so each flute shows a magnified sliver.
- Rib band: `rib = smoothstep(0,.04,f) * (1 - smoothstep(.26,.31,f))`. Rib colour is a palette accent mixed with a far, bright sample of the field (prototype mix about .35). Exact lens and rib colour model are the builder's to tune against the prototype.
- Edges antialiased analytically with `fwidth`. A `fluteSoft` control widens the edge for LED or camera moiré.

### 8.4 Panes

Three panes with seams at `paneSeamA` (.5) and `paneSeamB` (.86), ragged per flute by `paneJag`. Each pane has its own rib phase and colour offset (`paneSplit`). Same field, same time, so no time offsets [M]. Seam B must stay above seam A by at least .1.

### 8.5 Breath (growth)

`b(x)` is a smooth triangle over the breath cycle `x`.
- `window(x) = paneOpen + (1 - paneOpen) * paneBreath * b(x)`
- `pitch(x) = base(fluteWidth) * (1 - .47 * paneBreath * (1 - b(x)))` (the clip's 17 to 32 px ratio is about .53); `base` is the Stage 2 position mapping in the Deviations block
- Motion 0 holds the open state (`b = 1`). `paneOpen` and `fluteWidth` stay active at breath 0, which satisfies the no-inactive-controls check.
- **Timing (mirrors Prism Rings, which I read in `src/core/rings.ts`).** The loop length and the integer `cycles` (1 to 8) are never changed by safety. The breath runs exactly `cycles` times per loop, so the loop always closes; marble flow and palette drift also run a whole number of periods or turns per loop. When a tier cap would be exceeded, the governor scales the **amount** down (breath swing, flow distance, drift turns), never the period, and the readout says so. So the "breath period floor" and "colour drift cap" in 8.7 mean: if loop length / `cycles` is shorter than the floor, the breath swing shrinks toward zero (at the extreme the breath holds open, and the readout shows "Breath limited"). A very short loop or high `cycles` can therefore make `paneBreath` look weaker at Gentle and Show; Open lifts it.

### 8.6 Adaptivity (option 1)

- `fluteWidth` is a position between the finest and widest ribs (Deviations block), converted to a pitch in frame-height units and clamped per instant: `pitch = clamp(pitch, window * aspect / 60, window * aspect / 12)`. That keeps 9:16, 1:1, 16:9 and 32:9 all showing 12 to 60 ribs, and the control moves the rib count over its whole travel at each. [P: `adaptive-shapes.png`]
- Field coordinates follow the real aspect, so the marble isn't stretched.
- Pixel floor: ribs thinner than the tier's floor (in px of draw height times view scale) fade into the field colour instead of aliasing.
- All caps are dimensionless (contrast, luminance cycles/s, edge cycles/s), so they don't need a screen size.
- For viewing distance, tier choice stands in: Gentle for far audiences. Rib pitch 16 cm (25 ribs on a 4 m wall) is about 0.33 cycles per degree at 3 m, 1.1 at 10 m, 2.7 at 25 m [I]; this goes in the installation note.

### 8.7 Safety tiers

Research context [S]: static high-contrast stripes can provoke photosensitive seizures (Darby et al. 1980, peak around 5 cpd; reviews put 1 to 4 cpd worst for large high-contrast gratings; response rises from contrast 0.2 to 0.4; isoluminant red/green did not trigger; static gratings are more provocative than drifting, less than vibrating). A 2005 guideline proposes limits for stripes over 0.5 s, over 25% of the screen and brighter than 50 cd/m^2 (author unconfirmed). Prism Rings' audit cites ITU-R BT.1702-3 and Epilepsia 2022. None of this makes a compliance claim.

`glassSafety` 0 to 2, step 1, default 1 (Show). Numbers are my judgement [I] and need checking on a real surface:

| Limit | Gentle | Show | Open |
|---|---|---|---|
| Rib vs field Michelson contrast cap | 0.20 | 0.40 | none |
| Field flow in luminance cycles/s at a pixel (flow speed / lobe width) | 1 | 2.5 | none |
| Rib edge cycling during growth and pitch change | 3 Hz | 3 Hz | none |
| Rib width floor (px) | 3 | 2 | 2 |
| Colour drift (turns/s) | about .05 | about .12 | none |
| Breath period floor | about 8 s | about 4 s | none |

Behaviour:
- A pure module `src/core/flutes.ts` (mirror of `src/core/rings.ts`) holds the tiers and a governor `fluteFrame(p, phase, loopSeconds, aspect, height, viewScale)` returning window, pitch, flow distance, contrast cap, softness, floor fade, sway, drift and readout values.
- Edge cycling at the frame edge is computed numerically over about 192 steps; if over the tier cap, scale the breath swing down. Breath period and drift rate are floored; flow is capped to tier Hz times lobe width (the lobe-width constant is calibrated by the builder).
- Rib contrast cap: per-pixel Michelson rescale of rib luminance toward the body, hue preserved.
- The UI **readout names what is limited**, so nothing is silently flattened. The wall limiter stays as the last guard; a test confirms it never engages on any look at Gentle and Show.
- "Installation-ready" is claimed only after real-surface review (stage 4).

### 8.8 Parameters

All continuous except `glassSafety`. Defaults in brackets.

- **Shared:** `scale`, `rotation`, `motion`, `cycles`, `backgroundOpacity`, `saturation`, `hue`, `exposure`.
- **Marble:** `marbleSwirl` 0..1 (.6), `marbleDetail` 0..1 (.35), `marbleSpread` .4..3 (1.4), `marbleShadow` 0..1 (.35), `marbleDrift` 0..1 (.5; palette drift), `marbleFlow` 0..1 (.5).
- **Flutes:** `fluteWidth` 0..1 position from finest to widest ribs (.285), `fluteLens` 0..1 (.55), `fluteRib` .1..0.6 of pitch (.3), `fluteTint` 0..1 (.65), `fluteSoft` 0..1 (.2).
- **Panes:** `paneOpen` .35..1 (.7), `paneBreath` 0..1 (.8), `paneSplit` 0..1 (.6), `paneJag` 0..1 (.5).
- **Safety:** `glassSafety` 0..2 step 1 (1).
- **Advanced:** `paneSeamA` (.5), `paneSeamB` (.86), `fluteSway` (.3), `fluteStagger` (.4), `fluteHighlight` (.3).
- **What the less obvious controls do** (my calls; each must show a visible change, as `verify-instruments` requires):
  - `fluteTint`: how much of the rib colour is the palette accent versus a bright far sample of the field (0 = glass-clear ribs that just carry field colour, 1 = saturated accent ribs).
  - `fluteHighlight`: brightness of the pale edge on each rib.
  - `fluteStagger`: per-flute random offset of the sliver of field each flute shows (the "jitter per flute"). Static, seeded, no motion.
  - `fluteSway`: a slow, loop-periodic slide of the sliver *inside* each flute (rib edges stay fixed, so the edge-cycling cap and "ribs are static" are unaffected). Zero at Motion 0. Its speed counts against the flow cap.
  - `paneSplit`: how different the panes are from each other, in rib phase and colour offset (0 = three identical panes, 1 = the clip's offsets).
- **Hidden** via a `visibleParameterDefinitions` whitelist branch (as Glitch Tunnel, Texture Cuts and Rings do): lighting and material params (`lightHeight`, `fillLight`, `anisotropy`, `sheenAngle`, `clearcoat`, `lightAngle`, `roughness`) and `organic`, `travel`, `eddyScale`, `phrase`. `flowDirection` stays visible because `marbleFlow` uses it. The builder confirms against `verify-instruments`.

(Ranges are my first cut; the builder may tighten them while tuning.)

### 8.9 Looks

About six, each with its own unique palette (a `quality.test.ts` requirement), all with Pattern scale about 1 and the Show tier: a warm marble in the clip's colour family as the default (the instrument's identity, not a recreation), cool glacier, mono ink, neon, moss and gold, and a pastel low-contrast one for calm installation use.

### 8.10 Performance

Target 12 ms or less at 1080 on the reference machine for the default look, as a bench case in `scripts/bench.browser.mjs`. Map checks for minification and oblique moire.

## 9. Integration list

Same ~16 files as Prism Rings' kind commit `e9c43dc` (read in the Prism Rings worktree): `electron/export-manager.cjs`, `electron/export-manager.test.cjs`, `scripts/verify-canvas-interaction.mjs`, `scripts/verify-randomizer-ui.mjs`, `scripts/verify-workspace-ui.mjs`, `src/core/canvas-interaction.ts`, `src/core/default-pins.ts`, `src/core/instruments.ts`, `src/core/project.ts`, `src/map/midimix.ts`, `src/rendering/instrument-shaders.ts`, `src/ui/LayerControls.tsx`, `tests/core.test.ts`, `tests/instruments.test.ts`, `tests/quality.test.ts`, plus new `src/core/flutes.ts` and `tests/flutes.test.ts`. Also: bench case, thumbnail in `src/ui/assets/instruments` and `src/ui/kindArt.ts`, a `DEFAULT_PINS` row, README, an installation note (cpd table, tier guidance) and a show-checklist entry.

## 10. Stages (each gated on Greg)

1. **Look and model.** Pure model, shader, controls, registration, looks. Tests: contrast cap, loop closure, static at Motion 0. Greg sees striking looks early.
2. **Safety and bench.** Readout UI; wall-limiter test across all looks at Gentle and Show; the 12 ms bench; Map checks; a live rate guard for sound/MIDI-linked params, reusing Prism Rings' slew limiter if it has landed.
3. **Endless.** Open-once-and-hold using the Prism Rings Endless clock. Blocked on Prism Rings stage 2. Do not build a second clock.
4. **Real-surface review.** Luminance meter, cycles per degree at real viewing distance, camera moire, a 30-minute soak then longer. Only then the "installation-ready" claim, with the measured luminance step stated for that surface only.

## 11. Left to the builder

The loop-closing flow technique (advection or orbit); the lobe-width constant; the rib colour model; the exact lens formula; ramp colours by eye; thumbnail art; measured pins; readout placement (as Rings does); tuning of looks against the prototype; tightening parameter ranges.

## 12. My calls (for Greg to check)

- Kind name "Fluted Glass" and key prefixes `flute`, `pane`, `marble`.
- Tier numbers in 8.7 and the rib-contrast caps; all [I] until measured on a wall.
- Safety tier is the only stepped control (so it can't be linked to sound or MIDI).
- Seams, pitch and window defaults come from the clip; the breath formulas and the .47 pitch swing are mine.
- Hidden shared params list in 8.8.
- Six looks, including a pastel calm one.
- Landing after Prism Rings and rebasing, rather than racing it. Base: branch from `prep-fixes-combined` as it stands when the plan starts (recheck the tip first; if it has moved, branch from the new tip). Stage 1 can be built there with the kind count of whatever that branch has; the registry and count conflicts with Rings are resolved in the rebase. If Prism Rings has merged by then, branch from it and this is the seventh kind. Either way this is the plan's first task to settle, not a question for Greg.
- Safety never changes the period or the loop length, only the amount (swing, flow distance, drift turns), so loop closure holds at every tier.
- Meanings of `fluteTint`, `fluteHighlight`, `fluteStagger`, `fluteSway`, `paneSplit` as in 8.8.
