# Finish library: audit, improve, add (branch finish-library, from main 5fc0923)

Greg, 23 Dec: audit the ported effects, make each the best it can be, expand them, then add a few more. Not pushed; merge and install need Greg's say.

## Compatibility
Settings found in Greg's saved projects and shows (must stay pixel identical): Pixel sort Across 180/90 deg and Rings (runs 400 to 2048),
Flat colour, Split Linear and Waves, Warp Waves, Mirror Kaleidoscope, Databend Echo, Liquid Vortex, CRT Slot mask; and the print and gradient presets.
VHS, Dropout, JPEG, LED, Characters, Tiles, Polar: in no saved project, so they may change in place.
Choice lists only grow at the end. New settings default to the old look. A finish's opening look (`start`) applies only when it is added with all its settings at default.

## Status
| Effect | Verdict | Change | Done |
| --- | --- | --- | --- |
| Colour split | Edges loses light and tints thin lines | gate at the read end; Twist, Bands | yes |
| VHS | noise jitter chews lines to dots | smooth wobble, tears, ringing, comet dropouts | yes |
| Pixel sort | seams where long runs restart together | uneven run lengths (new setting, default off) | yes |
| Databend | Comb = Echo; Corrupt grey | resonant Comb; Row height | yes |
| LED wall | dark | Glow spill | yes |
| Characters | dark | Weight, cell light, more sets | yes |
| Tiles | three alike | Hexagons, Triangles, Glass | yes |
| CRT | dark | Halation, Phosphor tint | yes |
| Print | few palettes, no engraving shapes | Rings, Waves, more retro palettes | yes |
| Dropout | even bars | uneven, part-width, Shift fill | yes |
| JPEG | only blocks | stream slips with colour casts | yes |
| Gradient map | look one-colour | more palettes, Repeat | yes |
| Liquid | alike | Whirlpools, Creases, Melt | yes |
| Warp | alike | Twirl, Bulge, Steps, Ribbed glass | yes |
| Mirror | 4 modes | Tiles, Triangles | yes |
| Polar | 2 modes | Tunnel | yes |
| Feedback | opening look washes out | start look | yes |
| New | | Neon trails; Point cloud | yes; Slats not built |

Skipped: own words in Characters (layer settings hold numbers only), Paint, the Cell engine (dropped by Greg).

## Checks (24 Dec)
- 317 presets, finish looks and Contours colours draw as in main; Greg's saved settings too. Changed on purpose: VHS, Databend Comb, Split Edges, Tiles shading.
- Every control changes the picture. Every finish and new mode closes its loop exactly and draws the same in any frame order.
- Added cost at 4K, timed with another copy of the app running: Neon trails 8 to 9 ms, Point cloud 3 to 6 (earlier, on a quiet machine: 4 and 1 to 2). Tiles 2 to 5 (was 6 to 10: 2 x 2 samples above 1440 lines).
- Point cloud settings are called `points...`: `cloudSize` belongs to Smoke Cloud. A test now refuses any such clash.
- Contours' Spectrum stays colour 10; new palettes come after it.
- Failing in main as well: verify-signal-path jpeg-glitch (seam), verify-colour-time stats-memory.
