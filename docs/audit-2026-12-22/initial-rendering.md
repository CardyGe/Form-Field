# rendering: notes

Scripts (real repo code, GPU calls stubbed): ../rendering/a.mts, fb.mts, morph.mts, links.mts. Run with `npx tsx` from the worktree.
No GPU, browser or app was used, so no frame times or pixels were measured.

## P2
1. Hidden Create preview keeps drawing while a clip is edited in Perform. App.tsx:785 (side) and :855 (main) share the `phase` ref.
   Main has playing=false in Perform, but Preview.tsx's loop draws whenever `phase.current !== lastPhase`, and the side preview moves it.
   Create's workspace stays laid out under the overlays (inert, not display:none), so the size is the full preview size. Both also prepare() on every edit.
   Fix: pass an `active` prop (mode === 'studio'); skip drawing when false. Traced.
2. Feedback layer whose settings change while playing (link, knob, drag): StudioRenderer.ts:2311-2316 + 2328. 60 Hz display, 30 fps loop:
   0.5 source draws/frame when still; 4.0 average, pattern 1,7,1,7, when a setting moves. The feedbackSource comment promises one step per frame for a drag and a background rebuild only while paused; README 275 says playback is exact.
   Fix: startSettle/advanceSettle only when not previewPlaying. Ran (fb.mts).
3. Feedback + tempo sync at 1 beat: StudioRenderer.ts:2317-2325, limits at 100/102. 128 bpm, 300-frame loop: distance > 8 on every frame,
   so history is cleared each frame: 6-frame trail, 7 draws/frame. 600-frame loop: same at 1 and 2 beats. Slower syncs keep the trail but cost
   5.3 (2 beats), 2.7 (4), 1.3 (8) draws/frame on the 300-frame loop. Also, with simulated input: detected beat with +-20 ms jitter steps back and wiped the trail 4x a minute;
   +-10 ms, follow and tap: 0. Fix: while playing, run at most the last few frames onto the existing history; do not clear. Ran (fb.mts).
4 (rated P3: how often the governor steps was not traced). Feedback trail wiped when the source size changes: `structure` includes width x height (2279). Sizes come from sourceSizeFor(..., governor scale)
   (compositor.ts:650, 775), so a quality step-down or a move to a larger/smaller shape clears it and costs 7 draws on that frame.
   Ran: 1920x1080 -> 1440x810 at frame 200 clears, 7 steps (links.mts). Governor/scene trigger traced. Fix: blit old history into the new targets.
5. Morphogen export too fast: exportEXR/PNG (2538-2558) prepare() every frame -> MorphogenRenderer.warm `steps === 0 ||` adds 1/60 s each time.
   4 s export contains 5.59 s (24 fps), 6.00 s (30), 8.02 s (60) of motion. Ran (morph.mts, fake engine).
   Same cause: each edit in Create re-prepares, with a pause per prepare, so the preview freezes during a slider drag. Traced only.
   Fix: skip the forced step for a layer whose engine has already stepped and is ready.
6. Kaleidoscope "layer below" over a plain Smoke Cloud: StudioRenderer.ts:1379-1387 `continue`s without hasBelow = true -> kaleidoscope gets 'empty'.
   Exports skip that path and are right. Fix: set hasBelow = true. Ran the mode functions (a.mts), traced the frame loop.
7. Effect raised from 0 on the wall: needsPrepare (playout.ts:219) false for sort, strata, glow, char, led, vhs, warp, liquid, split, jpeg, echo (ran).
   So compositor.ts ~728 swaps in place: no prepare(), so compileSort/compileStrata do not run, and no holdFirstDraw. First use compiles in the draw.
   printMix/tileAmount/charAmount/ledAmount/toonMix/crtAmount/vhsAmount/echo are MIDI Finish amounts (midimix.ts:19). That automatic finish pick needs the amount already > 0, but knobLayout also puts amounts resting at 0 on knobs (knobs2.mts).
   Links never reach needsPrepare: they apply at draw time (compositor.ts:778, withParams), so a link lifting an effect from 0 also compiles on its first beat.
   Stall length not measured. holdFirstDraw() alone is wrong: the gate only closes after a later prepare().
   Fix: compile the passes a link, animation or knob can raise in the background during prepare(); for an edit from 0, compile first, then swap.

## P3
8. Effects that touch 0 each beat free and rebuild targets: releaseTimeTargets 2411-2423. Simulated links at 128 bpm: duck (-0.5 from 0.3) 128/min,
   release 0 127/min, ordinary positive link with 200 ms release 0/min. ASCII also rebuilds its glyph atlas (distance fields 1-4 ms).
   Strata alone has a 5 s rest. Fix: same rest for the others. Links ran; release path traced.
9. needsPrepare stringifies whole layers, embedded images included: 6.4 ms per change with a 12 MB image. Ran.
10. Context restore on the wall: compositor.ts:1064 listener is registered before new StudioRenderer (1074), so prepare() starts before three.js and
   StudioRenderer reset. Morphogen / Living Ink warm-up is thrown away. Traced; the GL context already reads as restored, so prepare() does not reject and the slot is not torn down. Fix: register after, or defer one task.
11. `source` is a 4x MSAA half-float target with depth for every kind (191, 501). Arithmetic: ~400 MB at 4K, ~100 MB at 1080p. Fullscreen-shader kinds do not need it; geometry kinds (sculpture, relief, orbital, graphic) do. Arithmetic only, cost not measured.
12. compileAhead (910) links all 12 sort programs at once even with the gate on. Traced; not measured.
13. README.md:275 area says preview warms up 60 frames; PREVIEW_WARMUP is 6.

## Looked at and dropped
Feedback NaN sticking (colour sanitised each step; no alpha NaN source found in the shaders read); 16 evaluateLayer calls per frame (0.07 ms); Slit scan/Feedback ignoring live sound
(README says so); compileAsync hanging after restore; blend maths, premultiplied alpha and finish/display clamps by reading.
Not proven: previews unmounted without loseContext() may pile up contexts (limit 32, electron/main.cjs:26).

## Not checked
Shader bodies of signal, jpeg-blocks, tiles, warp, sort, print-screen, time-stats, colour-lens; Smoke Cloud and Ember fluid internals; Meridian context restore; GPU timings; pixels.
