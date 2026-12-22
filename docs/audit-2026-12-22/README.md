# Form & Field audit — 22 December 2026

## Evidence and scope

The `initial-*.md` reports preserve the specialist audit at baseline `ffd65a4`. They are investigation notes, **not a claim that every finding is confirmed or fixed**. Each implementation report records re-tracing, fixes, refutations and remaining work.

The initial app checks are preserved in `initial-app-checks.txt`. Three simultaneous Electron processes competed for the same GPU. Their timing failures, timeout failures and missing packaged-binary failure must not be presented as clean application benchmarks. Instrument UI also stopped at a missing accessible label. Re-run relevant checks serially after integration, retaining their actual exit codes.

## Security boundary review

Reviewed main/preload/output-window and video-file handling at baseline. Studio and output windows enable context isolation, sandbox and web security, disable Node integration, deny new windows and block navigation. Main-process IPC checks the sending window and main frame. Project save-in-place uses main-process path ownership; video serving uses main-process approved paths, limits types, supports bounded streaming and does not grant arbitrary autosave paths. Export subprocesses use argument arrays with `shell: false`. CSP blocks objects and restricts scripts and connections.

Validation: `node --test electron/video-files.test.cjs electron/project-files.test.cjs electron/live.test.cjs electron/output-window.test.cjs`: 59 passed, zero failed. These checks cover permission rules, output isolation, project path ownership and media grants. This is a source/test review, not a penetration test or a claim of complete security.

## Product comparison

The initial benchmark report links official MadMapper, Resolume and TouchDesigner documentation. Its strongest practical lessons are actionable media errors, useful output health, durable recovery and stable live controls. Some fetched Resolume pages were fallback pages and were explicitly excluded as evidence. New feature ideas (tempo nudge, hold-to-play, animated cells, mapping zoom) are deferred until correctness is settled. Existing strengths: one shared look library, deterministic rendering/export, separate projector output, validated documents, blackout and extensive recovery tests.

## Release limits

Keep 0.17 as the show build until the changed build passes a real rehearsal with the projector, camera, DJ audio and MIDImix. Automated checks cannot establish physical display reconnection, audio latency, camera recovery, controller takeover or sustained thermal performance on show hardware.

## Integration progress

Implemented work is recorded in `../audit-rendering.md`, `../audit-electron.md`, `../audit-show.md`, `../audit-core.md` and `../audit-dependencies.md`; these reports explicitly retain deferred findings. Current integration checks: 92 rendering tests, 166 Electron tests, 58 Live tests and 173 combined show/editor tests passed. The later failed-quarantine guard passed all 33 export-manager tests. Type checking and production build passed after integration. The complete suite is running; no full-suite pass is claimed yet.

Both critical npm dependency findings were patched. The integrated audit retains 5 high and 5 moderate affected build-tool packages; see the dependency report for upstream version constraints and reachability limits. Zero critical advisories does not mean zero security risk.

Independent rendering review found unsafe Moiré gain recovery after loop-duration changes and missing paused feedback settlement after long live edits; corrections are in progress. Independent Electron review found failed quarantine could permit damaged-index replacement; the implemented guard now preserves the bytes and refuses new exports until file access is resolved and the app restarts. Perform draft restart recovery and workspace layout fixes remain in progress.

### Later integration checks

Workspace layout/status fixes are integrated. All 16 actual Electron layout combinations passed, including 960 × 640; 18 status/playout/held-state tests passed. Both rendering review corrections are integrated, with 17 focused tests passing on main. The first full run completed 2,055 TypeScript tests: 2,054 passed and one stale macro UI assertion failed because it expected hidden controls as dials. That fixture now chooses visible controls and a new test verifies hidden pins remain stored without dead dials; the focused macro UI tests pass. A final full run is still required after draft recovery integration.

## Final functional gate

All integrated code passed 2,068 TypeScript tests and 168 Electron tests, zero failures. The final production build and all 63 rebuilt Electron shell checks passed. Private draft recovery and its independent-review corrections are integrated; Signal Melt linked cutout history is fixed. The isolated short Perform soak is pending. Detailed delivered and remaining work is in RESULTS.md.
