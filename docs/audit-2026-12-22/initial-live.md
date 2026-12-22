# live: audit notes (Live, Meridian, Morphogen, installation)

Repo not modified. Scripts in SCRATCH: live-kal.tsx, live-kal2.tsx, live-wall.ts, live-misc.ts, live-g.ts.

1. P1  Kaleidoscope + any Live link crashes the whole operator page.
   src/live/modulate.ts:65 (liveTargetOptions), :57 (liveReactionLinks); called in render at src/ui/LiveLookControls.tsx:175; mounted by LivePanel.tsx:124 and MapLiveCard.tsx:65.
   modulate has no kaleidoscope section. Any saved link + choosing Kaleidoscope throws during render. No error boundary in src, so React unmounts the page. It is not a process crash, so watchStudioCrash does not reload it. In Camera, useLive's cleanup (useLive.ts:~104) also calls closeOutput, so the artwork window closes.
   The bad state is not saved (effects never run), so a relaunch recovers.
   RAN: function throws; LiveReactSection render throws for kaleidoscope only. Page unmount and output closing: traced (React behaviour).
2. P2  Kaleidoscope shows Paint's controls; its own six settings have no UI.
   src/ui/LiveLookControls.tsx:156 (Paint is the fallthrough branch). Controls were in LivePanel.tsx in e0772de; merge 936bba5 (22 Nov) dropped them when main had moved controls to LiveLookControls. Its message does not mention it.
   RAN: rendered control list; git history.
3. P2  Live Meridian through Map/Perform never hears music, though "Follow the music" is on by default.
   src/ui/useMap.ts:950 (reacts), src/map/messages.ts:213 (wallInputs; Perform uses it at src/perform/service.ts:455). Camera does it right: useLive.ts:21 followsMusic.
   RAN: wallInputs gives only tempo.beat/phase(/bpm). reacts expression copied from useMap gives false.
4. P2  A lost camera never returns by itself. src/live/source.ts:53. No retry, no camera devicechange listener. Traced.
5. P2  Signal Melt: a link on Cutout strength or Edge softness clears the look every frame. src/live/Signal.ts:182.
   RAN: LiveModulator output changes the key on 300 of 300 frames. clear() effect traced.
6. P3  Morphogen drops to lowest quality on a 30 Hz output. src/morphogen/governor.ts DisplayBudget caps at 16.7 ms.
   RAN: 33.3 ms frames -> 12 steps to 5, sim 576 to 432, bloom off in 1.6 s, never recovers. 16.7 and 20 ms hold top.
7. P3  Camera list refreshes only when a source reaches running (useLive.ts:144); MapLiveCard.tsx:23 on mount only. Traced.
8. P3  Camera open failure shows a raw name ("NotReadableError") and no retry. source.ts:16, LivePanel.tsx:92. Traced.
9. P3  Live output keeps the last signals for good if the studio page crashes. LiveOutput.tsx:34; MapOutput.tsx:136 clears after 500 ms. Traced.
10. P3 Saved Meridian moves (Hold form) not let go in Map/Perform. useLiveSettings.ts:~21, useMap.ts:350. Camera does: useLive.ts:68, live-output.ts:54. Traced.
11. P3 Movement strength depends on camera frame rate. paint-shaders.ts:47,80, smoke-shaders.ts:45,100 use flow-per-camera-frame * 30; source.ts:37 asks for 60 fps. Traced; size of effect not measured.

Checked OK: every slider key in Paint, Smoke, Relief, Signal, Strata tables is referenced by its look (name search, not a visual check). Default settings 3.5 KB of the 16 KB limit; links capped at 8 KB.
Not checked: SmokeCloud and its model files, MeridianControls, per-frame allocation over hours, anything needing a GPU, real camera, projector or MIDI.
