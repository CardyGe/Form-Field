# Prism Rings: a breathing ring instrument (design for approval, revision 3)

3 December 2026 · Form & Field, based on `main` · Nothing in `src/` is built. "Prism Rings" is a working name. Revision 2 added a source re-analysis, a safety and installation audit, and a repo audit. Revision 3 swaps the breath for a rate-aware one (twice the peak density under the same cap), corrects the edge-cycling figures, renames the Installation tier to Gentle (see Safety tiers), and fixes registration details found on review.

**Evidence tags.** **[M]** measured from the clip or read from this repo. **[S]** from a cited source. **[P]** checked with a throwaway shader outside the repo (`scratchpad/proto/demo2.html`). **[I]** inference or judgement.

## Intent

Greg shared a 30 s portrait clip (720×1280, 30 fps) of concentric rings that grow from the centre, thicken and thin, and split into colour. He wants it as an instrument that works inside the app like the others: loopable, mappable, sound-linkable, with many parameters, **and installation-ready**. It ships as one standalone instrument with its own looks, per his earlier rule on reference clips: no combined recreation, no "match the source" preset.

## What the clip is doing (re-analysed on pixels)

| Observation | Measurement | Reading |
|---|---|---|
| Two-level, hard-edged picture | The green channel is 0 (ink) or 187 (0.733, paper) for 98–99% of pixels. No anti-aliasing **[M]** | A thresholded cosine of a phase field. The clip aliases; this instrument will not |
| Ring count sweeps exponentially, then holds | Rings per screen height, 15 s period: 9 → ~115 → 7 → ~115 → 9. Rise and fall are straight in log space at about 0.55 ln/s (×1.7 per second). Then a flat top. The first top holds ~6 s, the second ~3 s **[M]** | A log-triangle clipped at both ends, with a "hold" that drifts. A log-cosine fits badly (rms 0.45 in ln units); a clipped triangle fits at 0.24 **[M][P]** |
| Growth | Rings are born at the centre at the sparse end and crowd outward at the dense end **[M]** | Phase = frequency × radius, minus a steady outward drift |
| Colour follows density | Mean saturation tracks ring count (8 at 2 rings, 58 at 43) **[M]** | Channel phase offset × frequency: grey when fat, strong when fine |
| Colour sits in wedges | Wedges hold their angle for seconds **[M]** | Red, green and blue ring sets are centred slightly apart. Fitted offsets are 2–10 px (0.2–0.8% of height) and change over time **[M]** |
| The whole ring centre wanders | The common centre moves up to about ±17 px (±1.5% of height) over seconds **[M]** | A slow centre drift, kept as a control |
| Wobble | Edges wander by a fraction of a ring at any density **[M]** | Noise added in phase (cycles), so it scales with spacing |
| Light/dark balance drifts | Light share 0.70 → 0.42 → 0.25 → 0.30 **[M]** | A slow separate threshold drift |
| Faults | Torn band along the top edge, vertical streaks when dense and dark **[M]** | Feedback artefacts of the original tool. One optional control |

**Check [P].** A short fragment shader built from these rules reproduces the fat frame almost exactly and the dense frames' structure and spacing. Its colour is slightly more per-ring than the clip's more regional tint; that is tuning (offset and patch size), not a missing mechanism.

## The audit: what it found

### 1. The clip's own motion is faster than a safe installation allows **[S][M][I]**

- **Source.** ITU-R BT.1702-3 (and Ofcom's 2017 annex) name "light and dark pairs of clearly discernible stripes in any orientation… parallel or radial, curved or straight" as a hazard. The flagged case is more than 5 pairs, over more than 25% of the screen if moving, with a luminance step at flash size. The only exemption is a pattern that flows smoothly in one direction **[S]**. A ring-count sweep is not that. WCAG 2.3.1 covers flashes only, not patterns **[S]**. The Epilepsia 2022 review gives a tighter rule (5 stripes, 8 if drifting smoothly, brighter than 50 cd/m², half a second) and puts the peak band of flicker at 15–20 Hz **[S]**. No source treats concentric rings specifically.
- **Measured against the clip.** A pixel at radius *r* sees the pattern cycle at *r · dN/dt* Hz, where *N* is rings per height. Measured near 80–100 rings the clip adds about 25 rings per second, so a pixel at the edge of the portrait frame (0.57 of the height from centre) cycles at about 14 Hz; the same motion filling a 16:9 wall (edge about 1.02 heights out) is about 25 Hz. Both sit in or near the 15–20 Hz band, over the whole screen, at full contrast **[M][I]**. A steady outward drift adds *ω* Hz everywhere.
- **Consequence.** The clip's motion cannot be the unrestricted default for a public room. The instrument needs a governor, and it costs density: on a 16:9 wall with a 20 s breath, the original clipped log-triangle would peak at about 40 rings at Show and 22 at Gentle. The rate-aware breath below peaks at about 83 and 36 under the same caps **[P]** (computed in `scratchpad/breath.mjs`).
- **The wall flash limiter.** `src/map/wall-limiter-gl.ts` and `src/map/flash-limiter.ts` act on the final wall output per pixel block and per cell. They count flashes against WCAG-style rules, and they dim the whole wall when they fire. They were not built for spatial patterns **[M]**. Whether they catch fast dense rings is not measured; the design must not depend on them. The instrument stays under them, and a test confirms the limiter never engages at Gentle and Show.

### 2. Other research findings

- **Moiré and aliasing [S][I].** Filter analytically with the pixel footprint; fade to the *mean* (not black) as the period nears the pixel. The pattern is high-frequency by nature, so the cap must be in physical pixels of the real output: ring period at least 4 px at Gentle, 3 px at Show. A phone camera filming a screen moirés regardless; defocus and lower contrast help. Not quantified in any source.
- **Vection [S].** Expanding flow is the worse direction; changing velocity is worse than constant; coloured stripes are worse than grey; a still background lowers sickness; cyclic motion peaks near 0.2 Hz (a 15 s breath is 0.067 Hz, so it is below the worst band). No deg/s thresholds were found.
- **Installation practice [S][I].** Avoid fixed full-black or full-white content; vary position slowly against burn-in; keep a watchdog, scheduled restart and a safe fallback state. Resolution-independent units. 72 h soak.

### 3. The repo audit **[M]**

- **Registration is a short list.** A new kind touches `src/core/instruments.ts`, `src/rendering/instrument-shaders.ts` (the `bodies` record), `src/map/midimix.ts` (`CHARACTER`), `src/ui/LayerControls.tsx` (icon), `src/ui/App.tsx` and `src/ui/kindArt.ts` plus a thumbnail, `src/core/canvas-interaction.ts` (`preferred`), and the tests and scripts below. Most other files that mention `glitchtunnel` need only a check.
- **Seamless tile export** blocks every non-`surface` kind automatically (`tile-edges.ts`), so rings needs no flag.
- **Parameters with `step ≥ 1` cannot be linked to sound, MIDI or macros** (`reactable()`). So Flow (a whole number of turns per loop, for exact loop closure) is not linkable. Dense, Sparse, Breath, Line weight, Wobble, Prism, Contrast and Centre wander stay continuous and linkable.
- **Key collisions.** Some natural names are already used by other kinds (`flow` in Living Ink, `splitAngle`, `hold`, `contrast`, `breath` elsewhere in `project.ts`). Every key here is prefixed `ring…` or `prism…`.
- **Endless needs a clock.** Plain instruments only receive a loop-relative `seconds`, which wraps. The only non-looping instrument is Orbital Chroma, with its own `OrbitalClock` carried through `StudioRenderer.render`, `Preview.tsx` and the Map compositor slots. Endless means generalising that plumbing. It is the largest integration cost and is done in stage 2, after Loop is approved.
- **Existing checks constrain the design.** `scripts/verify-instruments.mjs` requires Loop as the default, `motion = 0` to be static, no inactive controls, finite output at every range end. `tests/instruments.test.ts` hard-codes 5 kinds. `tests/quality.test.ts` requires a unique palette per look. `scripts/verify-instruments-ui.mjs` expects a `scale` param (reused from the shared set) and an "Advanced" disclosure.
- **Map renders at about 1:1 then warps with bilinear and no mipmaps**, so oblique landings can moiré; the density cap and the fade-to-mean handle it. A Map quality governor can render below 1:1, which the analytic anti-aliasing also covers.
- **No 12 ms bench exists for Studio instruments**; one is added.

## Goals

- A stateless, seekable instrument: every frame is a function of time, no GPU history, instant recovery after GPU context loss.
- Growth and flow you can see at once: breath, drift, wobble, centre wander.
- Colour that changes: Prism amount, angle, spin, patches; hue and palette mode.
- Two "infinite" options (chosen by Greg on 3 December): **Playback** (Loop or Endless) and **Spacing** (Even or Tunnel), independent of each other.
- **Built for installation use:** a safety tier that bounds how fast and how hard the picture can flicker, an analytic anti-aliased edge, density capped by the real output, a measured frame cost, and a soak test.
- A main surface of about 13 controls; the rest closed under Advanced, as the other instruments do.
- Seven looks that are clearly different from each other.

## Non-goals

- A real feedback loop, a new layer kind, a new engine, new UI patterns.
- Matching the clip's tear and streaks beyond one optional control.
- A certified photosensitive test. The governor lowers risk; it is not a Harding or PEAT certificate.

## Anti-goals

- Rings sliding rather than growing: flow with no density change fails.
- Strobing on a projector or LED wall, or the wall limiter dimming the show.
- Looks that all read as the clip.
- A control that does nothing visible in two seconds.
- A safety tier that silently flattens the picture. The panel shows what is being limited.

## Approaches

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| **A** | **A sixth instrument kind. One fragment shader, closed-form phase field** | Reuses `domain()` (warp, twist, stretch), palette, loop cycles, timing, surface masks and optics. Seekable, loops exactly. Loses the clip's accidental feedback grit | **Recommended** |
| B | Real feedback loop (ping-pong targets) | Authentic grit, but state: no seeking, no seamless loop, no export, warm-up in Map. Same trade as the rejected checkpoint approach in the Morphogen design | Rejected |
| C | New layer kind with its own renderer (like Orbital Chroma, ~21 files) | More freedom, far more maintenance, gains nothing here | Rejected |

## Design

### The field (one pass, per pixel)

```text
p      = domain() − centre            // rotate, scale, stretch, twist, warp (shared); centre wanders slowly
N      = ring count this instant      // computed on the CPU in doubles, see Breath
r      = |p|, or polygon-shaped for Facets
for each channel c ∈ {0,1,2}:
  d_c  = prismAmount·(c−1)·u(prismAngle + spin·t) + prismPatches·noise_c(p, t)   // channel centre offsets
  φ_c  = spacing==Even ? N·(1 + prismSpread·(c−1))·|p−d_c|
                       : 0.18·N·ln|p−d_c|                                 // Tunnel
         − flowPhase + wobble·fbm(p·wobbleScale, t)
  b_c  = ringMix( cos 2πφ_c − cos(π·weight(t)) )                          // anti-aliased by fwidth(φ_c)
colour = Prism: paper·b      Palette: Σ b_c·palette[c], clamped      Mono: palette ink on paper
out    = mid + (colour − mid)·min(contrast, tierCap)
```

- **Anti-aliasing.** Edge width from `fwidth(φ_c)`. When the local period drops below the tier's pixel floor, the channel fades to the light/dark balance (the mean), never to black.
- **Precision.** All slow phases (breath, drift, flow, spin, noise loops) are computed on the CPU in doubles, reduced to one turn, and passed as uniforms. A show running for days never loses ring precision.
- **Loop closure.** In Loop playback every time term is periodic over the loop: integer cycles and turns, noise travelling on a circle. In Endless playback the slow cycles run on unrelated periods (the breath keeps its period, loop ÷ cycles; every other slow term is slowed by a factor of at least 1, so the cap holds: weight drift ×1.618, Prism spin ×1.732, wobble, Tear drift and the warp orbit ×1.272, centre wander ×1.414), so the whole never realigns. There is no hold drift in Endless. Endless runs on speed only and ignores tempo sync. Endless needs the live clock: exports, Feedback and Slit scan (turned up or routed, so a mere route on Feedback counts) play it as Loop, so an export closes.
- **Tunnel.** `φ = a·ln r − flow·t` is self-similar: scaling by one ring and shifting one cycle gives the same picture, so integer Flow still closes exactly. The centre fades to the mean (a vanishing point).

### Breath (the shape the clip actually has)

The clip's count rises exponentially while sparse (about 0.55 ln/s), then eases: from 80 to 105 rings it adds only about 25 rings/s, 0.25–0.3 ln/s **[M]**. A plain clipped log-triangle keeps full log-slope right up to the dense end, which is where edge cycling (`r_max · N · dlnN/dt`) peaks, so the governor has to cut it hard. The **rate-aware breath** is closed-form and piecewise, per half-breath with τ the time from the sparse end:

- exponential at 0.55 ln/s while `N < S/0.55`;
- then linear, `N = N₁ + S·τ`, with slope `S` (rings per height per second);
- a soft ceiling at `ringsHigh` (knee at 85%). Stage 2 has no flat top: Hold is "Breath reach", it scales the climb toward Dense (1–1.35). A real flat-top hold is stage 3.

`S` is the governor's output: `S = (cap − |flow|/loop) / r_max` (Even; Tunnel 0.72×), so the cap is met by construction and no bisection is needed. Fit to the clip: rms 0.250 ln units at `S` ≈ 22, against 0.237 for the clipped triangle, so fidelity is the same and density under a cap is about twice as high **[M][P]**. Seeking, looping and export are untouched because it is a pure function of `x` and the parameters. The clip's drifting hold is not built; Endless has no hold drift.

### Safety tiers (the installation feature)

A **Safety** choice, default **Show** (Greg to confirm). Each tier is a rule the instrument enforces, and a readout shows what it is doing ("Peak 83 rings · edge 8.0 Hz · Dense limited from 115").

| Tier | Edge cycling cap | Contrast cap | Pixel period floor | For |
|---|---|---|---|---|
| Gentle | 3 Hz | 0.5 | 4 px | The calmest setting; for rooms where people stay a while |
| **Show** (default) | 8 Hz | 1.0 | 3 px | Live sets with the wall limiter on |
| Open | none | 1.0 | 2 px | Offline export and filming. Chosen deliberately; labelled |

**No tier is a compliance claim.** The only quantitative pattern rule found (ITU-R BT.1702-3 / Ofcom) flags more than 5 light and dark stripe pairs over more than 25% of the screen when the luminance step exceeds 20 cd/m² and the pattern moves. Rings are many pairs over the whole screen, so at 0.5 contrast a real projector still exceeds that step. Gentle lowers the risk; it does not clear that rule. The word "Installation" is therefore not used for a tier. "Installation-ready" is claimed only after the real-surface review in stage 4, and then only for the measured luminance step on that surface. If Greg needs a hard pass on BT.1702, the route is a luminance-step cap of about 10% (contrast ≈ 0.1), which makes the picture very faint; that is a separate decision.

These numbers are **[I]**: the 3 Hz comes from the flash rule, the contrast and pixel floors are judgement. They are tunable and checked on a real surface.

How the cap is enforced, without putting state in the picture:

1. **Edge cycling** = `r_max · |dN/dt|` (Even; 0.72 for Tunnel) plus `|flow| / loop`. `r_max` is the farthest screen distance from the centre in the instrument's own units, including Pattern scale and Field stretch; at 16:9 with Pattern scale 1 it is about 1.02 heights. The governor sets the breath's linear slope `S = (cap − |flow|/loop) / r_max` and limits Flow to 40% of the cap. If the breath is too short to reach `ringsHigh` at that slope, the peak is lowered, and the readout says so. The result is a pure function of the parameters, so exports and seeks are unchanged. **Every look sets Pattern scale to 1** (its default of 2.4 would make Sparse and Dense labels wrong by 2.4× and the governor cut 2.4× harder).
2. **Live rate guard** (stage 2). Sound or MIDI links can push Dense, Sparse or Breath faster than the loop curve. In live playback only (Map, Perform, Preview), a per-layer slew limiter on the ring count holds the same cap. It acts on every change to Dense, Sparse or Breath, so hand moves and Perform macros also land at the breath's rate, not only links. While the shown count is above the target, the governor sizes the other motions (wobble, wander, patches, warp, Prism spin) for the shown count, so the whole edge rate stays under the cap during the fall. Live, flow and Prism spin are integrated from their rates in the same state, so a change in their whole number of turns (a new real loop, a link moving the reached count) changes the speed, not the position. The state is held across frames, with the same owners as the Endless clock; it resets on a jump in time, a broken value or a removed layer, is off while the Studio preview is paused and on a layer with Feedback or Slit scan turned up or routed, and is not used in export, which stays a pure function of phase. Preview can therefore differ from export under links.
   Also stage 2: the hook receives the project duration as the loop, so Map/Perform speed and tempo sync (a shorter real loop) bypass the cap; at 1-beat sync and 128 bpm the loop is .47 s and Show's 8 Hz becomes about 170 Hz. Stage 1 says so in the README: the cap covers the rings' own motion at normal playback speed; Map/Perform speed, tempo sync, Motion routes, sound/MIDI links and finishes such as Echo are not yet counted.
3. **Density floor** from the real output size: ring period at least the tier's pixel floor, so a 4K wall and a 720p preview both stay clean.
4. **Contrast cap** compresses ink toward the mid-level.
5. **The wall limiter stays last.** The audit work (branch `prep-fixes-combined`) made the Meridian flash guards and the Output guard **off by default**; only two coarse limiters stay on (one on every Map wall, one in Camera's output), acting when a tenth or more of the picture flashes faster than 3 Hz. So at Show and Gentle the instrument's own governor is the real protection, not a backstop. A test confirms those two limiters do not engage at Gentle and Show.

### Parameters

Keys are prefixed to avoid collisions. Shared instrument controls are reused as they are: Pattern scale (`scale`), Direction, Motion amount, Cycles per loop (breaths per loop), Field background, Saturation, Hue shift, Exposure.

**Main surface**

| Key | Label | Range · default | Does |
|---|---|---|---|
| `ringSafety` | Safety | Gentle · Show · Open; Show | Speed, contrast and density limits above |
| `ringsLow` | Sparse | 2–40 · 7 | Rings per screen height at the calm end |
| `ringsHigh` | Dense | 20–260 · 115 | Rings per screen height at the fine end (the tier may lower it) |
| `ringBreath` | Breath | 0–1 · 1 | How much of that range each cycle sweeps |
| `ringFlow` | Flow | −6–6 step 1 · 2 | Turns of outward (+) or inward (−) drift per loop. Not linkable (whole turns) |
| `ringWeight` | Line weight | 0.1–0.9 · 0.5 | Share of paper to ink |
| `ringWeightDrift` | Weight drift | 0–1 · 0.6 | How far that share wanders over a slow cycle |
| `ringWobble` | Wobble | 0–1 · 0.5 | Phase noise, up to about 0.75 ring |
| `prismAmount` | Prism | 0–3 · 1 | Size of the channel offsets (colour amount) |
| `ringColour` | Colour | Prism · Palette · Mono; Prism | Red/green/blue, three palette colours as primaries, or palette ink on paper |
| `ringPlayback` | Playback | Loop · Endless; Loop | Loop closes exactly and exports; Endless never repeats while playing and exports as Loop |
| `ringSpacing` | Spacing | Even · Tunnel; Even | Equal spacing, or log spacing streaming outward forever |
| `ringContrast` | Contrast | 0.2–1 · 1 | Ink-to-paper step (the tier may cap it) |

**Advanced (closed)**

`prismAngle` · `prismSpin` (integer turns of the colour wedges per loop: the "colour changes" control) · `prismPatches` · `prismSpread` · `ringWobbleScale` · `ringWobbleSpeed` · `ringCentreX`, `ringCentreY` · `ringWander` (centre drift, default 0.4) · `ringHold` ("Breath reach": scales the whole climb toward Dense, 1–1.35, default 1.35; a real flat-top hold is stage 3) · `ringFacets` (0 round, 3–12 polygon) · `ringEdge` (soft edge) · `ringPaper` (default 0.733) · `ringTear` (the clip's streak glitch, default 0).

Shared advanced controls (Field stretch, Domain warp, Field twist, Motion phase, Organic motion) arrive with the kind and follow the full-advanced path in `project.ts`.

- **Material keys** (`lightHeight`, `fillLight`, `anisotropy`, `sheenAngle`, `clearcoat`) are appended to every kind and do nothing here. Hiding them needs a whitelist branch in `project.ts` and an exemption in `verify-instruments-ui.mjs`, the way `glitchtunnel` does it. Without that, the inactive-control check fails.
- **Field background is the paper.** Coverage equals ink, so the ring layer can overlay other layers and the control is live, not inert.
- **Motion amount** at 0 freezes every time term (breath, drift, spin, wobble, centre wander, weight drift), as `verify-instruments` requires.
- **Per-kind CPU uniforms.** `InstrumentRenderer.draw` has no hook for values computed on the CPU. Stage 1 adds one (breath count, governor slope, the CPU phases), so `InstrumentRenderer.ts` is stage 1, not only stage 2.

### Looks (seven, deliberately apart)

1. **Prism Breath** (default; nearest the clip, RGB, Show tier)
2. **Pulse Rings** (Mono, Sparse 4, Dense 60, Flow 5, no wobble, no prism)
3. **Facet Halo** (Facets 6, Palette, Prism spin 1)
4. **Spiral Bloom** (Field twist, domain warp, Palette)
5. **Oil Ripple** (heavy wobble and patches, soft edge, warm palette)
6. **Infinite Tunnel** (Tunnel spacing, Endless, palette)
7. **Static Fan** (Prism 2.4, Tear 0.6, Dense 200 in Open only; clamped otherwise). Every look sets Pattern scale 1

Every look declares the tier it was tuned at. Pace comes from the project length: at Show a 20 s breath reaches most of the density range; at Gentle, 60 s or more is needed for the full sweep. That is the honest cost of the cap, and the readout says it.

## Where it plugs in

**Standards from the audit work.** The build is based on `prep-fixes-combined` (the audit chat's fixes, unmerged), not `main`. New rules a kind must meet: an entry in `src/core/default-pins.ts` (6–8 continuous, non-restart, visible controls, strongest first, never a safety setting; generated by `npm run measure:pins`, then reviewed with `work/pins/*.png`), checked by `tests/default-pins.test.ts`; every pin turns in place on the wall without restarting the clip. `ringSafety`, `ringFlow` (whole turns) and the choice controls are not pinned. Macros follow the look into Perform and Map; the Create chip row and the closed Macros fold already handle a new kind.

The checklist from the repo audit: `src/core/instruments.ts`, `src/rendering/instrument-shaders.ts`, `src/map/midimix.ts`, `src/rendering/InstrumentRenderer.ts` (CPU-uniform hook), `src/core/project.ts` (presets, plus the whitelist branch that hides the light keys), `src/ui/LayerControls.tsx`, `src/ui/App.tsx`, `src/ui/kindArt.ts` plus a thumbnail, `src/core/canvas-interaction.ts`. Check only: `src/perform/check-set.ts`, `src/rendering/feedback.ts`, `electron/export-manager.cjs` and its test, `src/map/targets.ts`, `src/map/wild.ts`, `src/ui/MapDetails.tsx`, `src/core/library.ts`. Tests to update: `tests/instruments.test.ts` (count), `tests/quality.test.ts`, `tests/tile-edges.test.ts`, `tests/perform-check-set.test.ts`, `tests/canvas-interaction.test.ts`, and the five verify scripts named in the audit. One new browser check for the governor and one new bench.

## Plan and gates

1. **Look first.** Kind, parameters, shader, `InstrumentRenderer` CPU-uniform hook, rate-aware Breath, Safety governor (pure function), seven looks (Loop playback, Even and Tunnel). Stills of each look at four times in `work/prism-rings/`, shown at 16:9. **Gate: Greg looks at the stills and the app.**
2. **Endless and the live guard. Done (stage 2).** Generalise the Orbital clock so a plain instrument can have a non-looping clock in Studio, Map and Perform, and add the live rate guard on the same plumbing. **Gate: Loop remains the default and every existing instrument check still passes.** Built: the Safety cap uses the real loop (Map and Perform speed, tempo sync); Endless; a live count limiter on Dense, Sparse and Breath, in live playback only, per layer (not on a layer with Feedback or Slit scan turned up or routed, not while paused, none in export); live, the other motions are sized for the shown count during a fall and flow and Prism spin run on their rates; Endless exports as Loop. Still not counted: links on other motion controls (Wobble, Wander, Prism and so on), finishes such as Echo, the layer's own move and rotate, and the warp and wobble interaction (up to about 1–1.5 Hz over the cap in corner cases). A hidden Orbital Chroma layer sharing a project with a visible rings layer keeps the shared clock running.
   **Stage 3 also gets:** a real flat-top breath hold (Hold is already "Breath reach", 1–1.35; stage 3 adds only the flat top), the live readout, Check Set awareness, a smooth twist bound, and Motion amount as a speed control.
3. **Integration.** Library card and thumbnail, starting look, filter, export list, Map targets, MIDImix, canvas drag.
4. **Proof.** Unit tests (parameter ranges, loop closure of every time term, governor bounds as pure functions); a parameter fuzz of 10,000 values (no NaN, blank, or edge cycling above the tier cap); the wall limiter replayed against recorded output at the Gentle and Show tiers; a 1080p and 4K frame-time bench (target: median under 8 ms at 1080p on the M5 Pro, as with Morphogen); a 72 h soak; and a **real-surface review** (projector, LED wall, and a phone filming it) before anything is called installation-ready.

Work happens on a new branch. Merging to main is asked for separately.

## Calls made in this design (not Greg's)

The name; the rate-aware breath and its fit; tier names and numbers (Gentle / Show / Open: 3 Hz, 8 Hz, contrast 0.5, pixel floors 4/3/2 px); Show as the default tier; no compliance claim for any tier; the live rate guard; the key prefixes; the Endless periods; CPU-side phases; the seven looks; Flow as a non-linkable integer; Endless built in stage 2; tear off by default.

## Not verified

Rings on a real projector or LED wall. The wall limiter's behaviour on fast dense rings (inferred, to be replayed). The 3 Hz and 8 Hz numbers, which extrapolate from flash rules and are not published pattern limits. The spatial-frequency band most provocative to photosensitive viewers (a secondary source, snippet only). Frame cost on the target Mac. Vection thresholds, for which no figures were found.

## Left to the builder

GLSL factoring, noise function, thumbnail, the generalised clock's shape, tuning the looks by eye against the stills.
