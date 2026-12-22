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
