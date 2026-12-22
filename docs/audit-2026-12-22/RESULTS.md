# Audit results and remaining priorities

Changes are committed on main. This corrective pass does not establish that every subsystem is bug-free. Specialist reports list fixed, deferred and refuted findings.

## Delivered

- Persistence: single-instance protection, export-index preservation, private draft recovery with embedded images, newer Studio autosave protection, stable draft identity, camera close-save and project history/legacy loading fixes.
- Rendering: hidden preview suspension, Morphogen export timing, live feedback continuity and paused settlement, Kaleidoscope/Smoke Cloud composition, context-restoration ordering, image serialization and actual-duration Moiré/Fluted safety limits.
- Show operation: sleep-safe launch timing, interrupted fades, hidden-video holding, audio routing/reconnection, Kaleidoscope modulation crash, MIDI enablement, crosshair isolation, knob pickup and scene selection.
- Editor/layout: sidebar undo, empty gestures, visible macros, slider shortcuts, rename protection, exact-default snapping and usable minimum-window layouts. Narrow Perform scrolls horizontally.
- Export/security: correct edge pixels, deterministic threading, sleep prevention, unusable resume filtering and both critical dependency patches. Ten build-tool advisory entries remain.
- Signal Melt: linked cutout controls retain feedback and gesture memory.

## Validation

Integrated layout: all 16 Electron combinations passed. Integrated shell: all 63 checks passed. Full suite before final recovery corrections: 2,062 TypeScript and 168 Electron tests passed. Final recovery/Signal corrections: 37 focused tests and type checking passed. Final all-code gate passed: 2,068 TypeScript tests and 168 Electron tests, zero failures. Final rebuilt shell passed all 63 checks; production build and type checking passed. The two-minute isolated Perform soak exited 1 solely because its mandatory first pass did not finish before the scripted restart. It recorded no errors or lost contexts, but scene 5 had repeated frames over 100 ms. A six-minute run and focused source investigation are in progress; performance acceptance is not claimed. Full short-run results are preserved in perform-soak-two-minute.json.

Initial concurrent GPU measurements are not clean benchmarks. CPU/stub tests establish control flow, not GPU pixels, thermal headroom or hardware latency. No sustained 4K frame-rate claim is made.

## Remaining priorities

1. Physical camera recovery/replug; MIDI takeover, restart, timestamps and held-note disconnect; standalone Live signal expiry; Meridian held moves; Morphogen on 30Hz displays; isolated profiling of the unexplained wall stall.
2. Measure first-use shader compilation, zero-crossing target churn and fullscreen MSAA allocations. Camera-rate-dependent motion needs controlled capture tests.
3. Colour/nudge undo grouping, Map double-click/selection/link-copy semantics, complete preset filtering, draft number entry, atomic preset application, layer duplication order and export playback restoration.
4. Dedicated Live Kaleidoscope controls, mode-dependent dead controls/stable pins, zero-motion freeze behavior and Chroma Blocks seam/discontinuity. Preserve old looks through visual regression fixtures.
5. Compatible upstream build-tool dependency fixes and packaging/archive review. Runtime Electron/Chromium/media binaries need separate release review.

Competitor-derived feature ideas (tempo nudge, animated cells, mapping zoom, hold-to-play) remain below correctness work. Keep the existing show build until projector/camera/audio/MIDImix rehearsal verifies the changed build.

No app was packaged, published or installed. User application data, unrelated research notes and recoverable audit worktrees were retained.

## Six-minute performance result

The isolated six-minute run exited 1: memory stability failed (post-warmup fitted wall 12.86 MB/min and GPU 7.70 MB/min, against the existing 2 MB/min criterion). No errors, lost contexts, failing sources or unresolved launches were reported. No frame gaps reached the 250ms stall threshold, but poor pacing persisted: 1% low about 9fps; 119 frames over 100ms were labelled scene 5. These results precede the corrected scene/epoch attribution helper and cannot certify its coverage claims. Full raw results are in perform-soak-six-minute.json. This is not a performance pass or a proven memory leak. Serial two/one/no-Smoke-Cloud scene isolation is running; sustained memory growth still requires longer repeated-cycle analysis.

## Scene 5 isolation

All three corrected 25-second captures completed with no errors or stopped reason. Removing one and then both Smoke Clouds reduced the slow-frame tail while other scene geometry/controls remained unchanged. Full two-cloud run: RAF p95 141.9ms; one-cloud run: 92.5ms; no-cloud run: 33.5ms. Existing smoothed compositor CPU medians were 32.07, 22.12 and 13.16ms respectively. Governor stayed level zero in all three. This establishes a substantial Smoke Cloud workload contribution and ineffective recovery for this alternating-cost workload; it does not establish every slow frame is caused by Smoke Cloud. Serial order, thermal/cache effects and one sample per variant limit the comparison. Profiling intentionally exits 1 for insufficient all-scene soak coverage, not capture failure. Summary statistics are in scene5-isolation-summary.json; full captures remain under work/audit-scene5-0 through -2. A focused live-overload fix is in progress. Exact export and saved parameters must remain unchanged.

## Scene 5 overload fix

The governor now adds up excess frame time, so expensive frames between cheap ones lower quality, and Smoke Cloud does less simulation work while quality is lowered. Same 25-second capture, run one after the other on the same Mac: 27.8 to 52.8 frames a second, p95 135.9 to 58.2 ms, p99 153.2 to 75.0 ms. One run each. Under load smoke moves more slowly; exports and unloaded shows are unchanged.

## Final gate before merging to main

Passed: 2,313 unit tests; the real-app Map, Perform, shell, layout and MIDI-follow checks on the merged code; graphics recovery for every instrument just before the last recovery fix. Most other app checks passed earlier in the day on slightly older builds.

- Oil's ink grows in small steps before the look plays. Longest wall gap when Acid Slide is added: about 3 s before, about 50 ms after. The shape shows its plain colour for about 5 s the first time, longer on a busy Mac. Finished ink is kept, so a graphics reset brings the look back in about 0.65 s.
- Looks added in Map wait for their shaders without stopping the output, as in a show.
- A graphics reset while a look is getting ready no longer leaves it failed for good.
- The studio window's red button asks before it closes the projector window.
- Camera sliders and Perform's scenes stay usable in smaller windows.

Still open: the first ever use of Chroma Blocks on a Mac can stop the wall for about 4 s while macOS builds its shader. Strata misses its 8 ms 1080p limit (12 to 13 ms). Ember Smoke misses its 4K limit. The Perform soak has not been repeated since its memory-growth failure. The packaged app, projector, camera, MIDImix and room sound have not been tested on this build.
