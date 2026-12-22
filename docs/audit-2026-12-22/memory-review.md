# Memory follow-up

The six-minute gate failed its existing slope criterion. This is a measured failure, not proof of an unbounded leak: post-warmup wall/GPU endpoints were 591→592 MB and 367→351 MB, while scene changes, warming and restart made samples fluctuate. Do not relax the gate from these observations.

Source review found the compositor renderer pool capped at 24, armed sources capped at eight, and explicit renderer/texture/context teardown on eviction. The run created 173 instrument contexts and intentionally released 149, leaving 24. Normal playing Smoke Cloud uses advanceLive, which does not allocate exact-render checkpoints; exact checkpoints cap at six. Shared particle arrays and GPU resources remain until owning renderer disposal. Other inspected caches are bounded or pruned.

A small CPU retention issue remains: StudioRenderer.strataHolds retains entries for fresh layer IDs without pruning during prepare. It cannot explain the fixed fixture's GPU trend and has not been changed in this pass.

Next diagnostic: compare memory at the same scene boundary across repeated complete cycles, separating restart epochs and recording slot IDs/count and per-renderer texture/program counts. Rising process footprint with stable resource counts points toward JS retention or driver reuse; growing resource counts identifies an owning path. A longer controlled rehearsal is still required.
