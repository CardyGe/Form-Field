# Four instruments from Nonestica's page: Arabesque, Blacklight, Rosettes, Op Fold

28 December 2026. Asked for: study [@nonestica.dreams](https://www.instagram.com/nonestica.dreams/), research how the work is made, plan, audit the plan, and build the best ones as instruments ready for an installation. The choices were handed over.

## What is on the page

Twelve posts, 30 clips, studied as contact sheets and frame by frame. About half is phone footage of shows. These are the pieces shown clean:

| Post | What it is | How it moves |
| --- | --- | --- |
| [Tapestry, the reel Greg sent](https://www.instagram.com/reel/DheeMAoyXqq/) | A cloth printed with dense mirrored line drawing, lit by a projector | Zones of colour pass over the lines; only some parts light at a time |
| [After Effects piece](https://www.instagram.com/reel/DL-RcgPsCql/) | Mirrored ornament on black, gold outline, shaded fill | Grows from dots to flowers to a full lace, sinks to nothing, starts again as another drawing while slowly zooming in |
| [Rosettes](https://www.instagram.com/reel/DOMVsmIEmta/) | A honeycomb of ringed flowers in green and magenta, white where they meet | All alike at first; each drifts its own way into rings, lace or a star |
| [Black and white](https://www.instagram.com/reel/DGYsvdGvOtv/) | Four panels of stripes, corners, dashes and weave at every scale | Folds slide through each other without a cut |
| [Amber](https://www.instagram.com/reel/DXcAezYjWRI/) | Banded inlay, like wood or enamel, that keeps to a hidden grid | Shapes join and part; the bands bunch up at the seams |
| [Grey squares](https://www.instagram.com/reel/DPhE8TnAf8X/) | A grid of nested squares and dots | Cells fade between tones |
| [Twin bloom](https://www.instagram.com/reel/DAHHor7vB9H/) | Mirrored, furry, colour-cycled | Looks like processed footage |

## How they are made

What can be shown: Resolume is on the screens in several clips, and the caption of the ornament piece says "Playing with after effects again". Nothing public was found that explains the method or names influences, and the page does not say which clips the artist made. The rest is read from the pictures:

- Ornament: a mirrored tile over a height map, with the cut-off level sweeping up and down.
- Rosettes: ring waves around honeycomb centres. The best-known relative is [the zone plate](https://cs.uwaterloo.ca/~csk/other/alias/), whose rings sampled on a grid turn into a field of circles.
- Black and white: [a fold (absolute value), a shift and a scale, repeated](https://aeoden96-github-io.pages.dev/experiments/volumetric-fractal).
- Amber: grid noise cut into many bands, close to [domain warping](https://iquilezles.org/articles/warp).

## Approaches

1. **Copy the clips.** Rejected: they are a source of ideas, not a target.
2. **Feedback, as in Resolume.** Rejected: no exact loop, and an export would differ from the stage.
3. **Each picture worked out from time alone** (chosen). Loops close, any moment can be drawn by itself, export matches the stage, and every step can be a dial.

## The plan, audited

- **Grey squares left out.** Dot Lattice and Graphic Patterns already cover it.
- **Twin bloom left out.** It depends on footage; an imitation would be a weak one.
- **Rosettes do not use real sampling errors**, though that is likely the origin: the picture would change between preview, wall and export.
- **Ornament swaps its drawing only while a spot is empty**, so nothing pops. The number of growths per loop is whole.
- **Op Fold gets fine quickly.** Each fold knows how small it has made things and fades to its average before it is finer than a pixel; otherwise it would shimmer on a wall.
- **Large areas turning light and dark** are a flashing risk in Arabesque and Op Fold. Starting looks are slow, the rates are counted by Check Set, and the flashing is measured.
- **Overlap:** Kaleidoscope has mirrored tiles but nothing that grows; Agate has rings round points, not bands on a grid.

## Built, 28 December 2026

Four instruments, eight looks each: Arabesque, Blacklight, Rosettes, Op Fold.

**Inlay was built and cut.** After three real attempts it still read as soft blobs beside the reference, and Agate and Strata already cover banded stone.

Measured:

- **Speed:** 5–11 ms at 1080p, 10–26 ms at 4K, on this Mac (`scripts/bench-instruments.mjs`).
- **Loops:** all 32 looks close, and so do odd and backwards counts of every cycle control (`scripts/verify-loop-seam.mjs`). This found a jump in Rosettes at odd Flow; its beads now take whole steps of their own.
- **Flashes:** counted in 32×18 areas over a 10 s loop, with a counter first proved on a fake 5-a-second strobe. Over 3 a second: Spinning Wall in 5% of the frame, Ember Script in 3%, Op Fold's Black and White and Weave in 1%. Everything else none.
- **Motion 0:** two moments of each instrument are identical, value for value.

Found by looking and fixed: Rosettes cut a straight edge at full Swell; Op Fold pieces re-cut themselves mid-slide; Arabesque showed hard cuts where two flowers met.

Limits:

- Shorter clips and higher counts raise the flash rate. The Check Set warns, by measured factors, for Arabesque's Growths and Turns, Blacklight's Passes, and Op Fold's Run, Moves and Slide. It is an estimate.
- Op Fold's finest stripes turn to even grey below a pixel, on purpose, instead of shimmering.
- Not tried on a real projector or with real music.

## Second round, 28 December 2026

Greg's notes on the first round: Arabesque has too much black and wants a Moorish feel; Blacklight needs an obvious way to change the pattern, and more of them; Op Fold should play more; and a slider such as Colour must not push the controls around, anywhere in the app.

- **Arabesque:** star-and-cross tilework behind the growth (*Tilework*), and the next growth starts before the last has sunk (*Overlap*). Three looks more.
- **Blacklight:** 25 drawings in place of 8, in ten families under *Pattern*. *Shuffle* swaps the patches one by one as it turns, without restarting a clip; *Redraws* swaps patches during the loop. A second colour and a *Fill* in every drawing. Five looks more.
- **Op Fold:** *Shape* (sheet, diamond, wheel, tunnel), *Pattern* (eight printed fills, or mixed), *Fly* and *Bulge*. Seven looks more.
- **Controls that wait on a slider keep their place, dimmed** (`src/core/steady.ts`). They can be set ready before they wake. Only a menu brings settings in or takes them away. Limit notes have a reserved space. `tests/steady.test.ts` tries every slider of every instrument and effect; `scripts/verify-steady.mjs` measures the places in the real app, and `scripts/verify-steady-screens.mjs` drags every slider on Create, Map and Camera.

Measured again:

- **Black:** the blackest moment of any Arabesque look has 23% of the frame black, wide or tall.
- **Loops:** all looks close, also with odd and backwards counts. **Motion 0** is identical, value for value.
- **Flashes** over 3 a second, share of the frame: Hypno Swirls and Big Flower 8%, Paper Tunnel 6%, all others under 3%.
- **Speed:** 6–15 ms at 1080p. At 4K Blacklight and Op Fold take 14–21 ms; Arabesque takes 25–36 ms, so about 30 frames a second.

## Third round, 29 December 2026

Greg: "a few more passes on them. More options on the first one too. It's a bit samey."

The cause in Arabesque was structure: every look was one round flower on one grid over one tile. So the new controls change what is drawn and how it is laid out, not how it is tinted.

- **Arabesque:** *Drawing* (six, or mixed), *Vary*, *Layout* (three flat, three bent), *Wall* (five), *Uneven*, *Fly*. The next growth now stands between the others. All 16 looks differ in drawing, layout or wall. The honeycomb tiles no longer break at their edges.
- **Rosettes:** *Shape*, *Layout*, *Fly*. Five looks more.
- **Op Fold:** *Shuffle*, Stars and Eyes under *Pattern*, and every flat look has its own folds. A very large piece is never left plain; this alone also changes files saved before.
- **Blacklight:** *Echoes* fills the bare wall round each drawing; the scales are redrawn.
- The bent layouts share `src/rendering/tile-map.ts`. They keep every angle, so nothing is squashed.

## Fourth round, 29 December 2026

Greg: "keep going, a few more passes on them."

- **Arabesque:** *Made of*. All 16 looks had the same glowing outline; plaster, gold, stained glass and cut paper light the same drawing in four other ways. The light keeps its direction on the wall in the bent layouts too.
- **Blacklight:** *Layout* and *Fly*. It was the only one of the four with a single arrangement. Two new families, Charms and Creatures. The rings stay while a patch is redrawn, so there is no black square.
- **Rosettes:** *Sizes* and *Relief*. Mended: a cut below the middle of the whirl, needles in the hearts, and hard-edged patches of colour. The last also softens colours in files saved before.
- **Op Fold:** *Lift*, and Cubes, Basket and Spirals under *Pattern*. Dots, eyes, stars and triangles no longer tear on leaning pieces; files saved before get this too.
- Thirteen looks more. New menu entries stand at the end, and what Mixed and Everything deal is unchanged, so older files keep their pictures.
