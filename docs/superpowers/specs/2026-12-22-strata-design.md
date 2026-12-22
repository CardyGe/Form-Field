# Strata: design

Date: 2026-12-22. Status: **draft, waiting for Greg's approval. Nothing is built in the app.**

"Strata" is a working name. Evidence tags: [M] measured on the clips or read in the code, [P] shown by the throwaway prototype, [S] outside source, [I] my judgement.

## 1. Intent

Greg shared five 6 s clips (720x960, 30 fps) of heads and shoulders drawn in glowing lines that spill far past the body. He asked for a plan to have this in Form & Field three ways:

1. played live ("alive instrument"), which I read as a look in Live, driven by the camera and by sound;
2. as an effect on the instruments he already has;
3. as its own instrument that generates the picture.

The clips are inspiration, not target. No look recreates one of them.

## 2. What the effect is

**One mechanism makes all five clips.** Pick a line across the picture (the pivot). Walk away from it along straight rays, adding up brightness as you go. Draw a contour line each time the total passes another step.

    total(point) = sum of (brightness above black + a small constant) along the ray, from the pivot
    drawn        = only once the ray has met something bright since the pivot
    line         = wherever  total x density - time  is a whole number
    colour       = palette( total x colour spread - slower time )

That explains everything visible:

| Seen in the clips | Why |
|---|---|
| Dense lines on bright skin, wide gaps in shadow | Bright areas add up faster |
| The face still reads although no edge is drawn | Lines bend where brightness changes |
| Lines run on past the head as columns, a cone or a veil | Past the body only the small constant is added, so the total is nearly held along the ray. In clips 1 and 4 that constant is enough to keep lines repeating; in clip 5 they run straight |
| Nothing beside the body | Those rays never met anything bright |
| A calm flat line at the chin or collar, mirrored lines each side | The pivot: the total is zero there and grows both ways |

Measurements:

- **The hidden total, recovered from clip 1.** Its hue follows the total, so it can be unwrapped along a column. At x = 510 it is 0 at the pivot (y = 600), 0.9 turns at y = 520, 1.7 at y = 480, then only 1.94 by y = 0. Steep on the body, nearly flat past it: a running sum, held. [M]
- **It grows both ways from the pivot.** Above it the lines move up 8 px a frame, below it down 1 px a frame. [M]
- **Two clocks.** Lines pass a point at about 2.0, 2.7, 2.2 and 3.7 per second in clips 1 to 4 (clip 5 is mixed, 0.5 to 1.3). Colour in clip 1 turns at about 0.13 per second, everywhere at once. [M]
- **The body is still.** All motion comes from the two clocks. Overall brightness stays within about 8% within each clip. [M]
- **Clips do not loop.** First and last frames differ. [M]

Per clip:

| Clip | Rays | Pivot | Colour | Particular to it |
|---|---|---|---|---|
| 1 Rainbow, head cut to columns | Parallel, vertical | Eye line | Full spectrum over the total | Filled bands behind the lines |
| 2 Violet profile | Tilted | Diagonal, across the cheek | Violet, pink, cyan pulse | Wide dark middle, dense rim |
| 3 Violet, head back | Fan | Jaw | Violet to pink | Sparse dots drifting off the head |
| 4 Amber shoulders | Fan, opening upward | Collar | Amber | Lines keep repeating far up the cone |
| 5 Blue, facing | Fan, falling, mirrored | Crown | Blue, white sparks | Straight veil lines, dotted face |

Ray direction for clips 2, 3 and 5 is read by eye, not solved. The dotted texture looks like lines finer than a pixel, drawn without smoothing [I].

**Prototype check [P].** `strata-proto/prototype.html` applies only the rule above to a made-up figure and two made-up fields. The figure sits on a fully opaque, slightly noisy dark background, and the area beside it still stays empty. It reproduces the columns, the cone, the flat pivot and the mirrored flow. See `strata-proto/stills.png`.

## 3. Goals

1. One engine, reached three ways: Finish effect, generator instrument, Live look.
2. Striking with one switch: turning it on over any bright-on-dark layer looks finished.
3. Playable: every main control visibly changes the picture at once, and sound can push it.
4. Clean at projector size: no crawling or moire where lines get finer than a pixel.
5. Loops close exactly and exports match the preview, for the effect and the generator.

## 4. Non-goals

- Recreating a clip, or a preset named after one.
- Curved rays, several pivots, or lines that follow a face.
- Finding faces or hands.
- Exporting Live.
- Endless playback for the generator (Loop first, as Fluted Glass did).

## 5. Anti-goals

- Reading as "contour filter": thin grey lines on a dim photo.
- Lines that race across the wall when a knob is touched.
- Camera noise making the far lines jitter.
- A panel of twenty sliders.

## 6. Approaches

| | A. One shared pass, three ways in (recommended) | B. Loop along the ray in every pixel | C. Three separate builds |
|---|---|---|---|
| How | Sum along rays once in a few GPU passes, then draw lines | Each pixel walks its own ray | Effect, generator and Live each own a version |
| Cost at 1080 | 1.8 ms in the prototype [P] | Hundreds of reads a pixel, or visible stepping | As A, three times the code |
| Moving the pivot | Free: one subtraction | Free | Free |
| Risk | Needs 32-bit float buffers, already used by Pixel sort [M] | Slow at 4K | Looks drift apart, bugs fixed three times |

**A.** B only suits small pictures. C buys nothing: only the source of the brightness differs.

## 7. The engine

New `src/rendering/strata.ts`: rules, shaders, and one `StrataPass` class used by both StudioRenderer and Live.

**Passes**

1. **Lay out.** Resample the source into a buffer where each row is one ray. Store two values: brightness above Black level plus Carry, and "met". Both times step length in frame heights, so 720p, 1080p and 4K give the same lines.
2. **Sum.** Each pass adds 8 samples, 8 times further apart than the last. 4 passes cover 4096 samples. This is the recursive doubling idea used for summed-area tables [S], widened from 2 to 8.
3. **Draw.** Past the pivot, a pixel is drawn only when "met" has built up over a minimum length, so one noisy pixel cannot light a whole column. "Met" comes from brightness times alpha, not from alpha alone, because images, camera frames and many instruments are opaque [P]. At each pixel read the total, subtract the total at the pivot, then draw line, fill and colour.

Reuse the ray layout maths from Pixel sort (`sortAcross`, `sortPolar`) for Across and Rays. Rings is left out because a ring has no outward direction. One limit to fix: `sortPolar` spreads at most 2048 rays over the full circle [M]. With the centre outside the frame only a slice is visible, so Strata must spread its rays over that slice, or the far lines turn coarse.

**Input.** Use Pixel sort's brightness (unpremultiplied colour, encoded as the display would), clamped to 0..1. That clamp is what the precision figures below rely on.

**Output alpha.** Lines reach into places where the layer is transparent. Strata writes its own premultiplied colour and alpha for lines and fill, then mixes with the plain layer by the Strata amount. Otherwise the best part of the effect would vanish over another layer.

**Precision.** Totals stay under about 2 and the prototype multiplies by up to 210. Half float would be off by about a fifth of a line there; 32-bit float is off by far less than a hundredth. So: RG32F for the sum, exact reads with hand-written blending, no reliance on float filtering.

**Clean lines [S].** Three rules from Ben Golus's grid shader:

- take the slope from the unwrapped total, never after `fract`;
- never draw thinner than a pixel, dim instead;
- between half a line and one line per pixel, blend to the average colour.

At body edges the total jumps, so the slope is huge and the third rule hides the seam by itself.

**Light.** Each line carries a short soft falloff, from the distance already worked out in the draw pass, so one switch gives lit lines, not thin ones. The wide halo stays with the existing Glow effect; the looks turn it on. The Strata switch must not touch the Glow setting, or turning Strata off would remove a glow Greg had set.

**Safe by construction.** Stateless in Studio: seek, export and GPU recovery need nothing new.

## 8. Way in 1: Finish effect

In the **Warp** group beside Pixel sort, on every layer Pixel sort supports.

**Order:** source, Feedback or Time displacement, Warp, **Strata**, Colour and Lens, Pixel sort, tiles, Signal, Glow. So Mirror and Warp shape the lines, and Colour split and Gradient map colour them. Feedback comes before it, so echoes are drawn as lines; the lines themselves do not leave trails.

| Control | Range (default) | What it does |
|---|---|---|
| Strata | 0..1 (0) | Mix with the plain layer. 0 is off |
| Shape | Across, Rays | Parallel lines or a fan |
| Angle | -180..180 (90) | Direction, Across only |
| Centre X, Y | -1..1 (0, -0.5) | Where the fan starts, Rays only. May sit outside the frame |
| Pivot | -1..1 (0) | Slides the calm line along the rays. Across: from one frame edge to the other. Rays: from the centre to the far corner, so the whole slider works in both |
| Density | 0..1 (.5) | Lines per unit of brightness, even steps by ratio |
| Line width | .5..6 px at 1080 (1.5) | |
| Fill | 0..1 (.15) | Colour between the lines |
| Carry | 0..1 (.2) | 0: lines run straight past the body. Up: they keep repeating outward |
| Black level | 0..1 (.03) | Brightness below this adds nothing |
| Colour spread | 0..8 (2) | Palette turns across the picture |
| Flow per loop | -120..120, whole (20) | Lines passing a point per loop |
| Colour flow per loop | -8..8, whole (1) | |
| Push | 0..4 lines (0) | Moves all lines outward. Made for sound |
| Dots | 0..1 (0) | Lets the finest lines break into sparkle |

Colours come from the layer's palette. Images have no palette of their own to speak of, so the builder checks what they carry and falls back to a ready gradient.

**Sound.** Flow is a whole number so loops close, which means it can't be linked. **Push** exists for that: a kick shoves the lines out and they settle back. Line width, Fill and Carry are also good targets. Density can be linked, but far lines move furthest, so no ready-made link uses it.

## 9. Way in 2: the generator

New instrument kind `strata`. It draws a moving brightness picture, and the same pass runs on it, always on. Its panel shows the controls above without the mix, plus:

| Control | Choices or range | |
|---|---|---|
| Form | Dunes, Bodies, Figure | Folded noise; drifting lit forms; an abstract turning head and shoulders |
| Form scale, Detail | | |
| Light angle | | Moves where lines bunch |
| Drift | 0..1 | How far the form travels in a loop. Closed orbits, so the loop closes |

The shared Finish entry is hidden on this kind so Strata can't be applied twice. Six looks, each with its own palette, spread over the three forms.

**Figure** is the one closest to the clips. It gives a body without a camera. It is a made-up form, not a scan or a likeness.

## 10. Way in 3: the Live look

New `src/live/Strata.ts`, following `Kaleidoscope.ts` (keeps the last camera frame) and `Signal.ts` (cuts people out before anything else).

- **Source:** camera or video, with the background removed by default. The room adds nothing to the total, so lines hold cleanly past the person.
- **Movement:** added brightness where the tracker sees motion. Wave an arm and lines bunch along it, and everything further along those rays shifts. This is what makes it feel alive.
- **Steady:** the camera picture is slightly blurred and averaged over a few frames before summing, because noise adds up along a ray. Default about 120 ms, adjustable. It runs after background removal, because a flickering mask edge shifts whole rays too. No automatic levels: they would make the whole wall pump.
- **Biggest risk in the plan.** Far lines are the sum of everything before them. With 60 lines built up, a 5% change in camera exposure moves the outermost by 3 lines. Movement is therefore capped in lines and in how fast it can change, and stage 3 starts by testing noise, exposure steps and mask flicker before any controls are built.
- **Flow** is in lines per second and is accumulated, so changing speed never jumps the picture. Clear and mirror changes reset the averaged picture.
- **Links:** Push on the bass, Line width on the beat, using Live's existing link system.
- **Controls:** Shape, Angle, Centre, Pivot, Density, Line width, Fill, Carry, Colour spread, Flow, Colour flow, Push, Movement, Steady, Remove background, palette.

Live has no Finish chain, so this look draws a small glow of its own. The builder should reuse `bloom.ts` if it lifts out cleanly.

## 11. Comfort and safety

At a fixed point, a line passes Flow times a second. The clips run at 2 to 3.7.

- **Studio:** effective Flow is capped by loop length using the edge rates Prism Rings already uses: Gentle 3 a second, Show 8 (default), Open no cap. Rounded to whole lines, so loops close. The panel says when it is limiting.
- **Live:** same three tiers, applied to the rate.
- **Not covered by the cap:** fast Push, a turning Density, moving people or a moving source. All can move lines faster. The wall's existing flash limiter stays the last guard in Map.
- No tier is a compliance claim.

## 12. Performance

Prototype on this M5 Pro in Electron, **Dunes with Rays only**, including its source and glow, median of 7 runs of 30 frames [P]. Across, Figure and the cost inside the app are untimed. The line falloff was added after these runs.

| Frame | Ray buffer | Time |
|---|---|---|
| 1920x1080 | 2048 x 1920 | 1.8 ms |
| 1920x1080 | 1024 x 1200 | 1.3 ms |
| 3840x2160 | 4096 x 3840 | 7.7 ms |
| 3840x2160 | 2048 x 2160 | 5.2 ms |

Targets: the effect adds at most 4 ms at 1080 and 12 ms at 4K. If 4K misses, halve the ray buffer in preview only. These are prototype numbers; the app must be timed again. Figure is likely the most costly form.

## 13. Files

**Engine and effect:** new `src/rendering/strata.ts`, `src/ui/StrataSection.tsx`, `tests/strata.test.ts`, `scripts/verify-strata.mjs`, a Finish thumbnail. Changed: `core/finishing.ts`, `core/project.ts` (visibility, randomise rules), `core/tile-edges.ts` (blocks Tile Edges), `rendering/StudioRenderer.ts` (one call after Warp, targets, release, context loss), `ui/finish-rack.ts`, `ui/FinishControls.tsx`, `ui/finish-thumbs.ts`, `scripts/make-finish-thumbs.mjs`, and the tests that count Finish effects.

**Generator:** the files the last kind (`fluted`) touches: `core/instruments.ts`, `core/project.ts`, `core/canvas-interaction.ts`, `core/default-pins.ts` (from `npm run measure:pins`), `map/knob-layout.ts`, `rendering/instrument-shaders.ts`, `ui/LayerControls.tsx`, `ui/kindArt.ts` and thumbnail, `electron/export-manager.cjs` and its test, the instrument and UI check scripts, the bench.

**Live:** new `live/Strata.ts`. Changed: `live/settings.ts` (including `usesPeople()`, or the person mask is never requested), `live/Stage.ts`, `live/LiveRenderer.ts`, `live/modulate.ts`, `ui/LiveLookControls.tsx`, `ui/LivePanel.tsx`, `tests/live.test.ts`.

## 14. Tests

- The GPU sum matches a plain CPU sum on a known picture, both shapes.
- 720p, 1080p and 4K put lines in the same places.
- First frame equals loop end, for the effect and each form.
- Strata 0 leaves the picture bit-identical.
- Over another layer, a transparent source keeps its lines past the body.
- An opaque dark background with noise stays empty at the default Carry.
- Nothing past the pivot on an all-black layer; no NaN at the fan's centre.
- Finer-than-a-pixel lines settle to an even tone, with Dots at 0.
- Flow cap at each tier and at 1 s, 10 s and 60 s loops.
- Live: a still camera with noise keeps far lines still; Clear, mirror change and a lost camera recover.

## 15. Stages

Each ends with something to look at, and waits for Greg.

1. **Engine and Finish effect.** On/off, all controls, about six combinations over existing instruments and an image, shown as moving pictures. Only the sum, loop and off-state tests here.
2. **Generator.** Three forms, six looks, thumbnail, registration.
3. **Live look.** Steadiness test first, then camera, Movement, Steady, sound links. Tried on a real person in a real room.
4. **Proof.** Timing at 1080 and 4K, Map on tilted shapes, tiers against the wall limiter, long run, docs.

Build in its own worktree and branch `strata` from `main` (9a5c82a at the time of writing). Merging needs Greg's say-so.

## 16. My calls, for Greg to check

- The name Strata (a surface preset is already called Neon Strata, so the name may want changing), and "alive" meaning the Live section.
- Effect first, because the other two depend on it.
- The Figure form is included.
- Background removal on by default in Live.
- Feedback stays before Strata, so lines leave no trails in version 1.
- Dots off by default.
- Default ranges in section 8, to be tuned by eye.

## 17. Sources

- [Ben Golus, Pristine Major Minor Grid shader](https://gist.github.com/bgolus/3a561077c86b5bfead0d6cc521097bae): the line rules. I read the shader; his article blocked automated reading.
- [Nehab and others, GPU-Efficient Recursive Filtering and Summed-Area Tables](https://www.hhoppe.com/recursive.pdf): prefix sums by recursive doubling in pixel shader passes, crediting Hensley and others, 2005.
- [Houdini Prefix Sum node](https://www.sidefx.com/ja/docs/houdini/nodes/cop/prefixsum.html): the same running sum exists as an image node there. Seen in search results only.
- I found no published write-up of this exact look. The mechanism in section 2 comes from measuring the clips.
