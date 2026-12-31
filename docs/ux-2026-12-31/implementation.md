# Form & Field · UI branch review

The [audit](README.md) describes the old build. These captures show the implemented interface on the **ui/quiet-studio** branch, including the performance changes through `25f3b180`.

![Mix in Play with two decks and the library open](implemented-play.jpg)

## What to try

1. In Mix, watch the line above the library while crossing between decks. At either end it identifies the off-air deck. When both decks are visible it names the deck a click replaces. The same information is available on To Mix in Create. Dragging to a specific deck still overrides the automatic choice. Loading remains immediate.
2. Load Living Ink on Bloom. All eight effects have drag surfaces. Add moves into the header. Full chains use a third row when height allows and scroll within their deck when they need more space. Inactive thumbnails stay faint until the effect is approached or used.
3. In [Create](implemented-create.jpg) and [Camera](implemented-camera.jpg), focus an assigned dial to locate its visible controls. Direct number entry in the main rack has larger targets. Escape cancels a typed edit.
4. In [Map](implemented-map-drawn.jpg), the empty stage has more room. A selected shape shows its source and zone. In [Perform](implemented-perform-open.jpg), place a clip in an unrouted zone and click the message by Start show to pick a shape. Start remains available for rehearsal.
5. At small widths, Mix and Perform start with the library folded. L brings it back. Scroll the Perform grid horizontally and check that the launch column and Master stay together.
6. The [output readout](implemented-blackout.jpg) shows the source and guard switch with an output open. The status line keeps the projector frame rate. The guard switch describes the requested setting. It does not certify the image or the physical output.

## Verification

- Build with `npm run build`. Run `node scripts/verify-quiet-ui.mjs` to check all five workspaces, the simulated camera, the windowed test output, both themes, compact controls, loading, Undo, the place picker and queued launch. Captures go to `work/rack/quiet-ui`.
- The full unit run after integration passed 2,339 project tests and 180 Electron tests. The guard and layout checks were also rerun separately during final edits.
- Play hand interactions passed. The Play fit sweep covered 1280×720, 1440×820, 1512×900 and 1920×1080 during layout work. The new workflow additionally tests 960×640 and 1180×740. The existing Vite chunk-size warning remains.
- Keep the current show build until a physical projector, actual MIDImix, sound sync, VoiceOver and real-room recovery have been checked. Some long names still shorten in compact mode with the library open. The momentary comparison experiment in the [plan](plan.md) is deferred.
