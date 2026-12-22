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
