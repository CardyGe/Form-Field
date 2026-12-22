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

- Correction A, draft loss on quit/crash: still unresolved. Studio close-save deliberately writes the stashed Studio project and the Map saver writes the committed show. A complete fix must persist and restore draft project, source identity and pending-copy metadata without applying it to the running show or overwriting the stashed project. A project-only autosave would lose that association; localStorage is unsuitable as the sole store for embedded pictures. The existing “kept” wording remains misleading across restart.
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
