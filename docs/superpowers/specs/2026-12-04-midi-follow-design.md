# MIDI follow: the knobs follow what you select (design for approval)

4 December 2026 · Form & Field, based on `main` (f59ecec) · branch `midi-follow` · Nothing in `src/` is built.

## Intent

Greg plays a MIDImix (24 knobs, 8 faders, 16 buttons, a master). Today Map uses only 6 knobs and 2 faders, Perform's knobs are fixed per zone (Speed, Colour, Audio), and there is no way to see or edit what a control does. He wants:

1. **Select something and the knobs are already useful.** In Map, select a shape. In Perform, select a clip. The knobs map themselves to the most useful settings of that instrument, with no set-up.
2. **See the map.** An overlay of the controller showing what each control does right now.
3. **Pin a control by hand.** Right-click a setting, choose Map MIDI, move a knob, and it is assigned.

Why: a live set has no time for menus. The hands should find the right setting, and the screen should say what they are on.

## Goals, non-goals, anti-goals

**Goals**
- All 24 knobs follow the selection, on Map and on Perform.
- One mapping, one pickup rule, one overlay, shared by both screens.
- A look that was good a minute ago is still good: a knob never makes the picture jump (pickup, as today).

**Non-goals**
- Faders and buttons. Perform keeps its faders (zone brightness) and amber and red launch buttons exactly as they are. Map keeps Fader 1 and 2 (brightness, soft edge). Faders 3–8 on Map stay unused for now.
- Other controllers. The MIDImix only; other devices keep MIDI learn through the `~` button.
- A new "controller layout" data format, per-instrument saved layouts, or layers of banks and pages.
- Changing Morphogen mode (Solo + Bank Right). When it is on it owns knob row 1 and the amber and red buttons, as today.

**Anti-goals** (a failure even if it technically works)
- A knob that jumps the picture, or moves two things at once.
- A mapping that changes under the hand mid-set without the overlay saying so.
- Anything that stops the picture, or changes tonight's installed app.

## What exists (read from the repo) 

- **Map auto-map** (`src/map/midimix.ts`, `src/ui/useMapMidi.ts`): `mapMidiBindings` picks up to 6 parameters for strips 1 and 2 from a candidate list per instrument, plus Fader 1 and 2. `MapMidiPickup` catches a value when the knob reaches it. Edits go through `setSourceLayer`, grouped into one undo step.
- **Pins** (`src/core/macros.ts`): `DEFAULT_PINS` gives each instrument 6–8 hand-chosen "most useful" settings; `pinsOf(layer)` returns the layer's own pins if the user changed them. Perform's on-screen **Live dials** (`src/perform/live-dials.ts`, `src/ui/LiveDials.tsx`) already show these for the selected clip (`liveTarget`) and edit the look in place with `setSourceLayer`.
- **Perform knobs** (`src/perform/midimix.ts`, `controls.ts`): knobs 0–2 per strip are Speed, Colour and Audio for zone `strip`, read by `service.ts`. `ControllerSurface.tsx` is a clickable copy of the MIDImix.
- **Links** (`src/ui/ParamLink.tsx`, `react-learn.ts`): the `~` button on a setting offers Sound, Beat, MIDI (learn). A MIDI link makes a signal drive a setting over a range. There is no right-click, no list of mappings, and the ⌘M map mode in the one-shell design was never built.
- **MIDI input** (`src/react/midi.ts`) is one shared Web MIDI object with `listen`, `learn` and `inject` (for checks).

## Approaches considered

1. **Widen what exists (chosen).** Extend Map's auto-map from 6 to 24 knob slots, built from pins plus Map's existing priorities. Perform uses the same code on the selected clip. The overlay and right-click pins are added on top. *Trade-off:* two screens share one mapping function, so the function must be pure and well tested; least risk, ships in stages.
2. **A new controller-layout system** (named layouts per instrument, saved overrides). *Trade-off:* cleanest in the long run, but touches every instrument and needs proving; too much before the 6 December party.
3. **Overlay and right-click first, auto-assign later.** *Trade-off:* quick, but the user maps every knob by hand, which is the thing he wants to stop doing.

## The design

### Stage 1: one mapping function, used by Map and Perform

A pure function turns **a layer** (and the pins it has) into up to 24 **knob slots**: `{ knob 0–23, key, label, min, max, step }`. Knob n is strip `n % 8`, row `floor(n / 8)`, matching the MIDImix.

**Layout. Row 1 (top) is the layer's pins**, in pin order, up to 8: the instrument's own most useful settings, which Greg already edits by pinning in Create. **Rows 2 and 3** are filled from the remaining adjustable settings, most useful first: Map's existing priority picks (character, motion, then colour and light, then finish amount), then the rest in the instrument's own order. Only settings that can safely be moved live are used: not structural, not momentary, not already driven by a link, and, on Perform, the same filter as `liveDefinitions` (which also excludes Meridian's safety settings). Slots with no setting stay empty, and a knob with no slot does nothing.

**Positions are stable.** The layout is built once from the instrument's fixed candidate list (pins first, then the priorities), after dropping settings that can never be moved live (structural, momentary, Meridian safety). Those drops compact the layout, because they never change mid-set. A setting that is *temporarily* unavailable (a link now drives it, the layer's value is held) leaves its knob **empty where it is**; nothing slides along. So a knob never changes job while you play.

Each slot also carries its **layer index**, since `setSourceLayer` needs it.

*Change from the earlier sketch:* rows are not "form, motion, light". Row 1 is pins, because those already exist, are tuned per instrument and are editable. Rows 2 and 3 are looser. This is my call, not agreed.

**Map.** The selected shape's front layer (`mapMidiLayer`), as today. Faders 1 and 2 are unchanged. Morphogen mode, when on, still owns the knobs it uses today (`withoutMorphogen`: all of knob row 1 and knob 8, the CCs listed by `midimixInputs`) and the amber and red buttons; those slots are dropped while it plays, on Map and on Perform alike, so one turn never moves two pictures.

**Perform.** The selected clip's look, using `liveTarget` (during a show, the focused zone's playing clip; otherwise the selected cell). Like Map, the 24 knobs map to the **front visible layer** of the look (`mapMidiLayer`), not every layer. Faders (zone brightness) and amber and red launch buttons are unchanged.

**The knobs are the clip's, always, on the Perform screen.** Greg's call: the faders and launch buttons stay, the knobs auto-assign. So hardware knobs 0–23 no longer play Speed, Colour and Audio per zone; those stay on the on-screen controller copy. With no usable target (nothing selected, an empty zone, Live, a video) the knobs are inert and the overlay says "Select a clip". They never fall back to another meaning, so a knob never changes job when the focus moves.

**When it works.** While the show runs, and also, with the show stopped, on the selected cell, so the layout can be tried before the show. Map's knob hook and Perform's must never both act: Map's stays off while Perform is the screen or the show runs, as it does now (`performService().running`), and Perform's listener takes the knobs when its screen is open.

**Pickup.** A knob changes a setting only after it reaches that setting's current value (or crosses it). The existing `MapMidiPickup`, keyed by knob not by CC. Switching the selection resets pickup, so selecting something new never makes it jump. Perform takes a turn as the same kind of saved edit that Live dials make (one edit a frame, one undo step per gesture).

**Shared looks.** A look shared by several zones moves in all of them, as Live dials already do; the overlay says so.

### Stage 2: the overlay

A picture of the MIDImix (reusing the shape of Perform's controller copy) that shows, for each of the 24 knobs, the setting name and its current value, with a faint ring for the value. Faders and buttons show their own jobs. Pinned (stage 3) slots are marked; empty slots are dim; a knob that is waiting to catch (pickup) shows where the real knob is against the value. It opens from the top bar's MIDI button and on a key (⌘M), on both Map and Perform, and is a panel that does not cover the stage. It follows the selection live. Short labels, no decoration.

### Stage 3: right-click Map MIDI

Right-click a setting (in Map's panel or Perform's Live dials) and choose **Map MIDI**. Move a knob: that knob is now pinned to that setting for that instrument kind.

**Data model.** A separate table in the show, `knob pins: instrument kind → knob number → setting key`. It does **not** edit the Create pins (`layer.macros`), which keep filling row 1. It applies the same on Map and Perform, to the layer being mapped (the front visible layer).

**Effect on the layout.** The layout is rebuilt with pinned settings taken out of the auto candidates and pinned knobs reserved; the auto settings then fill the remaining slots in order. So the setting that was on that knob moves to the next free slot, and nothing else changes. If a pinned setting is not available (linked, or a safety setting on Perform), its knob is empty, not reassigned.

A pinned knob can be cleared from the same menu or from the overlay. Pins are saved in the project (not in the browser) and are marked in the overlay. Only the MIDImix knobs can be pinned this way; other controllers keep MIDI learn on the `~` button.

## Constraints

- `main` stays untouched until Greg says to merge. Work is on branch `midi-follow` in its own folder; the app installed in `/Applications` is not changed by this work.
- No new dependencies. Web MIDI input stays non-system-exclusive.
- Losing the MIDImix leaves every value where it is; nothing stops the picture.
- The look of the overlay and menu follows the existing app (tight, plain, short labels).

## Testing

- The mapping function is pure and gets unit tests: layout per instrument kind (all 21), pins customised, a layer with few settings, filters (linked, structural, Meridian safety).
- Pickup tests, including a selection change.
- A check that drives the real app with `inject()` as the other MIDI checks do: select a shape, turn knob 1, see the setting move; select a clip in Perform, turn knob 1, see the look change; nothing selected, the old Speed, Colour and Audio still work.
- Existing `npm test` stays green.

## Left to the builder

- The exact priority order for rows 2 and 3 per instrument (start from the existing `CHARACTER` table and pins).
- The overlay's drawing details, and which key opens it if ⌘M is taken.
- How the knob-pin table is written into the project file, within the existing save format, and how older projects load (no table = no pins).
- Where the overlay opens from. The top bar has a MIDI button that opens the Sound and MIDI popover, and no ⌘M binding exists today; pick the least intrusive place and a free key.

## Open points for Greg (my calls, mark any you disagree with)

1. Row 1 is the pins; rows 2 and 3 are "most useful first", not form/motion/light.
2. On Perform the hardware knobs are *always* the clip's; with nothing selected they are inert (no fallback to Speed, Colour, Audio). Those three stay on screen only.
3. Perform's knobs also work with the show stopped, on the selected cell.
4. Positions never slide: a temporarily unavailable setting leaves its knob empty.
5. Perform maps the front visible layer only, like Map.
6. Knob pins (stage 3) are a separate table, per instrument kind, not the Create pins.
7. Map faders 3–8 stay unused for now.
