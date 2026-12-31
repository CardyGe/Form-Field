# Form & Field · UI and UX audit

[View the implemented branch and screenshots](implementation.md)

31 December 2026 · 0.17.0 development build 1245 · `ffdcf57b` · [Delivery plan](plan.md)

**Keep the instrument. Make the result of the next gesture obvious.** The strongest moment is opening Mix with two moving looks already playing. You can see both sources, hear the timing in your head and take the fader across immediately. The weakest moment is loading another look halfway through that blend. The library promises a free deck, both decks are visible, and one changes under your hand. On a laptop the same click can also make the effect controls disappear.

The first release should tackle three problems in order. Keep controls playable as the set grows. Show what a click will change. Tell the truth about what can reach the wall. A new visual theme would leave all three problems intact.

![Play with its two decks, central mix and picture controls](5-1512.jpg)

## How I checked it

I built the checked-out renderer into an isolated directory, used the project's Electron harness with clean profiles, muted audio, simulated media devices and reduced motion, and inspected the React, CSS and state logic. All five workspaces were captured at 1512×900, 1180×740 and 960×640, the declared minimum window dimensions used here as a content viewport. I also tested specific workflows at 1280×720. These are CSS pixel viewports, not physical monitor measurements.

I switched workspaces by keyboard, drew a rectangle, tried a library look before choosing a cell, added a scene and clip, checked the set, assigned a shape, started Perform and queued a scene. In Mix I switched Play/Edit, hid and reopened the library, crossed with Space, toggled B, opened command search, set the fader to exactly 50% through the test harness, clicked a look and undid it. I repeated the failing layout after three seconds and tested a CSS hypothesis in memory.

No physical projector, controller, live crowd, real camera, audio sync, real-time frame benchmark or user study. The scene remained marked NEXT in the observed closed-output interval. Successful projection and launch timing remain unverified. Observations below describe this build. Proposed improvements and rehearsal targets are judgments, not measured user preferences.

## What already works

- **The visual hierarchy has a clear centre.** Large moving previews, warm dark panels, restrained borders and consistent workspace positions let the artwork carry the colour. Cyan and amber identify the decks, while the white centre identifies the mix. Keep these functional exceptions to the accent rule.
- **The instrument rewards exploration.** The small pads, momentary hits, larger two-axis surfaces, reset gestures and full parameter editor offer different degrees of commitment. Undo restored the previous deck in the midpoint test. Keep the distinction between performing a gesture and editing a look.
- **The shared shell earns its space.** Blackout remained visible at every sampled size, including a running show. Output level, workspace keys and command search are dependable landmarks. Pointer clicks in the toolbar deliberately release focus so Space can still perform. Preserve keyboard focus for Tab users.
- **Several hard interactions already have good answers.** Map draws directly on the stage. Perform advances to the next cell after a fill. The grid and physical strips line up. Queued scenes get a word and a dashed outline. Check Set explains an actual routing error in plain language. Use more of these patterns.

## Four findings that change the release order

### 1 · An eighth effect can remove every small drag surface on a deck

Open Play at 1280×720. Deck 1 starts with seven effects plus Add. Load Living Ink on that deck. Its Tidal Pigment · Loop preset brings Flat colour into the carried effects. The eight effects plus Add now occupy nine cells. Compare deck 1 with deck 2 below.

![Eight effect names and hits remain on deck 1 but all eight picture pads have vanished](loaded.jpg)

[Before loading](laptop.jpg) · [Temporary sizing experiment](proof.jpg) · [Minimum window](5-960.jpg)

| Viewport | Width of a deck 1 pad | Height with seven effects | Height with eight |
|---|---:|---:|---:|
| 1512×900 | 64 | 84 | 15 |
| 1280×720 | 53 | 41 | 0 |
| 1180×740 | 45 | 41 | 0 |
| 960×640 | 12 | 41 | 0 |

Rounded CSS pixels from the small `.pl-lift` targets. The 960-wide failure has a second cause. Even with seven effects, four columns share what remains of a 168px deck after EQ and level.

**Cause.** In `src/ui/MixPanel.tsx`, Add follows the effects. In `src/ui/shell/mix.css`, two flexible rows compete with a third automatic row allocated half the grid. At 720 high the rows become 45.75, 45.75 and 93.5px. Fixed headers, gaps and hold buttons consume the first two rows. The drag surface can shrink to zero. Changing all rows to equal automatic tracks with a floor restored 53×41px targets, but pushed Add below the fold. That experiment confirms the cause and shows why a CSS-only tweak is incomplete.

### 2 · A library click can replace a visible source

At 50% Blend, with both levels up and deck 1 selected, a single click replaced Bloom with Tidal Pigment · Loop. Amber and the fader remained unchanged. The preview changed immediately. Undo worked, after the picture had changed.

`src/mix/mix.ts` deliberately picks the edited side when both decks contribute or both are silent. `src/mix/session.ts` uses deck 1 as the fallback when the master is selected. The tooltip in `src/ui/shell/Library.tsx` only describes a free deck. The contribution bars explain the current picture, but leave the next load implicit. This is a communication defect with live consequences. Preserve one-click loading and explicit drag targeting. Show the actual destination and whether it contributes **before** the click.

### 3 · Perform advertises readiness when no clip can reach the wall

![Ready beside Start show while Check Set reports that Zone 1 will never show](checkset.jpg)

I drew Shape 1, switched to Perform and clicked Living Ink before adding a scene. Nothing loaded. The explanation appeared in the far bottom-right and mentioned a shape or dragging even though there was no cell yet. After Add Scene and a second click the clip loaded, selection advanced to Zone 2, Start show lit up and the line said Ready. Zone 1 still had no place. Check Set correctly reported the problem.

`PerformPanel.tsx` uses the presence of any clip to decide both whether Start is allowed and whether to say Ready. `src/perform/check-set.ts` knows about routing. These answer different questions. Keep rehearsal available. Use the existing diagnostics to explain the next useful action, without forcing the operator through a checklist. Group warnings for unused zones behind the actual problem.

### 4 · At minimum width Perform scrolls the launch controls out of view

![Running with the library open, the scene and controller master columns are off to the right](running-small.jpg)

[Same running show with library collapsed](running-fit.jpg)

The 924px minimum grid sits next to a roughly 252px browser. Horizontal scrolling is deliberate in `shell/perform.css` and preserves alignment. At 960px, the scene launch column, controller Master and part of zone 8 start offscreen. The global Output and Blackout remain visible. Collapsing the library restores the entire controller. Use that existing layout as the compact starting point and keep launch controls anchored if the library is reopened.

## Workspace critique

| Surface | Keep | Friction and specific improvement |
|---|---|---|
| [Create](1-1512.jpg) | Immediate animated result, thumbnails, eight assigned knobs, Vary and direct manipulation | Acid Tide has two adjacent Colour headings, tiny number fields and a prominent Vary action while To Mix is an icon. Name the groups Palette and Colour adjustment if their contents match. Show a short text destination for sends. Give exact entry a reliable target. Keep Vary, Store and recall close together. |
| [Camera](2-1180.jpg) | Live picture dominates. Camera and look controls share the familiar rack. | Movement, stroke and brush parameters appear twice without an obvious relationship. Selecting a macro should outline its matching setting. Keep source and tracking health readable when the Camera strip folds. Replace ambiguous Clear with a verb naming what clears after verifying its scope. |
| [Map empty](3-960.jpg) / [with shape](shape.jpg) | Direct drawing, shortcut letters, handles and immediate shape feedback | The empty rack repeats the drawing tools while the small stage loses height. Start with a shallow empty rack and one on-stage hint. Expand on selection without moving a shape under an active pointer. Show the selected shape, source and assigned zone together. |
| Perform | Grid aligned to the controller, auto-advance, NEXT, Check Set | Empty state asks for a clip before there is a scene. Place the action at the gap. After adding a scene, identify the target cell. After filling an unrouted zone, expose its existing place picker. Keep the controller stable throughout. |
| [Mix Play](5-1512.jpg) / [Edit](edit.jpg) | Three previews, different decks, picture pads, detailed editor | Many miniature pictures compete at once. An inactive effect can look disabled even though it can be played. Keep names and actionable controls legible. Dim only the inactive image. Distinguish selected, contributing and momentarily held with different shapes and words. |
| [Shared output](black.jpg) | Red Blackout, persistent Output fader, local preview | In the closed-output test, Blackout on coexisted with No projector and a coloured centre Output preview. Identify the centre as the mix preview and explicitly label the wall state. Do not infer projected pixels from a preview. Keep guard status discoverable when switching workspaces. |

## Control quality and accessibility

A geometry scan counted enabled buttons, inputs, selects, links, textareas and explicit button/slider roles whose centre hit themselves or a descendant at 1512×900. It excludes transparent inputs and some custom controls. It measures element boxes, **not** every effective hit area.

| Initial view | Sampled | Under 28px on either axis | Under 24px |
|---|---:|---:|---:|
| Create | 125 | 48 | 41 |
| Camera | 88 | 18 | 17 |
| Map | 60 | 12 | 10 |
| Perform | 112 | 15 | 13 |
| Mix Play | 130 | 29 | 11 |

Prioritize by real risk. All 14 small deck hits were 24px high. Create included 29 numeric inputs only 16px high, some 11px wide. Library preset badges measure 20px high but already extend their hit area upwards by 8px through a pseudo-element. A blanket size rule would waste space and could steal a neighbouring click. Test edges and adjacent actions. Zero-height controls are absent from the centre-hit count, which is why the separate pad test matters.

One confirmed semantic inversion needs its own fix. The Play rack exposed “Feedback on” pressed true while its title said “Bring it in”. `MixPlay.tsx` binds pressed to the effect being out. The regular rack uses a Mute label with muted state. Choose one convention and test both directions. The two-axis pads already handle arrow keys. Expose both values to assistive technology and give precise non-drag access where practical. Test with VoiceOver.

Use [PRODUCT.md](../../PRODUCT.md) as the local bar for 28px effective targets, 11px minimum type, 4.5:1 text and 3:1 control edges. Measure inactive yet playable controls over bright and dark imagery, keyboard focus and both themes. No full contrast or WCAG conformance claim is made here.

## Research that informed the decisions

Awards establish relevant precedents. The interaction recommendations come from documented workflows and the observed failures.

| Reference | Relevant evidence | Decision for Form & Field |
|---|---|---|
| **djay**, [Apple Design Award winner](https://apps.apple.com/us/story/id1451552194) | [Mac video decks](https://help.algoriddim.com/user-manual/djay-pro-mac/getting-started/videos) show each source and the central mix, with separate external output. | Keep the existing three-picture layout. Label the mix separately from the wall and show which deck will receive a load. |
| **PIXERA**, [2019 PIPA Production Technology of the Year](https://pixera.one/en/company/awards/) | [Workspace tabs](https://pixera.one/en/software/features/gui-tabs) separate layout, mapping and compositing work. The award is for production technology. | Retain task-specific workspaces. Carry object identity and routing across the Map to Perform handoff. |
| **Resolume** | [Clip browser](https://resolume.com/support/clips) offers preview before use. [Composition monitoring](https://resolume.com/support/composition) can show content even when faded down. | Preserve useful previews under blackout. Explain their relationship to the wall. Let the operator inspect a destination without triggering it. |
| **MadMapper** | Its [interface guide, pp. 9–10](https://madmapper.com/files/01-Introduction%20to%20the%20User%20Interface.pdf#page=9) separates source selection from output placement. | Name the source and destination beside the selected shape. Avoid permanently splitting a small stage. |
| **Ableton Live** | [Session View](https://www.ableton.com/en/manual/session-view/) separates clip selection from launch and keeps essential controls in narrowed tracks. | Protect launch and status before secondary labels. Keep selected, queued and playing visually distinct. |
| **W3C** | [Target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) gives a 24 CSS pixel baseline with exceptions. [Dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) covers single-pointer alternatives. [Toggle guidance](https://www.w3.org/WAI/ARIA/apg/patterns/button/) connects a stable label to the pressed state. | Verify effective targets, offer a click or typed path for precise settings, and test the announced state against the visible result. |

[Continue to the implementation and rehearsal plan →](plan.md)
