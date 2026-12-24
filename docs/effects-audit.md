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
