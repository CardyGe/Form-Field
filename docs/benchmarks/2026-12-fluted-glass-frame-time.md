# Fluted Glass: frame time

**Result: the gate passes.** The default look, Marble Glass, takes 3.4 to 3.6 ms per frame at 1080p (limit 12 ms). All six looks take 3.4 to 3.6 ms. No shader change was needed.

Measured 2026-12-03 on one machine. Nothing here says how the instrument behaves on any other machine. The raw output is in `work/bench/base-*.json`, which is local and not committed.

## Machine and load

| | |
|---|---|
| Machine | Apple M5 Pro, 15 CPU cores, 24 GB, macOS 26.6.2 (Darwin 25.6.0) |
| Renderer | ANGLE Metal, Electron 45.2.3 |
| Load average (1 min) | 1.34 before the first run, 1.67 before the 4K run, 1.82 after the last |
| Other processes | One Electron app from another checkout was open, using about 17% CPU (renderer) and 11% (GPU helper) when sampled before the runs. Nothing else over 5% |

By the rule in the kaleidoscope file (load at most 2 at launch, other processes under 200% CPU, no other GPU process at 5% or more) the machine counts as quiet, except for the one idle Electron GPU helper at 11%, which was left running.

## Results

`npm run bench -- --case <id> --size 1080p --frames 300`. Each case is warmed for 2.5 s, then 300 timed frames, one full draw to the screen target per frame, synchronised by a pixel read.

### 1080p, all six looks (ms per frame, 300 frames)

| Look | Median | p95 | Max |
|---|---|---|---|
| Marble Glass | 3.60 | 4.80 | 5.80 |
| Glacier | 3.60 | 4.90 | 5.30 |
| Indigo Ink | 3.40 | 3.70 | 4.70 |
| Neon Ribs | 3.50 | 3.90 | 4.90 |
| Moss Gold | 3.50 | 3.70 | 4.50 |
| Pastel Calm | 3.50 | 3.70 | 4.50 |

### Gate: Marble Glass at 1080p, repeated

| Run | Median | p95 | Max |
|---|---|---|---|
| 1 (in the six-look run above) | 3.60 | 4.80 | 5.80 |
| 2 (alone) | 3.50 | 3.70 | 4.30 |
| 3 (alone) | 3.40 | 3.80 | 4.80 |

Limit: median at most 12 ms. The worst p95 of any run is 4.9 ms, also under 12.

### 4K, not gated

| Look | Median | p95 | Max |
|---|---|---|---|
| Marble Glass, 3840 x 2160 | 13.90 | 14.50 | 15.20 |

Four times the pixels cost about four times the time (13.9 against 3.5 ms), as a shader bound by per-pixel work should. The app caps Live output at 1080p today, so this is for reference.

## Notes

- Timings are coarsened to 0.1 ms by `performance.now()`.
- The shader was not touched, so the three speed-up steps in the plan were not tried.
- The first draw of a look costs 8 to 19 ms and compiling the program costs 20 to 140 ms (the first case pays for the cold shader cache). That is a one-off at load, not per frame.
