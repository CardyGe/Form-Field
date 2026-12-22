# Perform soak coverage and scene 5 profiling

The fixture now requires each of the eight distinct scenes to remain fully landed for eight bars at 128 BPM (15,000 ms) within one Start/End show epoch. Repeated scenes cannot replace missing ones. Partial transitions stop crediting the old scene; a restart starts new coverage. Exact dwell is conservative: landing jitter or deferred zones can leave a scene uncredited. Missing scenes and per-epoch post-pass observation duration are in `coverage.epochs` (scene rows are zero based). A full pass without any subsequent observation cannot assess the post-pass criterion. Unassessed stall criteria are `null`; overall remains nonpassing. Limits remain 250 ms after the first pass and 500 ms during it. Lifecycle stalls retain those limits and carry separate Start/End attribution rather than inheriting an old scene label.

`material.presets` counts distinct preset choices. `material.instrumentKinds` and `material.kinds` derive layer kinds from sources referenced by the actual set.

## Run after the concurrent GPU soak finishes

Use an existing current build; this command does not build. From the repository root:

```sh
node scripts/verify-perform-soak.mjs --profile-scene5 --hold-seconds 25 --remove-smoke 0 --out work/profile-scene5-baseline
node scripts/verify-perform-soak.mjs --profile-scene5 --hold-seconds 25 --remove-smoke 1 --out work/profile-scene5-minus-one
node scripts/verify-perform-soak.mjs --profile-scene5 --hold-seconds 25 --remove-smoke 2 --out work/profile-scene5-minus-both
```

Run these serially. Each creates the same disposable set and visits scene 1, then holds scene 5 after its wall launches settle. The fixture asserts that scene 5 contains exactly two smokecloud sources. Removal clears their cells in ascending zone order. The corresponding scene 1 cells are also cleared so an empty scene 5 cell cannot inherit a previous picture. Other scene 5 cells, clip controls and geometry stay the same. No user show is read or edited.

Each `results.json` includes `profile.capture.frameIntervals` (RAF intervals), `rafCallbackCosts` (elapsed synchronous CPU time per wrapped application RAF callback), and `compositorSamples` (existing smoothed compositor `cpuMs`, map governor level and Meridian quality if available). Callback costs are not GPU timings and may include more than one callback per frame. Intervals provide the pacing input used by the map governor; there is no added internal governor instrumentation. Launch pixel readbacks are disabled. No speed changes, cold jumps or End/Start cycles occur during the hold. Hold length accepts 20–30 seconds. Capture excludes launch settlement.

Profiling runs intentionally have insufficient all-scene soak coverage, report null stall criteria, and exit 1. Inspect `profile.capture` and `stopped` to distinguish a completed profile from a fixture error. These commands are prepared, not GPU-validated as part of this change.

CPU-only verification:

```sh
node --test tests/perform-soak-coverage.test.mjs
node --check scripts/verify-perform-soak.mjs
```
