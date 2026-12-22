# Fluted Glass: installation note

Read this before putting Fluted Glass on a wall you will not be standing next to.

## The three Safety settings

Safety sits on the Fluted Glass controls. Randomize never changes it.

| | Gentle | Show (default) | Open |
|---|---|---|---|
| Contrast between ribs and field | capped at 0.20 | capped at 0.40 | no cap |
| Field flow | 1 cycle per second | 2.5 | no cap |
| Rib edge cycling | 3 Hz | 3 Hz | no cap |
| Colour drift | 0.05 turns a second | 0.12 | no cap |
| Thinnest rib drawn sharp | 3 px | 2 px | 2 px |
| Shortest breath | 8 s | 4 s | none |

Ribs thinner than the pixel floor fade into the average tint instead of shimmering. The loop never changes length. If the breath would move a rib edge faster than the setting allows, its swing shrinks. When a setting is limiting something, a one-line note under the Safety control says what.

## Viewing distance

Pick the tier by how far the audience is. As a guide, 16 cm between ribs (25 ribs across a 4 m wall) gives roughly this many cycles per degree. This is an estimate, not a measurement:

| Distance | Cycles per degree |
|---|---|
| 3 m | 0.33 |
| 10 m | 1.1 |
| 25 m | 2.7 |

Large high-contrast stripes are most provocative at around 1 to 4 cycles per degree, so a far audience is the case to be careful with.

## Which tier

- Gentle: far audiences, and any install that runs without someone watching it.
- Show: a room with someone at the controls.
- Open: only supervised, and only after you have looked at it on the real surface.

No setting is a certified photosensitivity test.

## What the caps do not cover

- They cover the loop's own motion only. Live links, MIDI and canvas drags on Flute width, Window, Breath and Pane split, and tempo-sync loops, can move ribs faster. A rate guard for these waits for Prism Rings stage 2.
- On a shape drawn tilted in Map (pinned or stage corners), Map draws the picture into a texture first, so Show's 2 px rib-width floor is not guaranteed on the squeezed far side of the shape. Map averages the picture there, so ribs that get too fine soften instead of shimmering. For a tilted surface use Gentle, or keep the ribs wider (a higher Flute width) until Map passes the squeeze to the instrument.

## Before the doors open

Choose the tier for the audience, check the readout line, and run Map's check on the real surface.
