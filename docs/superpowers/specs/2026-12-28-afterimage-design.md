# Afterimage: better echoes in Signal Melt, and a Create instrument

28 December 2026. Asked for: take notice of a reel, improve the live effect we have, and make an instrument of it. The choices were handed over.

## What the reel shows

[Angelo Isenia, "camera fx", 27 December 2026](https://www.instagram.com/angeloai/reel/DhdLc_aOZ6d/), studied frame by frame:

- The person is crisp black and white on black. All the colour belongs to the echoes.
- Poses follow each other about every tenth of a second and live a little over a second.
- Colour is age: orange, then magenta, then violet, then blue.
- A pose starts as a see-through wash with a hot outline. The wash goes first; the outline stays and breaks into scraps.

It is a source of ideas, not a target. The older roots are Marey's chronophotographs and Norman McLaren's *Pas de deux* (1968), where frames of backlit dancers were [printed up to 11 times](https://en.wikipedia.org/wiki/Pas_de_deux_(film)), each a little later.

## Approaches

1. **A new Camera look.** Clean, but leaves "the live effect we have" as it was.
2. **Improve Signal Melt's pose echoes** (chosen). It already keeps poses, and it was the crowd's favourite. Its other starts stay recognisable.
3. **A finish over any layer.** Finishes do not know where the person is, so there is no outline to keep.

For Create: a camera instrument would need footage and a history. Instead a drawn figure whose every echo is the same figure a moment earlier, worked out from time alone, so loops close exactly and any moment can be drawn by itself.

## What was built

**Signal Melt.** Sixteen poses of 960 × 540 (about 66 MB on the graphics card), taken only when people are found anew. Newer poses stand in front. New first start *Afterimage*; new sliders *Black and white body*, *Poses break up* and *Poses grow*. With the black-and-white body, the person is cut from the same camera frame their outline was found in, so the room does not show at the edges.

**Afterimage in Create.** Sixteen settings, nine looks, three figures (dancer, hands, bird). A pose's shape is worked out once and kept; only its colour changes after that.

## Measured (one Apple Silicon Mac, other apps running)

- Signal Melt, a dancing clip at real speed, before and after in turns: older starts 65–70 and 67 frames a second; *Afterimage* 56–60, because it looks for people more often (13–14 times a second, not 11–12).
- The instrument at 1080p: 7–9 ms a frame, Duet 11, Club 17. At 4K: 17–24 ms, Duet 31, Club 47. Before poses were kept: 17–51 ms and 59–161 ms.
- Average brightness moves at most 2.3% between two frames at 30 a second. All nine looks close their loop.

## Limits

- The Signal art check (`verify-signal.mjs`) had ten stale failures from when glow was added. The five about pose echoes work again; the ones that ask for a completely black edge still fail, before and after this work.
- Moving a slider that changes the pose redraws every kept pose, so dragging is heavier than playing.
- Not tried with a real camera, person or projector.
