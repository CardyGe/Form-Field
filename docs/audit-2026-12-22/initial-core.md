# core: project, commands, Create editor state

Scripts: scratchpad/core/{pins,desync,misc}.mts (run with `npx tsx`, cwd = worktree).

1. [P2, loses look edits] Cmd+Z in Perform's clip sidebar undoes the show, not the look. App.tsx:778-779 (buttons say "Undo · ⌘Z" and call App undo), perform-commands.ts:83 + PerformPanel.tsx:124 (key calls map.undo).
   - show stopped (live edit): edit clip look, Cmd+Z -> the whole look session is reverted in the show, sidebar still shows the edits. Done now = work gone from the show. One more nudge puts it all back with no undo step and clears redo (studioEdit's `first` is already false, useMap.ts:631); next Cmd+Z removes the step BEFORE the look edit.
   - show running (draft): Cmd+Z undoes the last grid edit of the running show, draft untouched.
   ran desync.mts: sidebar .2 / show 1 after Cmd+Z; nudge -> show .19, past unchanged; Cmd+Z again removed the earlier step.
   Fix: while the sidebar is open, perform undo/redo call App's undo/redo.
2. [P2] Colour swatch drag floods undo. LayerControls.tsx:~421 (palette), App.tsx:825 (background). type=color fires input continuously, no onStart/onEnd, every tick is recorded, history capped at 80 (App.tsx:386) -> one drag pushes all earlier undo out. Same component in Map's Effect tab. Fix: onFocus/first change = onStart, blur/native change = onEnd. traced (not run in a browser).
3. [P2] Create's Space, F, I, L, ? are dead after touching any slider or dropdown. map/keys.ts:2 isTypingTarget counts range/select as typing; CommandProvider + registry.ts:69 drop non-inText commands. ran misc.mts through the real dispatcher. Fix: context().typing = isTextEntry(target) || SELECT for letters, or blur ranges on pointerup as MasterFader does.
4. [P2] Macro bar shows dials that do nothing. MacroBar.tsx:62-68 uses pinsOf + macroDefinitions, no visibility check; live-dials.ts:15 and knob-layout.ts do filter. ran pins.mts: 38 presets; Liquid Fold looks 6 of 8 dead, Mandelbox 3 of 8, all 15 Ember 2 of 6, Ink Estuary Evolving 4 of 8. Randomise/snapshots also move the hidden ones. Fix: filter by visibleParameterDefinitions(layer).
5. [P3] Renaming an open look in the library is undone by the next slider move. shell/Library.tsx:40 renameEntry, editor.ts:927, App keeps the old name in projectRef. ran desync.mts: Bar wall -> Shutters. Fix: refuse like Delete (openLookRefusal) or copy the name into projectRef.
6. [P3] Pressing a dial/slider/keyframe without changing it adds an empty undo step and clears Redo. App.tsx:394. Double-click reset on a dial = 3 steps, 2 empty. Fix: record at first real change, or drop the entry in endGesture when nothing changed. traced.
7. [P3] Cmd+S asks for a file again after undo. App.tsx:398-399 fileOf holds '' from before the first save. edit, edit, undo, redo, save, undo -> file name gone, Save dialog. ran misc.mts (model of App's step + the real project-files.cjs). Never overwrites the wrong file. Fix: on save, drop stale fileOf entries (new WeakMap).
8. [P3] Number fields cannot be typed in normally. App.tsx:239 Duration (clear refused, box snaps back; each digit an undo step), App.tsx:818 endpoints (lower 10/upper 20 -> cannot type 100). traced through react-dom updateInput. Fix: draft + commit on blur/Enter, as Parameter does.
9. [P3] Angles and Hue never return to 0. project.ts:1020 snapParameter grid starts at -pi: drag gives -0.0015927, dial double-click .0004073, reset arrow stays lit. ran. Fix: return d.default when n is within half a step of it.
10. [P3] Preset filter menu has no Kaleidoscope (20), Smoke Cloud (15), Morphogen (6), Meridian (16); with Smoke Cloud or an image selected "Current selection" lists all 290. App.tsx:359, 760. ran.
11. [P3] Flat preset click with 4 layers and no match turns Exact colour on, then refuses. App.tsx:766-769. Also two undo steps when it works. traced. Fix: do the refusal first, one edit.
12. [P3] L in focus mode toggles the hidden library: nothing seen, library state flipped on exit. view-commands.ts:43 (I is gated by focusMode, L is not). traced.
13. [P3] Duplicate layer puts the copy on top of the stack, not above its original. App.tsx:794: duplicating an opaque background covers everything. Map puts copies right after the original (editor.ts:289). traced.
14. [P3] Preview stays paused after an export. App.tsx:705 setPlaying(false), never restored; `playing && !exporting` already pauses. traced.
15. [P3] Every pointer release anywhere re-renders the whole app, Perform included. App.tsx:457 -> endGesture always bumps historyRevision; panels are not memoised. traced, cost not measured. Fix: return early when no gesture.
Also: instruments with no startingLooks entry (fluted, rings, resonance, texturecuts, glitchtunnel) are added with motion .55, not their look's own (rings/fluted 1, cuts .35). App.tsx:668, written in 0.11 before rings/fluted existed. ran.


## Corrections and additions (these win over the text above)
A. [P2] Quit or crash with an open draft loses it. App.tsx:505-510 saves only projectForStudioSave (the stashed project); useMap.ts:634 keeps the draft in memory only (edit.latest); useMap.ts:186 close handler flushes the show, no draft. The bar says "This draft is kept". traced.
B. Old files (ran: dumped every kind and look from every commit that touched src/core, and from the release tips, then validated with today's code).
   - 0.15, 0.16, 0.17.0 and every main merge since open fully (retired kinds excepted, by design).
   - 0.14 Oscilloscope files (14 Nov builds, before c1a2e7f) refused: 15 keys never filled (overtones, figureB, sway, wiggle, wiggleFrequency, dash, dashCount, dashLength, drift, morph, hold, wiggleBursts, float, dashSpeed, afterglow).
   - In-branch files from 22 Dec before each merge refused: chromablocks (first build lacks barFloor barFade barStand barLoose barOpen barFlow barTravel barPulse barHits barSwell; last pre-Hall build lacks barFloor barSwell), soundtunnel (soundJourney soundFocus), moire (moireSafety moireCycle moireEdge moireShine moireGhost), louvre slatBow, strands strandShade strandEdge, lantern lampStagger rodBack, agate agateView agatePetals agateTravel, dotlattice dotGlow. Only matters if one was saved from a branch build.
   - 21-22 Nov branch builds of Kinetic Relief carrying `concertina`: refused; not in any release.
   Fix: add these to ADDED_FIELDS / INSTRUMENT_UPGRADE_KEYS. Defaults must keep the old picture, so check each.
C. Item 2: drop the Map clause. MapEffectTab groups edits (EditGrouper), only Create is affected.
D. Item 3 fix: inText:true on those five commands + a run guard returning false for text entries and selects (Space also checkbox/colour). Do NOT change isTypingTarget (map nudge and scene digits would fire on sliders), do NOT blur on pointerup (kills drag-then-arrow). commands-studio.test.ts and commands-all.test.ts assert the current result.
E. Item 7 fix: on save, re-point only history/future entries with the same project id AND the pre-save path. Not a new WeakMap.
F. Added instruments: Organic is hidden but active for texturecuts (domain() reads uOrganic); forced 0 for rings/fluted; glitchtunnel does not use domain().
