# One show, one shell: design

25 November 2026. Approved direction: option B from the research in [Creative suite integration patterns](../../../reports/Creative%20suite%20integration%20patterns.md). The clickable mockup it was approved from is `.superpowers/brainstorm/91391-1795648271/content/shell.html`.

## Why

Form & Field has strong engines (thirty-odd instruments, camera looks, mapping, a beat-synced launcher, flash guards) but it feels like four programs under one switch. Studio, Live, Map and Perform each have their own header, menus, panels, save file, undo and keyboard handling. A look made in Studio does not exist anywhere else until Map copies it. There are two projector windows. Meridian and Morphogen have one-off panels.

The user wants one professional suite for making and performing generative visuals: easy to navigate, features linked together, tight UI, good quality-of-life systems, everything intuitive, and nothing that feels AI-made. The references are Ableton Live, Resolume, MadMapper, DaVinci Resolve and Blender. The research found that those tools feel integrated because a few things exist exactly once and every screen is only a layout over them.

## Goals

1. **One show file** holding every look, the map, the Perform set and the camera settings.
2. **One shell** that never changes: top bar, library, inspector, status line. Only the centre changes between workspaces.
3. **Four workspaces** over the same show: **Create**, **Camera**, **Map**, **Perform**, on ⌘1–⌘4.
4. **Looks are made once and used everywhere.** A look in a shape, a Perform clip and the Create viewer is the same look. Editing it updates every place it plays, unless you choose Make unique.
5. **One projector output**, always visible as a small monitor in the top bar, with Master and Blackout that no look can change.
6. **One way to link any control** to sound, beat, MIDI or camera motion, shown the same way on every control.
7. **One inspector** generated from each instrument's control list, including Meridian and Morphogen.
8. **One undo history, one command list, one shortcut map**, and ⌘K search over every command and look.
9. **A UI that is tight and crafted:** consistent, quiet, fast, and obviously made by people who perform.

## Non-goals

- A node or patching editor.
- New instruments or effects as part of this work. Material tiles and the other planned engines continue separately.
- Multi-projector blending, timelines for linear shows, OSC, DMX or Ableton Link. The design leaves room for them; none is built here.
- WebGPU. WebGL2 stays the show path.

## Anti-goals: this fails even if it works when…

- **The party build breaks.** Nothing from this lands before the Meridian party around 6 December. The current build stays installed as the show build until the new one has passed a full rehearsal.
- **An existing file stops opening.** Every `.formfield` project, `.formshow` show and Live settings file must open, through importers if needed. A new save never overwrites an old file in place.
- **It feels AI-made.** Sentences where a label would do, decorative gradients, sparkle icons, emoji, glass cards, toasts announcing what the screen already shows, vague wording like "magic" or "smart".
- **The show gets less safe.** Flash guards, the wall flash limiter, Blackout, crash recovery and installation mode must work at least as well as today.
- **It is slower to play.** No performance action gains a click, a dialog or a confirmation.

## Constraints

- Electron 45, React 19, TypeScript 7, three.js 0.187 with WebGL2, Vite. Apple Silicon Macs.
- The projector window stays a separate window with its own renderer, as now.
- Meridian's Flash guard and main's whole-wall flash limiter stay, in that order.
- Meridian decisions in `docs/superpowers/meridian-rulings.md` and Perform decisions in `docs/superpowers/perform-build-notes.md` still hold unless this document changes them.
- Version 0.17 stays the show build until the new build has passed a show-Mac rehearsal.

## Approaches considered

| | Approach | Trade-off | Outcome |
|---|---|---|---|
| A | Polish pass: restyle the four screens into one visual system, shared header | Fast and low risk, but the real seams stay: three save systems, two outputs, no shared looks | Rejected: the research shows cohesion comes from the shared core, not styling |
| **B** | **One show, one shell: shared core, four workspaces, redesign done as part of it** | **Biggest job; needs staging so the app stays usable throughout** | **Chosen by the user** |
| C | Node-based rebuild in the style of TouchDesigner | Most flexible, but effectively a rewrite, and harder to use | Rejected: reviewers call node-centred mapping "like a programming interface", and Resolve 21 is moving the other way |

## The concepts

These words appear in the interface and mean one thing everywhere.

- **Show:** the file. Everything below lives in it.
- **Look:** something that makes a picture. Either a **composition** (up to four layers of instruments with their effects, today's Studio project) or a **camera look** (Paint, Smoke, Relief, Signal Melt, Morphogen, Meridian Live and Kaleidoscope, with their settings). A look can be in the library, in a shape, in a clip and in the Create viewer at once.
- **Layer:** one instrument or image inside a composition, with its effect stack.
- **Effect:** a finish applied to a layer (Glow, Feedback, Print screen, Warp and the rest). They run top to bottom.
- **Shape:** an outline on the stage that plays a look, its own colour, or nothing (a blocker).
- **Group:** shapes that act together.
- **Zone:** a column in the Perform grid, aimed at a group or shape.
- **Clip:** a look in a Perform cell, with a blend, a tint and a sound band.
- **Scene:** a row in the Perform grid.
- **Link:** a control following sound, beat, MIDI or camera motion over a range.
- **Macro:** one of up to 16 dials on a look that drives one or more controls.
- **Snapshot:** a saved set of a look's control values (A–D).

## The shell

The mockup is the reference for layout. In detail:

### Top bar, always visible

Left to right:

1. **Brand and workspace tabs:** Create ⌘1, Camera ⌘2, Map ⌘3, Perform ⌘4.
2. **Show name and save state:** "Saved", "Saving…", "Not saved". Click it for Save, Save As, Revert, Versions and the file location.
3. **Clock:** BPM, four beat lights, Tap, Resync, and the follow state (Following, Holding, Tapped, MIDI clock). Click BPM to type a value or open sync settings. The phrase position shows on the beat lights every 16 beats.
4. **Sound in:** a four-band meter. Click it to choose the input and gain.
5. **MIDI:** connected devices, as a dot and a name. Click to open mapping.
6. **Projector monitor:** a live thumbnail of what the projector shows, with "On projector" and its frame rate. Click to open output settings: display, test grid, Identify, Freeze, stage corners. A red frame means it is live; grey means no projector is open.
7. **Master fader and Blackout.** Blackout fades over the time set in output settings. A second press while fading cuts at once. Blackout has its own key. B works everywhere except while typing in a text field; the Blackout button always works.
8. **Show button:** Show mode on and off.
9. **⌘K:** search every command, look, shape, clip and setting.

### Library, left

- Search, then filter chips: All, My looks, Presets, Effects, Media, Camera, ★ favourites.
- Thumbnails are live renders for looks in the show, still images for presets. Hover plays a short preview.
- Drag a look onto a layer, a shape, a shape list row, a Perform cell or the Create viewer. Valid targets highlight during the drag, and invalid ones dim.
- Drag an effect onto a layer or the inspector's effect stack.
- Drag media (image, video) from Finder into the library or straight onto a target.
- Right-click any look in the show: Save to library, Rename, Duplicate, Make unique, Show where used, Delete.
- Collapse to a thin strip with L. Width is draggable and remembered.

### Inspector, right

The inspector shows the selected thing: a look, a layer, a shape, a group, a zone, a clip, a scene, or the show itself when nothing is selected. Every inspector is built from the same parts in the same order:

1. **Header:** kind (small caps), name (editable), and for a look, where it is used, with "Make unique".
2. **Macros**, for looks: up to 16 dials in rows of 8, then snapshots A–D, Randomise and Undo randomise.
3. **Sections** from the control list, each collapsible, with a count of controls. Advanced controls sit behind "More".
4. **Effects**, for layers: the stack, each with bypass, drag to reorder, "+ Add effect".

Search inside the inspector with ⌘F. Collapse the inspector with I.

### Status line, bottom

Help for the control under the pointer: what it does, its range, its link, and the gestures (double-click resets, Shift is fine, ~ links). Then flash guard state, preview fps, projector fps and dropped frames, and GPU load. Warnings appear here in amber and stay until resolved. Errors that need action also appear here in red, with a button to act on them.

## The workspaces

### Create

- **Centre:** the viewer, with the current look full size, plus checkerboard for transparency, Fit and 100%. The breadcrumb shows what is being edited, for example "Meridian Night › Layer 1", or "Left panel › Meridian Night" when opened from Map.
- **Below the viewer:** the layer list (thumbnail, name, blend, opacity, visibility, menu) and the transport (play, time, loop scrub, duration, Vary, Export).
- **Send to projector** plays this look full-stage on the projector until something else is sent. It is disabled in Show mode.
- Export stays here, unchanged.

### Camera

- **Centre:** the camera look as it will appear on the projector, with people boxes when Show people is on, and a small camera picture that is never sent to the projector.
- **Below:** the camera looks as a row of choices, Clear, and the camera source.
- Choosing a camera look edits the show's camera look in the inspector. Saving it to the library makes a camera look that shapes and clips can play, as "Live" can today. Only one camera look plays at a time; launching another crossfades to it.
- Installation mode settings move to output settings.

### Map

- **Centre:** the stage with the room photo, shapes and handles. The tools are Select, Rectangle, Triangle, Ellipse, Pen, Room photo, Test grid, Identify and Snap.
- **Below:** the shape list, with groups, visibility, lock and the look each shape plays.
- Selecting a shape shows the shape inspector: name, colour, Plays (look), placement, edge, border, brightness and tint. "Edit look" opens the look in Create with a breadcrumb back. Return to Map with the breadcrumb or ⌘3.
- Scenes and auto-advance stay in Map until Perform covers them (see Stage 6).

### Perform

- **Centre:** the grid of scenes by zones, as today. A playing cell has a red frame and ON. A queued cell has a green pulsing frame and NEXT BAR. A cell that is loading shows a progress ring.
- **Above the grid:** launch quantise, default blend, Check set, Rehearse, Start show.
- Selecting a clip shows the clip inspector: blend, tint, sound band, and the look's macros, so a clip can be tuned without leaving Perform.
- Right-click a clip for Edit look, Duplicate and edit, Replace look, and Clear.

## Output and safety

- **One projector window.** It always plays the stage. A show with no shapes has one full-stage shape, so Create's and Camera's Send to projector work the same way. Live's separate output window is retired.
- **Program and preview.** The top-bar monitor is always the program. The Create viewer is the preview.
- **Show mode:**
  - It locks structural editing: adding, deleting or moving shapes, layers, clips and scenes, and opening files.
  - Launching, tempo, Master, Blackout, macros, snapshots and clip settings still work.
  - Editing a look that is on the projector makes a draft. Apply sends it on the next bar; Discard drops it. This generalises today's Perform drafts.
  - A red frame round the window and a one-line banner mark Show mode. Leave it with the Show button or ⌘⇧L.
- **Outside Show mode**, editing a look that is on the projector changes it live, as now. The breadcrumb bar says "On projector" in red so this is never a surprise.
- **Safety controls are never stored in a look or preset:** Master, Blackout, flash guard state, and the whole-wall limiter.
- **The flash guard** stays on by default for any show containing Meridian. Turning it off still needs confirmation, and the status line shows "Flash guard off" in amber while it is off.

## Linking: one gesture

- Every control has a link button (~) at its right end. Click it to choose a source:
  - Sound: Level, Bass, Mid, High.
  - Beat: per beat, bar or phrase, with shape.
  - MIDI: learn.
  - Camera: motion amount, or presence.
  - LFO: sine, pulse or random, in beats.
- Then drag on the slider to set the range. The range shows as a faint band on the slider, and the moving value shows live.
- **Colour tells the source:** amber for sound, blue for MIDI, green for camera, violet for beat and LFO. The link button fills with that colour and shows a letter (S, M, C, B), so the source is clear without relying on colour.
- **MIDI map mode (⌘M):** every mappable control and button in the app outlines. Click one, move a MIDI control, done. Press ⌘M or Esc to leave. A mapping list in the MIDI popover shows every mapping, with its range and pick-up, and lets you delete it.
- **Controller by position:** macro 1–8 always follow MIDImix knobs 1–8 for whatever look is selected or playing in the focused zone. Mappings to specific controls take precedence.
- Today's Map links, React controls and MIDI learn become this one system. Their saved mappings are imported.

## Quality-of-life systems

**Editing:**

- One undo history across workspaces (⌘Z / ⇧⌘Z), with an Undo history list under Edit. A drag is one undo step. Performance actions are never undone: launches, tempo, Master, Blackout, Show mode, snapshot recall.
- Double-click any control to reset it. Shift-drag for fine. Type values with maths (`*2`, `+0.1`). Arrow keys nudge a focused control by one step, Shift by ten.
- A changed-from-default dot on any control that differs from its default. Click the dot to reset.
- Copy and paste a look's settings, a layer, an effect, a shape style or a clip between targets.
- ⌘D duplicates the selection in every workspace.

**Finding things:**

- ⌘K search for commands, looks, shapes, clips, scenes and settings, with the shortcut shown beside each command.
- A shortcut sheet on ? listing every shortcut by workspace.
- Favourites (★) in the library, and Recent looks.

**Files and recovery:**

- Autosave to a recovery journal beside the show, every change, never over the show file. On launch after a crash: "Restore unsaved changes from 23:41?"
- Versions: each save keeps the previous file in a versions folder, with the last 20 kept.
- Recent shows on the Open menu, with thumbnails.
- Opening an old `.formfield`, `.formshow` or Live settings file imports it into a new show and leaves the old file alone.

**Show readiness:**

- Check set covers the whole show, not only Perform: missing videos, missing camera, unmapped MIDI, looks too heavy for the projector, flash guard off.
- The projector window recovers by itself after a crash or display unplug and replays the current show state. The status line says it happened.
- The status line keeps projector fps and dropped frames visible during a show.

**First run:**

- A demo show that uses every workspace, opened on first launch.
- An empty workspace shows one line and one action, for example "No shapes yet · Draw a rectangle (R)".

## Design rules: tight, intuitive, not AI-made

**Words:**

- Labels are one or two words, nouns or verbs: "Blackout", "Make unique", "Send to projector".
- Sentences appear only in the status line help, empty states and confirmations.
- No emoji, "magic", "smart", "AI", exclamation marks or marketing words.
- Write like a pro manual: what it is, what it does.

**Visual:**

- One accent colour (the current lime), used only for selection and the main action of a panel.
- State colours are reserved and always paired with a word or shape:
  - red: on the projector or live;
  - green: queued or next;
  - amber: warning or sound link;
  - blue: MIDI link.
- Neutral greys for everything else. No gradients, glass or shadows on controls. Thumbnails and the viewer are the only colourful things on screen.
- One type family (Inter, falling back to the system font), with tabular numbers. Three sizes: 11, 12 and 13 px for the interface, plus 15 px for the BPM and panel titles.
- A 4 px spacing grid. Controls are 24 px high in panels and 28 px in the top bar. Panel padding is 12 px.
- Colour tokens are generated from three inputs (base, accent, contrast), so the whole UI can be lifted or dimmed for a dark room from one Contrast setting.
- Icons only where the meaning is universal (play, eye, lock, plus, search). Every other button has a text label. Every icon button has a tooltip with its shortcut.

**Behaviour:**

- Every control stays in the same place regardless of state. Disabled controls stay visible and say why on hover.
- Feedback within 100 ms for every click. Anything slower than a second shows progress in place.
- No toasts for things the UI already shows, such as "Saved".
- No modal dialogs during a show except the flash guard confirmation.
- Drag targets highlight while dragging. Drop previews show what will happen.
- Right-click works on everything selectable, with the same top items: Rename, Duplicate, Delete, then item-specific actions.
- Single-key shortcuts never fire while a text field has focus.

**Review rule:** before any UI ships, it is checked against these rules and against the mockup by someone other than its author.

## Keyboard map, core

| Key | Command |
|---|---|
| ⌘1 / ⌘2 / ⌘3 / ⌘4 | Create / Camera / Map / Perform |
| ⌘K | Search |
| ? | Shortcut sheet |
| B | Blackout (everywhere except while typing; the button always works) |
| L / I / F | Library / Inspector / Focus viewer (not in Perform, where letters are the controller) |
| ⌘M | MIDI map mode |
| Space | Play/pause in Create; Tap in Map and Perform |
| Esc | Leave the current mode, drag or menu (never Blackout, never closes the projector) |
| ⌘Z / ⇧⌘Z | Undo / Redo |
| ⌘S / ⇧⌘S / ⌘O / ⌘N | Save / Save As / Open / New show |
| ⌘D | Duplicate |
| ⌘⇧L | Show mode |

Workspaces use ⌘1–⌘4 because bare digits already mean something in three places: Map scenes 1–9, Meridian moves 1–8 and Perform's amber strips 1–8. Those keep working. Map's tap tempo moves from B to Space so B can be Blackout everywhere. In Perform, the keyboard stays a virtual controller (1–8, Q–I, [ ], Shift, \, Space, F), so the panel letters L, I and F do not apply there. Meridian's move keys (N, H, D, C, M, R, 1–8) still act while a Meridian layer is selected in Create. Map's drawing tools keep their letters while Map is focused. Shortcuts are defined once in the command list and can be rebound in Preferences.

## Architecture

**Document store.**

- One store outside React, holding flat records keyed by stable ID: looks, layers, effects, shapes, groups, zones, clips, scenes, links, mappings and media.
- References are by ID: a shape, clip or viewer points at a look ID.
- Make unique copies the record and repoints the one reference.

**Three kinds of state:**

- **document:** saved and undoable;
- **session:** layout, selection, open sections and zoom, saved per machine and never undone;
- **live:** what is playing, beat phase, Master, Blackout, meters and modulation values, never saved or undone.

**Per-frame values.** Audio, beat, LFO and modulation values travel on a plain shared buffer that renderers read each frame. They never go through React state.

**Undo.** A patch-based history on the document store:

- a mark on pointer-down and a squash on pointer-up;
- Escape abandons the gesture;
- live-state writes are never recorded.

**Commands.** One registry of commands, each with an id, title, aliases, a "when" condition, a "safe in Show mode" flag and a default key. The native menu, ⌘K, the shortcut sheet, tooltips, context menus and MIDI button mapping all read from it. One key dispatcher replaces today's eleven key handlers.

**Parameters.** Every instrument, camera look and effect declares its controls once, each with:

- id, label, group, type, range, default and step;
- whether it can be linked, and whether it is advanced;
- any custom widget.

The inspector, presets, randomise, linking, macros, snapshots and file migration all derive from that declaration. The saved value is the base; links add on top at play time.

**Output.** The projector window keeps its own renderer. It receives document patches and a compact live-values frame over a direct message port, and extrapolates beat phase locally. A main-process watchdog reopens it after a crash or a display change and replays the state.

**File.**

- A `.formfield` show is a folder bundle (shown as one file in Finder) containing:
  - `show.json` with the document;
  - an `images/` folder;
  - links to videos, with a "Collect media" command that copies them into the bundle.
- Each record type has its own migrations.
- Old single-file `.formfield` projects, `.formshow` shows and Live settings open through importers.

**Styling.**

- CSS custom-property tokens generated from base, accent and contrast.
- CSS cascade layers, with today's four stylesheets moved into a legacy layer first so new components win without specificity fights.
- Fixed, resizable, collapsible panels, with sizes remembered per workspace.

## Stages

Each stage leaves the app working and shippable. Stages 1–3 can start now on a branch, but nothing merges into the show build before the party.

| Stage | Delivers | Done when |
|---|---|---|
| 1. Pin current behaviour | Tests that open every existing file type and compare a normalised dump; fixed-seed frame captures per instrument and camera look; one Electron smoke test opening each screen and the projector | They pass on main and catch a deliberate break |
| 2. Commands and keys | Command registry, one key dispatcher, ⌘K, shortcut sheet, native menu from the registry | All eleven key handlers are gone and every existing shortcut still works |
| 3. Design tokens and the shell | Tokens, cascade layers, the fixed top bar (clock, sound, MIDI, monitor, Master, Blackout, Show), status line, workspace tabs; existing screens sit inside the shell | The four screens share one header and status line; the screens' own headers are gone |
| 4. One show and the library | Document store, show file and importers, looks referenced by ID from Map and Perform, the library panel with drag and drop, Make unique | A look made in Create appears in Map and Perform without copying, and every old file opens |
| 5. One undo and one inspector | Patch history; parameter declarations for all instruments, camera looks and effects; the generated inspector replacing LayerControls, FinishControls, MeridianControls, MorphogenPanel and MapDetails | Every control in the app uses the same row, and undo works across workspaces |
| 6. Linking, macros and Show mode | One link gesture, Map mode, controller-by-position, macros and snapshots on every look, Show mode with drafts; Map scenes folded into Perform | Every control can be linked the same way; a show can be run start to finish in Show mode |
| 7. One output | Camera looks play through the stage; Live's output window is retired; watchdog and health readout | A 2-hour soak and a show-Mac rehearsal pass with Map, Camera and Perform content |

Stage 7 touches the show path, so it goes last. The old build stays installed side by side, with its own user-data folder, until stage 7 has passed rehearsal.

## Settled after the builder check

These answer questions an independent builder raised. Each is my call unless marked.

- **Send to projector in a mapped show.**
  - It temporarily replaces the whole stage with the look, full frame. The monitor shows "Override" and a Return button.
  - Return, or any Perform launch, ends the override and goes back to the stage.
  - Send to projector is disabled while a Perform show is running, so Create and Perform never fight over the projector.
- **Show or machine settings.**
  - **Machine** (user-data folder, never in the show): camera device, audio input device, projector display, installation mode and MIDI device identities.
  - **Show:** camera look settings, people filters, stage corners and everything else.
  - Opening a show on another Mac uses that Mac's devices. Check set flags any it cannot find.
- **The library across shows.**
  - "My looks" is a folder in the user's Application Support, holding one file per look plus a thumbnail.
  - Dragging a library look into a show copies it into the show, as Blender's append and Ableton's presets do.
  - Inside a show, looks are shared by reference.
  - Save to library writes or overwrites the library copy and never changes other shows.
- **Show mode drafts.**
  - These act at once and are never drafts: performance controls, namely macros, snapshots, clip blend, tint and sound band, and any control moved by MIDI or a link.
  - These become a draft when the look is on the projector: inspector edits to a look's own controls, its effects and its layers.
  - One draft at a time, as now. Starting a second asks to apply or discard the first.
- **Map scenes into Perform.** The importer:
  - makes one zone per group and one per ungrouped shape that a scene changes;
  - turns each Map scene into a Perform scene row;
  - turns its fade into the row's blend.

  Perform gains "follow after N seconds" next to "after N bars", so auto-advance converts without loss.
- **MIDImix.**
  - Macros 1–8 follow the top knob row by position.
  - Morphogen's controller mode becomes a built-in controller preset for Morphogen looks, and it takes precedence while one is focused.
  - Both stay provisional until the real MIDImix is read (Perform task 16).
- **Esc never blacks out.**
  - Today Esc on the projector window closes the output, which is a show hazard. In the new build, Esc only leaves modes, drags and menus, and the projector window ignores it.
  - **Blackout is B** (user's decision). B works everywhere except while typing in a text field; the Blackout button always works. It also works on the projector window. The library moves to L.
- **One camera look plays at a time** (user's decision).
  - Shapes and clips that play a camera look all show the one current camera look.
  - Launching a different camera look crossfades to it.
  - The show keeps one camera and one person tracker.
- **Branches and timing.**
  - Before the party, cut a `show-0.17` branch from the current main. That is the party build.
  - Stages 1–3 are built on a `one-shell` branch and merge to main after the party.
  - Stages 4–7 are re-checked against the party feedback before they start.

## Left to the builder

- Library choices: the store (Zustand or similar), the headless component library, the panel and drag libraries. The research favours Zustand vanilla, Base UI or React Aria, react-resizable-panels and Pragmatic drag and drop.
- Exact token values within the rules above.
- Undo patch format.
- How existing instrument control definitions in `core/project.ts` convert into declarations.
- Test tooling details beyond stage 1's definition of done.

## Calls I made that the user should check

1. **Workspace names:** Create, Camera, Map, Perform. Live is renamed Camera because the whole app is "live".
2. **The projector always plays the stage.** Live's separate output window is retired, and Create and Camera send to the projector through a full-stage shape.
3. **Show mode makes look edits into drafts with Apply**, and outside Show mode edits go live as now.
4. **Esc never blacks out** and no longer closes the projector window (see Settled after the builder check).
5. **Map scenes fold into Perform scenes** in stage 6, so there is one notion of scene.
6. **The show file becomes a folder bundle** with linked videos and Collect media, replacing single-file JSON.
7. **Macro 1–8 follow MIDImix knobs by position.**
8. **Autosave writes a recovery journal**, never the show file itself.
9. **Nothing merges into the show build before the party.** Stages 1–3 may start on a branch.
