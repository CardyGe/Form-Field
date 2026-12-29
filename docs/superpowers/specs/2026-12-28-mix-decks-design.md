# Mix: two decks and master effects

Greg, 28 December 2026: "channel one and channel two… one instrument and its effects on one channel… blend them into each other… add a master effect to that channel A and then blend in channel B… the effect will take hold of it, and then I can remove that effect" and it reveals the curated instrument. A free-for-all DJ section, inspired by Traktor and other professional tools.

## What it is
A fifth workspace, **Mix** (⌘5), with its own projector window.

    deck 1 (instrument + effects) ─┐
                                   ├─ fader + blend ─ master effects × Hold ─ picture
    deck 2 (instrument + effects) ─┘

The move it is built around: a master effect builds in over deck 1, the fader brings deck 2 in under the same effect, the effect leaves, and deck 2 stands there with only its own chain.

## The bank
Greg, later the same day: "build like an effects bank on the master channel, so both instruments are being affected by the same effect", built in slowly and then removed.

- Eight pads. Each effect has its own way in (`Hands.pads`, 0 to 1), and `grip` (Hold) is over all of them: amount × pad × grip.
- A pad moves over the chosen length and lands on the bar. Let go remembers what was in. A pad pressed after Let go comes in alone.
- The first eight were chosen by eye at a quarter, half and full, and measured just off zero: each must build from nothing. Polar was left out because it jumps; Feedback drops its window, which cut to black.
- A new effect stands ready, out, at the amount it works at.

## Three windows
Greg, 29 December: "need to be able to see what each instrument is doing", then "better differences between each deck and the output, they kinda all blend together".

- Deck 1, the output and deck 2 stand side by side at one size. A deck's window is its instrument and its own effects, before Level and the bank; the output's is what the room gets.
- Deck 1 is cyan, deck 2 amber, the output and Master white: headers, the ends of the fader and Mix to. Cyan and amber are the pair told apart by most eyes, and neither means anything else in the app. The bar under a deck's window is its share of the output.
- Turned down: one key that swaps the big window to a deck. It hides which picture the room is getting.

## A deck's channel
Greg, 29 December: the sliders under each deck are redundant; knobs for the effects on each channel, touched to bring that effect up, and the slider "like the volume rocker or an EQ of sorts".

- A knob for each effect. Touched on either deck, that deck and that effect come up along the foot in the same moment as the turn begins. An effect without one amount (Colour) has a ring that opens it.
- Volume is a tall fader on the side nearest the mixer, so deck 2 mirrors deck 1.
- The EQ splits the picture by brightness, as a DJ's splits sound by pitch: Dark, Mid, Bright. In the middle the shader's gain is exactly 1, so a flat EQ changes no pixel. It comes after the deck's own effects and before the blend. It is a hand, so it is not saved and always opens flat.
- A deck's window shows its EQ but not its volume.
- Not on the MIDImix: six more faders would be needed and five are free.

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
- At either end the picture is exactly that deck as Create draws it, at full size and as long as frames are on time (see pace below). Effects let go leave no trace. Both are checked pixel by pixel.
- Hands (fader, levels, EQ, Hold) are never saved: it always opens on deck 1, clean. Decks, blend and effects are saved as they change.
- Undo covers what is on the decks, never the hands.
- A new look is got ready beside the picture; the old one plays on until it can be drawn.
- `src/mix/pace.ts`: the deck the room does not see is drawn at half the size on every other frame, as it is still worked on; two seen decks start at 75% and shrink only while frames come late. Each scene (which decks are seen, effects in or not) keeps its own size, so what the effects cost never softens the deck they leave behind, and late frames during a load count for nothing.
- No limiter except the Output guard, off by default.

## Left out on purpose
Speed or tempo per deck, camera and videos on decks, Mix as a source on Map's shapes, more than two decks, blends that smear one deck into the other.
