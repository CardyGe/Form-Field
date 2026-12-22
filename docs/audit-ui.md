# UI audit — 22 December 2026

Scope: the existing Form & Field shell, with 960px as the minimum window width. No new features, dialogs, or show-engine changes in the layout commit. PRODUCT.md was read from the checkout: the supplied scratchpad copy did not exist. The supplied scratchpad findings/ui.md was available.

## Fixed

| Finding | Change |
| --- | --- |
| U1: conflicting guard labels, invisible output degradation | Reviewed and cherry-picked `3706c1f` as `7111738`. The status line explicitly names Meridian's flash guard; output telemetry reports limiting, reduced quality and dropped frames. This existing commit includes the associated renderer telemetry and tests. |
| U2: green indicator beside Output guard off | Map and Camera use a neutral dot when off; enabled styling stays distinct. Guard behavior is unchanged. |
| U3: clipped workspace tabs | Tabs retain their width. At narrower widths secondary clock beat decorations give way before workspace navigation. |
| U3: unreachable Map Pen | The segmented tools wrap within their available width. |
| U3: overlapping Perform controls and unreadable zone names | Grid and controller have a shared minimum usable width; their enclosing workspace scrolls horizontally. Knob names shorten in narrow strips. Zone numbers no longer occupy the full height beside the name. |
| U3: clipped scene number | Scene rows have at least 32px height. |
| U3: Camera preview squeezed by fixed side columns | Narrower side columns and stacked slider labels preserve at least a 220px stage. Look choices use a horizontal strip instead of a tall stack. |
| U3: Create layer chips truncated to one letter | Collapsed chips retain 140px each and scroll horizontally. |
| U4: blank projector thumbnail when no projector is open | Hide the inactive thumbnail; keep the explicit No projector label. |
| U5: cramped Map footer, 10px text | Add horizontal spacing and use 11px for Scenes and Show's trigger count. |
| U6: repeated Create interaction instructions | Keep the canvas description for assistive technology; visible hover instructions use the shared status line. Empty/hidden-layer and tiled-view instructions remain visible. |
| U7: small named targets | Dial-zone selectors, Pin/Unpin, shape Hide/Lock/Solo and project-name input have 28px target dimensions. Pin labels reserve space for the wider target. |
| U8: inconsistent Perform output/history controls | Open output uses the main action colour; Undo/Redo use the shared icons and retain their accessible names. |
| U9: cramped shape reaction mark | Reserve right padding in shape chips. |

## Refuted / clarified

- U1's apparently contradictory guard states describe different controls: Meridian's instrument guard and the optional Output guard. Giving them the same generic name was misleading. The supplied telemetry fix was retained, rather than changing guard behavior in this UI pass.
- The 960px requirement does not make eight hardware strips, scene controls, an open library and an inspector readable simultaneously without scrolling. Horizontal scrolling preserves strip/grid alignment and existing control order.

## Deferred and limitations

- Full contrast and 28px hit-area compliance across every inspector control is outside this focused pass. Many other compact controls still need a separate audit.
- Real projector output, physical MIDI, camera permission/capture and show-Mac rehearsal were not assessed by the layout check. Camera's black preview in the isolated profile is not proof of capture failure.
- Very long saved names and large populated shows still truncate names with ellipses. This pass verifies one added scene and the stock library; it does not claim exhaustive saved-show coverage.
- Shape-chip reaction marks and enlarged hover icons received CSS corrections but were not separately exercised with a populated reactive shape fixture.
- The initial geometry-check attempt counted the zone header as a scene; the check was corrected to count only scene rows, then passed with an added scene.

## Verification

- `npm run build`: passed (existing bundle-size advisory).
- Focused status-store, map-playout and live-reload-held tests: 18 passed.
- `node scripts/verify-layout.mjs`: 16 workspace/size combinations passed at 960 × 640, 960 × 982, 1180 × 982 and 1512 × 982. Checks cover unclipped tabs, reachable Pen, useful Camera stage width, non-overlapping controller controls, scene-row height and scroll access to Master. No page errors. Disposable profile; Electron closed in `finally`.
- Screenshots from the final populated-scene run: `work/layout-qs6D6c/`. Earlier screenshots were inspected for Camera, Map and Perform at 960px; that review caught touching knob labels, subsequently corrected.

- `node scripts/verify-shell.mjs`: all 63 checks passed, including Blackout, keyboard focus after toolbar clicks, projector open/close, library interactions, restart recovery and the 960 × 640 minimum-window check. Its isolated Electron instances closed.
