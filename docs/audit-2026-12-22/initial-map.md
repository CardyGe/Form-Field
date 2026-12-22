# Map audit notes (agent: map)
Scripts: ../map/prove.mts (reducer, editor, marquee, limiter, timing), ../map/cross.mts (crosshair in a show), ../map/fade2.mts via run.mts (real MapCompositor.setShow on a fake GL).

## Findings
1. P2 Scene change during a running scene fade jumps. compositor.ts:324 and 352-361. RAN: A->B 5 s, C at 2.5 s: new fade starts from 100 % B (wall was half A, half B); brightness glide restarts from B's target 0 (wall about .5). Hide then show after 0.5 s of 5 s: glide restarts at alpha 0 (wall about .9), so the shape blinks to black. holdMix is used only for Perform blends/handover and draft swaps. Fix: holdMix for scene fades; start glide from the present glide value.
2. P2 Crosshair + yellow outline on the wall during a Perform show. useMap.ts:1046-1051, wall.ts:83,93. RAN: after performStart marks=null, crosshair and selectedId stay; a crosshair sent mid-show is accepted, marks refused. One-gesture corner grab makes this easy. Also not cleared on unmount when wallHeld (traced: useMap.ts:1061-1064 clears marks only).
3. P2 Double-click on the stage (add/remove point) goes to <main> not canvas. MapPanel.tsx:933 vs :535. TRACED + Chromium source/ship notice (135; app has 156). No launch allowed. No other way to add a point; Details has Remove only.
4. P2 Arrow nudge: 100 repeats erase the undo history. RAN (state.ts:30, MapPanel.tsx:697-698).
5. P2 Colour pickers (shape colour, tint, border) dispatch an edit per input event. MapDetails.tsx:152,210,226. Reducer half RAN: 100 tints erase history. React onChange on type=color = input event: known behaviour, not run in app.
6. P2 Make grid drops reactions silently: spread on loses shape.* links, spread off loses source.* too. Duplicate/Alt-drag/Mirror copies have none. RAN. editor.ts:292, 850; makeSeparate copies them (:742).
7. P3 list: Ctrl-press opens menu; multi-selection cannot narrow; chosen point dropped on body click; marquee full containment (RAN) and ignores Solo; hidden-shape videos decode (compositor.ts:573); two drags of one stage corner = one undo step (RAN); tint/placement/soft edge/colour<->grid jump in a scene fade; stale wall picture race.

## Not findings
Always-on wall limiter: deliberate (wall-brightness-notes, meridian-rulings). RAN: 4 Hz full-wall strobe -> gain .09; .015 ms a frame. Nothing on the operator screen names it (stats.wallLimiter is unused in src/ui).
Cost: 48 shapes/24 instruments/10 scenes: applyEdit .18 ms, toWire+accept .10 ms. The edit maths is not what makes dragging heavy.

## Feel spec
Phase 1 and 6 built. 2, 3, 4, 5 not built (4: Tab cycles points only; 5: Shift-add and Cmd-A exist).
8. P3 Delete with a corner chosen removes the whole shape (MapPanel.tsx:675) while arrows act on the corner. "Delete deletes shape" is the documented key from 17 Nov, but the 1 Dec one-gesture grab now chooses a corner on any click near one. Traced.
9. Wall preview at most 5 a second (MapOutput.tsx:14,169): outline outruns the picture while dragging. Spec Phase 2, unbuilt.
Limits by design: wall canvas always 1920x1080, letterboxed or upscaled.

## Corrections after checking
- Crosshair: MapOutput.tsx:64 passes options with no Perform gate; compositor.ts:1176-1179 draws the overlay whenever not blacked out. Stands. Perform's own screen clears it on mount, so the trigger is a corner pressed in Map during a show.
- Grid/duplicate: mapActions.ts dispatches only, no re-adding and no note (the note exists only for Make separate). Stands.
- DROPPED: placement/soft edge jumping in a scene fade (documented: "Placement and edges change at once"); Ctrl-press menu (depends on where contextmenu goes after capture, not checkable without a browser); wall picture race (guess); Delete with a corner chosen (documented key, feel note only).
- Double-click: no releasePointerCapture in MapPanel; .map-handles has pointer-events none; MapPanel.tsx:641 is the only insertPoint dispatcher.
