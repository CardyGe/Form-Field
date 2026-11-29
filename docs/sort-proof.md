# Pixel sort proof

Proof for Pixel sort on branch `pixel-sort`, against the baseline at `bd6bb1d` (local main, which already has Tiles, Signal and Warp). Run on 2026-11-29 on one Apple Silicon Mac, while other sessions kept the machine busy (1-minute load average 1.7 to 8). The render checks live in `scripts/verify-sort.mjs`.

## Ruling 13: the range is always brightness

Low, High and Invert range always pick pixels by brightness (linear Y, sRGB-encoded); Sort by chooses only the order within a run. In the shader, `sorts()` and the run pass test `brightness(c)` and `level(c)` is the sort key only. For Brightness both are the same value, so Brightness renders are unchanged: `sort.jpg` regenerated to the same md5 (06e51c…), and every Brightness row of the sheet is unchanged.

- **New check `sort-key-range`**: red to orange hues (every hue under .1, outside .25 to .8) at brightness inside the range, with 8% dark pixels breaking the runs, sorted by Hue and by Saturation against the CPU reference. Before the change: FAIL, 210208 and 226922 pixels unlike the reference, Hue 0.0% moved. After: 0 and 0, 81.1% and 81.2% moved.
- **`sort-shared-pixels`** now also runs on buffers left oversized by a 3840x2160 Rings frame (2048x2203 still in use for the 960 frame): 0 pixels differ either side, as from released buffers.
- **Full `verify-sort.mjs --baseline`: 31 passed, 1 failed, 1 inconclusive.** The failure is `sheet` on one pair, Invert on Image (0.69/255). The gate stayed inconclusive (plain 2.46, 2.61 and 2.60 ms warm against the 0.67 reference; defaults add 13.64, 14.35 and 12.26 ms; load 4.2 to 6.4). `sort-seek`'s seam .39, unchanged.

The four pairs that failed before (change from plain, /255):

| Pair | Before Ruling 13 | Now |
| --- | --- | --- |
| Sort by Hue on Liquid | 0.00 | Pass, 6.27 |
| Sort by Saturation on Liquid | 0.00 | Pass, 5.93 |
| Sort by Saturation on Fractal | 0.31 | Pass, 6.49 |
| Invert on Image | 0.69 | **Fail, 0.69** (unchanged) |

Also now: Hue on Surface 3.41 (Weak; was 2.03), Saturation on Surface 7.77 (Pass; was 1.30), Hue on Fractal 5.71, Hue on Image 14.11, Saturation on Image 7.91. Still Weak: Invert on Surface 2.30 and on Liquid 1.93, Max run 40 on Liquid 3.70 and on Image 1.81, Hue on Surface 3.41.

**Invert on Image is a property of that source.** The Image rows use a synthetic smooth picture whose brightness runs .20 to .85; 13% of its pixels lie outside .25 to .8, in thin bands of smooth gradient at its darkest and brightest. Inverting the range sorts only those bands, and a smooth gradient sorted among its own neighbours barely changes, so the picture stays almost plain. Invert shows on layers with real dark or bright areas: Fractal 7.29. No row window or default was changed.

**Ruling 14: a named expected-weak pair.** `SHEET_WEAK` in `verify-sort.mjs` lists exactly this pair, the way verify-colour-time's looks sheet lists its expected-weak looks. The sheet passes with it (`--only=sheet`: no unexpected pairs, expected weak: Invert on image 0.69, stale exemptions: none). It fails if the pair stops being weak, so the exemption cannot outlive its reason. Replayed on the same metrics: with no exemption the sheet fails (1 flat pair); with an extra exemption for a pair that is not weak (Reverse on image) it fails as stale.


After the whole-branch review (Rulings 3, 10, 11 and 12, and M2), on 2026-11-29 from about 20:15. These results replace the earlier ones where they differ; the earlier sections below are kept as the record and marked where they no longer hold.

| Fix | Change | Shown failing first | Now |
| --- | --- | --- | --- |
| Brightness as people see it (Ruling 10) | `level()` clamps linear Y to 0..1 and encodes it to sRGB, as Characters' tone does. Low and High are back at .25 and .8. Every JS brightness oracle in `verify-sort.mjs` uses the same encode (`window.sq.luma`) | Not a new check: the existing oracles (sort-cpu, sort-angle, sort-range, sort-rays, sort-rings, sort-centre) were switched to the encode with the shader, and all pass | see sheet below |
| Live drags (Ruling 11) | Any growth of the sort buffers past the first allocation jumps straight to the shape's largest size at that frame size: Across's diagonal hold, or for Rays and Rings the geometry from a corner centre (largest radius). Shrinking is judged against that largest size and goes to what the frame used, so a drag cannot ping-pong. A reallocation now counts once for all three buffers | new `sort-drag-buffers` on the old code: 60 counted reallocations each for Angle 90→45, Rays and Rings centre → corner over 20 frames (20 events of 3 buffers) | 1 each (limit 1) |
| Low above High (Ruling 12) | `sortSource` sorts between min and max of the pair | new `sort-reversed-range` on the old code: 74058 pixels differ from Low .25 High .8, 0% moved | 0 differ, 40.5% moved |
| Gate validity (Ruling 3 amended) | 10 s of continuous rendering first; an attempt counts only when its warm plain frame is within 20% of a quiet reference (see "The gate" below) | n/a | INCONCLUSIVE on every attempt (plain 3.2 to 3.9 ms against 0.67) |
| Two sorted layers (M2) | new `sort-shared-pixels`: Across 45 by Brightness on the left half and Rings by Hue reversed on the right, with a gap; each half of the frame matches that layer alone byte for byte | n/a (new property check) | 0 pixels differ either side; 58.9% and 39.5% sorted away from plain |

**Sheet at the restored defaults** (`--only=sheet` and the full run, same numbers). Brightness sorts visibly on every layer by the number: Fractal 6.3/255, Liquid 5.7 (Across, Rays, Rings 5.2 to 6.3), over the rule 2 Pass line of 4. By eye on the sheets the Fractal and Liquid change is real but subtle: highlights and edges streak, the dark ground and the large red bubbles stay put. The sheet **fails** on four pairs at 1/255 or less:

| Pair | Change from plain | Why |
| --- | --- | --- |
| Sort by Saturation on Fractal | 0.31 | Saturation reads 1 for a colour with a channel at 0; High .8 leaves those out |
| Sort by Hue on Liquid | 0.00 | Liquid's reds and oranges sit under Low .25 in hue |
| Sort by Saturation on Liquid | 0.00 | as Fractal |
| Invert on Image | 0.69 | the smooth picture's brightness lies almost all inside .25 to .8 |

The encode applies to Brightness only (Ruling 10), so Hue and Saturation are back to their pre-retune behaviour; these three pairs failed the first full run for the same reason. No row was given its own window and no default was changed to pass them: that needs a decision.

**Invert at the defaults is not clearly visible.** The sheet now judges Invert at the defaults (the .25 to .8 window special case is gone). Change from plain: Surface 2.30/255, Fractal 7.29, Liquid 1.93, Image 0.69. On Fractal it shows; on Surface and Liquid it is Weak and hard to see by eye (it sorts the black ground and the brightest yellow, which barely change when sorted among themselves); on Image it fails.

**Final runs.** `npx tsc --noEmit` clean. `npm test`: 1619 unit and 106 Electron tests pass. Full `verify-sort.mjs --baseline`: 29 passed, 2 failed, 1 inconclusive. The failures were `sheet` (above) and `sort-shared`, which counted 1 reallocation: an earlier check had left larger buffers, so its second frame shrank them once. The check now starts from released buffers and passed (`--only=sort-polar-scale,sort-engage,sort-float,sort-shared`, the checks that run before it). `sort-gate` inconclusive (see The gate). `npm run test:workspace`: 14 passed, first run. `npm run test:map`: failed on the first run (1 FAIL, "a show with no Meridian (Oil and Liquid) comes back from lost graphics contexts"), failed on the second (8 FAIL starting with "a new rectangle shows its grid pattern…": the centre read rgb(0,0,0), then "a crossing outline is refused" timed out, with the machine at load 6.7), and passed on the third (70 ok). `verify-signal-path --only=neutral,all-presets`: 2 passed, 198 of 198 presets byte-identical.

**sort-seek's seam** is .39 now (plain source .04): it was .15 before the retune and .71 after it.

**Thumbnail.** The recipe sets Low .05 and High .95 itself, so the encode changes which pixels sort. `sort.jpg` was regenerated alone (`--only=sort`; the other 24 thumbnails byte-identical by md5) and opened: it still reads as tall vertical drips inside the bands, a little more of each band streaked than before.

## Memory, first turning-on and the party set rule

**Memory is per renderer.** Every renderer holds its own sort buffers: each Map output slot, the export and each look preview. Within one renderer all sorted layers share one set, sized for the largest. Per renderer, with the frame-sized output:

| Case | 1080 | 4K |
| --- | --- | --- |
| Across at 90 (default), measured | 63 MiB | 253 MiB |
| Across at 45, measured | 119 MiB | 461 MiB |
| Rays or Rings, centred, measured | 67 MiB | 167 MiB |
| Turning Across (Spin or modulated angle), or after any Angle drag that grew the buffers, measured | 127 MiB | 476 MiB |
| Rays after a Centre drag that grew the buffers, computed | about 119 MiB | about 255 MiB |
| Rings after a Centre drag that grew the buffers, computed | about 119 MiB | about 270 MiB |

So three Map slots at 1080 with a turning Across layer each hold about 381 MiB between them.

**First turning-on costs 31 to 61 ms once** (31.5, 52.5 and, in the final run on a busy machine, 60.9 ms on a fresh renderer at 1080), mostly allocating buffers. That is two to four dropped frames at 60 fps. Add sort before the drop, not on it: turn it on at a low amount a bar or two early, then bring the amount up.

**Party set rule**, until it has been timed on the party machine:

- One sorted layer at a time.
- No Across at 45 degrees and no turning Across (Spin or a modulated Angle) on top of it.
- No Rays or Rings while a second layer is sorted.

## Timing on the party machine

1. Quit everything else that draws: other Form & Field windows, browsers, video players.
2. Find the machine's quiet plain frame: `node scripts/verify-sort.mjs --only=sort-gate --quiet-plain=1000`. Every attempt comes out inconclusive on purpose and prints its warm plain time. Take the lowest of the three.
3. Run `node scripts/verify-sort.mjs --only=sort-gate --quiet-plain=<that number>`. The gate warms up for 10 s, then times 1080 at the defaults.
4. It must say PASS with "defaults add" at or under 12 ms. INCONCLUSIVE means the plain frame moved more than 20%: something else was drawing. Close it and run step 3 again.

## Check results

The tables below are from before the final review fixes, except where the section above says otherwise.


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

Final review run (load 3.17 at the start, beside another checkout's Electron), added time per frame: 1280x720 plain 5.98 ms, Across 90 +8.66, Across 45 +11.66, Rays +10.99, Rings +14.47; 1920x1080 plain 11.25, +14.57, +19.75, +15.78, +16.63; 3840x2160 plain 33.35, +44.42, +49.67, +23.41, +22.42. Memory unchanged (63, 119, 67, 67 MiB at 1080; 253, 461, 167, 167 at 4K): a layer that is not dragged still allocates only what it uses.

Load average at the start: 3.31 (first figures) and 2.25 (second). Memory is the sort buffers (colour, two key targets and the output, 8 bytes a texel) one sorted layer holds at that size. Turning Across (Spin or a modulated angle) holds buffers for any angle: 4096 x 4406 at 4K, 476 MiB with the output; 2203 x 2203 at 1080, 127 MiB (both measured). Every sorted layer shares one set of buffers, sized for the largest.

### The gate

**The rule now (Ruling 3 amended).** The 1-minute CPU load average cannot see another app's GPU work, so it no longer decides. Each attempt renders plain and sorted frames back to back for 10 s, so the GPU is at speed, then times 7 interleaved rounds as before. The attempt counts only when its warm plain frame (lower quartile) is within 20% of the quiet reference; otherwise it waits a minute and retries, and after three attempts the gate is INCONCLUSIVE. The limit stays 12 ms at 1080 defaults.

**The reference: 0.67 ms** (`QUIET_PLAIN_MS`, or `--quiet-plain=<ms>`). It is the fastest plain frame this gate has measured on this machine: 0.67 ms at 19:51 and 19:57, 0.81 at 20:03. Every other run, before and after, gave 2.4 to 3.9 ms, beside another checkout's Electron GPU helper. That other Electron (the main checkout's, PIDs 45766 and 87900, not started by this work and not stopped) was running for every run listed here, so no truly quiet reference exists yet. A separate calibration run with the reference set out of reach (`--quiet-plain=1000`) gave warm plain 3.90, 3.80 and 3.41 ms (cold 4.13, 4.03, 3.48), so warming up did not reproduce the fast cluster: it was not a GPU clock ramp.

Every attempt under the new rule:

| Run | Plain warm (cold) | Defaults add | Angle 45 adds | Load | Verdict |
| --- | --- | --- | --- | --- | --- |
| calibration 1 (~20:43) | 3.90 (4.13) | 22.53 | 28.62 | 1.96 | not gated (calibration) |
| calibration 2 | 3.80 (4.03) | 22.74 | 28.70 | 1.75 | not gated (calibration) |
| calibration 3 | 3.41 (3.48) | 18.21 | 24.00 | 1.75 | not gated (calibration) |
| full run, attempt 1 (~20:50) | 3.18 (3.72) | 15.84 | 21.50 | 2.30 | inconclusive |
| full run, attempt 2 | 3.16 (3.40) | 17.73 | 22.36 | 1.83 | inconclusive |
| full run, attempt 3 | 3.40 (3.52) | 19.08 | 24.62 | 3.12 | inconclusive |

**The gate is INCONCLUSIVE, not passed.** Beside the other Electron the defaults add 16 to 23 ms at 1080, over 12 ms; in the one fast cluster they added about 4 ms. The sRGB encode adds a `pow` per value read, which may cost a little; it was not timed apart from the other GPU work.

**Earlier gate runs**, under the old CPU load rule. The gate (`sort-gate`, 1920x1080, the smooth Image layer, defaults may add at most 12 ms) never ran with the 1-minute load average under 2 except once, where it **failed at 14.15 ms** (load 1.73, before the retune). Every other attempt was inconclusive by the gate's own rule and was timed anyway:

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

**Reverted in the final review.** The .05 to 1 range below was undone: Low is .25 and High .8 again, and Brightness is now read encoded as the display shows it (Ruling 10), so Fractal's purples (linear about .1, encoded about .35) and saturated reds (linear .21, encoded about .5) fall inside .25 to .8. The table and reasons below are the record of the earlier retune.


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

After it, the full `verify-sort.mjs`, `npm test` and the workspace and Map runs above all ran on the final code. `sort-seek`'s report-only seam rose from .15 to .71 (plain source .04; .39 after the final review): with more pixels sorted, the tiny change of the moving source between the end and the start of the loop is magnified more. 0 and TAU still give the same bytes.

**Invert range on the sheet.** Superseded: the sheet judges Invert at the defaults again (see Final review fixes).

**Thumbnail.** The old card's source was turned 1.2 rad, so its band edges leaned about 20 degrees and the streaks looked tilted. The recipe now turns it a quarter (1.5708 rad), so the bands and the streaks both run straight down, with Max run 2048 so runs reach the card's full height with no restart line (at Max run 900 a break showed two thirds of the way down). Against the same recipe unsorted, the sorted card shows jagged vertical drips and mixed colour inside the bands where the plain card has smooth bands. Turning it 1.4 rad showed the streaks crossing band edges more clearly but brought back a 10 degree lean, so it was not kept. Only `src/ui/assets/finish/sort.jpg` was rewritten (`--only=sort`; the other 24 thumbnails are byte-identical by md5).

Nothing else was retuned.

## Verdicts by eye

Judged on rules 2 (reads on a wall), 3 (changes over the loop) and 6 (clean at projector scale) of `docs/effects-improvement-plan-2026-11-12.md`, at full amount and default settings, from the sheets and crops in `work/sort-proof/` after the retune. The Image layer is a still picture, so rule 3 does not apply to it.

**Cutoffs, set before looking:**

- **Rule 2**, from `sheet-metrics.json`. Sorting moves pixels without changing them, so brightness stays at plain's and the question is whether the sort shows. Pass: the 120x68 thumbnails change by at least 4/255 from plain and brightness is at least 85% of plain. Weak: change 1 to 4/255, or brightness 50% to 85%. Fail: change under 1/255, or brightness under 50%.
- **Rule 3**, from `sheet-metrics.json`: the choice's change between the three phases against plain's. Pass: at least 75% of plain's. Weak: 40% to 75%. Fail: under 40%.
- **Rule 6**, by eye on the 1:1 crops of a 1080 frame. Pass: streaks hold together over 4 px or more, with no hard seam. Weak: a hard seam, or 1 to 3 px stripes or speckle over less than a third of the crop. Fail: either over more than a third of the crop.

Rule 2 and rule 3 below are from the final review's sheet at the restored defaults (.25 to .8, Brightness encoded). Rule 6 was not judged again on the new crops; that column is carried from the earlier review.

| Choice | Surface | Fractal | Liquid | Image | Rule 3 (moving layers) | Rule 6 (earlier) |
| --- | --- | --- | --- | --- | --- | --- |
| Across (default) | Pass, 15.1 | Pass, 6.3 | Pass, 5.7 | Pass, 15.7 | Pass, 98 to 99% | Pass |
| Rays | Pass, 8.2 | Pass, 5.8 | Pass, 5.7 | Pass, 16.0 | Pass, 98 to 100% | Weak: 1 px spokes near the centre |
| Rings | Pass, 10.2 | Pass, 5.5 | Pass, 5.2 | Pass, 13.5 | Pass, 99% | Weak: a hard seam from the centre to the right, where each ring starts |
| Sort by Brightness (default) | Pass, 15.1 | Pass, 6.3 | Pass, 5.7 | Pass, 15.7 | Pass | Pass |
| Sort by Hue (after Ruling 13) | Weak, 3.4 | Pass, 5.7 | Pass, 6.3 | Pass, 14.1 | Pass, 99 to 100% | Weak: speckle where hues are close |
| Sort by Saturation (after Ruling 13) | Pass, 7.8 | Pass, 6.5 | Pass, 5.9 | Pass, 7.9 | Pass, 98 to 99% | Weak: speckle on Liquid and Image |
| Reverse | Pass, 6.0 | Pass, 6.6 | Pass, 5.8 | Pass, 7.7 | Pass | Pass |
| Invert (default range) | Weak, 2.3 | Pass, 7.3 | Weak, 1.9 | **Fail, 0.69** | Pass, 99 to 100% | not judged at the defaults |
| Max run 40 | Pass, 6.3 | Pass, 5.4 | Weak, 3.7 | Weak, 1.8 | Pass | Pass |
| Max run 400 (default) | Pass, 15.1 | Pass, 6.3 | Pass, 5.7 | Pass, 15.7 | Pass | Pass |
| Max run 2048 | Pass, 15.1 | Pass, 6.3 | Pass, 5.7 | Pass, 40.4 | Pass | Weak on Image: fine horizontal colour lines where whole columns sort alike |

Change is in /255. Brightness was 100% of plain or more everywhere.

- **Fractal and Liquid** pass by the number at the defaults (5.2 to 6.6/255) but read subtle by eye: edges and highlights streak, the large fills stay put.
- **One Fail**: Invert on Image, a property of that source (see Ruling 13), now a named expected-weak pair (Ruling 14). The Hue and Saturation fails were fixed by Ruling 13, not by a retune.
- **Max run 40 on the Image still is Weak** by the number (1.8/255), but its 1:1 crop showed clear 40-pixel stepped bands in the earlier review.
- **Rings' seam** is where each ring's sorted run starts and ends. It is the shape's nature, not a fault, and Spin moves it around the loop. Sort Rings with Chance under 1 or a shorter Max run to break it up.

## Known limits

- **Across byte identity is per machine.** Across renders are byte-identical from run to run and after a seek on one machine, and the checks compare against renders on the same machine. Another GPU or driver can round a float at a pixel's knife edge differently and move a handful of pixels, so the bytes are not promised to match across GPUs.
- **Rays wedge edges.** Mapping each frame pixel back to its nearest ray sample is approximate at a wedge's sharp edges: under .5% of pixels land slightly nearer the centre than they should (`sort-rays`: 7 of 1882 bright pixels, nearest 6.96 px inward).
- **Every frame sorts from scratch.** There is no state from one frame to the next, so seeking and exporting repeat exactly, and the cost is paid on every frame.
- **Cost.** About 4 to 23 ms more per 1080 frame with the defaults, depending on other GPU work, and 19 to 50 ms at 4K (Surface, preview-cost). The defaults added 14 to 23 ms at 1080 beside another session's GPU work, over the 12 ms gate, and about 4 ms in one fast cluster whose cause is unknown. The gate stays inconclusive (see The gate). At 4K a sorted layer alone takes the frame well under 30 fps. Rays and Rings cost less than Across at 4K because one side of their buffers is capped at 2048: Rays' line count, Rings' samples per ring.
- **Memory.** Per renderer (each Map slot, the export and each look preview): 63 to 127 MiB at 1080 and 167 to 476 MiB at 4K, the most for turning Across or after an Angle drag. See Memory, first turning-on and the party set rule.
- **GPU limit.** On a GPU whose largest target is under the frame's diagonal, lines are set slightly further apart (each line then covers slightly more than a pixel) rather than failing.

## What was not verified

- A quiet machine. Every timing ran beside other sessions' GPU work, so the gate has no trustworthy quiet reference yet.
- The party machine. The party set rule stands until it is timed there (see Timing on the party machine).
- Other GPUs, Windows and Linux. All runs were on one Apple Silicon Mac; the lowered GPU limits were simulated on it.
- A projector or LED wall. Rule 6 was judged on 1:1 crops of a 1080 frame on a laptop screen.
- Real footage or camera input. The Image rows use a synthetic smooth picture.
- Live mode with sound driving the sort controls.
- A true cold shader compile (see First shape switch).
