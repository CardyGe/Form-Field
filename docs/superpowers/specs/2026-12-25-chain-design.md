# Chain: the whole look in one row

Status: **revised after research, waiting for Greg's OK.** Nothing in the app has changed.
Mockup: `work/ui-directions/chain4.html`. Research notes: `work/ui-research/` (fourteen files).

## 1. Why

Greg: the app "works but… maybe a bit clunky". They chose Chain and asked for it to be "professional and fun", easy to use, with everything working and nothing clashing.

A look is a sequence: instrument, then effects, then layer. Today it is split over tabs in a narrow side panel, effects are only names, and nothing shows what each one does.

**Goal:** see the whole look at once, see what each step does, and never have to hunt for a control.

**Not goals:** a node graph, new file formats, more effects, decoration.

**It has failed if** a control goes missing, a performance action gains a click, an old file opens differently, the projector drops frames, or something moves on the wall that Greg didn't mean to change.

## 2. What the research changed

Six researchers read outside sources; two checked the app and the first plan. The first plan did not survive unchanged.

| Finding | Strength | What changed |
|---|---|---|
| Opening a card moved others by up to 516 px and changed their controls. [Fixed layouts beat menus and ribbons](https://hci.cs.umanitoba.ca/publications/details/improving-command-selection-with-commandmaps) for practised users | Measured in our mockup; study read as a summary | **Fixed row, fixed settings panel. Opening a step moves nothing** |
| Performers want to [see a change before the audience does](https://discourse.vidvox.net/t/high-level-preview-question/2561), and [consoles mark preview clearly](https://help.malighting.com/grandMA3/2.5/HTML/preview.html) | Strong for practice | Perform shows a **Draft** picture above the **wall** picture |
| [Hidden modes cause mistakes](https://billbuxton.com/ModeErrors.html); held ones cause fewer | Good, from text editing | Looking at an earlier step works only **while you hold** |
| [Making alternatives side by side helps](https://hci.stanford.edu/publications/2010/parallel-prototyping/ParallelPrototyping2010-submitted.pdf) | Medium, small effects | **Vary shows six pictures** to choose from |
| Creative professionals rate [reliability highest](https://www.research.autodesk.com/app/uploads/2023/03/PractitionerPerspectiveonCreativitySupportToolAdoption.pdf_rec1M5F2JyGussvwP.pdf) | Medium, survey of 105 | Fun comes from speed and trust, not badges or bouncing |
| [Hands stay on hardware](https://novationmusic.com/articles/bob-jaroc-visual-alchemist-/) during a set | Strong, several performers | Mixer stays the default; eight levels stay on screen in both tabs |
| [Every drag needs another way](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) | Standard | Click any number to type it |
| Orange marked 33 controls in Perform, so nothing stood out | Counted in our mockup | Orange only for effect amounts and the main button |

**What nobody has proven:** no source tests a picture on every step in a VJ tool. It is our bet, and stage 1 tests it. Most studies are of other fields, small, or both.

## 3. Approaches

1. **Fixed row plus fixed settings panel (recommended).** Every step keeps its place and its amount. Settings always appear in the same spot. All 28 Feedback settings fit at 1280 px. Cost: only one step's detailed settings show at a time.
2. **Cards that open and close** (the previous version). More settings on closed cards with short chains, but everything moves, and only six settings were visible with ten effects at 1280 px.
3. **Full cards that scroll sideways.** Closest to Ableton; users of [Bitwig complain](https://www.kvraudio.com/forum/viewtopic.php?p=9064178) about exactly that scrolling.

## 4. The design

**How the rack is used (added after the second use audit; mockup `work/ui-directions/chain7.html`)**

- **Order:** drag a device by its name. It lifts and follows the pointer, the others slide aside. Pausing first still works. Esc puts it back. Option + left/right does the same from the keyboard. Colour-type effects that must run first stay first.
- **Browse:** resting on a library tile shows that effect on the on-screen picture, with a "Preview" tag. Never on the projector, and off while a show is running, as today. Tiles never move: a used one is marked "on" and a click opens its device. Search text and scroll are kept.
- **Add:** click (0%, amount ready for the arrow keys), drag right on the tile to fade in, or drag the tile to a place in the rack.
- **Swap:** the arrows on a device turn the library into "Swap ...". Each click tries another effect in the same place at the same amount. Done or Esc ends it.
- **Undo / redo** cover add, remove, swap, order, sliders, Vary and Reset; one drag is one step.
- **Mute, solo, delete** are on every effect, folded or open: M and S at the top, × at the foot of a folded strip and top right of an open one, away from M and S. Keys on a focused device: M, S, Delete. They replace the coloured on/off dot.
- Mute keeps the fader level. Solo shows the look with only that effect; one at a time, press again to end. The picture says "Solo: ..." while it is on (on screen only). Deleting the soloed effect ends solo. Solo is not saved with the show.
- **Opening a folded strip** folds the ones used longest ago, right-hand side first. The opened device always stays under the pointer. Folded strips show their amount.
- A redraw in the middle of a drag or preview must not cancel it.

**Macros (asked for by Greg; replaces the A-D dials in the dock bar)**

- First box in the rack: eight dials **for the selected device**, in its colour, numbered 1-8. Every instrument, every effect and the layer has a ready-made set of its most valuable settings. The set changes the moment something else is selected.
- **Ready-made sets:** instruments use today's `DEFAULT_PINS` (measured), topped up to eight from their main settings. Effects are chosen by hand in `work/ui-directions/dials.js`: amount always on dial 1, then the strongest settings. No menus and no "per loop" counts, which jump. In the build, measure the effects as `measure:pins` does for instruments and correct the list.
- **Selecting:** pressing anywhere on a device selects it (white outline), including touching one of its sliders. Its name folds it only when it is already selected.
- **MIDImix:** top row of knobs plays the eight dials; middle row the selected device's next eight settings; bottom row the amounts of the first eight effects in the rack, always, so each can be faded without selecting it. Today row 1 is the look's pins and rows 2-3 its other settings, and only in Map and Perform; this adds Create.
- **Bank left/right** step to the previous/next device in Create and Map. In Perform they already change scene, so there it is Solo held + Bank; check that this is free.
- **MIDImix button** in the top bar shows all 24 knobs over the picture and follows the selection. It replaces the Shift+Cmd+M overlay and keeps its shortcut.
- **Picking up a knob:** after a change of selection the knob rarely matches the setting. The first touch moves nothing; after that the setting moves in proportion and meets the knob at either end. No dead knob and no jump. Try it on the real MIDImix against today's "waiting" pickup.
- **Changing a set:** Map turns the library into that dial's list and outlines every setting. One dial can move several, also on other devices, each with its own From and To; Reverse swaps them. Mapping changes no value. A setting is on one dial of a set at most.
- A changed set belongs to that instrument or effect everywhere in the show, so the knobs stay where the hand expects them. Snapshots A-D, Store and Random work on the selected device's set.
- **Old files:** a look's own pins stay as that look's set (one setting per dial). Pins 9-16 go on the middle row. Snapshots and hand-pinned knobs (`knobPins`) carry over; hand-pinned knobs win. Files: `macros.ts`, `default-pins.ts`, `knob-layout.ts`, `knob-pins.ts`, `midi-follow-store.ts`, `MidiOverlay.tsx`.
- Folds to a strip; folds by itself while a device is opened wide (hidden below 1300 px).

**Library sizes:** Pictures, Small, List. List fits every effect, grouped, with no scrolling at 1512 x 860; resting on a name still previews it. The choice is remembered.

> **Newest direction, 25 December: a rack of vertical devices, like Ableton. Waiting for Greg's OK.** It replaces "The row" and the full-width settings panel below; the rest still holds. Mockup: `work/ui-directions/chain6.html`.
> - Each step is one vertical device: name, amount, display, a few main settings. Devices stand side by side, so several are open at once.
> - Click a name to fold it into a 46 px strip with its switch and a vertical amount fader. Click again to open.
> - **+number** opens a device sideways to show the rest of its settings, with Main and All. One at a time.
> - The rack never scrolls. When there is no room, the layer folds first, then the effect used longest ago, and the instrument last.
> - Devices without their own display show the picture at that step.
> - Cost: opening a device moves its neighbours. The fixed row was chosen to avoid that; Greg prefers the Ableton way. Nothing folds or moves during a drag.
> - Checked at 1280, 1512 and 1920 px: all 34 instruments and 42 effects, every setting reachable. The picture takes about 31% of a 1512 x 860 window.

### The row
- Steps: source, effects in order, layer. Each has a picture, name, switch and amount.
- All steps have the same width. It depends only on how many there are, never on which is open. Row height is fixed.
- **Click** a step: its settings. **Hold** its picture: see the look up to there. **Drag** it: move it. Letting go always brings back the full picture.
- **Hold to compare** shows the look without effects. Neither hold ever reaches the projector.
- The layer step's picture includes the layers underneath.
- Colour, Tone and Colour balance have no single amount, so they show only a switch.
- Below 1280 px wide, or beyond 12 steps, the row scrolls rather than shrinking further.

### The settings panel: it fits itself
Greg asked for more settings on screen, resizing to fit, with no extra scrolling.
- Settings share the panel's space in four sizes: Roomy, Normal, Compact, Dense. The panel uses the largest size that fits everything. Never below 24 px high or 11 px text.
- Width decides the columns. Height first stretches the rows, so most resizing keeps every setting in its place. Crossing into another size does rearrange columns: one to two times on average over a 230 px drag.
- **Drag the line above the row** for a taller panel (112 px up to half the window). Double-click resets it.
- Settings sit in named groups. Only when even Dense can't hold them all does a row of group buttons appear; lit ones are on screen. The panel never scrolls.
- Choices are menus with real names, not number sliders. Meridian's moves are buttons.

Why scale rather than scroll or reflow: in [a small controlled study](https://inria.hal.science/hal-02862475v1/file/spatial.pdf) (15 people, finding icons) scaling took 2.27 s, scrolling 2.96 s, reflowing 3.16 s. The nearest existing design is [Logic Pro for iPad](https://support.apple.com/guide/logicpro-ipad/lpip10a08756/ipados).

### Fewer settings
Greg: "I'm realistically not going to be using them all."
- 34 instruments show 1,195 settings today. The main panels show **711**.
- **Ten general settings** (Pattern scale, Field twist, Motion phase and similar) repeat on many instruments and are rarely varied by built-in looks. They move to the Layer step: 185 places in all.
- **Eleven instruments get Main and All.** Main has 24 settings, Meridian 19. All is one click away. The other 23 have no such button.
- What stays in Main: pinned dials, settings Greg has used in saved files, settings built-in looks vary, and those that change the picture most. Choices that define the look always stay.
- A tucked-away setting **joins Main by itself** if it has been changed, so nothing hidden can be shaping the picture unseen. The same must apply to one that is animated, follows sound, is locked, or is on a MIDI dial.
- **Nothing is deleted.** Old files open the same. Deleting any setting for good would be a separate decision.
- The lists are in `work/ui-directions/chain/trim.json`. They are a starting point, made by a rule and partly corrected by hand; Meridian's was picked by hand. Greg can correct them.

### Each device has its own design (proposed, waiting for Greg)
Greg: "literally like a vst or synth… each its own identity", with EQ-style controls where they help. Mockup: `work/ui-directions/chain5.html`.
- Every device keeps the same frame: name on the left, its display, then the self-fitting settings. The display, colour and tint are its own.
- The display is a control, not decoration: each dot drives settings that already exist. Its numbers sit underneath, and can be dragged, typed or changed with the arrow keys.
- The same rules everywhere: pressing never jumps, Shift is finer, Esc puts it back.
- EQ style suits Tone, Glow, Key, Pixel sort's range, Luma Warp's threshold, and sound response.
- Drawn so far: six instruments and six effects. The other 28 instruments and 36 effects keep the plain panel until theirs is made, so it can be done in batches.
- "All" shows the plain list without the display.
- Cost: the panel is taller (190 px, was 168), so the picture takes 28% of a 1512 x 860 window with settings open, against about 34% today.
- This replaces "one orange accent" for devices. Orange stays for the main buttons.
- In the app, displays must use real data: brightness from the step picture, sound from the live input, and the same formulas as the effects. The mockup's Tone curve and Meridian spectrum are illustrations.
- Displays redraw only when something changes or, for live sound, at a low rate, and never ahead of the projector.

### Every setting
- A setting is: name, number, line. The number is never covered. Click it to type. Settings that go both ways fill from the middle. Choices are menus, not lines.
- Pressing never jumps. Shift is ten times finer and doesn't jump when pressed mid-drag. Esc during a drag puts the old value back. Double-click resets.
- **Animate** and **Follow sound** sit beside the number and appear on hover or focus. A moving setting keeps its icon showing, with a small moving tick. Blue helps, but the icon carries the meaning.
- Their editors open in the settings panel's place, with Back, so they never cover the picture.

### Adding effects
- One clear "+ Effect" button opens the library's Effects tab. No separate picker.
- Effect pictures show **your own look** with that effect, as today's hover preview does. New effects go after the open step, at 0%. Dragging to a place, drag-to-fade and favourites stay.

### Fun that is also useful
1. **Vary shows six.** Real variations of your look, plus Now. Click to see one large; Keep, More like this, or Cancel.
2. **Your look on every effect tile.** You browse what your picture could become.
3. **The ripple.** Move an early amount and every later picture changes.
4. **Trail** (later): recent states as pictures. Going back never throws later ones away.
5. **Steady, quick movement.** Steps slide 180 ms when reordered, can be interrupted, and are instant with reduced motion. No bounce, glow, sounds or rewards.

### Dark and light
- A switch for Create, Camera and Map. **Perform is always dark, and so is every screen while a show runs:** the first light mockup's green live marks measured 1.20:1, almost invisible.
- The picture always sits on near-black. Light panels get their own darker orange and green.
- States always have a word or shape as well as a colour.

### Step pictures
- Drawn by the one existing spare renderer, after the projector's work. A steady 30 frames a second is better than an uneven 60.
- The main picture answers at once; step pictures may lag up to 200 ms. A late one keeps its last picture and dims after a second.
- If the projector misses a frame, small pictures stop and resume after a clean second. During a show, only the draft being edited is drawn.
- Dropout and similar effects use a moment when they are active. Feedback, Time and Datamosh get a run-up. Anything that can't be true to the look is marked "sample".

## 5. The screens

**Create.** Library, picture, chain. Layer tabs, time and the A–D dials share one bar, so the picture keeps its height.

**Map.** The same dock for the chosen shape; the last step is the shape. When a look is shared, "Change all 2 shapes with this look" is always visible.

**Camera.** One fixed setup panel: Source, Tracking, People, the look, Output. Nothing opens or closes.

**Perform.**
- **Mixer** is the default tab. The eight levels also sit in the zone headings, so they stay visible and usable with Chain open.
- **Edit** on a clip (button on hover, or right-click as today) opens it in Chain. That clip stays open whatever is launched, and launching stays one click.
- The draft picture is labelled "Draft, not on the wall". It starts at the first change, not on opening.
- Apply, Discard, and one-step **Put back** after an Apply. No pop-up questions. Switching tab, clip or scene never applies or loses a draft; the Chain tab shows "draft".
- Apply changes only what the draft changed, so it can't undo newer live dial moves.
- **Send All** shows on both tabs whenever it is needed.

## 6. Clashes to fix

Found in today's code. The first six matter most on stage and come before the redesign, because the new layout would inherit them.

| Clash | Fix |
|---|---|
| Holding Shift for fine control also presses Solo, so **Burst becomes Stop** and Next becomes Back | Shift doesn't act as Solo while a control is held |
| Opening a playing look locks its live dials and knobs | The draft starts at the first change |
| ⌘Z and the Undo button undo different things in Perform | Draft undo beside Apply; the top button says what it will undo |
| Output guard is two switches: on in Camera leaves the wall off | One switch, saying what it covers; no system pop-up in Perform |
| The library makes new pictures during a show, competing with the projector | Use saved pictures while a show runs |
| Map's shortcuts stop working after using a slider | Only text boxes block shortcuts |
| A shared look follows different rules for the knob, Vary, Palette and Speed | "Change all" decides everywhere |
| Clicking Create's picture randomises it, and then Space does too | Space is always Play. Click-to-vary stays off while holding a step |
| Choosing a preset of the same instrument also resets effects and animation | Change the instrument only; effects stay |
| One Escape closes the MIDI overlay and drops the shape selection | It closes only the top thing |
| Camera has no undo | Add a small history |
| Solo, Scene and Master each mean several things | Top fader stays "Output", mixer keeps "Master"; Perform's key becomes "Shift" on screen |
| New shortcuts would collide (1–4, D) | Keep ⌘1–4; add no bare letters |
| A projector button on every screen, but leaving a screen can close its output | Decide which screen owns the output before moving the button |

**Who wins when several things move one setting:** a hand on a control wins while it is held. The code's present order is listed in `work/ui-research/7-clashes.md`; stage 0 turns it into tests before anything changes.

**MIDImix:** no change to the approved knob layout in this build. A lock and a "real knob position" mark are good later ideas, to be tried on the real mixer.

## 7. Where every control goes

Nothing is removed. This list was found incomplete by the audit, so **the first job of each stage is to rebuild its part from the code**. A stage is not done until every row is ticked in the real app.

### Create
| Today | New home |
|---|---|
| Shape tab, instrument settings, palette, starting looks, image choice | Source step: Main, or All |
| General settings: Pattern scale, Field twist, Motion phase and similar | Layer step |
| Meridian: engine, style, seeds, morph, moves, music, lock groups | Source step, group menu |
| Meridian installation and autopilot | Source step, "Installation" group |
| Motion tab: parameter, range, keyframes | Animate panel, from any setting; the source step's menu lists all active motion |
| Sound links list | Same menu, "Moving" list |
| Smoke, tunnel and highlight sound input | Source step, "Sound" group |
| Effect switch, amount, settings | Effect steps |
| Solo, Vary, Reset, Copy, Remove, move (⌥ and arrows) | Card menu; Vary and Remove also on the open card |
| Copy all, Paste, Usual order, Remove all | Chain menu in the dock bar |
| All effects off | Stays a real switch in the chain menu; "Without effects" only changes your view |
| Transform, Mask, Opacity, Blending | Layer step |
| Surface and lighting | Source step, "Surface" group |
| Background, Exact colour, Tile edges | Export panel, plus project menu |
| Layers list: order, hide, rename, delete, randomise | Layer tabs and their menu |
| Add to show, show-look edit bar | Dock bar, beside the layer tabs |
| Duplicate layer, solo a layer | Layer tab menu |
| Duration, canvas size, transparency checker, Reset framing, Return to start | Timeline controls and project menu |
| Pins, Store dials, typed values | Right-click a setting; Store beside A–D; click the number |
| Instruments, Presets, Finishes, favourites | Library, same names as today |
| Meridian search and locks | Stay on its settings panel, always visible; moves, seeds and morph on its first page |
| Macros, Snapshots, Randomise, Undo random | Main page of the source step, A–D in the dock bar, Vary beside the timeline |
| Vary settings, timeline, tiled view, focus mode | Timeline row |
| New, Open, Save, Export, recoverable jobs | File menu on the project name; Export stays a button |
| Undo, Redo, ⌘K search | Top bar, unchanged keys |

### Map
| Today | New home |
|---|---|
| Drawing tools, Snap, Marks on wall, Zoom, Fit | Bar above the wall |
| Room photo, Stage area | "Stage" menu in that bar |
| Projector picker, Open/Close output, Freeze, Test grid | Projector button in the top bar, on every screen |
| Scenes, fade, auto-advance, scene name | Scene tabs above the wall and their menu |
| Shapes list: lock, hide, solo, rename, groups | Right-hand list, unchanged |
| Shape tab: placement, border, run, tint, grid, soft edge, video | Shape step, with parts Place / Border / Colour / Grid / Video |
| Look tab | Source and effect steps |
| Sound tab, reactions, triggers | "Sound" part of the shape step; the show-wide strip stays under the scenes |
| Share with, Change all, Make separate | Dock bar, beside the look's name, always visible while a look is shared |
| MIDImix controls | Shape step menu |
| Open, Save as, Undo, Redo | Top bar and file menu |
| Identify, Stage corners, position fields | Stage menu; shape step |
| Flip, Mirror copy, Follow outline, Blocker, Stagger, Chase, tempo loop | Shape step |
| Palette, Speed, Vary for a shape | Source step |
| Several shapes selected, none selected, Live card | Own state of the dock; to be drawn in stage 3 |

### Camera
| Today | New home |
|---|---|
| Camera, video file, Mirror, Reverse, wall corners, Find the wall | Source step; corners are dragged on the picture |
| Sensitivity, noise floor, Show tracking, Interaction area | Tracking card; the area is drawn on the picture |
| Show people, empty room, Ignore still objects | People card |
| Look settings, reactions, colours, Hold frame memory | Look card, using today's group names |
| Output quality, Output guard | Output card and top bar |
| Sound & MIDI | Top bar, the same panel as elsewhere |
| Clear, Try the camera again | Dock bar |
| Projector picker, Open/Close output | Projector button |
| Gap, Reset corners | Source |
| Installation, Morphogen MIDImix panel | Look |

### Perform
| Today | New home |
|---|---|
| Clip grid, scenes, + Scene, clip menu | Unchanged |
| Library | Stays, folded by default as a strip on the left (not drawn in the mockup) |
| Launch timing, Follow, Rehearse, Check Set, Import Map scenes | Bar above the grid (not drawn in the mockup) |
| Mixer strips, Send All, Bank, Solo, Master | Mixer tab |
| Live dials | Beside Master, at every window width |
| Side editor with Apply and Discard | Chain tab, with Apply and Discard in the dock bar |
| Start and End show, with its question | Unchanged |
| Next line, warnings, FROZEN and TEST GRID flags | Under the wall picture; flags stay above everything |
| Zone place menu | Zone heading |
| Shared-zone warning on a draft | Beside Apply: "Changes zones 2, 3" |
| Tap, BPM, Resync, MIDI map overlay, shortcut sheet, status line | Unchanged, on every screen |

## 8. Build stages

Own branch and worktree. A View menu item returns to today's layout until the end. Merging and installing wait for Greg.

**0. Stage safety.** The first six clashes above, each with a test. Useful whatever happens to the redesign. Files: `perform-commands.ts`, `MacroBar.tsx`, `useMap.ts`, `useLive.ts`, `PerformPanel.tsx`, `Library.tsx`, `map/keys.ts`.

**1. Step pictures, go or stop.** A throwaway test in the real app, with a projector window open and a show running.
- Go if the projector's frame timing is unchanged, twelve pictures refresh within 200 ms, and Feedback, Time, Datamosh, Dropout, CRT and JPEG damage look right small.
- If not: refresh one at a time when idle. If that still costs frames: library pictures, and only the held step is drawn.

**2. Create.** Includes the self-fitting panel and the Main and All lists, kept in one file so they are easy to change. First version Greg can use. Move each effect's settings out of `FinishControls.tsx` so old and new share them; `finish-rack.ts` and `effect-order.ts` stay. New row, settings panel, own-look effect tiles, six-way Vary, dark/light switch. Changed: `App.tsx`, `MacroBar.tsx`, `EffectLibrary.tsx`, `useWorkspace.ts`, `theme.ts`. Perform keeps its present side editor until stage 5.
Checks: `verify-shell`, `verify-workspace-ui`, `verify-ui`, new chain check.

**3. Map.** `MapEffectTab.tsx`, `MapDetails.tsx`, `MapPanel.tsx`. Sound links stay in the show. Checks: `verify-map`, plus one shared-look test.

**4. Camera.** `LivePanel.tsx`, `LiveLookControls.tsx`, layout and undo. Checks: `verify-live-ui`, `verify-live`.

**5. Perform.** `PerformPanel.tsx`, `PerformGrid.tsx`, `ControllerSurface.tsx`, `LiveDials.tsx`. Checks: `verify-perform`, `verify-midi-follow`, the long soak run, then a real projector and MIDImix by hand.

**6. Trail and Save chain**, if still wanted. Save chain only if it is clearly different from Finishes. Then remove the old layout when Greg says so.

Each stage ends with a filled, running show photographed at 1280, 1512 and 1920; clicks counted before and after; its control list ticked; all tests passing. Controls keep their accessible names. Each stage is its own commit, and no stage changes the project file format.

## 9. Risks

| Risk | Answer |
|---|---|
| Step pictures cost projector frames | Stage 1 decides first |
| Small pictures hide fine damage such as JPEG | Hold shows it large; the switch shows the final picture without it |
| The draft change touches show behaviour | Its own test in a running show, stage 0 |
| Two pictures in Perform are confused | Different label bars and words, and the wall one never moves |
| A control goes missing | Lists rebuilt from code per stage |
| Drawing 42 effect tiles is slow | Only visible tiles, when idle, never during a show |

## 10. Greg's choices (25 December)
1. Dark and light panels, both, as a switch. *My addition: Perform stays dark.*
2. Orange accent.
3. The Chain tab may cover the on-screen mixer. *My addition: the eight levels stay visible.*

4. The L shape stays; more settings on screen, fitting themselves, no unnecessary scrolling.
5. Reduce instruments with too many settings.

**Still needed:** OK for the plan, including the Main and All lists.

## 11. What has and hasn't been tested
The mockup was checked at 1280, 1512 and 1920 px. All 34 instruments and 42 effects, at several panel heights: 264 layouts per width, nothing cut off, overlapping, shortened or unreachable. At the normal height every Main panel and every effect fits on one page. All fits on one page for 3 of 11 instruments at 1280, 7 at 1512, 10 at 1920; the rest use group buttons. Another 66 behaviour checks pass at each width.
The picture takes about 31% of a 1512×860 window with settings open and 56% folded; today it is about 34%. That is the price of the extra settings.
Its pictures are real, drawn by the app's renderer, but ready-made: moving a slider there mostly doesn't redraw them.
**Not tested:** the real app, a running show, a projector, a MIDImix. The clashes were found by reading code, and I re-checked only some of them.
