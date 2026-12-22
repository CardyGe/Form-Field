# perform: findings (scripts in ../perform/: a.mts, b.mts, audio.mts, audio2.mts, sweep.mts, cost.mts)

1. [P1] Mac sleep splits the clock the two windows share. src/ui/MapOutput.tsx:140, src/perform/service.ts:684,705 (also ControllerSurface.tsx:57, PerformPanel.tsx:45).
   App open, lid closed for the trip, lid opened, Open output, Start show. Each page's timeOrigin is fixed at load as wall time minus mach_absolute_time, which stops in sleep
   (read in Chromium 156.0.8078.80 source, the version Electron 45.2.3 names). The wall is ahead by the sleep length, so every launch is overdue on arrival.
   Sim, wall +1 h: a press due in 1283 ms landed after 17 ms. Wall -1 h (studio page reloaded after a sleep, older wall still open): never landed in 12 s, 7 re-sends.
   Fix: Date.now() in all four places; in the service origin = () => Date.now() - performance.now(). Not run on a slept Mac.
2. [P1] Sound input never comes back after replug. audio.ts:178, engine.ts:60, ReactControls.tsx:49-51,63.
   Ran with fake devices: ended -> lost; devicechange + new listener -> still lost, getUserMedia called once. Text says "Reconnect it". Re-picking the same option fires no change event: must pick Off, then the device.
   Same path for missing (saved device absent at launch). refused has no Perform notice (service.ts:371).
   Fix: engine listens for devicechange, and if state is lost/missing and the saved device is listed, applyAudio(). Add refused to the notice list.
3. [P2] Smoke Cloud and Packed Tiles' Audio highlight get no sound on the wall. messages.ts:218-221. wallInputs adds the Ember inputs only for kind scope; smokecloud (cloudResponse default .6) and usesTileLightAudio are missing. show-reacts.ts:6 also omits tile audio.
   Ran: wallInputs for both = tempo.beat, tempo.phase, tempo.bpm only. Compositor passes only those to the renderer. Fix: use usesEmberSmokeAudio / usesTileLightAudio in both files.
4. [P2] MIDI Start during a show: beat stays out of phase. tempo.ts:101,300,356. Ran: Start pressed 10.37 s after Start show; on every true beat the app reads .75. Stop, 3.21 s, Start: .417. "This is the 1" moves whole beats only, so cannot repair it.
   Fix: on takeover keep the MIDI tick position within the beat, carry only the whole count. Existing "no beat jump" tests cover Tap->Follow and may need a view.
5. [P2] MIDI clock chosen with MIDI controllers unticked (default): beat stands still, no message. engine.ts:80, midi.ts:91. Ran: 48 ticks -> 0 beats; ticked -> 2. Fix: setPrefs tempo midi also sets midi true, as Learn does.
6. [P2] "Follow the beat" (default outside a show) runs up to double speed with strong off-beat bass at about 120 BPM or below. beat.ts:31, tempo.ts:131. Every onset 0.25 s apart re-anchors and rounds the count up.
   Ran on synthetic audio: off-beat .4 vs kick .55: 100/110/118 BPM -> 1.97/2.00/2.01x, 125 -> 1.40x. .3: 1.13x at 100, 1.48x at 118. .2 and below: 1.0x. BPM readout stays about right. Fix: once a tempo is trusted, ignore onsets far from a beat.
7. [P2] Highs reaction weak at normal level. features.ts:45. Shared floor 2e-3 is above the highs' real size. Ran, pink noise: highs peak .41 at -20 dBFS rms, .21 at -26, .10 at -32; mids .69 at -26, .34 at -32. Synthetic techno lower (.14 at -20). Bass, level reach 1 to about -40.
   Fix: per-band floor (highs about 1e-4, mids about 5e-4). Changes how saved highs links look: Greg's call.
8. [P2] Two ports sending MIDI clock double the tempo. midi.ts:91,133. Ran on TempoClock: 120 reads 240, 20 beats in 5 s. Fix: take clock from the first port that ticks until it is silent 2 s.
9. [P2] Start sent while MIDI clock leads (or Stop+Start inside one frame): count drops to 0, scene follow stalls. tempo.ts:356. Ran: followAt 48, beats 24 after 24 more beats, still scene 0; without it scene 1. Fix: in a MIDI show restart the beat, keep the whole count.
10. [P2] Studio stall of 240 ms+ under MIDI clock gives a wrong BPM for about a second. midi.ts:91, tempo.ts:363. Ran: 650 ms stall at 120 -> 148 to 240 by tick spacing; 300 -> 142; 240 -> 111. Fix: stamp with e.timeStamp.
11. [P3] MIDI clock beat is a 1/24 staircase, so a queued launch is cancelled and re-sent nearly every other frame. tempo.ts:104,377; service.ts:579. Ran: 96 launches + 96 cancels for one press in 7 s (steady clock: 1 + 1). It still landed once. Fix: interpolate since the last tick, capped at one tick.
12. [P3] Hand pins outside the Live dials cannot be cleared in Perform. LiveDials.tsx:39, MapEffectTab.tsx:84, MidiOverlay.tsx:40. Only those two offer the pin menu; overlay cells have none. A pin on a setting not on a Live dial needs a Map shape playing that instrument. Traced. Fix: right-click Clear on overlay cells.
13. [P3] Knob sticks at full on Oil Lens aspect. midimix.ts:126-128 (src/map). min+(max-min) is 1.8000000000000003, the reducer clamps to 1.8, pickup is lost and its target sits above 1. Ran: full turn, back down in steps of 5 -> stays 1.8. 1,394 slot sweeps (697 slots, slow and fast), only this failed; four more settings overshoot but were not on a default knob. Fix: clamp raw to max.
14. [P3] Deleting a scene above the selected cell moves the selection to another scene's clip. PerformPanel.tsx removeScene/selected. Show stopped: select row 3, delete row 1; the row index stays, so dials, knobs and a library click act on the next scene. Traced. Fix: clear or shift selected in removeScene.
15. [P3] Resync outside a show only moves the four beat lights. Clock.tsx:52,64. barOffset is read nowhere else outside Perform (grep), so Map's tempo-locked loops ignore it, though the tip says "The bar starts on this beat". Traced.

Left out of the 15: note held when a MIDI device is unplugged stays at 1 (ran, midi.ts:80-84); top bar says "No MIDI" on Perform with a MIDImix connected until something starts the engine (traced, engine.ts:216); a clock already running with no Start never leads (tempo.ts:361, commented decision).

651 ms stall: NOT explained. The soak script measures wall-window frame gaps and I saw no edits in the part I read, so autosave is an unlikely cause. Save/stringify costs: 7 ms autosave and 6 ms accept check with a 20 MB image, 40 looks. I found no periodic whole-show serialisation in useMap or the service.
