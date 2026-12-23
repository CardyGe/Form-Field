# Live looks: better pictures, and Reverse

Branch `live-looks`, from main 46f7386. Greg asked for every camera look to be "something you want to see at an art installation", for Smoke to go back to how it was, and for a reverse mode: camera on the far wall, person in front of the picture, nothing where their shadow is, the effect growing out of them.

## Rules
- Judge every look at its defaults AND at Greg's saved settings (Smoke Wispy + Forever, vividness 1; Paint fade 120 s; Signal Long exposure).
- `fluid.ts`, the kaleidoscope GLSL, the Morphogen engine, Meridian and StrataPass are shared with Studio instruments: their output there must not change.
- Reverse is off by default; old settings files load with it off.

## Reverse
- The camera sees the projection, so in reverse nothing may read it: the feed publishes a stand-in `camera`, and movement comes from the people mask only.
- Mirror is ignored; the still-person timeout and the empty-room comparison are bypassed.
- A distance field of the mask (nearest body point, distance, outward direction) is on the feed for every look. Updated only on a new mask.
- The body is cut out last, after glow and recolour, with a gap and hysteresis.
- Camera to wall: four corners, found automatically or dragged.
- No filled human shapes in the picture: the person finder could take them for people.

## Steps
- [ ] baseline ms/frame at 1080
- [ ] Smoke restored, then improved one thing at a time
- [ ] Reverse groundwork + closed-loop check (camera = last output, warped and delayed, dark figure on top)
- [ ] Paint / Morphogen / Relief / Kaleidoscope / Signal / Strata / Meridian
- [ ] UI, tests, checks, Studio pixel comparison, Live in Map with reverse, full-size views
