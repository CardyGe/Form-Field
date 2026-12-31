# Form & Field

A local visual instrument studio for Apple Silicon Macs. Create looping liquid fields, pearlescent 3D forms, fractal worlds and graphic patterns, composite up to four layers, and export full-resolution stage media. This is a working 0.17 alpha; the One Shell look below is the next build.

## Mix

Two decks, a crossfader, and effects over both (**⌘5**). The output is in the middle and a deck stands either side of it, all at one size: deck 1 is cyan, deck 2 amber, the output white, and the bar under a deck's window is how much of it is in the output. Each deck has one look with its own effects, and its window shows just that. The library names the deck that a click will load. When only one deck contributes, a click loads the other. When both are in the mix or both silent, it replaces the deck being edited (deck 1 for Master). Drag to choose either deck. **To Mix** in Create sends what you are making.

Under each window is the deck's channel. Every effect on the deck has a **knob** for how strong it is. Touch one and its settings come up along the foot, ready on the MIDImix; its light turns it off and on, right-click removes it, and **+ Effect** adds one from the library. Click the deck's name or window to go back to the instrument. The tall fader is the deck's **volume**, how strong it is in the output. **Dark**, **Mid** and **Bright** are an EQ for the picture: the middle leaves it as it is, the bottom takes that part away, the top makes it up to three times as strong. Dark off clears a background to black; Dark and Mid off leaves only the highlights. A deck's window shows its EQ but not its volume, so you can see what you are about to bring in.

Under the fader is the **bank**: eight effects that work on both decks. Press a pad and its effect builds in over the beats you choose at the top of the output (**Effects 2 bars**), landing on the bar; press it again and it leaves. Several can be in at once, and the slider under a pad is how strong it gets.

The move: play deck 1, press **Liquid**, take the fader across, press **Liquid** again, and deck 2 is left exactly as you made it, with only its own effects. **Let go** (`H`) takes every effect out together and **Take hold** brings the same ones back. **With fader** does it for you: gone at both ends, full in the middle. Right-click a pad for its settings or to remove it; **+ Effect** fills the gap from the library.

### Play and Edit

What is above is **Edit**: every setting of every device. **Play** is for the hands. Each effect, on a deck and in the bank, is a place with its own picture: drag **up** for how much, **across** for the first thing it does, and hold the button under it to throw it in for that long. The devices in hand are along the foot with pads, lines, types and hold buttons; the arrow shows a device's every setting. For a deck those are its instrument and one effect, for **Master** two effects. The master's effects hold as hard as **Hold** says; the hold buttons work whatever it says. **Back to look** takes the controls home, **Keep** makes what you see the look.

**Sound:** press it, then any pad, line, effect or hold button, and choose what that control follows: bass, mids, highs, a hit, or the tempo. Or right-click the control. The sound takes it from where your hand has it towards its end, as far as **Amount** says; below 0 it goes the other way. On **How much**, the effect is there only with the sound, up to where you put it. On a **hold button** the sound presses it as a finger does, also while the effect is out: **Amount** is how far down, **Fall** how long it lasts. The link belongs to the look, so it goes with it into a show.

- **What the crossfader does**, at the top of the output: Blend, Melt, Burn, Light, Zoom, Cut.
- **After an update:** open the app once, leave it open for about a minute, then quit and open it again. Meanwhile it gets every look ready out of sight; without that, a look can stop the picture the first time it is loaded.
- **Keys:** `H` hold, `⇧1`–`⇧8` the pads, `1` `2` `3` bring up deck 1, deck 2 or the master effects, `⌘Z` undo.
- **MIDImix:** master fader = crossfader, faders 1 and 2 = deck levels, fader 8 = Hold, Mute 1–8 = the pads, Rec Arm 8 = hold. The knobs play the open devices. The EQ is on the screen only.
- It plays on while you work in Create, and opens on deck 1 with the effects let go.
- Decks play instruments, not the camera or videos.

Checks, after a build: `node scripts/verify-mix.mjs` (Edit), `node scripts/verify-play.mjs hand` (Play, a part at a time; the parts are named in the file), `node scripts/verify-mix-picture.mjs` (the picture), and `node scripts/verify-mix-all.mjs looks` or `effects` (every instrument on a deck, every effect in the bank). The design is in `docs/superpowers/specs/2026-12-28-mix-decks-design.md`.

## Sound and tempo

The app hears the tempo by itself, usually about four seconds after the music starts, and keeps it through breakdowns. Tap is there for when you want it.

- **Sound input** (the meters in the top bar): a microphone, a sound card, or **This Mac's sound**, which is whatever the Mac is playing, such as Spotify. That one needs macOS 14.2 or later, and macOS asks once for permission.
- **LOCKED** means the tempo is sure; **LISTENING** that it is not yet. **÷2** and **×2** are for music read at half or double its speed.
- **Beat:** what everything set to *Beat* bounces to: *Kicks heard* or *Every beat* of the tempo. **Beat early** moves the beat to make up for a slow projector or wireless sound.
- **The clock on each device** (instrument or effect) says what it moves with: the *Loop*, the tempo (every ½ beat to every 4 bars), or each *Kick*, *Snare* or *Hats*. *Same for every device* copies the choice. It works in Create, Camera, Map, Perform and Mix. Exports keep to the loop.
- A device has a clock while something in it moves by itself; Blur with no *Sway*, for one, has nothing to time. A small amber dot on it means it waits for sound: choose an input.
- **Sliders** can be linked to the same choices.
- Some have no clock: pictures and films, instruments that grow from frame to frame (Meridian, Morphogen, Orbital Chroma, Super 8 Paint, Smoke Cloud), those whose *Safety* goes by the loop's length (Prism Rings, Fluted Glass, Moiré, Strata), and Time, Feedback and Datamosh.
- Hats and half beats can pass three flashes a second. *Check Set* does not count them.

## Sound Tunnel

A new instrument with seven looks: a row of see-through discs made of glowing dots, with a hole running through them. Sound bends the discs and travels along the row. Low notes sit at the hole and high notes at the rim, each pitch range adjusts to its own loudness, and a kick swells the whole disc.

- **Camera:** *View* turns from straight down the hole (0) to side-on (1), *Fly in* moves inside, *Swing* sways the camera and *Journey* carries it round, into the tunnel and back out, once a loop. Drag on the canvas for View and Tilt.
- **Sound:** choose a **Sound input** in the instrument’s own settings. In Map and Perform it follows the show's sound by itself. *Sound delay* sets how long a sound takes to pass from disc to disc. When there is no sound it plays a built-in rhythm set by *Beats per loop*.
- **Exports**, and layers with Feedback or Slit scan on, always use the built-in rhythm, so the loop closes exactly.
- On a slow machine or a very large wall, lower *Dot density* first.

Check: `npm run test:tunnel` opens the real app and checks Create and the Map wall against a test beat.

## Moiré

Two fine gratings laid over each other. Light appears only where their rulings coincide, so the beat between them draws slow, huge fringes on a black ground. Seven looks: Beat Rings, Lens, Turbine, Mesh, Aurora, Newsprint and Silver.

- **Grating:** Lines, Rings, Spokes or Dots.
- **Fringes:** *Detune*, *Angle*, *Offset* and *Swell* set how many there are and how they bend. *Weight* sets how much dark is left between them.
- **Rulings:** 0 shows the smooth fringes alone, 1 the lines that make them. Rulings finer than the pixels fall back to their average instead of shimmering.
- **Colour:** *Edge colour* turns each fringe into deeper palette colours as it fades; *Shine* lights its crest like a tube. With *Colour bands* at 1 and *Colour cycles* equal to *Slide*, every crest keeps the first colour, as in Turbine.
- **Motion:** *Slide*, *Orbit* and *Sweep* move the second grating; the fringes travel much further than it does. *Colour cycles* runs the palette through them. Everything closes with the loop and holds still at Motion 0.
- **Safety:** Gentle and Show cap how fast fringes and colours may pass any point (1 and 2.5 a second); a line under the menu says what is being held back. Open has no cap. For Spokes the cap holds outside the small centre. No setting is a certified photosensitivity test.

## MIDI follow (MIDImix)

In **Create**, **Camera** and **Map** the MIDImix plays the device rack (see below). Select a clip in **Perform** and its 24 knobs map themselves to that instrument's most useful settings. The top row is the instrument's pins (the ones you set in Create); the two rows below are the next most useful settings, with the finish amount first on row 3. A knob only takes over once it reaches the setting's current value, so nothing jumps. A setting that a link or animation is driving, or that the current mode hides, leaves its knob empty; nothing slides to another knob. Motion amount gets a knob on Louvre Totem, Dot Lattice, Moiré, Chroma Blocks, Agate, Lens Lantern and Prism Rings only when you pin it, because its last step to 0 jumps the picture.

- **See it:** **⇧⌘M** (or search "MIDI map" with ⌘K) shows the 24 knobs with their setting and value, the faders, and which are pinned. **Esc** closes it.
- **Pin by hand:** right-click a setting in Map's rack or Perform's Live dials, choose **Map MIDI**, then move a knob. Right-click again for **Clear MIDI**. The knobs in the MIDI map (⇧⌘M) have the same menu, for a setting that is not one of the dials. Pins are saved with the project and apply to that kind of instrument.
- **Perform:** the knobs always follow the selected clip (the front layer of its look). The faders and the amber and red buttons are unchanged. With nothing selected the knobs do nothing. Speed, Colour and Audio stay on the on-screen controller.
- **Map:** faders 1 and 2 stay Brightness and Soft edge. Morphogen mode (Solo + Bank Right) keeps its own knobs and buttons.

Check: `npm run test:midi-follow` opens the real app and checks the overlay. Knob turns are covered by the unit tests; Electron here has no MIDImix.

## What moved in this build

One top bar, one clock and one status line now serve every workspace, and every key goes through one command list. A few keys moved:

- **Space taps the tempo in Map** (it was B). In Perform Space taps too; in Create it still plays and pauses.
- **B is Blackout on every screen**, including the projector windows, except while you type in a text field. The top bar's Blackout button reads **Blackout on** and the status line warns while it is on.
- **L shows and hides the library** on every screen (in Create it was B). The layer list no longer has a key; use the Layers button.
- **⌘1–⌘5 switch workspaces**: Create, Camera, Map, Perform, Mix.
- **Esc no longer closes the projector.** Use **Close output**.
- **⌘ is the only command key on Mac.** ⌘K searches every command; **?** lists the shortcuts.

The looks now live in one library:

- **One panel on every screen.** It sits on the left of Create, Camera, Map and Perform. Its chips are one row: All, Show, Presets, Media and Camera, with a heading per kind in the list. Create has its own three: Instruments, Presets and Show. If the panel is narrower than the row, the row scrolls. Drag its edge to change the width; the width and the chip are remembered.
- **A look plays by reference.** Drag a tile onto a Perform cell, a Map shape (on the stage or in the shapes dock under it) or the Create viewer. The show keeps one copy and every place that plays it shares it; the tile shows how many places that is. With a cell selected in Perform or a shape selected in Map, a click on a tile fills it. In Perform, filling an empty cell moves on to the next one, and a new scene starts on its first.
- **Try things in Create.** Click an instrument or a preset and it takes the place of the selected layer; Undo brings the old one back. The **+** on an instrument adds it as another layer.
- **Edit in Create.** Click a look under **Show**, or drop it on the viewer. The bar over the viewer names it, with its use count, **On projector** when it is on the wall, and **Done**. During a show an edit is a draft with **Apply** and **Discard**, as before.
- **Add to show** puts Create's own composition into the show as a look.
- **Rename, Duplicate, Delete and Show where used** are on a right-click in This show. Delete is refused while anything plays the look or while Create has it open. **Make unique** on a Perform clip's menu gives that clip its own copy.
- **Looks nothing plays yet stay in the show.** A show saved by this build and opened in 0.17 loses only those unplayed looks.
- **Gone:** Perform's Looks panel, Map's look browser and Create's library drawer with its Open library button. **Live** on a Map shape is now the library's Camera tile. A shape's own fills (Its colour, Grid pattern, Image) are buttons in Map's rack; **Video** is a button at the top of the Media chip.
- **A show that cannot be read** is kept as `map-autosave.formshow.damaged-<date and time>` (a new copy when the file changed, none replaced; the newest ten are kept). Map then opens the save before it (`map-autosave.formshow.previous`) if that one reads, also when the autosave is missing, and says so. If neither reads, Map starts empty and says so. A file the Mac would not let the app read (a permission error) is not treated as damaged: Map starts empty, says so, and saves nothing over it until the app is opened again. A file that does not read never becomes `.previous`, and a show file over 1 GB is refused without being read. Saves are flushed to disk before they replace the file.

## What's new: the One Shell look

The whole app now shares one design and one set of screens. The look is a warm near-black with hairlines and a single safelight-orange accent. Create, Camera, Map and Perform all use the same top bar, library and status line.

- **Output fader.** The top bar's **Output** slider dims the projector output from 100% down to black. It acts after the flash guards, only ever dims, is never saved in a file, and returns to 100% every launch. Blackout is unchanged.
- **Device rack.** Along the foot of the window on every screen. **Create:** the instrument, its effects in the order they work, and the layer. **Camera:** the source, the look, its effects, sound links and the output. **Map:** the selected shape, what it plays, its effects and sound links. **Perform:** the clip you are editing, with its picture and Apply beside it. Each device has its own colour and, for some, a display you can drag in. The open ones share out the whole width: with room to spare an instrument's display stands beside its settings and more of them show. Every setting is one bar with its name and value in it, filled as far as it is turned up, and settings stand in named groups (Path: Length, Thickness, Hollowness); a setting's full name is in its tooltip. What does not fit folds to a strip that keeps its mute, amount and name. **+N** opens every setting of a device; **Side panel** in search (⌘K) brings back the settings in one column on the right.
  - **Dials.** The selected device has eight dials, ready-made for each instrument and effect. The MIDImix's top row plays them, its middle row the next settings, and its bottom row the first eight effects' amounts whatever is selected; **Bank ◀ ▶** steps through the devices, except while a show runs. The first touch of a knob only says where it is, so nothing jumps. A control a link listens to is left to the link. **⇧⌘M** shows what every knob does.
  - **Assign** in the dial box (Create): press a dial, then the settings it should move, each with its own from and to. Changed dials belong to the app on this Mac, not to the project, and Map and Perform keep using the look's own pins.
  - **Snapshots A–D** keep the dials of an instrument or effect; **Random** moves them a little.
  - **M** mutes an effect and keeps its settings, **S** shows it alone, and the eye beside **+ Effect** shows the picture without effects while held. In Create neither reaches the projector or an export; solo in Camera and Map does.
  - Drag an effect by its name to move it (or ⌥← ⌥→), drag a tile down from the library to a place in the row, and **⇄** swaps an effect for another at the same share. **Delete** on its name removes it. **Esc** closes whatever is open over the rack.
- **Macros and snapshots (side panel).** Hover any control in the side panel and pin it (up to 16 per look). The pinned dials appear in the **macro bar** under the viewer. Four snapshots, A to D, store the pinned values; **Randomise** moves each pinned setting by at most 30% of its range and never past its ends. Macros belong to the look, so they follow it into Perform clips and Map shapes. Every look starts with 6 to 8 default pins for its kind (Meridian and Morphogen: their 8 macros). In Create they sit in a closed **Macros** fold; snapshots and Randomise appear once you pin, unpin or store something. A bar you empty stays empty and shows one line: "Pin a control to play it here."
- **Effects rack (side panel).** With **View > Side panel** on, Create's **Effects** tab lists a layer's effects, each with its amount and a switch; its name opens the settings under it. **Add effect** shows the library's **Effects** chip. A click adds an effect at 0%, so the picture stays as it is until you raise the slider or use the switch, which goes straight to the effect's usual amount. Dragging right on a tile adds it and fades it in at once, and in Create resting on a tile shows it on the picture. **S** leaves that effect alone, and again brings the others back (this one does reach the projector); **⇄** in an open effect swaps it for the next one you pick in the library; the switch at the top turns every effect off and on. Right-click a row to vary, reset, copy, paste or remove it. Effects work from the top of the list down, each on the picture the one above it made: drag a row by its name to move it (or ⌥↑ and ⌥↓, or its right-click menu), while it plays too. An added effect starts in its usual place, and **Usual order** in the Effects menu puts them all back there. Time displacement, Feedback and Datamosh replay the layer itself, so they always come first. While they keep their usual order, Characters and Tiles replace the cells before them, and Glow takes its light from before Flat colour, Print screen, Colour and Tone. Each effect can be used once per layer.
- **One link gesture.** Map's effect controls carry a small **~** button. Click it to link that control to **Sound**, the **Beat** or a **MIDI** controller. This is Map only, because only Map and Live store those links. It replaces the old React-to section on the Look tab.
- **Editing a clip in Perform.** The clip's settings open in the rack along the foot, so editing never switches tabs. Between the grid and the controller, the **live dials** show the pinned settings of the clip playing in the focused zone (click a strip's number to pick it; with no show, the selected cell's clip). A turn is a saved edit to the look and changes the playing clip without restarting it; settings that would restart it and Meridian's safety settings stay in Create, and a look shared by several zones says so and moves in all of them. The controller strips show short labels (Spd, Col, Aud, Drf, Brt) and shrink at narrow widths.
- **Scenes that move on by themselves.** Right-click a scene, **Move on…**, and choose how many bars it plays (4, 8, 16 or 32) and where it goes: the next, previous, first or a random scene. A small arrow with the number of bars marks the row. It can be set or switched off while the show runs: a playing scene counts from the next bar.
- **New instruments.** **Morphogen** (a growing reaction-diffusion field, a Studio instrument, Perform clip and Map shape, playable from a MIDImix; the main surface is its 8 macros and a palette menu, with everything else under **More**), **Orbital**, and the **Pixel sort** pass (see [Pixel sort](#pixel-sort)). A project holding Morphogen saves, autosaves and exports like any other.
- **Its own settings folder.** This build keeps `Form & Field One Shell` in Application Support, seeded once from the show build's folder (the show, the project, Camera's settings, granted videos and installation mode). It never writes to the show build's folder, so the two can be installed side by side.
- **Map's shapes dock.** The shapes sit in a 124 px dock under the stage, one chip each (colour, name, what it plays, a mark when it reacts); groups are folder chips with their members after them. Click selects, Shift-click adds, right-click is the shape menu, and the group button is in the dock's head. Double-click renames.
- **Map's stage.** Pinch, or ⌘-scroll, zooms about the pointer; two fingers or a middle-button drag pan; **⌘0** fits, **⌥Z** zooms to the selection, **⌘+** and **⌘−** step. A drag shows its numbers beside the pointer, and a thin line where a shape lines up with another or with the stage. **⌥S** turns Snap on or off; hold Ctrl or ⌘ to suspend it. While dragging, Shift keeps a move to one direction and a scale in proportion, and Alt scales about the centre. Drag a box to select what it touches (Alt: only what is wholly inside). Tab picks a shape, then steps through its points; **⌥Tab** goes to the next shape. X, Y, W, H and Rotation in the Shape tab can be typed, or dragged by their labels.
- **Colours.** Click the app's mark at the far left of the top bar (or search "Colours" with ⌘K) for thirteen colour schemes: dark ones (Ember, Graphite, Lagoon, Midnight, Orchid, Forest, Mono), bright ones that wear the colour itself (Cobalt, Grape, Reef) and light ones (Daylight, Sky, Blossom). They colour the controls only, never the picture, a saved look or the projector.
- **Top bar and status line.** A **⌘K** button opens command search. Click the sound meter and MIDI name for the **Sound and MIDI** menu on every screen: the sound input with its levels, MIDI controllers on or off, and the tempo source (Follow the beat, Tap, MIDI clock, Fixed). Tap, Resync and the BPM stay in the bar. **Resync** starts the bar on that beat: loops, borders and triggers that follow the tempo start again with it. During a show it moves only the bar line, so nothing jumps. Map's strip under the stage now holds only Scenes, Show and the alerts with Output guard; Perform's WALL, MIDImix and AUDIO pills are gone, since the bar says the same. A Master below 100% stays in the status line, and so does an open projector that cannot keep up: dropped frames and the quality it gave up, on every screen and only while it lasts. Every screen says **Open output** and **Close output**. The top bar's Blackout is the only Blackout button on Map and Camera (Perform keeps its big **Black** key). With no projector open on Map, Perform or Camera it arms Blackout, so the next output opens dark; on Create it says **No projector open**. A small amber dot on the button, with the note "A link is waiting for sound: choose an input", shows when a Map link listens to sound or the beat and no input is chosen.
- **Narrow windows.** The window can be 960 × 640. At 1400 and below the top bar hides the level meter, the beat lights and the clock's word (LOCKED, HOLDING) and shortens the document name; Blackout and Output always stay visible. Perform is cramped at 960 and is meant to be used wider.

Files saved with pinned macros open in this build. The 0.17 show build does not read the `macros` key; a patch for it is on the branch `patch/0.17-ignore-macros` (not yet packaged). 0.17 stays the show build until it has been rehearsed on the show Mac.

## What's new: Camera with effects and depth (25 December 2026, build 1062)

- **Effects on the camera:** Create's effects go over any Camera look, or over **Live feed**, the camera as it is. Keep them to people, the background, near or far. They reach the projector, and Map too. See [Effects on the camera](#effects-on-the-camera).
- **People as controls:** moving, reaching up, arms out, stepping aside and coming closer can each drive a slider, as sound and MIDI do.
- **Five looks made from real depth:** Statue, Sheets, Pins, Orbit and Scan. See [Looks made from real depth](#looks-made-from-real-depth).
- **Not yet tested:** a real crowd in front of a camera, a projector, or live music. It has been played with films of dancers. People standing close together count as one.
- **Going back:** an older build does not know the new looks and effects, so it may drop them from Camera's settings. Keep a copy of the settings folder first.

## What's new: Meridian (alpha)

- **Meridian (alpha):** a generative artwork and live instrument. Its default style, **Evolve**, is one calm, continuous structure of mostly white rings, arcs and spokes that slowly morphs through 15 forms and never resets. **Pulse** and **Dense** remain selectable. Pulse phrases join with no gap and never collapse to a bar or dot; the Mark (a PNG shown at a phrase's rest) appears only in Dense. Treat it as alpha until feedback from its first party is in. Its flash guard is off by default; see Flash guard below.
- **Play it:** 8 macros (Density, Tension, Chaos, Speed, Weight, Glitch, Heat, Scale), Evolution, Hold shape, moves on keys N, H, D, C, M, R and 1-8, seed slots, A/B morph, searchable lockable groups and 10 Evolve presets. In Studio the 144 deep parameters sit behind one closed **Deep** fold; Live keeps **Interaction** and **Setup** in closed folds.
- **Music and Map:** the light follows audio bands and a smoothed beat, and the test beat is available. Meridian plays on mapped shapes, and moves work through Map links and MIDI learn.
- **Meridian Live:** reacts to people (orbit, constellation, merge, throw, conduct and more). The camera picture never reaches the output.
- **Flash guard:** off by default, so every look keeps its full brightness and colour. The **Output guard** button is the one switch for a projector: while it is off, nothing dims, desaturates or limits the Map wall or Camera's output, whatever a saved look asks for, so nothing holds back a strobe either, Installation mode included. It is off again at every launch. For an audience that needs it, turn it on: it holds back rapid flashing over the whole output, for every look, with a basic whole-picture limiter behind it (the status line says **Flash limiter dimming** while that one acts). A Meridian layer also has its own guard, under Safety in the Meridian panel. It limits that layer in Create and in exports; on the wall it counts only while the Output guard is on, and then the stricter Meridian limiter covers the whole wall as long as a shape, scene or clip plays that look. The status line reads "Meridian flash guard on" only when it really runs on the screen you are looking at, and the Map footer warns only when a guard that is on cannot run. None of it is a certified photosensitivity test.
- **Hardening:** a quality governor, recovery after graphics resets, an installation mode with autopilot, a text-only fault log, and a soak tool. See `docs/meridian-show-checklist.md` and `reports/Meridian soak.md`.
- **Not yet tested:** no real projector, camera, room lighting, DJ audio or MIDI hardware, and no 12-hour run on the show Mac. A projector window whose page crashes reloads in place (up to three times a minute, then it closes), and a crashed operator window reloads the same way (a fourth crash in the minute says the app must be restarted; from then on the projectors keep their last picture but B and every other control are gone until the app is quit and opened again): the projector keeps its Blackout and Output guard, the reloaded window shows them, and B reaches the projector from any screen. A wall that reloads with no Map or Perform screen open is sent the show again. A projector unplugged and plugged back in gets its window back: Camera's output always, Map's wall during a Perform show or while held after one, or after the operator window reloaded under it (an idle wall stays closed). Not tried on real hardware.

## What's new in 0.17

- **Map:** a new screen for projection mapping. Switch to **Map** in the header, draw shapes and drag their corners to fit the surfaces in the room, using a room photo, Snap, a test grid and Identify. The artwork shows on a projector while the controls stay on your screen, with Blackout.
- **Anything can play on a shape:** give each shape a Studio instrument, an image, a video or the Live picture.
- **Groups and scenes:** link shapes so they share one instrument, use **Make a grid** to spread one picture across many cells, and move between saved scenes by hand or with Auto-advance.
- **Wild options:** Stagger, Vary each, Palette shift, Border runs with Chase, and instruments driven by a shape's outline. Each is off until you turn it on.
- **Sound and MIDI:** Live and Map can follow sound bands, the beat and tempo, and MIDI controllers with learn.
- **New Live looks:** **Relief** turns the camera into a kinetic metal wall, and **Signal Melt** adds live pose echoes.
- **New in Studio:** the Ember Pulse Oscilloscope look, Copper Concertina in Kinetic Relief, and more projection-focused Fractals.
- **Graphics recovery:** if the graphics context is lost, the Studio preview now comes back by itself, including instruments that build up a picture over time.

## What's new in 0.16

- **Smoke:** a second Live look. People in front of the camera become figures made of smoke, in the palette's colours, shedding curling smoke as they move. Their camera picture never reaches the wall. See [Live](#live).
- **Finding people:** Live can now pick people out from the room, on this computer, with filters for things on the wall and objects that never move.
- **Show people:** an operator-only view of who Live has found.

## What's new in 0.15

- **Live:** a new screen that turns a camera into projected artwork as it happens. Switch between **Studio** and **Live** in the header. See [Live](#live).
- **Paint:** the first live look. Movement in front of the camera lays down opaque, bristly strokes of colour that slowly fade.
- **Projector output:** Live shows the artwork full screen on a chosen display while the controls stay on your screen, with Blackout and Clear.
- **Camera access:** the app now asks for the camera the first time Live is opened. Video is used on this computer only and is never saved or sent anywhere.

## What's new in 0.14

- **Four new instruments:** Texture Cuts, Feedback Glitch, Liquid Light and Oscilloscope, with 21 looks between them. The library now has 88 presets.
- **Print screen finish:** any layer except Graphic Patterns can be redrawn as halftone dots, a line screen or an ordered dither (Effects → Print screen), limited by tone or to its edges, with seven new finishes.
- **Glow finish:** any layer except Graphic Patterns and Oscilloscope can bloom its bright areas (Effects → Glow), with four new finishes: Soft Glow, Dream Haze, Hot Highlights and Glowing Trails.
- **Glitch for any feedback:** Glitch echo and the corruption controls from Feedback Glitch work in any layer's Feedback finish.
- **Files:** **New** (⌘N) starts a fresh composition and Undo brings the previous one back. **Save** (⌘S) writes to the file you last opened or saved, while that file's composition is the one open and its name is the one in the header (after a refused Open, an Open you undid, or a crash, it asks where to save; Undo past an Open shows the earlier file's name again); ⇧⌘S or Shift-click saves as a new file. The file name shows in the header.
- **Finer control:** double-click a slider or its label to reset it. Hold Shift while dragging a slider, or with the arrow keys, to move it a tenth as far.
- **Smoother playback with images:** imported images and image masks are no longer copied on every frame.

## What's new in 0.13

- **A smaller, stronger library:** 83 presets in saturated colour, down from 151. Six effects that never delivered their look were retired; older projects open without them.
- **Finishes for any layer:** Tunnel, Bloom Echo, Melt, Terraces, Block Shuffle and Ring Delay.
- **Staggered motion:** Surface, Graphic Patterns, Kinetic Relief and Living Ink move element by element, with pauses, instead of all at once.
- **Fractals that fly:** Zoom flight, Fly in for the Mandelbox, a seamless Julia dive, Outside colour, and a much faster preview.
- **New looks:** Oil Pour and Lacing layouts, Colour from below for painting effects with an imported image, Resonant Sand mode scores and plate fills, and turning flat-colour Sculptures.

## Start creating

Open **Form & Field.app**. The packaged application includes its rendering and encoding tools and works offline.

1. Start with the current surface, or choose a look in **Presets**. A preset replaces the selected instrument of the same kind. Selecting a different kind adds a layer when there is room.
2. Choose **Bands**, **Contours**, **Drips**, or **Fusion**, then explore its three **Variant** options. **Folded Sculpture** offers Shell, Bloom, Ribbon and Knot forms. **Fractals** offers Kaleidoscope, Julia Bloom, Mandelbox and Portal.
3. Select a layer in the composition list. The top row is the foreground. The rack's **Layer** device holds its name, blending, transform and mask. Imported PNGs retain transparency; PNG/JPEG artwork is embedded in the project.
4. Right-click a parameter and choose **Animate**: it starts moving at once and its motion opens over the rack (under the row in the side panel). The same menu links it to sound, beat or MIDI, and resets it. Click the tick to turn a link or its motion off, or the words to change it; nothing stands on the bar in the way of a drag, only a small mark once it is animated or linked. Click the mark to open or close its motion; **Off** stops the motion. **Off, Sine, Pulse, Noise** (smooth, periodic) and **Keys** (cyclic keyframes) are one click each. **Layer** lists everything that moves (the **Motion** tab in the side panel). Depth offsets the base value; the result stays inside the parameter's bounds. Keyframes drag vertically and interpolate smoothly through the loop boundary.
5. **Randomize effect** makes coherent variations of the selected effect. Choose Subtle, Balanced or Bold, or use the shuffle button beside any layer. **Keep** locks retain palette, structure, motion and material independently. The source seed stays fixed when structure or motion is locked; repeated clicks still produce fresh variations. Effect modes, quality, coverage, transforms, masks and authored animation routes stay intact. Imported images receive colour grading variations.
6. Set the duration, preview the loop, then open **Export**. Use a small draft to check a composition before committing to 4K.

Space plays/pauses outside text controls. Command-S saves a self-contained `.formfield` project; Command-O opens one. Header undo/redo buttons operate on composition edits. Command-Z in a text field keeps normal text editing behavior.

## Projection motion · 0.11

Open **Library → Presets → Projection motion** for five authored studies. **Living Ink → Pigment motion** offers the original prepared growth, a flowing pigment loop, and evolving chemistry with transported pigment. **Kinetic Relief → Relief construction → Hinged solids** uses real geometry, perspective and shared shadows. New layers use the upgraded treatments; existing saved looks keep their original settings.

The three projection instruments also have Organic motion, Flow direction, Travel and a Motion phrase: Steady travel, Gather and release, or Drift and settle. Controls follow the selected treatment. Evolving chemistry has an explicit 128/256/384 chemical resolution used by both preview and export. Its simulation clock is fixed and interpolated; transport and preparation controls rebuild deterministic state.

**Evolving chemistry loops.** Ink grows from its seeds through the loop. Over the last **Loop return** share of the loop (0.3 by default), a second copy of the simulation keeps growing past the end, and its state recedes back into the opening state in patches, so the last frame flows into the first. The two states are blended before the ink edges are cut, so the ink pulls back rather than cross-dissolving. Set Loop return to 0 for the original finite clip, which grows once, stops at its end and exports with **Render clip**. Evolving chemistry supports clips up to 60 seconds.

**Shape → Surface influence** adds an editable polygon or uses an imported image mask. Choose Flow around shape, Emit inside shape, or Trace shape edges. Evolving chemistry uses shapes during generation; other treatments use them for reveals. Drag polygon vertices or use arrow keys; add/remove vertices to describe a surface. Image masks can independently clip the final output with **Also clip output with mask**. Active obstacles stay solid while Influence blends the visible treatment.

In a setting's motion, under **Range**, choose **Smooth between endpoints** to animate within explicit lower and upper values without clipping a symmetric offset. Endpoint routes and surface layouts save in document version 2. Version-1 projects remain readable and migrate neutral numeric settings; original artwork is preserved. Keep a copy for use with older application versions.

The [implementation and source register](docs/projection-media-0.11.md) documents references, engineering decisions, evidence and remaining physical projection checks. The [creative direction](docs/projection-media-direction-2026-11-10.md) retains the original staged plan. Reproduce the new software proof with `npm run test:projection`.

## Flat colour & outlines

Every layer has **Effects → Flat colour**. It replaces shading with hard bands of the layer palette and draws contour lines between them, for cartoon-style mapping work. **Colour bands** sets how many tone bands there are; the palette repeats beyond six. **Outline width** is measured in pixels of a 1080-line frame, so lines keep their proportions at 4K and with supersampling. **Outline colour** uses black or any palette swatch. Edges from the source are snapped to one side, so soft source edges never leave slivers of in-between colours. For the cleanest result, lower the source's Relief and Softness.

**Palette cycles per loop** rotates the bands through the palette in whole turns, so the loop still closes exactly. On smooth gradients the bands flow; on flat areas whole regions change colour at once, which can read as strobing.

**Library → Presets → Flat colour & outlines** has five looks: Neon Strata, Acid Drip, Pop Portal, Contour Pop and Pour Lace. Applying one turns on **Effects → Output → Exact colour**, which shows palette colours at their exact values instead of rolling off bright highlights. Leave Exact colour off for lit 3D and glowing sources.

## Glow

Effects → Glow makes the bright parts of a layer spill soft light around themselves, like projected light blooming on a wall. It's available for every layer except Oscilloscope, Smoke Cloud, Meridian and Morphogen, which have their own.

- **Glow amount** is the strength. At 0 the glow is off and costs nothing.
- **Glow threshold** is the brightness above which light glows. At 0 the whole layer glows; raise it so only the highlights do.
- **Glow size** goes from a tight halo to a wide haze. The width is a share of the frame, so a 4K export matches the preview.
- **Glow colour** keeps the layer's own colour at 0, or uses palette swatch 1–6.

The glow is taken after Feedback and Time displacement, so echoes and delayed slices glow too, and it never feeds back into the echo. Loops close exactly. It is added as light, so it brightens the layers underneath and keeps its soft edge in a transparent export; the layer mask cuts it. On a layer using Flat colour or Fractal contour colouring, the glow keeps the original shading colours unless Glow colour picks a swatch.

## Print screen

Effects → Print screen redraws a layer's tone as a printed screen. Every size is in pixels of a 1080-line frame, like the outline width, so a 4K or supersampled export has the same pattern as the preview. The screen is fixed to the frame: the layer moves under it. It is available for every layer.

- **Screen:** *Screen type* picks Dots, Lines, Dither or Blue noise. *Screen size* is the dot or line pitch, or the size of one dither cell. *Screen angle* turns the screen. *Dot shape* is Round, Classic (dots that join into a checkerboard at mid tone, then become round holes), Diamond or Square. *Dither pattern* is 2×2, 4×4 or 8×8. *Screen travel per loop* slides the screen whole cells, so the loop still closes.
- **Tone:** below *Tone floor* nothing prints; above *Tone ceiling* marks reach *Largest mark*, the most of a cell any mark covers. At its default of 0.8 even full-bright colours print as dots with the background between them; at 1 they print solid. *Dot gain* fattens or thins every mark. *Mark softness* blurs mark edges. *Invert* makes dark areas the big marks, like ink on paper.
- **Colour:** *Layer colour* keeps the layer's colour, brightening each mark towards the layer's overall brightness without ever passing full value. *Palette ink* uses one swatch. *RGB light* adds three primary screens; *CMYK ink* overprints four ink screens at their classic angles. *Paper* fills the gaps with a palette swatch instead of leaving them transparent.
- **Where it prints:** *Print area* is Everywhere, Edges only or Away from edges, so the screen can follow a layer's outline and inner creases while the rest stays smooth. *Edge width*, *Edge sensitivity* and *Edge feather* set how wide the band is, how faint an edge counts and how soft its boundary is.

Every mark edge is worked out exactly and filtered to one output pixel; a screen finer than about two pixels turns into its plain tone instead of shimmering. The screen usually runs after Flat colour and before grading. Glow is added afterwards from the unscreened layer, so it stays soft over the dots, and the screen never enters the Feedback echo. Finishes: Halftone, Fine Halftone, Engraving, Comic Process, RGB Raster, Bitmap Dither and Halftone Edges.

Print screen also has **Blue noise**, a screen with no visible grid, a **Shimmer** switch that changes the dither or blue-noise pattern every frame, and **Retro palette** colour: Game Boy, CGA, Teletext or Green screen.

## LED wall, Characters and Tiles

Three effects under Effects → Add effect rebuild a layer from a grid of cells, each cell taking the layer's average colour there. They work on every layer, start off, and leave existing projects exactly as they were. Sizes are in pixels of a 1080-line frame, so a 4K export matches the preview.

- **LED wall** turns the picture into glowing LEDs: Round, Square or Stripes (a red, green and blue bar per LED), with pitch, LED size, brightness (above 1 feeds Glow), background, dead LEDs, scan lines and a slow per-LED flicker.
- **Characters** draws it in text: Density (` .:-=+*#%@`), Blocks, Binary or Dots, in the layer's colour or one palette ink, with contrast and seeded character swaps.
- **Tiles** lays it as Mosaic, Brick (with round studs) or Beads, with grout width and colour, relief, light angle and irregularity.

All three can be stacked, and loops close exactly. Mosaic is the costly one: about 7 ms more per frame at 1080 on an Apple Silicon Mac, and 27 ms at 4K. Results are in [the tiles proof](docs/tiles-proof.md); check with `node scripts/verify-tiles.mjs --baseline=<older checkout>`.

## Signal: VHS, Dropout, CRT, JPEG damage and Databend

Five effects under Effects → Add effect → Signal damage a layer like a worn broadcast or a broken file. They work on every layer, start off, and leave existing projects exactly as they were. They run after LED wall, Characters and Tiles and before Glow, usually in this order: Databend, JPEG damage, VHS, Dropout, then CRT, so a CRT's highlights can glow. Sizes are in pixels of a 1080-line frame, so a 4K export matches the preview, and every flicker, tear and stutter repeats exactly across the loop and after a seek.

- **VHS:** tracking wobble with rare torn rows, colour bleed, noise bands, head switching at the bottom edge, tape age (fade, warmth, grain) and a rolling bar a whole number of times per loop.
- **Dropout:** bands of the picture drop to black, noise or a held line, with a chance per frame and a burst length.
- **CRT:** curved glass, scan lines, a Stripes, Slots or Dots mask, dark corners, a transparent or black surround, and a brightness control that makes up for the light the lines and mask take.
- **JPEG damage:** block compression with quality, block size, colour damage and broken blocks that change a set number of times per loop.
- **Databend:** treats the picture as sound: Echo, Comb, Fold, Stutter or Corrupt, running Across, Down, or Wrap (off the end of one row onto the next), with the colour channels pulled apart by Channel split.

All five together at their defaults add about 8 ms per frame at 1080 on an Apple Silicon Mac and 22 ms at 4K; VHS Colour bleed and small JPEG blocks are the costly settings at 4K. Results are in [the signal proof](docs/signal-proof.md); check with `node scripts/verify-signal-path.mjs --baseline=<older checkout>`.

## Pixel sort

Pixel sort, under Effects → Add effect, sorts the layer's pixels into streaks along lines: **Across** at any angle, out along **Rays** from a centre, or around it in **Rings**. It works on every layer, starts off, and leaves existing projects exactly as they were. It usually runs after Colour and Lens and before LED wall, Characters and Tiles.

- **Low** and **High** pick the pixels that sort by their brightness (or those outside it with **Invert range**); **Sort by** Brightness, Hue or Saturation sets their order, low to high or **Reverse**.
- **Max run** caps a streak's length in pixels of a 1080-line frame, so a 4K export matches the preview; **Chance** leaves some runs unsorted.
- **Range swing** and **Spin** move the range and turn the lines a whole number of times per loop, so loops close exactly.

Pixels move whole, so bright highlights and transparency travel intact. Every frame sorts from scratch, so seeking and exporting repeat exactly. It is costly: on an Apple Silicon Mac the defaults add about 4 to 23 ms per 1080 frame, depending on other GPU work, and 19 to 50 ms at 4K, with 63 to 127 MiB of buffers at 1080 and up to 476 MiB at 4K for each renderer (each Map slot, export and look preview holds its own). Until it is timed on the party machine, sort one layer at a time; see the party set rule in the proof. Results are in [the pixel sort proof](docs/sort-proof.md); check with `node scripts/verify-sort.mjs --baseline=<older checkout>`.

## Strata

Strata, under Effects → Add effect, draws the layer as glowing contour lines. It adds up brightness along lines running outward both ways from a **Pivot** and draws a contour each time the total passes another step, so lines pile up over bright areas and trail on past them. **Across** runs at any angle; **Rays** fans out from a centre, inside or outside the frame. It works on every layer but the Strata instrument, which draws this way already, starts off, and leaves existing projects exactly as they were. It usually runs after Warp and before Colour and Lens.

- **Lines:** Density, Line width (in pixels of a 1080-line frame, so a 4K export matches the preview), Carry (repeats lines outward past the subject) and Black level (raise it to clear a grey background).
- **Colour:** the layer palette, the gradient sets or Spectrum. **Ground** 0 floats the lines over the layers below; **Shade** lets the subject's own light and shadow through, so a face still reads; **Dots** breaks crowded lines into glitter.
- **Motion:** Flow and Colour flow count whole steps per loop, so loops close exactly. **Push** shoves every line outward; link it to sound or a knob. **Safety** caps the two flows by the loop's real length; it is not a certified photosensitivity test, and it does not cover Push or a fast source.

Six Strata looks sit with the other finishes. Every frame is worked out from scratch, so seeking and exporting repeat exactly. Bright subjects on a dark background read best. By size, each renderer that draws it holds about 90 MiB of buffers at 1080 and 320 MiB at 4K. Check with `node scripts/verify-strata.mjs --baseline=<older checkout>`; it also writes picture sheets to `work/strata`.

### Strata instrument

**Add → Strata** makes its own subject and always draws it through the same contour lines, so it needs no picture or effect. **Form** picks Dunes, Bodies, Figure, Face to face or Knot. Only the controls that form uses are shown: Turn and Nod pose a figure or a knot, Spread sets the gap, Fold crumples the dunes, and Light moves where the lines crowd. Everything under **Lines** is the effect above. Every form closes its loop, and Motion 0 holds the form still while the lines keep flowing.

Eight looks: Pillar, Torch, Face to Face, Violet Dunes, Blue Fall, Gold Knot, Halo and Acid Wire. The Figure is a plain made-up head, not a scan of anyone.

### The Camera library

Six looks with the same controls in the rack: ready-made starts, a palette and the main sliders. Pick any look by its picture in the library; one fades into the next.

- **Shadows:** a row of coloured lamps. Everyone casts a shadow from each one, and *Lag* throws them out one after another. *Dark ↔ Lit wall* goes from glowing figures to coloured shadows on white.
- **Dust:** people are a quarter of a million specks. A fast move blasts them off; *Return* is how many fly back.
- **Time Slice:** each line of the picture is a different moment. Move and you bend like rubber; stand still and you are whole.
- **Garden:** flowers open where people stay, spread while they stand still, and fly off as petals when they move.
- **Strings:** taut lines that bend round people and ring when let go. *Sound* shakes them with no link needed: bass on the left, highs on the right.
- **Pool:** water with real light patterns on the floor. Moving sends ripples; a drop falls on each beat.

All six work in Reverse, and none needs more than an ordinary camera. Check with `node scripts/verify-live.mjs --only=library`; the button pictures come from `node scripts/make-look-thumbs.mjs`. How to add another: `docs/live-library-2026-12-25.md`.

#### Effects on the camera

**Live feed** is the camera as it is, people and room faded apart, for effects to work on. Every effect Create has, apart from Time displacement, goes over it or over any other look: open **Effects** beside the look, then add one with **+** or from the library's **Effects** chip. It comes in at 0. The effects stay as you change look, and Map's Live card shows the same ones.

- **On** keeps them to *People*, *Background*, *Near* or *Far*.
- **People as controls:** the **~** beside a slider also lists *Movement*, *Reach up*, *Arms out*, *Side to side* and *Closeness*, on effects and looks alike. The biggest person leads. Reach and arms count from how they stand; a pose held for about 20 seconds becomes the new rest.
- Reverse still keeps light off people, and the Output guard still has the last word.

#### Looks made from real depth

A small model on this Mac's Neural Engine finds how near everything in the camera's picture is, about 30 times a second. Pictures stay in memory on this Mac. Five looks are made from it:

- **Statue:** people and the room as plaster, wax or metal, lit only by coloured lamps that circle in front of and behind them, with real shadows. *Jump on beat* throws the lamps round.
- **Sheets:** a stack of glass sheets, each lit where it cuts through a body. *Dots* turns them into LED walls.
- **Pins:** a wall of solid rods pushed out into the shape of whoever stands there: square, round or hexagonal.
- **Orbit:** ribbons of light that pass in front of people and behind them, and light them on the way.
- **Scan:** a laser scan of the room as points, with sheets of light running through its depth. The beat sends one more.

Four more came out of the same idea, light that knows how far away you are:

- **Corridor:** everyone's outline sinks back into an endless hallway of light, so a waving arm opens like a fan. Start from White line, Blue hour, Fan or Worm hole. The bass shakes the frames.
- **Voxels:** the room and the people in it as solid square tiles, each at its own distance. *Built ↔ Real room* goes from a drawn tile room to the real one. The beat knocks tiles loose.
- **Heat:** light is made only by change. Movement burns, then cools through the palette, and someone who stands still goes dark but for their edge. The only one of the four that does not need depth.
- **Net:** a glowing net hangs in the air and gives way round whoever walks into it. Made for a see-through screen: with *Glow* at 0 everything that is not net is exactly black.

**Air Bender** has *Room*, which draws the room behind in contour lines of its depth, and **Signal Melt** uses depth for its relief. Depth is relative, not measured in metres. Without it (the first seconds after the very first start, a helper that failed, or Reverse with the camera lined up with the wall) people stand rounded in front of a plain room, so every look still works.

### Air Bender in Live

**Live → Look → Air Bender** turns people into solid, glowing figures, and fast arms throw smoke off them. Start from Air, Fire or Water. **Throw** is how hard a fast limb drives the air ahead of it and is what *Movement on the bass* drives; **Smoulder** lets smoke stream off someone standing still; **Colours** sets body and smoke together. In Reverse only the smoke is drawn, never the body. It needs an ordinary camera, and people appear after the same two-second start as in Smoke. Check with `node scripts/verify-live.mjs --only=Bender`; it also writes `work/live/bender-sheet.png`.

### Strata in Live

**Live → Look → Strata** draws the people in front of the camera as lines that stream away from them. Start from Pillar, Torch, Halo, Sideways or Glitter. **Movement** brightens whatever moves, so an arm pulls the lines in; **Push** shoves them all outward and is what *Movement on the bass* drives. Flow and Colour flow are per second here, held by **Safety** (Gentle 3, Show 8 lines a second); Safety does not limit Push or quick movement.

Under **Camera**: *No background* keeps the room out; *Steady* averages the picture over time, less where someone moves, so raise it if far lines tremble; *Body* fills people in when the light is too poor to show detail. Brightness levels itself, so a dim room still makes lines. The test pattern shows three people swaying. Check with `node scripts/verify-live.mjs --only=Strata`.

## Time displacement

Effects → Time displacement makes parts of the frame show the layer as it was some frames ago. This is the slit-scan look: stepped terraces, tears and block-shuffled time. It's available for every layer except Morphogen, Ink *Evolving*, and Orbital Chroma unless its *Playback* is *Seamless loop*.

- **Delay map** picks which parts lag: rows, columns, rings, a diagonal or random blocks.
- **Time shift** sets how far back the map reaches, as a share of **Time span** (in frames). Negative values flip the map.
- **Time slices** sets how many moments are sampled. **Slice blend** goes from hard steps (0) to a continuous smear (1).
- **Map scroll** sweeps the map across the frame a whole number of times per loop.

Each slice is the looping source rendered again at an earlier moment, so no history is stored. The loop closes exactly, needs no warm-up and can be exported in any order. Each slice costs one extra render of the source, so 12 slices render about 12 times slower than the plain layer. Time displacement runs before Feedback and Flat colour, so both apply to the stitched result. It needs a source that moves: raise the source's Cycles per loop if the steps barely show. Three looks live under Library → Presets → Time displacement.

## Warp

Five effects under Effects → Add effect bend any layer. Each is off until you raise its amount, and layers using one cannot use Tile Edges.

- **Warp** bends the picture with Waves, Noise, Ripple, Magnetic or Plasma.
- **Liquid** pushes it along currents: Swirl, Flow, Ridge, Vortex or Chaos.
- **Luma Warp** moves it by its own light or by the layer below. Soft pictures suit it best: on very fine detail, such as Fractals, Edges and Contours break up into grain.
- **Polar** wraps the picture into a circle or unrolls a circle into a strip.
- **Mirror** folds it left-right, top-bottom, four ways or into a kaleidoscope.

Distances are shares of the frame height, so a look matches at every export size, and motion runs in whole cycles so loops close exactly. On a still Image, only Warp and Liquid move by themselves; give Mirror some turns per loop to animate it.

## Prism dome

Effects → Lens → **Prism dome** sends shells of glass bursting out over any layer. Each one drags the picture outward, splits its light into rainbows and leaves the picture whole behind it. Like every effect it is added at 0%.

- **Glass:** *Molten* flows in folds, *Cut glass* is made of prisms, *Lens rings* are the rings of a lighthouse lens. *In turn* gives each dome the next one.
- **Dome:** *Size*, *Thickness* (a thin ring to a solid dome), *Pull*, *Ripple*, *Detail*, and *Centre X/Y* for where the domes start.
- **Light:** *Prism* sets how far the colours are pulled apart. *Oil film* tints the glass, *Shimmer* adds glints and sparks, and *Rim* lights the outer edge.
- **Motion:** *Domes per loop*, *Overlap* and *Burst*. The usual five are one every two seconds in a ten-second loop, and loops close exactly. *Wander* starts every dome somewhere else.
- **Hold:** domes stop on the way, hang there while the glass keeps moving, tighten and tremble, then burst. *Hold at* is how big they are when they stop.
- **Build up:** domes start small and faint and grow one by one, up to a drop: one big bright dome from the centre that hangs less than the others, and at full *Build up* not at all. *Speed up* brings them faster and faster towards it. *Drops per loop* sets how often. Eight domes or more give it room.
- **To sound:** set *Domes per loop* to 0. One dome then stands still, and a sound link on *Size* pushes it. *Hold* and *Build up* take sound links and MIDI knobs too.

Many thick domes at once are slow to draw at 4K. Lower *Overlap* or *Thickness* first. A layer using it cannot use Tile Edges.

## More effects

These are in Effects → Add effect as well. Each is off until you raise its amount.

| Effect | Group | What it does |
| --- | --- | --- |
| Neon trails | Light | Lights up the edges as thin lines and combs glowing hairs out of them. |
| Light rays | Light | Shafts of light burst from the bright parts, away from a point you place. |
| Electric | Light | Lightning that bends round the shapes in the picture and strikes again and again. |
| Bokeh | Lens | Bright places open into discs, hexagons, triangles, stars or hearts. |
| Depth | Depth | Light and dark become a relief, seen from an angle. |
| Point cloud | Depth | Thousands of glowing dots hung in space: a sheet, a ball or a tunnel. |
| Raster lines | Depth | A tilted sheet of scan lines that the picture's light pushes into hills. |
| Blocks | Depth | A field of 3D towers, pins or balls under a swinging camera. |
| Shatter | Lens | Glass that breaks on every hit and pulls back together. |
| Punch | Warp | Kicks the camera on every hit: zoom, shake, roll and motion blur. |
| Chrome | Surface | Chrome, gold, oil film, holographic foil or black glass. |
| Labyrinth | Surface | Grows a living maze out of the picture. |
| Rain on glass | Lens | Drops that hold the picture upside down, run, and wipe the mist. |
| Cut-up | Surface | Panels of close-ups, miniatures and flipped colours that keep changing. |
| Tracker | Surface | Boxes, numbers and lines on the brightest places. |
| Datamosh | Signal | A broken video stream: the old picture is dragged along by the motion of the new one. |

Datamosh needs a layer that can use Feedback; the others work on every layer.

### The effect pack

Thirty more, added 28 December 2026. **Lens** is a new group; Prism dome, Bokeh, Rain on glass and Shatter have moved there. Bright shapes on black suit most of them best, above all the Light and Depth ones.

| Effect | Group | What it does |
| --- | --- | --- |
| Halo lines | Light | Glowing outlines run out from the shapes in the picture, one after another, like rings on water. |
| Lasers | Light | Laser beams in the colours of the picture sweep through smoke: a fan, crossed beams, a burst or a sheet of light. |
| Sparks | Light | Sparks leave the bright parts of the picture and rise, fall, burst outward or drift like fireflies. |
| Smoke | Light | The light in the picture comes off as glowing smoke that curls away. |
| Scanner | Light | A line of light sweeps over the dark picture and lights it up as it passes: across, round like radar, in rings or through its depth. |
| Liquid glass | Lens | Pieces of clear glass float over the picture, bend it at their edges and melt into each other. |
| Rave glasses | Lens | Every light throws rainbows, as through diffraction glasses: stars or spirals. |
| Black hole | Lens | Dark stars bend the picture round them, ringed with its own light. |
| Underwater | Lens | The picture lies at the bottom of a pool, under a moving net of sunlight. |
| Blur | Lens | Soft, zooming, spinning or streaked blur, a tilted lens, or frosted glass. |
| Fractal mirror | Warp | Mirrors inside mirrors: the picture is folded over and over into a jewel that keeps turning. |
| Infinite tiles | Warp | The picture tiles a curved world that shrinks for ever towards its edge, as in Escher’s circles. |
| Pixel stretch | Warp | From one line on, the picture is pulled out into long silky ribbons of colour. |
| Turning rings | Warp | Cuts the picture into rings that turn against each other like the lock of a vault. |
| Extrude | Depth | Bright shapes become the front of solid blocks that run back into the dark. |
| Solid | Depth | The picture is wrapped round a turning ball, cube, ring or drum. |
| Landscape | Depth | The picture lies down as hills and you fly over it. |
| Room | Depth | You stand in a room or fly down a shaft with the picture on every wall. |
| Fly-through | Depth | The bright parts come out of the distance, sheet after sheet, and pass you. |
| Reflection | Depth | The picture stands over dark water that ripples and carries its light. |
| Silk | Depth | The picture is printed on cloth that hangs, flies or lies crumpled. |
| Fur | Depth | The picture grows a coat of fur, longest where it is bright, and the wind runs through it. |
| Oil paint | Surface | Thick strokes that follow the shapes, with bristle marks that catch the light. |
| Threads | Surface | The picture made again in woven cloth, knitting or cross-stitch. |
| Burn | Surface | The picture is eaten away behind a creeping, glowing rim. |
| Glitch | Signal | The picture breaks into slices and blocks on the beat, then is whole again. |
| Bad signal | Signal | A weak broadcast: ghosts, a picture that rolls and leans, snow and false colour. |
| Circuit bend | Signal | An old games console with its memory wired wrong: tiles in the wrong places, in the wrong colours. |
| Waveform | Signal | The picture as a broadcast monitor measures it: every column drawn as light at the height of its brightness. |
| Magnets | Signal | A television tube with magnets held to the glass: its lines are pushed about and burn where they crowd. |

- **Examples:** Library → **Presets** → **Effect examples** has three ready-made settings of each, and ten stacks of two or three. Every card shows the selected layer with the example on it. A click puts it on in place of the last example; its effects land in the rack, ready to change. **No finish**, under *Finishes for any layer*, clears it. An example also replaces the layer's glow, feedback and other finishes; Undo brings them back.
- **To the beat:** Glitch, Lasers, Scanner and the others count their moves in whole numbers per loop, so they stay on the bar when the loop follows the tempo. Link any amount or setting to sound with **~**.
- **Stacking:** they work in the order of the rack. Try Extrude or Fly-through first, then Reflection or Smoke, then Rave glasses.
- **Going back:** an older build cannot open a project saved by this one, as it does not know the new settings. Keep a copy first.

## Feedback

Any layer except Feedback Glitch, Meridian, Morphogen and Ink *Evolving* can feed back into itself (Effects → Feedback). Orbital Chroma can with its *Playback* on *Seamless loop*. Each frame keeps a faded echo of the last one, zoomed, turned, moved and hue-shifted, and the new source is drawn with it. Flat colour and outlines then apply to the result, so echoes are re-banded into flat poster colour.

- **Echo blend:** *Mix* blends the echoes across the whole source. *Behind source* shows them only through transparent areas and frames. *Brighter* keeps whichever is brighter, for glowing trails.
- **Source frame** cuts a centred hole so the source becomes a border. With Echo zoom below 1, the borders nest inward into a tunnel.
- **Source window** keeps only the centre of the source. With Echo zoom above 1, the echoes stream outward around it.
- **Echo melt** pushes each echo along its own brightness slopes, so the trails smear.

- **Glitch echo:** *Vanishing point* moves where the echoes zoom to, and the frame or window with it. *Echo tilt* steps every echo sideways in perspective, like a staircase. *Echo lens* bends each echo so nested frames round off. *Frame rounding*, *Frame squareness* and *Frame edge* shape the frame or window; Frame edge draws a dark rule every frame so the echoes stack as steps. *Echo streaks* tear the outer echoes into lines, radially or straight to the nearest side. *Echo blocks* break echoes into jittering macroblocks and read them as hard pixels. *Channel slip* and *Colour crush* split and collapse colour, so older echoes turn into saturated glitch. The **Glitch Tunnel** finish applies all of this to any layer.

Motion values apply per frame. Loops close exactly, because the fading means the process forgets its start. Each export first warms up for up to about 270 frames, until the oldest frame's contribution falls below half-float precision, and then renders the loop in order. At 4K this adds a few seconds per export. In the preview, playback is exact. After a seek, the preview warms up for only 6 frames and settles as it plays, or in the background while paused. An edit applies from the next frame and older echoes age out. In Map and Perform a trail carries on through a loop locked to the beat and through a change of render size. Three looks live under Library → Presets → Feedback.

## Texture Cuts

A source that hard-cuts between unrelated textures: rock, gravel, 1-bit pixel fields, broken diagonal stripes, zig-zags and coloured blocks. *Cuts per loop* sets the pace, and the sequence repeats exactly every loop. *Texture set* keeps all six, the natural pair, or the four digital ones. Motion amount pans each texture during its cut; at 0 the first texture holds. As an overlay (Field background 0), stone opens up at its cracks and zig-zags drop their second colour.

Three looks feed Texture Cuts through the glitch echo into a tunnel: **Cut Tunnel** (square-on, streaking and crunching), **Square Descent** (a square window bent through a strong lens) and **Stair Fall** (tilted to one side, with radial streaks).

## Feedback Glitch

A feedback instrument: a box of fresh pictures is stamped into the middle of the frame, and every frame the previous picture is zoomed outward around it and corrupted, so old pictures become the glitching rings of a tunnel. Echoes keep full brightness until they leave the frame (raise *Fade* to let them sink), and the loop still closes exactly, because everything zooms out of the frame within a few seconds.

- **Picture:** concrete, stripes, sawtooth and static by default; *1* shuffles all ten, including the Texture Cuts textures; *2–11* hold one. *Picture changes per loop* sets how often it changes. *Box size*, *Box rounding*, *Static rim* and *Dark rule* shape the box and the steps it leaves.
- **Tunnel:** *Tunnel speed*, *Wobble*, *Tilt*, *Lens* and *Vanishing point*.
- **Corruption:** *Glitch events* (cells tear, posterise and swap channels), *RGB split*, *Colour drift*, *Contrast push*, *Pixel size*, *Hue shift*, *Colour crush*, *Block breakup*, *Streaks* and *Melt*.

Five looks: Feedback Glitch, Neon Collapse, Glitch Staircase, Static Bloom and Melted Signal. The same corruption is available to any layer in the Feedback finish: *Hold brightness*, *Glitch events*, *Colour drift*, *Contrast push* and *Echo pixel size*.

## Fluted Glass

A marbled field seen through reeded glass: vertical ribs that bend the picture behind them, in three panes that differ in rib position and colour but never in time. Six looks: Marble Glass, Glacier, Indigo Ink, Neon Ribs, Moss and Gold and Pastel Calm. *Flute width* slides from the finest ribs (60 across the window at its narrowest) to the widest (12 across the window at its widest), the same at every screen shape. *Breath* widens and narrows the window and the ribs, *Flow* moves the marble, *Colour drift* slides the colours round, and *Pane split*, *Seam A* and *Seam B* set how the three panes differ and where they meet. The breath, flow and drift always close with the loop.

**Safety** has three settings. *Gentle* caps the contrast between ribs and field at 0.20, field flow at 1 cycle per second, rib edge cycling at 3 Hz and colour drift at 0.05 turns a second. *Show* (the default) caps contrast at 0.40, flow at 2.5 cycles per second, rib edge cycling at 3 Hz and drift at 0.12. *Open* has no cap on contrast, flow, edge cycling or drift. Ribs thinner than the pixel floor (3 px in Gentle, 2 px in Show and Open) fade out into the average tint rather than being held at that width. The loop never changes length; if the breath would move a rib edge faster than the setting allows, its swing shrinks instead (Gentle also shrinks it when a breath would be shorter than 8 seconds, Show 4). The caps cover the loop's own motion only: live links, MIDI and canvas drags on *Flute width*, *Window*, *Breath* and *Pane split*, and tempo-sync loops, can move ribs faster until the planned rate guard. No setting is a certified photosensitivity test. For viewing distance, which tier to use and what the caps leave out, see [the installation note](docs/fluted-glass-installation.md).

## Louvre Totem, Wave Strands, Lens Lantern, Agate and Dot Lattice

Five instruments with six looks each, eight for Agate and seven for Dot Lattice. All five close exactly with the loop, hold completely still at Motion 0, take every colour from the layer's palette, and work as an overlay at Field background 0.

- **Louvre Totem:** a glowing 3D figure seen through stacked lens slats. *Figure* holds one shape or changes through them slat by slat (*Sweep*). *Slat lens*, *Slat bow* and *Slat slip* decide how far the slats break the figure up.
- **Wave Strands:** rows of bending bands with light travelling along them. *Bend*, *Curve* and *Swing* shape the wave; *Twinkle* and *Contrast* decide how much of it falls into the dark, *Shadow* sends slow pools of black through the weave, and *Edge light* draws a thin bright line down every bend.
- **Lens Lantern:** a lamp of rising colour behind glass rods. *Lens power* bends the lamp in each rod, *Prism* splits its edges into colour, *Back glass* adds a cooler copy behind that bends the other way, and *Rise* sends the colour up through it. With several *Copies*, *Stagger* makes the light chase along the row.
- **Agate:** thick, wandering rings around one to five *Eyes*. *Finish* switches between Film, Neon, Thermal and Paper. *View* switches from Flat to Tunnel, a dive down a pipe papered with the rings, with *Travel* for its speed and *Petals* for the rings around its wall.
- **Dot Lattice:** a wall of dots folded by a hidden *Relief* (pyramid, cone, ridge, dunes or twin peaks). *Fold* packs dots into bars on one side and spreads them on the other, *Colour split* pulls the three colours apart there, and *Pulses* sets how many waves of light pass each loop.

Waves of light in Dot Lattice, and in Louvre Totem's *Colour cycles*, cover most of the frame. A high count on a short loop, or a fast Perform speed, can make them flash. Check Set warns when a clip's own settings pass three flashes a second; it does not count live moves or sound links.

## Solid Light, Cathedral, Fracture, Iris and Event Horizon

Five instruments with eight looks each. All five close exactly with the loop, hold completely still at Motion 0, take every colour from the layer's palette, and work as an overlay at Field background 0. Their colours mix without passing through grey, and the hottest light burns out the way film does.

- **Solid Light:** light hanging in smoke. *Light* picks sheets, hollow cones you can look down, or single beams. *Lamps* hangs them in front of you, above, below, at the sides or in the corners. *Side view* and *Height view* walk you round the room, and *Floor* is a dark mirror that catches the light where it lands and shows the room again below.
- **Cathedral:** an endless hall of arches lit from hidden lamps, over a wet floor. *Arch* sets the shape. *Bend*, *Climb* and *Twist* curve the hall. *Light wave* sends light down it. *Stained glass* opens coloured windows in every bay and throws their light on the floor. Ring with *Floor* at 0 is a whole tunnel.
- **Fracture:** a wall cut into real 3D pieces, with light behind it. *Movement* breathes it, bursts it, drops it to show the next wall, or lifts it into a slow whirl. *Sparks* fly out on every break. *Strike* moves the point of impact, so you can place it on a real feature of a building.
- **Iris:** living eyes. *Pupil* is made to be linked to the bass, *Slit* turns it into a cat's eye, *Galaxy* turns inside it, *Eyes* fills the frame with a crowd, and *Dive* falls through one pupil into the next for ever.
- **Event Horizon:** a black hole that bends the light of its own disc. *Tilt*, *Distance* and *Gravity* are the big moves. *Plunge* falls in and climbs out once a loop, and *Jets* fires beams from both poles.

Solid Light's Rig, Crossfire, Duel and Barrel, and Cathedral's Express, are the heaviest at 4K. Check Set warns when chases, light waves, breaks, blinks or pulses pass three a second.

## Infinity, Ferrofluid, Medusa, Lightning and Swarm

Five instruments with eight looks each. They close exactly with the loop, hold completely still at Motion 0, take their colours from the layer's palette, and work as an overlay at Field background 0.

- **Infinity:** neon round a mirrored solid, reflected for ever. *Cut* shaves the corners until a cube has become a diamond, and every step between is a whole solid. *Distance* under 1 puts you inside the mirrors, and *Dive* takes you in and out once a loop. *Lamps* hangs glowing balls inside.
- **Ferrofluid:** black liquid metal pulled into spikes by magnets. *Body* is a ball, a pool or a tower. *Magnet power* is made to be linked to the bass, *Heat* lights a fire between the roots, and *Oil film* lays a rainbow over the black.
- **Medusa:** living jellyfish, see-through and lit from behind. *Stroke* is made to be linked to the kick; everything that hangs from the bell repeats the stroke a moment later. *Heart* is a lamp inside the body. *How many* turns one giant into a bloom, and *View* goes from underneath to overhead.
- **Lightning:** *Scene* is a storm, a plasma globe, arcs from side to side, or a burst from the middle. *Linger* runs from a flash to bolts that burn until the next takes over. *Cloud* is real depth of cloud with each strike shining inside it, and *Sea* catches the storm in broken glints.
- **Swarm:** up to 160,000 sparks. *Form* and *Turns into* pick two of nine shapes and the swarm pours from one to the other. *Burst* is made to be linked to the kick, *Flow* to the highs. *Distance* under half puts you in the middle of it.

Infinity is the heaviest of the five at 4K. Check Set warns when strikes, bursts, or light and magnet pulses pass three a second; it does not count live moves or sound links.

## Corridor and Voxels

Two instruments about depth, with eight looks each. They have a dancer of their own, drawn from joints, so no camera is needed. They close exactly with the loop, hold still at Motion 0 and take their colours from the layer's palette.

- **Corridor:** a drawing in light that leaves itself behind, over and over, down an endless hallway. *Shape* is a dancer, a crowd, a ring, a star, an arch or a heart. *Sink or rush* sends the drawings away from you, or at you. Close *Space between* and a waving arm opens like a fan. *Solid bodies* lets the near ones hide the far ones, *Dust* breaks the far ones apart, and *Shake* moves the frames like a string and is made to be linked to the bass.
- **Voxels:** a room of square tiles with something standing in it: a dancer, a ball, a ring, a knot, a box or towers. *Grid* makes the tiles click from place to place, or glide. *Burst* is made to be linked to the kick. *Shape colour* picks which palette colour the shape takes, so it stands out from the room.

Corridor is the heavier one at 4K; at 1080p both hold 60 pictures a second. Check Set warns when pulses or bursts pass three a second.

## Creature

Hand-drawn hollow creatures that dance on the beat, open up and tear. Thirteen bodies, and any of them can have a second one growing out of it.

- **Looks:** Sprout, Whole Life, Parade, Snail, Gulper, Bone Serpent, Drifter, Red Mask, Knot Hand, Walker, Twins, Shreds and Chimeras.
- **Who:** *Body* and *Crossed with* pick the kind, *Creature* picks another individual of it, *Strange* adds eyes, horns, feelers and lumps.
- **On the beat:** *Bars per loop* says how many bars the loop lasts; poses land on the beat and *Pulse* swells on each one. *Life* is Stays alive (it dances without an end) or Whole life (it grows, opens and tears once). *Creatures per loop* lets several take turns, each bursting on the first beat of a bar.
- **Live:** turn *Creature*, or push *Next* past the middle from a pad, and the old one bursts on the next beat or bar (*Changes on*) and the new one grows. This happens only while the picture plays; an export draws the creature that is set.
- **Sound:** made to be linked: *Swell* to the bass, *Holes* to the highs, *Tear* by hand on the drop. The next drawing takes the sound up, so a low *Hold* follows faster.
- **Tempo:** in Create the loop is as long as the composition: 4 bars at 124 BPM last 7.7 seconds. In Map and Perform, lock the loop to the same number of beats.

Loops close exactly. *Hold* keeps each drawing for several frames, and a held drawing is not drawn again, which is what makes 4K possible. Playing at 4K, the drawing itself has 1440 rows; stills and exports are drawn in full.

## Lino Masks, Clay, Paper Stage, Brush and Dancers

Five hand-made loops with eight looks each. Everything lands on the beat, and every loop closes exactly, from 1 to 16 bars.

- **Lino Masks:** printed masks. Fly from one mouth into the next, or let a choir of three, eight or eighteen sing in turn. *Sing* is made to be linked to a voice.
- **Clay:** a lump of modelling clay lands on every beat and squashes, and the pile sinks to make room. One pile, three, or a crowd.
- **Paper Stage:** cut paper springs up from its fold, as a street, a mirrored pair or a wheel.
- **Brush:** strokes painted on the beat that dry and run out. Loose, or folded two to six ways.
- **Dancers:** cut-out figures that strike a pose on the beat, with earlier poses in colour behind them. One, a pair, three, a ring or a crowd.

They share their main controls. The first one (*Mask*, *Lumps*, *Set*, *Painting*, *Routine*) picks one of a hundred. *Next* brings another from a pad, and *Changes on* makes it wait for the beat or the bar; both act only while the picture plays. *Kick* hits by hand, or linked to the kick drum. *Strange* makes them odder. *Hold* keeps each drawing for several frames, and a held drawing is not drawn again.

In Create the loop is as long as the composition: 4 bars at 124 BPM last 7.7 seconds. In Map and Perform, lock the loop to the same number of beats. While playing, a drawing has at most 2160 rows (Lino Masks), 1440 (Paper Stage, Dancers), 1080 (Brush) or 900 (Clay); stills and exports are drawn in full.

## Afterimage

A dark figure dances and leaves its poses behind. Each new pose is a see-through wash with a hot outline; it stays where it was, runs through the palette as it ages, and ends as scraps of line.

- **Looks:** Wings, Vogue, Club, Pirouette, Hands, Gull, Duet, Chronograph and Shockwave.
- **Controls:** *Figure* (Dancer, Hands or Bird), *Dance* and *Flow to hit* for how it moves; *How many* and *Canon* for a row that follow one another; *Echoes kept*, *Wash*, *Outline*, *Break up* and *Grow* for what stays behind.
- Loops close exactly, so it can be scrubbed and exported like any other instrument.

In Camera, **Signal Melt** does the same with real people. Its first start is **Afterimage**: the person in black and white, all the colour in the echoes. *Black and white body*, *Poses break up* and *Poses grow* also work with every other start. In Reverse the black-and-white body is left out.

## Arabesque

Ornament that builds itself: dots grow into flowers, flowers into lace, then it sinks away while the next one is already growing. Moorish tiles lie behind it, so the wall is never empty.

- **Looks:** Jade and Gold, Honeycomb, Gold Wire, Scarlet Dome, Night Tiles, Frost, Royal Cloth, Spinning Wall, Alhambra, Palace Ceiling, Souk Lamps, Vine Wall, Two Suns, Hammam, Star Vault, Fallen Leaves, Carved Plaster, Coloured Window, Paper Garden and Brass Lantern.
- **Controls:** *Growth* is the one to play. Set *Growths* to 0 and your hand, or the bass, does all the growing. *Made of* chooses the material: Neon, Plaster, Gold, Stained glass or Cut paper; on all but neon a light goes round it once a loop. *Drawing* chooses what grows: Lace, Scrolls, Stars, Leaves, Arches, Lotus, or Mixed for a different one each time. *Vary* melts the drawing into another as you turn it. *Layout* repeats it on squares, a honeycomb or damask, over a dome, round two domes or in a whirl, and *Fly* carries you through. *Wall* chooses the tiles behind: Stars, Girih, Scales, Lanterns or Zellige. *Uneven* lets some parts grow further than others. *Repeats*, *Petals* and *Detail* set how fine it is; *Spread* sends the growth out from the middle. *Tilework* is how bright the tiles are; *Overlap* at 0 makes the growths take turns.

## Blacklight

A wall of neon drawings, lit a part at a time. Each patch shrinks away now and then and something else springs up.

- **Looks:** Tapestry, Lagoon, Giant Doodle, Chalk Wall, Ember Script, Big Flower, Micro Print, Mirror Mask, Day of the Dead, Star Chart, Kiss Wall, Paisley Silk, Hypno Swirls, Rabbit Hole, Parade and Lucky Charms.
- **Controls:** *Layout* hangs the drawings as a patchwork, in rows, as a mandala, in one or two tunnels or in a whirl, and *Fly* carries them, or you, along. *Pattern* chooses what is drawn: Everything, Garden, Eyes, Swirls, Sea, Sky, Paisley, Totem, Love, Fiesta, Charms or Creatures. *Shuffle* swaps the drawings one by one as you turn it, and *Redraws* is how often they change by themselves. *Echoes* draws rings round every drawing, so the wall behind is never bare. *Light waves* and *Zone size* decide how much glows at once; *Patches*, *Detail* and *Vines* set the drawing; *Mirror* folds it like a tapestry.

## Rosettes

A field of ringed flowers in two inks of light that add up where they meet.

- **Looks:** Two Inks, Close Up, Reef, Falling Out of Step, Black and White, Gold Coins, Fly Agaric, Sea of Eyes, Star Carpet, Heart Field, Minster Glass, Whirlpool, Patchwork, Satin, Giants and Shell Dome.
- **Controls:** *Shape* is the outline the rings follow: Round, Stars, Squares, Hearts, Swirls or Mixed. *Layout* lays the flowers on a flat field, a dome, two domes or a whirl, and *Fly* carries you through. *Rings* is the one to play. *Sizes* sets giants among tiny ones, and *Relief* turns the flat ink into swollen satin with a light going round it. *Build* starts the loop with every flower alike and lets them grow apart; *Swell* sends waves through the field; *Two inks* moves the colours apart.

## Graphic Patterns

Nine families: Pillars, Circle blooms, Packed tiles, Spiral forms, Circuit paths, Scales, Weave, Cut shapes and Petals, with 56 looks.

- **Made of** is what the shapes are: flat colour, gloss, plaster, gold, stained glass, cut paper or neon. A light goes round them once a loop. **Original** is the plain drawing older files were made with, and they open with it unchanged.
- **Relief** rounds the shapes. **Lift** raises them off what is behind and lengthens their shadows.
- **Layers in each shape** stacks smaller copies inside every shape; **Layer ripple** makes them spread and gather in a wave.
- **Colour mix** goes from one run of colour over the whole pattern to a colour of its own for every shape.
- **Layout** bends the pattern round a tunnel, two centres, a spiral, a mirrored wheel, or a floor and ceiling. **Fly per loop** takes you through it.
- **Openings per loop** keeps a Petals flower opening for ever; below zero it closes.

The three cell-wave looks (Mint / Magenta, Cross Current, Glass Ripple) keep their own light and take only the layouts.

## Op Fold

Stripes, checks, arches, triangles, dots, waves, stars, eyes, cubes, basket weave and spirals on paper that folds into itself again and again.

- **Looks:** Black and White, Riso, Fan, Weave, Totem Mask, Blue Print, Mirror Court, Neon Signs, Paper Tunnel, Big Wheel, Check Ball, Arcade, Harlequin, Spot Paper, Silk Waves, Star Courtyard, Watching Wall, Cube City, Woven and Dizzy.
- **Controls:** *Shape* lays the folds out as a sheet, a diamond, a wheel or a tunnel, and *Fly* carries you along. *Shuffle* refolds the sheet piece by piece as you turn it. *Pattern* is what is printed on the paper. *Lift* raises each fold off the one below, so it throws a shadow. *Bulge* pushes a ball through it. *Slide* moves the folds; *Folds*, *Stripes*, *Skew* and *Nest* set how dense it is; *Colour* goes from one ink to a colour for every piece.

All four loop exactly, hold still at Motion 0, and need no preparation.

## Chroma Blocks

A wall of sliding blocks, each filled with flat colour, a glowing spectrum, thick bars, fine lines or nothing. Eighteen looks. Hall of Light and Corner are rooms: wide bands of light run along the walls and shine on a polished floor. Afterglow, Aurora and Colour Room are flat walls of the same light, with long blends of colour rolling through. Glide and Horizon are calm blocks drifting one way. The others are Night Drive, Colour Score, Spectrum Panels, Neon Stack, Meltdown, Sun Disc, Diamond Cut, Shape Shifter, Barcode, Light Speed and Light Organ.

- **Mix:** *Solid*, *Spectrum*, *Light*, *Bars*, *Lines* and *Gaps* are faders for how many blocks get each fill. Their balance matters, not their total; all at 0 clears the wall. Hall of Light, Afterglow and Colour Room are single full-width blocks, so lower *Block width* and raise *Rows* there before mixing fills or using *Slide*.
- **Shape:** *Layout* bends the rows into a wall, rings, diamonds, chevrons, a tunnel you fly down, a *Hall* or a *Corner*. *Morph* melts through the first five once a loop. *Floor* adds the polished floor. *Rows*, *Block width* and *Uneven* set the grid; one row always fills the frame, for tall panels. Use *Direction* to stand the rows upright.
- **Blend:** *Light* fills blocks with broad glowing bands and razor lines, parted by black. *Detail* sets how many fit, *Scroll* rolls them and *Swell* makes each one breathe. A *Block width* of 2.5 or more runs them the full width. *Melt* takes the wall from hard blocks to continuous bands of light. *Fringe* sets how far colour spills over each edge.
- **Calm or busy:** *Rows move* sends the rows both ways, one way, or in step at one speed. For the calmest wall use One way or In step with *Recompose* and *Colour trips* at 0; raise either to stir it up. *Height* closes the wall to a thin band across the middle.
- **Motion:** *Slide* moves the rows past each other, or rushes them at you in the tunnel, *Travel* marches them across the wall or outward from the centre, *Pulse* strikes blocks with light that dies away, *Pulses* times per loop, *Scroll* rolls light through the blocks, *Recompose* deals new layouts block by block, and *Colour trips* sends flat blocks round the palette. Every one closes with the loop, and Motion 0 holds completely still.
- **Colours:** the first and third palette colours edge every band of light, the fourth is its bright heart, the second and fifth are accents, and the last is the ground.

Fast settings on a short loop can flash. Check Set counts the busiest of *Scroll*, *Slide*, *Travel*, *Pulse* and *Recompose*, but not live moves or sound links.

## Live

Live turns a camera into projected artwork as it happens. It is the **Camera** workspace (⌘2), called Live in older notes and on a Map shape. Nothing in Live is exported or recorded, and camera video never leaves the computer.

### Signal Melt in a browser

Run `npm run dev:signal` and open [Signal Melt](http://localhost:5174). Drag the demo figure or focus the artwork and use the arrow keys. **Use camera** turns the participant's silhouette into colour and pose trails. Hold still to charge the effect, then move to release it. Use **Fullscreen** to fill a display.

For sharing, `npm run build:signal` creates the static site in `work/signal-melt-web`. Open its `index.html` directly for the interactive demo. For camera play, run `npm run preview:signal` locally or publish the contents of the folder, including `mediapipe`, to an HTTPS static host. The browser asks for camera access when a participant chooses **Use camera**. Camera frames are processed on the device.

**Setting up**

1. Put the camera at the wall you are projecting on, facing out at the people. Keep the projected picture out of the camera's view, or the artwork reacts to itself.
2. Open **Camera**. The first time, macOS asks for camera access. If it was refused, allow Form & Field in System Settings › Privacy & Security › Camera and reopen the app.
3. Choose the camera under **Source**. **Test pattern** gives moving shapes to try a look without a camera, and **Use a video file** plays a clip in the preview. A camera that is disconnected starts again by itself when it is plugged back in.
4. Tick **Show tracking** to see the camera with the movement it has found drawn over it. Use the four **Area** sliders to leave out screens, curtains and bystanders. Raise **Camera noise floor** if a still room lights up; raise **Sensitivity** if gestures barely register. This view only ever appears on your screen.
5. Choose the projector under **Display** and press **Open output**. The artwork fills that display. **Close output** takes it down; Esc never closes a projector.

**Blackout** (or **B**, on any screen) makes the output black at once while everything keeps running. **Clear** wipes the artwork.

**Paint** is the first look. Moving lays down opaque, bristly strokes of colour; standing still lets them fade. Movement sets how readily paint appears, Stroke length and Spread shape each throw, Bristle goes from broad strokes to fine hairs, Fade time is how long paint lasts, and Colour change is how quickly the colour moves through the palette.

Every slider takes a typed number: click its value. Double-click the slider or its label to reset it.

**Kaleidoscope** folds the camera or a video into a turning pattern. **Symmetry** and **Mirrors** or **Repeat size** set the fold, and **Spin** turns it. **Spiral** wraps the picture inward instead, at the speed of **Zoom**.

**Smoke** is the second look. Choose it under **Look**. People are made of smoke: their shape fills with churning smoke in the palette's colours, and moving tears smoke off them. Their camera picture never appears on the wall.

- **Start from** sets every smoke control at once:
  - *Wispy*: a faint figure streaming long trails upward.
  - *Smouldering*: a clear smoky figure steadily giving off smoke.
  - *Solid*: a thick figure that barely sheds, with heavy smoke hanging where they moved.
- **Density** runs from a faint figure to a thick one.
- **Emit** is how much new smoke comes off people, moving or still. At 0 they add none and only push the smoke that is already there.
- **Smoulder** is how much smoke streams off a still figure.
- **Movement** is how hard people push the smoke. **Rise** and **Smoke life** shape it.
- **Calm ↔ Wild** sets how the smoke moves: at Calm it flows in smooth ribbons and movement throws it gently; at Wild it breaks into curls. The middle is how Smoke always behaved.
- **Vividness** keeps colours bright where smoke mixes, instead of fading towards grey.
- **Forever**, under Smoke life, keeps smoke from ever fading and keeps it inside the picture. Fill the room with Emit up, turn Emit down, then move through it and swirl it around. **Clear** empties it.
- **Colour change** and **Palette** set its colours. Smoke keeps its own palette, separate from Paint's.

With Smoke chosen, Setup gains a **Finding people** section:
- **Show people** marks who Live has found: blue for a person, pink for their outline. It appears on your screen only.
- **Ignore still** stops anything that has not moved for that long from counting as a person, such as a poster or a coat. People standing still still sway enough to stay in. Tick **Count still objects too** to turn this off.
- **Use empty room**, with **Capture empty room**, only counts what differs from a picture of the room with nobody in it. It needs a fixed camera and steady light. Capture again after opening or closing the output.
- A status line says whether people finding is running, behind, or has failed. If it fails, Smoke keeps reacting to movement on its own.

People are found on this computer by Google's MediaPipe Multiclass model, which ships with the app. Nothing is downloaded, recorded or sent anywhere.

**Limits to know**

- People are not picked out from the room: anything that moves paints. The Area sliders and camera placement are the remedy.
- A webcam needs light on the people. A dark room gives noisy tracking.
- Mirror is on by default, which is right for a camera facing the people.
- While the output is open the camera belongs to it, so Show tracking is unavailable until you close the output.
- Video files play in the preview only. Use a camera or the test pattern to drive the output.
- The person-finding model is built for people fairly near the camera. Crowds at a distance are untested.
- Measured performance is in `docs/live-performance-2026-11.md`. It has not yet been measured with a real camera and projector.

## Projection delivery

**Export → Delivery format** offers mastering formats (ProRes 4444, ProRes 422 HQ, 16-bit PNG sequence) and projection playback formats: **HAP Q** (best quality), **HAP** (smallest) and **HAP Alpha** (transparent). HAP is decoded on the GPU by MadMapper, Resolume, Millumin and TouchDesigner, so 4K loops scrub and play smoothly. HAP needs dimensions that are multiples of 4; 4K frames are written in 8 chunks for parallel decoding. Projector sizes include DCI 4K, 4K WUXGA and WUXGA.

**Anti-aliasing** renders the whole composition at 2× or 3× the delivery size and filters it down with a Mitchell filter, removing edge shimmer and moiré from fine lines. 2× takes roughly 2.5× as long per 4K frame. 3× is limited to 8192 pixels per side, so it suits HD and smaller deliveries. Fine film grain is softened slightly by the filter.

**Loop seam check** runs after every export. It compares the six frames either side of the loop point and reports when the step from the last frame back to the first is larger than any nearby step (a pop) or when the motion changes speed there (a hitch). A seam is reported in the export panel but never stops delivery. To check the whole library, run `env -u ELECTRON_RUN_AS_NODE node_modules/.bin/electron scripts/seam-audit.cjs`, optionally followed by preset ids. Results go to `work/seam-audit/results.json`.

## Workspace

The canvas takes priority. The row under the picture selects layers; expand **Layers** for order and per-layer variation actions. ⌥-click a layer's eye to see it alone; ⌥-click again to bring the others back. **Library** shows the library panel, a searchable list of instruments and looks that is also on the other workspaces; press **L** to show or hide it. Its size button goes from pictures to small ones to a list. The device rack is along the foot; the side panel shows the same settings in one column, with secondary geometry under **Advanced shape**.

Playback, timeline, duration and **Vary** share one compact bottom dock. The settings button beside Vary opens variation amount and **Keep** locks. Panel layout is remembered separately from the composition.

| Shortcut | Action |
| --- | --- |
| **⌘1–⌘5** | Switch workspace: Create, Camera, Map, Perform, Mix |
| **⌘K** | Search every command |
| **⇧⌘M** | Show/hide the MIDI map (what each MIDImix knob does now) |
| **?** | List the shortcuts |
| **B** | Blackout, on every screen (except while typing in a text field) |
| **L** | Show/hide the Library |
| **I** | Show/hide the device rack, or the side panel |
| **F** | Focus the preview; press again to restore the layout |
| **Space** | Play/pause in Create; tap the tempo in Map and Perform |
| **Esc** | Close an open drawer/settings panel, then exit focus mode. Esc never closes a projector |

The layer list has no key: use the Layers button. These shortcuts leave text fields and export dialogs alone. Focus mode also has a visible exit button. The desktop window can be resized to 960 × 640.

The [workspace research and measurements](docs/research/workspace-ux-2026-11-10.md) record the design rationale and before/after canvas area. `npm run test:ui` builds the current app and verifies the workspace, gestures, persistence and native media exports. The earlier fixed-panel smoke script is retained as `scripts/verify-ui-legacy.mjs` for reference.

## Interactive canvas

Select a visible layer, then work directly on its preview:

| Gesture | Action |
| --- | --- |
| Click | Vary the selected effect using the current variation amount and Keep locks. |
| Drag | Shape the pattern with two controls chosen for the instrument. Horizontal movement changes the first; upward movement increases the second. |
| Ctrl + drag | Pan the selected layer. |
| Ctrl + scroll | Zoom the selected layer around the cursor, from 5% to 800%. Trackpad pinch events use the same path. |
| Shift during a gesture | Use finer movement or zoom. |
| Percentage / reset button | Restore the layer's pan and zoom. |

The preview identifies the selected layer and shows the two parameter values while shaping. Each drag or short wheel burst is one undo step. Framing and shape changes save in the project and carry through to stills and movies. Ctrl navigation explicitly edits layer transforms; Keep locks govern variations and shaping. Shape gestures skip animated and preparation-only controls. Animated position or scale routes must be removed before direct framing so the gesture cannot fight an animation.

Focus the canvas with Tab: Enter or Space varies, arrow keys shape, Ctrl-arrow pans, and Ctrl-plus/minus zooms. Shift makes arrow adjustments finer. Space elsewhere retains playback control. Imported images support click variations and Ctrl framing.

The preview renders at the display's pixel density within a 4K pixel budget. Magnified repeating graphics render their geometry at the current view resolution, keeping fine outlines and contours sharp as you zoom. Small repeating fields retain filtered sampling. Imported images retain the detail present in their original pixels.

The interaction design and API research are recorded in [canvas interaction research](docs/research/canvas-interaction-2026-11-09.md). Run `npm run test:interaction` to build and verify the gestures in the real desktop application.
Run `npm run test:zoom` to compare 2×, 4× and 8× graphics against native-resolution reference crops and check that rotated solid tiles retain continuous coverage.

## Deeper effect controls and finishing

Every layer now has **Effects → Tone**: Tonal contrast, Contrast pivot, Midtone gamma, Shadow lift, Highlight compression and Vibrance. These work on luminance and colour before layer blending, preserving alpha. Contrast pivot takes effect when Tonal contrast differs from 1. Reset any numeric parameter with its ↺ button; this is a normal undoable edit.

The four material instruments expose **Advanced shape**, **Advanced motion** and **Advanced material** sections. Field stretch, Domain warp, Warp scale, Field twist and Motion phase are shared. Warp scale needs a nonzero Domain warp. Lit materials add Light elevation, Fill light, Directional sheen, Sheen direction and Clear coat; Sheen direction takes effect when Directional sheen is enabled. The new directional highlight is also available on Surface and Oil Slides.

Family-specific controls add ink seed coverage, development and edge pigment; staggered rounded shutters; and circular and harmonic nodal figures. Ink preparation controls are not animation targets. Their cache keys include every preparation setting.

Each new instrument has a fourth exploration look that demonstrates these controls. Neutral migration defaults preserve existing artwork.

**Effects** also has **Colour split**, **Gradient map**, **Colour balance** and **Key**, and Glow gains **Glow colour spread** and **Glow streak**. **Time displacement** gains **Time mode** (Delay map, Echo, Median, Darkest, Brightest), **Direction**, **Twist**, **Time zoom**, **Colour reach** and **Colour lag**. All of them start off, so existing projects look the same. Seven new finish looks use them: Neon Map, Anamorphic, Time Vortex, Ghosts, Long Exposure, Premonition and Brightness Time. Results are in [the colour and time proof](docs/colour-and-time-proof.md).

Volume Banding suppression uses deterministic sampling dither; High quality reduces the resulting sampling texture. Directional highlights are filtered against rapid normal changes to reduce sparkle. All render and grading changes use the shared compositor and native output pipeline. The detailed audit and research are in [the professional effect audit](docs/professional-effect-audit-0.10.md).

## Per-element timing

Surface, Graphic Patterns and Kinetic Relief have three Motion controls that stop a layer moving in unison:

- **Delay spread** makes each element (band, ring, drip, tile, glyph, path or panel) run behind the first by up to one whole cycle. 0 moves everything together.
- **Delay from** chooses where the motion starts: the left side, the centre, or the top-left corner.
- **Pause** makes each element hold still for part of every cycle, then move.

Delays are fixed in time and the pause maps each cycle onto itself, so loops still close exactly. At 0 the layer renders exactly as before. With Pause on, Surface drips run down from above the frame, swell at their own depth and drain away before the next one starts.

Kinetic Relief also has **Panel sizes**, which mixes large, medium and small panels in the solid relief instead of one uniform grid.

## Fractal flight

**Zoom flight** flies continuously into the pattern. Julia sets dive toward a repeating point of the set (a repelling period-2 cycle), where the set repeats exactly at a smaller scale. Each loop goes deep enough to land on the start's own copy, so there is no crossfade and the frame stays full of detail. If that cycle is too weak to zoom, and on Kaleidoscopes, the next zoom step fades in over the last fifth of the loop instead. **Outside colour** (Julia) fills the space beyond the set with dim colour bands instead of black. To keep playback smooth, the live preview draws fractals with one sample per pixel and traces the Mandelbox at half resolution; exports always use the full Render quality at every pixel. **Fly in** (Mandelbox) moves the camera inside the box toward its folded core and turns it once per loop. Both are 0 by default. The 2D presets now fill the frame and fly; the Mandelbox presets are viewed from inside.

## Living Ink

Loop ink travels one pattern period per loop. Delay spread, Delay from and Pause make that travel arrive in gentle pulses across the frame. Evolving ink has **Colour by age**, which colours new growth differently from old; Ink Estuary uses it with flat colour and keeps its ink between about 30% and 65% of the frame.

## Oil layouts and colour from an image

Oil Slides has a **Layout** control. *Slide* is the original pools pressed by a moving glass. *Pour* fills the frame with one paint mass and laced cells that swell and close in their own time. *Lacing* runs ribbons edge to edge, laced inside with dark threads. **Glass dome** shows or hides the dome; at 0 only the paint remains. Acrylic Pour and Lace Ribbons use the new layouts, and Cobalt Tide is a Pour under the glass.

Any layer can use the **Colour from below** blending mode. The layer keeps its shapes and its light and dark, and takes its colour from the layers under it. To use a paint scan or photograph, import it as an image layer, put the effect above it and set the effect's Blending to Colour from below.

## Resonant Sand and Sculpture

Resonant Sand has a **Mode score**: the plate holds one figure, then the sand snaps into the next mode, stepping through up to three changes and back to the first each loop. **Snap time** sets how long the sand takes to reorganise, from an instant cut at 0, and **Plate fill** colours the plate between the sand lines with two palette colours.

Sculpture has **Turns per loop**, which turns the form whole times each loop on a tilted axis so its silhouette keeps changing. All Sculpture presets are now framed close, in flat colour with outlines.

## Preset library

The library has 88 presets, including the looks for Texture Cuts, Feedback Glitch, Liquid Light and Oscilloscope. After 0.13, Velvet Currents was retired and 14 more presets were removed: four Oil slides that repeated one composition in different colours, two Living Ink mazes, seven weak or duplicated Graphic Patterns and the Deep Bloom portal. New Graphic layers now start from Lava Columns. In 0.13 the library was cut from 151 to remove near-identical looks, pastel looks that do not read on a projection wall, and the 20-look signature collection (each was a recolour of another preset). Kept presets use saturated palettes on a dark ground; Kinetic Relief and Resonant Sand start in flat colour with outlines.

**Presets → Finishes for any layer** holds eleven finishes: Tunnel, Bloom Echo, Glitch Tunnel and Melt (feedback), Terraces, Block Shuffle and Ring Delay (time displacement), Soft Glow, Dream Haze and Hot Highlights (glow), and Glowing Trails (feedback with glow). A finish applies to the selected layer, Graphic Patterns included, and replaces any finish already on it. A layer that cannot take what a finish uses, such as echoes, time or glow, is not offered that one. **No finish** turns all three off. Recursion Tunnel and Time Terraces remain as Surface presets that show a finish on a source.

The randomizer stays near an authored recipe for the current family and variant. It changes groups of related controls together and chooses a complete authored palette rather than mixing random swatches. Julia constants, algorithm switches and coverage options are held deliberately; locked or animated controls are retained. **Undo** restores the previous variation.

## Surface controls

Version 0.6 has twelve pattern variants:

| Pattern | Variants |
| --- | --- |
| Bands | Flow, Braids, Ribbons |
| Contours | Terrace, Ripples, Vortex |
| Drips | Melt, Beads, Strands |
| Fusion | Portal, Twin Portals, Lens |

**Pattern density** changes the frequency of the pattern, independently of loop timing. **Stretch** changes its proportions; **Centre horizontal/vertical** position the focal point. **Flow** controls the smooth original distortion, and **Turbulence** adds stronger domain curls. **Detail** changes finer flow. **Roundness** softens edges, corners and liquid bodies.

**Relief** changes shading and depth. **Light angle** moves the light around the surface and **Roughness** changes the width of highlights. **Softness** widens colour transitions. **Negative space** cuts dark channels into the artwork; use a mask for transparent cutouts. Exposure, Saturation and Hue shift are together under **Effects → Colour**.

Very small rings and thin patterns filter toward their average at the pixel limit. Preview and 4K export use the same math, with filtering for the actual target resolution. New fields are added only when absent in earlier saved projects; old settings and embedded assets remain intact. Neutral new settings retain the earlier appearance within GPU rounding tolerances.

## Light, material & space

Three projection instruments (Living Ink, Kinetic Relief, Resonant Sand) share the existing rendering loop, layer compositor, masks, palette grading, smart randomizer and native output pipeline. The library includes original looks for each instrument plus five projection motion studies across Ink and Relief.

Caustic Atlas, Magnetic Skin, Holographic Loom, Crystal Reef, Prism Cathedral and Volumetric Veils were retired in 0.13 because none of them looked like what its name promised. Opening an older project drops layers of those kinds; a project that only used them reports that its effects were retired. Velvet Currents was retired after 0.13 for the same reason: even at 16,000 strands it read as sparse, dim lines around an empty centre. Its layers are dropped the same way.

| Instrument | Material and controls |
| --- | --- |
| Living Ink | A seeded Gray–Scott reaction-diffusion pattern, four growth families, branching, pigment coverage, flow distortion and embossed relief. |
| Kinetic Relief | Bevelled hinged shutters, three hinge directions, travelling opening waves and material shading. |
| Resonant Sand | Chladni-inspired standing-wave figures, mixed modes, nodal width, grain and membrane relief. |

**Pattern scale** reveals more of the original continuous fields. Layer transforms evaluate those sources across the full view; scaling never repeats a rectangular screenshot. Evolving Ink instead uses a finite simulation domain with a soft edge, which can become visible when zooming out. Set **Field background** to zero for transparent gaps, then enable transparent output when exporting. The original ten treatments use periodic motion and integer Cycles per loop; evolving chemistry uses a finite clip clock. Motion amount zero stops intrinsic animation. Artist-authored Motion routes remain independent.

Living Ink’s **Prepared growth** treatment prepares its deterministic 384 × 384 chemical texture when its seed, Growth family or Branching changes. Those controls do not run during playback; Branching cannot receive an animation route. Four prepared textures are cached. Flow, pigment, relief, colour and transforms remain live. That treatment’s moving appearance is a periodic deformation of the prepared pattern. **Evolving chemistry** instead advances the chemical and pigment state as described in the 0.11 section above. This keeps seeks and resumed exports reproducible.

Kinetic Relief uses a shaded height field. It is an artistic material instrument rather than physical simulations or editable 3D meshes.

The shared optical helpers also improve existing instruments: **Surface → Optical sheen** adds a thin-film finish, while **Oil Slides → Caustic light** and **Optical sheen** add focused illumination and spectral material colour. These controls default to zero in older projects, preserving their appearance. Fine lines in the new instruments use filtering based on the target pixel footprint; Living Ink uses mipmapped chemical textures.

`node scripts/verify-instruments.mjs` checks every look, every control, transparency, loop closure, seek reproducibility and transformed portrait/square/landscape coverage. `node scripts/verify-instruments-ui.mjs` exercises their editor controls and native PNG/ProRes exports in an isolated profile. Neither changes the working composition.

**Prism Rings** is breathing concentric rings that split into colour. A **Safety** setting caps how fast the rings' edges may change, how strong the contrast may be, and how close rings may sit in pixels: **Gentle** 3 Hz, contrast to 0.5, 4 px; **Show** (the default) 8 Hz, contrast to 1.0, 3 px; **Open** no speed cap, contrast to 1.0, 2 px. The speed cap uses the real loop, so Map and Perform speed and tempo sync count (Endless uses speed only). In live playback a limiter moves the ring count no faster than the breath's own rate when Dense, Sparse or Breath change, whether by a sound or MIDI link, a Perform macro or by hand, so a hand move also takes a moment to land; the other motions are sized for a count that moves at the same pace and never sits below the rings on screen, so a jump in Dense or Sparse does not step them. Live, flow and Prism spin also run on their rates, so when a new loop length or a link changes their whole number of turns they change speed without jumping. None of this acts while the Studio preview is paused, on a layer with Feedback or Slit scan turned up or routed, or in export. Links on other motion controls (Wobble, Wander, Prism and so on), finishes such as Echo, and the layer's own move and rotate are not counted. Playback **Endless** never repeats while playing: its wobble, centre wander, weight drift, Prism spin and warp orbit run slower than in Loop, on unrelated periods; exports, Feedback and Slit scan play it as Loop, so an export closes. No setting is a certified photosensitivity test.

## Graphic Patterns controls

Add **Graphic Patterns** from Instruments. It is a normal composition layer with the same masks, blending, opacity, undo/redo, Motion routes, saving and full-resolution export as the other instruments. Five families provide twenty-six starting presets:

- **Pillars:** wave, uneven pillars, lava columns, fine bars, warm curtains and green tide. Columns, Uneven widths, Wave height, Waves across, Centre opening, Column spacing and Corner roundness change their construction.
- **Circle blooms:** concentric halo, orbital bloom and circle fans. Circle layers, Outer radius, Orbit spread, Layer twist, Coiling depth and Breathing shape the stack.
- **Packed tiles:** packed mosaic, neon frames, nested tiles and tile ripple. Tile density, Largest tile, Tile spacing, Corner roundness, Tile finish, Outline width, Contour spacing and Contour thickness control the field. Linear and radial waves add direction, width, spread, shrink and rounding controls.
- **Spiral forms:** beaded spiral, polygon tunnel, woven vortex, web rosette, line interference, coiling ribbon, particle rays, disc mandala and scalloped vortex. Spiral detail, Shape profile, Spiral spacing, Spiral angle, Shape size, Size falloff, Shape angle, Spiral coiling and Outline width are independent. Circle, line and polygons from triangle through decagon are available.
- **Circuit paths:** circuit worms, circuit channels, maze carpet and radial circuit. Path density, Path length, Path thickness, Path hollowness, Path corners, Draw amount and Hold open control the cached grid paths. Channels expose direction and direction strength; the radial core exposes its ring radii.

Every family also offers Pattern size/stretch/position/angle, palette position/repeats/balance/motion, edge softness, motion depth, cycles and phase. Full turns per loop independently controls whole-pattern rotation for pillars, circles, tiles and spirals. Set both Motion depth and Full turns per loop to zero for a still pattern. Saturation, Hue shift and Exposure live under **Effects → Colour**.

**Pattern size** changes the pattern's scale across the canvas, rather than shrinking a rectangular drawing. Pillars, tiles and paths continue through a filtered repeating field. Circle blooms and spirals add outer geometry to retain one continuous centre. Stretch, position, angle and the Graphic layer's Finish transforms also keep the field covering the frame. Explicit masks, gaps and transparent Pattern background remain available. Preview and export use the same behavior. `node scripts/verify-pattern-fill.mjs` checks frame coverage, minification, transformed/animated size, masks, portrait/square output and 4K rendering.

**Pattern background** sets the opacity of the sixth palette colour behind the artwork. Set it to zero to reveal lower layers through gaps, frame interiors and hollow paths; also enable the composition's Transparent background for alpha delivery. Starting look selects an authored preset, resetting that layer's pattern settings and Motion routes, just like the preset library. New variation retains the selected family and look and changes only relevant controls; locks still apply.

All motion is evaluated from periodic phase and saved seed. Layouts are cached; scrubbing, transparent exports and resumed jobs need no simulation warm-up. Pattern density and line widths retain the same proportions between preview and export. The implementation uses original geometry and shader code within the existing Three.js renderer.

## Liquid Light controls

**Liquid Light** is oil droplets in dye on an overhead projector: packed cells of every size whose colour follows their thickness, from the rim colour through to the hot colour. Three dishes are stacked: a soft far layer, the sharp main layer, and flat floaters on top. Looks: **Ember Cells**, **Blue Hour**, **Ring Dish**, **Clock Glass**, **Magenta Marble** and **Molten Bloom**.

- **Cell size**, **Size range** and **Density** set the layout. Size range and Density rebuild the layout, so they cannot be animated.
- **Crowding** swells droplets into each other; the smaller one bends around the larger. **Rings** dishes some droplets into a bright ring around a dark centre. **Floaters** adds flat discs of the hot colour.
- **Drift**, **Flow**, **Breathing** and **Swell** move the cells. Each droplet breathes and swells in its own time, and the loop closes exactly.
- **Thickness** pushes cells from red towards yellow; **Rim shade** darkens the edge of each cell and **Rim light** adds a thin bright line inside it.
- **Far layer** and **Far blur** set the strength and focus of the dish behind. **Refraction** lets thin droplets act as lenses over it.
- **Merge** joins the larger droplets, in patches, into scalloped blobs; small droplets stay separate along the edges. It works best at high Density, where droplets sit close enough to join.
- **Press** is a glass dome that magnifies the droplets under it and pushes them towards the hot colour. **Press size**, **Press horizontal** and **Press vertical** place it; **Press pulse** eases it off and back once per loop.
- **Wash** marbles the ground with bands of the ground colour, the wash colour and a blend of wash and body, with **Vein width** setting the dark line where bands meet.
- **Soft focus**, **Colour fringe**, **Vignette** and **Grain** are the projector: slightly soft edges whose focus drifts over the loop, warm and violet rims towards the sides of the frame, a lamp that falls off in the corners, and still dust on the glass.
- With **Press** above zero, dragging on the canvas moves the dome.
- **Ground opacity** at 0 leaves the gaps transparent for layering (the wash goes with it).
- Palette order: rim, body, mid, hot, wash, ground.

Check it with `node scripts/verify-liquid.mjs` (add `--quick` for stills only).

## Oscilloscope controls

**Ember Pulse** is an Oscilloscope look with a hollow filament bloom, outward-travelling rings and rolling smoke. Find Ember Pulse, Glacier Vapour, Orchid Static, Acid Plume and Silver Ash in the library's Presets chip. The Colour scheme menu changes the palette independently of the effect settings.

Smoke controls the amount of vapour. Use Smoke curl and Smoke lift for its movement, Smoke spread and Smoke persistence for its reach and wake, and Smoke thickness, Smoke detail and Smoke lighting for its appearance. Use **Smoke audio input** in Studio or **Sound & MIDI** in Map. Detected kicks emit new plumes, sustained bass gives them body, and highs brighten fine wisps. Smoke audio response sets how much they react. Exports use the repeating authored smoke phrase. For a four-bar loop, set Phrases per loop to four in Studio and Loop with the tempo to 16 beats in Map.

**Oscilloscope** draws one glowing line the way an oscilloscope does in X-Y mode: the beam is steered by three oscillators, one each for across, up and depth. The figure is not an object that turns. It moves because the oscillators slip against each other, so it folds, opens and collapses. The core burns to white, the halo keeps the line colour, and parts the beam crosses slowly are brighter. Looks: **Twin Orbit**, **Atom**, **Ember Ring**, **Cyan Tangle**, **Signal Burst** and **Morse Weave**.

- **Figure** picks the frequency ratio of the oscillators (Ellipse 1:1, Eight 1:2, Pretzel 3:2, Trefoil 1:3, Knot 3:4, Weave 5:3, Star 5:4, Tangle 7:5). Simple ratios are calm; larger ones are dense. **Overtones** bends the oscillators away from a pure sine for lopsided, less regular figures.
- **Phase drift** is the main motion: whole turns the oscillators slip against each other per cycle. At 0 the figure holds still.
- **Size** and **Lean** place the figure; **Ring** draws a circle around it, like the rim of the tube.
- **Tumble forward** and **Tumble sideways** turn the whole figure in whole turns per cycle. Both are 0 by default, for a flat screen. **Float** rocks it gently so it is never seen dead flat.
- **Morph** blends the figure into the **Second figure** and back once per cycle; **Morph hold** is the share of the cycle spent resting on each.
- **Sway** is a slow, wide undulation of the whole line.
- **Signal** adds a fast, uneven ripple on top of the oscillators, like sound, fed to the three axes a little apart in time. **Signal pitch** sets roughly how many ripples fit along the line. **Signal bursts** gathers it into patches that travel, swell and fade.
- **Dashes** breaks the line into bright dashes with dim gaps; **Dash count**, **Dash length** and **Dash travel** (whole trips round the line per cycle) shape them.
- **Afterglow** leaves a fading smear where the line was a moment ago.
- **Beam width**, **Intensity** and **Halo** shape the line. **Depth fade** dims and thins the parts of the line that are further away.
- **Bloom** is the wide soft glow and **Bloom size** moves it from tight to wide. It is measured in fixed lines of frame height, so it looks the same in the preview and in a 4K export.
- **Colour fringe** splits red and blue apart towards the edge of the ring. **Colour travel** sends the second line colour round the line once per cycle.
- Palette order: line, halo, bloom, hot core, second line. The sixth swatch is unused.

Check it with `node scripts/verify-scope.mjs` (add `--quick` for stills only).

## Oil Slides controls

**Oil Slides** recreates sliding coloured paint, black cellular ink and a glossy refractive dome. Choose **Acid Slide**, **Cobalt Tide**, **Acrylic Pour** or **Lace Ribbons** in Presets. It occupies one composition layer.

**Pool size**, **Paint coverage**, **Cell size** and **Lens size** shape the material. **Slide travel**, **Relative rotation**, **Drag** and **Cycles per loop** control relative movement. **Thickness**, **Refraction**, **Wetness** and **Ink amount** shape its finish. **Show fine tuning** reveals Lens stretch, Organic shape, Lens depth, Cell complexity, Colour separation, Lens lift, Filaments, Edge softness, Light angle, Shadow strength and Grain. At zero travel, rotation and lift the instrument stops unless Motion routes animate a parameter.

**How the ink forms.** Paint pressed under glass and pulled apart breaks into fingers (a lifted Hele-Shaw cell). Oil grows the same shapes with Gray-Scott reaction-diffusion: even-width mazes, foam cells with thin paint walls, and stripes that line up with a stretch. They are grown once per seed on the GPU into a 512² tile that wraps on all sides (about 0.4 s, cached for up to four seeds), so frames only read the finished tile and loops stay exact. Where the glass has pressed, the pattern shows. While it slides, the ink turns into threads along the direction it was moving. Just outside the glass, fingers point outward. The ink thickens toward the centre of the footprint and is always solid, with a crisp edge. **Cell complexity** chooses between foam cells (low) and maze (high) region by region. **Cell size** scales the whole pattern, and **Ink amount** thickens or thins every line. Paint and glass cast a hard, offset shadow in the Shadow tint onto a paper-textured substrate, and loose clusters of spattered drops dot the paint.

The six palette roles are Paint, Secondary paint, Ink, Substrate, Shadow tint and Rim tint. **Substrate** selects a coloured support or a transparent cutout. The glass bends this instrument's own paint; RGBA exports retain tint and reflections, but cannot bend an arbitrary background added later. Existing layer opacity, blending, masks and transforms apply to the whole instrument.

**Render quality** selects Draft (reduced material-field resolution), Standard or High (extra lens sampling). Preview and export share this setting. Saved seeds and periodic paths reconstruct the wake at any timeline position, including animated path controls. Scrubbing and resumed exports need no simulation warm-up. Organic shape gently deforms the glass with the slide, Colour separation adds subtle refractive color fringes. Longer connected wakes and direction-following filaments stay attached to the paint. The renderer skips lens calculations outside its silhouette and paint calculations outside coverage. Older Oil projects receive defaults only for the four absent refinement controls. This is a procedural approximation of the analogue appearance, without irreversible fluid mixing.

## Seamless scaling and repetition

Pattern size changes the pattern within the full canvas. Packed tiles are packed across their repeat boundaries, and circuit paths can continue from one edge to the opposite edge. Wrapping a tile preserves its complete outline and animation. Fractional pillar waves, palette and travelling morph phases close over the repeat. Solid rectangular tiles at zero spacing share full sample coverage, so they do not leave an artificial dark grid.

Circle blooms and spirals extend around one centre. The Radial circuit layout keeps one central ring cutout. They do not become a rectangular grid of copied frames.

Surface, Fractal, Oil and Super 8 layers evaluate their procedural coordinates across the actual scaled/rotated view. Zooming out reveals more of the field instead of shrinking a cropped render into a box. Sculpture transforms operate on the projected geometry before clipping, revealing the complete object when scaled down. Imported images with Repeat above 1 use a wrapping, filtered sampler across the view; Repeat 1 retains the artwork's finite bounds and contain/cover fit. Imported artwork intended to be seamless should have matching edges.

Masks, opacity, blending, grading, shared Motion routes and optional Super 8 gate framing still apply. Preview, PNG stills and sequence/movie exports share these rendering rules.

## Super 8 Paint controls

Add **Super 8 Paint** from Instruments, or choose **Chromatic Staircase**, **Paint Destruction**, **Scratched Negative**, **Cut-out Collage** or **Painted Tunnel** in Presets. These modes share one layer and retain their controls when switched. Staircase creates terraced color plates; Destruction erodes broad brush swathes; Negative inverts stepped pigment over dark film; Collage overlaps torn painted fragments; Tunnel sends nested painted arches and a path of stepping stones rushing outward, mirrored about the horizon.

**Rolling shutter** works with every mode. The frame is split into horizontal **Shutter bands** that are exposed one after another, so each band shows the paint a little later than the last and moving shapes break into stepped terraces and pyramids. **Shutter from centre** rolls the exposure top to bottom at 0 and out from the centre line at 1. **Band smear** holds each band close to a single scan line, giving horizontal streaks, and it also slips some bands sideways and tears pale lines along a few band edges. The delay is a fixed offset in loop time, so loops stay exact. Both controls default to 0, so older projects look unchanged. In Painted Tunnel, Geometry steps sets the ring spacing, Paint coverage sets the paper gap between rings, and Motion amount sets how many rings pass per cycle.

**Geometry scale**, **Geometry steps**, **Paint coverage**, **Paint destruction** and **Direction** shape the paint. **Paint texture**, **Texture scale**, **Dry brush** and **Pigment bleed** adjust procedural pigment and edges. **Emulsion movement** adds fluid distortion, pigment pooling and frame-by-frame texture boiling, rather than only translating rigid forms. The six palette roles are Paint 1–4, Ink and Paper. **Substrate** chooses painted paper or real transparent cutouts. Masks, blending, transforms, opacity and Finish color grading use the same controls as other instruments.

**Motion amount** and **Cycles per loop** animate the geometry. **Film frame rate** simulates 1–48 FPS independently of the export rate; the nearest whole number of film frames fills the loop. **Scratches**, **Film grain**, **Flicker** and **Gate weave** reproduce film wear and registration. Paint settings and shared Motion routes hold together on that clock. Projector transport moves continuously between those held exposures.

**Projector view** offers **Full canvas** (no border), **Rounded gate** and **Film strip** (a single Super 8 perforation rail). Gate inset/corners and Sprocket holes control the optional framing. Geometry and texture scale always change the paint within the view; they do not shrink the canvas into a box.

**Frame advance** pulls the previous exposed frame through the gate during the first 16% of each film interval. **Projector shutter** darkens the rotating shutter; **Shutter blades** chooses one, two or three closures per frame. **Reel turns per loop** adds continuous strip travel and **Frame lines** exposes the dividers between frames. Gate weave and Flicker remain independent. Strong shutter and advance settings deliberately produce dark flashes and visible frame changes.

**Dust**, **Gate hair**, **Scratches** and **Film grain** add separate film defects. **Light leaks** breathes warm edge flares over the loop. **Lens softness**, **Halation**, **Projector vignette** and **Colour fading** recreate the projector lens and aged stock. Transparent cutouts retain real alpha; wear and leaks stay within the paint, and optional gates mask its edges. To stop all intrinsic changes, zero Motion amount, Emulsion movement, Frame advance, Projector shutter, Reel turns, Light leaks, Flicker, Gate weave, Film grain, Scratches and Dust, and remove Motion routes.

Existing saved Super 8 projects acquire neutral new controls; their stored controls are retained. New layers and the four updated presets include a warm projector finish. Apply a preset to an existing layer to start with the new treatment, or dial in the projector controls individually.

**Feedback** composites the current paint with five earlier impressions. **Feedback spacing (frames)** sets their age on the film clock; **Feedback zoom** and **Feedback rotation** transform successive impressions. This is a bounded procedural feedback reconstruction, with historical animated paint controls evaluated at their original phases. It has no persistent simulation buffer, so seeks, stills and resumed exports reproduce the same image without warm-up. Feedback affects this instrument's paint before its substrate and film finish; it does not sample other composition layers.

## Sculpture controls

Version 0.6 adds four distinct forms:

- **Shell:** the original curled, scalloped form with layered pleats.
- **Bloom:** a closed petal bowl with a scalloped perimeter.
- **Ribbon:** a broad, rolled and corrugated loop.
- **Knot:** a continuous trefoil tube with a closed periodic frame.

**Fold**, **Opening**, **Twist**, **Curl**, **Lobes**, **Thickness** and **Stretch** change the silhouette. **Fold frequency** sets broad pleat spacing, **Ridges** adds fine relief, and **Ridge scale** sets its spacing. **Asymmetry** offsets the balance of the form. These controls are interpreted by the selected form; switching forms retains their values.

**Breath** creates periodic movement and returns to its starting position. At zero, the form is still unless you add Motion routes. **Orbit**, **Elevation** and **Framing** move the camera.

**Roughness**, **Metal finish**, **Clear coat** and **Sheen** range from soft satin to polished metal. **Iridescence** sets the spectral effect and **Film thickness** changes its colours. The palette presents the two colours this material actually uses: **Base color** and **Sheen color**. **Light angle**, **Light power**, **Shadow strength** and **Shadow softness** shape the studio lighting. Shared Exposure, Saturation and Hue shift are in **Effects → Colour**.

Sphere-based and periodic-grid forms use matching colour and shadow deformation. The older Shell presets retain their authored shape and material at the neutral new settings; extra tube controls avoid degenerate thickness and the Knot limits extreme strand overlap.

## Fractal controls

Fractals has four families, each with three variants, plus Palette, Duotone and Contours colouring. Open **Library → Presets → Fractals for projection** for six looks arranged around unfolding petals, travelling contours, vaults, bead tunnels, mosaics and light echoes. The inspector shows the controls used by the selected family. Switching family retains your settings.

- **Kaleidoscope** offers **Lace**, **Petals** and **Weave**: recursive rings, elliptical petal bodies and intersecting ribbons. **Fold**, **Symmetry**, **Twist**, **Detail** and **Line width** shape the pattern. Thin strokes integrate their coverage at the pixel limit.
- **Julia Bloom** offers a genuine quadratic **Classic** set, a mirrored **Radial** arrangement and a smoothly warped **Spiral**. **Julia real** and **Julia imaginary** choose the complex constant, with five decimal places for fine adjustment. Small changes can transform the whole set. **Orbit detail**, **Fold**, **Line width** and **Colour density** shape its ornament and colouring. Start with small Morph values to retain intricate filaments throughout a loop.
- **Mandelbox** offers **Architecture**, **Sphere Fold** and **Lattice**, with cubic, stronger spherical and elongated fold structures. **Box scale** and **Fold radius** change the fractal itself; **Fold** changes the folding volume and **Detail** changes recursion. **Radial fold** is an optional mirrored arrangement. **Roughness**, **Light angle**, **Relief** and **Exposure** shape the shaded material, including shadows and ambient occlusion. Space around it is transparent when the composition uses transparent output.
- **Portal** offers **Beaded Tunnel**, **Mosaic Spiral** and **Light Halo**. **Depth** and **Bank** shape the view. Set **Travel mode** to **Manual** to hold or scrub a pose with **Travel position**. **Loop** follows the project duration and uses **Travel position** as a phase offset. **Afterglow** controls the Halo’s staggered copies.

Use **Focal point X/Y** to place the centre of the effect. With Portal selected, dragging on the canvas moves that point directly. **Dark-space cutout** clears the gaps for layering or transparent export. **Reveal** stages Kaleidoscope and Julia Bloom, and shapes the pacing of the Portal variants. **Camera passage** on Mandelbox holds a wide view, approaches the folded surface, then pulls back.

**Colouring** selects the original **Palette** treatment, **Duotone** using the first and last palette colours, or **Contours** with stepped colours and fine contour lines. The new treatments retain the source lighting and fine detail. **Colouring amount** blends back to the original treatment and can be animated. **Contour colors** changes the number of steps. **Effects → Colour** has Exposure, Saturation and Hue shift.

**Render quality** chooses Draft, Standard or High export sampling. High gives the cleanest fine edges and takes longer. Preview uses lighter sampling. **Randomize effect** preserves the quality choice. **Scale**, **Orbit**, **Elevation** and **Framing** change the view.

**Evolution** animates the fractal’s geometry on all four families. New layers and re-applied presets start with it enabled. Existing projects can raise **Evolution** to adopt the new motion. In Portal and Mandelbox, **Bank** sets a fixed tilt while Evolution is active.

**Morph** periodically changes structure. **Travel** adds a pan, orbit or dolly and returns to its starting position. Continuous controls can be animated through the shared Motion routes. Family, variant, quality, radial fold, symmetry and intrinsic cycle settings remain discrete. **Colour drift** offsets the cyclic palette. **Colour density**, **Relief**, **Glow**, **Contrast** and **Exposure** shape the finish.

These are finite fractal renderers designed for controllable loops. They do not provide unlimited numerical zoom or an endless forward flight. Saved settings and the app version determine the image, with no accumulated simulation state unless a Feedback finish is applied.

Earlier version-1 Fractal projects receive only absent new control defaults. Their authored settings, routes and assets are retained, but the revised renderer changes their appearance. Keep the 0.4 app archive when a composition must reproduce its old look. Unfinished exports need the same app build that started them.

The Mandelbox uses an original implementation of the folding definition described by [Tom Lowe](https://sites.google.com/site/mandelbox/what-is-a-mandelbox). Its enclosing volume limits ray traversal without adding artificial sphere-cut surfaces. Its distance estimate is marched with a safety margin; the estimator is not an exact signed distance field.

## Image controls

Imported PNG/JPEG artwork stays embedded in the project. **Image fit** selects Contain or Cover. **Mirror** flips horizontally, vertically or both; **Repeat** tiles the image within its fitted area. **Effects → Colour** provides Exposure, Saturation and Hue shift without changing the embedded file. Transform, blending, masks and opacity remain available for every layer.

## Delivery formats

| Format | Precision and use |
| --- | --- |
| ProRes 4444 MOV | 10-bit color conversion with an alpha channel when Transparent output is enabled. Useful for cutout sculptures and overlays. |
| ProRes 422 HQ MOV | Opaque 10-bit delivery. The selected composition background is composited in linear light. |
| PNG sequence | 16-bit sRGB RGB/RGBA frames. Useful for lossless delivery and further processing. |
| Save PNG still | An 8-bit sRGB RGB/RGBA still at the export dialog's selected resolution and current preview position. |

Resolution options are 3840×2160, 2160×3840, 2160×2160, 1920×1080 and 960×540. Rates include 24, 25, 30, 50, 60, 30000/1001 and 60000/1001 FPS. The dialog shows the actual integer frame count and resulting duration. A rounded duration can differ slightly from the requested seconds at fractional rates.

Every movie/sequence frame is rendered directly at the requested dimensions. Preview resolution is independent. The pipeline retains ZIP-compressed half-float EXRs containing finished SDR, linear-sRGB, straight-alpha pixels. The encoder applies the output transfer function, matrix and range after that handoff. ProRes files carry Rec.709 metadata. This is an SDR pipeline; the EXR cache is a high-precision intermediate, not a scene-linear HDR delivery.

All instruments and modulation use an explicit periodic phase. A loop exports phases `0…(N−1)/N`; the duplicate endpoint is omitted. Visual identity is reproducible from the saved project and app version, with no accumulated simulation state. Visual pacing still depends on your chosen settings.

## Saving and recovery

Projects embed imported images and masks. Autosave writes are atomic, debounced during editing, and flushed before native close/quit, including a name still being typed. A failed close save offers to keep editing. One raw copy of the previous autosave is preserved per app session; the latest ten startup backups are retained in the application's `recovery` folder.

Export jobs retain an immutable project snapshot, frame checksums and high-precision masters. **Stop safely** retains completed frames. Recoverable jobs appear in Export after interruption or restart. Resume reconciles cached files and never mixes frames from a different renderer build: a job started in another version is no longer listed, and its files stay in its folder. Keep the same app version to resume an unfinished job. The Mac does not sleep while an export runs. A damaged list of jobs is kept aside as `export-jobs/index.json.damaged-<date and time>` and a new one starts.

Map shows with a Perform set are saved as show version 9. Opened in an older build, a version 9 show loses its Perform set on that build's next autosave, and a show from a newer version opens here without its set; keep a copy before moving shows between builds.

The default destination is `~/Documents/Form & Field Exports`. Each job has its own folder. A 4K frame cache can consume several gigabytes per loop; finished caches are retained deliberately. Remove a completed job's directory in Finder when its masters are no longer needed. Do not remove the cache of a job you intend to resume.

## Current limits

No Ableton Link, Syphon or node graph. Reading hands and joints is not built: Camera works from people's outlines. What was weighed up and why is in `docs/superpowers/specs/2026-12-25-camera-effects-design.md`.


The first instruments focus on liquid/contour fields, folded forms, fractal families, graphic patterns and painted film, with curated presets including five Super 8 Paint looks. Four composition layers, PNG/JPEG imports, SDR output, and 1–60 second loops are supported in the interface. Super 8 Paint reconstructs a bounded six-impression feedback trail. Still export uses 8-bit PNG; use the PNG sequence path for 16-bit output. Signing/notarization and broader hardware qualification remain release work.

The baseline machine is an Apple M5 Pro with 24 GB unified memory. Rendering complex 4K loops takes time and retains a disk cache. Performance measurements in `work/` are specific to this machine and test composition.

## Develop and verify

### Versions and automatic packaging

The footer shows the version and build, for example `v0.13.0 · build 4`. The build number is the commit count, so it rises with every commit. A `+` means the build includes uncommitted changes. Hover the label for the commit and build time. The same build number is stamped into the app bundle, under Get Info → Version. Raise the version in `package.json` for releases you want to name.

After every commit on `main`, a git hook (`.githooks/post-commit`) rebuilds `work/release/mac-arm64/Form & Field.app` in the background and sends a notification when it's done. If the app is open, the hook waits until you quit it. Progress and errors go to `work/auto-package.log`. To skip one commit, run `FORM_FIELD_NO_AUTOPACKAGE=1 git commit …`. A fresh clone needs `git config core.hooksPath .githooks` once.

```sh
npm ci
npm run dev
```

`node scripts/verify-smart-repeat.mjs` checks geometry at repeat joins, every preset under transforms, procedural view equivalence, finite 3D geometry, image repeat/sampler isolation and 4K output.

`node scripts/verify-quality.mjs` renders every preset at multiple phases, stresses every family at slider extremes and checks randomized variants. It writes a review gallery to `work/quality-pass/gallery.html`. `node scripts/verify-randomizer-ui.mjs` checks all ten layer types, three variation amounts, locks, routes and undo/redo through native persistence.

`npm run start` builds and opens the desktop app without a development server. `npm run build` runs TypeScript validation and produces the renderer. `npm test` runs core and native export tests with actual media tools. `node scripts/verify-graphics.mjs` checks the graphic presets, looping, controls, transparency, 4K stills and native movie export; `node scripts/verify-graphics-ui.mjs` checks their integrated UI and persistence. `node scripts/verify-super8.mjs` checks all five film modes, every paint/projector control, frame holds, continuous transport, feedback history, exact loops, alpha, 4K output and resumed native exports. Set `SUPER8_CAPTURE_MOTION=1` to also capture a short ProRes projector preview. `node scripts/verify-super8-ui.mjs [app-path]` checks packaged projector controls, older project migration, save/open and native alpha output. `node scripts/verify-oil.mjs` checks Oil rendering, looping, alpha, mixed layers and 4K output in Electron. `node scripts/verify-ui.mjs` drives the built Electron application, including native persistence and a real transparent movie export; only file dialogs are replaced for repeatability.

`npm test` and `npx tsc --noEmit` must be clean. The per-screen checks are `scripts/verify-*.mjs` (shell, workspace-ui, live-ui, perform, perform-contexts, map, instruments-ui and others); they pass `--user-data-dir` so they never touch your own folder, and `work/prod-checks/full.sh` runs them in series.

`npm run package` builds an Apple Silicon `.app` under `work/release`. The local alpha is not notarized. Media-tool build instructions and notices are included with the bundled tools.

`node scripts/render-proof.cjs` performs the 4K, 300-frame proof using a frozen renderer bundle and the native export manager. Its artifacts, cache and progress live under `work/proof-4k`. Run with `PROOF_NEW=1` for a fresh job. Reuse requires a matching renderer fingerprint.

Source boundaries:

- `src/core/`: validated project schema, presets, seeded variation and deterministic timeline.
- `src/rendering/`: Three.js GPU rendering, compositing, EXR export and direct PNG encoding.
- `src/ui/`: React editor and native workflow orchestration.
- `electron/`: isolated preload bridge, document persistence, durable jobs, FFmpeg encoding and verification.

The preview and export renderer share the same implementation. Renderer and main process boundaries validate input separately. Export buffers are awaited frame by frame to bound memory. A browser-only preview can save PNGs/projects; reliable movie and sequence delivery uses the desktop application.
