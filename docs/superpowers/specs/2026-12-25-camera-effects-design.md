# Camera ideas: audit, 25 December 2026

Every idea from the TouchDesigner round, judged on what it adds to a show, what it costs, and whether it can fail in front of people.

| Idea | Verdict | Why |
| --- | --- | --- |
| Effects on the camera | **Built** | One rack for all of Camera, over any look or a plain Live feed. It uses Create's own effects, so there is one set to keep. |
| Depth and people as an effect | **Improved, built** | Not an effect of its own: a choice on the rack, *On* everything, people, background, near or far. It works with every effect. |
| Bodies as controllers | **Improved, built** | Movement, reach, arms, side to side and closeness come from the outline Camera already finds. No new model, no added delay. |
| Time displacement on the camera | Left out | It redraws earlier moments, which a camera does not have. The Time Slice look does this by keeping them. |
| Puppet, Conductor, Constellation | Later, after a test | They need hands and joints. First prove joint finding holds up with a crowd in club light; the outline does, joints may not. |
| Liquid (a 3D fluid) | Later | Smoke and Air Bender already cover much of it, and it is the heaviest to draw. |
| Echo room | Weak | Feedback on *Background* gets most of the way there. |
| Change look on the phrase | Good, later | Small and useful, but it belongs with Perform's clock, not in Camera alone. |
| Ableton Link | Good, later | It would replace tapping the tempo. It needs a native part, so it wants its own round of testing. |
| Syphon out | Unproven | No working Electron example found. Test it alone before promising it. |
| Node editor | No | It is another app. The rack and links cover what a show needs. |

## How it works

- Order: look, crossfade, effects, Output guard, Reverse cut, blackout. Effects can therefore never put light on people in Reverse or get past the guard.
- An effect that fails leaves the plain picture on the wall.
- The rack is kept as only the settings that differ from rest, inside Camera's settings, up to 24 KB. Past that, the screen says so.
- The biggest person leads. Reach and arms are measured from how that person stands, so they work near or far. A pose held for about 20 seconds becomes the new rest.
- Following people never turns a sound input on.

## Limits

- Several people standing close together read as one, so *Arms out* follows the group.
- With the camera itself moving, *Movement* reads high.
- Effects that repeat run on a 10 second loop.
