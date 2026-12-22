# electron: findings (scripts in ../electron/)
1 P1 No single-instance lock. main.cjs:26-39 sets one shared userData folder; no requestSingleInstanceLock anywhere.
  - Create: copy B takes its one recovery backup at its first save, ~0.7 s after launch (preserveExistingAutosave is once per session; App.tsx:446 autosaves on ready).
    App.tsx:505 ALWAYS writes B's in-memory project at close. Work in A, quit A, quit B -> autosave is B's old project; A's is in no recovery file. (traced)
  - Map: any edit in B writes B's whole old show over A's (one .previous, gone at B's next save). (traced)
  - Exports: two.cjs ran it: B's launch marks A's running job "interrupted" on disk, B may start a second export, index.json loses a job (3 made, 2 listed).
  Fix: after setPath, `if (!app.requestSingleInstanceLock()) app.quit()` (and skip whenReady work); second-instance -> show/focus the studio window.
2 P2 Opaque exports repeat the second-to-last column/row in place of the last. export-manager.cjs:167 geq lacks interpolation=nearest; seam-check.cjs has it with a comment
  naming this exact ffmpeg fault, so "Tile edges clean" is measured on different pixels from the file. exp.cjs through buildEncodingArgs: 16px ramp ends 59805,61793,61793; nearest gives 63701.
3 P2 Output display falls back to the laptop and stays there. settings.ts:348 / useLive.ts:66,76-78,159-161 / useMap.ts:717-721. Live also SAVES it. live.cjs openOn has no `framed` (map.cjs:276 does).
  disp.mts: 7 -> unplugged 1 -> replugged 1.
4 P2 Red close button takes the projector down unasked; Cmd-Q asks. main.cjs window 'close' -> requestClose -> 'closed' closes both outputs. quitAllowed only in quitFromMenu. (traced)
5 P2 No power blocker during export. (traced; actual sleep not run)
6 P3 geq/filter threads: 4K opaque 1668 -> 633 ms/frame ProRes, 1547 -> 546 HAP Q, decoded output md5-identical with filter_threads 0 + zscale threads=1. (det.cjs). threads 0 alone changes the pixels.
7 P3 Map Save as always offers Untitled.formshow (map.cjs saveShow). Create's uses own path.
8 P3 Unresumable jobs keep a Resume button, fill the 3 slots (dead.cjs; App.tsx:897).
9 P3 Camera settings edited < 500 ms before quitting are lost: no onBeforeClose in useLive/useLiveSettings. (traced)
10 P3 Unreadable export index.json stops the whole app starting (dead.cjs for the rejection; main.cjs whenReady catch -> quit traced).
Refuted: LayerKind lists out of sync (30/30 accepted); Live settings size (3.5 KB of 16); signals overflow (filtered to used); Readable.toWeb cancel crash (300 cancelled reads clean);
 exFAT saves (ok on a disk image); microphone usage key (Electron's default plist has it); missing extraResources docs (all exist); Map Cmd-S into a refused file (Map always uses Save as).
