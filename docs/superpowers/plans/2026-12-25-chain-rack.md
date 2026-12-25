# Chain rack, first playable build

> **For agentic workers:** executed natively in this session with superpowers:executing-plans. Greg approved starting on 25 December ("yes start"), so there is no separate plan review.

**Goal:** Create gets the rack of vertical devices at the bottom, with eight ready-made dials per instrument and effect that the MIDImix plays as soon as a device is selected.

**Architecture:** Pure rack logic in `src/rack/` (devices, dials, knobs, pickup). React in `src/ui/rack/`, which reuses today's settings sections and restyles them as cells. One hook lets the MIDImix play Create. Map, Perform and Camera are untouched.

**Tech stack:** React 19, TypeScript, existing `finish-rack.ts`, `macros.ts`, `midi-follow-store.ts`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-25-chain-design.md`

## Global constraints
- Text 11 px or more; hit areas 24 px or more; contrast 4.5:1; short labels; nothing decorative.
- Pressing a slider or touching a knob never jumps the picture. Effects are added at 0%.
- Old files keep opening. Only additive, optional fields. Today's panel stays available from View.
- Blackout, guard and Output stay visible. One drag is one undo step.
- `knobLayout`, `MapMidiPickup`, Map and Perform behave exactly as before.

## Decisions
- **Dial sets:** ready-made ones are a table in code. Changed ones are kept by the app per instrument or effect (`localStorage`), so they apply everywhere but don't travel inside a file yet.
- **Which set wins:** changed set, then the look's own pins, then ready-made.
- **Snapshots:** an instrument's stay in `layer.macros` (Perform already shows them); an effect's go in `layer.rack[id].snapshots`.
- **Muted effects:** fader, dial 1 and its knob show and change the kept level.
- **Solo** is a view in Create only: not saved, not in undo, not on the projector.
- **Not in this build:** step pictures, six-way Vary, light theme, own-look tiles, the stage-safety fixes, Map/Camera/Perform racks.

## Review focus
1. A knob turned right after adding an effect at 0% must move that effect, not a hidden or missing setting.
2. An effect faded to 0 in an old look must not vanish from the rack mid-turn and shift row 3.
3. Undo during a knob turn or a drag must take back exactly one step.
4. Two open devices sharing a setting name must not move each other.
5. Leaving Create, learning, exporting or Morphogen mode must stop the knobs at once.

## Tasks
- [ ] **1. Dials and devices** `src/rack/dials.ts`, `src/rack/devices.ts`, `finish-rack.ts` (mute that keeps a 0 level), `project.ts` (snapshot validation). `tests/rack-dials.test.ts`: every key exists, belongs to its effect, can sit on a knob, shows by default; every instrument has a set; mute, amount, snapshot and random round trips.
- [ ] **2. Knobs** `src/rack/knobs.ts` (`rackKnobs`: three rows), `src/rack/pickup.ts` (`ScaledPickup`). `tests/rack-knobs.test.ts`: first touch moves nothing, both ends reachable from any start, no dead knob, coarse steps don't stall, outside change rebases.
- [ ] **3. MIDImix in Create** `src/ui/useCreateKnobs.ts`, `midi-follow-store.ts` (`create` surface), `MidiOverlay.tsx`. Bank steps devices. Proved with fake MIDI.
- [ ] **4. Effect settings on their own** move `settings(item)` out of `FinishControls.tsx` to `EffectSettings.tsx`; old panel unchanged.
- [ ] **5. The rack** `src/ui/rack/DeviceRack.tsx`, `Device.tsx`, `DialBox.tsx`, `faces.ts`, `rack.css`: select, fold, wide, mute, solo, delete, drag to reorder, keys, motion and sound editors beside the device, Layer device.
- [ ] **6. Library** three sizes, swap, drag a tile to a place.
- [ ] **7. Map mode** one dial, several settings, From / To / Reverse.
- [ ] **8. Proof** `scripts/verify-rack.mjs` in the real app at 1280, 1512, 1920; every instrument and effect opened; old checks on the old panel; full tests; packaged copy.
