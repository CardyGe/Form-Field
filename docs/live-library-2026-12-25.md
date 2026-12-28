# The Camera library

In main since 25 December 2026, with depth, effects and people as controls. Greg asked for a library of live effects that is professional, artistic, runs well, and is easy but deep.

## Adding a look
1. An entry in `src/live/library.ts`: note, controls, starts, palette, what the bass and the beat move, and `hears` if it listens to sound by itself. Its panel, saved settings, repair and links come from that.
2. Its label in `LOOK_LABELS`, its class in `LiveRenderer`, a recipe in `scripts/make-look-thumbs.mjs` and its import in `src/ui/look-thumbs.ts`.
3. Extend `Lit` for the palette, bloom and highlight rolloff. `verify-live --only=library` picks the look up by itself.

## Rules
- Something answers within about a second. Standing still, moving fast and a crowd must each look different. An empty room is worth looking at. It works in Reverse.
- Settings with a full set of links must fit one 16 KB message (`tests/live-library.test.ts`).
- `hears` matters: without it the sound never reaches the artwork window or the Map wall.

## Real depth
- `native/depth-helper.swift` runs Depth Anything V2 Small (Apache-2.0, 364 x 210) on the CPU and Neural Engine only: on the graphics card it slowed drawing. `electron/depth.cjs` starts one helper for all windows, restarts it up to three times and stops it with the app. `npm run build:depth` builds it from pinned files into `build/depth`, which is not in git (49 MB); packaging does that by itself when it is missing.
- A look says `depth: true` in `library.ts` and reads `feed.depth`: r 0 far to 1 near, g how near the person is as a whole, b their own shape around 0, a the person. `depthGLSL` in `Depth.ts` has `depthAt` and `depthNormal`.
- The scale follows somebody coming nearer at once and forgets them over 20 s, so the picture does not pump.
- A texture may not even be bound while it is drawn into: WebGL drops the draw without a word on screen. The library checks look for that (`gl`).
- `node scripts/play-depth-looks.mjs <film> --looks=statue` plays a film through the real thing and saves pictures. `node scripts/verify-depth-packaged.mjs <people.mjpeg>` does it in the packaged app.
- Cost on an M5 Pro at 1080: a depth picture 6 to 8 ms on the Neural Engine, all five looks above 100 frames a second in the packaged app with people being found alongside. In `verify-live` they show 6 to 9 ms a frame, 6 of which is the check drawing its own pretend depth.

## Effects and people as controls
- `src/live/effects.ts` keeps the rack in `LiveSettings.effects`; `LiveRenderer.withEffects` hands the finished picture to Create's `StudioRenderer.treat`, in the same graphics context. A new effect in Create appears here by itself.
- `src/live/Bodies.ts` reads the people's outline and movement off a 64 x 36 copy and makes the `body.*` signals. They exist only where Camera is drawn, so they never travel between windows.
- Checks: `node scripts/verify-live.mjs --only=effects:`, `--only=people:` and `node scripts/verify-live-ui.mjs --only=effects`. On a film: `node scripts/play-depth-looks.mjs <film> --looks=feed --effects='{"on":"people","params":{"chromeAmount":1}}'`.

## Changing look
The last picture is held and the new look comes up over it in 0.7 s, once it is ready. Two looks never run at once. People carry over: person finding restarts only with another source. Meridian's flash limiter starts from the held picture, not from black.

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

## 28 December: Corridor, Voxels, Heat, Net

Four looks from two reels, on branch `depth-reel`. Design: [spec](superpowers/specs/2026-12-28-depth-reel-design.md).

- Measured with the Output guard off, a beat at 128 and the drawn test people: at most half a flash a second in any of the 16 starts, something on screen in an empty room from every one, and the gaps between lines exactly black with *Glow* at 0.
- About 8 ms a frame at 1080p on this Mac.
- Watched on three filmed clips with the real person and depth models, normal and Reverse.
- Not tried: a real room, a projector, a see-through screen, music through the room.
