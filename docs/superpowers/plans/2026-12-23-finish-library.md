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
| Colour split | Edges loses light and tints thin lines | gate at the read end; Twist, Bands | |
| VHS | noise jitter chews lines to dots | smooth wobble, tears, ringing, comet dropouts | |
| Pixel sort | seams where long runs restart together | uneven run lengths (new setting, default off) | |
| Databend | Comb = Echo; Corrupt grey | resonant Comb; Row height | |
| LED wall | dark | Glow spill | |
| Characters | dark | Weight, cell light, more sets | |
| Tiles | three alike | Hexagons, Triangles, Glass | |
| CRT | dark | Halation, Phosphor tint | |
| Print | few palettes, no engraving shapes | Rings, Waves, more retro palettes | |
| Dropout | even bars | uneven, part-width, Shift fill | |
| JPEG | only blocks | stream slips with colour casts | |
| Gradient map | look one-colour | more palettes, Repeat | |
| Liquid | alike | Whirlpools, Creases, Melt | |
| Warp | alike | Twirl, Bulge, Steps, Ribbed glass | |
| Mirror | 4 modes | Tiles, Triangles | |
| Polar | 2 modes | Tunnel | |
| Feedback | opening look washes out | start look | |
| New | | Neon trails; Point cloud; Slats only if both are excellent | |

Skipped: own words in Characters (layer settings hold numbers only), Paint, the Cell engine (dropped by Greg).
