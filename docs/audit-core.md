# Create, history, commands and compatibility audit

2026-12-22. Read PRODUCT.md and the supplied core.md, including its authoritative corrections. No GPU, packaging, application data, pushes or merges used. No CSS edits.

## Fixed

- Core 1: Perform keyboard undo/redo uses Create's history while its look inspector sidebar is open. Without the sidebar it continues to use the grid history. Both stopped live edits and running drafts take this path.
- Core 3 / correction D: Space, F, I, L and ? may dispatch after a slider. Their handlers leave text entries and selects alone; Space also leaves checkbox/colour controls alone. Existing button/Summary Space exclusions remain. `isTypingTarget` and slider focus behaviour are unchanged.
- Core 4: macro dials, snapshot storage/recall, randomise and undo-random use visible pins. Hidden pins and existing saved snapshots remain in the file, so changing instrument mode can reveal them again.
- Core 5: renaming an open library look is refused through the same existing open-look guard as deletion.
- Core 6 and 15: beginning a gesture no longer records history or clears redo. The first actual change does. Equivalent project data is ignored, and unrelated pointer releases do not update history state. Undo/redo ends an active gesture. Plain-data comparison uses shared references and strings without serialising embedded pictures on every slider move.
- Core 7 / correction E: project snapshots record their associated file path. Successful save repoints only past/future snapshots with the saved project id and pre-save path; history belonging to another file remains associated with that file.
- Core 9: snapping within half a step of a control's default returns the exact default, including angles whose minimum does not align with zero.
- Core 12: L is disabled in focus mode.
- Correction B, released Oscilloscope field compatibility: all 15 listed additive fields are accepted when missing. Missing sway, phase drift and float use zero to avoid introducing new motion. Explicit saved fields are preserved. This fixes field validation, not the historical sphere-to-X/Y renderer change: exact pre-c1a2e7f picture fidelity remains unverified.

## Deferred / remaining

- Correction A is now fixed; recovery design and validation are recorded below.
- Correction B: unreleased 22 December instrument-field migrations and November `concertina` branch files. Neutral historical shader defaults need verification before accepting the missing fields. No blanket current-default migration was added.
- Core 2: Create colour input gesture grouping.
- Core 8: duration and range endpoint draft number entry.
- Core 10: preset filter completeness/current-selection handling.
- Core 11: atomic flat preset application and preflight refusal.
- Core 13: duplicate layer insertion position.
- Core 14: export playing-state restoration (other delegate owns Preview changes).
- Added-instrument motion defaults and correction F: not changed.
- No mounted React/Electron or real pointer/native colour picker checks were run. Perform sidebar routing and App history/file integration are typechecked and reviewed, but lack a mounted integration regression.

## Refuted / corrected scope

- Core 2's Map clause is withdrawn: MapEffectTab already groups edits through EditGrouper.
- Core 3 must not be fixed by broadening `isTypingTarget` or blurring sliders: that would enable Map nudges/scene digits or break drag-then-arrow.
- Core 7 must not clear the whole WeakMap: file associations across Open/New/Undo must survive.
- Organic visibility is not proof it is unused: texturecuts consumes it; rings/fluted force it to zero and glitchtunnel has no domain() use. No Organic changes made.

## Validation

- `tsc --noEmit`: passed.
- Focused macros/default-pins/commands/project equality tests: 45 passed.
- Scope/studio-edit/look actions/look preservation tests: 43 passed.
- `git diff --check`: passed.
- Dependencies reused through an ignored local node_modules symlink; no install or package changes.

## Correction A follow-up: durable private drafts

Root re-trace: App's project autosave skips shape edits and close-save deliberately selects `edit.stash.project`; Map saves only the committed show while `studioEdit.latest` holds a running draft. Neither file contained the draft or a pending duplicate's identity/destination. The two original savers were correct for their documents; a third recovery record was missing.

- Added a separate versioned `draft-recovery.json` through main/preload/types. It uses the existing project validators and fsync/atomic-rename writer, including embedded image bytes. Existing `.formfield` and `.formshow` formats are unchanged. No saved-picture defaults or migrations changed.
- Recovery records contain the private project, Studio's stashed project, source id and original project id, origin/name, and complete pending-copy metadata (source, clip, scene id, zone, expected replaced cell). Startup validates the record and opens a private draft without dispatching a show edit or wall update. Studio's original project remains stashed. No dialogs or performance clicks added.
- A missing/reused source keeps the recovered draft open and refuses Apply. Pending-copy Apply still checks its original scene/cell. Library's normal missing-look auto-close explicitly excludes private drafts, including during asynchronous show loading.
- Autosave runs after 700 ms of inactivity; normal close flushes the latest draft. Discard writes a null tombstone. Apply flushes the committed show before clearing recovery; failed cleanup reports an error and close retries persistence. Writes are serialized, so an older pending write cannot resurrect a discarded draft.
- Unreadable JSON or invalid recovery metadata/project is reported and retained; recovery writes are disabled for that session. The committed Studio/show savers remain independent.

Validation: 34 focused Studio/draft tests passed (restart, missing/reused source, pending-copy success/stale-cell refusal, discard, Apply, validated embedded PNG disk roundtrip); 167 Electron tests passed, including large recovery payloads, queued tombstone ordering and corrupt-file preservation. Typecheck and diff whitespace check passed. Full TypeScript suite: 2056 passed, one failure in `macros-ui.test.ts:43` expecting nine dials but seeing two. The identical failure was reproduced from a temporary archive of unmodified base `b2bc361`; unrelated to recovery. The new standalone image test was added after that full-suite invocation and passed in the focused run.

Limits: desktop Electron recovery only; browser-only preview has no new durable draft store. A hard crash can lose edits inside the 700 ms debounce or an unfinished disk write. Restart restores project data and association, not undo/redo history, selected control, phase or Studio's file-path association. Orphan drafts stay private and refuse Apply rather than guessing another source. No mounted React/native Electron restart, GPU or packaging checks; no user data, push or merge. Base already contained `b2bc361`, so no duplicate cherry-pick was needed.

### Independent recovery review follow-up

Recovery now prefers the successfully restored Studio autosave over the draft's older Studio snapshot; the embedded snapshot is a fallback only. Draft constructors capture the original source project identity immediately, including copy drafts and reopened failed drafts, so source-ID reuse cannot retarget an open draft or its recovery file. Regressions exercise stale Studio snapshots through close-save selection and ordinary/copy draft identity replacement. The existing removed-source refusal test now expects the earlier identity guard's specific wording.
