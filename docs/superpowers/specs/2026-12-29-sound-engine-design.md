# Sound engine

**Why:** never tap; let every pulse in the app follow the tempo or the hits; take sound from the Mac itself.

## How it works
1. `onset-worklet.ts` / `onsets.ts`: on the audio thread, the rise in lows, middle and highs every 10 ms, so a busy picture never loses a hit.
2. `tracker.ts`: tempo and beat from the last seconds of those rises, with a prior for dance tempos (78-178) and a check for half and double. `locked` says how sure.
3. `tempo.ts`: one clock. Sound corrects it by sliding, never by a jump, and it runs on through silence and breakdowns.
4. `beat.ts`: kick, snare and hat as single hits, `.pulse` and `.count`.
5. `clocks.ts` / `layer-links.ts`: a link on `clock.<device>` moves that device's own phase so one of its pulses falls on each beat or hit. The renderer reads `layer.clocks`. Kept as a link, it is saved, copied and sent to the output windows like any other.
6. This Mac's sound: Electron's loopback capture, allowed for the studio window only.

## Choices
- Tempo by signal processing, no trained model: it needs no download, and scored .95 on 43 local tracks (.97 counting half and double).
- A device's phase is moved, and its pulses per loop raised in whole multiples, so that its turns and travel keep about the loop's own pace while the pulses keep the music's. The settings themselves are never changed, and exports stay seamless.
- In a show the bar follows the operator's Resync: a device on the bar slides to it within about two seconds.
- Devices that depend on earlier frames, or whose Safety goes by the loop's real length, get no clock.
- `FULLEST` in `clocks.ts` holds the part of a pulse at which a wave is brightest, measured over the looks.

## Known limits
- After a change of tempo it takes 7-10 s to follow. Steady speech can lock it now and then.
- Op Fold, Arabesque and Blacklight make a whole new drawing with each pulse, so they suit a bar better than a beat.
- Snare and hats are told apart by pitch range only, so dense mixes blur them.
