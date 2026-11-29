# Pixel sort proof

Proof for Pixel sort on branch `pixel-sort`, against the baseline at `bd6bb1d` (local main, which already has Tiles, Signal and Warp). Run on 2026-11-29 on one Apple Silicon Mac, while other sessions kept the machine busy (1-minute load average 1.7 to 8). The render checks live in `scripts/verify-sort.mjs`.

## Check results

Every result is listed, reruns included. "Final code" is the committed code. The mutation run below was made on top of it and undone.

| Command | Result |
| --- | --- |
| `node scripts/verify-sort.mjs --baseline=<baseline>` (first full run) | 27 passed, 2 failed. `sheet` failed: Fractal and Liquid barely changed at the default range (see Retunes). `sort-gate` failed: 14.15 ms against a 12 ms limit, at load average 1.73 after two loaded attempts (2.51, 2.34) |
| Same, after the range retune (final code) | **28 passed, 0 failed, 1 inconclusive**. The inconclusive one is `sort-gate`: loaded on all three attempts (2.75, 2.75, 2.16). Timed anyway, defaults add 15.46 ms |
| `... --only=sort-gate`, retried at quieter moments | INCONCLUSIVE four more times, each loaded on all three attempts. Timed anyway: 15.86 ms (19:15, load 2.52 to 5.91), then at 19:51, 19:57 and 20:03 **4.17, 4.07 and 4.74 ms** (load 2.3 to 6.1; plain 0.67 to 0.81 ms, rounds within 1 ms of each other). See the gate below |
| `... --only=sheet` (after the retune, before the Invert row change) | FAIL: Invert range on Surface .63/255 and on Image .32/255 (see Retunes) |
| `... --only=sheet` (Invert row on a .25 to .8 window) | passed |
| `... --only=sort-limit`, with the clamp taken out | FAIL, as it should: buffers 4243 to 4406 tall at a 4096 limit, 2263 to 2350 at a 2048 limit, and a 16385-line target at the real 16384 limit with GL error 1281 |
| `npx tsc --noEmit` | clean |
| `npm test` | 1619 unit and 106 Electron tests pass, 0 fail |
| `npm run test:workspace` | 14 passed, 0 failed, first run (no "Focus preview" timeout) |
| `npm run test:map` on this branch | MAP CHECK PASSED, 70 ok, first run |
| `npm run test:map` on the baseline checkout | MAP CHECK FAILED, 69 ok and 1 FAIL: "a crossing outline is refused: output keeps the last valid rectangle, operator says why" (`locator.waitFor: Timeout 5000ms exceeded`). The baseline has no Pixel sort, so this failure was already there and is a flake of the Map check, not caused by this branch. The branch run passed that check |
| `node scripts/verify-signal-path.mjs --baseline=<baseline> --only=neutral,all-presets` | 2 passed, 0 failed: 18 kinds byte-identical; 198 of 198 baseline presets byte-identical |

The final checks:

- **sort-limit (new):** sort lines and samples now keep within the GPU's largest target, as the tile cells do. With the limit lowered to 4096 (a 3840x2160 frame) and to 2048 (the least WebGL 2 allows; a 2048x1152 frame), Across at 0 and 45 degrees, turning Across, Rays and Rings off centre all keep every sort target and the line-range texture within the limit, with no GL error, and still sort (change from plain 2.7 to 7.0/255). At the real limit (16384 here), a 16384x64 frame sorted along its diagonal, which would want 16385 lines, keeps to 16384 with no GL error. Under the limit the geometry is unchanged: a unit test pins it (`tests/sort.test.ts`), and every other check still passes. Renders were not compared byte for byte before and after the clamp.
- **all-presets-neutral:** 198 of 198 baseline presets are byte-identical at phase .9, 960x540. Lowest lit share 1.15% (limit .5%), so none is blank.
- **old-file:** the baseline build writes a project of four layers with Tiles (LED wall, Characters, two Tiles layers), Signal (VHS, CRT, JPEG damage, Dropout, Databend) and Warp (Warp, Liquid, Luma Warp, Polar, Mirror) on. It goes to disk and back as `work/sort-proof/baseline-project.formfield`. The file holds no sort keys; opening it fills in 60 (15 on each layer), none off default. All 15 renders (all layers and each layer alone, at three phases) are byte-identical in both builds.
- **stack:** Pixel sort with Warp, Split, Gradient, LED wall, VHS, CRT, Glow, Feedback and Time on one Surface layer: 10 effects on, at least 90.8% lit at three phases, byte-identical after seeking away and back, and taking out any one effect changes the render.
- **sheet:** 20 sheets in `work/sort-proof/` (16 contact sheets and 4 crops at 1:1 from a 1080 frame) cover 44 choice and layer pairs: every shape, every Sort by choice, Reverse, Invert range, and Max run 40, 400 and 2048, each on Surface, Fractal, Liquid and Image at three phases. Gates: brightness at least 50% of plain (lowest seen 99.9%), no stage under 5% lit on a phase or under a 2/255 mean (none), and every choice differs from plain by over 1/255 on 120x68 thumbnails (least 1.92, Max run 40 on Image).
- **preview-cost:** report only, below.

Each new gate was shown to fail on an injected defect, then the defect was removed:

| Defect | Check | Result |
| --- | --- | --- |
| Pixel sort's amount defaults to .01, not 0 | all-presets-neutral, old-file | both FAIL: presets changed (31 named before the logged line was cut short, so at least that many); old-file 15 of 15 renders changed |
| The clamp taken out | sort-limit | FAIL (above) |
| The range at its old defaults (.25 to .8) | sheet | FAIL (first full run): 20 pairs at or under 1/255, 19 of the 22 Fractal and Liquid pairs and Max run 40 on Image |

After the mutation was reverted, `git diff` showed only the intended changes and `--only=old-file` was run again on the real code: passed, 15 renders byte-identical.

## Preview cost and memory

Report only. Mean frame time of a Surface layer, forced to finish on the GPU. Each case runs in each of 7 rounds, interleaved with plain, and the added time is the lower quartile of its per-round difference from plain, so a burst of other work in one round does not count. **Other sessions were running GPU work in Electron the whole time** (another checkout's Electron GPU and renderer helpers at about 30% CPU each), and the timings moved by a factor of three between runs, so read them as a range, not a figure.

Two full runs, one each side of the retune (the range does not change the work: every pass runs on every sample):

| Case | 1280x720 | 1920x1080 | 3840x2160 | Memory 1080 | Memory 4K |
| --- | --- | --- | --- | --- | --- |
| Plain | 1.91 / 4.34 ms | 3.91 / 6.63 | 15.00 / 19.25 | | |
| Across, angle 90 (default) | +2.72 / +10.49 | +5.05 / +15.76 | +18.99 / +34.73 | 63 MiB | 253 MiB |
| Across, angle 45 | +3.63 / +13.19 | +6.83 / +19.03 | +24.72 / +37.89 | 119 MiB | 461 MiB |
| Rays | +3.72 / +11.85 | +5.14 / +16.39 | +9.38 / +22.75 | 67 MiB | 167 MiB |
| Rings | +4.06 / +13.78 | +5.26 / +16.87 | +8.97 / +21.99 | 67 MiB | 167 MiB |

Load average at the start: 3.31 (first figures) and 2.25 (second). Memory is the sort buffers (colour, two key targets and the output, 8 bytes a texel) one sorted layer holds at that size. Turning Across (Spin or a modulated angle) holds buffers for any angle: 4096 x 4406 at 4K, 476 MiB with the output; 2203 x 2203 at 1080, 127 MiB (both measured). Every sorted layer shares one set of buffers, sized for the largest.

The gate (`sort-gate`, 1920x1080, the smooth Image layer, defaults may add at most 12 ms) never ran with the 1-minute load average under 2 except once, where it **failed at 14.15 ms** (load 1.73, before the retune). Every other attempt was inconclusive by the gate's own rule and was timed anyway:

| When | Load averages of the 3 attempts | Defaults add | Angle 45 adds | Plain |
| --- | --- | --- | --- | --- |
| first full run, ~19:00 | 2.51, 2.34, 1.73 | 14.15 ms (FAIL) | 17.42 | 2.42 |
| second full run, ~19:14 | 2.75, 2.75, 2.16 | 15.46 | 19.90 | 2.38 |
| alone, 19:15 | 2.52, 4.70, 5.91 | 15.86 | 21.35 | 2.70 |
| alone, 19:51 | 2.66, 2.49, 2.73 | 4.17 | 5.95 | 0.67 |
| alone, 19:57 | 2.88, 2.97, 2.32 | 4.07 | 5.88 | 0.67 |
| alone, 20:03 | 2.41, 6.06, 5.48 | 4.74 | 6.81 | 0.81 |

The two clusters are other sessions' GPU work, not this code: plain itself is three to four times slower in the first cluster, and the CPU load average does not see the GPU. In the last three (plain 0.67 ms) the defaults added about 4.1 ms at 1080, well inside 12 ms; in the first three, about 15 ms. Another checkout's Electron was still running during the last three, so it is not established that the GPU was free, and plain at 0.67 ms is two to three times faster than any earlier run on this branch (Task 2's quietest: about 7 to 8.5 ms added at plain 1.2 to 2.1 ms). The cause of the fast cluster is unknown, so 4 ms should not be read as the true quiet cost. The gate is recorded as **inconclusive, not passed**: the one attempt it took under its load rule failed, and the quiet figures came with a load average over 2.

A/B: the shared renderer and a fresh one, timed in the same rounds, added the same (12.6 to 15.2 ms against 14.8 to 15.2 ms), so the gate's numbers are not inflated by state the earlier checks left behind. The spread between runs comes from other GPU work.

**First shape switch.** On a fresh renderer prepared with Across at 1080: the first sorted frame takes 31.5 ms (52.5 ms in the first run). That is a one-time hitch when a layer first turns sort on, mostly allocating the buffers. Switching to Rays without preparing again: the first frame takes 11.6 ms against 10.4 steady (29.6 against 23.9 in the first run); Rings 14.5 against 11.3 (33.6 against 26.6). So the shape switch does not stall: it costs 1 to 6 ms once. On a renderer prepared with sort off, the first Rings frame took 16.6 ms (33.0). That is **not** a cold compile: the same shader sources had just been compiled in the same GPU process, and Chromium keeps a GPU program cache between launches, so it does not show what pre-compiling saves.

Exports are not affected beyond taking longer: every frame sorts from scratch, so an export repeats the preview exactly, and seeking or exporting any frame gives the same bytes (`sort-seek`, `stack`).

## Retunes

| Control | Old default | New default | Why |
| --- | --- | --- | --- |
| Pixel sort Low (`sortLow`) | .25 | .05 | Values are read in linear light. A saturated red's brightness is about .21 and Fractal's purples about .1, so under Low .25 the defaults sorted 2.1% of Fractal's lit pixels and 6.3% of Liquid's: their sheets matched plain (0.10 to 0.36/255). Low .05 is about a quarter grey on screen, so the dark ground still ends each run. |
| Pixel sort High (`sortHigh`) | .8 | 1 | Saturation reads 1 for any colour with a channel at 0, so High .8 sorted 0% of Liquid and .5% of Fractal by Saturation. |

Share of lit pixels inside the range, three phases at 480x270, read from the finished frame (so approximate):

| Range | Surface | Fractal | Liquid | Image |
| --- | --- | --- | --- | --- |
| Brightness .25 to .8 (old) | 69.6% | 2.1% | 6.3% | 63.6% |
| Brightness .05 to 1 (new) | 95.6% | 28.4% | 71.2% | 92.9% |
| Hue .25 to .8 (old) | 44.0% | 77.1% | 0.1% | 57.8% |
| Hue .05 to 1 (new) | 80.1% | 100% | 42.7% | 92.1% |
| Saturation .25 to .8 (old) | 3.6% | 0.5% | 0% | 36.5% |
| Saturation .05 to 1 (new) | 100% | 100% | 100% | 99.8% |

After it, the full `verify-sort.mjs`, `npm test` and the workspace and Map runs above all ran on the final code. `sort-seek`'s report-only seam rose from .15 to .71 (plain source .04): with more pixels sorted, the tiny change of the moving source between the end and the start of the loop is magnified more. 0 and TAU still give the same bytes.

**Invert range on the sheet.** Outside the new default range lies only the near-black, so Invert at the defaults changes Surface by .63/255 and Image by .32/255. That is a true reading, not a fault: inverting a range that covers almost everything sorts almost nothing. The sheet shows Invert on a .25 to .8 window, where it sorts what lies outside the window. This is a sheet choice, not a default.

**Thumbnail.** The old card's source was turned 1.2 rad, so its band edges leaned about 20 degrees and the streaks looked tilted. The recipe now turns it a quarter (1.5708 rad), so the bands and the streaks both run straight down, with Max run 2048 so runs reach the card's full height with no restart line (at Max run 900 a break showed two thirds of the way down). Against the same recipe unsorted, the sorted card shows jagged vertical drips and mixed colour inside the bands where the plain card has smooth bands. Turning it 1.4 rad showed the streaks crossing band edges more clearly but brought back a 10 degree lean, so it was not kept. Only `src/ui/assets/finish/sort.jpg` was rewritten (`--only=sort`; the other 24 thumbnails are byte-identical by md5).

Nothing else was retuned.

## Verdicts by eye

Judged on rules 2 (reads on a wall), 3 (changes over the loop) and 6 (clean at projector scale) of `docs/effects-improvement-plan-2026-11-12.md`, at full amount and default settings, from the sheets and crops in `work/sort-proof/` after the retune. The Image layer is a still picture, so rule 3 does not apply to it.

**Cutoffs, set before looking:**

- **Rule 2**, from `sheet-metrics.json`. Sorting moves pixels without changing them, so brightness stays at plain's and the question is whether the sort shows. Pass: the 120x68 thumbnails change by at least 4/255 from plain and brightness is at least 85% of plain. Weak: change 1 to 4/255, or brightness 50% to 85%. Fail: change under 1/255, or brightness under 50%.
- **Rule 3**, from `sheet-metrics.json`: the choice's change between the three phases against plain's. Pass: at least 75% of plain's. Weak: 40% to 75%. Fail: under 40%.
- **Rule 6**, by eye on the 1:1 crops of a 1080 frame. Pass: streaks hold together over 4 px or more, with no hard seam. Weak: a hard seam, or 1 to 3 px stripes or speckle over less than a third of the crop. Fail: either over more than a third of the crop.

| Choice | Surface | Fractal | Liquid | Image | Rule 3 (moving layers) | Rule 6 |
| --- | --- | --- | --- | --- | --- | --- |
| Across (default) | Pass, 35.5 | Pass, 6.6 | Pass, 6.6 | Pass, 16.4 | Pass, 96 to 99% | Pass |
| Rays | Pass, 19.9 | Pass, 6.0 | Pass, 6.7 | Pass, 16.4 | Pass, 98 to 100% | Weak: 1 px spokes near the centre |
| Rings | Pass, 32.7 | Pass, 5.8 | Pass, 6.0 | Pass, 14.0 | Pass, 97 to 99% | Weak: a hard seam from the centre to the right, where each ring starts |
| Sort by Brightness (default) | Pass, 35.5 | Pass, 6.6 | Pass, 6.6 | Pass, 16.4 | Pass | Pass |
| Sort by Hue | Pass, 27.4 | Pass, 27.4 | Pass, 10.6 | Pass, 13.0 | Pass, 87 to 99% | Weak: speckle where hues are close |
| Sort by Saturation | Pass, 43.6 | Pass, 26.4 | Pass, 31.4 | Pass, 9.7 | Pass, 79 to 96% | Weak: speckle on Liquid and Image |
| Reverse | Pass, 32.5 | Pass, 6.9 | Pass, 6.7 | Pass, 9.5 | Pass | Pass |
| Invert (.25 to .8) | Pass, 6.1 | Pass, 20.2 | Pass, 29.2 | Pass, 9.5 | Pass, 80 to 100% | Pass |
| Max run 40 | Pass, 9.7 | Pass, 5.6 | Pass, 4.0 | **Weak, 1.9** | Pass | Pass |
| Max run 400 (default) | Pass, 35.5 | Pass, 6.6 | Pass, 6.6 | Pass, 16.4 | Pass | Pass |
| Max run 2048 | Pass, 35.7 | Pass, 6.6 | Pass, 6.6 | Pass, 51.5 | Pass | Weak on Image: fine horizontal colour lines where whole columns sort alike |

Change is in /255. Brightness was 99.9% to 102.9% of plain everywhere.

- **Fractal reads weakest of the moving layers.** Most of the preset is dark purple under Low .05 in linear light. The sort shows on the bright filaments and edges (6/255) but much of the frame stays plain by eye. Lower Low brightens the effect (Low .02 takes 77% of Fractal's lit pixels) at the cost of sorting the dark ground on every other layer, so .05 was kept.
- **Max run 40 on the Image still is Weak** by the number (1.9/255), but its 1:1 crop shows clear 40-pixel stepped bands. Short runs on a smooth picture change little once averaged into a 120x68 thumbnail.
- **Rings' seam** is where each ring's sorted run starts and ends. It is the shape's nature, not a fault, and Spin moves it around the loop. Sort Rings with Chance under 1 or a shorter Max run to break it up.

No Fail, so no default was retuned on the eye review.

## Known limits

- **Across byte identity is per machine.** Across renders are byte-identical from run to run and after a seek on one machine, and the checks compare against renders on the same machine. Another GPU or driver can round a float at a pixel's knife edge differently and move a handful of pixels, so the bytes are not promised to match across GPUs.
- **Rays wedge edges.** Mapping each frame pixel back to its nearest ray sample is approximate at a wedge's sharp edges: under .5% of pixels land slightly nearer the centre than they should (`sort-rays`: 7 of 1882 bright pixels, nearest 6.96 px inward).
- **Every frame sorts from scratch.** There is no state from one frame to the next, so seeking and exporting repeat exactly, and the cost is paid on every frame.
- **Cost.** About 4 to 16 ms more per 1080 frame with the defaults, depending on other GPU work, and 19 to 35 ms at 4K. The defaults added 4 to 16 ms at 1080 across runs (14 to 16 ms beside another session's GPU work, over the 12 ms gate; 4 ms in a fast cluster whose cause is unknown). The gate itself stays inconclusive (see above). At 4K a sorted layer alone takes the frame to 34 to 54 ms, under 30 fps. Rays and Rings cost less than Across at 4K because one side of their buffers is capped at 2048: Rays' line count, Rings' samples per ring.
- **Memory.** 63 to 127 MiB at 1080 and 167 to 476 MiB at 4K, the most for turning Across.
- **GPU limit.** On a GPU whose largest target is under the frame's diagonal, lines are set slightly further apart (each line then covers slightly more than a pixel) rather than failing.

## What was not verified

- A quiet machine. Every timing ran beside other sessions' GPU work.
- Other GPUs, Windows and Linux. All runs were on one Apple Silicon Mac; the lowered GPU limits were simulated on it.
- A projector or LED wall. Rule 6 was judged on 1:1 crops of a 1080 frame on a laptop screen.
- Real footage or camera input. The Image rows use a synthetic smooth picture.
- Live mode with sound driving the sort controls.
- A true cold shader compile (see First shape switch).
