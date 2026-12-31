# Form & Field · UI improvement plan

31 December 2026 · [Audit, evidence and research](README.md)

**Goal** — At the desk, get from an idea to a usable look with less hunting. In the room, know what is visible, what the next action will touch and how to recover at a glance.

Keep the five workspaces, shared library, existing shortcuts, file compatibility, autosave, installation and recovery behavior. Keep every performance action at its current click count. No new confirmation dialogs. Preserve the guard policy and the current show build until a rehearsal passes. Ship the following as independently reversible changes.

## Visual direction · Give the picture priority

[Current Mix](current.jpg) · [Quieter Mix prototype](quiet.jpg)

The prototype changes visual emphasis in the running app using temporary CSS. At 1512×900 all 44 sampled pad, hit, preview and Blackout boxes retained their positions and sizes. The artwork advances between captures. This is a visual comparison only. Hiding an image with opacity does not reduce rendering work.

1. **First glance.** Keep the three pictures, crossfader, levels and safety states prominent. Keep cyan and amber on deck numbers, levels and contribution bars. Use a narrow selection edge in place of a full bright header.
2. **At rest.** Keep names, handles and amount indicators clear. Quiet the 14 deck and eight master effect images at zero. Reveal the preview for the individual control on hover or keyboard focus, and while held or contributing. Give the selected lower pad the strongest image. Keep inactive controls visibly playable.
3. **While browsing.** Test subdued library thumbnails against full colour. Restore colour when browsing by pointer or keyboard. If the panel brightening is distracting, keep thumbnails steady and only highlight the pointed item. Preserve colour accuracy for choosing a look.
4. **Across workspaces.** Replace existing copy in place before adding status rows. Reuse the Mix library header for the destination, the Perform Ready slot for routing, and the Map shape heading for placement. In Create and Camera, emphasize the matching setting only while adjusting a macro. Keep essential warnings persistent.

Check with a busy look on both decks and several active effects. Ask which deck contributes, which controls are available and which effect is selected. If an idle pad reads as disabled, try faint static imagery while keeping the handle bright. Reject any treatment that makes active effects harder to find.

## Release 1 · Make a live set trustworthy

### 1. Restore the Play pads first · P0 · Medium

**Start with a failing test.** In `scripts/verify-play.mjs`, extend fit coverage beyond checking names and overflow. The existing eight-effect loop clicks headers and the overflow check excludes glass surfaces. Assert that each expected lift exists, has usable geometry and responds to a drag. Include the real Living Ink load path from the [audit](README.md).

- In `src/ui/MixPanel.tsx`, reserve an always-reachable Add action in the deck header when the grid is full. Keep the existing empty slot shortcut when there is space. Use a single focusable Add action per deck. Never drop a user effect to fit the view.
- In `src/ui/shell/mix.css`, size tracks from the available channel height. Give every row the same floor. Budget at least 22px header, 28px drag region, 28px hold button and 7px spacing. Start with 86px minimum rows. For more than eight effects keep the first two rows stable, reveal overflow with a visible scroll indicator and bring a newly selected effect into view. Keep the master bank fixed.
- At narrow widths prioritize the deck controls. Start with the library collapsed when the **available** grid cannot fit four legible columns. At 960px, use a compact EQ strip and reduce decorative gaps. Prototype a 44px pad width before shortening labels. If the library is opened here, let it temporarily cover part of the preview or use a temporary browser above the rack, leaving live controls accessible. Test placement before adopting it. Never rearrange during a held gesture.
- Save a user’s expanded library preference for widths where it fits. Prevent oscillation by evaluating available width before subtracting the library.

**Pass when** 0, 1, 7, 8 and 9+ effects work on both decks at all test sizes. No reachable lift or hit is smaller than 28×28. The first eight stay visible. Add remains one click away. The eighth effect can be dragged, held, released and undone. Fader position, sound links, existing effects and deck identity survive resizing. Test keyboard focus and pointer cancellation.

### 2. Show the real load destination · P1 · Small

Use `freeSide` and `onAir` from `src/mix/mix.ts` through the same session selector as loading. In `src/ui/shell/Library.tsx` reserve a fixed line in Mix when browsing looks. Mirror it with a small target outline on the receiving deck. Replace the inaccurate tooltip and README wording. Avoid rerendering the library on every fader tick. Subscribe only to changes in destination and contribution state.

| Situation | Proposed library text | Behavior |
|---|---|---|
| Only deck 1 contributes | Load → 2 · Off air | Existing click loads 2 |
| Both contribute, editing 1 | Replace 1 · In mix | Existing click replaces 1 |
| Both levels at zero | Load → 1 · Silent | Follow the actual selected side |
| Drag over deck 2 | Drop → 2 · In mix | Show actual contribution, then use explicit target |
| Browsing effects | Add to deck 1 or Add to master | Name the actual effect destination |

The numbers are examples. With master selected derive the fallback from the same selector. Use a word and a border as well as deck colour. Do not call a deck live on the wall solely because it contributes to a preview.

**Pass when** hover, keyboard focus and click agree at fader 0, 0.49, 0.5, 0.51 and 1, during a timed glide, with either level zero, under Cut and with master selected. Check explicit drop, To Mix and Undo separately. Update `scripts/verify-mix.mjs`. Space must still cross immediately after a load.

### 3. Separate rehearsal, routing and actual output · P1 · Medium

In `src/ui/PerformPanel.tsx` leave Start eligibility independent of routing. Derive the stopped-state message from existing Check Set diagnostics in `src/perform/check-set.ts`. Recompute on show edits, never on each beat. Keep running transport notices higher priority.

| State | Proposed next action in the existing space |
|---|---|
| No scenes | Show one prominent Add scene button. A premature look click points to it locally. |
| Scene exists, cell empty | Show the selected scene and zone beside the library. Suggest choosing a look. |
| Clip has no destination | Show “Zone 1 needs a place” beside Start. Activate the existing zone picker from the message. |
| No shapes available | Offer “Draw a shape in Map”. Return to the same scene and zone. |
| Mapped, output closed | Show “Ready to rehearse” and retain the existing Open output action. |
| Running, output closed | Keep the queue visible. Use “Output closed” with the full explanation available on focus. |

Bring errors affecting occupied zones to the top of Check Set. Collapse unused-zone warnings into a count with details. Preserve deliberate unassigned zones and the protected ceiling. Do not silently route a clip.

In `shell/perform.css`, use the existing 924px grid minimum to decide when to start collapsed. Keep the right scene and controller Master column anchored while scrolling zones if the library reopens. Keep the grid, strips and zone headers on one horizontal offset. Avoid covering focused cells.

**Pass when** the exact [contradiction](checkset.jpg) is impossible. An empty set, unassigned clip, valid route, removed shape, closed output and disconnected controller each produce an accurate next action. Start remains available for rehearsal. At 960×640 the operator can launch and end a scene and reach Master and Blackout without horizontal scrolling. Verify with `scripts/verify-perform.mjs` and `scripts/verify-shell.mjs`.

### 4. Make output and control states consistent · P1 · Small

- Keep global Output, Blackout and projector status in their current order. Reserve the longer Blackout on width so its neighbours stay still. Use the existing projector source to distinguish “Mix · Output closed”, “Mix · Projecting” and “Mix · Blackout”. Label the central picture “Mix preview” when necessary. State what the wall does independently of what the operator can still see.
- Surface the active output’s actual guard state in a consistent position. Reuse the existing control and status sources. Distinguish off, enabled, actively limiting and failed where the engine supplies those states. Never infer a healthy guard from missing data. Verify with no output, switching workspaces and installation recovery.
- In `src/ui/MixPlay.tsx`, align the effect toggle with `rack/RailDevice.tsx` using a stable Mute name and pressed when muted, or retain the On name with the inverse boolean. Prefer Mute for consistency. Update accessible-name tests and CSS state selectors together.
- Replace the initial clock dashes with a compact idle label and a direct hint to Tap or type. Preserve the lazy engine in `shell/Clock.tsx`. Starting the microphone to populate a display would be a regression.

**Pass when** visible state, title, accessible name and pressed state agree through off → on → off, Undo and workspace changes. B still works outside typing, and Space after a pointer click never reactivates Blackout. No wrapping or hidden safety controls at minimum size.

## Release 2 · Make discovery and improvisation easier

### 5. One interaction pattern across the rack · Medium

Start in Create and Camera. In `src/ui/shell/rail.css` and `src/ui/rack/`, allocate a predictable numeric edit area at the row end. Keep horizontal dragging on the remaining row, click to type, fine adjustment and reset behavior. Do not overlap the edit hit area with an adjacent slider. For paired X/Y values, give each its own target.

Highlight the matching setting when a macro is focused or moved. Use one outline, leave unrelated controls in place and avoid auto-scrolling during a gesture. Name duplicate sections by purpose. Keep controls that can be played at zero legible. For two-axis pads show both axis names and values on focus or touch, with an accessible precise entry route. Test on bright white, dark and rapidly changing pictures.

**Pass when** every sampled value can be edited without changing its neighbour, keyboard focus stays visible, Escape restores the original value, and the effective hit region meets the product floor. Test the expanded preset badge edges before altering them. Run the rack, workspace, live and Play hand checks.

### 6. Make the path from making to playing visible · Medium

- **Create.** Give To Mix and Add to show short text labels where space allows. Keep the original single-click actions. At compact widths expose the same destination on focus. Retain the preview size and existing export path.
- **Camera.** Put source state beside the Camera strip even when closed. If tracking fails, make the failing input and recovery action local to it. Verify camera denial, lost device, video input and return to camera.
- **Map.** Shrink the empty rack. Keep one hint beside the stage. On shape selection show a line such as “Shape 1 · Grid · Unassigned”. Link to the current source and place controls. Restore the rack after pointer release, preserving stage coordinates and zoom.
- **Perform.** Keep auto-advance. Distinguish the cell just filled from the next target. When pointing at an occupied cell, show Replace in the library destination line. Leave the existing live editing restrictions intact.
- **Mix.** Use a thin selection outline, a persistent amount line for contribution and a filled momentary state for a held hit. Retain texture in the small pads but lower its contrast when idle. Keep the large instrument pad visually dominant. Label the full-settings expansion on focus. Do not add another mode.

**Pass when** a fresh-profile run can make a variation, recall the original, send it to Mix, preview the destination, cross, apply a momentary hit and recover without opening the guide. A second run should draw a shape, assign it, fill a scene and queue it using only visible actions. Compare completion time and wrong turns with the current build.

### 7. Prototype one creative improvement · Small experiment

Test a **momentary comparison** in Create using the existing stored variation state. While held, preview the stored version. On release, blur, cancellation or workspace change return to the working version. Keep it out of the live output path, undo history and autosave. If preview isolation cannot be guaranteed, defer it. Compare against existing Store and recall with three variations. Keep it only if the operator can explore and recover faster without surprise changes. Defer new automation, Repeat and controller remapping to their existing separate designs.

## Verification and release decision

1. **Record a baseline** on the same Mac and build settings. Run each task three times before and after, alternating build order. Log time, accidental loads, missed hits, scrolling, help lookups and actions required to recover. This is a single-operator comparison.
2. **Automate geometry and behavior.** Test 960×640, 1180×740, 1280×720, 1512×900 and 1920×1080, library open and folded, both themes, short and long names, empty and populated shows. Check actual neighbourhood hit tests, Tab order, focus after menus, keyboard-only use, contrast and reduced motion. Preserve fixtures and update selectors when text changes.
3. **Rehearse in the room.** With the real projector and MIDImix, check active output from every workspace, reconnect MIDI, pick up faders, lose and restore a camera, close and reopen output, switch back to Create during Mix, use Blackout and recover. Confirm the projected result independently of the laptop. Compare frame pacing under the same load using the existing Play pace and Perform soak checks.
4. **Decide with evidence.** Proposed thresholds are zero accidental visible replacements in ten randomized load prompts, zero invisible controls, ten correct answers to “what is on the wall and where will this load?” within two seconds each, no extra live actions and no regressions in output, recovery, guard behavior or frame pacing. Retain 0.17 as the show build until the checks pass.

**First change to commission** — Add the eight-effect drag regression fixture, then fix the grid and Add position in one reviewable change. This resolves the most disruptive defect without touching rendering, project formats or the mixing engine.
