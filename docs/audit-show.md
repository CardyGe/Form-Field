# Map / Perform / Live correctness audit — 22 December 2026

Scope: PRODUCT.md and supplied map.md, perform.md and live.md reports. No GPU/application launch, packaging, push, merge, CSS/layout changes, user-file migrations or picture deletion. Work performed in this checkout only. This is a correctness pass, not a claim that all reported issues are resolved.

## Fixed

- **Perform 1, sleep and launch time:** reviewed and cherry-picked c58f35e as 618625f. The sender converts launch timestamps from its monotonic page clock to system time; the receiver immediately converts to its own monotonic clock. Already queued launches therefore survive later system-clock changes. `perform-wall.test.ts` covers both directions of a one-hour page-clock discrepancy and exact landing boundaries. No slept-Mac rehearsal performed.
- **Map 1 and hidden-video decoding:** reviewed and cherry-picked 9038335 as ef2686a. Interrupted scene fades hold their current mixed picture; brightness/visibility restart from current glide values; cuts end glides. Hidden/soloed-away videos hold their last picture and rejoin when shown. `map-compositor.test.ts` exercises compositor decisions with fake GL, not rendered pixels. These compositor changes are the essential rendering exception requested by the brief.
- **Live 1, Kaleidoscope crash:** `live/modulate.ts` now includes Kaleidoscope in its target tables, validation, reactions and copied frame settings. All eight looks' target lists/reactions are tested. Kaleidoscope link modulation and serialization round trips preserve saved base values. Discrete symmetry choices remain outside continuous modulation, consistent with Morphogen's treatment of discrete controls.
- **Perform 2, input reconnection:** the reactivity engine watches device changes while subscribed, retries a lost/missing saved input only when that input is present, rechecks state after enumeration, and detaches when unused. New subscriptions also recover an already returned device. Refused audio now produces the existing Perform audio-loss notice. Mock-device regression covers reconnect and no retry after unsubscribe; real hardware remains untested.
- **Perform 3 / Live 3, missing sound on wall:** wall signal selection uses the existing Ember/Smoke Cloud and Packed Tiles predicates, includes the actual tile signal list, and supplies Live Meridian's music signals when a Live shape is used and music is enabled. Map starts its engine for those same consumers. Tests cover Smoke Cloud, tile signals, and Meridian on/off/no-shape conditions.
- **Map 2, editing overlays during show:** starting Perform clears crosshair, selected outline/corner and marks. The wall refuses subsequent crosshair messages during Perform. Map suppresses crosshairs while performing or Studio owns the wall and clears them on departure. Wall-state regression checks clearing and refusal.
- **Perform 5, MIDI clock without enabled MIDI:** choosing MIDI tempo enables MIDI input; loading saved MIDI-tempo preferences also enables input. Tested with a stubbed MIDI connection.
- **Perform 13, knob sticks at maximum:** clamp the raw knob value before recording pickup state. Regression uses the problematic .1–1.8 range, reaches exactly 1.8 and turns back down.
- **Perform 14, selected clip changes after row deletion:** deleting a row clears selection on that row and decrements selections below it, preserving clip identity. Typechecked and source reviewed; no interactive UI rehearsal.

## Deferred

- **Map 3–6:** canvas double-click routing, repeated-key/color-picker undo coalescing and reaction-link copying in grid/duplicate operations require separate event/history and identity tests. No speculative changes made.
- **Map 7–9:** selection/marquee/solo details, drag undo grouping, preview rate and unimplemented feel phases remain. Hidden video decoding was fixed above. Documented Delete behavior and placement/edge jumps are not changed.
- **Perform 4, 6, 8–11:** MIDI takeover/restart beat continuity, strong off-beat onset tracking, multiple clock-port arbitration, event timestamps and tick interpolation remain. These share clock invariants and need dedicated synthetic timing tests before changes; this pass does not certify MIDI timing.
- **Perform 7:** per-band gain changes alter existing saved reactions' appearance; leave current gains pending product decision and listening/visual rehearsal.
- **Perform 12, 15 and extra notes:** clearing non-dial pins, resync beyond bar indicators, held notes on disconnect, initial MIDI status, and the unexplained 651 ms wall stall remain. No evidence here establishes the stall's cause.
- **Live 2:** Kaleidoscope's dedicated controls are still missing; control/layout ownership belongs to the other agent. This pass prevents the crash but does not restore that UI.
- **Live 4–11:** camera recovery/list refresh/failure wording, Signal Melt clearing on modulated mask thresholds, Morphogen at 30 Hz, stale standalone Live signals, saved Meridian Hold form, and camera-rate-dependent movement remain. Signal Melt's appearance key does include maskThreshold/maskSoftness, confirming the reported reset path by inspection; rendering changes beyond the supplied essential fade fix were left for a targeted renderer pass.

## Refuted / qualified

- Do not replace all page clocks with Date.now(): that would move queued events when system time changes. The reviewed boundary conversion fixes inter-window disagreement while retaining monotonic scheduling.
- The wall brightness limiter is deliberate safety behavior per the supplied Map report; it remains enabled.
- Placement/soft-edge scene jumps and Delete removing the selected shape were withdrawn/documented in the supplied report, not newly proven defects.
- No GPU pixel correctness, physical sleep/replug, camera/projector/MIDI hardware, soak performance or packaged-build claims follow from these tests.

## Validation

- Focused regressions: 50 passed across audit-show, live-react, perform-wall, map-compositor and map-midimix.
- `tsc --noEmit`: passed after correcting the new test fixture's required source kind.
- Related regressions: 81 passed across engine-listening, formats, map-messages, perform-service, perform-screen and react-screens, including legacy fixtures.
- Optional full `npm test`: interrupted after more than two minutes while the unchanged `meridian-evolve.test.ts` worker remained CPU-bound. No failures reported before interruption; no complete full-suite result claimed.
- `git diff --check`: passed.
- Dependencies installed locally with `npm ci --ignore-scripts`; lockfile unchanged and no Electron download or GPU launch.

## Signal Melt follow-up

The appearance reset key included continuously linked Cutout strength and Edge softness values. Those values now update the cutout uniforms without clearing feedback or gesture memory on every frame. Discrete background-mode, palette and person-tracking changes still reset. A CPU test runs the actual Signal step with stubbed GPU passes for 120 threshold/softness changes, checks unchanged clear count and updated uniforms, and verifies a background-mode change still clears. Rendered camera appearance remains unverified.
