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
