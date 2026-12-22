# Rendering and instrument audit — 22 December 2026

Scope: PRODUCT.md and the supplied rendering.md/instruments.md findings, reviewed against the current source. No GPU, browser, Electron, package, push or merge was run. No other checkout or user data was changed. Existing show formats, presets and instrument shader bodies are unchanged.

## Fixed

| Finding | Change and evidence |
| --- | --- |
| Rendering 1: hidden Create preview draws when Perform advances the shared phase | App passes `active={mode === 'studio'}` to the main Preview. Inactive Preview skips playback, render, refresh, project preparation and context-restoration preparation. Returning prepares the latest project. The independent side preview retains its default active state. `preview-activity.test.ts` executes the real component/effects with a fake renderer, drives hidden/visible transitions, external phase edits, project edits and context restoration, and checks prepare/draw counts and phase ownership. |
| Rendering 2–4: feedback edits, fast beat sync, beat jitter and size changes discard or rebuild history | Reviewed/cherry-picked 3d6fd17 as 5abf22e. Live long strides use bounded recent steps on existing history; live resize copies both history targets; explicit restart resets history. `feedback-live.test.ts` covers moving edits, 128 bpm one-beat playback, backward phase changes, restart, seek/export, held/paused settlement and resize. Create seeks and exact exports still rebuild. |
| Rendering 5: Morphogen export advances during every prepare | Reviewed/cherry-picked 2f8fc35 as 1a1c273. Ready engines no longer take an extra warm-up step each prepare; a paused edit takes one step when drawn. `render-fixes.test.ts` measures four-second exports at 24 and 60 fps using the actual renderer with a fake engine, and checks paused edits. |
| Additional Morphogen clock defect | The shared step helper commits elapsed simulation time only after the engine step succeeds. A refused compilation step cannot accumulate clock time on retries. Regression injects a failed step, checks unchanged time/settings, retries, and checks the successful time. |
| Rendering 6: Kaleidoscope misses a plain Smoke Cloud below | 1a1c273 marks the direct compositing path as having content below. The real renderFrame control path is exercised with GPU work stubbed; Kaleidoscope receives the composited cloud target. |
| Rendering 9: embedded images repeatedly stringified | 1a1c273 compares data URLs directly and serializes small metadata separately. Regression checks copied projects, changed data/fit/mask settings, and bounds the largest serialized string. Equality still has string-comparison cost, but avoids constructing megabytes of JSON. |
| Rendering 10: context restoration prepares before renderer reset | 1a1c273 installs compositor restoration after StudioRenderer construction. A source-order regression checks registration order. Actual context loss/recovery remains untested without GPU. |
| Rendering 13: guide says 60 preview warm-up frames | 5abf22e updates the guide to six frames and describes live history continuity. |
| Instruments 2: Moiré/Fluted caps use authored rather than actual live loop duration; Check Set omits Moiré | Reviewed/cherry-picked 1f65e0e as 24c7ac7. Real live loop length reaches CPU uniforms and the displayed safety notes. Moiré hold offsets preserve fringe positions through loop-length changes; Check Set evaluates its governed fastest fringe/colour rate. CPU regressions cover loop changes, authored Create/export behavior, Fluted duration, and Check Set. This intentionally changes safety-limited playback at altered live speed, while leaving stored looks unchanged. |

## Deferred rendering findings

- **7, first-use effect compilation; 12, linking all sort programs together:** `needsPrepare` permits live parameter changes and links are evaluated while drawing; `compileSort`/`compileStrata` in prepare depend on active effects. A general fix needs an explicit compilation/activation policy that also covers links and animation. Eagerly compiling every possible finish could make all clip preparation substantially slower. No stall timing or GPU evidence was available; no blanket precompile change made.
- **8, target churn at zero crossings:** confirmed immediate release paths in `releaseTimeTargets`, including glyph release for Tiles. Adding a rest period retains potentially large targets and needs a measured memory budget, reset/dispose tests and GPU checks. Deferred rather than unconditionally holding them longer.
- **11, multisampled source target for fullscreen instruments:** plausible avoidable allocation, but changing target format/depth/samples risks antialiasing and geometry behavior. No GPU memory or visual measurements taken.
- GPU timings, shader pixels, driver-specific compilation behavior, context count accumulation, Smoke Cloud/Ember internals and Meridian restoration remain unverified. The supplied report's unchecked shader bodies remain unchecked here.

Live feedback is deliberately bounded and approximate for long clock strides and jitter; exact export remains a separate path. Resampling preserves history but necessarily changes its sampling. The CPU tests establish control flow and work counts, not image equivalence or frame time.

## Deferred instrument findings

The supplied CPU shader results are evidence from the earlier audit, not new GPU measurements. Shader and preset changes below were excluded to avoid altering saved looks without visual approval/rehearsal.

| Supplied finding | Assessment / reason deferred |
| --- | --- |
| 1, Add overrides Organic/Motion | Confirmed the one-line `addLayer` override in App. This affects newly added looks; choosing replacement defaults requires a product decision. Existing saved looks are not rewritten. |
| 3, Motion at zero jumps to opening frame | Consistent with phase gating in shaders/CPU model. Holding the last frame requires per-layer runtime state and separate deterministic export/seek rules. A global shader change would alter existing animated clips. |
| 4, Motion phrase inactive in some instruments | Reported/traced; no semantic change to shared controls made. Requires deciding whether to implement phrase support or hide it by kind/mode. |
| 5, Chroma Blocks Morph seam | Supplied CPU shader comparison reports layout variables leaking into blend. Shader output changes require seam/image validation; no shader patch made. |
| 6/6b, Chroma Blocks inactive sliders and width discontinuity | Reported mode-specific controls/special-case width behavior. Remapping controls or smoothing the special case can change saved pictures; deferred. |
| 7, other inactive controls | Mode/dependency visibility and stable pin policy need a coordinated UI pass, not independent renderer edits. |
| 8, palette ignored in certain looks | Existing looks intentionally or accidentally bypass palette; changing shader palette usage alters saved pictures. |
| 9, knob positions shift as pins hide | Source filters visible pins. Fix requires a stable assignment design plus MIDI recall tests; outside rendering changes. |
| 10, Resonant Sand Snap speed reads backwards | Label/description or response direction needs a compatibility decision; inverting the value would change saved transitions. |
| 11, Fluted 'Limited here' | The supplied investigation confirms real safety limiting at short duration, not a false warning. Presets tuned for longer loops are not retuned here. |
| 12, missing kind art | Confirmed no explicit Kaleidoscope/Smoke Cloud entries in kindArt's fallback map. Requires suitable art; no unrelated thumbnail substituted. |
| 13, angle sliders miss exactly zero | Reported range-grid quantization. Shared slider normalization needs interaction tests across all angle controls; no parameter bounds changed. |
| 15, README omits instrument names | Documentation coverage gap, not a rendering failure; deferred to guide review. |

Indigo Ink darkness, Pastel Calm contrast and ragged pane seams are appearance/design observations. No proven correctness defect justifies changing their saved output. Performance rankings from CPU translation do not establish GPU bottlenecks.

## Refuted / unsupported claims

- The supplied matrix's `bench=false` column is explicitly a script miss; it is not evidence all instruments lack bench coverage.
- Fluted 'Limited here' is supported by its actual cap calculations; not a false-positive defect.
- Sound Tunnel Echo replacing live audio with its built-in rhythm is documented behavior, not an undisclosed renderer defect (supplied finding 14).
- Earlier slitDecay/iridescence script failures used stale control assumptions; the supplied audit retracts those failures.
- No evidence was provided for feedback NaN poisoning, hanging restore compilation, blend/premultiplication faults or excessive evaluateLayer CPU cost. Do not treat these as established defects.

## Validation

Installed the locked dependencies locally with `npm ci --ignore-scripts --no-audit --no-fund`; no lockfile change and no Electron install hook. Initial test attempts before installation failed due to absent dependencies; they are superseded by the successful runs below.

- `tsx --test tests/preview-activity.test.ts tests/render-fixes.test.ts tests/feedback-live.test.ts tests/moire.test.ts tests/perform-check-set.test.ts tests/flutes.test.ts tests/instruments.test.ts tests/rings-clock.test.ts`: **92 passed**, no failures.
- `tsc --noEmit`: passed.
- `git diff --check`: passed.

The Preview regression runs the actual component with a minimal hook/effect harness and esbuild TSX transformation, using the existing transitive esbuild dependency from tsx. It does not establish React concurrent scheduling behavior. An already-running prepare is not forcibly cancelled when a preview hides; its completion is invalidated and subsequent preparation/rendering is skipped. The lightweight RAF callback and existing GPU context remain allocated while hidden so export/renderer references and activation lifecycle stay compatible.

## Independent review follow-up

### P1: Moiré gain recovery rate

Reproduced before editing with Lines, 48 lines, Slide 5, Orbit 1, Show safety and a live loop change from 2 s to 10 s near phase zero: finite differences of the actual second-grating coordinate reached **8.026 Hz** while `fringeHz` reported **2.5 Hz**. The previous half-gain-per-second recovery added unbudgeted translation.

Recovery now shares the remaining fringe and colour budgets with ordinary motion. With motion amplitude bound B, angular speed omega, previous gain g0, interval dt and remaining budget R, the next gain obeys `g1 <= (g0 + dt * R / B) / (1 + dt * omega)`. Thus `B * (omega * g1 + (g1 - g0) / dt) <= R` during recovery. The half-gain-per-second ceiling also remains. Reported rates include the recovery derivative. Zero elapsed phase permits no recovery; feedback/slit echoes cannot advance the held clock. Existing Slide/Colour phase compensation remains.

CPU regressions measure actual shader coordinates through 2→10→20→30 s loop changes, starting at zero, near the seam and other phases; check unchanged position at the loop-change instant; and cover all four forms, both finite safety tiers, Orbit plus Sweep, colour bands, 1 ms and 60 fps steps, recovery progress and echo isolation. These establish the recovery bound, not an unconditional bound for arbitrary instantaneous parameter edits or tighter-cap changes. Spokes retain the documented core exclusion. No GPU measurements were made.

### P2: settling a long edited history on pause

Reproduced before editing: 1,200 live draws with changing hue produced `depth >= full` and `exact=false`; holding the phase preserved the trail, but pausing never started settlement. The actual Preview component also failed to draw when only `playing` changed and `needsRefresh()` was false.

A paused inexact history now settles regardless of depth. A held but still-playing long history continues unchanged; short held histories retain their background settlement behavior. Preview invalidates on playback-state changes, giving the renderer the first paused draw needed to start settlement. The long-play/edit/pause CPU regression checks held-live work, settlement startup, eventual exactness and refresh completion. The Preview harness checks a playback-only pause draws once and then becomes idle.

Follow-up validation: the same eight focused CPU test files listed above now pass **95 tests**, including the new regressions. `tsc --noEmit` and `git diff --check` pass. Installed locked dependencies with scripts disabled for this checkout; no dependency manifest or lockfile changed. No GPU/browser, application build/package, push or merge was run.
