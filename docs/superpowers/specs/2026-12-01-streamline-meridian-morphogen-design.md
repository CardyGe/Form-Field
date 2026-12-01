# Streamline Meridian and Morphogen controls (short design)

## Intent
Meridian has too many controls to use live (Studio: 144 deep parameters in 13 groups; Live: 38). Morphogen's main sliders barely change the picture (its 8 macros sit at 0.5 and nudge a few settings; the pattern is a growing simulation, so some controls take seconds to show). The user wants both to play like the older instruments: a short list of controls that visibly do something.

## Goals
- Each instrument's main surface is about 8 controls (plus Meridian's moves), and every one is obvious when moved.
- Morphogen: a full sweep of each main control changes the picture clearly within about 2 seconds.
- Everything else stays available behind a closed fold. No control or saved value is deleted, so saved shows, looks and links keep loading.

## Non-goals
- No change to the five Studio procedural instruments (Living Ink, Relief, Resonant Sand, Texture Cuts, Feedback Glitch).
- No new instruments, no new looks, no change to the flash limiter, Perform, Map or MIDI mapping.
- No merge into main without asking.

## Anti-goals
- Sliders that pass a test but still feel weak in the hand.
- Hiding a control that a saved look or sound/MIDI link depends on.
- Decoration or explanatory text: short labels, tight layout (see "UI must not feel AI-made").

## Approach (chosen: B, trim and make them hit hard)
Rejected: A (fold only; leaves Morphogen weak) and C (presets plus 3 knobs; loses depth).

**Morphogen (first, so it can be measured)**
- Pick about 8 main controls, favouring ones that read instantly (flow, shimmer, relief depth, colour shift, prism) and keeping one or two slow growth controls (growth, density, chaos) clearly labelled as slow.
- Re-map the macros in `src/morphogen/macros.ts` so a sweep from 0 to 1 gives a large, fast change.
- Add a check: render each main control at its low and high ends and measure the picture difference after about 2 seconds; a control below a set threshold fails. Stills go to `work/morphogen/` for review by eye.
- All other controls move into the existing closed groups.

**Meridian**
- Studio: macros, moves, seed bank and A/B stay on top. The 144 deep parameters go behind one closed "Deep" section; the search box stays.
- Live: the 8 macros and moves stay on top. Interaction mix goes in a closed "Interaction" fold; People and Alignment go in a closed "Setup" fold.
- Keep the source's sparse, stepped motion; every main control must be obvious.

**Meridian Pulse: no empty screen**
- Cause: every Pulse phrase ends with a collapse (`lineAt` at 86% of the phrase: the picture becomes one bar that shortens in steps; `dotAt` at 93%: a single small dot), and the next phrase opens from that dot (`src/meridian/pulse.ts`, `drawCollapse`).
- Change: remove the collapse from the phrase. The closing section keeps the flurry's density to the last tick, and the next phrase starts with a hit on its first tick, a hard cut like the rest of Pulse. Hero ignitions keep their 0.34 s minimum gap across the join, so the flash limit still holds.
- The performer's Collapse/Gather move stays; the picture only empties when the performer asks.
- Dense keeps its own Collapse and Rest states for now; if it gives the same problem, that is a follow-up the user decides.
- Tests: no tick of a Pulse phrase draws fewer than a set number of primitives (never the bar or lone dot); the join between two phrases keeps the hero gap.

## Constraints
- Work on a new branch, not main. Tests (`npm test`) and the Morphogen and Meridian checks must pass.
- Settings schema, saved-file format and link targets are unchanged.

## Left to the builder
The exact 8 Morphogen main controls and the new macro maps (guided by the measurement), the pass threshold, and the wording of the fold labels.
