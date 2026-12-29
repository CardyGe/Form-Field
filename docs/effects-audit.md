# Effects audit, 22 December 2026

All 25 Finish effects, in every mode, on four sources: `node scripts/effect-bench.mjs` writes a contact sheet for each to
`work/effect-bench` and the milliseconds each adds. Close other apps that draw before trusting the times.

| Effect | Change |
| --- | --- |
| Liquid | The current is baked once a frame into a small texture and followed from there. Chaos has softer creases. |
| Luma Warp | Driven by a softened copy of the picture, so fine detail melts and no longer shreds. |
| Mosaic | Edges are worked out once per pixel; pixels inside a face take one sample. Same picture. |
| Pixel sort, Across | Above 1080 lines it moves whole pixels of a 1080-line frame (2x2 blocks at 4K). |
| Characters | New Brightness control lifts dark characters. Projects that already use Characters open at 1, their old look. |
| LED wall, Stripes | Bright colours keep their hue. |
| Databend | Fold and Corrupt keep black black. Echo, Comb and Stutter reflect at the frame's edge and do not smear it. |
| Dropout | An event drops fewer bands, and Noise is darker. |
| Feedback | A jump in the preview draws 6 earlier frames, not up to 60; the paused settle still finishes the exact trail. |
| Starting looks | Clearer: Colour split, JPEG damage, Pixel sort. Calmer: Glow, Dropout. |

A project keeps its own saved settings. Projects using Luma Warp, Liquid Chaos, LED Stripes, Databend or Dropout look
slightly different from before, because the effect itself changed.

# Finish library, 24 December 2026

| Effect | Change |
| --- | --- |
| Neon trails | New, in Light: edges as glowing lines with hairs combed along a current. |
| Point cloud | New, in Depth: the picture as up to 220,000 dots on a sheet, a ball or a tunnel. |
| VHS | Rebuilt: smooth wobble, tears, ringing and comet dropouts. |
| Databend | Comb rings; new Slip; row height. |
| Dropout | Uneven, part-width bands; Shift, Smear and Swap colours fills. |
| JPEG damage | Rows that lose their place. |
| CRT, LED wall, Characters | Glow. CRT phosphors; Characters weight, cell light and six more sets. |
| Tiles | Hexagons, Facets, Glass blocks, Sequins; shine. A quarter of the edge samples above 1440 lines. |
| Warp, Liquid | Twirl, Lenses, Zigzag, Panels, Ribbed glass; Whirlpools, Melt, Marbled. |
| Polar, Mirror | Endless tunnel; tiles and triangles. |
| Colour split, Gradient map | Twist and Bands, Edges keeps its light; nine more palettes and Repeat. |
| Print screen, Pixel sort | Engraved waves, five more retro palettes; uneven runs. |
| Starting looks | An added effect opens on its own look unless its settings were already changed. |

Projects using VHS, Databend Comb, Split Edges or Tiles look different from before; the rest draw as they did.

## Graphic Patterns, 24 December 2026

- Graphic Patterns took 3 of the 32 finishes: its source is one repeating tile, not the frame. With a finish on, `patternFrameFragment` now lays the tile into the frame first, so it takes all 32. With none on, nothing changes.
- Laid out against plain, eight patterns differ by at most 1/255. The seven finishes tried close the loop exactly in any frame order. It costs 0.1 ms at 1080 lines and 0.8 ms at 4K.
- The ready-made Finish looks are now judged by what each uses. Meridian, Morphogen and Feedback Glitch used to refuse all of them; now they refuse only echoes, glow or time they cannot take.
- Known: a look with glow in it (all the Strata looks) is still refused by an instrument with its own glow. Add the Strata effect instead.

# Ten more effects, 25 December 2026

| Effect | What it does |
| --- | --- |
| Labyrinth | In Surface: grows a living maze out of the picture, like coral or a fingerprint. |
| Chrome | In Surface: chrome, gold, oil film, holographic foil or black glass, reflecting a room that turns. |
| Rain on glass | In Surface: drops that hold the picture upside down, run, and wipe the mist. |
| Cut-up | In Surface: panels of close-ups, miniatures and flipped colours that change a whole number of times per loop. |
| Tracker | In Surface: boxes, numbers and lines on the brightest places. |
| Blocks | In Depth: the picture as a field of towers, pins or balls under a swinging camera. |
| Electric | In Light: lightning that bends round the shapes in the picture and strikes a whole number of times per loop. |
| Bokeh | In Light: bright places open into discs, hexagons, triangles, stars or hearts. |
| Shatter | In Warp: glass that breaks on every hit and pulls back together. |
| Punch | In Warp: zoom, shake, roll and motion blur on every hit. At 0 hits it follows a sound link alone. |
| Polar | New mode, Endless picture: the picture inside itself for ever, straight or in a spiral. |

- Rules and names: `src/rendering/extras.ts`. Settings: `src/core/extra-finishing.ts`. One file each in `src/rendering/extras/`.
- Each draws from the picture and the loop phase alone, so loops close and any frame can be drawn first.
- `node scripts/verify-extras.mjs` draws every look of every one on three instruments.
- Known: none can use Tile Edges. Text by Tracker is numbers only.

# Prism dome, 28 December 2026

In Light; it works after Rain on glass in the usual order. Shells of glass burst from a point, drag the picture outward, split its light and leave it clean behind them. Glass: molten, cut or lens rings. On top: oil film, shimmer and a lit rim. Five domes per loop by default, one every two seconds of a ten-second loop. At 0 domes per loop one stands still, and a sound link on Size pushes it.

29 December: Hold, Hold at, Build up, Speed up, Drops per loop, Wander, and glass In turn. All rest at values that leave a saved project as it was. The timing is `domesAt` in `src/rendering/extras.ts`: each dome's pace is settled at its birth, and never more than four are on their way.

# Effect pack, 28 December 2026

Thirty effects, 374 settings, a new group Lens; the app now has 73. The README lists what each does.

- Same rules as the ten of 25 December: one file each in `src/rendering/extras/`, drawn from the picture and the loop phase alone. Unchanged at 0, close to it at 1%, closed loops, any frame first, 4K like 1080.
- Glitch, Circuit bend and Bad signal jump on purpose, so `verify-extras` skips its test for jumps on them.
- Room made for them: 40 KB of effects in Camera and 64 KB for a settings message to the projector. Both were sized for 43 effects.
- Left out: a strobe (unsafe for some people), stutter (needs earlier frames of the source), and slit scan, halftone, hologram and Droste, which the app has in some form.
- Cost at opening settings, amount full, from two runs with other apps drawing, so rough: at 1080 the dearest are Oil paint (7 to 11 ms a frame), Sparks (4 to 8), Fur and Smoke (3 to 6). At 4K: Underwater (13 to 24), Fur (10 to 17), Sparks (9 to 17), Oil paint (7 to 12), Solid and Liquid glass (6 to 12). Sparks with everything up takes 13 at 1080 and 22 at 4K. To be timed again on an idle Mac.
- Over Camera: `node scripts/verify-live.mjs --only=effects` puts every one on a live feed and on Shadows.

## Second pass, 29 December 2026

All 100 examples were drawn on six pictures, from a lone figure to one that is bright from edge to edge. Fixed:

- **Halo lines, Sparks, Smoke, Extrude:** they work from the bright places, so on a picture that is bright all over they covered everything or did nothing. `Level` in `base.ts` now finds where such a picture splits into light and dark.
- **Rave glasses:** rebuilt as scattered lamps, each with its own rainbow rays.
- **Extrude:** no speckle on the sides. **Fly-through:** solid sheets that shade the ones behind. **Blur:** no steps along the streaks.
- **Burn, Fur:** no visible grid. **Reflection:** *Rings* is now many drops, not one. **Scan:** the slice no longer lights a flat background all at once.
- **Silk, Solid, Glitch:** black stays black, so a projector shows no grey sheet.
- About thirty examples retuned. Three changed name: Fan Vault, Mink and Van Gogh.
- **Sparks** with Tail at 0 were drawn at an eighth of their light. They now shine in full, and all sparks stay bright for longer.
- Cost against the first version, timed in turn on a busy Mac: Fur and Extrude up to a quarter more, the rest of the retouched ones within a few milliseconds.
