# The Camera library

Branch `live-library`, from main 153c4b4. Greg asked for a library of live effects that is professional, artistic, runs well, and is easy but deep.

## Adding a look
1. An entry in `src/live/library.ts`: note, controls, starts, palette, what the bass and the beat move, and `hears` if it listens to sound by itself. Its panel, saved settings, repair and links come from that.
2. Its label in `LOOK_LABELS`, its class in `LiveRenderer`, a recipe in `scripts/make-look-thumbs.mjs` and its import in `src/ui/look-thumbs.ts`.
3. Extend `Lit` for the palette, bloom and highlight rolloff. `verify-live --only=library` picks the look up by itself.

## Rules
- Something answers within about a second. Standing still, moving fast and a crowd must each look different. An empty room is worth looking at. It works in Reverse.
- Settings with a full set of links must fit one 16 KB message (`tests/live-library.test.ts`).
- `hears` matters: without it the sound never reaches the artwork window or the Map wall.

## Changing look
The last picture is held and the new look comes up over it in 0.7 s, once it is ready. Two looks never run at once. Meridian's flash limiter starts from the held picture, not from black.

## Where the ideas come from
- Shadows: Olafur Eliasson, Your uncertain shadow (colour), 2010
- Time Slice: slit-scan photography (Golan Levin's catalogue)
- Garden: teamLab, Flowers and People
- Pool: Evan Wallace, Rendering realtime caustics in WebGL
- Mirrors draw more people in than any other display: Müller and others, Looking Glass, 2012

## Cost
A whole frame at 1920 x 1080 with eight people, on Greg's Mac: Strings 1.0, Pool 1.5, Time Slice 1.7, Shadows 2.0, Dust 2.4, Garden 2.4 ms (Paint 0.8, Strata 2.4 to 3.2). The first time a look is ever chosen, building its shaders took up to 0.4 s.

## Not tested
Drawn people only: no real person, camera, room sound or projector.
