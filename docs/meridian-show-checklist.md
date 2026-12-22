# Meridian show checklist

Print this on one page. Meridian is alpha until party feedback is in.

## Day before (on the show Mac, from a repo checkout)

- [ ] This needs the source folder, `npm run build` and Playwright, so do it at home, never at the venue. It starts a second copy of the app and measures a set test show, not yours. With `--fullscreen` it takes over the second display.
- [ ] Close other apps, then run `caffeinate -i node scripts/soak-meridian.mjs --hours 0.25` and read the fps it prints. Quit it before you open the app for the show.

## Before doors

- [ ] Mac on power, sleep off, notifications off. Open Form & Field and switch to **Map**.
- [ ] Projector connected. In **Projector**, pick it, then press **Open output**. Check the refresh rate is 50 Hz or faster and the lines look sharp at full size. Single display? Choose the **Projector** and save the show first.
- [ ] Map shapes fit the surfaces. Press **Test grid** and **Identify**, then check each corner.
- [ ] Sound: in the **Sound** select of the "Sound and scenes" strip under the stage, choose the DJ input. Play music and watch the meters and light follow. No music yet? Use the test beat. (In Studio the Meridian panel says "Choose a sound input".)
- [ ] **Flash guard** is off by default, so Meridian shows at full brightness. If your audience needs it, turn it on deliberately before doors: **Turn on** under Safety in the Meridian panel for each Meridian layer a shape, scene or clip plays (on the wall this guards everything, other instruments and a Live playing Meridian included), and the **Output guard** button (Map: the whole wall while no guarded Meridian look is limiting it; Camera: every look, Meridian included). The status line reads "Flash guard on" when it is. The Map footer warns "Flash limiter unavailable" only when a guard you turned on cannot run; if you see it, fix it before doors. With the guards off the output is not unlimited: two basic whole-picture limiters have no switch and stay on (one on the Map wall, one in Camera's output window), but they are much coarser and do not replace the guards. None of it is a certified photosensitivity test.
- [ ] Press **Blackout**, then press it again to bring the picture back.
- [ ] Live (if used): aim the camera away from the projection and the lighting rig. Read the Live status line: "Movement only" means people are found from movement alone, so keep the beam and moving lights out of its view. Step in front and check shapes follow you.
- [ ] MIDI controller plugged in and learned (if used). Press each control once.
- [ ] Frame rate: close other apps. With your show on the wall and music playing for a few minutes, watch the status line: **Meridian detail reduced** after the projector's frame rate means Meridian is cutting glow and detail to keep up, and **dropped** counts late frames. Watch the wall too: motion should be smooth, with no stutter.
- [ ] Optional: turn on Installation mode so autopilot can run the show.

## During the set

- Evolve is calm and never resets. Leave it alone most of the time.
- Moves: **N** Next, **H** Hold, **D** Drop, **C** Collapse (in Live it is called **Gather**), **M** Mutate, **R** Reseed. Burst is a button. Keys **1 to 8** recall seed slots.
- Too busy: lower **Density** or **Speed**, or press **H** to hold the shape.
- Too plain: raise **Heat** or **Weight**, or press **N**.
- Music changes: use **Drop** or **Collapse**.
- Pulse phrases join without a gap; the Mark is Dense-only.

## If something goes wrong

- **Blackout** first. Breathe. Bring it back when ready.
- Picture frozen: check **Freeze** is not lit. Press it to release. Picture wrong but moving: press **R**.
- Picture slow: close other apps. Quality drops glow first; never line sharpness or Flash guard.
- Wall gone or crashed (it does not reopen by itself): if the output is still open press **Close output**, pick the screen in **Projector**, then press **Open output**.
- No sound response: check the **Sound** select, or use the test beat.
- Live shapes ignore people: check the camera is not covered, then close and reopen the Live output.
- Last resort: quit and reopen the app, restore the saved show, pick the **Projector**, press **Open output**. Faults are written as plain text to `installation-faults.log` in the app's data folder (`~/Library/Application Support`).

## After

- [ ] **Blackout**, **Close output**, quit the app.
- [ ] Save the show if you changed it.
- [ ] Write down what worked and what did not: frame rate, line width, camera position, anything odd.
- [ ] Tell us. Party feedback decides what changes next.
