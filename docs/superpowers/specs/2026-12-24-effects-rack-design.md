# Effects rack

**Why.** Adding and adjusting effects is slow and jumpy: an added effect comes on at full, every adjustment is list → page → back,
and seven of 32 effects fit the picker. Greg asked for "massive improvements", with added effects starting at 0% and the layout
taking after Artefact (library beside an Active Rack whose cards open in place).

**What others do.** Resolume: Alt-drop adds an effect at zero opacity, and users have asked for that as the default; favourites; copy and
paste of a whole set. Resolve: resting on an effect shows it in the viewer before it is applied. Artefact: a tile is also a fader.

**Design**
- *Adding.* An effect arrives with its opening look and its amount at 0, so the picture does not change. The slider fades it in; the switch takes it straight to its usual amount.
- *Rack* (inspector, Create and Map). One row per effect: name, amount, switch. The name opens the settings under the row, one at a time. Open rows offer Vary, Reset and Remove. The head has one switch for all effects and a menu to copy, paste and clear. Alt-click a switch to see one effect alone, as the layer eye does.
- *Library.* An Effects chip beside Instruments and Presets, for Create and Map: thumbnails, search, favourites. Click adds, dragging right fades in. In Create, resting on a tile shows the effect in the viewer; it never reaches the wall, undo or the file.
- *Saved.* `layer.rack` names the effects added, and what each switch puts back (amount and motion). An effect parked at 0% is still there after a restart. The renderer never reads it, and changing it does not restart a playing clip.

**Order (25 Dec).** The rack lists effects in the order they work, and a row is dragged by its name to move it. `layer.order` holds the
sequence only when it is not the usual one, so a layer nobody rearranged draws exactly as before. The renderer cuts a chosen order into
runs that each keep the usual order, and draws each run with the passes it already had, the other effects at rest (`rendering/effect-chain.ts`).
Each extra run costs one more full-frame pass. Time displacement, Feedback and Datamosh replay the layer's source, so they stay first.
Moving an effect never restarts a playing clip. `scripts/verify-effect-order.mjs` compares rearranged pictures with one effect put on a file of the other.

**Not done.** Using one effect twice on a layer: each has one set of settings.

**Approaches.** (a) Restyle the drill-in pages: keeps the extra clicks. (b) Picker as a pop-over: hides the picture being judged.
(c) Library beside the rack: chosen; both stay on screen, and it is the one library every workspace already has.
