# benchmark: Form & Field vs MadMapper / Resolume / TouchDesigner / VDMX / Millumin (22 Dec 2026)
Method: official pages fetched with curl (../bench-pages), code read at ffd65a4, one tsx check (../bench-check.ts). App and competitor tools not run, so feel claims come from docs and code only.
Not usable as sources: Resolume support pages performance, sync, relocate, interface-layout, output (all returned one 8160-byte fallback page).

Ranked by value over effort. Code under "three VJ - Full Audit".
1 S  DEFECT: missing/unplayable video or failed look reads "Too heavy" in Perform. videoSlot.ts:135, compositor.ts:391-397 + stats failing/videos (~:880-892), service.ts:365-368, PerformGrid.tsx:136, PerformPanel.tsx:324; perform/* never reads failing or videos. checkSet ran with a missing video: nothing said. Find... only in MapVideoPanel.tsx:46. https://resolume.com/support/en/media-manager
2 S  Scene auto-move ("after N bars") has engine, file format, arming, no UI. types.ts:16, sequence.ts:7,46, PerformGrid.tsx:148, grid-edit.ts:77. Ran: due on beat 36. Map scenes have auto-advance (MapScenes.tsx). Do not name it Follow (tempo button). https://resolume.com/support/en/clips
3 S  Map arrow nudge = one undo step each. MapPanel.tsx:697-698, state.ts:30 (merges only stage corner), 100-step limit.
4 S  Map show has only .previous, replaced on every save (map.cjs:59-63); Create keeps 10 dated (main.cjs:56-69). https://docs.madmapper.com/madmapper/6/2.-the-interface/madmapper-preferences https://docs.derivative.ca/Preferences
5 S  Map Shape-tab SliderField commits on release, no typing/reset (MapDetails.tsx:51-59); Camera Slider no typing/reset (LiveLookControls.tsx:28). Map Effect tab already uses the full Parameter control. MIDImix faders 1-2 move Brightness/Soft edge live. https://resolume.com/support/en/parameters
6 S  Projector health: dropped hard-coded 0 (StatusLine.tsx:31), fps counts frames whose instruments were skipped (compositor.ts:651,840; playout.ts:155), governor text only from MapPanel.tsx:828. https://docs.derivative.ca/Perform_CHOP
7 S  No tempo nudge, +/-, /2, x2; BPM field disabled in a show (Clock.tsx:80). https://resolume.com/support/en/bpm https://docs.vidvox.net/vdmx/vdmx_plugins.html
8 M  Map zoom/pan and typed X/Y/W/H: specced (map-feel Phase 4), not built.
9 S-M Freeze button only in Map (MapPanel.tsx:895), Perform can only turn it off (PerformPanel.tsx:317); a trigger can toggle it (useMap.ts:970). Frozen, a look not yet ready is never drawn (compositor.ts "if (!draw) continue"), so its launch slides and would read "Too heavy".
10 S Layer solo in Create: eye only (App.tsx:786,862). https://resolume.com/support/en/layers
11 M Perform cells are stills; none for video/camera, none made in a show (PerformGrid.tsx:57, lookPreviews.ts:128). Library tiles play on hover.
12 M Hold-to-play clip: Red is a brightness burst only (controls.ts:111-115). https://resolume.com/support/en/clips
Not now: Syphon out (node-syphon README shows zero-copy for receiving; its server examples use publishImageData; zero-copy output from Electron unproven).
Checked, no gap worth building: crossfade curves, test grid, search, takeover, display loss, edge blending for one projector.
