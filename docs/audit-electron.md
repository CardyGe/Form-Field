# Electron and persistence audit — 22 December 2026

Reviewed PRODUCT.md and the supplied electron.md findings. Work was confined to this checkout. No packaging, pushing, merging, GPU application launch, other-worktree edits, or user application data access.

## Fixed

| Finding | Root cause and change | Evidence |
| --- | --- | --- |
| 1: concurrent app instances overwrite shared state | Take Electron's single-instance lock after selecting userData and before seeding or initialization; the losing process exits. Bring the existing studio forward. | Imported 4cd9588 as 11d9d6e. Mocked-main tests check lock ordering and absence of seed/start work in the second process. |
| 2: opaque export duplicates its penultimate edge | FFmpeg geq defaults to bilinear sampling. Use nearest sampling for integer pixel coordinates, matching seam analysis. | Imported a042f46 as 6fd0b40. Actual FFmpeg ramp round-trip checks every pixel, last row/column, opaque and transparent output. |
| 3: projector choice is lost on disconnect | Live and Map replaced an explicit disconnected ID with a fallback. Preserve the explicit choice; choose defaults only when unset. Show the disconnected selection and disable Open until connected. Live now uses the same framed-window rule as Map on the controls display. | Unplug/replug selection regression; mocked Live/Map output-window tests. Main-process reconnect handling already retains the lost output identity. |
| 5: exports allow system sleep | ExportManager holds a prevent-app-suspension blocker while rendering, encoding or verifying, releasing on terminal states. | Imported 20be725 as 2cddaaa. Tests cover begin, resume, cancel, complete, failure, interrupt and failed persistence. |
| 6: opaque filter threading | Parallelize the filter graph while keeping error-diffusion zscale single-threaded for deterministic output. | Imported 60349c2 as 030def4. Real FFmpeg decoded frame checksums match single-thread filtering for all eight format/alpha combinations. No 4K benchmark rerun or speed claim made here. |
| 7: Map Save As always suggests Untitled | Use the last opened/saved show path as the dialog default. | New regression verifies the first and subsequent Save As defaults. |
| 8: impossible resumes occupy the panel | Unlist records with incompatible renderer fingerprints or missing/changed snapshots while retaining their files. | Imported 20be725. Tests verify refusal to resume, retained masters and ability to start another job. |
| 9: recent camera settings lost at quit | Both camera-settings hooks register native before-close callbacks that await saving the latest rendered settings, bypassing the pending debounce. Save rejection participates in the existing failed-close handling. | Type checked; traced through preload's awaited close handlers and main-process serialized settings queue. Existing settings persistence/queue tests pass. No mounted React/native-close integration test was run. |
| 10: damaged export index aborts launch | Quarantine malformed index data and continue empty. Registry admission now commits to disk before publishing an active job, so a failed index write does not wedge admission. | Imported 20be725. Tests cover malformed JSON, wrong shapes, preservation of damaged bytes and admission after a failed write. |

## Deferred and limitations

- Finding 4 is confirmed: closing the studio also closes both outputs, while menu quit checks output state. Adding the proposed confirmation conflicts with the explicit instruction to add no performance confirmations. Changing close to hide/preserve the studio or output ownership needs a product decision; no new dialog or lifecycle behavior was introduced.
- Native macOS single-instance behavior, physical display reconnection, actual sleep prevention and close immediately after a camera edit still require a show-Mac rehearsal. Tests use Electron stand-ins and real CPU FFmpeg, not running Electron windows.
- A projector that reconnects with a new OS display ID can be matched by existing main-process bounds recovery, but the UI's explicit saved ID is not rewritten to that new ID. Deliberately selecting it again remains possible.
- Export jobs whose registry is damaged remain on disk but are not automatically rediscovered. Failure to create the export-jobs directory itself can still prevent initialization; the index recovery does not promise recovery from an inaccessible entire userData folder.
- Existing settings/show/project file versions and shapes are unchanged. No dependency upgrades were attempted. npm ci reported 12 dependency advisories (5 moderate, 5 high, 2 critical); advisory triage is outside the proven findings in this report.

## Refuted findings from the supplied report

The source report already refuted layer-kind list mismatch, Live settings size overflow, used-signal overflow, cancelled Readable.toWeb crashes, exFAT save failure, missing microphone usage metadata, missing extraResources documents, and Map Cmd-S writing into a refused file. They are not counted as new fixes. This pass inspected the product/build metadata and exercised existing permission, message-size, file-grant and persistence tests; it did not repeat the original exFAT image, packaged plist or cancellation stress experiments.

## Validation

- `node --test electron/*.test.cjs`: 166 passed, no failures or skips. Includes real bundled FFmpeg export round-trips and the four imported commits' regressions.
- After final display/test edits, `node --test electron/live.test.cjs electron/map.test.cjs`: 74 passed.
- `npx tsx --test tests/live.test.ts`: 58 passed.
- `npx tsc --noEmit`: passed after final source edits.
- `git diff --check`: passed.

- Optional broad `npm test` run was stopped after about two minutes while the unrelated `meridian-evolve.test.ts` CPU simulation was still running. No failure had been reported; the broad suite is not claimed as passed. The focused checks above completed.

## Independent review follow-up

A failed quarantine rename previously allowed the next export to replace the damaged index. The app now still starts, but refuses new export admission for that session when preservation failed. Resolve file access and restart to retry preservation. A regression injects EBUSY, verifies the original bytes survive a refused export, then restarts and verifies successful quarantine and export admission. All 33 export-manager tests pass after this fix.
