# Play board: Mix as something to play

30 December 2026. Status: **stage 1 built** (the screen and all its controls; Greg said yes on 30 December). Not built, each asked for on its own: Repeat (moves that go round on the beat) and the MIDImix on Play's own controls.
Try-out page (throwaway, runs the app's own picture engine): `work/ui-directions/play-board/play.html`. Earlier ones are beside it: `v4/play.html` and `index.html` (third).

## What Greg asked for
- Playing on Mix was fun, but "once you've got four or five effects on one instrument it's getting complicated to figure out where you are and what's doing what". A mode to turn on in Mix with a set number of controls for each instrument and effect, some moving several things at once, "not just random crap", good to look at. A plan first.
- On the first draft (one knob each): "simplified it a bit too much".
- On the second (four knobs each): "four isn't great… they don't have to be knobs… they need to work together and create really interesting results on the effects, as we're playing", and "not just sliders! or knobs! and not just effects, for instrument controls too!"
- On the third (a board of pads, hold buttons, types and sliders in the foot): "a bit kind of sparse… it won't have the browser on the side… I like the axes kind of control for things, but I think it could be better still".
- On the fourth (picture pads on the whole Mix screen): "Ok start with 7. Tight up the UI a bit. Make sure the design language is the same as there other pages. Will I be able to have greater control by expanding?"

## The answer in short
Every instrument and effect gets **five ways to play it**, and every control is chosen by hand and tested in pictures.

| | What it is | Where |
|---|---|---|
| **Pad** | One finger moves two things that make new pictures together. Across is one, up is the other | One or two on an instrument and one on an effect, large at the foot. Under its deck every effect has a small pad: amount and its first direction |
| **Repeat** | A pad's round arrow: draw a move and it goes round by itself, on the beat, while the hand plays something else | On the pads at the foot |
| **Hold button** | Press and it goes there, let go and it comes back: Blast, Smash, Implode, Rush. On an effect at 0 it brings the effect in for as long as it is held | One or two on every device: the first under the deck, both at the foot |
| **Types** | All of them as buttons, one press, no stepping through | Instruments and effects that have them |
| **Sliders** | The rest. The middle is the look as made | Up to eight on the instrument, up to six for the effect in hand |

And for the whole deck one **Speed**: the middle is normal, right is up to 4×, left slows, stands still and runs backwards.

| | Controls | Beside them |
|---|---|---|
| An instrument | 7 to 10, nearly always 10 | types, one or two hold buttons |
| An effect | up to 8 (21 have 8, 28 have 6 or 7, the small ones fewer), and the amount | types, one or two hold buttons |

944 controls over **all 73 effects and 51 instruments** (Image and Meridian are left out). 173 of them move several settings at once. Lists: `work/ui-directions/play-board/lists/all.json`.

**How much is on screen.** Edit shows every setting of the deck in hand as a bar, about 150 for an instrument with eight effects. Play shows about 20 things to drag: seven effect pads, and at the foot three big pads and ten sliders (Iris with Chrome in hand). The other deck's eight effect pads are live beside them.

## The screen
```
Library   | 1 Amber           | Output            | 2 Black and White
[search]  |   [ picture ]     |   [ picture ]     |   [ picture ]
[pic][pic]| fx fx fx fx  EQ | | 1 =|======= 2  Mix| | EQ  fx fx fx fx
[pic][pic]| fx fx fx fx Spd | | Hold, 8 master pads | Spd fx fx fx fx
----------+-------------------+-------------------+------------------
Iris | [ big pad ][ pad ] sliders, hold | Chrome | [ big pad ] sliders, types, hold
```
Mix as it is today, library included, with the pads carried through the whole of it. **It is drawn with the app's own stylesheet, colours and names**: the deck headers, library, rails, sliders, dials, menus and all 13 colour schemes are the app's. `skin.css` beside the page holds only what Play adds.

- **The pads show pictures.** Behind the dot are 15 small real pictures of this look, one for each place the dot could go (nine on the narrower pad). They are dim except round the dot. So a pad says where to go before you go, and it is different on every look. **On some pads those pictures would all look the same**, mostly movement, time and gentle effects: 26 of the 154, among them VHS, Punch, Datamosh, Neon trails, Weave, Iris's Fibres and Curl, Orbital and Smoke Cloud. Those pads show their deck live instead, so they show what the finger is doing. Which pads these are was measured once, on each device alone, and is fixed, so a pad never changes what it is while it is played.
- **Every effect is a pad under its own deck.** Up is how much, across is the first thing its pad does. Its picture is that effect on that look, lit as far as it is up. Its hold button is beneath. Both decks play at once, with no choosing first. A press only takes the effect in hand; a drag plays it; double-click puts it in or out.
- **The foot is two devices, large**: the instrument, and the effect in hand. Pads, sliders, types, hold buttons.
- **The master's eight are pictures too.** Press throws one over everything, drag up leaves it in, double-click takes it out.
- **Library**: a press puts the look on the deck nobody sees. The effects on that deck stay.
- **Speed** sits with each deck's EQ.
- **Play | Edit, Back to look and Keep** are in Mix's own toolbar row. Edit is today's foot, untouched. Mix remembers the choice.
- **Back to look** glides every control, type and the Speed home. Amounts stay: they are ordinary edits, as today. **Keep** makes what is on screen the look, as one step of Undo; Speed stays with the deck.
- **+ Effect** opens the library on Effects, where every picture is that effect on the look in hand. First what goes well after the last effect, then sets of three that are good together, then all 73 by group.
- **Right-click** on an effect or a device: Turn on or off, Every setting, Back to look, Replace, Remove. A replaced effect's place in the chain goes to the new one.
- **The centre column** keeps all of Mix's own controls: Blend, length, Mix, Hold, With fader, Take hold.

**More control, by expanding (Greg's question).** The arrow on a device's rail opens **every setting it has**, in the rack's own columns under the rack's own headings. Its pads and hold buttons stay, so big moves and fine ones are side by side. A mode shows the settings that belong to it, as in the rack. The other device folds to its rail if there is no room for both. Touching a full slider takes over from the pad without a jump. **Edit** does the same for the whole deck at once: it is today's foot.
In the app the opened device should be the rack's own `RailDevice`, not a copy. The page has the sliders and the types; colours and the option panels come with the app's own device, and a few settings that are a choice show a number on the page where the app has a menu.

**Decided: a deck starts with seven effects**, ready at 0, with one place free. At 0 they change nothing. A saved look never gets them unasked. A new look on the deck keeps the effects that are there. The page opens as if in the middle of a set, with two up on deck 1 and one on deck 2.

## What makes it good and not random
1. **The middle is the look as it was made.** Nothing jumps on the first touch; double-click goes home.
2. **Pads are for pairs that make pictures neither makes alone.** Each was picked by measuring every pair, then by looking: Op Fold's fold and bend, Event Horizon's tilt and nearness, Corridor's aim and space, Rosettes' rings and size, Blacklight's twist and size.
3. **One control moves several settings only when they push the same way** and add up to something with a name.
4. **Each end is chosen by hand and stops while it still looks good.** A side that does nothing on this look is not drawn and does not move.
5. **Two controls that do the same thing never both stay.** Two pairs look alike on a still but not in motion, and were kept: Rave glasses' Reach and Breathe, Sound Tunnel's Side view and Swing.
6. **In a type where a control would do nothing it does something else there, or is empty.** A control whose job changes starts in the middle.
7. **Never on the board:** flashing, quality, and what restarts the picture. **Never on a hold button:** what is slow to appear. Oil's layouts (3 to 4 seconds the first time) and Oscilloscope's two modes are types, and the old picture plays on until the new one is ready. Living Ink's pigment motion is left out.

**Effects that work together**, found by drawing pairs and threes on three instruments. The order matters: *draw, then repeat, then place.*

| Best threes | Best pairs |
|---|---|
| Lasers → Mirror → Reflection | Lasers → Mirror, Turning rings, Infinite tiles or Reflection |
| Lasers → Turning rings → Reflection | Chrome → Mirror, Black hole, Shatter or Reflection |
| Feedback → Chrome → Mirror | Feedback → Chrome |
| Polar → Pixel stretch → Shatter | Polar → Pixel stretch, Infinite tiles, Fractal mirror or Blocks |
| Black hole → Infinite tiles → Room | Black hole → Infinite tiles or Polar |
| Feedback → Turning rings → Liquid glass | Blocks → Mirror or Room |
| Shatter → Neon trails → Mirror | Shatter → Neon trails |
| Blocks → Mirror → Black hole | Halo lines → Fractal mirror |
| Pixel stretch → Turning rings → Black hole | Pixel stretch → Turning rings |
| Black hole → Polar → Neon trails | |

Chrome swallows colour above about 60. Working against each other: Reflection before Mirror, Reflection or Pixel stretch before Fractal mirror. Mud: Chrome into Light rays.

## What the measuring said
"Reach" is how different the pictures are that a device can make with hands anywhere; 0 is always the same picture. Stills, up to four looks of an instrument, effects over two pictures, 60 random hands each.

- Effects: 10.3 in the middle of the field. Instruments: **18.7**. So the instruments have more in them than the effects, and Greg was right to ask for them.
- 122 of the 124 gave no flat or black picture in 60 random hands. The others: Pixel stretch 3 and Texture Cuts 4. Creature has empty moments, which are only one body leaving before the next comes.
- One control alone at its end was flagged on five devices. Texture Cuts (18 times, one look) is two colours of the same brightness, not a flat picture. Pixel stretch (8 times, one dark look, on Rings) comes out nearly black and needs a better start. Creature's yellow, Orbital (3) and Living Ink (1) are still to be looked at.
- **Thin whatever is turned:** Punch, Jolt, VHS, Brush, Colour balance, Rain, Colour key, Fur, JPEG, Glow, Weave, Luma warp. Punch and Jolt are movement, which a still does not show. The rest are gentle effects and need the effect itself reworked to become more. Among instruments: Solid Light, Medusa, Oscilloscope, Smoke Cloud.
- **Morphogen** grows, so some of its controls take several seconds to show. Density, Form, Relief, Palette and Grain show within two on the look tried; Chaos, Flow and the left of Grain hardly. Rings showed nothing and was taken out.

## The MIDImix
| | Does |
|---|---|
| Top knobs | the instrument's first eight |
| Middle knobs | the eight of the effect in hand |
| Bottom knobs | the amounts of effects 1–8, always |
| Mute 1–8 | the hold button of effects 1–8 |
| Bank left, right | deck 1, deck 2 |
| Faders | as now |

- **To settle with Greg:** Mute plays the master's effects today. With Play on a deck it would play that deck's hold buttons; on the master it stays as it is.
- Turning an effect's amount puts it in hand, so there is no choosing step. Knobs that change owner wait to be caught, as everywhere now.
- Instruments have ten controls and the row has eight: the last two are on screen only. On Rings, Fracture, Iris, Infinity and Blacklight a pad uses a late one, so those lists are put in another order first.
- Hold buttons need the MIDImix to tell when a button is let go. **Not known; to be checked on the real one first.** If it does not, a press switches on and the next off.

## How it works inside
**The small pictures** are drawn by the app's own engine at 240 × 135, one at a time between frames: about 1.3 to 2.4 ms each, the first of a kind about 11. A pad's pictures are drawn again only when the look under it has changed, at most about once a second, and never chase a repeating move. They need their own small renderer in the Mix window; the projector's window draws none.

Hand positions belong with the fader: part of `Hands`, never saved, sent to the output with `play`, and applied while drawing.
- `src/mix/board-lists.ts`: the lists. `src/mix/board.ts`: `played(layer, positions)` and the hold buttons, pure functions. With nothing held, the same object back.
- `MixRenderer.drawDeck` draws `played(glided(project))`. The master the same, before `gripLayer`.
- Positions go by the look's id, so an old look still on screen while a new one gets ready does not snap to rest. They ease over about 70 ms, so the MIDImix's 128 steps do not show.
- **Hold buttons** come after the sliders: smooth settings run there in under a tenth of a second and glide back; types and whole numbers switch at once. Seen on screen in 4 to 21 ms.
- **Repeat** rounds the drawn move to whole beats of the tempo Mix already follows. The Mix window works it out and sends plain hand positions, so the projector cannot run its own version of it.
- **Speed**: a rate for each deck in `advancePhase` and `advanceOrbitalClock` in `drawDeck`, about ten lines, and the loop's length told to the renderer so Feedback can run backwards. The output has its own clock, so after a change of speed it must be told where the loop is, or screen and projector drift apart. Smoke Cloud stands still rather than going backwards, Morphogen ignores it, Rings follows only partly; looks clocked by the beat stay on the beat.
- A full slider wins over a board control: touching it writes what the control did into the look, puts the control back in the middle and goes on from there.
- Sound links go on working around the hand's place. Mix must also listen when only Repeat needs the tempo (`session.ts`, `listen`).
- `electron/mix.cjs`: `acceptHands` checks every message to the output and must take the new parts, with a limit on their size.
- Adding a set of three sets the chain order too (`layer.order`).
- The rack's **Vary** box changes the look underneath; the hands stay where they were left.
- `smooth-steps` is merged, so it is there if per-instrument speeds are to become controls. The ones most wanted: Cathedral, Corridor, Op Fold, Iris, Lightning.

## Tested
- **All 124 devices** on the bench: every control alone to both ends, 60 random hands, every type, every pad, every hold button. I looked through the picture sheets of all of them.
- **On this page with a real mouse, 70 checks, all pass, among them that all 2,538 settings of the 124 devices are there when opened, and that the big pads keep their maps with three effects up**: effect pads on both decks, big pads, sliders, double-click, hold on an effect at 0 and two quick taps, a throw on the other deck without changing the foot, Repeat going on while the other deck is in hand, Speed, EQ, the master's pads, the mix and Space, Hold, Take hold, every blend, search, presets, Back to look, Keep (nothing moves on screen), adding, replacing, removing, sets of three, a ninth refused, copying a deck, Edit.
- **Speed**, on this Mac with deck pictures at 960 × 540 and a new, empty profile: 116 pictures a second in the first five seconds, with one or two gaps over 30 ms, the longest 45. After that 120, also with six effects up and a pad moving; the longest gap was 23 ms. **The fourth draft's very first runs were worse, up to 233 ms, and the cause was not found**; most likely the Mac preparing each effect's drawing code for the first time ever. The app's hidden first-load pass would have to cover these small pictures too.
- **All 176 hold buttons, live, on the third draft's page** (same lists, same engine): no black frame. 169 left no gap over 20 ms between pictures, six left 24 to 33, and Oscilloscope's Wide beam 92, so it needs another setting. 162 clearly changed the picture. Two hardly did: Datamosh's Smash and Creature's Next. On the other 12 the picture moves so fast by itself that this could not tell.
- **Fit**: every device, as it is and opened, at 1352, 1512 and 1728 wide with the library, and at 1352 and 1920 without. Nothing cut, nothing scrolls. Types are buttons where their names fit, else a menu.

**Not tested:** the top bar, Display, Open output, Output guard and Undo are only drawn on the page. Greg's own browser, movement as judged by eye, sound, a real MIDImix, a projector, decks at full size with eight effects each, Repeat against a real tempo, small pictures of looks that listen to sound or grow over time (Morphogen, Smoke Cloud), which may show less than the real thing.

## Stages, each asked for
1. **Play in Mix**, all 124 lists: the effect pads under the decks, the two devices at the foot, Speed, Back to look, Keep, with the small pictures. Test copy, then Greg plays it.
2. **Repeat on the real beat, the MIDImix**, and the good sets in + Effect.
3. **The thin effects** made to do more, one at a time, with pictures.
4. Perform, if Greg wants it there.

Checks to build with it: `played` at rest gives the same object; no list holds a banned or missing setting; every instrument and effect has a list or is named as one without; the bench run as a script that fails on a dead, black or white control; `verify-mix` pixel for pixel as now at rest; the output matches the screen.

## Left out, on purpose
Snapshots to glide between, recording hold buttons, a dice for the board (Vary does it), letting go of a hold button on the next beat, a speed for each effect, editing the lists in the app, a board in Create.

## Where the ideas come from
**Instruments and hardware**
- Korg's Kaoss pads: one finger, two things, hold and motion that repeats. [Kaoss Replay manual](https://www.korg.com/download/global/html_manual/kaossreplay/us/index.html), [history](https://www.perfectcircuit.com/signal/korg-kaoss-pad-history)
- Roland SP-404: effects that last while a pad is held. [Reference](https://static.roland.com/assets/media/pdf/SP-404mk2_v550_reference_eng04_W.pdf)
- Pioneer RMX-1000: build up, then one gesture lets everything go. [Manual](https://cf3.zzounds.com/media/RMX-1000_software_manual_remixbox_EN-7f81d750b47ca76a1b62fa66b08acabd.pdf)
- Hologram Microcosm: a few controls over many hidden settings, with types. [Product page](https://hologramelectronics.com/microcosm)
- Émilie Gillet of Mutable Instruments on knobs that do several jobs. [Interview](https://en.clockfacemodular.com/blogs/waveguide/interview-with-designers-emilie-gillet-mutable-instruments)
- Robert Henke: no more than eight controls at once, as a rule of thumb. [Interview](https://dadamachines.github.io/ctag-tbd/interviews/robert-henke-en.html)

**Studies** (mostly small, mostly about sound, so a guide and not proof)
- Hunt and Kirk: controls that move several things together win on complicated moves and hold interest. [Paper](https://www.nime.org/proceedings/2002/nime2002_088.pdf)
- Jacob and others: two settings seen as one thing are better under one hand movement than on two sliders. [Paper](https://www.cs.tufts.edu/~jacob/papers/tochi.pdf)
- Tubb and Dixon: with a map and sliders side by side, people kept 366 sounds, against 51 and 9 with one of them alone. [Thesis](https://webspace.eecs.qmul.ac.uk/s.e.dixon/phd/RobertTubb-PhD-Thesis.pdf)
- Hook, working with VJs: limits are welcome, but a control must never change its meaning silently. [Thesis](https://dspace.ncl.ac.uk/jspui/bitstream/10443/1945/1/Hook%20J.D.%2013.pdf)
