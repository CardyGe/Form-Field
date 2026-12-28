# Mix: two decks and master effects

Greg, 28 December 2026: "channel one and channel two… one instrument and its effects on one channel… blend them into each other… add a master effect to that channel A and then blend in channel B… the effect will take hold of it, and then I can remove that effect" and it reveals the curated instrument. A free-for-all DJ section, inspired by Traktor and other professional tools.

## What it is
A fifth workspace, **Mix** (⌘5), with its own projector window.

    deck 1 (instrument + effects) ─┐
                                   ├─ fader + blend ─ master effects × Hold ─ picture
    deck 2 (instrument + effects) ─┘

The move it is built around: **Take hold** (the master effects rise over both), fader across while nobody can tell the decks apart, **Let go** (they fall to exactly nothing) and deck 2 stands there as it was made.

## Taken from other tools
- One effect section after the crossfader, on MASTER (DJM-A9, RMX-1000), and one large amount for it with a true zero.
- Release glides over beats, landing on the bar, instead of switching off (djay, VirtualDJ transitions).
- "With fader": the effects ride the fader, gone at both ends (djay's Crossfader FX).
- A new look loads onto the deck nobody sees (Traktor's load to the free deck).
- Touching a control takes it from whatever was moving it; what is live and what is being edited are marked differently.

## Approaches considered
1. **Layers in Create with a fader.** Least new code, but both instruments share one effects list and one undo, and editing one shows in the room.
2. **Map or Perform scenes with a crossfade.** Exists, but no effect can sit over both sides of the fade.
3. **A workspace of its own (chosen).** One graphics context draws both decks and the effects, so nothing is copied between windows.

## Rules
- At either end the picture is exactly that deck as Create draws it. Effects let go leave no trace (checked pixel by pixel).
- Hands (fader, levels, Hold) are never saved: it always opens on deck 1, clean. Decks, blend and effects are saved as they change.
- Undo covers what is on the decks, never the hands.
- A new look is got ready beside the picture; the old one plays on until it can be drawn.
- `src/mix/pace.ts`: the unseen deck is drawn at a third of the size and rate; two seen decks start at 75% and shrink only if frames come late. A deck alone starts at full size.
- No limiter except the Output guard, off by default.

## Left out on purpose
Speed or tempo per deck, camera and videos on decks, Mix as a source on Map's shapes, more than two decks, blends that smear one deck into the other.
