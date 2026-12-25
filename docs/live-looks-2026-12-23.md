# Live looks: better pictures, and Reverse

Branch `live-looks`, from main 46f7386. Greg asked for every camera look to be "something you want to see at an art installation", for Smoke to go back to how it was, and for a reverse mode: camera on the far wall, person in front of the picture, nothing where their shadow is, the effect growing out of them.

## Rules
- Judge every look at its defaults AND at Greg's saved settings (Smoke Wispy + Forever, vividness 1; Paint fade 120 s; Signal Long exposure).
- `fluid.ts`, the kaleidoscope GLSL, the Morphogen engine, Meridian and StrataPass are shared with Studio instruments: their output there must not change.
- Reverse is off by default; old settings files load with it off.

## Reverse
- For a camera and projector behind people, facing the wall. In Camera only: Map forces it off (`liveSlot.ts`).
- The AI person finder is no use here: it takes the projected picture for people, cuts holes in an empty wall, and the holes then hold themselves open. `WallShadow.ts` works out what the bare wall must look like now, from what was just shown and the measured dark, white and delay, and takes whatever does not match for somebody in the way. About 1 ms a frame.
- It needs the four corners and the levels. Both are measured each time the output opens in Reverse: the wall goes dark, then white, for about three seconds. Corners set by hand are kept if they agree, or if the camera saw nothing.
- No look may read the camera in Reverse: the feed publishes a stand-in, and movement comes from the mask.
- The still-person timeout and the empty-room comparison do not apply, and are hidden. Mirror goes the same way once the camera is lined up with the wall; until then it works as usual, for a camera that faces the people.
- `BodyField.ts`: a distance field of the mask (distance, outward direction) on the feed for every look, made only on a new mask. The body is cut out last, with a gap, and ahead of people who are walking by the camera's delay.
- Looks that are dark without anyone get a slow wandering light on an empty wall.

## Tested
Simulated light, photos of people and a pretend camera only. Not yet tried with a real camera, projector or person. Expected weak spots: clothes close to the wall's brightness, room lights that move, a camera far from the projector's lens. If a room defeats it, an infrared camera and light is the way out.
